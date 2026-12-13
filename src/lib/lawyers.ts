import {
  NON_PERSON_EXACT_LABELS,
  NON_PERSON_PHRASE_PATTERNS,
} from "./lawyer-filter-config";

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
  slug: string;
  name: string;
  recordNumber?: string;
  stateCode?: string;
  stateName?: string;
  city?: string;
  court?: string;
  caseCount?: number;
  profileUrl: string;
  isOtherCourt?: boolean;
}

export type LawyerSearchErrorReason =
  | "missing_key"
  | "auth"
  | "rate_limited"
  | "timeout"
  | "empty"
  | "upstream"
  | "not_found";

export interface LawyerSearchResponse {
  mode: "api" | "deep_link";
  stateCode?: string;
  stateName?: string;
  deepLinkUrl: string;
  lawyers: LawyerResultItem[];
  otherCourtLawyers?: LawyerResultItem[];
  reason?: LawyerSearchErrorReason;
  error?: string;
}

export interface LawyerProfileCaseItem {
  cnr: string;
  caseType?: string;
  year?: string;
  court?: string;
  status?: string;
  filingDate?: string;
  nextHearingDate?: string;
  decisionDate?: string;
  actsAndSections?: string;
}

export interface LawyerProfileCourtCount {
  court: string;
  city?: string;
  state?: string;
  count: number;
}

export interface LawyerProfileData {
  slug: string;
  overview: {
    name: string;
    recordNumber?: string;
    enrolmentNumber?: string;
    mainCourt?: string;
    courtLevel?: string;
    city?: string;
    state?: string;
    totalCases: number;
  };
  contact?: {
    phone?: string;
    email?: string;
    address?: string;
    website?: string;
  };
  courts: LawyerProfileCourtCount[];
  cases: LawyerProfileCaseItem[];
  extras?: {
    enrolmentYear?: string;
    practiceAreas?: string[];
    languages?: string[];
  };
  ecourtsUrl: string;
}

export interface LawyerProfileApiResponse {
  ok: boolean;
  profile?: LawyerProfileData;
  ecourtsUrl: string;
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

export function splitLawyerRecordNumber(rawName: string): {
  name: string;
  recordNumber?: string;
} {
  const normalized = rawName.trim().replace(/\s+/g, " ");
  const match = normalized.match(/^(.*?)\s*-\s*(\d+)\s*$/);
  if (match && match[1].trim().length >= 3) {
    return {
      name: match[1].trim(),
      recordNumber: match[2].trim(),
    };
  }
  return { name: normalized };
}

export function inferCourtLocation(
  courtName?: string,
  explicitStateCode?: string,
  explicitCity?: string
): {
  stateCode?: string;
  stateName?: string;
  city?: string;
  isSupremeCourt?: boolean;
} {
  const court = (courtName || "").trim();
  if (/supreme\s+court/i.test(court)) {
    return {
      stateCode: "DL",
      stateName: "New Delhi",
      city: "New Delhi",
      isSupremeCourt: true,
    };
  }

  let stateCode: string | undefined;
  let stateName: string | undefined;
  let city = explicitCity?.trim() || undefined;

  if (explicitStateCode) {
    const resolved = resolveIndianState(explicitStateCode);
    if (resolved) {
      stateCode = resolved.code;
      stateName = resolved.name;
    }
  }

  if (court) {
    const cityFromCourt = resolveCityFromText(court);
    if (cityFromCourt) {
      if (!city) city = cityFromCourt.city;
      if (!stateCode) {
        stateCode = cityFromCourt.stateCode;
        stateName = cityFromCourt.stateName;
      }
    } else if (!stateCode) {
      const stateFromCourt = resolveIndianState(court);
      if (stateFromCourt) {
        stateCode = stateFromCourt.code;
        stateName = stateFromCourt.name;
      }
    }
  }

  if (city && !stateCode) {
    const cityInfo = resolveCityFromText(city);
    if (cityInfo) {
      stateCode = cityInfo.stateCode;
      stateName = cityInfo.stateName;
      city = cityInfo.city;
    }
  }

  return { stateCode, stateName, city, isSupremeCourt: false };
}

/**
 * Filter out noisy auto-parsed court records (non-person entries) using the
 * central config in lawyer-filter-config.ts.
 */
export function isNoisyLawyerName(rawName: string): boolean {
  const { name } = splitLawyerRecordNumber(rawName);
  const normalized = name.trim().replace(/\s+/g, " ");
  if (!normalized || normalized.length < 3) return true;

  const stripped = normalized.replace(/[.:\-_,()]+/g, "").trim().toLowerCase();
  if (!stripped || (NON_PERSON_EXACT_LABELS as readonly string[]).includes(stripped)) {
    return true;
  }

  if (NON_PERSON_PHRASE_PATTERNS.some((re) => re.test(normalized))) {
    return true;
  }

  if (!/[a-zA-Z\u0900-\u0DFF]/.test(normalized)) {
    return true;
  }

  return false;
}

export function lawyerNameToSlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function lawyerSlugToSearchName(slug: string): string {
  return decodeURIComponent(slug).replace(/-/g, " ").trim();
}

function compareLawyersNeutrally(
  a: LawyerResultItem,
  b: LawyerResultItem,
  selectedCityLower: string
): number {
  if (selectedCityLower) {
    const aCityMatch =
      (a.city || "").toLowerCase() === selectedCityLower ||
      (a.court || "").toLowerCase().includes(selectedCityLower);
    const bCityMatch =
      (b.city || "").toLowerCase() === selectedCityLower ||
      (b.court || "").toLowerCase().includes(selectedCityLower);
    if (aCityMatch !== bCityMatch) return aCityMatch ? -1 : 1;
  }
  return a.name.localeCompare(b.name, "en", { sensitivity: "base" });
}

export function splitLawyerResultsByCourt(
  rawData: unknown,
  selectedStateCode?: string,
  selectedCity?: string
): { lawyers: LawyerResultItem[]; otherCourtLawyers: LawyerResultItem[] } {
  const collected: LawyerResultItem[] = [];
  const seen = new Set<string>();

  const pushLawyer = (
    rawName: string,
    court?: string,
    caseCount?: number,
    slugOrUrl?: string,
    explicitStateCode?: string,
    explicitCity?: string
  ) => {
    if (isNoisyLawyerName(rawName)) return;
    const { name: cleanName, recordNumber } = splitLawyerRecordNumber(rawName);
    const cleanCourt = court?.trim() || undefined;
    const dedupKey = `${cleanName.toLowerCase()}||${(cleanCourt || "").toLowerCase()}`;
    if (seen.has(dedupKey)) return;
    seen.add(dedupKey);

    const loc = inferCourtLocation(cleanCourt, explicitStateCode, explicitCity);
    const slug = slugOrUrl
      ? slugOrUrl.replace(/^https?:\/\/[^/]+\/lawyer\//i, "").replace(/^\/+/, "")
      : lawyerNameToSlug(cleanName);

    const profileUrl = slugOrUrl
      ? buildEcourtsLawyerProfileUrl(slugOrUrl)
      : buildEcourtsLawyerProfileUrl(slug);

    collected.push({
      slug,
      name: cleanName,
      recordNumber,
      stateCode: loc.stateCode,
      stateName: loc.stateName,
      city: loc.city,
      court: cleanCourt,
      caseCount:
        typeof caseCount === "number" && Number.isFinite(caseCount) && caseCount >= 0
          ? caseCount
          : undefined,
      profileUrl,
      isOtherCourt: Boolean(
        loc.isSupremeCourt ||
          (selectedStateCode &&
            loc.stateCode &&
            loc.stateCode.toUpperCase() !== selectedStateCode.toUpperCase())
      ),
    });
  };

  if (rawData && typeof rawData === "object") {
    const root = rawData as Record<string, unknown>;
    const payload = (root.data && typeof root.data === "object" ? root.data : root) as Record<
      string,
      unknown
    >;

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
          const court =
            typeof item.courtName === "string"
              ? item.courtName
              : typeof item.court === "string"
              ? item.court
              : undefined;
          const count =
            typeof item.caseCount === "number"
              ? item.caseCount
              : typeof item.cases === "number"
              ? item.cases
              : undefined;
          const slug =
            typeof item.profileUrl === "string"
              ? item.profileUrl
              : typeof item.slug === "string"
              ? item.slug
              : undefined;
          const st = typeof item.stateCode === "string" ? item.stateCode : undefined;
          const ct =
            typeof item.city === "string"
              ? item.city
              : typeof item.districtName === "string"
              ? item.districtName
              : undefined;
          if (name) pushLawyer(name, court, count, slug, st, ct);
        }
      }
    }

    const cases = Array.isArray(payload.results)
      ? payload.results
      : Array.isArray(payload.cases)
      ? payload.cases
      : [];

    const countByAdvocateCourt = new Map<
      string,
      {
        name: string;
        court?: string;
        stateCode?: string;
        city?: string;
        count: number;
      }
    >();

    for (const c of cases) {
      if (!c || typeof c !== "object") continue;
      const rec = c as Record<string, unknown>;
      const courtName =
        typeof rec.courtName === "string"
          ? rec.courtName
          : typeof rec.court === "string"
          ? rec.court
          : undefined;
      const recState = typeof rec.stateCode === "string" ? rec.stateCode : undefined;
      const recCity =
        typeof rec.districtName === "string"
          ? rec.districtName
          : typeof rec.city === "string"
          ? rec.city
          : undefined;

      const advArrays = [rec.petitionerAdvocates, rec.respondentAdvocates, rec.advocates];

      for (const arr of advArrays) {
        if (!Array.isArray(arr)) continue;
        for (const rawAdv of arr) {
          const advName = String(rawAdv || "").trim().replace(/\s+/g, " ");
          if (!advName || isNoisyLawyerName(advName)) continue;
          const { name: cleanName } = splitLawyerRecordNumber(advName);
          const key = `${cleanName.toLowerCase()}||${(courtName || "").toLowerCase()}`;
          const existing = countByAdvocateCourt.get(key);
          if (existing) {
            existing.count += 1;
          } else {
            countByAdvocateCourt.set(key, {
              name: advName,
              court: courtName,
              stateCode: recState,
              city: recCity,
              count: 1,
            });
          }
        }
      }
    }

    for (const entry of countByAdvocateCourt.values()) {
      pushLawyer(
        entry.name,
        entry.court,
        entry.count,
        undefined,
        entry.stateCode,
        entry.city
      );
    }
  }

  const cityLower =
    selectedCity && selectedCity.toLowerCase() !== "not sure"
      ? selectedCity.trim().toLowerCase()
      : "";

  const primary = collected
    .filter((l) => !l.isOtherCourt)
    .sort((a, b) => compareLawyersNeutrally(a, b, cityLower));

  const otherCourtLawyers = collected
    .filter((l) => l.isOtherCourt)
    .sort((a, b) => compareLawyersNeutrally(a, b, cityLower));

  return { lawyers: primary, otherCourtLawyers };
}

/**
 * Backward-compatible wrapper returning primary matching lawyer cards.
 */
export function parseLawyerResultsFromApi(
  rawData: unknown,
  selectedStateCode?: string,
  selectedCity?: string
): LawyerResultItem[] {
  return splitLawyerResultsByCourt(rawData, selectedStateCode, selectedCity).lawyers;
}

/**
 * Parse a lawyer profile from eCourtsIndia v2/search case records for that advocate.
 * Never invents contact details or exposes litigant/party names.
 */
export function parseLawyerProfileFromApi(
  rawData: unknown,
  slug: string,
  fallbackDisplayName: string
): LawyerProfileData | null {
  if (!rawData || typeof rawData !== "object") return null;
  const root = rawData as Record<string, unknown>;
  const payload = (root.data && typeof root.data === "object" ? root.data : root) as Record<
    string,
    unknown
  >;

  const casesRaw = Array.isArray(payload.results)
    ? payload.results
    : Array.isArray(payload.cases)
    ? payload.cases
    : [];

  if (casesRaw.length === 0) {
    return null;
  }

  const targetLower = fallbackDisplayName.trim().toLowerCase();
  let resolvedName = fallbackDisplayName.trim();
  let resolvedRecordNumber: string | undefined;

  const courtCounts = new Map<
    string,
    { court: string; city?: string; state?: string; count: number }
  >();
  const caseItems: LawyerProfileCaseItem[] = [];
  const practiceAreas = new Set<string>();
  const seenCnrs = new Set<string>();

  let contactPhone: string | undefined;
  let contactEmail: string | undefined;
  let contactAddress: string | undefined;
  let contactWebsite: string | undefined;
  let enrolmentNumber: string | undefined;
  let enrolmentYear: string | undefined;

  for (const c of casesRaw) {
    if (!c || typeof c !== "object") continue;
    const rec = c as Record<string, unknown>;

    // Check if an advocate entry matches closely to capture exact casing / trailing record number
    const advArrays = [rec.petitionerAdvocates, rec.respondentAdvocates, rec.advocates];
    for (const arr of advArrays) {
      if (!Array.isArray(arr)) continue;
      for (const rawAdv of arr) {
        const str = String(rawAdv || "").trim();
        if (!str || isNoisyLawyerName(str)) continue;
        const split = splitLawyerRecordNumber(str);
        if (split.name.toLowerCase() === targetLower || split.name.toLowerCase().includes(targetLower)) {
          resolvedName = split.name;
          if (split.recordNumber && !resolvedRecordNumber) {
            resolvedRecordNumber = split.recordNumber;
          }
        }
      }
    }

    // Extract optional contact/enrolment fields ONLY if explicitly present in API record
    if (!contactPhone && typeof rec.phone === "string" && rec.phone.trim()) contactPhone = rec.phone.trim();
    if (!contactEmail && typeof rec.email === "string" && rec.email.trim()) contactEmail = rec.email.trim();
    if (!contactAddress && typeof rec.address === "string" && rec.address.trim()) contactAddress = rec.address.trim();
    if (!contactWebsite && typeof rec.website === "string" && rec.website.trim()) contactWebsite = rec.website.trim();
    if (!enrolmentNumber && typeof rec.enrolmentNumber === "string" && rec.enrolmentNumber.trim()) {
      enrolmentNumber = rec.enrolmentNumber.trim();
    }
    if (!enrolmentYear && typeof rec.enrolmentYear === "string" && rec.enrolmentYear.trim()) {
      enrolmentYear = rec.enrolmentYear.trim();
    }

    const courtName =
      typeof rec.courtName === "string"
        ? rec.courtName.trim()
        : typeof rec.court === "string"
        ? rec.court.trim()
        : "Not specified";
    const loc = inferCourtLocation(
      courtName,
      typeof rec.stateCode === "string" ? rec.stateCode : undefined,
      typeof rec.districtName === "string" ? rec.districtName : undefined
    );

    const courtKey = courtName.toLowerCase();
    const existingCourt = courtCounts.get(courtKey);
    if (existingCourt) {
      existingCourt.count += 1;
    } else {
      courtCounts.set(courtKey, {
        court: courtName,
        city: loc.city,
        state: loc.stateName,
        count: 1,
      });
    }

    const acts = typeof rec.actsAndSections === "string" ? rec.actsAndSections.trim() : "";
    if (acts) practiceAreas.add(acts);

    const cnr = typeof rec.cnr === "string" ? rec.cnr.trim() : "";
    if (!seenCnrs.has(cnr || String(caseItems.length))) {
      if (cnr) seenCnrs.add(cnr);
      const year =
        typeof rec.filingYear === "number" || typeof rec.filingYear === "string"
          ? String(rec.filingYear)
          : typeof rec.registrationYear === "number" || typeof rec.registrationYear === "string"
          ? String(rec.registrationYear)
          : undefined;
      const filingDate =
        typeof rec.filingDate === "string" && rec.filingDate.trim()
          ? rec.filingDate.trim()
          : undefined;
      const nextHearingDate =
        typeof rec.nextHearingDate === "string" && rec.nextHearingDate.trim()
          ? rec.nextHearingDate.trim()
          : undefined;
      const decisionDate =
        typeof rec.decisionDate === "string" && rec.decisionDate.trim()
          ? rec.decisionDate.trim()
          : undefined;
      caseItems.push({
        cnr: cnr || "Not recorded",
        caseType: typeof rec.caseType === "string" ? rec.caseType.trim() : undefined,
        year,
        court: courtName,
        status: typeof rec.caseStatus === "string" ? rec.caseStatus.trim() : undefined,
        filingDate,
        nextHearingDate,
        decisionDate,
        actsAndSections: acts || undefined,
      });
    }
  }

  const courts = Array.from(courtCounts.values());
  const mainCourt = courts[0];
  const mainCourtName = mainCourt?.court || "";
  const courtLevel = /supreme\s+court/i.test(mainCourtName)
    ? "Supreme Court"
    : /high\s+court/i.test(mainCourtName)
    ? "High Court"
    : /consumer/i.test(mainCourtName)
    ? "Consumer commission"
    : /labour|labor|industrial/i.test(mainCourtName)
    ? "Labour court"
    : mainCourtName
    ? "District court"
    : undefined;

  const hasContact = Boolean(contactPhone || contactEmail || contactAddress || contactWebsite);
  const hasExtras = Boolean(enrolmentYear || practiceAreas.size > 0);

  return {
    slug,
    overview: {
      name: resolvedName,
      recordNumber: resolvedRecordNumber,
      enrolmentNumber,
      mainCourt: mainCourt?.court,
      courtLevel,
      city: mainCourt?.city,
      state: mainCourt?.state,
      totalCases: caseItems.length,
    },
    ...(hasContact
      ? {
          contact: {
            phone: contactPhone,
            email: contactEmail,
            address: contactAddress,
            website: contactWebsite,
          },
        }
      : {}),
    courts,
    cases: caseItems,
    ...(hasExtras
      ? {
          extras: {
            enrolmentYear,
            practiceAreas: practiceAreas.size > 0 ? Array.from(practiceAreas).slice(0, 6) : undefined,
          },
        }
      : {}),
    ecourtsUrl: buildEcourtsLawyerProfileUrl(slug),
  };
}

// --- In-memory short TTL cache & rate limiting ---

interface CachedLawyerSearch {
  expiresAt: number;
  response: LawyerSearchResponse;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const lawyerSearchCache = new Map<string, CachedLawyerSearch>();
const lawyerProfileCache = new Map<
  string,
  { expiresAt: number; response: LawyerProfileApiResponse }
>();

export function getCachedLawyerProfile(slug: string): LawyerProfileApiResponse | null {
  const entry = lawyerProfileCache.get(slug);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    lawyerProfileCache.delete(slug);
    return null;
  }
  return entry.response;
}

export function setCachedLawyerProfile(
  slug: string,
  response: LawyerProfileApiResponse
): void {
  if (lawyerProfileCache.size >= 100) {
    const firstKey = lawyerProfileCache.keys().next().value;
    if (firstKey) lawyerProfileCache.delete(firstKey);
  }
  lawyerProfileCache.set(slug, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    response,
  });
}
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
  lawyerProfileCache.clear();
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
