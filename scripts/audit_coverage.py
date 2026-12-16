#!/usr/bin/env python3
"""Audit course-page exam listings against the shipped app and canonical config.

For each selected course, read the cached course listing page
(output/.cache/html/<sha1(page_url)>.html) and report:

  * MISSING_APP     listed real exam that is not shipped in public/data
  * MISSING_CONFIG  listed real exam that is not in config/exams.json
  * IN_APP_NOT_LISTED  shipped exam whose source_url is absent from the current
                    listing, with its provenance (source URL, cached page title,
                    published date) so it can be explained.

Course pages are cached HTML. Refresh them first with:

  python3 scripts/audit_coverage.py --emit-course-urls > config/fetch_courses.txt
  node scripts/fetch_cdp.mjs config/fetch_courses.txt --force

Options:
  --course SLUG        restrict to a course (repeatable)
  --all                audit every configured course with a cached page
  --include-mock       include mock ("Deneme") sets and omit the real-only filter
  --emit-course-urls   print selected course page URLs and exit
  --json               emit JSON instead of text
"""

import argparse
import json
import re
import sys
import time
from pathlib import Path

from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "output/.cache/html"
CONFIG = ROOT / "config"
APP_MANIFEST = ROOT / "public/data/manifest.json"
APP_EXAMS = ROOT / "public/data/exams"

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import sha1  # noqa: E402
from discover import classify, is_mock, norm, period_of  # noqa: E402

LINK_RE = re.compile(r"^https://lolonolo\.com/20\d{2}/\d{2}/\d{2}/")
REAL_TYPES = {"vize", "final", "butunleme", "uc-ders", "yaz-okulu"}


def listing_links(path: Path) -> tuple[dict, str]:
    """Extract dated exam links from a cached course page.

    Uses the site's exam table (table#anasayfa24) when present and falls back
    to every table/anchor for older layouts.
    """
    soup = BeautifulSoup(path.read_text(encoding="utf-8"), "lxml")
    tables = soup.find_all("table", id="anasayfa24")
    if not tables:
        tables = soup.find_all("table") or [soup]
    out: dict = {}
    for table in tables:
        for anchor in table.find_all("a", href=True):
            href = anchor["href"].split("#")[0]
            if not LINK_RE.match(href):
                continue
            label = norm(anchor.get_text(" ", strip=True))
            etype = classify(label)
            if not etype:
                continue
            if href not in out:
                out[href] = {
                    "label": label,
                    "type": etype,
                    "mock": is_mock(label) or "online-deneme" in href.lower(),
                    "period": period_of(label),
                }
    return out, " ".join((soup.title.get_text(" ", strip=True) if soup.title else "").split())


def load_course_map() -> dict:
    data = json.loads((CONFIG / "courses.json").read_text(encoding="utf-8"))
    return {c["slug"]: c for c in data["courses"]}


def app_course_ids() -> list[str]:
    if not APP_MANIFEST.exists():
        return []
    data = json.loads(APP_MANIFEST.read_text(encoding="utf-8"))
    return [c["courseId"] for c in data.get("courses", [])]


def app_exam_sources() -> dict[str, dict[str, dict]]:
    """course_slug -> sourceUrl -> shipped exam metadata (from exam JSON files)."""
    manifest_meta: dict[str, dict] = {}
    if APP_MANIFEST.exists():
        data = json.loads(APP_MANIFEST.read_text(encoding="utf-8"))
        for c in data.get("courses", []):
            for e in c.get("exams", []):
                manifest_meta[e["examId"]] = e
    out: dict[str, dict[str, dict]] = {}
    for path in sorted(APP_EXAMS.glob("*__*.json")):
        try:
            d = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        url = d.get("sourceUrl")
        if not url:
            continue
        exam_id = d.get("examId") or path.stem
        meta = manifest_meta.get(exam_id, {})
        out.setdefault(d["courseId"], {})[url] = {
            "examId": exam_id,
            "exam": d.get("exam"),
            "type": meta.get("type"),
            "mock": bool(meta.get("mock")),
            "questionCount": d.get("questionCount"),
            "scrapedAt": d.get("scrapedAt"),
        }
    return out


def provenance_for(course_slug: str, url: str, shipped: dict | None) -> dict:
    """Source-page facts for an exam, read from canonical JSON + cached HTML."""
    info = {
        "sourceUrl": url,
        "exam": (shipped or {}).get("exam"),
        "scrapedAt": (shipped or {}).get("scrapedAt"),
        "pageTitle": None,
        "published": None,
        "cached": False,
    }
    html = CACHE / (sha1(url) + ".html")
    if html.exists():
        info["cached"] = True
        soup = BeautifulSoup(html.read_text(encoding="utf-8"), "lxml")
        h1 = soup.find("h1")
        if h1:
            info["pageTitle"] = " ".join(h1.get_text(" ", strip=True).split())
        if not info["pageTitle"] and soup.title:
            info["pageTitle"] = " ".join(soup.title.get_text(" ", strip=True).split())
        meta = soup.find("meta", attrs={"property": "article:published_time"})
        if meta and meta.get("content"):
            info["published"] = meta["content"]
        if info["exam"] is None:
            canonical = ROOT / "output/.cache/json"
            for jf in canonical.glob(f"{course_slug}__*.json"):
                try:
                    d = json.loads(jf.read_text(encoding="utf-8"))
                except (OSError, ValueError):
                    continue
                if d.get("source_url") == url:
                    info["exam"] = d.get("exam")
                    info["examId"] = d.get("exam_slug")
                    info["scrapedAt"] = d.get("scraped_at")
                    break
    return info


def main() -> int:
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    ap.add_argument("--course", action="append", default=[])
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--include-mock", action="store_true")
    ap.add_argument("--emit-course-urls", action="store_true")
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args()

    courses = load_course_map()
    if args.course:
        selected = args.course
    elif args.all:
        selected = sorted(courses)
    else:
        selected = app_course_ids()

    if args.emit_course_urls:
        for slug in selected:
            if slug in courses:
                print(courses[slug]["page_url"])
        return 0

    config = json.loads((CONFIG / "exams.json").read_text(encoding="utf-8"))
    cfg_by_url = {e["url"]: e for e in config.get("exams", [])}
    skipped_by_url = {s["url"]: s for s in config.get("skipped", [])}
    app = app_exam_sources()

    report = {
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
        "courses": [],
        "totals": {"missing_app": 0, "in_app_not_listed": 0},
    }
    for slug in selected:
        course = courses.get(slug)
        if not course:
            print(f"unknown course: {slug}", file=sys.stderr)
            continue
        html = CACHE / (sha1(course["page_url"]) + ".html")
        entry = {
            "course_slug": slug,
            "course": course.get("course"),
            "page_url": course["page_url"],
            "cached": html.exists(),
            "cached_at": (
                time.strftime("%Y-%m-%d %H:%M", time.localtime(html.stat().st_mtime))
                if html.exists()
                else None
            ),
            "missing_app": [],
            "in_app_not_listed": [],
        }
        if not html.exists():
            report["courses"].append(entry)
            continue

        all_links, page_title = listing_links(html)
        entry["page_title"] = page_title
        links = all_links
        if not args.include_mock:
            links = {
                u: v
                for u, v in all_links.items()
                if v["type"] in REAL_TYPES and not v["mock"] and v["type"] != "unite"
            }

        shipped = app.get(slug, {})
        for url, meta in sorted(
            links.items(), key=lambda kv: (kv[1]["period"] or "", kv[1]["label"])
        ):
            if url in shipped:
                continue
            cfg = cfg_by_url.get(url)
            skipped = skipped_by_url.get(url)
            entry["missing_app"].append(
                {
                    "source_url": url,
                    "label": meta["label"],
                    "type": meta["type"],
                    "period": meta["period"],
                    "in_config": bool(cfg),
                    "config_status": cfg.get("status") if cfg else None,
                    "skipped_reason": skipped.get("reason") if skipped else None,
                }
            )
            report["totals"]["missing_app"] += 1

        for url, meta in sorted(shipped.items()):
            if url in all_links:
                continue
            if not args.include_mock and (meta.get("mock") or meta.get("type") not in REAL_TYPES):
                continue
            prov = provenance_for(slug, url, meta)
            entry["in_app_not_listed"].append(prov)
            report["totals"]["in_app_not_listed"] += 1
        report["courses"].append(entry)

    if args.json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
        return 0

    for c in report["courses"]:
        print(f"\n=== {c['course_slug']} ({c.get('cached_at') or 'NO CACHED PAGE'})")
        if not c["cached"]:
            continue
        if c["missing_app"]:
            for m in c["missing_app"]:
                if m["in_config"]:
                    state = f"in_config:{m['config_status']}"
                elif m.get("skipped_reason"):
                    state = f"skipped:{m['skipped_reason']}"
                else:
                    state = "NOT_IN_CONFIG"
                print(
                    f"  MISSING_APP [{state:22}] {m['period'] or '-':10} "
                    f"{m['type']:10} {m['label'][:32]:32} {m['source_url']}"
                )
        else:
            print("  MISSING_APP: none")
        for p in c["in_app_not_listed"]:
            print(f"  IN_APP_NOT_LISTED  {(p['exam'] or p.get('examId') or '?')}: {p['sourceUrl']}")
            print(
                f"      cached={p['cached']} page_title={p['pageTitle']!r} "
                f"published={p['published']} scraped_at={p['scrapedAt']}"
            )
    print(
        f"\ntotals: missing_app={report['totals']['missing_app']} "
        f"in_app_not_listed={report['totals']['in_app_not_listed']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
