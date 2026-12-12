/**
 * Find a lawyer: free legal aid first, then the lawyers already on the
 * user's own case, then advocates who often appear in similar cases in their
 * district court (facts from public court records, never ratings).
 *
 * Pure functions only (shared by the API route, the panel and the tests).
 * Relative imports only: the unit tests compile this without the "@/" alias.
 */

export const NALSA_HELPLINE = "15100";
export const TELE_LAW_HELPLINE = "14454";
export const LEGAL_AID_URL = "https://nalsa.gov.in/legal-aid/";

/** Advocates shown in step 4, at most. */
export const MAX_ADVOCATES = 5;
/** An advocate must appear in at least this many of the sampled cases. */
export const MIN_ADVOCATE_CASES = 2;
/** The server's structured data carries at most 25 cases a page… */
export const ADVOCATE_PAGE_SIZE = 25;
/** …so step 4 reads this many pages at once (100 cases). */
export const ADVOCATE_PAGES = 4;
/** Filing years sampled: this year and the ones before it. */
export const ADVOCATE_SAMPLE_YEARS = 2;
export const MAX_PLACE_CHARS = 60;
export const MAX_SITUATION_CHARS = 2000;

// ---------------------------------------------------------------------------
// Kind of case
// ---------------------------------------------------------------------------

export const LAWYER_CASE_TYPES = [
  "criminal",
  "bail",
  "family",
  "property",
  "labour",
  "consumer",
  "cheque",
  "cyber",
  "other",
] as const;
export type LawyerCaseType = (typeof LAWYER_CASE_TYPES)[number];

export function isLawyerCaseType(v: unknown): v is LawyerCaseType {
  return typeof v === "string" && (LAWYER_CASE_TYPES as readonly string[]).includes(v);
}

/**
 * eCourts citation paths for each kind of case (checked against the live
 * catalog with find_filter_values). Old and new laws together, so recent
 * cases under either are found. "other" has no search: legal aid only.
 */
export const CASE_TYPE_PROVISIONS: Record<LawyerCaseType, string | null> = {
  cheque: "1881/26|s|138",
  bail: "2023/46|s|480,2023/46|s|482,2023/46|s|483,1974/2|s|437,1974/2|s|438,1974/2|s|439",
  cyber: "2000/21",
  family: "1955/25,2005/43,2023/46|s|144,1974/2|s|125",
  labour: "1947/14,1936/4",
  consumer: "2019/35,1986/68",
  property: "1963/47",
  criminal: "2023/45,1860/45",
  other: null,
};

// Most specific first: a cheque bounce is also "a case against me".
const CASE_TYPE_PATTERNS: Array<[RegExp, LawyerCaseType]> = [
  [/\b(?:cheque|check bounce|cheque bounce|bounced|section 138|ni act)\b|चेक|धनादेश|காசோலை|செக்|চেক/i, "cheque"],
  [/\b(?:bail|anticipatory|jamanat|zamanat)\b|जमानत|ज़मानत|जामीन|பிணை|ஜாமீன்|জামিন/i, "bail"],
  [/\b(?:cyber|online fraud|upi fraud|hacked|scam)\b|साइबर|ऑनलाइन ठगी|ऑनलाइन धोखा|சைபர்|ஆன்லைன் மோசடி|সাইবার|অনলাইন প্রতারণা/i, "cyber"],
  [/\b(?:divorce|maintenance|domestic violence|dowry|husband|wife|marriage|child custody)\b|तलाक|गुजारा|भरण-पोषण|भरण पोषण|पति|पत्नी|घरेलू हिंसा|दहेज|घटस्फोट|पोटगी|नवरा|बायको|விவாகரத்து|ஜீவனாம்சம்|கணவர்|மனைவி|வரதட்சணை|குடும்ப வன்முறை|বিবাহবিচ্ছেদ|ডিভোর্স|খোরপোশ|স্বামী|স্ত্রী|পণ|গার্হস্থ্য হিংসা/i, "family"],
  [/\b(?:wages?|salary|employer|factory|gratuity|fired|terminated|labour|labor)\b|वेतन|मज़दूरी|मजदूरी|तनख्वाह|पगार|मालक|சம்பளம்|கூலி|முதலாளி|বেতন|মজুরি|মালিক/i, "labour"],
  [/\b(?:consumer|defective|refund|warranty|shopkeeper|builder)\b|उपभोक्ता|ग्राहक|நுகர்வோர்|ভোক্তা|ক্রেতা/i, "consumer"],
  [/\b(?:land|property|house|tenant|landlord|rent|eviction|partition|encroach\w*)\b|ज़मीन|जमीन|मकान|किराय|संपत्ति|जागा|भाडे|घरमालक|நிலம்|வீடு|சொத்து|வாடகை|জমি|বাড়ি|সম্পত্তি|ভাড়া/i, "property"],
  [/\b(?:police|fir|arrest\w*|theft|assault|murder|criminal|beaten|custody|jail)\b|पुलिस|पोलीस|गिरफ्तार|गिरफ़्तार|अटक|चोरी|मारपीट|हिरासत|जेल|போலீஸ்|காவல்|கைது|திருட்டு|அடிதடி|சிறை|পুলিশ|গ্রেফতার|চুরি|মারধর|হেফাজত|জেল/i, "criminal"],
];

/** The kind of case a description is about; "other" when unclear. */
export function classifyCaseType(text: string): LawyerCaseType {
  for (const [re, type] of CASE_TYPE_PATTERNS) if (re.test(text)) return type;
  return "other";
}

const CUSTODY_PATTERN =
  /\b(?:arrested|in custody|police took|picked up by (?:the )?police|in jail|lock-?up|detained|remand)\b|गिरफ्तार|गिरफ़्तार|हिरासत|पुलिस (?:ने )?(?:ले गई|उठा ले गई|पकड़)|अटक केली|अटकेत|पोलिसांनी नेले|போலீஸ் (?:அழைத்து|பிடித்து|கொண்டு)|கைது|காவலில்|পুলিশ (?:ধরে|নিয়ে)|গ্রেফতার|হেফাজতে/i;

/** True when someone seems to be held by the police right now. */
export function detectCustody(text: string): boolean {
  return CUSTODY_PATTERN.test(text);
}

// ---------------------------------------------------------------------------
// Chat → this screen
// ---------------------------------------------------------------------------

const LAWYER_WORDS =
  /\b(?:lawyers?|advocates?|vakil|vakeel|counsel)\b|वकील|अधिवक्ता|வக்கீல்|வழக்கறிஞர்|উকিল|আইনজীবী/i;
const NEED_WORDS =
  /\b(?:need|want|find|get|hire|looking for|free|appoint|chahiye|chaiye|search|recommend|suggest)\b|चाहिए|चाहिये|ढूंढ|ढूँढ|खोज|मिलेगा|मिल सकता|दिलाओ|दिला|पाहिजे|हवा|हवे|शोध|मिळेल|வேண்டும்|தேவை|கண்டு|கிடைக்க|பிடிக்க|দরকার|চাই|খুঁজ|পাব|লাগবে/i;
const LEGAL_AID_PHRASE =
  /\b(?:legal aid|free legal (?:help|advice|services?))\b|विधिक सहायता|कानूनी सहायता|मुफ्त वकील|मुफ़्त वकील|मोफत वकील|कायदेशीर मदत|विधी सेवा|இலவச வக்கீல்|சட்ட உதவி|இலவச சட்ட|বিনামূল্যে উকিল|আইনি সহায়তা|আইনি সাহায্য/i;
/** About a lawyer the user already has ("my lawyer is not responding") stays in chat… */
const OWN_LAWYER =
  /\b(?:my|our) (?:lawyer|advocate)\b|मेरे वकील|मेरा वकील|हमारे वकील|माझे वकील|माझा वकील|என் வக்கீல்|எங்கள் வக்கீல்|আমার উকিল|আমাদের উকিল/i;
/** …unless they want a new one. */
const CHANGE_LAWYER = /\b(?:new|another|change|different)\b|दूसरा|नया|बदल|दुसरा|नवीन|வேறு|புதிய|மாற்ற|অন্য|নতুন|বদল/i;

/** "I need a lawyer", "मुझे वकील चाहिए", "free legal aid" → the Find a lawyer screen. */
export function detectLawyerIntent(text: string): boolean {
  const t = text.trim();
  if (t.length < 6) return false;
  if (OWN_LAWYER.test(t) && !CHANGE_LAWYER.test(t)) return false;
  if (LEGAL_AID_PHRASE.test(t)) return true;
  return LAWYER_WORDS.test(t) && NEED_WORDS.test(t);
}

const PLACE_STOPWORDS = new Set([
  "the", "a", "my", "our", "court", "police", "jail", "custody", "india", "home", "hospital", "station",
]);

/** "…a lawyer in Pune" → "Pune"; "" when no place is named (English only). */
export function extractPlaceHint(text: string): string {
  const re = /\b(?:in|at|from|near)\s+([A-Z][a-zA-Z]+(?:\s[A-Z][a-zA-Z]+)?)/g;
  for (const m of text.matchAll(re)) {
    const first = m[1].split(/\s+/)[0].toLowerCase();
    if (!PLACE_STOPWORDS.has(first)) return m[1].slice(0, MAX_PLACE_CHARS);
  }
  return "";
}

// ---------------------------------------------------------------------------
// Free legal aid (Legal Services Authorities Act, 1987, section 12)
// ---------------------------------------------------------------------------

/**
 * Three questions cover every category in section 12:
 * - womanOrChild: a woman, or a child under 18
 * - specialCategory: SC/ST, in custody, a person with a disability, an
 *   industrial worker, a victim of trafficking, begar or a disaster
 * - lowIncome: yearly income below the state's limit (it differs by state,
 *   so KYR never states one; the DLSA confirms it)
 */
export const ELIGIBILITY_QUESTIONS = ["womanOrChild", "specialCategory", "lowIncome"] as const;
export type EligibilityQuestion = (typeof ELIGIBILITY_QUESTIONS)[number];
export type EligibilityAnswer = "yes" | "no" | "unsure";
export type EligibilityAnswers = Partial<Record<EligibilityQuestion, EligibilityAnswer>>;
export type EligibilityResult = "eligible" | "maybe" | "not_eligible" | "pending";

/** One "yes" is enough; "not eligible" only when every answer is "no". */
export function legalAidEligibility(answers: EligibilityAnswers): EligibilityResult {
  const values = ELIGIBILITY_QUESTIONS.map((q) => answers[q]);
  if (values.includes("yes")) return "eligible";
  if (values.every((v) => v === "no")) return "not_eligible";
  if (values.every((v) => v !== undefined)) return "maybe";
  return "pending";
}

/** The next question to ask, or null when the result is known. */
export function nextEligibilityQuestion(answers: EligibilityAnswers): EligibilityQuestion | null {
  if (legalAidEligibility(answers) !== "pending") return null;
  return ELIGIBILITY_QUESTIONS.find((q) => answers[q] === undefined) ?? null;
}

const YES = /^(?:yes|yeah|yep|haan|ha|han|ho|hoy|aamaa|ama|hyan|hya)\b|^(?:हाँ|हां|हा|हो|होय|ஆம்|ஆமாம்|হ্যাঁ|হাঁ)/i;
const NO = /^(?:no|nope|nahi|nahin|nako|illai|na)\b|^(?:नहीं|नही|ना|नाही|இல்லை|না)/i;
const UNSURE = /\b(?:not sure|don'?t know|maybe|pata nahi)\b|पता नहीं|मालूम नहीं|माहीत नाही|தெரியாது|জানি না/i;

/** A spoken yes / no / not sure, in any of the 5 languages; null otherwise. */
export function parseYesNo(text: string): EligibilityAnswer | null {
  const t = text.trim().replace(/^(?:hey|ok|okay)?\s*kural[,\s]*/i, "");
  if (UNSURE.test(t)) return "unsure";
  if (YES.test(t)) return "yes";
  if (NO.test(t)) return "no";
  return null;
}

// ---------------------------------------------------------------------------
// Advocates in similar cases (step 4)
// ---------------------------------------------------------------------------

export interface AdvocateCount {
  name: string;
  cases: number;
}

const NAME_PREFIX = /^(?:adv(?:ocate)?|ld|sh|shri|sri|smt|mr|mrs|ms|kum|km)\.?\s+/i;
const NOT_A_NAME =
  /^(?:na|n\.?a\.?|nil|none|null|self|party in person|in person|appeared in person|not known|unknown|-+|\.+)$/i;

/** Offices, not advocates a person can go to (prosecutors, protection officers…). */
const ROLE_WORDS =
  /\b(?:protection officer|public prosecutor|prosecutor|app|a\s?p\s?p|addl|government pleader|govt|government|state of|police|legal aid|legal services|dlsa|amicus|panel lawyer|counsel for)\b/i;

/** "Adv. S.K. Sharma " → "S K Sharma"; "" when it is not a usable name. */
export function cleanAdvocateName(raw: string): string {
  let s = raw.replace(/[()[\]]/g, " ").replace(/\./g, ". ").replace(/\s+/g, " ").trim();
  for (let i = 0; i < 3 && NAME_PREFIX.test(s); i++) s = s.replace(NAME_PREFIX, "");
  s = s.replace(/\./g, "").replace(/\s+/g, " ").replace(/[,;:\-\s]+$/g, "").trim();
  if (!s || NOT_A_NAME.test(s) || ROLE_WORDS.test(s) || s.length < 3 || !/\p{L}{2}/u.test(s) || /\d{3,}/.test(s)) {
    return "";
  }
  // ALL CAPS or all lower case → Title Case, so the same person is shown one way.
  if (s === s.toUpperCase() || s === s.toLowerCase()) {
    s = s.toLowerCase().replace(/(^|\s)(\p{L})/gu, (_, sp: string, c: string) => sp + c.toUpperCase());
  }
  return s;
}

/** Same person, any word order or case: "Joshi Nilesh" = "Nilesh JOSHI". */
export function advocateKey(name: string): string {
  return name.toLowerCase().split(/\s+/).filter(Boolean).sort().join(" ");
}

function asNames(v: unknown): string[] {
  if (Array.isArray(v)) return v.filter((x): x is string => typeof x === "string").flatMap((x) => x.split(/[;\n]/));
  if (typeof v === "string") return v.split(/[;\n]/);
  return [];
}

export interface SearchCaseRow {
  petitionerAdvocates?: unknown;
  respondentAdvocates?: unknown;
  courtName?: unknown;
}

/**
 * Counts how many sampled cases each advocate appears in (once per case,
 * either side), keeps those in at least MIN_ADVOCATE_CASES, and returns the
 * top MAX_ADVOCATES by count, then name. Also the court most cases were in.
 */
export function aggregateAdvocates(rows: SearchCaseRow[]): {
  advocates: AdvocateCount[];
  casesScanned: number;
  topCourt: string;
} {
  const counts = new Map<string, { forms: Map<string, number>; cases: number }>();
  const courts = new Map<string, number>();
  for (const row of rows) {
    const seen = new Set<string>();
    for (const raw of [...asNames(row.petitionerAdvocates), ...asNames(row.respondentAdvocates)]) {
      const name = cleanAdvocateName(raw);
      if (!name) continue;
      const key = advocateKey(name);
      if (seen.has(key)) continue;
      seen.add(key);
      const entry = counts.get(key) ?? { forms: new Map(), cases: 0 };
      entry.cases += 1;
      entry.forms.set(name, (entry.forms.get(name) ?? 0) + 1);
      counts.set(key, entry);
    }
    if (typeof row.courtName === "string" && row.courtName.trim()) {
      const c = row.courtName.trim();
      courts.set(c, (courts.get(c) ?? 0) + 1);
    }
  }
  const advocates = [...counts.values()]
    .filter((e) => e.cases >= MIN_ADVOCATE_CASES)
    .map((e) => ({
      name: [...e.forms.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0],
      cases: e.cases,
    }))
    .sort((a, b) => b.cases - a.cases || a.name.localeCompare(b.name))
    .slice(0, MAX_ADVOCATES);
  const topCourt = [...courts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  return { advocates, casesScanned: rows.length, topCourt };
}

/** search_cases arguments for step 4; null for "other" (no search). */
export function buildAdvocateSearchArgs(
  caseType: LawyerCaseType,
  stateCode: string,
  districtCode: string,
  currentYear: number,
  page = 1
): Record<string, unknown> | null {
  const provisionPaths = CASE_TYPE_PROVISIONS[caseType];
  if (!provisionPaths) return null;
  const years = Array.from({ length: ADVOCATE_SAMPLE_YEARS }, (_, i) => currentYear - i);
  return {
    provisionPaths,
    stateCodes: stateCode,
    districtCodes: districtCode,
    courtLevels: "DC",
    filingYears: years.join(","),
    fields: "petitionerAdvocates,respondentAdvocates,courtName",
    pageSize: ADVOCATE_PAGE_SIZE,
    page,
    includeFacetCounts: false,
  };
}

// ---------------------------------------------------------------------------
// Places and court complexes
// ---------------------------------------------------------------------------

export interface DistrictMatch {
  stateCode: string;
  districtCode: string;
  label: string;
}

/** find_filter_values(field=districtCode) data → district matches. */
export function parseDistrictMatches(data: unknown): DistrictMatch[] {
  const groups = (data as { groups?: unknown })?.groups;
  if (!Array.isArray(groups)) return [];
  const out: DistrictMatch[] = [];
  for (const g of groups) {
    if ((g as { field?: unknown })?.field !== "districtCode") continue;
    const options = (g as { options?: unknown }).options;
    if (!Array.isArray(options)) continue;
    for (const o of options) {
      const value = (o as { value?: unknown }).value;
      const label = (o as { label?: unknown }).label;
      const stateCode = (o as { parents?: { stateCode?: unknown } }).parents?.stateCode;
      if (typeof value === "string" && typeof label === "string" && typeof stateCode === "string") {
        out.push({ stateCode, districtCode: value, label });
      }
    }
  }
  return out;
}

// The eCourts catalog only knows place names in English letters; a district
// spoken in Hindi, Marathi, Tamil or Bengali script is spelled out first.
const CONSONANTS: Record<string, string> = {
  // Devanagari
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "n", च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "n",
  ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n", त: "t", थ: "th", द: "d", ध: "dh", न: "n",
  प: "p", फ: "ph", ब: "b", भ: "bh", म: "m", य: "y", र: "r", ल: "l", ळ: "l", व: "v",
  श: "sh", ष: "sh", स: "s", ह: "h",
  // Bengali
  ক: "k", খ: "kh", গ: "g", ঘ: "gh", ঙ: "ng", চ: "ch", ছ: "chh", জ: "j", ঝ: "jh", ঞ: "n",
  ট: "t", ঠ: "th", ড: "d", ঢ: "dh", ণ: "n", ত: "t", থ: "th", দ: "d", ধ: "dh", ন: "n",
  প: "p", ফ: "ph", ব: "b", ভ: "bh", ম: "m", য: "j", র: "r", ল: "l", শ: "sh", ষ: "sh",
  স: "s", হ: "h", ড়: "r", ঢ়: "rh", য়: "y",
  // Tamil
  க: "k", ங: "ng", ச: "ch", ஞ: "nj", ட: "t", ண: "n", த: "th", ந: "n", ப: "p", ம: "m",
  ய: "y", ர: "r", ல: "l", வ: "v", ழ: "zh", ள: "l", ற: "r", ன: "n", ஜ: "j", ஷ: "sh",
  ஸ: "s", ஹ: "h",
};
const VOWELS: Record<string, string> = {
  अ: "a", आ: "a", इ: "i", ई: "i", उ: "u", ऊ: "u", ऋ: "ri", ए: "e", ऐ: "ai", ओ: "o", औ: "au",
  অ: "a", আ: "a", ই: "i", ঈ: "i", উ: "u", ঊ: "u", ঋ: "ri", এ: "e", ঐ: "oi", ও: "o", ঔ: "ou",
  அ: "a", ஆ: "a", இ: "i", ஈ: "i", உ: "u", ஊ: "u", எ: "e", ஏ: "e", ஐ: "ai", ஒ: "o", ஓ: "o", ஔ: "au",
};
const VOWEL_SIGNS: Record<string, string> = {
  "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "u", "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au",
  "া": "a", "ি": "i", "ী": "i", "ু": "u", "ূ": "u", "ৃ": "ri", "ে": "e", "ৈ": "oi", "ো": "o", "ৌ": "ou",
  "ா": "a", "ி": "i", "ீ": "i", "ு": "u", "ூ": "u", "ெ": "e", "ே": "e", "ை": "ai", "ொ": "o", "ோ": "o", "ௌ": "au",
};
const NASALS: Record<string, string> = { "ं": "n", "ँ": "n", "ং": "ng", "ঁ": "n" };
/** Marks the vowel a consonant carries unless a sign says otherwise. */
const INHERENT = "\u0001";
const VIRAMA = new Set(["्", "্", "்"]);
const IGNORED_MARKS = /[़়ःঃ]/g; // nukta, visarga

/** True when the text has letters in an Indian script KYR supports. */
export function hasIndicScript(text: string): boolean {
  return /[ऀ-ॿঀ-৿஀-௿]/.test(text);
}

/**
 * "पुणे" → "pune", "சென்னை" → "chennai": a rough spelling in English letters,
 * good enough for the catalog's lookup. The last silent "a" of each word is
 * dropped ("नागपुर" → "nagapur"); text already in English is returned as is.
 */
export function romanizePlace(text: string): string {
  const chars = [...text.normalize("NFC").replace(IGNORED_MARKS, "")];
  let out = "";
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    const next = chars[i + 1];
    if (CONSONANTS[c] !== undefined) {
      out += CONSONANTS[c];
      if (next !== undefined && VOWEL_SIGNS[next] !== undefined) {
        out += VOWEL_SIGNS[next];
        i++;
      } else if (next !== undefined && VIRAMA.has(next)) {
        i++;
      } else {
        out += INHERENT;
      }
    } else if (VOWELS[c] !== undefined) out += VOWELS[c];
    else if (NASALS[c] !== undefined) out += NASALS[c];
    else if (VOWEL_SIGNS[c] !== undefined || VIRAMA.has(c)) continue;
    else out += c;
  }
  // A word's final inherent "a" is silent in Hindi, Marathi and Bengali names.
  return out
    .split(/(\s+)/)
    .map((w) => (w.length > 3 && w.endsWith(INHERENT) ? w.slice(0, -1) : w))
    .join("")
    .replaceAll(INHERENT, "a")
    .trim();
}

/**
 * Other names for places the eCourts catalog spells one way: it uses
 * current names ("Bengaluru", "Gurugram"), except Kolkata ("Calcutta").
 */
const PLACE_ALIASES: Record<string, string> = {
  kolkata: "Calcutta",
  kalakata: "Calcutta", // কলকাতা spelled out
  kolakata: "Calcutta",
  bangalore: "Bengaluru",
  bombay: "Mumbai",
  madras: "Chennai",
  gurgaon: "Gurugram",
  allahabad: "Prayagraj",
  mysore: "Mysuru",
  baroda: "Vadodara",
  trivandrum: "Thiruvananthapuram",
  pondicherry: "Puducherry",
  poona: "Pune",
  benares: "Varanasi",
  banaras: "Varanasi",
};

/** The catalog's name for a place with another common name; "" when none. */
export function placeAlias(place: string): string {
  return PLACE_ALIASES[place.trim().toLowerCase().replace(/\s+/g, " ")] ?? "";
}

const MAIN_COMPLEX = /district\s*(?:and|&)\s*sessions?|dist\.?\s*(?:and|&)\s*sessions?|principal district/i;

/**
 * get_complexes data → complex names, the main district court first: the
 * District Legal Services Authority (DLSA) office is usually there.
 */
export function parseComplexes(data: unknown, districtLabel: string): string[] {
  if (!Array.isArray(data)) return [];
  const names = data
    .map((c) => (c as { courtComplexName?: unknown })?.courtComplexName)
    .filter((n): n is string => typeof n === "string" && n.trim() !== "")
    .map((n) => n.trim());
  const place = districtLabel.trim().toLowerCase();
  const score = (n: string) =>
    (MAIN_COMPLEX.test(n) ? 2 : 0) + (place && n.toLowerCase().includes(place) ? 1 : 0);
  return [...new Set(names)].sort((a, b) => score(b) - score(a) || a.localeCompare(b));
}

// ---------------------------------------------------------------------------
// Voice commands on the Find a lawyer screen
// ---------------------------------------------------------------------------

export type LawyerStepIndex = 0 | 1 | 2 | 3 | 4;
export const LAWYER_STEP_COUNT = 5;

export type LawyerCommand =
  | { type: "next" }
  | { type: "back" }
  | { type: "read" }
  | { type: "help" }
  | { type: "stop" }
  | { type: "call"; number: typeof NALSA_HELPLINE | typeof TELE_LAW_HELPLINE };

export const MAX_LAWYER_COMMAND_CHARS = 40;

// Order matters: "call Tele-Law" before the generic "call" (= 15100).
const LAWYER_COMMANDS: Array<[RegExp, LawyerCommand]> = [
  [/\b(?:stop|cancel|quiet|ruko|bas)\b|रुको|रुकिए|बंद करो|थांब|நிறுத்து|থামো|থামুন/i, { type: "stop" }],
  [/14454|tele[\s-]?law|टेली[\s-]?लॉ|டெலி[\s-]?லா|টেলি[\s-]?ল/i, { type: "call", number: TELE_LAW_HELPLINE }],
  [/15100|nalsa|\bcall\b|कॉल|फ़ोन करो|फोन करो|फोन लाव|அழை|কল করো|ফোন করো/i, { type: "call", number: NALSA_HELPLINE }],
  [/\b(?:help|what can i say|commands?)\b|मदद|मदत|உதவி|সাহায্য/i, { type: "help" }],
  [/\b(?:read|repeat|again|padho|sunao)\b|पढ़|पढो|सुनाओ|वाच|படி|পড়|শোনাও/i, { type: "read" }],
  [/\b(?:back|previous|peeche|pichhe)\b|पीछे|पिछला|मागे|பின்|முந்தைய|পিছনে|আগের/i, { type: "back" }],
  [/\b(?:next|continue|go ahead|aage|agla|agle)\b|आगे|अगला|अगले|पुढे|पुढील|அடுத்த|পরবর্তী|পরের|এগিয়ে/i, { type: "next" }],
];

/** A short spoken command on this screen; null when it is not one. */
export function parseLawyerCommand(text: string): LawyerCommand | null {
  const t = text
    .trim()
    .replace(/[.!?,।]+$/g, "")
    .replace(/^(?:hey|ok|okay)?\s*kural[,\s]*/i, "")
    .trim();
  if (!t || t.length > MAX_LAWYER_COMMAND_CHARS) return null;
  for (const [re, cmd] of LAWYER_COMMANDS) if (re.test(t)) return cmd;
  return null;
}
