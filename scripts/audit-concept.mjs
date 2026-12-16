// UX audit harness for concept.html (ux-audit-framework-v2).
// Run from the repo root with a static server on :8124:
//   python3 -m http.server 8124
//   node scripts/audit-concept.mjs
// Prints a JSON summary to stdout and writes /tmp/audit-concept-results.json.
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";
import { writeFileSync } from "node:fs";

const BASE = process.env.CONCEPT_BASE || "http://127.0.0.1:8124/concept.html";
const WAITE = { home: ".course-row", course: ".exam-card", quiz: ".qcard", results: ".score-card", error: ".error-view h1", empty: ".empty-note" };

const out = { base: BASE, runs: {}, overflow: [], keyboard: null, roving: null, printOk: null, courseFilter: null, resumeAfterSubmit: null, dialogs: null, targets: [], motion: null, titles: {}, nav: null, fonts: null, viewportMeta: null };

const browser = await chromium.launch();

async function newPage(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...opts });
  const page = await ctx.newPage();
  return { ctx, page };
}

async function setPrefs(page, prefs) {
  await page.addInitScript((p) => localStorage.setItem("auzef-concept:prefs", JSON.stringify(p)), prefs);
}

async function gotoState(page, state) {
  await page.evaluate(() => { for (const d of document.querySelectorAll("dialog[open]")) d.close(); });
  if (state === "home") {
    await page.goto(BASE + "#/");
    await page.waitForSelector(".course-row, .empty-note", { timeout: 10000 });
    if ((await page.$(".course-row")) === null) {
      // a previous "empty" state left a zero-result query in module state;
      // a reload resets it deterministically
      await page.reload();
      await page.waitForSelector(".course-row", { timeout: 10000 });
    }
    return;
  } else if (state === "course") await page.goto(BASE + "#/course/anatomi");
  else if (state === "quiz-practice") await page.goto(BASE + "#/quiz/practice/anatomi__final-2019");
  else if (state === "quiz-exam") await page.goto(BASE + "#/quiz/exam/anatomi__final-2019");
  else if (state === "results") {
    await page.goto(BASE + "#/quiz/exam/anatomi__final-2019");
    await page.waitForSelector(".qcard");
    await page.click('.choice[data-letter="A"]');
    await page.click('.quiz-topbar [data-action="submit"]');
    await page.waitForSelector("#confirm-dialog[open]");
    await page.click("#confirm-ok");
    await page.waitForSelector(".score-card");
    return;
  } else if (state === "error") await page.goto(BASE + "#/course/nope");
  else if (state === "empty") {
    await page.goto(BASE + "#/");
    await page.waitForSelector("#course-search");
    await page.fill("#course-search", "zzzz");
    await page.waitForSelector(".empty-note");
    return;
  } else if (state === "map") {
    await page.goto(BASE + "#/quiz/practice/anatomi__final-2019");
    await page.waitForSelector(".qcard");
    await page.click('[data-action="map"]');
    await page.waitForSelector("#map-dialog[open]");
    return;
  } else if (state === "confirm") {
    await page.goto(BASE + "#/quiz/exam/anatomi__final-2019");
    await page.waitForSelector(".qcard");
    await page.click('[data-action="submit"]');
    await page.waitForSelector("#confirm-dialog[open]");
    return;
  }
  await page.waitForSelector(WAITE[state.split("-")[0]] || "body", { timeout: 10000 });
}
// NOTE: home returns early; other states wait on their template marker above.

async function axeRun(page, label) {
  const res = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  const violations = res.violations.map((v) => ({
    id: v.id, impact: v.impact, nodes: v.nodes.length,
    sample: v.nodes.slice(0, 3).map((n) => n.target.join(" ")),
  }));
  const incomplete = res.incomplete.map((v) => ({ id: v.id, nodes: v.nodes.length }));
  out.runs[label] = { violations, incomplete, passes: res.passes.length };
  console.log(`axe ${label}: violations=${violations.length} incomplete=${incomplete.length}`);
}

// ---- main matrix: light / arabic, all states ----
{
  const { ctx, page } = await newPage();
  await setPrefs(page, { lang: "ar", theme: "light", showArabic: true });
  for (const state of ["home", "course", "quiz-practice", "quiz-exam", "results", "error", "empty", "map", "confirm"]) {
    await gotoState(page, state);
    await axeRun(page, `light-ar:${state}`);
    out.titles[state] = await page.title();
  }
  // overflow matrix
  for (const w of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width: w, height: 900 });
    for (const state of ["home", "course", "quiz-exam"]) {
      await gotoState(page, state);
      const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
      out.overflow.push({ w, state, ...o, overflow: o.sw > o.cw });
    }
  }
  out.viewportMeta = await page.evaluate(() => document.querySelector('meta[name="viewport"]')?.content || null);
  // perf proxies on a fresh load: LCP, CLS, interaction latency, external requests
  {
    const reqs = [];
    page.on("request", (r) => reqs.push(r.url()));
    await page.goto("about:blank");
    await page.goto(BASE + "#/");
    await page.waitForSelector(".course-row");
    out.perf = await page.evaluate(async () => {
      const lcp = await new Promise((res) => {
        let v = 0;
        new PerformanceObserver((l) => { for (const e of l.getEntries()) v = e.startTime; })
          .observe({ type: "largest-contentful-paint", buffered: true });
        setTimeout(() => res(Math.round(v)), 600);
      });
      let cls = 0;
      new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) cls += e.value; })
        .observe({ type: "layout-shift", buffered: true });
      const inp = await new Promise((res) => {
        const btn = document.querySelector(".course-row a");
        const t0 = performance.now();
        btn.click();
        requestAnimationFrame(() => requestAnimationFrame(() => res(Math.round(performance.now() - t0))));
      });
      return { lcp, cls: Math.round(cls * 1000) / 1000, clickToPaintMs: inp };
    });
    out.perf.externalRequests = reqs.filter((u) => !u.startsWith("http://127.0.0.1:8124/") && !u.startsWith("data:")).length;
    await page.goto(BASE + "#/");
    await page.waitForSelector(".course-row");
  }
  out.fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    return {
      inter: document.fonts.check('16px "Inter"'),
      serif: document.fonts.check('16px "Source Serif 4"'),
      plexAr: document.fonts.check('16px "IBM Plex Sans Arabic"'),
      naskh: document.fonts.check('16px "Noto Naskh Arabic"'),
    };
  });
  // keyboard: reach a choice via Tab, verify visible focus ring
  await page.setViewportSize({ width: 1280, height: 900 });
  await gotoState(page, "quiz-practice");
  let hitChoice = null;
  for (let i = 0; i < 30 && !hitChoice; i++) {
    await page.keyboard.press("Tab");
    hitChoice = await page.evaluate(() => {
      const a = document.activeElement;
      return a && a.classList && a.classList.contains("choice")
        ? { outline: getComputedStyle(a).outlineStyle + " " + getComputedStyle(a).outlineWidth, color: getComputedStyle(a).outlineColor }
        : null;
    });
  }
  out.keyboard = { choiceFocusRing: hitChoice };
  // roving arrow-key navigation inside choice group
  await page.keyboard.press("ArrowDown");
  out.roving = await page.evaluate(() => ({
    letter: document.activeElement?.getAttribute("data-letter") || null,
    tabindex: document.activeElement?.getAttribute("tabindex") || null,
  }));
  // print stylesheet check
  await page.emulateMedia({ media: "print" });
  out.printOk = await page.evaluate(() => ({
    navHidden: getComputedStyle(document.querySelector(".quiz-nav")).display === "none",
    topbarHidden: getComputedStyle(document.querySelector(".quiz-topbar")).display === "none",
    qcardVisible: getComputedStyle(document.querySelector(".qcard")).display !== "none",
  }));
  await page.emulateMedia({ media: "screen" });
  // per-course exam filter check
  await gotoState(page, "course");
  const initialCards = await page.locator(".exam-card").count();
  await page.fill("#exam-search", "2024");
  await page.waitForTimeout(220);
  const filteredCards = await page.locator(".exam-card").count();
  await page.click('[data-action="clear-exam-search"]');
  await page.waitForTimeout(100);
  const restoredCards = await page.locator(".exam-card").count();
  out.courseFilter = { initialCards, filteredCards, restoredCards };
  // resume card hidden after submission
  await gotoState(page, "results");
  await gotoState(page, "home");
  out.resumeAfterSubmit = await page.locator(".resume-card").count();
  // dialogs: focus containment, Esc, focus return
  await gotoState(page, "quiz-practice");
  await page.click('[data-action="map"]');
  await page.waitForSelector("#map-dialog[open]");
  let trapped = true;
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    const inside = await page.evaluate(() => !!document.activeElement.closest("#map-dialog"));
    if (!inside) trapped = false;
  }
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector("#map-dialog").open);
  const after = await page.evaluate(() => document.activeElement?.getAttribute("data-action") || document.activeElement?.tagName);
  out.dialogs = { mapFocusTrapped: trapped, focusAfter: after, focusReturned: after === "map" };
  // target sizes
  out.targets = await page.evaluate(() => {
    const bad = [];
    for (const el of document.querySelectorAll("button, a, input, select, [role=button]")) {
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden" || el.classList.contains("visually-hidden") || el.classList.contains("skip-link")) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.width < 24 || r.height < 24) bad.push({ sel: el.tagName + "." + String(el.className).split(" ")[0], w: Math.round(r.width), h: Math.round(r.height) });
    }
    return bad;
  });
  // nav: back + reload-resume
  await gotoState(page, "home");
  await page.click(".course-row a");
  await page.waitForSelector(".exam-card");
  await page.click('a[href="#/quiz/exam/anatomi__final-2021"]');
  await page.waitForSelector(".qcard");
  await page.click('.choice[data-letter="A"]');
  await page.goBack();
  await page.waitForSelector(".exam-card");
  const backHash = await page.evaluate(() => location.hash);
  await page.goForward();
  await page.waitForSelector(".qcard");
  await page.reload();
  await page.waitForSelector(".qcard");
  const resumed = await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("auzef-concept:s:exam|anatomi__final-2021"));
    return s ? Object.keys(s.answers).length : -1;
  });
  out.nav = { backTo: backHash, resumedAnswers: resumed };
  await ctx.close();
}

// ---- dark theme contrast ----
{
  const { ctx, page } = await newPage();
  await setPrefs(page, { lang: "ar", theme: "dark", showArabic: true });
  for (const state of ["home", "quiz-practice", "quiz-exam", "results"]) {
    await gotoState(page, state);
    await axeRun(page, `dark-ar:${state}`);
  }
  await ctx.close();
}

// ---- Turkish locale (LTR) ----
{
  const { ctx, page } = await newPage();
  await setPrefs(page, { lang: "tr", theme: "light", showArabic: true });
  for (const state of ["home", "course", "quiz-practice"]) {
    await gotoState(page, state);
    await axeRun(page, `light-tr:${state}`);
  }
  out.titles["home-tr"] = await page.title();
  await ctx.close();
}

// ---- reduced motion ----
{
  const { ctx, page } = await newPage({ reducedMotion: "reduce" });
  await gotoState(page, "quiz-practice");
  out.motion = await page.evaluate(() => getComputedStyle(document.querySelector(".choice")).transitionDuration);
  await ctx.close();
}

await browser.close();
writeFileSync("/tmp/audit-concept-results.json", JSON.stringify(out, null, 1));
const totals = Object.values(out.runs).reduce((a, r) => a + r.violations.length, 0);
console.log("\nTOTAL axe violations across runs:", totals);
console.log("overflow failures:", out.overflow.filter((o) => o.overflow).length);
console.log("sub-24px targets:", out.targets.length);
console.log("motion duration (reduce):", out.motion);
console.log("wrote /tmp/audit-concept-results.json");