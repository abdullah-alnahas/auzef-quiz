# Handoff — `concept.html` redesign ("The Reading Room")

Date: 2026-12-16 · Repo: `/home/abdullah/Documents/hdd/auzef-lolonolo` · Status: **design complete, ported to the PWA, verified and audited**
Full audit: `CONCEPT_AUDIT.md` (ux-audit-framework-v2, gate PASS, 0 axe violations across 16 runs).
Re-run with `node scripts/audit-concept.mjs` (needs the static server on :8124).

## Mission (user request)

Re-imagine the website design from scratch; the current app UI is "ugly, non-friendly,
not suitable for reading/studying". Deliverable: **one single-file HTML** expressing the
new concept. It must read the *real* exam data so it is a working concept, not a mockup.

Context: repo is an offline-first AUZEF past-exam study PWA (Preact+TS in `src/`,
deployed to GitHub Pages). Bilingual: Turkish (LTR) originals + Arabic (RTL) translations;
Arabic-first UI by default. Modes: Practice (instant feedback) and Exam simulation
(feedback only after submit). No accounts/backend.

## Deliverable

`concept.html` (repo root, ~69 KB, zero dependencies, no build step). Vanilla JS + CSS in
one file. Reads `./public/data/manifest.json` and `./public/data/exams/{examId}.json` at
runtime (`DATA_BASE = "./public/data/"`, overridable by editing that constant).

### Run / verify

```bash
cd /home/abdullah/Documents/hdd/auzef-lolonolo
python3 -m http.server 8123        # must serve from repo root so ./public/data resolves
# open http://localhost:8123/concept.html
```

A server was left running on port **8123** (background job `proc://python3-http-2`,
pid 2530568). If dead, restart as above. Browser checks were done through the eval
`browser` namespace (tab name `"concept"`); the eval kernel was reset between turns, so
re-open the tab (`await browser.open({ name: "concept", url: … })`) before driving it.
Opening via `file://` intentionally shows the error view (fetch blocked) — that is the
designed fallback, not a bug.

## What was built (all inside concept.html)

CSS banner sections: 1 tokens · 2 base · 3 masthead/footer · 4 controls · 5 home ·
6 course · 7 quiz · 8 results · 9 dialogs/error · 10 motion/print.
JS banner sections: 1 i18n · 2 state · 3 data · 4 session engine · 5 router ·
6 shared fragments · 7 home · 8 course · 9 quiz · 10 results · 11 error · 12 dialogs ·
13 event delegation · 14 boot.

- **Design language**: warm-paper light theme (`--bg #f6f3ec`, `--surface #fffdf8`,
  `--ink #221e17`, accent forest green `#1f6b4d`) and warm-dark theme (`#171512`,
  accent `#7cc7a1`). Serif display + serif question stems (`Iowan Old Style/Palatino/Georgia`;
  Arabic stems `Amiri/Noto Naskh Arabic`), system sans for UI. Hairline borders, soft
  shadows, pill buttons, 44 px targets, `--measure: 66ch` reading column. Logical CSS
  properties everywhere so RTL mirrors automatically.
- **Views / routes** (hash router): `#/` home (search, indexed course list, resume card,
  corpus stats footer) · `#/course/{courseId}` (scope sections النصفي / النصفي التجريبي /
  النهائي+التكميلي / النهائي التجريبي / الوحدات; exam cards; dashed "combined scope"
  start card per section) · `#/quiz/{practice|exam}/{examId}` and
  `#/quiz/{mode}/scope/{courseId}/{g1,g2}` · `#/results/{sessionKey}`.
- **Quiz**: sticky top bar (title, position, progress bar), question card (number medallion,
  bookmark ☆/★, Arabic show/hide "ع" toggle), TR stem block (`dir=ltr`), AR block in tinted
  panel (`dir=rtl`), stacked TR-over-AR choice rows with letter medallions, practice mode
  locks + reveals correct/wrong immediately, exam mode records silently with toggle-off,
  fixed bottom nav (prev / map ▦ / next|submit|finish), submission confirm dialog quoting
  unanswered count, quit dialog when answers exist.
- **Question map dialog**: grid of numbered cells colored answered/correct/wrong/current,
  ★ for bookmarks, legend; click jumps.
- **Results**: SVG score ring (percent over scored keys only), stat grid
  (correct/incorrect/unanswered/unknown-key), filter tabs (all/incorrect/unanswered/bookmarked),
  `<details>` review list with marked chosen vs correct choices, translation-review notes,
  source-exam label, retry button.
- **i18n**: full AR + TR catalogs mirroring `src/i18n.ts` plus new keys
  (`unitExam`, `unitQuestion`, `quitTitle/Body/Keep/Leave`, `arMissing`, `resumeWhat`,
  `conceptNote`, …). Language toggle flips `html lang/dir` and re-renders. Turkish names
  wrapped in `<bdi lang="tr">` (fixes the year-reorder bidi class of bugs).
- **State** (localStorage, concept-grade): prefs (`auzef-concept:prefs` = lang/theme/showArabic),
  bookmarks set, per-session answers under `auzef-concept:s:{mode}|{examIds,…}`, and a
  last-session pointer for the home resume card. Reload/resume works.
- **Theming**: light/dark toggle in header; `prefs.theme === "system"` follows
  `prefers-color-scheme` with a live listener. Pre-paint script avoids theme flash.
- **Error view**: friendly panel with `python3 -m http.server` hint + retry when fetch fails.

## Data facts (corpus, verified)

- `public/data/manifest.json`: 10 courses, 356 exams, 6,866 questions.
  Exam types: final 127, vize 99, bütünleme 44, ünite 86; `mock: true` on 110.
- Exam JSON shape: `questions[] { id, number, turkish{text,images}, arabic{text,images},
  choices[]{letter,turkish,arabic}, answer ("A"–"E" | null), answerUnknown, review[], tables[] }`.
- 0 tables, 0 images in shipped corpus (render paths exist but unexercised); 207 questions
  carry `review` translation notes; exactly 1 question has `answer: null`; longest stems
  ≈ 721 chars TR / ≈ 1000 chars AR. Scope mapping used by the concept: ünite→unit,
  mock vize→vize-deneme, mock other→final-deneme, rest vize/final (bütünleme folds into final).

## Verified in headless Chromium (evidence)

Second sweep (2026-12-16, port **8124**, supervised service `concept-http`; the old 8123
server had hung accepting-but-not-answering — kill stragglers with
`pkill -f "http.server 8123"` if it reappears):

- Dark theme: home + quiz screenshots `/tmp/c-home-dark2.png`, `/tmp/c-quiz-dark.png`;
  letter medallions and feedback tints keep contrast in both themes.
- Turkish UI: `html lang=tr dir=ltr`, brand left, arrows mirrored, "Dersler / 16 sınav ·
  366 soru" (`/tmp/c-home-tr-dark.png`).
- Mobile 390 px: zero horizontal overflow (`scrollWidth === clientWidth`); quiz nav fits;
  course rows place name+arrow on one row with meta beneath (`/tmp/c-home-mobile2.png`).
- Combined scope start from course page: title "مُجمّع من 5 امتحانات", 117 questions
  (5 vize exams summed correctly).
- Question map: after answering 2 exam-mode questions, `.map-cell.answered === 2`
  (earlier "answered: 1" reading was an automation race, not a product bug).
- No-key question (`anatomi__butunleme-2021` q35): neutral `.feedback.unk` panel reading
  "مفتاح الإجابة غير متوفر", no correct/wrong choice marking, map cell stays "answered".
- Translation-review note renders on flagged question
  (`sosyal-duygusal-gelisim__…-final-deneme-sinavi-11` q2).
- Bookmark star persists into results; filter "المحفوظة" shows exactly the 1 starred item.
- Retry from a freshly loaded results URL returns to Q1 with answers cleared
  (requires `current = session` inside `resultsView` — now in place).
- Error view on `#/course/nope` (title + retry button + `python3 -m http.server` hint);
  unknown routes fall back to home instead of erroring.

First sweep (earlier session, port 8123):

- Home: 10 course rows render with real counts; search input present; footer corpus stats.
- Course (`#/course/anatomi`): scopes "النصفي" (5 exams) + "النهائي + التكميلي" (11), 18 cards.
- Practice (`#/quiz/practice/anatomi__final-2019`): 5 choices, AR block present; picking B
  on a A-answer question renders feedback "خطأ" + correct-answer detail; correct/wrong
  classes applied; revealed choices disabled; state survives reload (resume works).
- Exam flow: answered 2, map dialog showed 20 cells, jumped to last cell, submit raised
  confirm "لديك 19 سؤالًا بلا إجابة…", confirming produced results: score "1 / 20 صحيح",
  ring 5٪, stats [1, 0, 19, 0], 20 review items, 4 filter tabs.
- Measured fixes landed: TR/AR choice texts stack vertically (`stacked: true`); at full
  scroll the last card line clears the fixed nav (`clears: true`).
- Screenshots on disk: `/tmp/concept-course.png`, `/tmp/concept-quiz2.png`,
  `/tmp/concept-results.png` (older `/tmp/concept-quiz.png` predates the choice-stacking fix).
- JS syntax validated by extracting the inline script and `new Function(...)` — OK.

## Fixed during verification

First pass:

1. Footer/stat labels printed a stray "0" (`t("examsCount",{n:0})` interpolated the count
   twice) → added unit-only keys `unitExam`/`unitQuestion` and switched all six call sites.
2. Choice TR/AR spans were inline (one cramped line) → `.choice .body` is a flex column,
   `.tr`/`.ar` are blocks.
3. Bottom-nav clearance increased (`quiz-main` padding-bottom 120→140px) + safe-area inset.

Second pass:

4. No-key questions were marked "wrong" in practice feedback, in the map, and in review
   even though no key exists → neutral `.feedback.unk` panel, unmarked choices, map cell
   stays "answered", review tags suppressed (`q.data.answer &&` guard).
5. Retry on a freshly loaded results URL did nothing (`current` was null) → `resultsView`
   now assigns `current = session`.
6. Mobile course rows put the arrow on its own line → explicit grid-row/column placement
   under the 560px media query (verified: name+arrow same row, meta beneath).
7. Removed dead `const revealed` in `reviewItem()` and the superseded `examsCount` /
   `questionsCount` i18n keys from both catalogs.

## Open work (next agent)

Everything below is untouched by both sweeps — the design itself is verified end to end;
what remains is hardening:

1. Keyboard story for choices: audit passed with plain buttons + `aria-pressed` (Tab reaches
   every choice with a visible ring; dialogs trap and return focus). Roving tabindex /
   arrow-key navigation inside the choice group is an optional upgrade.
2. Print stylesheet never exercised (reduced-motion verified: 0s transitions).
3. Home resume card also offers already-finished sessions (reopens at the last question);
   minor UX polish, deliberate for now.
4. Tracked Minor FAILs with dispositions in `CONCEPT_AUDIT.md` §2: VIS-04 iconography
   (mixed glyphs), TRU-02 (no privacy/contact note), IA-03 (no per-course exam filter).
5. `saveSessionState` swallows quota errors silently; combined scopes store full question
   objects (hundreds of KB worst case) — acceptable for a concept, flag before
   productizing.
6. Results "back to courses" href derives courseId via `examId.split("__")[0]` — works for
   current slugs, fragile by construction; passing courseId through the route would be
   sturdier.
7. No service worker / download-states by design in the concept (plumbing, not design).

## Non-goals / constraints carried forward

- Do not touch `src/`, `public/data/`, or the PWA pipeline; the concept is additive.
- Keep it single-file and dependency-free; system font stacks only (offline-first ethos).
- Arabic remains the default locale; respect `dir`/`lang` and `<bdi>` isolation rules.

---

# Translation Handoff (previous session)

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
- **Ported "The Reading Room" concept into the Preact PWA** (`feat/concept-parity`):
  concept palette + embedded offline webfonts (`src/fonts`), shared masthead/
  footer with theme and language toggles, inline SVG icons, concept markup for
  home/course/quiz/navigator/results, print and reduced-motion CSS.
- Verified: vitest 73, TypeScript clean, build 23.30 kB gzip JS + 6.69 kB gzip
  CSS with fonts precached, Playwright 21, pytest 52, all translation batches `OK`.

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
