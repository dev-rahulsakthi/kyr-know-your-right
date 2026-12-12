import { NextRequest, NextResponse } from "next/server";
import { lawyerRequestSchema, parseBody, type LawyerRequest } from "../../../lib/api-schemas";
import { EcourtsApiError, fetchCaseByCnr } from "../../../lib/ecourts";
import { generateAnswer } from "../../../lib/llm";
import { callEcourtsToolData, isEcourtsMcpEnabled, MAX_DATA_CALL_TIMEOUT_MS } from "../../../lib/ecourts-mcp/client";
import {
  ADVOCATE_PAGES,
  ADVOCATE_SAMPLE_YEARS,
  MAX_PLACE_CHARS,
  aggregateAdvocates,
  buildAdvocateSearchArgs,
  hasIndicScript,
  romanizePlace,
  parseComplexes,
  parseDistrictMatches,
  placeAlias,
  type DistrictMatch,
  type SearchCaseRow,
} from "../../../lib/lawyer-finder";

/**
 * Find a lawyer: fixed eCourts lookups in a fixed order (no model decides
 * what to call). Every lookup here is free except the case search, which is
 * cached for a day. The log records the action, timing and outcome only,
 * never what the user typed.
 */

const MAX_COMPLEXES = 5;

type Body<A extends LawyerRequest["action"]> = Extract<LawyerRequest, { action: A }>;

function log(action: string, startedAt: number, outcome: string) {
  console.info(JSON.stringify({ lawyer: action, outcome, ms: Date.now() - startedAt }));
}

async function complexesFor(stateCode: string, districtCode: string, label: string): Promise<string[]> {
  const data = await callEcourtsToolData("get_complexes", { state: stateCode, districtCode }, { cache: true });
  return parseComplexes(data, label).slice(0, MAX_COMPLEXES);
}

async function districtMatches(q: string): Promise<DistrictMatch[]> {
  if (!q.trim()) return [];
  const lookup = async (name: string) =>
    parseDistrictMatches(
      await callEcourtsToolData(
        "find_filter_values",
        { q: name, field: "districtCode", limit: 5 },
        { cache: true }
      )
    );
  const matches = await lookup(q.trim());
  const alias = matches.length ? "" : placeAlias(q);
  return alias ? lookup(alias) : matches;
}

const PLACE_SYSTEM =
  "Write the given Indian district or city name in English letters, the way it is usually spelled in English (for example: पुणे → Pune, கோயம்புத்தூர் → Coimbatore). Reply with the name only, nothing else. If it is not a place name, reply NONE.";

/** The usual English spelling of a place name, from the AI; "" when unavailable. */
async function englishPlaceName(place: string): Promise<string> {
  try {
    const res = await generateAnswer({
      system: PLACE_SYSTEM,
      context: "",
      question: place,
      lang: "en-IN",
      maxOutputTokens: 30,
    });
    if (res.provider === "local") return "";
    const name = res.text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim().split("\n")[0].replace(/[^A-Za-z\s-]/g, "").trim();
    return name && name.toUpperCase() !== "NONE" && name.length <= MAX_PLACE_CHARS ? name : "";
  } catch {
    return "";
  }
}

async function handlePlace(body: Body<"place">) {
  const place = body.place;
  if (!place || place.length > MAX_PLACE_CHARS) {
    return NextResponse.json({ error: "Please name your district." }, { status: 400 });
  }
  let matches = await districtMatches(place);
  // The catalog knows English spellings only: "पुणे" → "pune", then ask the AI.
  if (!matches.length && hasIndicScript(place)) {
    matches = await districtMatches(romanizePlace(place));
    if (!matches.length) {
      const english = await englishPlaceName(place);
      if (english) matches = await districtMatches(english);
    }
  }
  const first = matches[0];
  const complexes = first ? await complexesFor(first.stateCode, first.districtCode, first.label) : [];
  return NextResponse.json({ available: true, matches, complexes });
}

async function handleCourts(body: Body<"courts">) {
  if (!body.stateCode || !body.districtCode) {
    return NextResponse.json({ error: "Unknown district." }, { status: 400 });
  }
  const complexes = await complexesFor(body.stateCode, body.districtCode, body.label);
  return NextResponse.json({ available: true, complexes });
}

async function handleCase(body: Body<"case">) {
  const record = await fetchCaseByCnr(body.cnr);
  return NextResponse.json({
    case: {
      cnr: record.cnr,
      court: record.court,
      caseType: record.case_type,
      status: record.status,
      isDisposed: record.is_disposed,
      nextHearing: record.next_hearing,
      petitioners: record.petitioners,
      respondents: record.respondents,
      petitionerAdvocates: record.petitioner_advocates ?? [],
      respondentAdvocates: record.respondent_advocates ?? [],
      judges: record.judges ?? [],
    },
  });
}

async function handleAdvocates(body: Body<"advocates">) {
  if (!body.stateCode || !body.districtCode) {
    return NextResponse.json({ error: "Unknown district." }, { status: 400 });
  }
  const year = new Date().getFullYear();
  const args = buildAdvocateSearchArgs(body.caseType, body.stateCode, body.districtCode, year);
  if (!args) {
    return NextResponse.json({ available: true, searched: false, advocates: [], casesScanned: 0, topCourt: "" });
  }
  // Pages are read at once; a page that fails is skipped, all failing is an error.
  const pages = await Promise.allSettled(
    Array.from({ length: ADVOCATE_PAGES }, (_, i) =>
      callEcourtsToolData(
        "search_cases",
        buildAdvocateSearchArgs(body.caseType, body.stateCode, body.districtCode, year, i + 1)!,
        { timeoutMs: MAX_DATA_CALL_TIMEOUT_MS, cache: true }
      )
    )
  );
  const ok = pages.filter((p): p is PromiseFulfilledResult<unknown> => p.status === "fulfilled");
  if (!ok.length) throw (pages[0] as PromiseRejectedResult).reason;
  const rows: SearchCaseRow[] = ok.flatMap((p) => {
    const results = (p.value as { data?: { results?: unknown } })?.data?.results;
    return Array.isArray(results) ? (results as SearchCaseRow[]) : [];
  });
  const { advocates, casesScanned, topCourt } = aggregateAdvocates(rows);
  return NextResponse.json({
    available: true,
    searched: true,
    advocates,
    casesScanned,
    topCourt,
    sinceYear: year - (ADVOCATE_SAMPLE_YEARS - 1),
  });
}

export async function POST(req: NextRequest) {
  const raw: unknown = await req.json().catch(() => undefined);
  if (raw === undefined) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const body = parseBody(lawyerRequestSchema, raw);
  if (!body) return NextResponse.json({ error: "Unknown action." }, { status: 400 });

  const startedAt = Date.now();
  // Live court lookups need the eCourts key; the screen still works without
  // them (legal aid, helplines, the checklist).
  if (body.action !== "case" && !isEcourtsMcpEnabled()) {
    log(body.action, startedAt, "unavailable");
    return NextResponse.json({ available: false });
  }
  try {
    const res =
      body.action === "place"
        ? await handlePlace(body)
        : body.action === "courts"
        ? await handleCourts(body)
        : body.action === "case"
        ? await handleCase(body)
        : await handleAdvocates(body);
    log(body.action, startedAt, res.ok ? "ok" : `http_${res.status}`);
    return res;
  } catch (err) {
    if (err instanceof EcourtsApiError) {
      log(body.action, startedAt, `ecourts_${err.status}`);
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const timeout = /timeout/i.test(String((err as Error)?.message));
    log(body.action, startedAt, timeout ? "timeout" : "error");
    return NextResponse.json(
      { error: timeout ? "The court records took too long to answer." : "Court records are not reachable right now." },
      { status: timeout ? 504 : 502 }
    );
  }
}
