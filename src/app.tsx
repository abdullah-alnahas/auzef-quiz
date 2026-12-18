import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { loadManifest } from "./data.ts";
import { Icon } from "./icons.tsx";
import { t, dirOf } from "./i18n.ts";
import { navigate, type ScreenProps } from "./props.ts";
import { applyUpdate, registerServiceWorker } from "./pwa.ts";
import { parseRoute } from "./route.ts";
import { DEFAULT_PREFS, loadPrefs, setPref, type Prefs } from "./storage.ts";
import { formatNumber, properCase } from "./text.ts";
import type { AppManifest } from "./types.ts";
import { Home } from "./screens/home.tsx";
import { Course } from "./screens/course.tsx";
import { Quiz } from "./screens/quiz.tsx";
import { Results } from "./screens/results.tsx";

function useHash(): string {
  const [hash, setHash] = useState(window.location.hash || "#/");
  useEffect(() => {
    const onChange = (): void => setHash(window.location.hash || "#/");
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return hash;
}

/**
 * The pre-paint script in `index.html` resolves the stored theme into
 * localStorage/`data-theme`. Starting from that hint keeps the first render
 * from clearing the attribute while IndexedDB is still opening.
 */
function initialTheme(): Prefs["theme"] {
  try {
    const stored = localStorage.getItem("auzef.theme");
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    /* storage blocked: fall back to the default */
  }
  return DEFAULT_PREFS.theme;
}

function systemPrefersDark(): boolean {
  return typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-color-scheme: dark)").matches
    : false;
}

function Masthead({
  prefs,
  isDark,
  onToggleLang,
  onToggleTheme,
}: {
  prefs: Prefs;
  isDark: boolean;
  onToggleLang: () => void;
  onToggleTheme: () => void;
}) {
  const { lang } = prefs;
  return (
    <header class="masthead shell app-header">
      <div class="masthead-top">
        <div class="brand">
          <h1 class="brand-name">
            <a class="brand-link" href="#/">
              {t(lang, "appName")}
            </a>
          </h1>
          <p class="tagline">{t(lang, "tagline")}</p>
        </div>
        <div class="masthead-controls">
          <button
            type="button"
            class="btn btn-ghost btn-small"
            onClick={onToggleLang}
            title={t(lang, "switchLanguage")}
          >
            <span>{lang === "ar" ? "Türkçe" : "العربية"}</span>
            <span class="visually-hidden">
              {" "}
              — {t(lang, "switchLanguage")}
            </span>
          </button>
          <button
            type="button"
            class="btn btn-ghost btn-small btn-icon"
            onClick={onToggleTheme}
            title={t(lang, "theme")}
            aria-label={t(lang, "theme")}
          >
            <Icon name={isDark ? "moon" : "sun"} />
          </button>
        </div>
      </div>
    </header>
  );
}

function Footer({ manifest, prefs }: { manifest: AppManifest; prefs: Prefs }) {
  const { lang } = prefs;
  const exams = manifest.courses.reduce(
    (sum, course) => sum + course.exams.length,
    0,
  );
  const questions = manifest.courses.reduce(
    (sum, course) =>
      sum + course.exams.reduce((n, exam) => n + exam.questionCount, 0),
    0,
  );
  return (
    <footer class="footer shell">
      <div class="footer-row">
        <span>{t(lang, "conceptNote")}</span>
        <div class="footer-stats">
          <span>
            <b>{formatNumber(lang, manifest.courses.length)}</b>{" "}
            {t(lang, "courses")}
          </span>
          <span>
            <b>{formatNumber(lang, exams)}</b> {t(lang, "unitExam")}
          </span>
          <span>
            <b>{formatNumber(lang, questions)}</b>{" "}
            {t(lang, "unitQuestion")}
          </span>
        </div>
      </div>
      <div class="footer-row footer-privacy">
        <span>{t(lang, "privacyNote")}</span>
        <a
          href="https://github.com/abdullah-alnahas/auzef-quiz"
          target="_blank"
          rel="noopener noreferrer"
        >
          GitHub
        </a>
      </div>
    </footer>
  );
}

export function App() {
  const [prefs, setPrefsState] = useState<Prefs>(() => ({
    ...DEFAULT_PREFS,
    theme: initialTheme(),
  }));
  const [systemDark, setSystemDark] = useState<boolean>(systemPrefersDark);
  const [manifest, setManifest] = useState<AppManifest | null>(null);
  const [fatal, setFatal] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);
  const hash = useHash();
  const route = useMemo(() => parseRoute(hash), [hash]);
  const isQuiz = route.kind === "quiz" || route.kind === "combined";
  const mainRef = useRef<HTMLElement>(null);

  // The quiz is a fixed, one-question viewport on phones; lock the document
  // scroll only on that route so other screens keep normal page scrolling.
  useEffect(() => {
    document.documentElement.classList.toggle("quiz-route", isQuiz);
    return () => document.documentElement.classList.remove("quiz-route");
  }, [isQuiz]);

  useEffect(() => {
    registerServiceWorker(() => setUpdateReady(true));
    void (async () => {
      // Blocked storage (private mode, quota, policy) must not stop the app from
      // loading: fall back to defaults and tell the user progress won't persist.
      try {
        setPrefsState(await loadPrefs());
      } catch {
        setStorageError(true);
      }
      try {
        setManifest(await loadManifest());
      } catch {
        setFatal(true);
      }
    })();
  }, []);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (): void => setSystemDark(query.matches);
    query.addEventListener?.("change", onChange);
    return () => query.removeEventListener?.("change", onChange);
  }, []);

  const isDark =
    prefs.theme === "dark" || (prefs.theme === "system" && systemDark);

  useEffect(() => {
    document.documentElement.lang = prefs.lang;
    document.documentElement.dir = dirOf(prefs.lang);
    document.documentElement.dataset.theme = isDark ? "dark" : "light";
    document.documentElement.style.colorScheme = isDark ? "dark" : "light";
    try {
      localStorage.setItem("auzef.lang", prefs.lang);
    } catch {
      /* storage blocked: the first paint just uses the default language */
    }
  }, [prefs.lang, isDark]);

  // Hash routing keeps one document: give every route a distinct title so the
  // tab, history and screen-reader context describe the current screen.
  useEffect(() => {
    const app = t(prefs.lang, "appName");
    const courseId =
      route.kind === "course" || route.kind === "combined"
        ? route.courseId
        : null;
    const course = courseId
      ? manifest?.courses.find((entry) => entry.courseId === courseId)
      : undefined;
    const exam =
      route.kind === "quiz"
        ? manifest?.courses
            .flatMap((entry) => entry.exams)
            .find((entry) => entry.examId === route.examId)
        : undefined;
    let page = "";
    if (route.kind === "course" && course) page = properCase(course.course);
    else if (route.kind === "quiz" && exam) page = exam.exam;
    else if (route.kind === "combined" && course)
      page = properCase(course.course);
    else if (route.kind === "results") page = t(prefs.lang, "results");
    document.title = page ? `${page} — ${app}` : app;
  }, [prefs.lang, manifest, route]);

  // A hash route change swaps the whole view: move focus to the new screen so
  // keyboard and screen-reader users are not left at the top of the old one.
  const previousHash = useRef(hash);
  useEffect(() => {
    if (previousHash.current === hash) return;
    previousHash.current = hash;
    requestAnimationFrame(() => {
      const main =
        mainRef.current ?? document.querySelector<HTMLElement>("main");
      main?.focus({ preventScroll: true });
      window.scrollTo({ top: 0 });
    });
  }, [hash]);

  const updatePref = useCallback(
    <K extends keyof Prefs>(key: K, value: Prefs[K]): void => {
      setPrefsState((current) => ({ ...current, [key]: value }));
      setPref(key, value).catch(() => setStorageError(true));
    },
    [],
  );

  const props: ScreenProps | null = manifest
    ? { manifest, prefs, updatePref, navigate }
    : null;

  return (
    <>
      <a
        class="skip-link"
        href="#main"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById("main")?.focus();
        }}
      >
        {t(prefs.lang, "skipTo")}
      </a>

      {updateReady && (
        <div class="banner" role="status">
          <span>{t(prefs.lang, "updateReady")}</span>
          <span class="banner-actions">
            <button
              type="button"
              class="btn btn-primary btn-small"
              onClick={() => applyUpdate()}
            >
              {t(prefs.lang, "updateReload")}
            </button>
            <button
              type="button"
              class="btn btn-ghost btn-small"
              onClick={() => setUpdateReady(false)}
            >
              {t(prefs.lang, "later")}
            </button>
          </span>
        </div>
      )}

      {storageError && (
        <div
          class="banner banner-bad storage-banner"
          role="alert"
        >
          <span>{t(prefs.lang, "storageError")}</span>
          <button
            type="button"
            class="btn btn-ghost btn-small"
            aria-label={t(prefs.lang, "dismiss")}
            onClick={() => setStorageError(false)}
          >
            <Icon name="close" className="icon-sm" />
          </button>
        </div>
      )}

      {!props && (
        <main class="shell" id="main" ref={mainRef} tabIndex={-1}>
          {fatal ? (
            <p class="notice">{t(prefs.lang, "notDownloaded")}</p>
          ) : (
            <p class="muted loading-note">{t(prefs.lang, "loading")}</p>
          )}
        </main>
      )}

      {props && route.kind === "home" && (
        <>
          <Masthead
            prefs={prefs}
            isDark={isDark}
            onToggleLang={() =>
              updatePref("lang", prefs.lang === "ar" ? "tr" : "ar")
            }
            onToggleTheme={() =>
              updatePref("theme", isDark ? "light" : "dark")
            }
          />
          <main class="shell" id="main" ref={mainRef} tabIndex={-1}>
            <Home {...props} />
          </main>
          <Footer manifest={manifest!} prefs={prefs} />
        </>
      )}

      {props && route.kind === "course" && (
        <>
          <Course {...props} courseId={route.courseId} />
          <Footer manifest={manifest!} prefs={prefs} />
        </>
      )}

      {props && isQuiz && (
        <Quiz
          {...props}
          examId={route.kind === "quiz" ? route.examId : undefined}
          mode={route.mode}
          courseId={route.kind === "combined" ? route.courseId : undefined}
          scopeGroups={route.kind === "combined" ? route.groups : undefined}
        />
      )}

      {props && route.kind === "results" && (
        <>
          <Results {...props} attemptId={route.attemptId} />
          <Footer manifest={manifest!} prefs={prefs} />
        </>
      )}

      {props && route.kind === "unknown" && (
        <main class="shell" id="main" tabIndex={-1}>
          <p class="notice">{t(prefs.lang, "error")}</p>
        </main>
      )}
    </>
  );
}
