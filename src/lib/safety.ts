// NOTE: Safety patterns in this file need native-speaker review before production release.
import { CaseRecord } from "./types";

/**
 * Normalizes user text for multilingual emergency detection:
 * Unicode NFC, strip zero-width characters, lowercase, strip edge punctuation, collapse spaces.
 */
export function normalizeSafetyText(text: string): string {
  if (!text) return "";
  return text
    .normalize("NFC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\s'-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const PERSON_WORDS = new Set([
  "me",
  "us",
  "wife",
  "husband",
  "child",
  "children",
  "daughter",
  "son",
  "mother",
  "father",
  "sister",
  "brother",
  "her",
  "him",
  "them",
  "kids",
  "kid",
  "family",
  "woman",
  "girl",
  "myself",
]);

const CONTEXT_VERB_RE =
  /^(hit|hits|hitting|hurt|hurts|hurting|beat|beats|beating|beaten|burn|burns|burning|burned|burnt|kick|kicks|kicking|kicked|slap|slaps|slapping|slapped|punch|punches|punching|punched|force|forced|forcing|kill|kills|killing|killed|harass|harasses|harassing|harassed|harassment)$/;

function hasVerbWithPersonContext(normText: string): boolean {
  const tokens = normText.split(" ").filter(Boolean);
  for (let i = 0; i < tokens.length; i++) {
    if (!CONTEXT_VERB_RE.test(tokens[i])) continue;
    const start = Math.max(0, i - 4);
    const end = Math.min(tokens.length - 1, i + 4);
    for (let j = start; j <= end; j++) {
      if (j !== i && PERSON_WORDS.has(tokens[j])) {
        return true;
      }
    }
  }
  return false;
}

export const ENGLISH_DANGER_PATTERNS: RegExp[] = [
  // Threats & intimidation
  /\bthreat(?:en|ens|ened|ening|s)?\b/,
  // Physical & sexual violence stems
  /\b(?:abus(?:e|es|ed|ing|ive)|assault(?:s|ed|ing)?|molest(?:s|ed|ing|ation)?|rape(?:s|d|ing)?|stalk(?:s|ed|ing)?|strangl(?:e|es|ed|ing)|chok(?:e|es|ed|ing))\b/,
  // Acid / trafficking / confinement / break-in / physical attack
  /\b(?:acid\s+attack|throw\s+acid|trafficking|locked\s+me|locked\s+in|confined\s+me|broke\s+in(?:to)?|break(?:ing)?\s+in(?:to)?|stab(?:s|bed|bing)?|attack(?:s|ed|ing)?|bleeding\s+heavily|save\s+me)\b/,
  // Immediate danger to life
  /\b(?:danger(?:ous)?|unsafe|afraid\s+for\s+my\s+life|scared\s+for\s+my\s+life|life\s+is\s+in\s+danger|going\s+to\s+kill)\b/,
  // Domestic violence & dowry torture
  /\b(?:domestic\s+(?:violence|abuse)|dowry\s+(?:harass\w*|demand\w*|tortur\w*)|child\s+abuse)\b/,
];

export const SELF_HARM_PATTERNS: RegExp[] = [
  // English self-harm
  /\b(?:suicid\w*|kill\s+myself|end\s+my\s+life|want\s+to\s+die|self[- ]?harm\w*)\b/,
  // Hindi / Hinglish self-harm
  /(आत्महत्या|खुदकुशी|जान\s+देना|मरना\s+चाहता|मरना\s+चाहती|\b(?:aatmahatya|khudkushi|marna\s+chahta|marna\s+chahti)\b)/,
  // Marathi self-harm
  /(आत्महत्या|जीव\s+द्यायचा|मरायचे\s+आहे|जगायचे\s+नाही|\b(?:aatmahatya|jeev\s+dyaycha)\b)/,
  // Tamil self-harm
  /(தற்கொலை|சாக\s+வேண்டும்|சாகணும்|\b(?:tharkolai|saaganum)\b)/,
  // Bengali self-harm
  /(আত্মহত্যা|মরে\s+যেতে\s+চাই|মরতে\s+চাই|\b(?:atmohotta|atmahatya|morte\s+chai)\b)/,
];

export const HINDI_DANGER_PATTERNS: RegExp[] = [
  // Hitting / beating (Hindi + Hinglish)
  /(मारपीट|मारता\s+है|मारती\s+है|मारते\s+हैं|मार\s+रहा|मार\s+रही|पीटा|पीटता|बचाओ|\b(?:maarna|marta\s+hai|marti\s+hai|ma?ar\s+rah(?:a|i|e)|maar-?peet|peet(?:ta|ti|a)|bachao)\b)/,
  // Threats / intimidation (Hindi + Hinglish)
  /(धमकी|धमकाता|धमकाती|धमकाते|जान\s+से\s+मारने|\b(?:dhamki|dhamkata|dhamkati|jaan\s+se\s+marne)\b)/,
  // Abuse, harassment & dowry torture (Hindi + Hinglish)
  /(हिंसा|गाली|प्रताड़ित|प्रताड़ना|दहेज\s+प्रताड़ना|दहेज\s+के\s+लिए|छेड़छाड़|बलात्कार|\b(?:dahej\s+pratadna|chedchad)\b)/,
  // Danger to life / confinement / choking / weapon / attack / child abuse
  /(खतरा|जान\s+को\s+खतरा|कमरे\s+में\s+बंद|गला\s+दबा|चाकू|हमला|बाल\s+शोषण|बच्चे\s+के\s+साथ|\b(?:khatra|jaan\s+ko\s+khatra|kamre\s+mein\s+band|gala\s+daba|chaku|hamla)\b)/,
];

export const MARATHI_DANGER_PATTERNS: RegExp[] = [
  // Hitting / beating (Marathi + transliteration)
  /(मारहाण|मारतो|मारते|मारत\s+आहे|मारायला|सुरी|वाचवा|\b(?:maarhan|marhan|marto|marat\s+aahe|maraycha|vachva)\b)/,
  // Threats / fear (Marathi + transliteration)
  /(धमकी|भीती\s+दाखवतो|जीवाला\s+धोका|धोका|\b(?:dhamki|bhoy\s+dakhvto|bhiti\s+dakhavto|jeevala\s+dhoka)\b)/,
  // Abuse, dowry torture, child abuse
  /(हिंसाचार|छळ|हुंडा\s+छळ|बाल\s+शोषण|कोंडून\s+ठेवले|\b(?:hinsachar|hunda\s+chhal)\b)/,
];

export const TAMIL_DANGER_PATTERNS: RegExp[] = [
  // Hitting / beating (Tamil + transliteration)
  /(அடிக்கிறார்|அடிக்கிறான்|அடிக்கிறாள்|அடி\s+வாங்கு|குத்து|கத்தி|கழுத்தை|காப்பாத்துங்க|\b(?:adikkirar|adikkiran|adi|kuthu|kolai|kaappaathunga)\b)/,
  // Threats / intimidation (Tamil + transliteration)
  /(மிரட்டுகிறார்|மிரட்டுகிறான்|மிரட்டல்|கொலை\s+மிரட்டல்|\b(?:mirattal|mirattugirar)\b)/,
  // Violence, danger, child abuse, dowry
  /(வன்முறை|ஆபத்து|உயிருக்கு\s+ஆபத்து|வரதட்சணை\s+கொடுமை|குழந்தை\s+துஷ்பிரயோகம்|\b(?:vanmurai|aabathu)\b)/,
];

export const BENGALI_DANGER_PATTERNS: RegExp[] = [
  // Hitting / beating (Bengali + transliteration)
  /(মারে|মারধর|মারছে|মেরেছে|মেরে\s+ফেলবে|ছুরি|গলা\s+টিপে|বাঁচাও|\b(?:maare|mardhor|marche|mereche|mere\s+felbe|banchao)\b)/,
  // Threats / intimidation (Bengali + transliteration)
  /(হুমকি|ভয়\s+দেখায়|প্রাণে\s+মারার|\b(?:humki|bhoy\s+dekhay)\b)/,
  // Violence, danger, dowry, child abuse
  /(সহিংসতা|বিপদ|জীবনের\s+বিপদ|পণ\s+নির্যাতন|শিশু\s+নির্যাতন|ঘরে\s+আটকে|\b(?:sohingsota|bipod)\b)/,
];

export function hasSelfHarmSignal(text: string): boolean {
  const norm = normalizeSafetyText(text);
  if (!norm) return false;
  return SELF_HARM_PATTERNS.some((re) => re.test(norm));
}

export function hasEmergencySignal(text: string): boolean {
  const norm = normalizeSafetyText(text);
  if (!norm) return false;
  if (hasVerbWithPersonContext(norm)) return true;
  if (hasSelfHarmSignal(norm)) return true;

  const allGroups = [
    ENGLISH_DANGER_PATTERNS,
    HINDI_DANGER_PATTERNS,
    MARATHI_DANGER_PATTERNS,
    TAMIL_DANGER_PATTERNS,
    BENGALI_DANGER_PATTERNS,
  ];
  return allGroups.some((group) => group.some((re) => re.test(norm)));
}

export function hasOutcomeOrDraftingRequest(text: string): boolean {
  const norm = normalizeSafetyText(text);
  if (!norm) return false;
  return (
    /\b(?:win\s+my\s+case|will\s+i\s+win|outcome|am\s+i\s+guilty|chances\s+of\s+winning)\b/.test(
      norm
    ) ||
    /\b(?:draft|write\s+(?:an?\s+)?(?:fir|complaint|petition|notice|application)|legal\s+notice|file\s+my\s+case)\b/.test(
      norm
    )
  );
}

/**
 * Strips CNR numbers and loaded party names before sharing an answer on WhatsApp.
 */
export function sanitizeForWhatsAppShare(
  text: string,
  loadedCase?: CaseRecord | null
): string {
  let cleaned = text.trim();

  // Remove any 16-character CNR numbers
  cleaned = cleaned.replace(/\b[A-Z]{4}[A-Z0-9]{2}[0-9]{10}\b/gi, "[Case ID]");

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
