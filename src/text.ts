import type { Lang } from "./i18n.ts";

const CASE_STOPWORDS = new Set(["ve", "ile", "için", "veya", "ya", "ki", "de", "da"]);

/**
 * Data ships course names in mixed casing (ALL CAPS or title). Normalize for
 * display with Turkish casing rules: tr-TR keeps i↔İ and ı↔I correct.
 * Matches the Reading Room properCase() display helper.
 */
export function properCase(name: string): string {
  return String(name)
    .split(/\s+/)
    .map((word, i) =>
      word
        .split("-")
        .map((seg) => {
          if (!seg) return seg;
          const lower = seg.toLocaleLowerCase("tr-TR");
          const capped =
            lower.charAt(0).toLocaleUpperCase("tr-TR") + lower.slice(1);
          return i === 0 || !CASE_STOPWORDS.has(lower) ? capped : lower;
        })
        .join("-"),
    )
    .join(" ");
}

/** Turkish-aware search folding (matches concept's toLocaleLowerCase("tr-TR")). */
export function foldTr(value: string): string {
  return value.toLocaleLowerCase("tr-TR");
}

export function formatNumber(lang: Lang, value: number): string {
  return new Intl.NumberFormat(lang === "ar" ? "ar-u-nu-latn" : "tr-TR").format(
    value,
  );
}
