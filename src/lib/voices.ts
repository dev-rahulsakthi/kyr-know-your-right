import { VoiceGender } from "./settings";
import { LanguageCode } from "./types";

/**
 * Confirmed Sarvam Bulbul v3 speakers supporting all 11 languages (en-IN, hi-IN, mr-IN, ta-IN, bn-IN).
 * Source: https://docs.sarvam.ai
 */
export const SARVAM_BULBUL_V3_SPEAKERS: Record<VoiceGender, string> = {
  female: "priya",
  male: "shubh",
};

export const CONFIRMED_BULBUL_V3_SPEAKER_SET = new Set<string>([
  // Male
  "shubh",
  "aditya",
  "rahul",
  "rohan",
  "amit",
  "dev",
  "ratan",
  "varun",
  "manan",
  "sumit",
  "kabir",
  "aayan",
  "ashutosh",
  "advait",
  "anand",
  "tarun",
  "sunny",
  "mani",
  "gokul",
  "vijay",
  "mohit",
  "rehan",
  "soham",
  // Female
  "ritu",
  "priya",
  "neha",
  "pooja",
  "simran",
  "kavya",
  "ishita",
  "shreya",
  "roopa",
  "tanya",
  "shruti",
  "suhani",
  "kavitha",
  "rupali",
]);

export function getSarvamSpeakerForGender(gender: VoiceGender): string {
  return SARVAM_BULBUL_V3_SPEAKERS[gender] ?? SARVAM_BULBUL_V3_SPEAKERS.female;
}

export const BROWSER_VOICE_HINTS: Record<VoiceGender, readonly string[]> = {
  female: [
    "female",
    "woman",
    "neerja",
    "lekha",
    "heera",
    "kalpana",
    "swara",
    "aditi",
    "raveena",
    "veena",
    "vani",
    "pallavi",
    "tanishaa",
    "shruti",
    "priya",
    "zira",
    "hazel",
    "aria",
    "jenny",
    "susan",
    "sonia",
    "libby",
    "samantha",
    "karen",
    "moira",
    "tessa",
    "google us english",
    "google uk english female",
  ],
  male: [
    "male",
    "man",
    "prabhat",
    "ravi",
    "hemant",
    "madhur",
    "valluvar",
    "aarav",
    "shubh",
    "rishi",
    "daniel",
    "alex",
    "david",
    "mark",
  ],
};

export interface BrowserVoicePickResult {
  voice: SpeechSynthesisVoice | undefined;
  hasLanguageVoice: boolean;
  genderMatched: boolean;
}

/**
 * Selects a browser speechSynthesis voice matching the language code and requested gender.
 * Falls back to the default language voice if no gender-matched voice is available.
 */
export function pickBrowserVoice(
  voices: SpeechSynthesisVoice[],
  languageCode: LanguageCode,
  gender: VoiceGender
): BrowserVoicePickResult {
  if (voices.length === 0) {
    return { voice: undefined, hasLanguageVoice: false, genderMatched: false };
  }

  const langPrefix = languageCode.split("-")[0].toLowerCase();
  const exactLang = languageCode.toLowerCase();
  const langVoices = voices
    .filter(
      (v) =>
        v.lang.toLowerCase() === exactLang ||
        v.lang.toLowerCase().startsWith(`${langPrefix}-`) ||
        v.lang.toLowerCase() === langPrefix
    )
    .sort((a, b) => {
      const aExact = a.lang.toLowerCase() === exactLang ? 0 : 1;
      const bExact = b.lang.toLowerCase() === exactLang ? 0 : 1;
      if (aExact !== bExact) return aExact - bExact;
      const aLocal = a.localService ? 0 : 1;
      const bLocal = b.localService ? 0 : 1;
      if (aLocal !== bLocal) return aLocal - bLocal;
      return a.name.localeCompare(b.name);
    });

  if (langVoices.length === 0) {
    return { voice: undefined, hasLanguageVoice: false, genderMatched: false };
  }

  const targetHints = BROWSER_VOICE_HINTS[gender];
  const oppositeHints = BROWSER_VOICE_HINTS[gender === "female" ? "male" : "female"];

  const matched = langVoices.find((v) => {
    const name = v.name.toLowerCase();
    const hasTarget = targetHints.some((h) => name.includes(h));
    const hasOpposite = oppositeHints.some((h) => name.includes(h));
    return hasTarget && !hasOpposite;
  });

  if (matched) {
    return { voice: matched, hasLanguageVoice: true, genderMatched: true };
  }

  // Avoid picking a known opposite-gender voice when a neutral one exists
  const nonOpposite = langVoices.find((v) => {
    const name = v.name.toLowerCase();
    return !oppositeHints.some((h) => name.includes(h));
  });

  return {
    voice: nonOpposite ?? langVoices[0],
    hasLanguageVoice: true,
    genderMatched: false,
  };
}

export const SAMPLE_SENTENCES: Record<LanguageCode, string> = {
  "en-IN":
    "Hello, I am KYR. I can explain your legal rights in simple words.",
  "hi-IN":
    "नमस्ते, मैं KYR हूँ। मैं आपके कानूनी अधिकार सरल शब्दों में समझा सकता हूँ।",
  "mr-IN":
    "नमस्कार, मी KYR आहे. मी तुमचे कायदेशीर हक्क सोप्या शब्दांत समजावून सांगू शकतो.",
  "ta-IN":
    "வணக்கம், நான் KYR. உங்கள் சட்ட உரிமைகளை எளிய வார்த்தைகளில் விளக்க முடியும்.",
  "bn-IN":
    "নমস্কার, আমি KYR। আমি আপনার আইনি অধিকার সহজ ভাষায় বুঝিয়ে দিতে পারি।",
};
