# Corpus pipeline & tools

All corpus work lives in this folder. Raw HTML, browser state, logs and
translation queues are untracked (see `.gitignore`); canonical JSON (`output/.cache/json/`),
done translations (`output/.translate/done/`), rendered Markdown (`output/<course>/`) and
`public/data/` are tracked.

Use `/usr/bin/python3` (has `bs4`/`lxml`); default `python3` may differ.

## Browser / fetching

Start the Obscura CDP proxy (see `PLAN.md`):

```bash
/home/abdullah/Documents/hdd/notebook/obscura serve \
  --port 9222 --workers 1 --host 127.0.0.1 --stealth --obey-robots \
  --user-agent "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36" \
  --storage-dir output/.browser
```

Fetch URL lists (one per line) into `output/.cache/html/<sha1(url)>.html`:

```bash
# Node/CDP fetcher (primary when Python Playwright is unavailable)
node scripts/fetch_cdp.mjs config/fetch_new.txt
node scripts/fetch_cdp.mjs config/fetch_courses.txt --force   # refresh cached pages

# Batch wrapper: uses fetch_many.py when Python Playwright imports, else
# automatically delegates to fetch_cdp.mjs; --force refetches cached URLs.
/usr/bin/python3 scripts/fetch_batch.py config/fetch_new.txt --cap 90 --wait 4
```

`fetch_cdp.mjs` skips cached pages > 2 KB unless `--force`; one navigation at a
time, retries, challenge detection/backoff, blocks `media,image,font`.
Environment: `OBSCURA_CDP` (default `http://127.0.0.1:9222`), `FETCH_TIMEOUT`
seconds (default 60), `FETCH_WAIT` ms (default 4000), `FETCH_BLOCK`.

Only fetch URLs that are missing; never refetch already completed exam pages.

## Coverage & provenance audit

`audit_coverage.py` compares cached course pages with the shipped app
(`public/data`) and canonical config (`config/exams.json`). Default scope is
shipped app courses and real exams (mock/unit excluded).

```bash
/usr/bin/python3 scripts/audit_coverage.py
/usr/bin/python3 scripts/audit_coverage.py --course ilkokula-hazirlik --json
/usr/bin/python3 scripts/audit_coverage.py --all --include-mock
```

Output per course:
- `MISSING_APP`: listed real exam not in the app (with `NOT_IN_CONFIG`,
  `in_config:<status>`, or `skipped:<reason>`).
- `IN_APP_NOT_LISTED`: shipped exam absent from the current listing, with source
  URL, cached page title, published time and scraped time — useful to explain
  where any exam came from.

Refresh the cached course pages before auditing or syncing:

```bash
/usr/bin/python3 scripts/audit_coverage.py --emit-course-urls > config/fetch_courses.txt
node scripts/fetch_cdp.mjs config/fetch_courses.txt --force
```

## Adding newly listed sittings

```bash
# 1. Preview new real exams from refreshed course pages
/usr/bin/python3 scripts/sync_course_listings.py

# 2. Write them to config/exams.json and emit config/fetch_new.txt
/usr/bin/python3 scripts/sync_course_listings.py --apply \
  --course anne-baba-egitimi --course ilkokula-hazirlik   # omit --course for all app courses

# 3. Fetch only the new pages, then parse every configured exam
node scripts/fetch_cdp.mjs config/fetch_new.txt
/usr/bin/python3 scripts/parse_all.py

# 4. Build translation queues for the new exams
/usr/bin/python3 scripts/translate_io.py --build
```

`parse_all.py` reads HTML and rewrites canonical JSON; it carries existing
`*_ar` fields only on exact Turkish matches, applies quality/duplicate guards
and updates `config/exams.json` statuses. A `fetch_missing` status simply means
the page is not cached yet.

For mocks/units use `add_p1_sets.py` (or `sync_course_listings.py --include-mock`).

## Translation, render, ingest

Translation brief: `config/translation_brief.md`; glossary:
`output/glossary.json`. Each exam gets
`output/.translate/queue/<course_slug>__<exam_slug>.json` with `source_hash`
and items. Write `output/.translate/done/<same>.json` echoing `source_hash`
verbatim and every id once (optional `review` object for ambiguous items).
Validate batches, then merge/render/ingest:

```bash
/usr/bin/python3 scripts/check_batch.py <exam_id> [<exam_id> ...]
/usr/bin/python3 scripts/translate_io.py --merge
/usr/bin/python3 scripts/render_all.py      # renders Markdown + builds output/manifest.json
/usr/bin/python3 scripts/build_manifest.py  # explicit manifest rebuild if needed
node --experimental-strip-types tools/ingest/cli.ts   # output/**.md -> public/data/*.json

npm test && npm run lint && npm run build
npx playwright test
/usr/bin/python3 -m pytest tests -q
```

`render_all.py` only renders exams where all questions have `stem_ar` and
prunes Markdown for removed exams. `build_manifest.py` also records skipped
records and pipeline totals.

## Other helpers

- `state.py --json` — pipeline lifecycle snapshot (fetch/translation/render).
- `failed_fetch.py` — list/retry failed URLs from the manifest.
- `validate.py` — corpus integrity checks.
- `discover_courses.py`, `merge_p2.py` — course discovery for new programmes.
- `next_batches.py`, `p1_batches.py` — split remaining translation/fetch work.
