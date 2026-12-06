import type { LanguageCode } from "../types";
import { bnCatalog } from "./bn";
import { enCatalog } from "./en";
import { hiCatalog } from "./hi";
import { mrCatalog } from "./mr";
import { taCatalog } from "./ta";
import type { PluralForms, TranslationCatalog, UiLanguageCode } from "./types";

export type { PluralForms, TranslationCatalog, UiLanguageCode };

export const CATALOGS: Record<LanguageCode, TranslationCatalog> = {
  "en-IN": enCatalog,
  "hi-IN": hiCatalog,
  "mr-IN": mrCatalog,
  "ta-IN": taCatalog,
  "bn-IN": bnCatalog,
};

export const VALID_LANGUAGE_CODES: LanguageCode[] = [
  "hi-IN",
  "mr-IN",
  "ta-IN",
  "bn-IN",
  "en-IN",
];

/**
 * Defaults to the browser language when it is one of the 5 supported languages,
 * otherwise falls back to English ("en-IN").
 */
export function detectBrowserLanguage(navLang?: string): LanguageCode {
  const raw =
    navLang ??
    (typeof navigator !== "undefined" ? navigator.language || "" : "");
  const lower = raw.trim().toLowerCase();
  if (lower.startsWith("hi")) return "hi-IN";
  if (lower.startsWith("mr")) return "mr-IN";
  if (lower.startsWith("ta")) return "ta-IN";
  if (lower.startsWith("bn")) return "bn-IN";
  if (lower.startsWith("en")) return "en-IN";
  return "en-IN";
}

/**
 * Wraps a translated string for pseudo-locale testing ("xx"):
 * `[[text ~~~~]]` (~40% longer while preserving `{param}` placeholders).
 */
export function toPseudoLocale(text: string): string {
  const extraLen = Math.max(2, Math.ceil(text.length * 0.4));
  const pad = "~".repeat(Math.min(20, extraLen));
  return `[[${text} ${pad}]]`;
}

function getByPath(obj: unknown, key: string): unknown {
  const parts = key.split(".");
  let cur: unknown = obj;
  for (const part of parts) {
    if (!cur || typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

function interpolate(
  template: string,
  params?: Record<string, string | number>
): string {
  if (!params) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (full, name) =>
    params[name] !== undefined ? String(params[name]) : full
  );
}

export function getCatalog(lang: UiLanguageCode): TranslationCatalog {
  if (lang === "xx") return enCatalog;
  return CATALOGS[lang] ?? enCatalog;
}

export function translate(
  lang: UiLanguageCode,
  key: string,
  params?: Record<string, string | number>
): string {
  const catalog = getCatalog(lang);
  let val = getByPath(catalog, key);
  if (typeof val !== "string" || !val) {
    val = getByPath(enCatalog, key);
  }
  if (typeof val !== "string") {
    return key;
  }
  const formatted = interpolate(val, params);
  return lang === "xx" ? toPseudoLocale(formatted) : formatted;
}

export function translatePlural(
  lang: UiLanguageCode,
  key: string,
  count: number,
  params?: Record<string, string | number>
): string {
  const catalog = getCatalog(lang);
  let forms = getByPath(catalog, key) as PluralForms | undefined;
  if (!forms || typeof forms !== "object") {
    forms = getByPath(enCatalog, key) as PluralForms | undefined;
  }
  if (!forms || typeof forms !== "object") {
    return key;
  }
  const locale = lang === "xx" ? "en-IN" : lang;
  const pr = new Intl.PluralRules(locale);
  const category = pr.select(count);
  const template = category === "one" && forms.one ? forms.one : forms.other;
  const formatted = interpolate(template, { count, ...params });
  return lang === "xx" ? toPseudoLocale(formatted) : formatted;
}

function toIntlLocale(lang: UiLanguageCode): string {
  const base = lang === "xx" ? "en-IN" : lang;
  return `${base}-u-nu-latn`;
}

export function formatNumberLocalized(
  value: number,
  lang: UiLanguageCode = "en-IN"
): string {
  try {
    return new Intl.NumberFormat(toIntlLocale(lang)).format(value);
  } catch {
    return String(value);
  }
}

export function formatDateLocalized(
  date: Date,
  lang: UiLanguageCode = "en-IN",
  options: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "short",
    year: "numeric",
  }
): string {
  try {
    return new Intl.DateTimeFormat(toIntlLocale(lang), options).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function formatRelativeDaysLocalized(
  diffDays: number,
  lang: UiLanguageCode = "en-IN"
): string {
  try {
    const rtf = new Intl.RelativeTimeFormat(toIntlLocale(lang), {
      numeric: "auto",
    });
    return rtf.format(diffDays, "day");
  } catch {
    if (diffDays === 0) return "Today";
    if (diffDays === 1) return "Tomorrow";
    if (diffDays === -1) return "Yesterday";
    return diffDays > 0 ? `in ${diffDays} days` : `${Math.abs(diffDays)} days ago`;
  }
}

export function mapServerErrorToMessage(
  lang: UiLanguageCode,
  errorCode?: string,
  fallback?: string
): string {
  if (errorCode === "UPSTREAM_BAD_REQUEST" && fallback) {
    return lang === "xx" ? toPseudoLocale(fallback) : fallback;
  }
  const errors = getCatalog(lang).errors as Record<string, string>;
  if (errorCode && errors[errorCode]) {
    const msg = errors[errorCode];
    return lang === "xx" ? toPseudoLocale(msg) : msg;
  }
  return translate(lang, "errors.GENERIC");
}
