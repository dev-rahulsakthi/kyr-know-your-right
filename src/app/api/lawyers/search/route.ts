import { NextResponse } from "next/server";
import {
  buildEcourtsLawyerDirectoryUrl,
  checkLawyerRateLimit,
  clearLawyerCache,
  getCachedLawyerSearch,
  logEcourtsLawyerStartupStatus,
  resolveIndianState,
  setCachedLawyerSearch,
  splitLawyerResultsByCourt,
  type LawyerSearchResponse,
} from "@/lib/lawyers";

const ECOURTS_PARTNER_SEARCH_URL = "https://webapi.ecourtsindia.com/api/partner/v2/search";
const REQUEST_TIMEOUT_MS = 12_000;

logEcourtsLawyerStartupStatus();

function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim() || "unknown";
  return req.headers.get("x-real-ip")?.trim() || "local";
}

export async function DELETE() {
  clearLawyerCache();
  return NextResponse.json({ cleared: true });
}

export async function POST(req: Request) {
  const clientIp = getClientIp(req);
  if (!checkLawyerRateLimit(clientIp)) {
    return NextResponse.json(
      {
        mode: "deep_link",
        deepLinkUrl: buildEcourtsLawyerDirectoryUrl(),
        lawyers: [],
        reason: "rate_limited",
        error: "Too many search requests. Please wait a minute or use the directory link.",
      } satisfies LawyerSearchResponse,
      { status: 429 }
    );
  }

  let body: {
    problem?: string;
    location?: string;
    stateCode?: string;
    courtLevel?: string;
  } = {};

  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json(
      {
        mode: "deep_link",
        deepLinkUrl: buildEcourtsLawyerDirectoryUrl(),
        lawyers: [],
        reason: "upstream",
        error: "Invalid request payload.",
      } satisfies LawyerSearchResponse,
      { status: 400 }
    );
  }

  const resolvedState =
    (body.stateCode ? resolveIndianState(body.stateCode) : null) ||
    (body.location ? resolveIndianState(body.location) : null);

  const stateCode = resolvedState?.code;
  const stateName = resolvedState?.name;
  const deepLinkUrl = buildEcourtsLawyerDirectoryUrl(stateCode);

  const apiKey = process.env.ECOURTS_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json({
      mode: "deep_link",
      stateCode,
      stateName,
      deepLinkUrl,
      lawyers: [],
      reason: "missing_key",
      error: "eCourtsIndia API key is not configured. Using direct directory link mode.",
    } satisfies LawyerSearchResponse);
  }

  const cacheKey = JSON.stringify({
    problem: (body.problem || "").trim().toLowerCase(),
    location: (body.location || "").trim().toLowerCase(),
    stateCode: stateCode || "",
    courtLevel: (body.courtLevel || "").trim().toLowerCase(),
  });

  const cached = getCachedLawyerSearch(cacheKey);
  if (cached) {
    return NextResponse.json(cached);
  }

  const searchTerms = [body.problem, body.location, body.courtLevel]
    .map((v) => (v || "").trim())
    .filter(Boolean)
    .join(" ");

  const params = new URLSearchParams();
  params.set("query", searchTerms || stateName || "advocate");
  if (stateCode) params.set("stateCodes", stateCode);
  params.set("pageSize", "30");

  try {
    const res = await fetch(`${ECOURTS_PARTNER_SEARCH_URL}?${params.toString()}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (res.status === 401 || res.status === 403) {
      return NextResponse.json({
        mode: "deep_link",
        stateCode,
        stateName,
        deepLinkUrl,
        lawyers: [],
        reason: "auth",
        error: `eCourtsIndia API authentication failed (${res.status}). Using direct directory link mode.`,
      } satisfies LawyerSearchResponse);
    }

    if (res.status === 429) {
      return NextResponse.json({
        mode: "deep_link",
        stateCode,
        stateName,
        deepLinkUrl,
        lawyers: [],
        reason: "rate_limited",
        error: "eCourtsIndia API rate limit reached (429). Using direct directory link mode.",
      } satisfies LawyerSearchResponse);
    }

    if (!res.ok) {
      return NextResponse.json({
        mode: "deep_link",
        stateCode,
        stateName,
        deepLinkUrl,
        lawyers: [],
        reason: "upstream",
        error: `eCourtsIndia API returned status ${res.status}. Using direct directory link mode.`,
      } satisfies LawyerSearchResponse);
    }

    const raw = (await res.json()) as unknown;
    const { lawyers, otherCourtLawyers } = splitLawyerResultsByCourt(
      raw,
      stateCode,
      body.location
    );

    if (lawyers.length === 0 && otherCourtLawyers.length === 0) {
      return NextResponse.json({
        mode: "api",
        stateCode,
        stateName,
        deepLinkUrl,
        lawyers: [],
        otherCourtLawyers: [],
        reason: "empty",
        error: "No matching lawyer records were returned for these filters.",
      } satisfies LawyerSearchResponse);
    }

    const result: LawyerSearchResponse = {
      mode: "api",
      stateCode,
      stateName,
      deepLinkUrl,
      lawyers,
      otherCourtLawyers,
    };
    setCachedLawyerSearch(cacheKey, result);
    return NextResponse.json(result);
  } catch (err) {
    const isTimeout =
      err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");

    return NextResponse.json({
      mode: "deep_link",
      stateCode,
      stateName,
      deepLinkUrl,
      lawyers: [],
      reason: isTimeout ? "timeout" : "upstream",
      error: isTimeout
        ? "eCourtsIndia API request timed out. Using direct directory link mode."
        : "Could not reach eCourtsIndia API. Using direct directory link mode.",
    } satisfies LawyerSearchResponse);
  }
}
