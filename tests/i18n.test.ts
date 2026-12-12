import test from "node:test";
import assert from "node:assert/strict";
import {
  CATALOGS,
  detectBrowserLanguage,
  formatDateLocalized,
  formatNumberLocalized,
  formatRelativeDaysLocalized,
  mapServerErrorToMessage,
  toPseudoLocale,
  translate,
  translatePlural,
} from "../src/lib/i18n/index";
import {
  loadSettingsFromStorage,
  saveSettingsToStorage,
  DEFAULT_SETTINGS,
} from "../src/lib/settings";
import { LANGUAGES, LanguageCode } from "../src/lib/types";

function flattenCatalog(
  obj: unknown,
  prefix = ""
): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  if (!obj || typeof obj !== "object") return out;
  if (Array.isArray(obj)) {
    obj.forEach((item, i) => {
      if (typeof item === "string") {
        out.push([`${prefix}[${i}]`, item]);
      } else {
        out.push(...flattenCatalog(item, `${prefix}[${i}]`));
      }
    });
    return out;
  }
  for (const [k, v] of Object.entries(obj)) {
    const nextKey = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "string") {
      out.push([nextKey, v]);
    } else {
      out.push(...flattenCatalog(v, nextKey));
    }
  }
  return out;
}

function extractPlaceholders(s: string): string[] {
  const matches = s.match(/\{([a-zA-Z0-9_]+)\}/g) || [];
  return [...new Set(matches)].sort();
}

const ALLOWED_LATIN_TOKENS = [
  "KYR",
  "Nellai Habitants",
  "NALSA",
  "CNR",
  "FIR",
  "eCourtsIndia",
  "eCourts",
  "Sarvam",
  "Gemini",
  "Hey Kural",
  "WhatsApp",
  "India Code",
  "CSV",
  "Chrome",
  "Google",
  "kyr-court-records",
  "MHPU010045212024",
  "ECOURTS_API_KEY",
  "AI",
  "cybercrime.gov.in",
  "UTR",
  "OTP",
  "PIN",
  "PDF",
];

function latinLetterRatio(s: string): number {
  let cleaned = s.replace(/\{[a-zA-Z0-9_]+\}/g, "");
  for (const token of ALLOWED_LATIN_TOKENS) {
    cleaned = cleaned.split(token).join("");
  }
  const letters = cleaned.replace(/[^A-Za-z]/g, "");
  const nonSpace = cleaned.replace(/\s+/g, "");
  if (nonSpace.length === 0) return 0;
  return letters.length / nonSpace.length;
}

test("all 5 language catalogs have identical keys, non-empty values, matching placeholders, and no untranslated English", () => {
  const enEntries = flattenCatalog(CATALOGS["en-IN"]);
  const enMap = new Map(enEntries);

  for (const lang of LANGUAGES) {
    const entries = flattenCatalog(CATALOGS[lang.code]);
    const map = new Map(entries);

    for (const [key, enVal] of enMap) {
      assert.ok(map.has(key), `Missing key "${key}" in ${lang.code}`);
      const val = map.get(key)!;
      assert.ok(
        val.trim().length > 0,
        `Empty value for key "${key}" in ${lang.code}`
      );

      assert.deepEqual(
        extractPlaceholders(val),
        extractPlaceholders(enVal),
        `Placeholder mismatch for "${key}" in ${lang.code}`
      );

      if (lang.code !== "en-IN" && key !== "results.csvFilename") {
        const ratio = latinLetterRatio(val);
        assert.ok(
          ratio < 0.35,
          `Suspected untranslated English in ${lang.code} for "${key}": "${val}" (ratio=${ratio.toFixed(2)})`
        );
      }
    }

    for (const [key] of map) {
      assert.ok(enMap.has(key), `Extra key "${key}" in ${lang.code}`);
    }
  }
});

test("plural, date, relative time, and Latin-digit number formatting work in all 5 languages", () => {
  const sampleDate = new Date(2026, 11, 5); // 5 Dec 2026
  for (const lang of LANGUAGES) {
    const oneMatch = translatePlural(lang.code, "results.summaryMatchCount", 1, {
      count: 1,
    });
    const fiveMatches = translatePlural(
      lang.code,
      "results.summaryMatchCount",
      5,
      { count: 5 }
    );
    assert.ok(oneMatch.includes("1"));
    assert.ok(fiveMatches.includes("5"));

    const num = formatNumberLocalized(500, lang.code);
    assert.equal(num, "500"); // Latin digits enforced via -u-nu-latn

    const formattedDate = formatDateLocalized(sampleDate, lang.code);
    assert.ok(formattedDate.includes("2026"));

    const relToday = formatRelativeDaysLocalized(0, lang.code);
    const relFiveDays = formatRelativeDaysLocalized(5, lang.code);
    assert.ok(relToday.trim().length > 0);
    assert.ok(relFiveDays.includes("5"));
  }
});

test("browser language detection and localStorage persistence with private-mode fallback", () => {
  assert.equal(detectBrowserLanguage("hi-IN"), "hi-IN");
  assert.equal(detectBrowserLanguage("mr"), "mr-IN");
  assert.equal(detectBrowserLanguage("ta-IN"), "ta-IN");
  assert.equal(detectBrowserLanguage("bn-BD"), "bn-IN");
  assert.equal(detectBrowserLanguage("en-US"), "en-IN");
  assert.equal(detectBrowserLanguage("fr-FR"), "en-IN");

  // Private-mode fallback when storage throws
  const brokenStorage = {
    getItem() {
      throw new Error("SecurityError");
    },
    setItem() {
      throw new Error("SecurityError");
    },
  };
  assert.deepEqual(loadSettingsFromStorage(brokenStorage), DEFAULT_SETTINGS);
  assert.doesNotThrow(() =>
    saveSettingsToStorage({ ...DEFAULT_SETTINGS, uiLanguage: "ta-IN" }, brokenStorage)
  );
});

test("CSV headers and server error codes map cleanly in all 5 languages", () => {
  const errorCodes = Object.keys(CATALOGS["en-IN"].errors);
  for (const lang of LANGUAGES) {
    const csvHeader = translate(lang.code, "results.csvHeaders.petitioners");
    const csvFile = translate(lang.code, "results.csvFilename");
    assert.ok(csvHeader.trim().length > 0);
    assert.ok(csvFile.endsWith(".csv"));

    for (const code of errorCodes) {
      const msg = mapServerErrorToMessage(lang.code, code);
      assert.ok(msg.trim().length > 0);
    }
  }
});

test("pseudo-locale wraps strings in [[ ]] and stretches length", () => {
  const wrapped = toPseudoLocale("Check my records");
  assert.ok(wrapped.startsWith("[["));
  assert.ok(wrapped.endsWith("]]"));
  assert.ok(wrapped.length > "Check my records".length * 1.25);

  const xxText = translate("xx", "nav.checkMyRecords");
  assert.ok(xxText.startsWith("[["));
  assert.ok(xxText.endsWith("]]"));
});
