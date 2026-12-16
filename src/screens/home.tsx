import { useEffect, useState } from "preact/hooks";
import { ConfirmDialog } from "../components.tsx";
import { clearDownloads } from "../downloads.ts";
import { t } from "../i18n.ts";
import type { ScreenProps } from "../props.ts";
import {
  listSessions,
  resetProgress,
  type StoredSession,
} from "../storage.ts";

function fold(value: string): string {
  return value
    .replaceAll("İ", "i")
    .replaceAll("I", "ı")
    .toLowerCase();
}

export function Home({ manifest, prefs, updatePref: _updatePref, navigate: _navigate }: ScreenProps) {
  const [query, setQuery] = useState("");
  const [sessions, setSessions] = useState<StoredSession[]>([]);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDownloads, setConfirmDownloads] = useState(false);

  useEffect(() => {
    listSessions().then(setSessions).catch(() => setSessions([]));
  }, []);

  const needle = fold(query.trim());
  const courses = manifest.courses.filter(
    (course) => !needle || fold(course.course).includes(needle),
  );
  const allExams = manifest.courses.flatMap((course) => course.exams);
  const examById = new Map(allExams.map((exam) => [exam.examId, exam]));

  const resume = sessions
    .filter((session) => !session.submitted && Object.keys(session.answers).length > 0)
    .sort((a, b) => b.updatedAt - a.updatedAt)[0];
  const resumeExam = resume ? examById.get(resume.examId) : undefined;



  return (
    <div class="stack">
      <section class="home-hero">
        <h1>{t(prefs.lang, "courses")}</h1>
        <label class="field-label" for="course-search">{t(prefs.lang, "searchLabel")}</label>
        <div class="search">
          <svg class="icon icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
          <input id="course-search" type="search" placeholder={t(prefs.lang, "searchPlaceholder")}
            value={query} data-action="search-input" autocomplete="off" onInput={(event) => setQuery((event.target as HTMLInputElement).value)} />
          {query &&
            <button class="clear" data-action="clear-search" aria-label={t(prefs.lang, "clearSearch")}>
              <svg class="icon icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
            </button>
          }
        </div>
      </section>

      {resume && resumeExam && (
        <div class="resume-card">
          <div>
            <div class="label">{t(prefs.lang, "resume")}</div>
            <div class="what">{resumeExam.exam}</div>
            <span class="muted">
              <bdi lang="tr">{resumeExam.course}</bdi> ·{" "}
              {t(prefs.lang, resume.mode === "exam" ? "exam" : "practice")} ·{" "}
              {t(prefs.lang, "answeredCount", {
                a: Object.keys(resume.answers).length,
                n: resumeExam.questionCount,
              })}
            </span>
          </div>
          <a class="btn btn-primary" href="#/quiz/{resumeExam.examId}/{resume.mode}">{t(prefs.lang, "resume")}</a>
        </div>
      )}

      <section aria-labelledby="courses-title" class="stack-sm">
        <h2 id="courses-title">{t(prefs.lang, "courses")}</h2>
        {courses.length === 0 &&
          (needle ? (
            <div class="empty-state">
              <p class="muted">
                {t(prefs.lang, "noSearchResults", { q: query.trim() })}
              </p>
              <button type="button" class="secondary" onClick={() => setQuery("")}>
                {t(prefs.lang, "clearSearch")}
              </button>
            </div>
          ) : (
            <p class="muted">{t(prefs.lang, "noExams")}</p>
          ))}
        <ol class="course-list">
          {courses.map((course) => {
            const total = course.exams.length;
            return (
              <li key={course.courseId}>
                <a href="#/course/{course.courseId}">
                  <span class="course-text">
                    <strong><bdi lang="tr">String(course.course)</bdi></strong>
                    <span class="muted">
                      {total} {t(prefs.lang, "examUnit")} ·{" "}
                      {course.exams.reduce((n, exam) => n + exam.questionCount, 0)}{" "}
                      {t(prefs.lang, "questionUnit")}
                    </span>
                  </span>
                  <span class="course-arrow" aria-hidden="true">
                    <svg class="icon icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg>
                  </span>
                </a>
              </li>
            )
          }).join("")}
        </ol>
      </section>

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

      {confirmDownloads && (
        <ConfirmDialog
          titleId="downloads-title"
          title={t(prefs.lang, "removeDownloads")}
          body={t(prefs.lang, "deleteAllDownloads")}
          cancelLabel={t(prefs.lang, "cancel")}
          confirmLabel={t(prefs.lang, "confirm")}
          onClose={() => setConfirmDownloads(false)}
          onConfirm={() => {
            void clearDownloads();
            setConfirmDownloads(false);
          }}
        />
      )}

      {confirmReset && (
        <ConfirmDialog
          titleId="reset-title"
          title={t(prefs.lang, "resetProgress")}
          body={t(prefs.lang, "resetConfirm")}
          cancelLabel={t(prefs.lang, "cancel")}
          confirmLabel={t(prefs.lang, "confirm")}
          onClose={() => setConfirmReset(false)}
          onConfirm={() => {
            void resetProgress();
            setConfirmReset(false);
          }}
        />
      )}
    </div>
  );
}