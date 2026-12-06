import { getCatalog, translate, type UiLanguageCode } from "./i18n/index";

/**
 * Plain-language glossary for common Indian court case types and hearing stages.
 * Exact-match only; every entry is translated across all 5 languages.
 */
export function lookupGlossaryMeaning(
  label: string,
  lang: UiLanguageCode = "en-IN"
): string | null {
  const norm = label.trim().toLowerCase();
  if (!norm) return null;
  const glossary = getCatalog(lang).glossary as Record<string, string>;
  if (!Object.prototype.hasOwnProperty.call(glossary, norm)) {
    return null;
  }
  return translate(lang, `glossary.${norm}`);
}
