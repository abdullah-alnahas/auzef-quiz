# Handoff — AUZEF Quiz PWA ("The Reading Room") + translation corpus

_Last updated: 2026-12-17_ · Repo: `/home/abdullah/Documents/hdd/auzef-lolonolo`

## Status at a glance

| Item | Current state |
| --- | --- |
| Live app | https://abdullah-alnahas.github.io/auzef-quiz/ |
| Latest deploy | **success** — workflow `50027965765` on `f93c152` |
| Branch | `main` (clean except the untracked `.ogg` file); `feat/concept-parity` merged |
| App manifest | 10 courses · 356 exams · 6,866 questions (all translated) |
| Config corpus | 1,109 entries: 778 parsed, 226 fetch_missing, 101 skipped_quality, 4 duplicate_content |
| Translation done files | 379 total: 356 app + 19 wider-corpus parsed + 4 orphan |
| Remaining parsed exams | **403 exams / 56,109 items** across 43 wider-corpus courses |
| Pending merge | **19 wider-corpus translations are done files only — not rendered/ingested** (per user request, do not run the pipeline until asked) |

- The "Reading Room" concept is **ported into the Preact PWA and deployed**.
  `concept.html` remains the standalone design prototype/reference.
- The app is offline-first, static GitHub Pages, Arabic UI by default with a Turkish toggle,
  hash routing, no backend/accounts.
- Current working tree should only show the untracked
  `WhatsApp Ptt 2026-12-14 at 18.46.50.ogg` — leave it untouched.

## Mission / current request

- Translate every exam in the corpus to Arabic MSA (Turkish source verbatim; never alter
  answers/choices or drop questions; flag uncertainty with `review` notes).
- Add a link from each exam to its original Lolonolo page.
- Re-imagine the app UI as "The Reading Room" (warm-paper reading room, calm typography),
  reading real exam data. This design is now shipped in the PWA.

## What is shipped

### Reading Room parity in the PWA

- Concept palette (warm-paper light + warm-dark themes), embedded offline webfonts
  (`src/fonts/`, 8 WOFF2 files ~379 KB, precached by the service worker), shared
  masthead/footer with theme + language toggles, inline SVG icons, print and
  reduced-motion CSS.
- Concept markup across all screens: home (search, course list, footer stats, resume
  card), course (scope sections, combined-scope cards, exam search, downloads),
  quiz (sticky topbar, question card, Arabic show/hide, bottom nav, bookmark, source
  link), question-map dialog, and results (score ring, stats, filter tabs, review
  details).
- Arabic-first default; Turkish toggle flips `html lang/dir` and strings; both theme
  and language persist and are applied pre-paint by `index.html`.
- Fixed during parity work: results-page mobile horizontal overflow, light-theme warn
  contrast (`.rn-label`), and e2e selectors for the two-button masthead / combined
  cards.
- Recent commits: `d802e3e` (UI port), `16d3250` (e2e selectors), `5b4915f` (handoff).

### PWA capabilities

- Five scope toggles: `vize`, `vize-deneme`, `final`, `final-deneme`, `unit`.
  `butunleme` folds into `final`; mock final/bütünleme into `final-deneme`; mock/unit
  excluded from real-exam groups.
- Practice (instant feedback, locks after one answer) and Exam simulation (correctness
  revealed on submit); combined scope sessions keep source question IDs and show the
  source exam.
- Offline service worker, per-exam/course downloads, bookmarks, session/attempt
  persistence in IndexedDB, storage-failure banner, source-exam external link.
- `public/data` is generated and committed; raw cache/queues/logs are untracked.

### Translation work already delivered

- All 356 app-course exams translated.
- 19 wider-corpus exams translated as done files (including the 5 added on 2026-12-17:
  `ustun-zekali-ve-yetenekli-cocuklar-ve-egitimleri__vize-2021-2022`,
  `gelisim-psikolojisi__final-2020`, `gelisim-psikolojisi__vize-2021`,
  `cocuk-edebiyati__final-2021-2`,
  `koruyucu-ruh-sagligi-ve-dayaniklilik__final-2021-2022`).
- Commits: `964500a` (3 exams, 269 items), `f93c152` (2 exams, 192 items). Earlier
  commits include `d3bc213` (tooling + 16 sittings), `98995ce` (source link),
  `a0d655c` (Anatomi translations), `ddc952c`/`c3dbf56`/`1a74d31`/`733b709`
  (wider-corpus translations).

## Verification

Current commands and last results:

```bash
npm test                                  # vitest: 8 files, 73 tests passed
./node_modules/.bin/tsc --noEmit          # clean (npm run lint wrapper unreliable)
npm run build                             # Ok; JS 69.23 kB (23.31 gzip), CSS 32.97 kB (6.77 gzip)
npx playwright test                       # 21 passed (webServer builds + previews)
/usr/bin/python3 -m pytest tests -q       # 52 passed
/usr/bin/python3 scripts/check_batch.py <exam_id> ...   # must print OK
node scripts/audit-concept.mjs            # concept audit; needs static server on :8124
```

- Playwright covers home/course/quiz/results, theme/lang, bookmarks, offline downloads,
  combined scopes, source link, storage failures, axe accessibility on home/quiz/results,
  and mobile/desktop overflow. The app has axe coverage via
  `e2e/app.spec.ts` / `e2e/edge.spec.ts`.
- `npm run build` runs `tsc --noEmit && vite build`; fonts are emitted and listed in the
  generated service-worker precache.

## Data facts (verified from `public/data`)

- `manifest.json`: 10 courses, 356 exams, 6,866 questions.
  Types: final 127, vize 99, bütünleme 44, ünite 86; `mock: true` on 110.
- Exam JSON shape: `questions[] { id, number, turkish{text,images},
  arabic{text,images}, choices[]{letter,turkish,arabic}, answer ("A"–"E" | null),
  answerUnknown, review[], tables[] }`.
- 0 tables, 0 images in shipped corpus (render paths exist but unexercised).
- 217 questions carry review translation notes; exactly 1 question has `answer: null`.
- Longest stems: 994 chars TR / 847 chars AR.
- Scope mapping: ünite→unit, mock vize→vize-deneme, mock other→final-deneme, rest
  vize/final (bütünleme folds into final).

## Translation backlog — how to resume

1. List remaining exams from disk (never from memory):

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

   Current result: **403**.

2. Pick exams (smallest remaining parsed, excluding English-medium `yabancidil`):
   `sosyolojiye-giris__final-2021` (96 items),
   `ustun-zekali-ve-yetenekli-cocuklar-ve-egitimleri__final-2021-2022` (96),
   `cocuk-gelisimi-arastirmalari__vize-2022` (101), `bat__final-2021` (102).
   Read `output/.translate/queue/<course_slug>__<exam_slug>.json` and translate every
   `tr` string to MSA following `config/translation_brief.md` and `output/glossary.json`.

3. Write `output/.translate/done/<same id>.json` echoing `source_hash` verbatim,
   containing every id exactly once (optional `review` object for ambiguous items).
   Preserve newline counts in stems as `\n`.

4. Validate: `/usr/bin/python3 scripts/check_batch.py <exam_id> ...` must print `OK` for
   each. Common fix: pure-number options get an Arabic unit/word (e.g. `8 نقاط`,
   `1962 م`) so the Arabic-ratio check passes; Latin names get Arabic forms/glosses.

5. Commit only the done files in small batches and push.

6. **Pending render/ingest (19 wider done files):** when the user wants it:
   `/usr/bin/python3 scripts/render_all.py`, then
   `node --experimental-strip-types tools/ingest/cli.ts`, then tests, commit
   `output/` and `public/data`, push. The app still shows the 356 app-course exams
   until this is run.

## Known issues / open decisions

- **English-medium exams** (`yabancidil`, `ingilizce`): source content is English, not
  Turkish. No policy fixed yet; they were skipped. Suggest keeping the English stem and
  giving Arabic instructions/glosses, or declaring them out of scope.
- Some source queues are corrupted (e.g.
  `ataturk-ilkeleri-ve-inkilap-tarihi-2__final-2020`,
  `sosyolojiye-giris__final-2014-2017`) with concatenated questions/options. They were
  translated verbatim with `review` notes; the source cannot be split without guessing.
- **4 orphan done files** have no matching parsed exam/queue:
  `anatomi__vize-2022-2023-2`, `anatomi__vize-2023-2024-2`,
  `cocuk-gelisimi-uygulamalari-i__vize-2024-2025`,
  `okul-oncesi-donemde-duyu-egitimi__2021-vize-deneme-sinavi`.
  `translate_io.py --build` reports them and keeps them.
- Sub-agents fail in this workspace with "Free usage limit reached"; translation runs in
  the main agent, one exam at a time.
- Python Playwright under system `/usr/bin/python3` (3.14) is broken; use Node Playwright
  or `node scripts/fetch_cdp.mjs`.
- Obscura CDP browser (if fetching): `/home/abdullah/Documents/hdd/notebook/obscura`,
  start with `obscura serve --port 9222 --workers 1 --host 127.0.0.1 --stealth
  --obey-robots --storage-dir output/.browser`; stopped at end of session. One
  navigation at a time.

## Tooling added (see `scripts/README.md`)

- `scripts/fetch_cdp.mjs` — Node/CDP fetcher sharing the HTML cache.
- `scripts/audit_coverage.py` — compares course listings with app/config.
- `scripts/sync_course_listings.py` — adds newly listed real sittings to config and
  emits a fetch list.
- `config/fetch_courses.txt`, `config/fetch_new.txt` — URL lists for last refresh.
- `scripts/audit-concept.mjs` — re-runnable concept audit harness.
- `scripts/check_batch.py`, `scripts/render_all.py`, `tools/ingest/cli.ts` — translation
  validation, rendering and ingestion pipeline.

## Concept prototype (historical reference)

`concept.html` is the original single-file, dependency-free vanilla JS/CSS prototype that
reads `./public/data/manifest.json` and `./public/data/exams/{examId}.json` at runtime
(`DATA_BASE = "./public/data/"`). It is **592,803 bytes (~579 KiB)** including embedded
fonts, current sha256 `d58a33b95dd602c01a8800299b4fce192e317ddc4b59f14df1acffb42374720a`.

Run it from repo root so `./public/data` resolves:

```bash
cd /home/abdullah/Documents/hdd/auzef-lolonolo
python3 -m http.server 8123   # open http://localhost:8123/concept.html
```

- The production implementation is the Preact PWA in `src/`; do not edit `concept.html`
  as part of app work unless intentionally updating the prototype.
- `CONCEPT_AUDIT.md` records a ux-audit-framework-v2 gate PASS with 0 axe violations
  across 16 runs, but that run was against an earlier concept revision
  (`concept.html` sha `ddd33e9b…`, 582,388 bytes). Re-run `node scripts/audit-concept.mjs`
  if auditing the current prototype; app accessibility is covered by Playwright axe tests.
- Items that were open for the concept prototype (optional roving tabindex for choices,
  print stylesheet exercise, resume card finished sessions, concept-local quota handling,
  concept-local session href fragility, concept lacked service worker) are **not app
  blockers**: the PWA has print/reduced-motion CSS, inline SVG icons, footer privacy
  note, per-course exam search, storage error handling, and a service worker.
