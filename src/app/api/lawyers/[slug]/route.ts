import { NextResponse } from "next/server";
import {
  buildEcourtsLawyerProfileUrl,
  checkLawyerRateLimit,
  getCachedLawyerProfile,
  lawyerSlugToSearchName,
  logEcourtsLawyerStartupStatus,
  parseLawyerProfileFromApi,
  setCachedLawyerProfile,
  type LawyerProfileApiResponse,
} from "@/lib/lawyers";

const ECOURTS_PARTNER_SEARCH_URL = "https://webapi.ecourtsindia.com/api/partner/v2/search";
const REQUEST_TIMEOUT_MS = 12_000;

logEcourtsLawyerStartupStatus();

function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim() || "unknown";
  return req.headers.get("x-real-ip")?.trim() || "local";
}

export async function GET(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const cleanSlug = (slug || "").trim();
  const ecourtsUrl = buildEcourtsLawyerProfileUrl(cleanSlug);

  if (!cleanSlug) {
    return NextResponse.json(
      {
        ok: false,
        ecourtsUrl,
        reason: "not_found",
        error: "Invalid lawyer profile identifier.",
      } satisfies LawyerProfileApiResponse,
      { status: 400 }
    );
  }

  const clientIp = getClientIp(req);
  if (!checkLawyerRateLimit(clientIp)) {
    return NextResponse.json(
      {
        ok: false,
        ecourtsUrl,
        reason: "rate_limited",
        error: "Too many requests. Please wait a minute and try again.",
      } satisfies LawyerProfileApiResponse,
      { status: 429 }
    );
  }

  const url = new URL(req.url);
  const queryName = (url.searchParams.get("name") || "").trim();
  const searchName = queryName || lawyerSlugToSearchName(cleanSlug);

  const cacheKey = `${cleanSlug.toLowerCase()}::${searchName.toLowerCase()}`;
  const cached = getCachedLawyerProfile(cacheKey);
  if (cached) {
    return NextResponse.json(cached);
  }

  const apiKey = process.env.ECOURTS_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        ok: false,
        ecourtsUrl,
        reason: "missing_key",
        error: "eCourtsIndia API key is not configured on this server.",
      } satisfies LawyerProfileApiResponse,
      { status: 503 }
    );
  }

  const params = new URLSearchParams();
  params.set("advocates", searchName);
  params.set("pageSize", "50");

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
      return NextResponse.json(
        {
          ok: false,
          ecourtsUrl,
          reason: "auth",
          error: `eCourtsIndia API authentication failed (${res.status}).`,
        } satisfies LawyerProfileApiResponse,
        { status: res.status }
      );
    }

    if (res.status === 429) {
      return NextResponse.json(
        {
          ok: false,
          ecourtsUrl,
          reason: "rate_limited",
          error: "eCourtsIndia API rate limit reached (429). Please try again shortly.",
        } satisfies LawyerProfileApiResponse,
        { status: 429 }
      );
    }

    if (!res.ok) {
      return NextResponse.json(
        {
          ok: false,
          ecourtsUrl,
          reason: "upstream",
          error: `eCourtsIndia API returned status ${res.status}.`,
        } satisfies LawyerProfileApiResponse,
        { status: 502 }
      );
    }

    const raw = (await res.json()) as unknown;
    const profile = parseLawyerProfileFromApi(raw, cleanSlug, searchName);

    if (!profile) {
      return NextResponse.json(
        {
          ok: false,
          ecourtsUrl,
          reason: "not_found",
          error: "No public court records were found for this advocate.",
        } satisfies LawyerProfileApiResponse,
        { status: 404 }
      );
    }

    const payload: LawyerProfileApiResponse = {
      ok: true,
      profile,
      ecourtsUrl,
    };
    setCachedLawyerProfile(cacheKey, payload);
    return NextResponse.json(payload);
  } catch (err) {
    const isTimeout =
      err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    return NextResponse.json(
      {
        ok: false,
        ecourtsUrl,
        reason: isTimeout ? "timeout" : "upstream",
        error: isTimeout
          ? "The eCourtsIndia API request timed out."
          : "Could not reach the eCourtsIndia API.",
      } satisfies LawyerProfileApiResponse,
      { status: isTimeout ? 504 : 502 }
    );
  }
}
