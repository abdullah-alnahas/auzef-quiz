#!/usr/bin/env python3
"""Add newly listed real exams from cached course pages to config/exams.json.

Complements add_p1_sets.py (which promotes mocks/units). This script is for
real exam sittings that appear after the initial crawl, e.g. the new
"2026-27 Vize Soruları" / "2025-26 Büt Soruları" links in Dec 2026.

Workflow:
  1. Refresh app course pages (see audit_coverage.py --emit-course-urls).
  2. python3 scripts/sync_course_listings.py            # dry-run preview
     python3 scripts/sync_course_listings.py --apply
  3. Fetch the emitted URL list, then run parse_all.py.

Idempotent: entries are keyed by URL; existing config and skipped URLs are
never re-added. By default only non-mock real exams are considered.
"""

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONFIG = ROOT / "config"

sys.path.insert(0, str(Path(__file__).resolve().parent))
from audit_coverage import (  # noqa: E402
    CACHE,
    REAL_TYPES,
    app_course_ids,
    listing_links,
    load_course_map,
)
from common import sha1  # noqa: E402
from parse_all import slugify_label  # noqa: E402


def main() -> int:
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    ap.add_argument("--course", action="append", default=[])
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--include-mock", action="store_true")
    ap.add_argument("--apply", action="store_true", help="write config/exams.json")
    ap.add_argument(
        "--out",
        default=str(CONFIG / "fetch_new.txt"),
        help="fetch list output path (default config/fetch_new.txt)",
    )
    args = ap.parse_args()

    courses = load_course_map()
    if args.course:
        selected = args.course
    elif args.all:
        selected = sorted(courses)
    else:
        selected = app_course_ids()

    cfg = json.loads((CONFIG / "exams.json").read_text(encoding="utf-8"))
    have = {e["url"] for e in cfg.get("exams", [])}
    have |= {s["url"] for s in cfg.get("skipped", [])}

    added = []
    for slug in selected:
        course = courses.get(slug)
        if not course:
            print(f"unknown course: {slug}", file=sys.stderr)
            continue
        html = CACHE / (sha1(course["page_url"]) + ".html")
        if not html.exists():
            print(f"no cached page for {slug}; refresh it first", file=sys.stderr)
            continue
        links, _ = listing_links(html)
        for url, meta in sorted(
            links.items(), key=lambda kv: (kv[1]["period"] or "", kv[1]["label"])
        ):
            if url in have:
                continue
            if not args.include_mock:
                if meta["type"] not in REAL_TYPES or meta["type"] == "unite" or meta["mock"]:
                    continue
            period = meta["period"] or "unknown"
            provisional = (
                f"{meta['type']}-{period}" if period != "unknown" else slugify_label(meta["label"])
            )
            entry = {
                "label": meta["label"],
                "type": meta["type"],
                "period": period,
                "mock": bool(meta["mock"]),
                "url": url,
                "course": course["course"],
                "course_slug": slug,
                "provisional_slug": provisional,
                "status": "fetch_missing",
            }
            added.append(entry)
            have.add(url)
            print(f"+ [{slug}] {meta['label']} ({meta['type']}, {period}) {url}")

    if not added:
        print("no new listings")
        return 0

    out_path = Path(args.out)
    if args.apply:
        cfg.setdefault("exams", []).extend(added)
        (CONFIG / "exams.json").write_text(
            json.dumps(cfg, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
        out_path.write_text("\n".join(e["url"] for e in added) + "\n", encoding="utf-8")
        print(f"added {len(added)} exams to config/exams.json")
        print(f"fetch list: {out_path}")
    else:
        print(f"dry-run: would add {len(added)} exams (use --apply)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
