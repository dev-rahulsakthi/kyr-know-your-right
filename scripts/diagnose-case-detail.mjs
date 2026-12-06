const BASE = "https://webapi.ecourtsindia.com";
const cnr = (process.argv[2] || "").trim().toUpperCase();
const apiKey = process.env.ECOURTS_API_KEY?.trim() || "";

console.log(`key present: ${apiKey ? "yes" : "no"}`);

if (!apiKey) {
  console.error("ECOURTS_API_KEY is missing.");
  process.exit(1);
}
if (!/^[A-Z]{4}[0-9]{12}$/.test(cnr)) {
  console.error("Usage: node --env-file=.env scripts/diagnose-case-detail.mjs <16-char-CNR>");
  process.exit(1);
}

const SUMMARY_FIELDS = [
  "filingNumber",
  "registrationNumber",
  "firstHearingDate",
  "nextHearingDate",
  "lastHearingDate",
  "decisionDate",
  "judges",
  "petitioners",
  "respondents",
  "petitionerAdvocates",
  "respondentAdvocates",
  "firDetails",
  "actsAndSections",
  "provisions",
  "historyOfCaseHearings",
  "interimOrders",
  "judgmentOrders",
  "interlocutoryApplications",
  "notices",
  "processes",
  "taggedMatters",
  "linkCases",
  "earlierCourtDetails",
  "filedDocuments",
  "caveatDetails",
  "caseAiAnalysis",
];

function describeShape(val) {
  if (val === undefined || val === null) return "absent";
  if (Array.isArray(val)) return `present (array, length=${val.length})`;
  if (typeof val === "string") return `present (string, length=${val.length})`;
  if (typeof val === "object") {
    const keys = Object.keys(val);
    return `present (object, keys=${keys.length})`;
  }
  return `present (${typeof val})`;
}

function isNonEmpty(val) {
  if (val === undefined || val === null) return false;
  if (Array.isArray(val)) return val.length > 0;
  if (typeof val === "string") return val.trim().length > 0;
  if (typeof val === "object") return Object.keys(val).length > 0;
  return true;
}

const res = await fetch(`${BASE}/api/partner/case/${encodeURIComponent(cnr)}`, {
  method: "GET",
  headers: {
    Authorization: `Bearer ${apiKey}`,
    Accept: "application/json",
  },
  signal: AbortSignal.timeout(30_000),
});

console.log(`HTTP status: ${res.status}`);
const json = await res.json();
const data = json?.data || {};
const ccd = data?.courtCaseData || {};

console.log("\n=== data top-level fields ===");
for (const k of Object.keys(data)) {
  console.log(`  data.${k}: ${describeShape(data[k])}`);
}

console.log("\n=== courtCaseData fields ===");
for (const k of Object.keys(ccd)) {
  console.log(`  courtCaseData.${k}: ${describeShape(ccd[k])}`);
}

if (data.entityInfo && typeof data.entityInfo === "object") {
  console.log("\n=== entityInfo fields ===");
  for (const k of Object.keys(data.entityInfo)) {
    console.log(`  entityInfo.${k}: ${describeShape(data.entityInfo[k])}`);
  }
}

console.log("\n=== Summary of requested fields (present & non-empty) ===");
const nonEmpty = [];
const emptyOrAbsent = [];
for (const field of SUMMARY_FIELDS) {
  const val = field === "caseAiAnalysis" ? data.caseAiAnalysis : ccd[field];
  if (isNonEmpty(val)) {
    nonEmpty.push(`${field}: ${describeShape(val)}`);
  } else {
    emptyOrAbsent.push(`${field}: ${describeShape(val)}`);
  }
}
console.log("Non-empty:", nonEmpty.length);
for (const line of nonEmpty) console.log(`  + ${line}`);
console.log("Empty/absent:", emptyOrAbsent.length);
for (const line of emptyOrAbsent) console.log(`  - ${line}`);
