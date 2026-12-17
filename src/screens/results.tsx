import { useEffect, useState } from "preact/hooks";
import {
  ChoiceContent,
  DataValue,
  RichTextView,
  TableView,
} from "../components.tsx";
import { parseScope, scopeCode } from "../combine.ts";
import { loadCombinedExam, loadExam } from "../data.ts";
import { percent, score } from "../engine.ts";
import { Icon } from "../icons.tsx";
import { scopeTitle, t } from "../i18n.ts";
import type { ScreenProps } from "../props.ts";
import {
  deleteSession,
  getAttempt,
  listBookmarks,
  sessionKey,
  type Attempt,
} from "../storage.ts";
import { formatNumber, properCase } from "../text.ts";
import type { Exam } from "../types.ts";

type Filter = "all" | "incorrect" | "unanswered" | "bookmarked";

/** Loading, failure and ready are the only reachable results states. */
type LoadState =
  | { kind: "loading" }
  | { kind: "failed" }
  | {
      kind: "ready";
      attempt: Attempt;
      exam: Exam;
      bookmarks: Set<number>;
    };

const RING_CIRCUMFERENCE = 2 * Math.PI * 52;

export function Results({
  attemptId,
  prefs,
  updatePref,
  navigate,
  manifest,
}: ScreenProps & { attemptId: number }) {
  const { lang } = prefs;
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    let alive = true;
    setState({ kind: "loading" });
    void (async () => {
      try {
        const stored = await getAttempt(attemptId);
        if (!stored) {
          if (alive) setState({ kind: "failed" });
          return;
        }
        let loaded: Exam;
        if (stored.scope) {
          const course = manifest.courses.find(
            (entry) => entry.courseId === stored.courseId,
          );
          if (!course) {
            if (alive) setState({ kind: "failed" });
            return;
          }
          loaded = await loadCombinedExam(course, parseScope(stored.scope));
        } else {
          loaded = await loadExam(stored.examId);
        }
        const marks = await listBookmarks(stored.examId);
        if (alive) {
          setState({
            kind: "ready",
            attempt: stored,
            exam: loaded,
            bookmarks: new Set(marks.map((mark) => mark.number)),
          });
        }
      } catch {
        if (alive) setState({ kind: "failed" });
      }
    })();
    return () => {
      alive = false;
    };
  }, [attemptId, manifest]);

  if (state.kind === "failed") {
    return (
      <main class="shell" id="main" tabIndex={-1}>
        <p class="notice">{t(lang, "error")}</p>
      </main>
    );
  }
  if (state.kind === "loading") {
    return (
      <main class="shell" id="main" tabIndex={-1}>
        <p class="muted">{t(lang, "loading")}</p>
      </main>
    );
  }
  const { attempt, exam, bookmarks } = state;

  const result = score(exam, attempt.answers);
  const pct = percent(result);
  const ringOffset = RING_CIRCUMFERENCE * (1 - pct / 100);
  const shown = exam.questions.filter((question) => {
    const chosen = attempt.answers[question.id];
    if (filter === "incorrect") {
      return (
        Boolean(chosen) &&
        question.answer !== null &&
        chosen !== question.answer
      );
    }
    if (filter === "unanswered") return !chosen;
    if (filter === "bookmarked") return bookmarks.has(question.number);
    return true;
  });

  const course = manifest.courses.find(
    (entry) => entry.courseId === exam.courseId,
  );
  const backLabel = course
    ? properCase(course.course)
    : t(lang, "backToCourses");

  const context = exam.scope
    ? `${properCase(exam.course)} — ${scopeTitle(lang, parseScope(exam.scope))}`
    : exam.exam;

  return (
    <>
      <nav class="crumbs shell" aria-label={t(lang, "backToCourses")}>
        <a class="crumb" href={`#/course/${exam.courseId}`}>
          <Icon
            name={lang === "ar" ? "arrow-right" : "arrow-left"}
            className="icon-sm"
          />
          <bdi lang="tr">{backLabel}</bdi>
        </a>
      </nav>
      <main class="shell" id="main" tabIndex={-1}>
        <div class="results-head">
          <div>
            <h1>{t(lang, "results")}</h1>
            <div class="result-context">
              <bdi lang="tr">{context}</bdi>
            </div>
          </div>
          <button
            type="button"
            class="tool-btn"
            aria-pressed={prefs.showArabic}
            aria-label={t(
              lang,
              prefs.showArabic ? "hideArabic" : "showArabic",
            )}
            title={t(lang, prefs.showArabic ? "hideArabic" : "showArabic")}
            onClick={() => updatePref("showArabic", !prefs.showArabic)}
          >
            <span class="ar-glyph" aria-hidden="true">
              {t(lang, "arScriptGlyph")}
            </span>
          </button>
        </div>

        <section class="score-card" aria-label={t(lang, "score")}>
          <svg
            class="ring"
            viewBox="0 0 120 120"
            role="img"
            aria-label={`${t(lang, "score")}: ${pct}%`}
          >
            <circle class="ring-bg" cx="60" cy="60" r="52" />
            <circle
              class="ring-val"
              cx="60"
              cy="60"
              r="52"
              stroke-dasharray={RING_CIRCUMFERENCE}
              stroke-dashoffset={ringOffset}
            />
            <text
              class="ring-text"
              x="60"
              y="60"
              text-anchor="middle"
              dominant-baseline="central"
            >
              {pct}%
            </text>
          </svg>
          <div class="score-info score-main">
            <div class="big">
              <strong>{pct}%</strong>
            </div>
            <div class="score-detail">
              {formatNumber(lang, result.correct)} /{" "}
              {formatNumber(lang, result.known)} {t(lang, "correct")}
            </div>
            <div class="note">{t(lang, "scoreNote")}</div>
            <div class="score-actions">
              <button
                type="button"
                class="btn btn-primary"
                onClick={() => {
                  void deleteSession(
                    sessionKey(exam.examId, attempt.mode),
                  ).finally(() =>
                    navigate(
                      exam.scope
                        ? `/combined/${exam.courseId}/${scopeCode(
                            parseScope(exam.scope),
                          )}/${attempt.mode}`
                        : `/quiz/${exam.examId}/${attempt.mode}`,
                    ),
                  );
                }}
              >
                {t(lang, "tryAgain")}
              </button>
              <a class="btn" href={`#/course/${exam.courseId}`}>
                {t(lang, "backToCourses")}
              </a>
            </div>
          </div>
        </section>

        <div class="stat-grid">
          <div class="stat ok">
            <div class="n">{formatNumber(lang, result.correct)}</div>
            <div class="l">{t(lang, "correct")}</div>
          </div>
          <div class="stat bad">
            <div class="n">{formatNumber(lang, result.incorrect)}</div>
            <div class="l">{t(lang, "incorrect")}</div>
          </div>
          <div class="stat">
            <div class="n">{formatNumber(lang, result.unanswered)}</div>
            <div class="l">{t(lang, "unanswered")}</div>
          </div>
          <div class="stat muted">
            <div class="n">{formatNumber(lang, result.unknown)}</div>
            <div class="l">{t(lang, "unknownKey")}</div>
          </div>
        </div>

        <div
          class="filter-tabs"
          role="group"
          aria-label={t(lang, "results")}
        >
          {(["all", "incorrect", "unanswered", "bookmarked"] as Filter[]).map(
            (value) => (
              <button
                key={value}
                type="button"
                class="filter-tab"
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
              >
                {t(
                  lang,
                  value === "all"
                    ? "reviewAll"
                    : value === "incorrect"
                      ? "reviewIncorrect"
                      : value === "unanswered"
                        ? "reviewUnanswered"
                        : "reviewBookmarked",
                )}
              </button>
            ),
          )}
        </div>

        {shown.length === 0 ? (
          <div class="empty-note">
            <p>{t(lang, "noReviewItems")}</p>
            <button
              type="button"
              class="btn btn-small"
              onClick={() => setFilter("all")}
            >
              {t(lang, "showAllQuestions")}
            </button>
          </div>
        ) : (
          <ol class="review-list">
            {shown.map((question) => {
              const chosen = attempt.answers[question.id];
              const stem = question.turkish.text;
              const isMarked = bookmarks.has(question.number);
              return (
                <li key={question.id}>
                  <details class="review-item" open>
                    <summary>
                      <span class="rnum">
                        {formatNumber(lang, question.number)}
                      </span>
                      <span class="rtext" dir="ltr" lang="tr">
                        {stem.slice(0, 90)}
                        {stem.length > 90 ? "…" : ""}
                      </span>
                      {question.answer === null && (
                        <span class="pill rtag pill-mock">
                          {t(lang, "unknownKey")}
                        </span>
                      )}
                      {isMarked && (
                        <span class="rtag summary-star" title={t(lang, "bookmark")}>
                          <Icon name="star-filled" className="icon-sm" />
                        </span>
                      )}
                    </summary>
                    <div class="rbody">
                      <RichTextView
                        className="stem review-tr"
                        content={question.turkish}
                        lang="tr"
                        dir="ltr"
                      />
                      {prefs.showArabic &&
                        question.arabic &&
                        (question.arabic.text ||
                          question.arabic.images.length > 0) && (
                          <div class="ar-block" dir="rtl" lang="ar">
                            <div class="ar-label">
                              {t(lang, "arabicLabel")}
                            </div>
                            <RichTextView
                              className="stem review-ar"
                              content={question.arabic}
                              lang="ar"
                              dir="rtl"
                            />
                          </div>
                        )}
                      {question.tables.map((rows, index) => (
                        <TableView key={index} rows={rows} />
                      ))}
                      <ol class="choices review-choices">
                        {question.choices.map((choice) => {
                          const isChosen = chosen === choice.letter;
                          const isCorrect = question.answer === choice.letter;
                          const isWrong =
                            isChosen &&
                            question.answer !== null &&
                            chosen !== question.answer;
                          const neutralChosen =
                            isChosen && question.answer === null;
                          return (
                            <li key={choice.letter}>
                              <div
                                class={[
                                  "choice",
                                  "review-choice",
                                  isChosen ? "chosen" : "",
                                  isCorrect ? "correct" : "",
                                  isWrong ? "wrong" : "",
                                ]
                                  .filter(Boolean)
                                  .join(" ")}
                              >
                                <span
                                  class="choice-letter letter"
                                  aria-hidden="true"
                                >
                                  {choice.letter}
                                </span>
                                <ChoiceContent
                                  choice={choice}
                                  showArabic={prefs.showArabic}
                                />
                                {isCorrect && (
                                  <span class="review-tag review-tag-ok">
                                    <Icon
                                      name="check"
                                      className="icon-sm"
                                    />
                                    {t(
                                      lang,
                                      isChosen
                                        ? "yourAnswer"
                                        : "correctAnswer",
                                    )}
                                  </span>
                                )}
                                {isWrong && (
                                  <span class="review-tag review-tag-bad">
                                    <Icon name="x" className="icon-sm" />
                                    {t(lang, "yourAnswer")}
                                  </span>
                                )}
                                {neutralChosen && (
                                  <span class="review-tag">
                                    {t(lang, "yourAnswer")}
                                  </span>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ol>
                      {question.review.length > 0 && (
                        <div class="review-note">
                          <span class="rn-label">
                            {t(lang, "translationReview")}:
                          </span>{" "}
                          {question.review.join(" · ")}
                        </div>
                      )}
                      {question.sourceExam && (
                        <div class="from-exam">
                          <DataValue
                            template={t(lang, "fromExam", {
                              name: "\u0000",
                            })}
                            value={question.sourceExam}
                            lang="tr"
                          />
                        </div>
                      )}
                    </div>
                  </details>
                </li>
              );
            })}
          </ol>
        )}
      </main>
    </>
  );
}
