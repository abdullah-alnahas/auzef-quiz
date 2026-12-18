import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const TYPICAL = { examId: "anne-baba-egitimi__2021-final-deneme-1", number: 1 };
const LONG = {
  examId: "cocuk-haklari-ve-hukuku__vize-deneme-sinavi-4",
  number: 14,
};
const REVIEW = { examId: "anatomi__vize-2024-2025", number: 10 };

async function openQuestion(
  page: Page,
  examId: string,
  number: number,
): Promise<void> {
  await page.goto(`/#/quiz/${examId}/practice`);
  await expect(page.locator(".choice").first()).toBeVisible();
  if (number > 1) {
    await page.getByRole("button", { name: "خريطة الأسئلة" }).click();
    await page.locator(".nav-cell").nth(number - 1).click();
  }
  await expect(page.locator(".qnum")).toHaveText(String(number));
}

async function storedShowArabic(page: Page): Promise<boolean | null> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("auzef");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return new Promise<boolean | null>((resolve, reject) => {
      const request = db
        .transaction("prefs", "readonly")
        .objectStore("prefs")
        .get("showArabic");
      request.onsuccess = () =>
        resolve((request.result?.value as boolean | undefined) ?? null);
      request.onerror = () => reject(request.error);
    });
  });
}

type Geometry = {
  innerHeight: number;
  scrollY: number;
  docScrollHeight: number;
  docScrollWidth: number;
  clientWidth: number;
  cardScrollTop: number;
  cardClientHeight: number;
  cardScrollHeight: number;
  cardTop: number;
  cardBottom: number;
  topbarTop: number;
  topbarBottom: number;
  navTop: number;
  navBottom: number;
  feedbackTop: number | null;
  feedbackBottom: number | null;
  lastChoiceTop: number;
  lastChoiceBottom: number;
};

async function geometry(page: Page): Promise<Geometry> {
  return page.evaluate(() => {
    const rect = (selector: string) => {
      const element = document.querySelector(selector);
      if (!element) return null;
      const box = element.getBoundingClientRect();
      return { top: box.top, bottom: box.bottom };
    };
    const card = document.querySelector<HTMLElement>(".qcard")!;
    const topbar = rect(".quiz-topbar")!;
    const nav = rect(".quiz-nav")!;
    const feedback = rect(".quiz-feedback");
    const lastChoice = rect(".choices li:last-child .choice")!;
    const cardBox = card.getBoundingClientRect();
    return {
      innerHeight: window.innerHeight,
      scrollY: window.scrollY,
      docScrollHeight: document.documentElement.scrollHeight,
      docScrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      cardScrollTop: card.scrollTop,
      cardClientHeight: card.clientHeight,
      cardScrollHeight: card.scrollHeight,
      cardTop: cardBox.top,
      cardBottom: cardBox.bottom,
      topbarTop: topbar.top,
      topbarBottom: topbar.bottom,
      navTop: nav.top,
      navBottom: nav.bottom,
      feedbackTop: feedback?.top ?? null,
      feedbackBottom: feedback?.bottom ?? null,
      lastChoiceTop: lastChoice.top,
      lastChoiceBottom: lastChoice.bottom,
    };
  });
}

function expectPageLocked(state: Geometry): void {
  expect(state.scrollY).toBe(0);
  expect(state.docScrollHeight).toBeLessThanOrEqual(state.innerHeight + 1);
  expect(state.docScrollWidth).toBeLessThanOrEqual(state.clientWidth + 1);
  expect(state.topbarTop).toBeGreaterThanOrEqual(0);
  expect(state.navBottom).toBeLessThanOrEqual(state.innerHeight + 1);
}

test.describe("mobile one-question viewport", () => {
  test.use({ viewport: { width: 360, height: 640 } });

  test("typical question fits without page scroll and feedback docks above the nav", async ({
    page,
  }) => {
    await openQuestion(page, TYPICAL.examId, TYPICAL.number);
    await expect(page.locator(".qcard > .stem")).toBeVisible();
    await expect(page.locator(".choice")).toHaveCount(5);
    await expect(page.locator(".ar-block")).toHaveCount(0);
    const before = await geometry(page);
    expectPageLocked(before);
    expect(before.navTop).toBeGreaterThan(before.cardBottom);
    expect(before.cardScrollHeight).toBeLessThanOrEqual(
      before.cardClientHeight + 1,
    );

    await page.evaluate(() => window.scrollTo(0, 400));
    expect(await page.evaluate(() => window.scrollY)).toBe(0);

    await page.locator(".choice").first().click();
    const feedback = page.locator(".quiz-feedback .feedback");
    await expect(feedback).toBeVisible();
    await expect(page.locator(".qcard .feedback")).toHaveCount(0);
    const after = await geometry(page);
    expectPageLocked(after);
    expect(after.feedbackTop).not.toBeNull();
    expect(after.feedbackTop!).toBeGreaterThanOrEqual(after.cardBottom);
    expect(after.feedbackBottom!).toBeLessThanOrEqual(after.navTop + 1);
    expect(after.feedbackTop!).toBeGreaterThanOrEqual(after.topbarBottom);
    expect(after.cardScrollHeight).toBeLessThanOrEqual(
      after.cardClientHeight + 1,
    );

    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations).toEqual([]);
  });

  test("Arabic is collapsed by default and toggles without scrolling the page", async ({
    page,
  }) => {
    await openQuestion(page, TYPICAL.examId, TYPICAL.number);
    const arabic = page.locator(".qtools .tool-btn").last();
    await expect(arabic).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator(".ar-block")).toHaveCount(0);

    await arabic.click();
    await expect(page.locator(".ar-block")).toBeVisible();
    await expect(page.locator(".choice-ar").first()).toBeVisible();
    await expect(arabic).toHaveAttribute("aria-pressed", "true");
    const shown = await geometry(page);
    expectPageLocked(shown);
    expect(shown.cardScrollHeight).toBeGreaterThan(shown.cardClientHeight);

    await page
      .locator(".qcard")
      .evaluate((element) => (element.scrollTop = element.scrollHeight));
    const scrolled = await geometry(page);
    expect(scrolled.cardScrollTop).toBeGreaterThan(0);
    expect(scrolled.cardTop).toBeCloseTo(shown.cardTop, 0);
    expect(scrolled.cardBottom).toBeCloseTo(shown.cardBottom, 0);
    expect(scrolled.lastChoiceBottom).toBeLessThanOrEqual(
      scrolled.cardBottom + 1,
    );
    expectPageLocked(scrolled);

    await arabic.click();
    await expect(page.locator(".ar-block")).toHaveCount(0);
    await expect(arabic).toHaveAttribute("aria-pressed", "false");
    expectPageLocked(await geometry(page));
  });

  test("long questions scroll inside the card while chrome and page stay fixed", async ({
    page,
  }) => {
    await openQuestion(page, LONG.examId, LONG.number);
    const initial = await geometry(page);
    expectPageLocked(initial);
    expect(initial.cardScrollHeight).toBeGreaterThan(initial.cardClientHeight);
    expect(initial.lastChoiceBottom).toBeGreaterThan(initial.cardBottom);

    await page
      .locator(".qcard")
      .evaluate((element) => (element.scrollTop = element.scrollHeight));
    const scrolled = await geometry(page);
    expect(scrolled.cardScrollTop).toBeGreaterThan(0);
    expect(scrolled.cardTop).toBeCloseTo(initial.cardTop, 0);
    expect(scrolled.cardBottom).toBeCloseTo(initial.cardBottom, 0);
    expect(scrolled.topbarTop).toBeCloseTo(initial.topbarTop, 0);
    expect(scrolled.navTop).toBeCloseTo(initial.navTop, 0);
    expect(scrolled.lastChoiceTop).toBeGreaterThanOrEqual(scrolled.cardTop);
    expect(scrolled.lastChoiceBottom).toBeLessThanOrEqual(
      scrolled.cardBottom + 1,
    );
    expectPageLocked(scrolled);

    await page.locator(".quiz-nav .primary").click();
    await expect(page.locator(".qnum")).toHaveText(String(LONG.number + 1));
    const next = await geometry(page);
    expect(next.cardScrollTop).toBe(0);
    expectPageLocked(next);
  });

  test("question info holds review notes and answer details on mobile", async ({
    page,
  }) => {
    await openQuestion(page, REVIEW.examId, REVIEW.number);
    const infoButton = page.locator(".qinfo-btn");
    await expect(infoButton).toHaveClass(/has-note/);
    await expect(page.locator(".qcard > .review-note")).not.toBeVisible();

    await infoButton.click();
    const dialog = page.locator("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.locator("h2")).toHaveText("معلومات السؤال");
    await expect(dialog.locator(".review-note")).toBeVisible();
    await expect(dialog.locator(".review-note")).toContainText("q10.stem");
    await expect(dialog.locator(".qinfo-answer")).toHaveCount(0);
    await expect(dialog.locator(".qinfo-hint")).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await dialog.getByRole("button", { name: "إغلاق" }).click();
    await expect(dialog).toHaveCount(0);

    await page.locator(".choice").first().click();
    const feedback = page.locator(".quiz-feedback .feedback");
    await expect(feedback).toBeVisible();
    await expect(feedback.locator(".detail")).not.toBeVisible();
    await feedback.locator(".feedback-info").click();
    await expect(dialog).toBeVisible();
    await expect(dialog.locator(".qinfo-answer")).toContainText(
      "الإجابة الصحيحة",
    );
    await expect(dialog.locator(".qinfo-hint")).toHaveCount(0);
    expectPageLocked(await geometry(page));
  });
});

test.describe("Redmi-sized viewports", () => {
  test.use({ viewport: { width: 393, height: 740 } });

  test("typical questions fit and long questions scroll internally at 393×740/780", async ({
    page,
  }) => {
    for (const height of [740, 780]) {
      await page.setViewportSize({ width: 393, height });
      await openQuestion(page, TYPICAL.examId, TYPICAL.number);
      const typical = await geometry(page);
      expectPageLocked(typical);
      expect(typical.cardScrollHeight).toBeLessThanOrEqual(
        typical.cardClientHeight + 1,
      );

      await openQuestion(page, LONG.examId, LONG.number);
      const long = await geometry(page);
      expectPageLocked(long);
      expect(long.cardScrollHeight).toBeGreaterThan(long.cardClientHeight);
    }
  });
});

test.describe("desktop quiz layout", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("keeps Arabic as a persisted preference and feedback inside the card", async ({
    page,
  }) => {
    await openQuestion(page, TYPICAL.examId, TYPICAL.number);
    await expect(page.locator(".qinfo-btn")).toHaveCount(0);
    await expect(page.locator(".feedback-info")).toHaveCount(0);
    await expect(page.locator(".ar-block")).toBeVisible();

    const arabic = page.locator(".qtools .tool-btn").last();
    await arabic.click();
    await expect(page.locator(".ar-block")).toHaveCount(0);
    await expect.poll(() => storedShowArabic(page)).toBe(false);

    await page.reload();
    await expect(page.locator(".qcard")).toBeVisible();
    await expect(page.locator(".ar-block")).toHaveCount(0);

    await page.locator(".choice").first().click();
    await expect(page.locator(".qcard > .feedback")).toBeVisible();
    await expect(page.locator(".quiz-feedback")).toHaveCount(0);
    expect(
      await page.evaluate(
        () => getComputedStyle(document.documentElement).overflowY,
      ),
    ).not.toBe("hidden");
  });
});
