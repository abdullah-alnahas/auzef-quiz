# HANDOFF

_Last updated: 2026-12-16_

## Goal

Bilingual Turkish → Arabic AUZEF exam corpus and the offline PWA in this repo.
The current request: **translate every exam**, and add **a link from each exam
to its original Lolonolo page**.

## Status at a glance

| Metric | Value |
| --- | --- |
| App courses | 10 |
| App exams shipped | 356 (all translated) |
| Parsed exams in corpus | 778 |
| Translation done files | 374 |
| Remaining parsed exams | 408 (~56,570 items) |

- **All exams of the 10 app courses are translated** (356/356). There is no
  untranslated parsed exam left in the app's courses.
- The wider corpus (43 other courses) is in progress: 8 exams translated so
  far, 408 remaining.
- The app is live at https://abdullah-alnahas.github.io/auzef-quiz/ and the
  latest deploy workflow run succeeded.

## Delivered in this session

- Refreshed the 10 course index pages and added 16 newly listed sittings
  (9 × 2026-2027 Vize, 7 × 2025-2026 Bütünleme); app went 337 → 351 → 356.
- Translated the 5 remaining Anatomi exams (2019–2021), so every app-course
  exam is translated.
- Added an **external-link button (↗)** in the quiz header that opens the
  exam's `sourceUrl` on Lolonolo in a new tab (`noopener noreferrer`). Hidden
  for combined sessions, which have no single source URL.
- New reusable tooling (see below) and `scripts/README.md`.
- Fixed `parse_all.py` so a re-parse keeps the original `scraped_at` instead
  of rewriting every canonical JSON file.
- Hardened the bookmark e2e test to wait for the IndexedDB write before
  reloading (removed a pre-existing flake).
- Verified: vitest 73, TypeScript clean, build 19.58 kB gzip JS, Playwright 21,
  pytest 52, all translation batches `OK`.

Key commits: `d3bc213` (tooling + 16 sittings), `98995ce` (source link),
`a0d655c` (Anatomi translations), `ddc952c`/`c3dbf56`/`1a74d31`/`733b709`
(wider-corpus translations).

## How to resume the translation work

1. List the remaining exams (always derive from disk, never from memory):

   ```bash
   /usr/bin/python3 - <<'EOF'
   import json, glob
   from pathlib import Path
   done={Path(f).stem for f in glob.glob("output/.translate/done/*.json")}
   cfg=json.load(open("config/exams.json"))["exams"]
   rem=[e for e in cfg if e.get("status")=="parsed"
        and f"{e['course_slug']}__{e.get('slug') or e.get('provisional_slug')}" not in done]
   print(len(rem))
   EOF
   ```

2. Pick exams, read `output/.translate/queue/<course_slug>__<exam_slug>.json`,
   translate every `tr` string to MSA following `config/translation_brief.md`
   and `output/glossary.json`.
3. Write `output/.translate/done/<same id>.json` echoing `source_hash`
   verbatim, containing every id exactly once (optional `review` object for
   ambiguous items).
4. Validate: `/usr/bin/python3 scripts/check_batch.py <exam_id> ...` must print
   `OK` for each. Common fix: pure-number options get an Arabic unit/word
   (e.g. `8 نقاط`, `1962 م`) so the Arabic-ratio check passes; Latin terms get
   short Arabic glosses or are dropped when an Arabic term exists.
5. Commit the done files. When enough are ready:
   `/usr/bin/python3 scripts/render_all.py` then
   `node --experimental-strip-types tools/ingest/cli.ts`, then tests, commit
   `output/` and `public/data`, push.

**Pending merge:** the 8 wider-corpus translations are committed as done files
but not yet merged/rendered/ingested. The app still shows the 356 app-course
exams.

## Environment notes

- Use `/usr/bin/python3` (3.14 here) for bs4/lxml scripts.
- Python Playwright is currently broken (system Python upgrade). For fetching,
  use the Node/CDP path: `node scripts/fetch_cdp.mjs <url-list> [--force]`.
  `scripts/fetch_batch.py` delegates to it automatically when Python
  Playwright cannot import.
- Obscura CDP browser: `/home/abdullah/Documents/hdd/notebook/obscura`, started
  with `obscura serve --port 9222 --workers 1 --host 127.0.0.1 --stealth
  --obey-robots --storage-dir output/.browser`. It was stopped at the end of
  the session; start it before fetching. One navigation at a time.
- Sub-agents currently fail with "Free usage limit reached" for this
  workspace, so translation runs in the main agent, one exam at a time.
- The untracked user file `WhatsApp Ptt 2026-12-14 at 18.46.50.ogg` in the repo
  root must be left untouched.

## Tooling added

- `scripts/fetch_cdp.mjs` — Node/CDP fetcher sharing the HTML cache.
- `scripts/audit_coverage.py` — compares course listings with the app/config;
  `IN_APP_NOT_LISTED` gives provenance for shipped exams.
- `scripts/sync_course_listings.py` — adds newly listed real sittings to the
  config and emits a fetch list.
- `scripts/README.md` — full workflow documentation.
- `config/fetch_courses.txt`, `config/fetch_new.txt` — URL lists for the last
  course refresh and new sittings.

## Open decisions / known issues

- **English-medium exams** (`yabancidil`, `ingilizce`): the source content is
  English, not Turkish. No policy has been fixed yet; they were skipped.
  Suggest keeping the English stem and giving Arabic instructions/glosses, or
  skipping them as out of scope.
- Some source queues are corrupted (e.g. `ataturk-ilkeleri-ve-inkilap-tarihi-2__final-2020`,
  `sosyolojiye-giris__final-2014-2017`) with concatenated questions/options.
  They were translated verbatim with `review` notes; the source cannot be split
  without guessing.
- 4 done files are orphans (no matching parsed exam); `translate_io.py --build`
  reports them and keeps them.
- Two stale `public/data/exams` files were deleted during ingest cleanup.

## Verification commands

```bash
npm test
./node_modules/.bin/tsc --noEmit        # npm run lint wrapper is unreliable here
npm run build
npx playwright test
/usr/bin/python3 -m pytest tests -q
/usr/bin/python3 scripts/check_batch.py <exam_id> ...
```
