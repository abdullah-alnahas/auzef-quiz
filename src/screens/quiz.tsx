import { useEffect, useRef, useState } from "preact/hooks";
import { parseScope } from "../combine.ts";
import {
  ChoiceContent,
  ConfirmDialog,
  DataValue,
  Dialog,
  RichTextView,
  TableView,
} from "../components.tsx";
import {
  EmptyScopeError,
  loadCombinedExam,
  loadExam,
  MissingExamsError,
} from "../data.ts";
import {
  changedQuestions,
  goTo,
  isLocked,
  isRevealed,
  newSession,
  score,
  select,
} from "../engine.ts";
import { Icon } from "../icons.tsx";
import { scopeTitle, t } from "../i18n.ts";
import type { ScreenProps } from "../props.ts";
import {
  deleteSession,
  getSession,
  listBookmarks,
  saveAttempt,
  saveSession,
  sessionKey,
  setBookmark,
} from "../storage.ts";
import { formatNumber } from "../text.ts";
import type { Exam, Mode, ScopeGroup, SessionState } from "../types.ts";
import { QuizNavigator } from "./quiz-navigator.tsx";

type Failure =
  | { kind: "offline" }
  | { kind: "missing"; missing: string[] }
  | { kind: "empty" };

type Loaded = {
  exam: Exam;
  session: SessionState;
  bookmarks: Set<number>;
  changed: Set<string>;
};

type LoadState =
  | { kind: "loading" }
  | { kind: "failed"; failure: Failure }
  | { kind: "ready"; data: Loaded };

type QuizProps = ScreenProps & {
  mode: Mode;
  examId?: string;
  courseId?: string;
  scopeGroups?: ScopeGroup[];
};

/** Matches the mobile quiz CSS breakpoint in `styles.css`. */
function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia(query).matches
      : false,
  );
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const list = window.matchMedia(query);
    const onChange = (): void => setMatches(list.matches);
    onChange();
    list.addEventListener?.("change", onChange);
    return () => list.removeEventListener?.("change", onChange);
  }, [query]);
  return matches;
}

export function Quiz({
  examId,
  courseId,
  scopeGroups,
  mode,
  prefs,
  updatePref,
  navigate,
  manifest,
}: QuizProps) {
  const { lang } = prefs;
  const isMobile = useMediaQuery("(max-width: 640px)");
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [showNavigator, setShowNavigator] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  // Phones open with only the Turkish source + choices visible; the Arabic
  // translation is one tap away via the existing AR tool button.
  const [mobileArabic, setMobileArabic] = useState(false);
  const mainRef = useRef<HTMLElement>(null);

  const ready = state.kind === "ready" ? state.data : null;
  const showArabic = isMobile ? mobileArabic : prefs.showArabic;
  const questionKey = ready
    ? `${ready.exam.examId}:${ready.session.index}`
    : "";

  useEffect(() => {
    let alive = true;
    setState({ kind: "loading" });
    void (async () => {
      try {
        let loaded: Exam;
        if (courseId && scopeGroups && scopeGroups.length > 0) {
          const course = manifest.courses.find(
            (entry) => entry.courseId === courseId,
          );
          if (!course) {
            if (alive) setState({ kind: "failed", failure: { kind: "empty" } });
            return;
          }
          loaded = await loadCombinedExam(course, scopeGroups);
        } else if (examId) {
          loaded = await loadExam(examId);
        } else {
          if (alive) setState({ kind: "failed", failure: { kind: "empty" } });
          return;
        }
        const stored = await getSession(sessionKey(loaded.examId, mode));
        const resumed = stored && !stored.submitted ? stored : null;
        const session = resumed ?? newSession(loaded, mode);
        const changed =
          resumed && resumed.examHash !== loaded.contentHash
            ? changedQuestions(resumed, loaded)
            : new Set<string>();
        const marks = await listBookmarks(loaded.examId);
        if (alive) {
          setState({
            kind: "ready",
            data: {
              exam: loaded,
              session,
              changed,
              bookmarks: new Set(marks.map((mark) => mark.number)),
            },
          });
        }
      } catch (error) {
        if (!alive) return;
        const failure: Failure =
          error instanceof MissingExamsError
            ? { kind: "missing", missing: error.missing }
            : error instanceof EmptyScopeError
              ? { kind: "empty" }
              : { kind: "offline" };
        setState({ kind: "failed", failure });
      }
    })();
    return () => {
      alive = false;
    };
  }, [examId, courseId, scopeGroups, mode, retryKey, manifest]);

  useEffect(() => {
    if (!ready) return;
    const { exam, session } = ready;
    updatePref("lastExam", exam.examId);
    updatePref("lastQuestion", exam.questions[session.index]?.number);
    saveSession({
      ...session,
      key: sessionKey(exam.examId, session.mode),
    }).catch(() => setStorageError(true));
  }, [ready?.exam, ready?.session, updatePref]);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
    mainRef.current
      ?.querySelector<HTMLElement>(".qcard")
      ?.scrollTo({ top: 0 });
  }, [questionKey]);

  if (state.kind === "failed") {
    const { failure } = state;
    const separator = lang === "ar" ? "، " : ", ";
    return (
      <main class="quiz-main" id="main" tabIndex={-1}>
        {failure.kind === "missing" ? (
          <p class="notice notice-bad">
            <DataValue
              template={t(lang, "missingExams", { names: "\u0000" })}
              value={failure.missing.join(separator)}
              lang="tr"
            />
          </p>
        ) : (
          <p class="notice notice-bad">
            {t(lang, failure.kind === "empty" ? "emptyScope" : "notDownloaded")}
          </p>
        )}
        <div class="row-actions">
          <button
            type="button"
            class="btn btn-primary"
            onClick={() => setRetryKey((n) => n + 1)}
          >
            {t(lang, "retry")}
          </button>
          <button
            type="button"
            class="btn secondary"
            onClick={() => navigate(courseId ? `/course/${courseId}` : "/")}
          >
            {t(lang, "back")}
          </button>
        </div>
      </main>
    );
  }
  if (state.kind === "loading") {
    return (
      <main class="quiz-main" id="main" tabIndex={-1}>
        <p class="muted">{t(lang, "loading")}</p>
      </main>
    );
  }
  const { exam, session, bookmarks, changed } = state.data;
  const current = exam.questions[session.index];
  if (!current) {
    return (
      <main class="quiz-main" id="main" tabIndex={-1}>
        <p class="muted">{t(lang, "loading")}</p>
      </main>
    );
  }

  const updateSession = (next: SessionState): void => {
    setState((currentState) =>
      currentState.kind === "ready"
        ? { ...currentState, data: { ...currentState.data, session: next } }
        : currentState,
    );
  };

  const total = exam.questions.length;
  const answered = Object.keys(session.answers).length;
  const revealed = isRevealed(session, current.id);
  const correctLetter = current.answer;
  const correctChoice = current.choices.find(
    (choice) => choice.letter === correctLetter,
  );
  const selected = session.answers[current.id];
  const isBookmarked = bookmarks.has(current.number);
  const locked = isLocked(session, current.id);
  const activeChoiceIndex = Math.max(
    0,
    current.choices.findIndex((choice) => choice.letter === selected),
  );

  const choose = (letter: string): void => {
    updateSession(select(session, current, letter));
  };

  const toggleBookmark = (): void => {
    const next = !isBookmarked;
    setState((currentState) => {
      if (currentState.kind !== "ready") return currentState;
      const marks = new Set(currentState.data.bookmarks);
      if (next) marks.add(current.number);
      else marks.delete(current.number);
      return {
        ...currentState,
        data: { ...currentState.data, bookmarks: marks },
      };
    });
    setBookmark(exam.examId, current.number, next).catch(() =>
      setStorageError(true),
    );
  };

  const finish = async (): Promise<void> => {
    if (submitting) return;
    setSubmitting(true);
    const result = score(exam, session.answers);
    try {
      const id = await saveAttempt({
        examId: exam.examId,
        courseId: exam.courseId,
        mode: session.mode,
        createdAt: Date.now(),
        answers: session.answers,
        examHash: exam.contentHash,
        score: result,
        scope: exam.scope,
        sourceExamIds: exam.sourceExamIds,
      });
      await deleteSession(sessionKey(exam.examId, session.mode));
      navigate(`/results/${id}`);
    } catch {
      setStorageError(true);
      setSubmitting(false);
    }
  };

  const unanswered = exam.questions.filter(
    (question) => !session.answers[question.id],
  ).length;

  const requestSubmit = (): void => {
    if (unanswered > 0) setConfirmSubmit(true);
    else void finish();
  };

  const requestQuit = (): void => {
    if (answered > 0 && !submitting) {
      setConfirmQuit(true);
      return;
    }
    navigate(`/course/${exam.courseId}`);
  };

  const onChoicesKeyDown = (event: KeyboardEvent): void => {
    const target = event.target as HTMLElement | null;
    const button = target?.closest?.("button.choice") as HTMLButtonElement | null;
    if (!button) return;
    const container = event.currentTarget as HTMLElement;
    const list = Array.from(
      container.querySelectorAll<HTMLButtonElement>(
        ".choice:not([aria-disabled='true'])",
      ),
    );
    if (list.length < 2) return;
    const index = list.indexOf(button);
    if (index < 0) return;
    let next = -1;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") {
      next = (index + 1) % list.length;
    } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
      next = (index - 1 + list.length) % list.length;
    } else if (event.key === "Home") {
      next = 0;
    } else if (event.key === "End") {
      next = list.length - 1;
    }
    if (next < 0) return;
    event.preventDefault();
    list.forEach((item, itemIndex) =>
      item.setAttribute("tabindex", itemIndex === next ? "0" : "-1"),
    );
    list[next].focus();
  };

  const feedback = !revealed
    ? null
    : current.answerUnknown
      ? (
          <div class="feedback unk" role="status" aria-live="polite">
            <span class="mark" aria-hidden="true">
              <Icon name="help" className="icon-lg" />
            </span>
            <div>
              <div class="verdict">{t(lang, "unknownKey")}</div>
              <div class="detail">{t(lang, "answerUnavailable")}</div>
            </div>
            {isMobile && (
              <button
                type="button"
                class="feedback-info"
                aria-label={t(lang, "questionInfo")}
                title={t(lang, "questionInfo")}
                onClick={() => setShowInfo(true)}
              >
                <Icon name="help" className="icon-sm" />
              </button>
            )}
          </div>
        )
      : selected
        ? (
            <div
              class={`feedback ${
                selected === correctLetter ? "ok" : "bad"
              }`}
              role="status"
              aria-live="polite"
            >
              <span class="mark" aria-hidden="true">
                <Icon
                  name={selected === correctLetter ? "check" : "x"}
                  className="icon-lg"
                />
              </span>
              <div>
                <div class="verdict">
                  {selected === correctLetter
                    ? t(lang, "correct")
                    : t(lang, "incorrect")}
                </div>
                {selected !== correctLetter && correctLetter && (
                  <div class="detail">
                    {t(lang, "correctAnswer")}:{" "}
                    <bdi dir="ltr">
                      {correctLetter}){" "}
                      {correctChoice?.turkish.text ?? ""}
                    </bdi>
                  </div>
                )}
              </div>
              {isMobile && (
                <button
                  type="button"
                  class="feedback-info"
                  aria-label={t(lang, "questionInfo")}
                  title={t(lang, "questionInfo")}
                  onClick={() => setShowInfo(true)}
                >
                  <Icon name="help" className="icon-sm" />
                </button>
              )}
            </div>
          )
        : null;

  const title = exam.scope
    ? scopeTitle(lang, parseScope(exam.scope))
    : exam.exam;

  return (
    <>
      <header class="quiz-topbar">
        <div class="quiz-topbar-inner">
          <button
            type="button"
            class="btn btn-ghost btn-icon"
            aria-label={t(lang, "back")}
            title={t(lang, "back")}
            onClick={requestQuit}
          >
            <Icon name={lang === "ar" ? "arrow-right" : "arrow-left"} />
          </button>
          <h1 class="title">
            <bdi lang={exam.scope ? undefined : "tr"}>{title}</bdi>
          </h1>
          <div class="pos">
            {t(lang, "questionOf", {
              a: formatNumber(lang, session.index + 1),
              n: formatNumber(lang, total),
            })}
          </div>
          {session.mode === "exam" && (
            <button
              type="button"
              class="btn btn-primary btn-small"
              onClick={requestSubmit}
            >
              {t(lang, "submit")}
            </button>
          )}
        </div>
        <div class="progress-track" aria-hidden="true">
          <div
            class="progress-fill"
            style={{
              width: `${Math.round(((session.index + 1) / total) * 100)}%`,
            }}
          />
        </div>
      </header>

      <main class="quiz-main" id="main" ref={mainRef} tabIndex={-1}>
        {exam.scope && exam.sourceExams && (
          <details class="combined-source">
            <summary>
              {t(lang, "combinedFrom", {
                n: formatNumber(lang, exam.sourceExams.length),
              })}
            </summary>
            <ul>
              {exam.sourceExams.map((name) => (
                <li key={name}>
                  <bdi lang="tr">{name}</bdi>
                </li>
              ))}
            </ul>
          </details>
        )}

        {changed.has(current.id) && (
          <p class="notice notice-warn">
            <span class="pill pill-partial">{t(lang, "changed")}</span>{" "}
            {t(lang, "contentUpdated")}
          </p>
        )}

        {exam.scope && current.sourceExam && (
          <p class="muted small">
            <DataValue
              template={t(lang, "fromExam", { name: "\u0000" })}
              value={current.sourceExam}
              lang="tr"
            />
          </p>
        )}

        <article class="qcard" aria-labelledby="q-stem">
          <div class="qhead">
            <span class="qnum" aria-hidden="true">
              {formatNumber(lang, current.number)}
            </span>
            <span class="visually-hidden">
              {t(lang, "question")} {formatNumber(lang, current.number)}{" "}
              {t(lang, "of")} {formatNumber(lang, total)}
            </span>
            <span class="spacer" />
            <div class="qtools">
              {isMobile && (
                <button
                  type="button"
                  class={`tool-btn qinfo-btn${
                    current.review.length > 0 ? " has-note" : ""
                  }`}
                  aria-label={t(lang, "questionInfo")}
                  title={t(lang, "questionInfo")}
                  onClick={() => setShowInfo(true)}
                >
                  <Icon name="help" className="icon-sm" />
                </button>
              )}
              {exam.sourceUrl ? (
                <a
                  class="tool-btn"
                  href={exam.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t(lang, "openSource")}
                  title={t(lang, "openSource")}
                >
                  <Icon name="external" className="icon-sm" />
                </a>
              ) : null}
              <button
                type="button"
                class="tool-btn"
                aria-pressed={isBookmarked}
                aria-label={t(
                  lang,
                  isBookmarked ? "unbookmark" : "bookmark",
                )}
                title={t(lang, isBookmarked ? "unbookmark" : "bookmark")}
                onClick={toggleBookmark}
              >
                <Icon
                  name={isBookmarked ? "star-filled" : "star"}
                  className="icon-sm"
                />
              </button>
              <button
                type="button"
                class="tool-btn"
                aria-pressed={showArabic}
                aria-label={t(
                  lang,
                  showArabic ? "hideArabic" : "showArabic",
                )}
                title={t(
                  lang,
                  showArabic ? "hideArabic" : "showArabic",
                )}
                onClick={() => {
                  if (isMobile) setMobileArabic((open) => !open);
                  else updatePref("showArabic", !prefs.showArabic);
                }}
              >
                <span class="ar-glyph" aria-hidden="true">
                  {t(lang, "arScriptGlyph")}
                </span>
              </button>
            </div>
          </div>

          <RichTextView
            className="stem"
            id="q-stem"
            content={current.turkish}
            lang="tr"
            dir="ltr"
          />

          {showArabic &&
            (current.arabic &&
            (current.arabic.text || current.arabic.images.length > 0) ? (
              <div class="ar-block" dir="rtl" lang="ar">
                <div class="ar-label">{t(lang, "arabicLabel")}</div>
                <RichTextView
                  className="stem"
                  content={current.arabic}
                  lang="ar"
                  dir="rtl"
                />
              </div>
            ) : (
              <div class="ar-missing" dir="rtl" lang="ar">
                {t(lang, "arMissing")}
              </div>
            ))}

          {current.tables.map((rows, index) => (
            <TableView key={index} rows={rows} />
          ))}

          <ul
            class="choices"
            aria-labelledby="q-stem"
            onKeyDown={onChoicesKeyDown}
          >
            {current.choices.map((choice, index) => {
              const isSelected = selected === choice.letter;
              const isCorrect = revealed && correctLetter === choice.letter;
              const isWrong =
                revealed && isSelected && correctLetter !== choice.letter;
              const classes = [
                "choice",
                isSelected ? "selected" : "",
                isCorrect ? "correct" : "",
                isWrong ? "wrong" : "",
                locked ? "locked" : "",
              ]
                .filter(Boolean)
                .join(" ");
              return (
                <li key={choice.letter}>
                  <button
                    type="button"
                    class={classes}
                    aria-pressed={isSelected}
                    aria-disabled={locked}
                    tabIndex={locked ? -1 : index === activeChoiceIndex ? 0 : -1}
                    data-letter={choice.letter}
                    onClick={() => {
                      if (!locked) choose(choice.letter);
                    }}
                  >
                    <span class="choice-letter letter" aria-hidden="true">
                      {choice.letter}
                    </span>
                    <ChoiceContent
                      choice={choice}
                      showArabic={showArabic}
                    />
                  </button>
                </li>
              );
            })}
          </ul>


          {!isMobile && feedback}

          {current.review.length > 0 && (
            <div class="review-note">
              <span class="rn-label">{t(lang, "translationReview")}:</span>{" "}
              {current.review.join(" · ")}
            </div>
          )}

          <p class="detail hint">
            {t(lang, session.mode === "exam" ? "examHint" : "practiceHint")}
          </p>
        </article>

        {session.mode === "practice" &&
          session.index < total - 1 &&
          answered > 0 && (
            <div class="quiz-finish-row">
              <button
                type="button"
                class="btn btn-ghost btn-small"
                disabled={submitting}
                onClick={() => void finish()}
              >
                {t(lang, "finish")}
              </button>
            </div>
          )}

        {storageError && (
          <p class="notice notice-bad" role="alert">
            {t(lang, "storageError")}
          </p>
        )}
      </main>

      {isMobile && feedback && (
        <div class="quiz-feedback">{feedback}</div>
      )}

      <nav class="quiz-nav quiz-actions" aria-label={t(lang, "questionNavigator")}>
        <div class="quiz-nav-inner">
          <button
            type="button"
            class="btn"
            disabled={session.index === 0}
            onClick={() =>
              updateSession(goTo(session, session.index - 1, total))
            }
          >
            {t(lang, "previous")}
          </button>
          <button
            type="button"
            class="btn btn-map"
            aria-label={t(lang, "questionNavigator")}
            title={t(lang, "questionNavigator")}
            onClick={() => setShowNavigator(true)}
          >
            <Icon name="grid" />
          </button>
          {session.mode === "practice" && session.index < total - 1 && (
            <button
              type="button"
              class="btn btn-ghost quiz-nav-finish"
              aria-label={t(lang, "finish")}
              title={t(lang, "finish")}
              disabled={answered === 0 || submitting}
              onClick={() => void finish()}
            >
              <Icon name="check" />
            </button>
          )}
          {session.index < total - 1 ? (
            <button
              type="button"
              class="btn btn-primary primary"
              onClick={() =>
                updateSession(goTo(session, session.index + 1, total))
              }
            >
              {t(lang, "next")}
            </button>
          ) : session.mode === "exam" ? (
            <button
              type="button"
              class="btn btn-primary primary"
              onClick={requestSubmit}
            >
              {t(lang, "submit")}
            </button>
          ) : (
            <button
              type="button"
              class="btn btn-primary primary"
              disabled={answered === 0 || submitting}
              onClick={() => void finish()}
            >
              {t(lang, "finish")}
            </button>
          )}
        </div>
      </nav>

      {showNavigator && (
        <QuizNavigator
          lang={lang}
          exam={exam}
          session={session}
          bookmarks={bookmarks}
          onSelect={(index) => updateSession(goTo(session, index, total))}
          onClose={() => setShowNavigator(false)}
        />
      )}

      {showInfo && (
        <Dialog titleId="qinfo-title" onClose={() => setShowInfo(false)}>
          <h2 id="qinfo-title">{t(lang, "questionInfo")}</h2>
          <div class="qinfo">
            {exam.scope && current.sourceExam && (
              <p class="qinfo-meta muted small">
                <DataValue
                  template={t(lang, "fromExam", { name: "\u0000" })}
                  value={current.sourceExam}
                  lang="tr"
                />
              </p>
            )}
            {revealed && selected && selected !== correctLetter && correctLetter && (
              <p class="qinfo-answer">
                <b>{t(lang, "correctAnswer")}:</b>{" "}
                <bdi dir="ltr">
                  {correctLetter}) {correctChoice?.turkish.text ?? ""}
                </bdi>
              </p>
            )}
            {revealed && current.answerUnknown && (
              <p class="qinfo-answer">{t(lang, "answerUnavailable")}</p>
            )}
            {exam.scope && exam.sourceExams && exam.sourceExams.length > 0 && (
              <div class="qinfo-exams">
                <div class="qinfo-label">{t(lang, "includedExams")}</div>
                <ul>
                  {exam.sourceExams.map((name) => (
                    <li key={name}>
                      <bdi lang="tr">{name}</bdi>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {current.review.length > 0 && (
              <div class="review-note">
                <span class="rn-label">{t(lang, "translationReview")}:</span>{" "}
                {current.review.join(" · ")}
              </div>
            )}
            {!revealed && (
              <p class="qinfo-hint muted small">
                {t(lang, session.mode === "exam" ? "examHint" : "practiceHint")}
              </p>
            )}
            <div class="dialog-actions">
              <button
                type="button"
                class="btn btn-ghost"
                onClick={() => setShowInfo(false)}
              >
                {t(lang, "mapClose")}
              </button>
            </div>
          </div>
        </Dialog>
      )}

      {confirmSubmit && (
        <ConfirmDialog
          titleId="submit-title"
          title={t(lang, "submitTitle")}
          body={t(lang, "submitBody", {
            n: formatNumber(lang, unanswered),
          })}
          cancelLabel={t(lang, "cancel")}
          confirmLabel={t(lang, "submit")}
          tone="primary"
          busy={submitting}
          onClose={() => setConfirmSubmit(false)}
          onConfirm={() => void finish()}
        />
      )}

      {confirmQuit && (
        <ConfirmDialog
          titleId="quit-title"
          title={t(lang, "quitTitle")}
          body={t(lang, "quitBody")}
          cancelLabel={t(lang, "quitKeep")}
          confirmLabel={t(lang, "quitLeave")}
          tone="primary"
          onClose={() => setConfirmQuit(false)}
          onConfirm={() => {
            setConfirmQuit(false);
            navigate(`/course/${exam.courseId}`);
          }}
        />
      )}
    </>
  );
}
