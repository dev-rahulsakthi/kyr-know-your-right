import { LanguageCode } from "./types";

export const SUPPORTED_VOICE_LANGUAGES = new Set<LanguageCode>([
  "en-IN",
  "hi-IN",
  "mr-IN",
  "ta-IN",
  "bn-IN",
]);

export function isSupportedVoiceLanguage(
  code: unknown
): code is LanguageCode {
  return (
    typeof code === "string" &&
    SUPPORTED_VOICE_LANGUAGES.has(code as LanguageCode)
  );
}

export interface ReplyLanguageResolution {
  language: LanguageCode;
  reason: "script" | "sarvam" | "default";
}

/**
 * Resolves the reply language for a voice turn in strict priority order:
 * 1. Tamil script -> ta-IN; Bengali script -> bn-IN.
 * 2. Devanagari script -> Sarvam's detectedLanguage if hi-IN or mr-IN (with probability >= 0.5), else hi-IN.
 * 3. Latin script -> en-IN.
 * 4. Empty or unclear transcript -> hi-IN (default).
 */
export function resolveReplyLanguage(
  transcript: string,
  detectedLanguage: unknown,
  probability: unknown
): ReplyLanguageResolution {
  const text = (transcript || "").trim();
  if (!text) {
    return { language: "hi-IN", reason: "default" };
  }

  // 1. Tamil & Bengali Unicode scripts
  if (/[\u0B80-\u0BFF]/.test(text)) {
    return { language: "ta-IN", reason: "script" };
  }
  if (/[\u0980-\u09FF]/.test(text)) {
    return { language: "bn-IN", reason: "script" };
  }

  // 2. Devanagari script (Hindi vs Marathi tie-breaker via Sarvam >= 0.5)
  if (/[\u0900-\u097F]/.test(text)) {
    const probOk =
      typeof probability !== "number" ||
      !Number.isFinite(probability) ||
      probability >= 0.5;
    if (
      probOk &&
      (detectedLanguage === "hi-IN" || detectedLanguage === "mr-IN")
    ) {
      return { language: detectedLanguage, reason: "sarvam" };
    }
    return { language: "hi-IN", reason: "script" };
  }

  // 3. Latin script -> en-IN
  if (/[A-Za-z]/.test(text)) {
    return { language: "en-IN", reason: "script" };
  }

  // 4. Unclear / punctuation / digits only -> hi-IN (default)
  return { language: "hi-IN", reason: "default" };
}

/**
 * Returns the per-chat language override after a voice turn, or null when it matches uiLanguage.
 */
export function computeNextChatLanguage(
  resolvedLanguage: LanguageCode,
  uiLanguage: LanguageCode
): LanguageCode | null {
  return resolvedLanguage !== uiLanguage ? resolvedLanguage : null;
}

/**
 * Resolves the effective language for a turn: explicit voice override > per-chat language > UI language.
 */
export function getEffectiveTurnLanguage(
  overrideLanguage: LanguageCode | undefined,
  chatLanguage: LanguageCode | null,
  uiLanguage: LanguageCode
): LanguageCode {
  return overrideLanguage ?? chatLanguage ?? uiLanguage;
}
