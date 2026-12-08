import { filterAndRankOptions, normalizeSearchText } from "./search-match";
import type { HandsFreeSendResult } from "./hands-free-machine";
import type { LanguageCode } from "./types";

export interface ScreenVoiceHandler {
  onWake: () => string | null;
  onTranscript: (
    transcript: string,
    replyLanguage?: LanguageCode
  ) => Promise<HandsFreeSendResult>;
  onTapOrb?: () => void;
  cancel: () => void;
}

export const CNR_FULL_REGEX = /^[A-Z]{4}[A-Z0-9]{2}[0-9]{10}$/;

const INDIC_DIGITS: Record<string, string> = {
  // Devanagari (Hindi / Marathi)
  "०": "0",
  "१": "1",
  "२": "2",
  "३": "3",
  "४": "4",
  "५": "5",
  "६": "6",
  "७": "7",
  "८": "8",
  "९": "9",
  // Tamil
  "௦": "0",
  "௧": "1",
  "௨": "2",
  "௩": "3",
  "௪": "4",
  "௫": "5",
  "௬": "6",
  "௭": "7",
  "௮": "8",
  "௯": "9",
  // Bengali
  "০": "0",
  "১": "1",
  "২": "2",
  "৩": "3",
  "৪": "4",
  "৫": "5",
  "৬": "6",
  "৭": "7",
  "৮": "8",
  "৯": "9",
};

const DIGIT_WORDS: Record<string, string> = {
  // English
  zero: "0",
  oh: "0",
  o: "0",
  nought: "0",
  one: "1",
  won: "1",
  two: "2",
  too: "2",
  three: "3",
  four: "4",
  for: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  ate: "8",
  nine: "9",
  // Hindi & Marathi (Devanagari + Romanized)
  "शून्य": "0",
  "शुन्य": "0",
  "सिफर": "0",
  "सुन्ना": "0",
  shunya: "0",
  sunna: "0",
  "एक": "1",
  ek: "1",
  "दो": "2",
  "दोन": "2",
  do: "2",
  don: "2",
  "तीन": "3",
  teen: "3",
  "चार": "4",
  char: "4",
  chaar: "4",
  "पांच": "5",
  "पाँच": "5",
  "पाच": "5",
  paanch: "5",
  panch: "5",
  paach: "5",
  "छह": "6",
  "छे": "6",
  "सहा": "6",
  chhah: "6",
  che: "6",
  saha: "6",
  "सात": "7",
  saat: "7",
  "आठ": "8",
  aath: "8",
  "नौ": "9",
  "नऊ": "9",
  nau: "9",
  // Tamil
  "பூஜ்ஜியம்": "0",
  "சுழியம்": "0",
  "ஒன்று": "1",
  "இரண்டு": "2",
  "மூன்று": "3",
  "நான்கு": "4",
  "ஐந்து": "5",
  "ஆறு": "6",
  "ஏழு": "7",
  "எட்டு": "8",
  "ஒன்பது": "9",
  onru: "1",
  irandu: "2",
  moondru: "3",
  naangu: "4",
  aindhu: "5",
  aaru: "6",
  ezhu: "7",
  ettu: "8",
  onbadhu: "9",
  // Bengali
  "শূন্য": "0",
  "এক": "1",
  "দুই": "2",
  "তিন": "3",
  "চার": "4",
  "পাঁচ": "5",
  "ছয়": "6",
  "ছয়": "6",
  "সাত": "7",
  "আট": "8",
  "নয়": "9",
  "নয়": "9",
  dui: "2",
  tin: "3",
  choy: "6",
  sat: "7",
  aat: "8",
  noy: "9",
};

const LETTER_WORDS: Record<string, string> = {
  alpha: "A",
  alfa: "A",
  ay: "A",
  bravo: "B",
  bee: "B",
  be: "B",
  charlie: "C",
  cee: "C",
  see: "C",
  sea: "C",
  delta: "D",
  dee: "D",
  echo: "E",
  ee: "E",
  foxtrot: "F",
  ef: "F",
  eff: "F",
  golf: "G",
  gee: "G",
  hotel: "H",
  aitch: "H",
  india: "I",
  eye: "I",
  juliet: "J",
  jay: "J",
  kilo: "K",
  kay: "K",
  lima: "L",
  el: "L",
  mike: "M",
  em: "M",
  november: "N",
  en: "N",
  oscar: "O",
  papa: "P",
  pea: "P",
  pee: "P",
  quebec: "Q",
  cue: "Q",
  queue: "Q",
  romeo: "R",
  ar: "R",
  are: "R",
  sierra: "S",
  ess: "S",
  tango: "T",
  tea: "T",
  tee: "T",
  uniform: "U",
  you: "U",
  victor: "V",
  vee: "V",
  whiskey: "W",
  xray: "X",
  ex: "X",
  yankee: "Y",
  why: "Y",
  zulu: "Z",
  zed: "Z",
  zee: "Z",
};

const REPEAT_WORDS: Record<string, number> = {
  double: 2,
  "डबल": 2,
  triple: 3,
  "ट्रिपल": 3,
};

const FILLER_WORDS = new Set([
  "cnr",
  "number",
  "is",
  "my",
  "the",
  "case",
  "check",
  "please",
  "status",
  "of",
  "it",
  "this",
  "that",
  "here",
  "and",
  "मेरा",
  "केस",
  "नंबर",
  "सीएनआर",
  "है",
  "कृपया",
  "माझा",
  "क्रमांक",
  "आहे",
  "என்",
  "வழக்கு",
  "எண்",
  "আমার",
  "মামলার",
  "নম্বর",
]);

function normalizeIndicDigits(input: string): string {
  return input.replace(/[०-९௦-௯০-৯]/g, (ch) => INDIC_DIGITS[ch] ?? ch);
}

export interface ParsedSpokenCnr {
  cnr: string;
  complete: boolean;
  validFormat: boolean;
  missingCount: number;
  tooLong: boolean;
}

/**
 * Converts spoken letters, digits, number words (EN/HI/MR/TA/BN), and
 * multipliers ("double five", "triple zero") into a candidate 16-char CNR,
 * stripping surrounding conversational prose ("my CNR number is ...").
 * Never guesses missing characters.
 */
export function parseSpokenCnr(transcript: string): ParsedSpokenCnr {
  const prepped = normalizeIndicDigits((transcript || "").normalize("NFC"))
    .replace(/\bdouble\s+(?:u|you)\b/gi, " W ")
    .replace(/[-.,/\\:;!?()"']/g, " ")
    .trim();

  if (!prepped) {
    return {
      cnr: "",
      complete: false,
      validFormat: false,
      missingCount: 16,
      tooLong: false,
    };
  }

  // Fast path: if transcript already contains a full 16-char CNR
  const wordDirect = prepped.match(/\b([A-Za-z]{4}[A-Za-z0-9]{2}[0-9]{10})\b/);
  if (wordDirect) {
    const cnr = wordDirect[1].toUpperCase();
    return {
      cnr,
      complete: true,
      validFormat: true,
      missingCount: 0,
      tooLong: false,
    };
  }

  // Also catch spaced CNRs like "MHPU 01 004521 2024" anchored to the end of the digit run
  const compactCandidates = prepped.replace(/\s+/g, "");
  const directMatch = compactCandidates.match(
    /([A-Za-z]{4}[A-Za-z0-9]{2}[0-9]{10})(?![0-9])/
  );
  if (directMatch) {
    const cnr = directMatch[1].toUpperCase();
    return {
      cnr,
      complete: true,
      validFormat: true,
      missingCount: 0,
      tooLong: false,
    };
  }

  const PROSE_NOISE = new Set([
    "i",
    "a",
    "an",
    "to",
    "for",
    "of",
    "in",
    "on",
    "at",
    "by",
    "is",
    "am",
    "are",
    "my",
    "me",
    "we",
    "it",
    "its",
    "this",
    "that",
    "here",
    "there",
    "the",
    "and",
    "or",
    "please",
    "kindly",
    "sir",
    "madam",
    "hello",
    "hi",
    "hey",
    "want",
    "need",
    "would",
    "like",
    "tell",
    "give",
    "show",
    "check",
    "find",
    "look",
    "search",
    "status",
    "case",
    "cnr",
    "number",
    "no",
    "code",
    "id",
    "receipt",
    "details",
    "about",
    "thank",
    "thanks",
    "you",
    "ok",
    "okay",
  ]);

  const tokens = prepped.split(/\s+/).filter(Boolean);
  let out = "";
  let repeat = 1;

  for (let i = 0; i < tokens.length; i++) {
    const rawTok = tokens[i];
    const lower = rawTok.toLowerCase();

    if (REPEAT_WORDS[lower]) {
      repeat = REPEAT_WORDS[lower];
      continue;
    }

    if (FILLER_WORDS.has(lower)) {
      repeat = 1;
      continue;
    }

    // Ambiguous homophones ("to", "for", "ate", "won", "you", "see", "be", "are", "why")
    // should only be treated as CNR digits/letters once CNR characters have started
    // (or when followed by another digit/letter token), never inside intro prose like "I want to check for".
    const hasStarted = out.length > 0;
    const isAmbiguousProseWord =
      lower === "i" ||
      lower === "a" ||
      lower === "to" ||
      lower === "for" ||
      lower === "too" ||
      lower === "ate" ||
      lower === "won" ||
      lower === "you" ||
      lower === "see" ||
      lower === "sea" ||
      lower === "be" ||
      lower === "are" ||
      lower === "why" ||
      lower === "o" ||
      lower === "oh";

    if (isAmbiguousProseWord && !hasStarted) {
      // Only accept "a" / "o" / "i" / "oh" if the very next token is also a digit/single-letter/letter-word
      const nextTok = tokens[i + 1]?.toLowerCase() ?? "";
      const nextIsCnrPart =
        /^[0-9]+$/.test(nextTok) ||
        DIGIT_WORDS[nextTok] !== undefined ||
        LETTER_WORDS[nextTok] !== undefined ||
        (nextTok.length === 1 && !PROSE_NOISE.has(nextTok));
      if (!nextIsCnrPart || lower === "to" || lower === "for" || lower === "i") {
        repeat = 1;
        continue;
      }
    }

    if (DIGIT_WORDS[lower] !== undefined) {
      // Avoid turning "one" in "this one is" into "1" before CNR starts
      if (!hasStarted && (lower === "one" || lower === "two") && PROSE_NOISE.has(tokens[i + 1]?.toLowerCase() ?? "")) {
        repeat = 1;
        continue;
      }
      out += DIGIT_WORDS[lower].repeat(repeat);
      repeat = 1;
      continue;
    }

    if (LETTER_WORDS[lower] !== undefined) {
      out += LETTER_WORDS[lower].repeat(repeat);
      repeat = 1;
      continue;
    }

    // Pure digits or alphanumeric with at least one digit (e.g., "01", "2024", "HRKRB1")
    if (/^[a-z0-9]+$/i.test(rawTok) && /[0-9]/.test(rawTok)) {
      out += rawTok.toUpperCase();
      repeat = 1;
      continue;
    }

    // Single letter (excluding standalone "i"/"a" inside prose before CNR starts)
    if (/^[a-z]$/i.test(rawTok)) {
      out += rawTok.toUpperCase().repeat(repeat);
      repeat = 1;
      continue;
    }

    // Multi-letter chunk (2-6 letters, like "MHPU" or "HRKR") — only accept if it's NOT prose noise
    if (/^[a-z]{2,6}$/i.test(rawTok) && !PROSE_NOISE.has(lower)) {
      out += rawTok.toUpperCase();
      repeat = 1;
      continue;
    }

    repeat = 1;
  }

  const tooLong = out.length > 16;
  const cnr = out.slice(0, 16);
  const missingCount = Math.max(0, 16 - cnr.length);
  const validFormat = !tooLong && CNR_FULL_REGEX.test(cnr);

  return {
    cnr,
    complete: !tooLong && cnr.length === 16,
    validFormat,
    missingCount,
    tooLong,
  };
}

/**
 * Formats a CNR for character-by-character TTS readback.
 */
export function formatCnrForSpeech(cnr: string): string {
  return (cnr || "").trim().toUpperCase().split("").join(" ");
}

export type VoiceIntent = "yes" | "no" | "cancel" | "skip" | "unknown";

const CANCEL_PATTERNS = [
  /\b(?:cancel|stop|abort|quit|exit|never\s*mind)\b/i,
  /(?:रद्द|रुको|रोको|बंद|थांबा|नको|रद्द\s*करा|நிறுத்து|ரத்து|বন্ধ|বাতিল|থামো)/,
];

const SKIP_PATTERNS = [
  /\b(?:skip|pass|none|no\s+state|no\s+district|all\s+states|all\s+districts)\b/i,
  /(?:छोड़ें|छोड़ो|स्किप|सोडा|தவிர்|বাদ\s*দিন|এড়িয়ে\s*যান)/,
];

const NO_PATTERNS = [
  /\b(?:no|nope|nah|wrong|incorrect|change|edit|retry|again|not\s+mine|don't|do\s+not)\b/i,
  /(?:नहीं|नाही|गलत|चूक|बदला|இல்லை|தவறு|வேண்டாம்|না|ভুল)/,
];

const YES_PATTERNS = [
  /\b(?:yes|yeah|yep|yup|yah|yas|confirm|correct|right|ok|okay|sure|proceed|search|go\s+ahead|my\s+own|own\s+name|mine|haan|han)\b/i,
  /(?:हाँ|हां|जी\s*हाँ|सही|ठीक|होय|बरोबर|ஆம்|சரி|হ্যাঁ|ঠিক\s*আছে)/,
];

/**
 * Parses confirmation, negation, skip, or cancel/stop intents across all 5 languages.
 * Silence or unclear speech returns "unknown" and never counts as "yes".
 */
export function parseVoiceIntent(transcript: string): VoiceIntent {
  const raw = (transcript || "").normalize("NFC").trim();
  if (!raw) return "unknown";

  if (CANCEL_PATTERNS.some((re) => re.test(raw))) return "cancel";
  if (SKIP_PATTERNS.some((re) => re.test(raw))) return "skip";
  if (NO_PATTERNS.some((re) => re.test(raw))) return "no";
  if (YES_PATTERNS.some((re) => re.test(raw))) return "yes";
  return "unknown";
}

export type ConsentVoiceChoice = "self" | "other" | "cancel" | "unknown";

const OTHER_PERMISSION_RE =
  /(?:\b(?:someone\s+else|other\s+person|another\s+person|friend|family|relative|husband|wife|father|mother|parent|brother|sister|client|permission)\b|किसी\s+और|दुसऱ्या|वेறொருவர்|অন্য\s+কারও)/i;

const SELF_RE =
  /(?:\b(?:my\s+own|own\s+name|myself|mine|yes|yeah|confirm)\b|मेरा\s+नाम|खुद|स्वतः|माझे\s+नाव|என்\s+பெயர்|சுய|আমার\s+নিজের|নিজের\s+নাম|हाँ|हां|होय|ஆம்|হ্যাঁ)/i;

/**
 * Parses spoken consent for RecordsPanel:
 * distinguishes own name ("self") vs someone else with permission ("other").
 * Unclear speech or silence returns "unknown" and never ticks consent.
 */
export function parseOwnOrOtherConsent(transcript: string): ConsentVoiceChoice {
  const raw = (transcript || "").normalize("NFC").trim();
  if (!raw) return "unknown";

  if (CANCEL_PATTERNS.some((re) => re.test(raw))) return "cancel";
  if (NO_PATTERNS.some((re) => re.test(raw))) return "cancel";
  if (OTHER_PERMISSION_RE.test(raw)) return "other";
  if (SELF_RE.test(raw)) return "self";
  return "unknown";
}

/**
 * Matches a spoken state or district name against the loaded facet options.
 */
export function matchFacetByVoice<T extends { value: string; label: string }>(
  transcript: string,
  options: readonly T[]
): T | null {
  const norm = normalizeSearchText(transcript);
  if (!norm || options.length === 0) return null;

  // Exact or ranked match using shared search-match helper
  const ranked = filterAndRankOptions(options, norm);
  if (ranked.length > 0 && ranked[0].rank <= 2) {
    return ranked[0].option;
  }

  // Also check if user said a sentence containing a state/district name (e.g. "Maharashtra please")
  const tokens = norm.split(" ").filter((t) => t.length >= 3);
  for (const tok of tokens) {
    const byTok = filterAndRankOptions(options, tok);
    if (byTok.length > 0 && byTok[0].rank <= 1) {
      return byTok[0].option;
    }
  }

  return null;
}

const NAME_PREFIX_PATTERNS: RegExp[] = [
  /^(?:please\s+)?(?:search|find|check|look\s*up)\s+(?:cases?\s+|records?\s+)?(?:for\s+|of\s+)?/i,
  /^(?:please\s+)?(?:my\s+name\s+is|the\s+name\s+is|name\s+is|name)\s+/i,
  /^(?:कृपया\s+)?(?:मेरा\s+नाम|नाम)\s+/i,
  /^(?:कृपया\s+)?(?:माझे\s+नाव|नाव)\s+/i,
  /^(?:தயவுசெய்து\s+)?(?:என்\s+பெயர்|பெயர்)\s+/i,
  /^(?:অনুগ্রহ\s+করে\s+)?(?:আমার\s+নাম|নাম)\s+/i,
];

const NAME_SUFFIX_PATTERNS: RegExp[] = [
  /\s+(?:please|कृपया|हैं|है|आहे|है।)$/i,
];

/**
 * Strips common conversational prefixes ("Please search ...", "My name is ...")
 * from a spoken name transcript so only the person's name is entered.
 */
export function extractSpokenName(transcript: string): string {
  let cleaned = (transcript || "").normalize("NFC").trim();
  for (const re of NAME_PREFIX_PATTERNS) {
    cleaned = cleaned.replace(re, "").trim();
  }
  for (const re of NAME_SUFFIX_PATTERNS) {
    cleaned = cleaned.replace(re, "").trim();
  }
  return cleaned.replace(/[.?!,]+$/g, "").trim();
}
