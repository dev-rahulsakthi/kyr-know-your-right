const BASE = "https://webapi.ecourtsindia.com";
const TIMEOUT_MS = 60_000;

const searchName = (process.argv[2] || "Ramesh Kumar").trim();
const apiKey = process.env.ECOURTS_API_KEY?.trim() || "";

console.log(`key present: ${apiKey ? "yes" : "no"}`);

if (!apiKey) {
  console.log("Conclusion: ECOURTS_API_KEY is missing from environment.");
  process.exit(1);
}

const summary = [];
let mhStateCode = "";

async function runStage(stageNum, label, pathAndQuery, useAuth) {
  const start = Date.now();
  let status = 0;
  let upstreamCode = "-";
  let upstreamMsg = "-";
  let resultCount = "-";
  let ok = false;

  try {
    const headers = { Accept: "application/json" };
    if (useAuth) {
      headers.Authorization = `Bearer ${apiKey}`;
    }
    const res = await fetch(`${BASE}${pathAndQuery}`, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    status = res.status;
    const rawText = await res.text();
    let json = null;
    try {
      json = JSON.parse(rawText);
    } catch {
      json = null;
    }

    if (stageNum === 1 && (res.ok || status === 401)) {
      ok = true;
      resultCount = res.ok ? "reachable (200)" : "reachable (401 auth required)";
    } else if (res.ok && json) {
      ok = true;
      if (stageNum === 1) {
        const count = Array.isArray(json.data)
          ? json.data.length
          : Object.keys(json.data || json || {}).length;
        resultCount = `${count} enum(s)`;
      } else if (stageNum === 2) {
        const opts = json.groups?.[0]?.options || [];
        mhStateCode = opts[0]?.value || "";
        resultCount = `${opts.length} option(s) (${mhStateCode || "none"})`;
      } else {
        const hits = json.data?.totalHits ?? json.data?.results?.length ?? 0;
        const rows = json.data?.results?.length ?? 0;
        resultCount = `${rows} rows (totalHits: ${hits})`;
      }
    } else {
      upstreamCode = String(
        json?.error?.code || json?.code || `HTTP_${status}`
      );
      const rawMsg = String(
        json?.error?.message || json?.message || json?.error || rawText.slice(0, 120)
      );
      upstreamMsg = rawMsg.split(searchName).join("<NAME>");
    }
  } catch (err) {
    const isTimeout =
      err instanceof Error &&
      (err.name === "TimeoutError" || err.name === "AbortError");
    upstreamCode = isTimeout ? "TIMEOUT_60S" : "NETWORK_ERROR";
    upstreamMsg = (err instanceof Error ? err.message : String(err))
      .split(searchName)
      .join("<NAME>");
  }

  const elapsedMs = Date.now() - start;
  const row = {
    stage: stageNum,
    label,
    status: status || "ERR",
    upstreamCode,
    upstreamMsg: upstreamMsg.slice(0, 60),
    elapsedMs,
    resultCount,
    ok,
  };
  summary.push(row);
  console.log(
    `[${stageNum}] ${label} -> status=${row.status} code=${row.upstreamCode} elapsed=${row.elapsedMs}ms count=${row.resultCount}${!ok ? ` msg=${row.upstreamMsg}` : ""}`
  );
  return ok;
}

const stages = [
  [1, "GET /api/partner/enums?types=caseStatus", "/api/partner/enums?types=caseStatus", false],
  [2, "GET /api/partner/v2/facets/search (maharashtra)", "/api/partner/v2/facets/search?q=maharashtra&field=stateCode", true],
  [3, "GET /api/partner/v2/search (litigants=<NAME>, pageSize=1)", `/api/partner/v2/search?litigants=${encodeURIComponent(searchName)}&pageSize=1`, true],
  [4, "GET /api/partner/v2/search (+stateCodes)", () => `/api/partner/v2/search?litigants=${encodeURIComponent(searchName)}&stateCodes=${encodeURIComponent(mhStateCode)}&pageSize=1`, true],
  [5, "GET /api/partner/v2/search (+nameMatchMode=fuzzy)", () => `/api/partner/v2/search?litigants=${encodeURIComponent(searchName)}&stateCodes=${encodeURIComponent(mhStateCode)}&nameMatchMode=fuzzy&pageSize=1`, true],
  [6, "GET /api/partner/v2/search (+sortBy=filingDate desc)", () => `/api/partner/v2/search?litigants=${encodeURIComponent(searchName)}&stateCodes=${encodeURIComponent(mhStateCode)}&nameMatchMode=fuzzy&sortBy=${encodeURIComponent("filingDate desc")}&pageSize=1`, true],
  [7, "GET /api/partner/v2/search (+pageSize=100)", () => `/api/partner/v2/search?litigants=${encodeURIComponent(searchName)}&stateCodes=${encodeURIComponent(mhStateCode)}&nameMatchMode=fuzzy&sortBy=${encodeURIComponent("filingDate desc")}&pageSize=100`, true],
];

let failedRow = null;
for (const [num, label, pathOrFn, useAuth] of stages) {
  const path = typeof pathOrFn === "function" ? pathOrFn() : pathOrFn;
  if (num >= 4 && !mhStateCode) {
    failedRow = { stage: num, label, upstreamCode: "MISSING_STATE_CODE", upstreamMsg: "Stage 2 did not return Maharashtra stateCode" };
    break;
  }
  const ok = await runStage(num, label, path, useAuth);
  if (!ok) {
    failedRow = summary[summary.length - 1];
    break;
  }
}

console.log("\n=== SUMMARY TABLE ===");
console.table(
  summary.map((r) => ({
    Stage: r.stage,
    Endpoint: r.label,
    Status: r.status,
    Code: r.upstreamCode,
    ElapsedMs: r.elapsedMs,
    Result: r.resultCount,
  }))
);

if (failedRow) {
  console.log(
    `Conclusion: First failure at stage ${failedRow.stage} (${failedRow.label}) — ${failedRow.upstreamCode}: ${failedRow.upstreamMsg}`
  );
  process.exit(1);
} else {
  console.log("Conclusion: All 7 stages succeeded.");
}
