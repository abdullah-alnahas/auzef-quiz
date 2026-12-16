import { useEffect, useState } from "preact/hooks";
import { Badge, ChoiceContent, RichTextView } from "../components.tsx";
import { parseScope, scopeCode } from "../combine.ts";
import { loadCombinedExam, loadExam } from "../data.ts";
import { percent, score } from "../engine.ts";
import { backArrow, scopeTitle, t } from "../i18n.ts";
import type { ScreenProps } from "../props.ts";
import {
  deleteSession,
  getAttempt,
  listBookmarks,
  sessionKey,
  type Attempt,
} from "../storage.ts";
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

export function Results({
  attemptId,
  prefs,
  updatePref,
  navigate,
  manifest,
}: ScreenProps & { attemptId: number }) {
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
    return <p class="notice">{t(prefs.lang, "error")}</p>;
  }
  if (state.kind === "loading") {
    return <p class="muted">{t(prefs.lang, "loading")}</p>;
  }
  const { attempt, exam, bookmarks } = state;

  const result = score(exam, attempt.answers);
  const shown = exam.questions.filter((question) => {
    const chosen = attempt.answers[question.id];
    if (filter === "incorrect") {
      return Boolean(chosen) && question.answer !== null && chosen !== question.answer;
    }
    if (filter === "unanswered") return !chosen;
    if (filter === "bookmarked") return bookmarks.has(question.number);
    return true;
  });

  // Build summary badge for a review item
  const summaryBadge = (question: Exam["questions"][number], chosen: string | undefined) => {
    if (question.answer === null) {
      return <Badge tone="neutral">{t(prefs.lang, "unknownKey")}</Badge>;
    }
    if (chosen === question.answer) {
      return <Badge tone="ok">{t(prefs.lang, "correct")}</Badge>;
    }
    if (chosen) {
      return <Badge tone="bad">{t(prefs.lang, "incorrect")}</Badge>;
    }
    return <Badge tone="warn">{t(prefs.lang, "unanswered")}</Badge>;
  };

  return (
    <div class="stack">
      <button
        type="button"
        class="ghost back"
        onClick={() => navigate(`/course/${exam.courseId}`)}
      >
        {backArrow(prefs.lang)} {t(prefs.lang, "back")}
      </button>
      <h1>{t(prefs.lang, "results")}</h1>
      <button
        type="button"
        class="ghost small"
        onClick={() => updatePref("showArabic", !prefs.showArabic)}
      >
        {t(prefs.lang, prefs.showArabic ? "hideArabic" : "showArabic")}
      </button>
      <p class="muted">
        {exam.scope ? (
          <>
            <bdi lang="tr">{exam.course}</bdi> —{" "}
            {scopeTitle(prefs.lang, parseScope(exam.scope))}
          </>
        ) : (
          <bdi lang="tr">{exam.exam}</bdi>
        )}
      </p>

      <section class="score-card" aria-label={t(prefs.lang, "score")}>
        <div class="score-main">
          <strong>{percent(result)}%</strong>
          <span class="muted">{t(prefs.lang, "scoreNote")}</span>
        </div>
        <ul class="score-grid">
          <li>
            <span class="score-num">{result.correct}</span>
            <span>{t(prefs.lang, "correct")}</span>
          </li>
          <li>
            <span class="score-num">{result.incorrect}</span>
            <span>{t(prefs.lang, "incorrect")}</span>
          </li>
          <li>
            <span class="score-num">{result.unanswered}</span>
            <span>{t(prefs.lang, "unanswered")}</span>
          </li>
          <li>
            <span class="score-num">{result.unknown}</span>
            <span>{t(prefs.lang, "unknownKey")}</span>
          </li>
        </ul>
      </section>

      <div class="filters" role="group" aria-label={t(prefs.lang, "results")}>
        {(["all", "incorrect", "unanswered", "bookmarked"] as Filter[]).map((value) => (
          <button
            key={value}
            type="button"
            class={filter === value ? "primary" : "secondary"}
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
          >
            {t(
              prefs.lang,
              value === "all"
                ? "reviewAll"
                : value === "incorrect"
                  ? "reviewIncorrect"
                  : value === "unanswered"
                    ? "reviewUnanswered"
                    : "reviewBookmarked",
            )}
          </button>
        ))}
      </div>

      {shown.length === 0 && (
        <div class="empty-state">
          <p class="muted">{t(prefs.lang, "noReviewItems")}</p>
          <button type="button" class="secondary" onClick={() => setFilter("all")}>
            {t(prefs.lang, "showAllQuestions")}
          </button>
        </div>
      )}

      <button
        type="button"
        class="primary"
        onClick={() => {
          void deleteSession(sessionKey(exam.examId, attempt.mode)).finally(() =>
            navigate(
              exam.scope
                ? `/combined/${exam.courseId}/${scopeCode(parseScope(exam.scope))}/${attempt.mode}`
                : `/quiz/${exam.examId}/${attempt.mode}`,
            ),
          );
        }}
      >
        {t(prefs.lang, "tryAgain")}
      </button>

      <ol class="review-list">
        {shown.map((question) => {
          const chosen = attempt.answers[question.id];
          return (
            <details key={question.id} class="review-item" open>
              <summary>
                <span class="rnum">{t(prefs.lang, "question")} {question.number}</span>
                {summaryBadge(question, chosen)}
              </summary>
              <div class="rbody">
                {question.sourceExam && (
                  <p class="muted small"><bdi lang="tr">{question.sourceExam}</bdi></p>
                )}
                <RichTextView
                  className="review-tr"
                  content={question.turkish}
                  lang="tr"
                  dir="ltr"
                />
                {prefs.showArabic && question.arabic && (
                  <RichTextView
                    className="review-ar"
                    content={question.arabic}
                    lang="ar"
                    dir="rtl"
                  />
                )}
                <ol class="review-choices">
                  {question.choices.map((choice) => {
                    const isChosen = chosen === choice.letter;
                    const isCorrect = question.answer === choice.letter;
                    const isWrong = isChosen && question.answer !== null && chosen !== question.answer;
                    return (
                      <li
                        key={choice.letter}
                        class={[
                          "review-choice",
                          isChosen ? "chosen" : "",
                          isCorrect ? "correct" : "",
                          isWrong ? "wrong" : "",
                        ]
                        .filter(Boolean)
                        .join(" ")}
                      >
                        <span class="choice-letter">{choice.letter}</span>
                        <ChoiceContent choice={choice} showArabic={prefs.showArabic} />
                        {isChosen && (
                          <span class="review-tag">{t(prefs.lang, "yourAnswer")}</span>
                        )}
                        {isCorrect && (
                          <span class="review-tag review-tag-ok">
                            {t(prefs.lang, "correctAnswer")}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </div>
            </details>
          );
        })}
      </ol>
      <footer class="footer shell">
        <div class="footer-row">
          <span>{t(prefs.lang, "conceptNote")}</span>
          <div class="footer-stats">
            <span><b>{manifest.courses.length}</b> {t(prefs.lang, "courses")}</span>
            <span><b>{manifest.courses.reduce((a, c) => a + c.exams.length, 0)}</b> {t(prefs.lang, "unitExam")}</span>
            <span><b>{manifest.courses.reduce((a, c) => a + c.exams.reduce((x, e) => x + e.questionCount, 0), 0)}</b> {t(prefs.lang, "unitQuestion")}</span>
          </div>
        </div>
        <div class="footer-row footer-privacy">
          <span>{t(prefs.lang, "privacyNote")}</span>
          <a href="https://github.com/abdullah-alnahas/auzef-quiz" target="_blank" rel="noopener noreferrer">GitHub</a>
        </div>
      </footer>
    </div>
  );
}