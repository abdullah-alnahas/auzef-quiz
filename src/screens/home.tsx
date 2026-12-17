import { useEffect, useRef, useState } from "preact/hooks";
import { Icon } from "../icons.tsx";
import { t } from "../i18n.ts";
import type { ScreenProps } from "../props.ts";
import { listSessions, type StoredSession } from "../storage.ts";
import { foldTr, formatNumber, properCase } from "../text.ts";

export function Home({ manifest, prefs }: ScreenProps) {
  const { lang } = prefs;
  const [query, setQuery] = useState("");
  const [sessions, setSessions] = useState<StoredSession[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    listSessions().then(setSessions).catch(() => setSessions([]));
  }, []);

  const needle = foldTr(query.trim());
  const displayName = (name: string): string => properCase(name);
  const courses = manifest.courses.filter(
    (course) =>
      !needle || foldTr(displayName(course.course)).includes(needle),
  );
  const allExams = manifest.courses.flatMap((course) => course.exams);
  const examById = new Map(allExams.map((exam) => [exam.examId, exam]));

  const resume = sessions
    .filter(
      (session) =>
        !session.submitted && Object.keys(session.answers).length > 0,
    )
    .sort((a, b) => b.updatedAt - a.updatedAt)[0];
  const resumeExam = resume ? examById.get(resume.examId) : undefined;

  const clearSearch = (): void => {
    setQuery("");
    inputRef.current?.focus();
  };

  return (
    <>
      <section class="home-hero">
        <h2>{t(lang, "courses")}</h2>
        <label class="field-label" for="course-search">
          {t(lang, "searchLabel")}
        </label>
        <div class="search">
          <Icon name="search" />
          <input
            ref={inputRef}
            id="course-search"
            type="search"
            placeholder={t(lang, "searchPlaceholder")}
            value={query}
            data-action="search-input"
            autocomplete="off"
            onInput={(event) =>
              setQuery((event.target as HTMLInputElement).value)
            }
          />
          {query && (
            <button
              type="button"
              class="clear"
              data-action="clear-search"
              aria-label={t(lang, "clearSearch")}
              onClick={clearSearch}
            >
              <Icon name="close" className="icon-sm" />
            </button>
          )}
        </div>
      </section>

      {resume && resumeExam && (
        <div class="resume-card">
          <div>
            <div class="label">{t(lang, "resume")}</div>
            <div class="what">
              <bdi lang="tr">{properCase(resumeExam.exam)}</bdi>
            </div>
            <span class="muted small">
              <bdi lang="tr">{properCase(resumeExam.course)}</bdi> ·{" "}
              {t(lang, resume.mode === "exam" ? "exam" : "practice")} ·{" "}
              {t(lang, "answeredCount", {
                a: Object.keys(resume.answers).length,
                n: resumeExam.questionCount,
              })}
            </span>
          </div>
          <a
            class="btn btn-primary"
            href={`#/quiz/${resumeExam.examId}/${resume.mode}`}
          >
            {t(lang, "resume")}
          </a>
        </div>
      )}

      <section aria-labelledby="courses-title">
        <h2 id="courses-title" class="visually-hidden">
          {t(lang, "courses")}
        </h2>
        {courses.length === 0 ? (
          needle ? (
            <div class="empty-note">
              <p>{t(lang, "noSearchResults", { q: query.trim() })}</p>
              <button type="button" class="btn btn-small" onClick={clearSearch}>
                {t(lang, "clearSearch")}
              </button>
            </div>
          ) : (
            <p class="empty-note">{t(lang, "noExams")}</p>
          )
        ) : (
          <ol class="course-list">
            {courses.map((course, index) => {
              const questions = course.exams.reduce(
                (sum, exam) => sum + exam.questionCount,
                0,
              );
              return (
                <li key={course.courseId} class="course-row">
                  <a href={`#/course/${course.courseId}`}>
                    <span class="course-index" aria-hidden="true">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span class="course-name">
                      <strong>
                        <bdi lang="tr">{displayName(course.course)}</bdi>
                      </strong>
                    </span>
                    <span class="course-meta">
                      {formatNumber(lang, course.exams.length)}{" "}
                      {t(lang, "unitExam")} ·{" "}
                      {formatNumber(lang, questions)} {t(lang, "unitQuestion")}
                    </span>
                    <span class="course-arrow" aria-hidden="true">
                      <Icon
                        name={lang === "ar" ? "arrow-left" : "arrow-right"}
                        className="icon-sm"
                      />
                    </span>
                  </a>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </>
  );
}
