# UI/UX 360° Audit — `concept.html` ("The Reading Room")

**Framework:** ux-audit-framework-v2 · `/home/abdullah/Documents/hdd/prompt-library/ux-audit-framework-v2.md`
**Run:** 2026-12-16 · **Build:** repo `a20a632` + working tree, `concept.html` sha256 `ddd33e9b896a…` (582,388 bytes)
**Environment:** HeadlessChrome/158.0.8127.18 (Playwright, repo devDeps `@playwright/test ^1.49`, `@axe-core/playwright ^4.10`) · served `python3 -m http.server 8124` · roles: anonymous (only role)
**Harness:** `scripts/audit-concept.mjs` (re-runnable) · machine-readable: `/tmp/audit-concept-results.json`

---

## 1. Run summary (§5.2)

| Field | Value |
|---|---|
| audited_templates | 9 — home, course, quiz-practice, quiz-exam, results, error, empty-search, map-dialog, confirm-dialog |
| scope matrix | viewports 320/390/768/1280 · themes light/dark · locales ar (RTL, default) + tr (LTR) · data states: content, empty (zero-result search), error (bad course id, fetch-fail) |
| Tier-1 flows | practice run (answer → instant feedback → finish → results) and exam simulation (answer → submit guard → results → retry) |
| rules_evaluated | **90** |
| results | PASS **60** · FAIL **3** · N-A **25** · NEEDS-HUMAN **2** · BLOCKED-TEST 0 |
| fails_by_severity | Critical **0** · Major **0** · Minor **3** · Advisory 0 |
| baseline | first run for this template: findings snapshotted as EXISTING |
| **gate** | **PASS** — no NEW/REGRESSED Critical, no open Critical at all |
| next_actions | VIS-04 (12), TRU-02 (3), IA-03 (2) |

### Quick Pass (§7)

- [x] A11Y-02 names/roles/values — axe clean on 16 route×theme×locale runs; sampled names meaningful
- [x] A11Y-03 contrast AA in every theme — 0 violations; `incomplete` items (body gradient ≤7% accent tint, pseudo-element placeholders) reviewed by human against solid-token pairs (all ≥4.5:1)
- [x] A11Y-04 keyboard — Tab walk reaches every choice with visible ring (`solid 2px rgb(47,127,209)`); 0 traps; route change focuses `<main>`
- [x] A11Y-05 focus visible/not obscured — ring verified; `scroll-padding-top/bottom` set for sticky bars
- [n/a] A11Y-06 — no validating forms in concept
- [x] A11Y-07 reflow — 0 page-level overflow at 320/390/768/1280 × home/course/quiz; `initial-scale=1`, no zoom lock
- [x] A11Y-10 targets — 0 sub-24px interactive targets
- [x] OVL-01 dialogs — native `<dialog>.showModal()`, focus trapped over 12 Tabs, Esc closes, focus returns to trigger
- [x] RES-01 — 0 overflow failures across matrix
- [n/a] FRM-05 — no persisting forms beyond autosaved quiz answers (FBK-02 covers)
- [x] ERR-01 — only confirm-guarded action is exam submit (reversible: answers persist, retry resets)
- [x] NAV-04 — every overlay closes via control + Esc; error page links onward (retry + courses)
- [n/a] AUT-01 / TRU-04 — no auth, no conversion flows; 0 dark-pattern copy

### Performance proxies (lab, MED confidence; no field data exists)

| Metric | Value | Budget | Verdict |
|---|---|---|---|
| LCP (home, buffered) | 72 ms | ≤2.5 s | PASS |
| CLS (session buffered) | 0 | ≤0.1 | PASS |
| click→next-paint (course link) | 7 ms | INP ≤200 ms (field) | proxy PASS |
| External requests | **0** (fonts embedded base64) | — | PASS |
| Asset weight | 582 KB single file (510 KB embedded fonts) | declared: ≤1 MB, 0 requests | PASS |

---

## 2. Findings (tracked FAILs + NEEDS-HUMAN)

| # | Rule | Severity | Priority | Verdict | Evidence | Disposition |
|---|---|---|---|---|---|---|
| 1 | **VIS-04** Iconography | Minor | 12 (1×4 tmpl×T1) | FAIL | Mixed glyph sets: ☆★ (bookmark), ↗ (source), ▦ (map), ✓/✗ (feedback), ☀/☾ (theme), ع (Arabic toggle), →/← (back). No single import; sizes partly off-scale | DEFER — unify to one inline-SVG set when the concept graduates to the PWA |
| 2 | **TRU-02** Credibility hygiene | Minor | 3 | FAIL | No privacy/contact path in footer; acceptable today (no network calls, no storage beyond localStorage, no accounts) but the rule is unconditional | DEFER — add one-line privacy note when deployed |
| 3 | **IA-03** Findability at scale | Minor | 2 | FAIL | Largest course lists 52 exams; course page groups by scope and sorts newest-first but offers no search/filter control (home search covers courses only) | DEFER — scope grouping mitigates; add per-course filter if corpora grow |
| 4 | **I18N-04** Text-expansion resilience | Min | — | NEEDS-HUMAN | +40% pseudo-localization not run this session. Question: does any fixed-width element (letter medallions, map cells, pills) clip at +40%? Owner: design. Evidence gathered: pills use `white-space:nowrap` but auto-width; medallions are fixed 36–40 px squares containing single characters |
| 5 | **PRF-02** INP p75 | Maj | — | NEEDS-HUMAN | No field data (static GitHub-Pages app, no RUM). Lab proxy: 7 ms click→paint, synchronous renders. Question: accept lab proxy until RUM exists? Owner: product |

### Resolved-by-human (axe `incomplete`)

`color-contrast` incomplete on 14 runs traced to the body's `radial-gradient` tint (≤7% accent over solid
`--bg`). Computed token pairs on solid surfaces: ink/surface 14.9:1, ink-soft/surface 7.4:1, accent/surface 6.8:1
(light), ink/dark-surface 12.6:1, accent/dark-surface 8.9:1 — all above AA for their sizes. Verdict: resolved, no finding.

---

## 3. Remediation applied this run (before the gate run)

Tier A (auto, behavior-preserving), each verified by re-running the harness:

1. **A11Y-03**: small `--ink-faint` text (13–15 px) moved to `--ink-soft` — quiz hint line, `.ar-label`, `.ar-missing`, footer, course index, placeholder, review source line.
2. **A11Y-02**: language button now carries visible text + visually-hidden purpose (name contains visible label); theme glyph `aria-hidden` with purpose-only name; brand link name equals visible text.
3. **A11Y-01/NAV**: quiz top bar became `<header>` with an `<h1>` exam title (fixes `page-has-heading-one` + `region` on quiz templates).
4. **A11Y-04/09**: skip link; persistent `role="status"` live region announcing practice verdicts and bookmark changes; route change moves focus to `<main>` (ring suppressed for the programmatic target only).
5. **A11Y-05**: `scroll-padding-top/bottom` for sticky quiz bars.
6. **FRM-02**: search field gained a visible label above the pill.
7. **STA-01/03**: loading view on route change; error view gained a courses link beside retry.
8. **USA-03**: brand links home. **MOB-03**: `viewport-fit=cover` (pairs with existing `env(safe-area-inset-*)`).
9. **NAV-02/OVL-01 bug found by harness**: modal dialogs live outside `#app` and survived hash navigation — `render()` now closes any open dialog on route change. (Caught only because the harness navigated away from an open map dialog.)

Tier B (product decisions requested by the user, implemented and verified):

10. Quiz back/quit now returns to **the course's exam list** (`#/course/{courseId}`), not the courses list.
11. Exam mode gained an always-visible **submit-now** button in the top bar (previously only on the last question).
12. Per-question **source-exam link** (↗) to the original Lolonolo page from `exam.sourceUrl`, `target="_blank" rel="noopener"`.
13. **Typography**: embedded base64 WOFF2 — Inter + Source Serif 4 (latin, latin-ext), IBM Plex Sans Arabic + Noto Naskh Arabic (arabic) — per-glyph fallback pairs scripts from one stack; keeps the single-file, zero-request, offline-first property.

---

## 4. Rule verdicts not listed above

All remaining in-scope rules PASS or N-A per §1 counts; N-A reasons are structural (no forms beyond search, no auth, no conversion, no media in corpus, no CI for this artifact, no tooltips). Notable PASSes with distinctive evidence: I18N-03 (logical properties + `<bdi>` isolation, verified in the tr run), THM-01 (pre-paint theme script, no flash), STA-02 (zero-result state distinct from error, with clear action), FBK-02 (answers autosave to localStorage on every change; quit guarded), PRF-04 (declared budget enforced: 1 file, 0 external requests).

## 5. Re-audit

Re-run `node scripts/audit-concept.mjs` after any change; the gate blocks on any NEW/REGRESSED Critical.
Baseline for future runs: this file's §1 results.