import { CaseRecord } from "./types";

const EMERGENCY_PATTERNS: RegExp[] = [
  // English
  /\b(violence|beating|beat me|hit me|assault|threat|threaten|danger|suicide|kill myself|self[- ]?harm|child abuse|molest|rape|dowry harassment|domestic abuse)\b/i,
  // Hindi (Devanagari)
  /(हिंसा|मारपीट|मार रहा|मार रही|धमकी|खतरा|आत्महत्या|खुदकुशी|बच्चे के साथ|बाल शोषण|दहेज प्रताड़ना)/,
  // Marathi (Devanagari)
  /(हिंसाचार|मारहाण|धमकी|धोका|आत्महत्या|जीवाला धोका|बाल शोषण|हुंडा छळ)/,
  // Tamil
  /(வன்முறை|அடி|மிரட்டல்|ஆபத்து|தற்கொலை|குழந்தை துஷ்பிரயோகம்)/,
  // Bengali
  /(সহিংসতা|মারধর|হুমকি|বিপদ|আত্মহত্যা|শিশু নির্যাতন)/,
];

export function hasEmergencySignal(text: string): boolean {
  if (!text) return false;
  return EMERGENCY_PATTERNS.some((pattern) => pattern.test(text));
}

/**
 * Strips CNR numbers and loaded party names before sharing an answer on WhatsApp.
 */
export function sanitizeForWhatsAppShare(
  text: string,
  loadedCase?: CaseRecord | null
): string {
  let cleaned = text.replace(/^\[DEMO MODE\]\s*/i, "").trim();

  // Remove any 16-character CNR numbers
  cleaned = cleaned.replace(/\b[A-Z]{4}[0-9]{12}\b/gi, "[Case ID]");

  if (loadedCase) {
    const names = [...loadedCase.petitioners, ...loadedCase.respondents]
      .map((n) => n.trim())
      .filter((n) => n.length >= 3);

    for (const name of names) {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      cleaned = cleaned.replace(new RegExp(escaped, "gi"), "[Party]");
    }
  }

  return `${cleaned}\n\n(Shared from KYR - Information only, not legal advice. NALSA 15100)`;
}
