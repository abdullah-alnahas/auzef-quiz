import { useEffect, useRef, useState } from "preact/hooks";
import {
  DEFAULT_SCOPE_GROUPS,
  examsForScope,
  groupOf,
  SCOPE_GROUPS,
  scopeCode,
} from "../combine.ts";
import { ConfirmDialog } from "../components.tsx";
import { Icon } from "../icons.tsx";
import { scopeGroupKey, t, type Key, type Lang } from "../i18n.ts";
import type { ScreenProps } from "../props.ts";
import {
  courseStatus,
  downloadExam,
  removeExam,
  type DownloadState,
  type Progress,
} from "../downloads.ts";
import { foldTr, formatNumber, properCase } from "../text.ts";
import type { ExamSummary, ScopeGroup } from "../types.ts";

function yearOf(name: string): number {
  const match = /(19|20)\d{2}/.exec(name);
  return match ? Number(match[0]) : 0;
}

const STATUS_LABEL_KEYS: Record<DownloadState, Key | null> = {
  none: null,
  complete: "downloaded",
  partial: "incompleteDownload",
  update: "updateAvailable",
};

function statusLabel(lang: Lang, status: DownloadState): string {
  const key = STATUS_LABEL_KEYS[status];
  return key ? t(lang, key) : "";
}

export function Course({ manifest, prefs, navigate, courseId }: ScreenProps & {
  courseId: string;
}) {
  const { lang } = prefs;
  const course = manifest.courses.find((entry) => entry.courseId === courseId);
  const [statuses, setStatuses] = useState<Record<string, DownloadState>>({});
  const [progress, setProgress] = useState<Record<string, Progress>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<ExamSummary | null>(null);
  const [selectedGroups, setSelectedGroups] =
    useState<ScopeGroup[]>(DEFAULT_SCOPE_GROUPS);
  const [examQuery, setExamQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  const refresh = async (): Promise<void> => {
    if (!course) return;
    try {
      setStatuses(await courseStatus(course.exams));
    } catch {
      // Cache storage unavailable: keep the current labels instead of crashing.
    }
  };

  useEffect(() => {
    setExamQuery("");
    void refresh();
  }, [courseId]);

  if (!course) {
    return (
      <main class="shell" id="main" tabIndex={-1}>
        <p class="notice">{t(lang, "error")}</p>
      </main>
    );
  }

  const scoped = examsForScope(course, selectedGroups);
  const scopedQuestions = scoped.reduce((n, exam) => n + exam.questionCount, 0);

  const totalQuestions = course.exams.reduce(
    (n, exam) => n + exam.questionCount,
    0,
  );
  const needle = foldTr(examQuery.trim());
  const filteredExams = needle
    ? course.exams.filter((exam) => foldTr(exam.exam).includes(needle))
    : course.exams;

  /** Returns false when this exam failed, so a bulk run can report it. */
  async function download(exam: ExamSummary): Promise<boolean> {
    setError(false);
    // Mark the row as in flight before the first await so the button reacts
    // immediately and cannot be triggered twice.
    setProgress((current) => ({
      ...current,
      [exam.examId]: { done: 0, total: 0 },
    }));
    try {
      await downloadExam(exam, (value) =>
        setProgress((current) => ({ ...current, [exam.examId]: value })),
      );
      return true;
    } catch {
      setError(true);
      return false;
    } finally {
      setProgress((current) => {
        const next = { ...current };
        delete next[exam.examId];
        return next;
      });
      await refresh();
    }
  }

  async function downloadAll(): Promise<void> {
    if (!course) return;
    setBusy(true);
    setError(false);
    let failed = false;
    try {
      for (const exam of course.exams) {
        if ((await courseStatus([exam]))[exam.examId] === "complete") continue;
        failed = !(await download(exam)) || failed;
      }
    } catch {
      failed = true;
    }
    setError(failed);
    setBusy(false);
  }

  const sections = SCOPE_GROUPS.map((group) => {
    const exams = filteredExams
      .filter((exam) => groupOf(exam) === group)
      .sort(
        (a, b) =>
          yearOf(b.exam) - yearOf(a.exam) ||
          a.exam.localeCompare(b.exam, "tr"),
      );
    if (exams.length === 0) return null;
    return (
      <section
        key={group}
        class="scope-section"
        aria-labelledby={`scope-${group}`}
      >
        <div class="scope-head">
          <h2 id={`scope-${group}`}>{t(lang, scopeGroupKey(group))}</h2>
          <span class="count">
            {formatNumber(lang, exams.length)} {t(lang, "unitExam")}
          </span>
        </div>
        <div class="exam-grid">
          {exams.map((exam) => {
            const status = statuses[exam.examId] ?? "none";
            const running = progress[exam.examId];
            return (
              <article
                key={exam.examId}
                class="exam-card"
                data-exam-id={exam.examId}
              >
                <div class="name">
                  <bdi lang="tr">{properCase(exam.exam)}</bdi>
                </div>
                {(exam.mock || exam.type === "unite" || status !== "none") && (
                  <div class="badges">
                    {exam.mock && (
                      <span class="pill pill-mock">
                        {t(lang, "mockBadge")}
                      </span>
                    )}
                    {exam.type === "unite" && (
                      <span class="pill pill-unit">
                        {t(lang, "unitBadge")}
                      </span>
                    )}
                    {status !== "none" && (
                      <span class={`pill pill-${status}`}>
                        {statusLabel(lang, status)}
                      </span>
                    )}
                  </div>
                )}
                <div class="qcount">
                  {formatNumber(lang, exam.questionCount)}{" "}
                  {t(lang, "unitQuestion")}
                </div>
                <div class="actions">
                  <button
                    type="button"
                    class="btn primary"
                    onClick={() => navigate(`/quiz/${exam.examId}/practice`)}
                  >
                    {t(lang, "practice")}
                  </button>
                  <button
                    type="button"
                    class="btn secondary"
                    onClick={() => navigate(`/quiz/${exam.examId}/exam`)}
                  >
                    {t(lang, "examShort")}
                  </button>
                </div>
                <div class="download-row">
                  {status === "none" ||
                  status === "partial" ||
                  status === "update" ? (
                    <button
                      type="button"
                      class="btn btn-ghost btn-small"
                      disabled={Boolean(running)}
                      onClick={() => void download(exam)}
                    >
                      {running
                        ? running.total
                          ? `${t(lang, "downloading")} ${running.done}/${running.total}`
                          : t(lang, "downloading")
                        : status === "update"
                          ? t(lang, "retry")
                          : t(lang, "downloadExam")}
                    </button>
                  ) : (
                    <button
                      type="button"
                      class="btn btn-ghost btn-small"
                      onClick={() => setRemoveTarget(exam)}
                    >
                      {t(lang, "remove")}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
          {!needle && (
            <div class="exam-card combined-card">
              <div class="qcount">
                {t(lang, "combinedFrom", {
                  n: formatNumber(lang, exams.length),
                })}
              </div>
              <div class="combined-actions">
                <button
                  type="button"
                  class="btn"
                  onClick={() =>
                    navigate(
                      `/combined/${course.courseId}/${scopeCode([group])}/practice`,
                    )
                  }
                >
                  {t(lang, "practice")}
                </button>
                <button
                  type="button"
                  class="btn btn-primary"
                  onClick={() =>
                    navigate(
                      `/combined/${course.courseId}/${scopeCode([group])}/exam`,
                    )
                  }
                >
                  {t(lang, "examShort")}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    );
  });

  const inFlight = Object.entries(progress)
    .map(([examId, value]) => ({
      exam: course.exams.find((entry) => entry.examId === examId),
      value,
    }))
    .filter((entry) => entry.exam);

  const clearExamSearch = (): void => {
    setExamQuery("");
    searchRef.current?.focus();
  };

  return (
    <>
      <nav class="crumbs shell" aria-label={t(lang, "backToCourses")}>
        <a class="crumb" href="#/">
          <Icon
            name={lang === "ar" ? "arrow-right" : "arrow-left"}
            className="icon-sm"
          />
          {t(lang, "backToCourses")}
        </a>
      </nav>
      <main class="shell" id="main" tabIndex={-1}>
        <div class="page-head">
          <h1>
            <bdi lang="tr">{properCase(course.course)}</bdi>
          </h1>
          <div class="meta">
            <span class="pill">
              {formatNumber(lang, course.exams.length)} {t(lang, "unitExam")}
            </span>
            <span class="pill">
              {formatNumber(lang, totalQuestions)} {t(lang, "unitQuestion")}
            </span>
          </div>
          <div class="course-tools">
            <button
              type="button"
              class="btn btn-small"
              disabled={busy}
              onClick={() => void downloadAll()}
            >
              {t(lang, "downloadCourse")}
            </button>
          </div>
        </div>

        {error && (
          <p class="notice notice-bad" role="alert">
            {t(lang, "downloadFailed")}
          </p>
        )}
        <p class="visually-hidden" role="status" aria-live="polite">
          {inFlight.length > 0 && (
            <>
              {t(lang, "downloading")}{" "}
              <bdi lang="tr">{inFlight[0].exam!.exam}</bdi>
              {inFlight[0].value.total
                ? ` ${inFlight[0].value.done}/${inFlight[0].value.total}`
                : ""}
            </>
          )}
        </p>

        <div class="course-filter">
          <label class="field-label" for="exam-search">
            {t(lang, "examSearchLabel")}
          </label>
          <div class="search">
            <Icon name="search" />
            <input
              ref={searchRef}
              id="exam-search"
              type="search"
              placeholder={t(lang, "examSearchPlaceholder")}
              value={examQuery}
              data-action="exam-search-input"
              autocomplete="off"
              onInput={(event) =>
                setExamQuery((event.target as HTMLInputElement).value)
              }
            />
            {examQuery && (
              <button
                type="button"
                class="clear"
                data-action="clear-exam-search"
                aria-label={t(lang, "clearSearch")}
                onClick={clearExamSearch}
              >
                <Icon name="close" className="icon-sm" />
              </button>
            )}
          </div>
        </div>

        <section class="test-all" aria-labelledby="test-all-title">
          <h2 id="test-all-title">{t(lang, "testAll")}</h2>
          <p class="muted small">{t(lang, "testAllHint")}</p>
          <div
            class="scope-tabs"
            role="group"
            aria-label={t(lang, "testAll")}
          >
            {SCOPE_GROUPS.map((group) => {
              const active = selectedGroups.includes(group);
              return (
                <button
                  key={group}
                  type="button"
                  class={active ? "btn btn-small primary" : "btn btn-small secondary"}
                  aria-pressed={active}
                  onClick={() =>
                    setSelectedGroups((current) =>
                      current.includes(group)
                        ? current.filter((item) => item !== group)
                        : [...current, group],
                    )
                  }
                >
                  {t(lang, scopeGroupKey(group))}
                </button>
              );
            })}
          </div>
          <p class="muted small">
            {formatNumber(lang, scoped.length)} {t(lang, "unitExam")} ·{" "}
            {formatNumber(lang, scopedQuestions)} {t(lang, "unitQuestion")}
          </p>
          <details class="combined-list">
            <summary>
              {t(lang, "includedExams")} ({formatNumber(lang, scoped.length)})
            </summary>
            <ul>
              {scoped.map((exam) => (
                <li key={exam.examId}>
                  <bdi lang="tr">{exam.exam}</bdi>
                </li>
              ))}
            </ul>
          </details>
          <div class="row-actions">
            <button
              type="button"
              class="btn btn-primary"
              disabled={scoped.length === 0}
              onClick={() =>
                navigate(
                  `/combined/${course.courseId}/${scopeCode(selectedGroups)}/practice`,
                )
              }
            >
              {t(lang, "practice")}
            </button>
            <button
              type="button"
              class="btn secondary"
              disabled={scoped.length === 0}
              onClick={() =>
                navigate(
                  `/combined/${course.courseId}/${scopeCode(selectedGroups)}/exam`,
                )
              }
            >
              {t(lang, "exam")}
            </button>
          </div>
        </section>

        {sections.some(Boolean) ? (
          sections
        ) : examQuery.trim() ? (
          <div class="empty-note">
            <p>{t(lang, "noExamSearchResults", { q: examQuery.trim() })}</p>
            <button
              type="button"
              class="btn btn-small"
              onClick={clearExamSearch}
            >
              {t(lang, "clearSearch")}
            </button>
          </div>
        ) : (
          <div class="empty-note">{t(lang, "noExams")}</div>
        )}
      </main>

      {removeTarget && (
        <ConfirmDialog
          titleId="remove-title"
          title={t(lang, "remove")}
          body={
            <>
              <bdi lang="tr">{removeTarget.exam}</bdi>
              <br />
              {t(lang, "deleteConfirm")}
            </>
          }
          cancelLabel={t(lang, "cancel")}
          confirmLabel={t(lang, "confirm")}
          onClose={() => setRemoveTarget(null)}
          onConfirm={() => {
            const target = removeTarget;
            setRemoveTarget(null);
            if (target) void removeExam(target).then(refresh);
          }}
        />
      )}
    </>
  );
}
