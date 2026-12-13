export interface IndiaStateInfo {
  code: string;
  name: string;
  aliases: string[];
  cities: string[];
}

export const INDIA_STATE_CODES: IndiaStateInfo[] = [
  { code: "AN", name: "Andaman and Nicobar Islands", aliases: ["andaman", "nicobar", "a&n"], cities: ["port blair", "sri vijaya puram"] },
  { code: "AP", name: "Andhra Pradesh", aliases: ["andhra"], cities: ["visakhapatnam", "vizag", "vijayawada", "guntur", "tirupati", "amaravati", "nellore", "kurnool", "rajahmundry", "kakinada"] },
  { code: "AR", name: "Arunachal Pradesh", aliases: ["arunachal"], cities: ["itanagar", "naharlagun", "tawang"] },
  { code: "AS", name: "Assam", aliases: [], cities: ["guwahati", "silchar", "dibrugarh", "jorhat", "tezpur", "dispur"] },
  { code: "BR", name: "Bihar", aliases: [], cities: ["patna", "gaya", "bhagalpur", "muzaffarpur", "darbhanga", "purnia"] },
  { code: "CH", name: "Chandigarh", aliases: [], cities: ["chandigarh"] },
  { code: "CG", name: "Chhattisgarh", aliases: ["chattisgarh"], cities: ["raipur", "bilaspur", "bhilai", "durg", "korba"] },
  { code: "DD", name: "Dadra and Nagar Haveli and Daman and Diu", aliases: ["dadra", "nagar haveli", "daman", "diu"], cities: ["daman", "diu", "silvassa"] },
  { code: "DL", name: "Delhi", aliases: ["new delhi", "ncr", "nct of delhi", "दिल्ली", "नई दिल्ली"], cities: ["delhi", "new delhi", "dwarka", "rohini", "saket", "patiala house", "tis hazari", "karkardooma"] },
  { code: "GA", name: "Goa", aliases: ["गोवा"], cities: ["panaji", "panjim", "margao", "mapusa", "vasco"] },
  { code: "GJ", name: "Gujarat", aliases: ["गुजरात"], cities: ["ahmedabad", "surat", "vadodara", "baroda", "rajkot", "gandhinagar", "bhavnagar", "jamnagar"] },
  { code: "HR", name: "Haryana", aliases: ["हरियाणा"], cities: ["gurugram", "gurgaon", "faridabad", "panipat", "ambala", "hisar", "karnal", "rohtak", "panchkula"] },
  { code: "HP", name: "Himachal Pradesh", aliases: ["himachal", "हिमाचल प्रदेश"], cities: ["shimla", "dharamshala", "solan", "mandi", "kullu"] },
  { code: "JK", name: "Jammu and Kashmir", aliases: ["j&k", "jammu", "kashmir", "जम्मू"], cities: ["srinagar", "jammu", "anantnag", "baramulla"] },
  { code: "JH", name: "Jharkhand", aliases: ["झारखंड"], cities: ["ranchi", "jamshedpur", "dhanbad", "bokaro", "hazaribagh"] },
  { code: "KA", name: "Karnataka", aliases: ["कर्नाटक", "ಕರ್ನಾಟಕ"], cities: ["bengaluru", "bangalore", "mysuru", "mysore", "mangaluru", "mangalore", "hubballi", "hubli", "dharwad", "belagavi", "belgaum", "kalaburagi", "tumakuru", "ಬೆಂಗಳೂರು", "बेंगलुरु"] },
  { code: "KL", name: "Kerala", aliases: ["केरल", "கேரளா"], cities: ["kochi", "cochin", "ernakulam", "thiruvananthapuram", "trivandrum", "kozhikode", "calicut", "thrissur", "kollam", "kannur", "kottayam"] },
  { code: "LW", name: "Ladakh", aliases: [], cities: ["leh", "kargil"] },
  { code: "LD", name: "Lakshadweep", aliases: [], cities: ["kavaratti", "agatti"] },
  { code: "MP", name: "Madhya Pradesh", aliases: ["madhya pradesh", "मध्य प्रदेश"], cities: ["bhopal", "indore", "jabalpur", "gwalior", "ujjain", "rewa", "sagar"] },
  { code: "MH", name: "Maharashtra", aliases: ["महाराष्ट्र"], cities: ["mumbai", "bombay", "pune", "nagpur", "thane", "nashik", "aurangabad", "chhatrapati sambhajinagar", "navi mumbai", "kalyan", "kolhapur", "solapur", "मुंबई", "पुणे"] },
  { code: "MN", name: "Manipur", aliases: [], cities: ["imphal"] },
  { code: "ML", name: "Meghalaya", aliases: [], cities: ["shillong", "tura"] },
  { code: "MZ", name: "Mizoram", aliases: [], cities: ["aizawl"] },
  { code: "NL", name: "Nagaland", aliases: [], cities: ["kohima", "dimapur"] },
  { code: "OD", name: "Odisha", aliases: ["orissa", "ओडिशा"], cities: ["bhubaneswar", "cuttack", "rourkela", "puri", "sambalpur", "berhampur"] },
  { code: "PY", name: "Puducherry", aliases: ["pondicherry", "pondy", "புதுச்சேரி"], cities: ["puducherry", "pondicherry", "karaikal"] },
  { code: "PB", name: "Punjab", aliases: ["पंजाब"], cities: ["ludhiana", "amritsar", "jalandhar", "patiala", "bathinda", "mohali"] },
  { code: "RJ", name: "Rajasthan", aliases: ["राजस्थान"], cities: ["jaipur", "jodhpur", "udaipur", "kota", "ajmer", "bikaner", "alwar"] },
  { code: "SK", name: "Sikkim", aliases: [], cities: ["gangtok"] },
  { code: "TN", name: "Tamil Nadu", aliases: ["tamilnadu", "தமிழ்நாடு", "तमिलनाडु"], cities: ["chennai", "madras", "coimbatore", "madurai", "tiruchirappalli", "trichy", "salem", "tirunelveli", "vellore", "erode", "thanjavur", "சென்னை", "மதுரை", "कोयंबटूर", "चेन्नई"] },
  { code: "TS", name: "Telangana", aliases: ["तेलंगाना", "తెలంగాణ"], cities: ["hyderabad", "secunderabad", "warangal", "nizamabad", "karimnagar", "khammam", "हैदराबाद", "హైదరాబాద్"] },
  { code: "TR", name: "Tripura", aliases: [], cities: ["agartala"] },
  { code: "UP", name: "Uttar Pradesh", aliases: ["uttar pradesh", "उत्तर प्रदेश"], cities: ["lucknow", "kanpur", "varanasi", "prayagraj", "allahabad", "agra", "noida", "ghaziabad", "meerut", "gorakhpur", "bareilly", "aligarh", "लखनऊ"] },
  { code: "UK", name: "Uttarakhand", aliases: ["uttaranchal"], cities: ["dehradun", "haridwar", "nainital", "haldwani", "roorkee", "rishikesh"] },
  { code: "WB", name: "West Bengal", aliases: ["bengal", "পশ্চিমবঙ্গ", "पश्चिम बंगाल"], cities: ["kolkata", "calcutta", "howrah", "siliguri", "durgapur", "asansol", "darjeeling", "কলকাতা", "कोलकाता"] },
];

export interface LawyerResultItem {
  name: string;
  stateCode?: string;
  court?: string;
  caseCount?: number;
  profileUrl: string;
}

export type LawyerSearchErrorReason =
  | "missing_key"
  | "auth"
  | "rate_limited"
  | "timeout"
  | "empty"
  | "upstream";

export interface LawyerSearchResponse {
  mode: "api" | "deep_link";
  stateCode?: string;
  stateName?: string;
  deepLinkUrl: string;
  lawyers: LawyerResultItem[];
  reason?: LawyerSearchErrorReason;
  error?: string;
}

const VALID_STATE_SET = new Set(INDIA_STATE_CODES.map((s) => s.code));

export function resolveIndianState(input: string): { code: string; name: string } | null {
  const cleaned = input.trim().toLowerCase().replace(/[.,!?]+/g, " ");
  if (!cleaned) return null;

  const exactCode = cleaned.toUpperCase();
  if (VALID_STATE_SET.has(exactCode)) {
    const found = INDIA_STATE_CODES.find((s) => s.code === exactCode);
    return found ? { code: found.code, name: found.name } : null;
  }

  for (const state of INDIA_STATE_CODES) {
    if (cleaned === state.name.toLowerCase()) {
      return { code: state.code, name: state.name };
    }
    if (state.aliases.some((alias) => cleaned === alias)) {
      return { code: state.code, name: state.name };
    }
    if (state.cities.some((city) => cleaned === city)) {
      return { code: state.code, name: state.name };
    }
  }

  for (const state of INDIA_STATE_CODES) {
    const nameMatch = new RegExp(`\\b${escapeRegExp(state.name.toLowerCase())}\\b`, "i").test(cleaned);
    if (nameMatch) return { code: state.code, name: state.name };

    if (state.aliases.some((alias) => matchesTerm(cleaned, alias))) {
      return { code: state.code, name: state.name };
    }

    if (state.cities.some((city) => matchesTerm(cleaned, city))) {
      return { code: state.code, name: state.name };
    }
  }

  return null;
}

function matchesTerm(text: string, term: string): boolean {
  if (/[^\x00-\x7F]/.test(term)) {
    return text.includes(term.toLowerCase());
  }
  return new RegExp(`\\b${escapeRegExp(term.toLowerCase())}\\b`, "i").test(text);
}

const CITY_CANONICAL_MAP: Record<string, string> = {
  bangalore: "Bengaluru",
  "ಬೆಂಗಳೂರು": "Bengaluru",
  "बेंगलुरु": "Bengaluru",
  madras: "Chennai",
  "சென்னை": "Chennai",
  "चेन्नई": "Chennai",
  "மதுரை": "Madurai",
  "कोयंबटूर": "Coimbatore",
  bombay: "Mumbai",
  "मुंबई": "Mumbai",
  "पुणे": "Pune",
  "दिल्ली": "Delhi",
  "नई दिल्ली": "New Delhi",
  "हैदराबाद": "Hyderabad",
  "హైదరాబాద్": "Hyderabad",
  calcutta: "Kolkata",
  "কলকাতা": "Kolkata",
  "कोलकाता": "Kolkata",
  "लखनऊ": "Lucknow",
  mysore: "Mysuru",
  mangalore: "Mangaluru",
  hubli: "Hubballi",
  belgaum: "Belagavi",
  trivandrum: "Thiruvananthapuram",
  cochin: "Kochi",
  calicut: "Kozhikode",
  pondicherry: "Puducherry",
  baroda: "Vadodara",
  gurgaon: "Gurugram",
  allahabad: "Prayagraj",
  trichy: "Tiruchirappalli",
  vizag: "Visakhapatnam",
};

function toTitleCity(city: string): string {
  const lower = city.trim().toLowerCase();
  if (CITY_CANONICAL_MAP[lower]) return CITY_CANONICAL_MAP[lower];
  return lower.replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
}

export function getCitiesForState(stateCode: string): { value: string; label: string }[] {
  const state = INDIA_STATE_CODES.find((s) => s.code === stateCode.toUpperCase());
  if (!state) return [{ value: "Not sure", label: "Not sure" }];

  const seen = new Set<string>();
  const options: { value: string; label: string }[] = [];
  for (const rawCity of state.cities) {
    // Skip non-Latin script aliases in the dropdown list; they map to canonical Latin names
    if (/[^\x00-\x7F]/.test(rawCity)) continue;
    const canonical = toTitleCity(rawCity);
    if (seen.has(canonical)) continue;
    seen.add(canonical);
    options.push({ value: canonical, label: canonical });
  }
  options.push({ value: "Not sure", label: "Not sure" });
  return options;
}

export function resolveCityFromText(
  text: string,
  preferredStateCode?: string
): { city: string; stateCode: string; stateName: string } | null {
  const cleaned = text.trim().toLowerCase().replace(/[.,!?]+/g, " ");
  if (!cleaned) return null;

  const statesToSearch = preferredStateCode
    ? INDIA_STATE_CODES.filter((s) => s.code === preferredStateCode.toUpperCase())
    : INDIA_STATE_CODES;

  for (const state of statesToSearch) {
    for (const city of state.cities) {
      if (matchesTerm(cleaned, city)) {
        return {
          city: toTitleCity(city),
          stateCode: state.code,
          stateName: state.name,
        };
      }
    }
  }
  return null;
}

export function getStateDropdownOptions(): { value: string; label: string }[] {
  return INDIA_STATE_CODES.map((s) => ({
    value: s.code,
    label: s.name,
  }));
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function buildEcourtsLawyerDirectoryUrl(stateCode?: string, page?: number): string {
  const base = "https://ecourtsindia.com/lawyer";
  const params = new URLSearchParams();
  if (stateCode && VALID_STATE_SET.has(stateCode.toUpperCase())) {
    params.set("state", stateCode.toUpperCase());
  }
  if (page && page > 1) {
    params.set("pg", String(Math.floor(page)));
  }
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export function buildEcourtsLawyerProfileUrl(slugOrUrl: string): string {
  const trimmed = slugOrUrl.trim();
  if (!trimmed) return "https://ecourtsindia.com/lawyer";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const cleanSlug = trimmed.replace(/^\/+/, "").replace(/^lawyer\//i, "");
  return `https://ecourtsindia.com/lawyer/${encodeURIComponent(cleanSlug)}`;
}

/**
 * Filter out noisy auto-parsed court records such as judge names, court labels,
 * or bare honorifics like "Advocate." / "Advocate".
 */
export function isNoisyLawyerName(rawName: string): boolean {
  const normalized = rawName.trim().replace(/\s+/g, " ");
  if (!normalized || normalized.length < 3) return true;

  // Reject bare labels like "Advocate", "Advocate.", "Adv.", "Counsel"
  const stripped = normalized.replace(/[.:\-_,()]+/g, "").trim().toLowerCase();
  if (!stripped || stripped === "advocate" || stripped === "adv" || stripped === "counsel" || stripped === "lawyer") {
    return true;
  }

  // Reject entries containing Judge, Magistrate, or Court
  if (/\b(judge|magistrate|court|tribunal|commission|bench|registrar|hon'?ble)\b/i.test(normalized)) {
    return true;
  }

  // Reject purely numeric or punctuation-only strings
  if (!/[a-zA-Z\u0900-\u0DFF]/.test(normalized)) {
    return true;
  }

  return false;
}

function toSlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Parse advocate records from eCourtsIndia Partner API search results.
 * Returns up to 10 neutral records without ranking, ratings, or invented details.
 */
export function parseLawyerResultsFromApi(
  rawData: unknown,
  fallbackStateCode?: string
): LawyerResultItem[] {
  const results: LawyerResultItem[] = [];
  const seen = new Set<string>();

  const pushLawyer = (
    name: string,
    court?: string,
    caseCount?: number,
    slugOrUrl?: string,
    stateCode?: string
  ) => {
    const cleanName = name.trim().replace(/\s+/g, " ");
    if (isNoisyLawyerName(cleanName)) return;
    const dedupKey = cleanName.toLowerCase();
    if (seen.has(dedupKey)) return;
    seen.add(dedupKey);

    const profileUrl = slugOrUrl
      ? buildEcourtsLawyerProfileUrl(slugOrUrl)
      : buildEcourtsLawyerProfileUrl(toSlug(cleanName));

    results.push({
      name: cleanName,
      stateCode: stateCode || fallbackStateCode,
      court: court?.trim() || undefined,
      caseCount: typeof caseCount === "number" && Number.isFinite(caseCount) && caseCount >= 0 ? caseCount : undefined,
      profileUrl,
    });
  };

  if (rawData && typeof rawData === "object") {
    const root = rawData as Record<string, unknown>;
    const payload = (root.data && typeof root.data === "object" ? root.data : root) as Record<string, unknown>;

    // Case 1: Dedicated advocates array if present
    const directAdvocates = Array.isArray(payload.advocates)
      ? payload.advocates
      : Array.isArray(payload.lawyers)
      ? payload.lawyers
      : null;

    if (directAdvocates) {
      for (const entry of directAdvocates) {
        if (typeof entry === "string") {
          pushLawyer(entry);
        } else if (entry && typeof entry === "object") {
          const item = entry as Record<string, unknown>;
          const name = String(item.name || item.advocateName || item.title || "").trim();
          const court = typeof item.courtName === "string" ? item.courtName : typeof item.court === "string" ? item.court : undefined;
          const count = typeof item.caseCount === "number" ? item.caseCount : typeof item.cases === "number" ? item.cases : undefined;
          const slug = typeof item.profileUrl === "string" ? item.profileUrl : typeof item.slug === "string" ? item.slug : undefined;
          const st = typeof item.stateCode === "string" ? item.stateCode : undefined;
          if (name) pushLawyer(name, court, count, slug, st);
        }
        if (results.length >= 10) return results;
      }
    }

    // Case 2: Case records list (`results` / `cases`) containing petitionerAdvocates / respondentAdvocates
    const cases = Array.isArray(payload.results)
      ? payload.results
      : Array.isArray(payload.cases)
      ? payload.cases
      : [];

    const countByAdvocate = new Map<string, { name: string; court?: string; count: number }>();

    for (const c of cases) {
      if (!c || typeof c !== "object") continue;
      const rec = c as Record<string, unknown>;
      const courtName =
        typeof rec.courtName === "string"
          ? rec.courtName
          : typeof rec.court === "string"
          ? rec.court
          : undefined;

      const advArrays = [
        rec.petitionerAdvocates,
        rec.respondentAdvocates,
        rec.advocates,
      ];

      for (const arr of advArrays) {
        if (!Array.isArray(arr)) continue;
        for (const rawAdv of arr) {
          const advName = String(rawAdv || "").trim().replace(/\s+/g, " ");
          if (!advName || isNoisyLawyerName(advName)) continue;
          const key = advName.toLowerCase();
          const existing = countByAdvocate.get(key);
          if (existing) {
            existing.count += 1;
            if (!existing.court && courtName) existing.court = courtName;
          } else {
            countByAdvocate.set(key, { name: advName, court: courtName, count: 1 });
          }
        }
      }
    }

    for (const entry of countByAdvocate.values()) {
      pushLawyer(entry.name, entry.court, entry.count);
      if (results.length >= 10) break;
    }
  }

  return results.slice(0, 10);
}

// --- In-memory short TTL cache & rate limiting ---

interface CachedLawyerSearch {
  expiresAt: number;
  response: LawyerSearchResponse;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const lawyerSearchCache = new Map<string, CachedLawyerSearch>();
const rateLimitBuckets = new Map<string, number[]>();
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 20;

export function getCachedLawyerSearch(key: string): LawyerSearchResponse | null {
  const entry = lawyerSearchCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    lawyerSearchCache.delete(key);
    return null;
  }
  return entry.response;
}

export function setCachedLawyerSearch(key: string, response: LawyerSearchResponse): void {
  if (lawyerSearchCache.size >= 100) {
    const firstKey = lawyerSearchCache.keys().next().value;
    if (firstKey) lawyerSearchCache.delete(firstKey);
  }
  lawyerSearchCache.set(key, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    response,
  });
}

export function clearLawyerCache(): void {
  lawyerSearchCache.clear();
}

export function checkLawyerRateLimit(clientId: string): boolean {
  const now = Date.now();
  const timestamps = rateLimitBuckets.get(clientId) ?? [];
  const recent = timestamps.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    rateLimitBuckets.set(clientId, recent);
    return false;
  }
  recent.push(now);
  rateLimitBuckets.set(clientId, recent);
  return true;
}

let startupLogged = false;
export function logEcourtsLawyerStartupStatus(): void {
  if (startupLogged) return;
  startupLogged = true;
  const present = Boolean(process.env.ECOURTS_API_KEY?.trim());
  console.info(`[lawyers] ECOURTS_API_KEY configured: ${present ? "yes" : "no"}`);
}
