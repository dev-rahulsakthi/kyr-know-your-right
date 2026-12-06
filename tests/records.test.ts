import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { UI_STRINGS } from "../src/lib/i18n";
import { TOPIC_CHIPS_BY_LANG } from "../src/lib/topic-chips";
import {
  RECORDS_ERROR_MESSAGES,
  RECORDS_PAGE_COPY,
} from "../src/lib/records-i18n";
import { LANGUAGES } from "../src/lib/types";
import {
  MAX_RESULTS,
  RecordsApiError,
  buildSearchQueryParams,
  checkRecordsRateLimit,
  clearRecordsSearchCache,
  mapUpstreamError,
  mapV2PageToCards,
  parseFacetsCatalog,
  searchRecordsV2All,
  validateRecordsSearchInput,
} from "../src/lib/records-search";
import {
  DEFAULT_ROWS_PER_PAGE,
  ROWS_PER_PAGE_OPTIONS,
  buildResultsSummary,
  buildSafeResultsAiPrompt,
  buildCaseExplainPayloadJson,
  computeCaseDurationDays,
  computePageForFirstVisibleItem,
  formatHumanDate,
  formatPaginationRangeText,
  formatPartiesSummary,
  isPastDate,
  isRecentFiling,
  mapHearingHistory,
  normalizeRawCaseType,
  sanitizeCaseForAi,
} from "../src/lib/records-format";
import {
  fetchCaseProvisions,
  normalizeCaseDetailResponse,
  refreshCaseByCnr,
} from "../src/lib/ecourts";
import { lookupGlossaryMeaning } from "../src/lib/legal-glossary";

test("Check my records copy, error messages & topic labels exist in all 5 languages", () => {
  for (const lang of LANGUAGES) {
    const ui = UI_STRINGS[lang.code];
    assert.ok(ui.checkMyRecords.trim().length > 0);
    assert.ok(ui.topics.records.trim().length > 0);
    const copy = RECORDS_PAGE_COPY[lang.code];
    assert.ok(copy.findMyCasesBtn.trim().length > 0);
    assert.ok(copy.consentLabel.trim().length > 0);
    assert.ok(copy.singleCaveat.trim().length > 0);
    const errMap = RECORDS_ERROR_MESSAGES[lang.code];
    assert.ok(errMap.CONFIG_MISSING.length > 0);
    assert.ok(errMap.UPSTREAM_TIMEOUT.length > 0);
    assert.ok(errMap.UPSTREAM_NETWORK.length > 0);
  }
});

test("Topic 'records' has all 4 starter chips in all 5 languages", () => {
  for (const lang of LANGUAGES) {
    assert.equal(TOPIC_CHIPS_BY_LANG.records[lang.code].length, 4);
  }
});

test("validateRecordsSearchInput enforces name >= 3 chars and consent", () => {
  assert.throws(
    () => validateRecordsSearchInput({ name: "ab", consent: true }),
    (err: unknown) =>
      err instanceof RecordsApiError && err.errorType === "VALIDATION"
  );
  assert.throws(
    () => validateRecordsSearchInput({ name: "Ramesh Kumar", consent: false }),
    (err: unknown) =>
      err instanceof RecordsApiError && err.errorType === "VALIDATION"
  );
  const valid = validateRecordsSearchInput({
    name: "  Ramesh Kumar  ",
    stateCode: "MH",
    districtCode: "25",
    role: "respondent",
    status: "pending",
    matchMode: "fuzzy",
    consent: true,
  });
  assert.equal(valid.name, "Ramesh Kumar");
  assert.equal(valid.stateCode, "MH");
  assert.equal(valid.districtCode, "25");
});

test("buildSearchQueryParams sends repeated array keys and documented values", () => {
  const qs = buildSearchQueryParams(
    {
      name: "Ramesh Kumar",
      stateCode: "MH",
      districtCode: "25",
      role: "any",
      status: "pending",
      matchMode: "exact",
    },
    1,
    100
  );
  assert.equal(qs.get("litigants"), "Ramesh Kumar");
  assert.equal(qs.get("nameMatchMode"), "all");
  assert.deepEqual(qs.getAll("courtLevels"), ["DC", "HC"]);
  assert.equal(qs.get("stateCodes"), "MH");
  assert.equal(qs.get("districtCodes"), "25");
  assert.equal(qs.get("caseStatuses"), "PENDING");
  assert.equal(qs.get("sortBy"), "filingDate desc");
  assert.equal(qs.get("page"), "1");
  assert.equal(qs.get("pageSize"), "100");
});

test("checkRecordsRateLimit allows 5 searches per 10 minutes then blocks", () => {
  const ipHash = `test-ip-${Date.now()}`;
  for (let i = 0; i < 5; i++) {
    assert.equal(checkRecordsRateLimit(ipHash, 5, 600_000), true);
  }
  assert.equal(checkRecordsRateLimit(ipHash, 5, 600_000), false);
});

test("parseFacetsCatalog maps states and districts using parents.stateCode", () => {
  const catalog = parseFacetsCatalog({
    facets: [
      { field: "stateCode", options: [{ value: "MH", label: "Maharashtra" }] },
      {
        field: "districtCode",
        options: [
          {
            value: "25",
            label: "Pune",
            key: "MH/25",
            parents: { stateCode: "MH" },
          },
        ],
      },
    ],
  });
  assert.equal(catalog.states.length, 1);
  assert.equal(catalog.districtsByState.MH?.[0].key, "MH/25");
});

test("Contract test: mapV2PageToCards validates documented v2 response fields", () => {
  const fixture = {
    data: {
      results: [
        {
          cnr: "MHPU010045212024",
          caseType: "RFA",
          caseStatus: "PENDING",
          filingDate: "2024-01-15T00:00:00Z",
          nextHearingDate: "2026-12-20T00:00:00Z",
          petitioners: ["Ramesh Kumar"],
          respondents: ["State of Maharashtra"],
          actsAndSections: ["Code of Civil Procedure, 1908 - Section 9"],
          courtCode: "MHPU01",
          registrationNumber: "123/2024",
        },
      ],
      totalHits: 1,
      hasNextPage: false,
      facetMode: "counted",
      enumDescriptions: {
        enumLookup: {
          caseType: { RFA: "Regular First Appeal" },
          caseStatus: { PENDING: "Pending" },
          courtCode: { MHPU01: "District and Sessions Court, Pune" },
        },
      },
    },
  };

  const mapped = mapV2PageToCards(fixture, "petitioner");
  assert.equal(mapped.cards.length, 1);
  const c = mapped.cards[0];
  for (const field of [
    "cnr",
    "caseNumber",
    "petitioners",
    "respondents",
    "courtName",
    "courtLevel",
    "caseType",
    "status",
    "filingDate",
    "filingYear",
    "nextHearingDate",
    "actsAndSections",
  ] as const) {
    assert.ok(c[field] !== undefined, `Missing UI field: ${field}`);
  }
  assert.equal(c.courtName, "District and Sessions Court, Pune");
  assert.equal(c.caseType, "Regular First Appeal");
  assert.equal(c.matchedAs, "petitioner");
});

test("searchRecordsV2All loops 3 pages, dedupes by CNR, enforces 500 cap, and keeps partial results on error", async () => {
  clearRecordsSearchCache();
  process.env.ECOURTS_API_KEY = "test_key";

  // 1) 3 pages + duplicate CNR
  let calls = 0;
  const mockFetcher3Pages = (async () => {
    calls++;
    const items =
      calls === 1
        ? [
            { cnr: "MHPU010000012024", caseStatus: "PENDING" },
            { cnr: "MHPU010000022024", caseStatus: "DISPOSED" },
          ]
        : calls === 2
        ? [
            { cnr: "MHPU010000022024", caseStatus: "DISPOSED" },
            { cnr: "MHPU010000032024", caseStatus: "PENDING" },
          ]
        : [{ cnr: "MHPU010000042024", caseStatus: "PENDING" }];
    return new Response(
      JSON.stringify({ data: { results: items, hasNextPage: calls < 3 } }),
      { status: 200 }
    );
  }) as unknown as typeof fetch;

  const res3 = await searchRecordsV2All(
    { name: "Ramesh ThreePage", consent: true },
    `ip-3page-${Date.now()}`,
    { fetcher: mockFetcher3Pages }
  );
  assert.equal(calls, 3);
  assert.equal(res3.totalHits, 4);

  // 2) 500 cap
  assert.equal(MAX_RESULTS, 500);
  let capPage = 0;
  const mockCapFetcher = (async () => {
    capPage++;
    const batch = Array.from({ length: 100 }, (_, i) => ({
      cnr: `MHPU01${String((capPage - 1) * 100 + i).padStart(6, "0")}2024`,
      caseStatus: "PENDING",
    }));
    return new Response(
      JSON.stringify({ data: { results: batch, hasNextPage: true } }),
      { status: 200 }
    );
  }) as unknown as typeof fetch;

  const resCap = await searchRecordsV2All(
    { name: "Ramesh CapTest", consent: true },
    `ip-cap-${Date.now()}`,
    { fetcher: mockCapFetcher }
  );
  assert.equal(capPage, 5);
  assert.equal(resCap.results.length, 500);
  assert.equal(resCap.truncated, true);

  // 3) Partial results kept on page-2 failure
  let pCalls = 0;
  const mockPartialErr = (async () => {
    pCalls++;
    if (pCalls === 1) {
      return new Response(
        JSON.stringify({
          data: {
            results: [{ cnr: "MHPU010000992024", caseStatus: "PENDING" }],
            hasNextPage: true,
          },
        }),
        { status: 200 }
      );
    }
    return new Response(
      JSON.stringify({ error: { code: "BAD_PARAM", message: "Bad param" } }),
      { status: 400 }
    );
  }) as unknown as typeof fetch;

  await assert.rejects(
    () =>
      searchRecordsV2All(
        { name: "Ramesh Partial", consent: true },
        `ip-partial-${Date.now()}`,
        { fetcher: mockPartialErr }
      ),
    (err: unknown) =>
      err instanceof RecordsApiError &&
      err.errorType === "UPSTREAM_BAD_REQUEST" &&
      err.partialResults?.length === 1
  );
});

test("mapUpstreamError maps all typed errors accurately", () => {
  assert.equal(mapUpstreamError(401).errorType, "UPSTREAM_AUTH");
  assert.equal(mapUpstreamError(402).errorType, "UPSTREAM_CREDITS");
  assert.equal(mapUpstreamError(429).errorType, "UPSTREAM_RATE_LIMIT");
  assert.equal(
    mapUpstreamError(422, '{"error":{"code":"BAD","message":"Invalid"}}')
      .errorType,
    "UPSTREAM_BAD_REQUEST"
  );
  assert.equal(mapUpstreamError(500).errorType, "UPSTREAM_SERVER");
});

test("Integration test against local fake HTTP upstream server (200, 400, 401, 402, 429, 500, 503, bad JSON, empty, timeout, reset)", async () => {
  process.env.ECOURTS_API_KEY = "test_key";
  type ServerMode =
    | "200"
    | "empty"
    | "400"
    | "401"
    | "402"
    | "429"
    | "500"
    | "503"
    | "badjson"
    | "slow"
    | "reset";
  let mode: ServerMode = "200";

  const server = http.createServer((req, res) => {
    if (mode === "reset") {
      req.socket.destroy();
      return;
    }
    if (mode === "slow") {
      setTimeout(() => {
        if (!res.writableEnded) {
          res.writeHead(200);
          res.end("{}");
        }
      }, 1500);
      return;
    }
    if (mode === "badjson") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end("{not-valid-json");
      return;
    }
    if (mode === "empty") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ data: { results: [], hasNextPage: false } }));
      return;
    }
    if (mode === "200") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          data: {
            results: [{ cnr: "MHPU010011222024", caseStatus: "PENDING" }],
            hasNextPage: false,
          },
        })
      );
      return;
    }
    const statusMap: Record<string, number> = {
      "400": 400,
      "401": 401,
      "402": 402,
      "429": 429,
      "500": 500,
      "503": 503,
    };
    const st = statusMap[mode] || 500;
    res.writeHead(st, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({ error: { code: `CODE_${st}`, message: `Err ${st}` } })
    );
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as { port: number };
  const fakeFetch: typeof fetch = (input, init) => {
    const u = new URL(String(input));
    return fetch(`http://127.0.0.1:${addr.port}${u.pathname}${u.search}`, init);
  };

  try {
    const secretName = "FakeServerSecretName";
    const logged: string[] = [];
    const origInfo = console.info;
    console.info = (...a: unknown[]) => logged.push(a.join(" "));

    try {
      mode = "200";
      const okRes = await searchRecordsV2All(
        { name: secretName, consent: true },
        `fake-200-${Date.now()}`,
        { fetcher: fakeFetch }
      );
      assert.equal(okRes.totalHits, 1);

      mode = "empty";
      const emptyRes = await searchRecordsV2All(
        { name: `${secretName}2`, consent: true },
        `fake-empty-${Date.now()}`,
        { fetcher: fakeFetch }
      );
      assert.equal(emptyRes.totalHits, 0);

      const expectedErrs: Array<[ServerMode, string]> = [
        ["400", "UPSTREAM_BAD_REQUEST"],
        ["401", "UPSTREAM_AUTH"],
        ["402", "UPSTREAM_CREDITS"],
        ["429", "UPSTREAM_RATE_LIMIT"],
        ["500", "UPSTREAM_SERVER"],
        ["503", "UPSTREAM_SERVER"],
        ["badjson", "UPSTREAM_BAD_RESPONSE"],
        ["slow", "UPSTREAM_TIMEOUT"],
        ["reset", "UPSTREAM_NETWORK"],
      ];

      for (const [m, expectedType] of expectedErrs) {
        mode = m;
        clearRecordsSearchCache();
        await assert.rejects(
          () =>
            searchRecordsV2All(
              { name: secretName, consent: true },
              `fake-${m}-${Date.now()}`,
              { fetcher: fakeFetch, timeoutMs: 250 }
            ),
          (err: unknown) =>
            err instanceof RecordsApiError && err.errorType === expectedType
        );
      }

      assert.equal(
        logged.some((line) => line.includes(secretName)),
        false,
        "Searched name must never appear in logs"
      );
    } finally {
      console.info = origInfo;
    }
  } finally {
    server.close();
  }
});

test("RecordsPanel contains no redirects, window.open, router.push, Redirecting, or non-privacy target=_blank links", () => {
  const srcPath = path.resolve(
    process.cwd(),
    "src/components/RecordsPanel.tsx"
  );
  const code = fs.readFileSync(srcPath, "utf8");

  assert.equal(/window\.open/i.test(code), false, "Must not use window.open");
  assert.equal(/router\.push/i.test(code), false, "Must not use router.push");
  assert.equal(/Redirecting/i.test(code), false, "Must not contain Redirecting");

  const targetBlankMatches = [...code.matchAll(/target=["']_blank["']/g)];
  assert.equal(
    targetBlankMatches.length,
    1,
    "Only the single eCourtsIndia privacy link may have target=_blank"
  );
  assert.ok(
    code.includes('href="https://ecourtsindia.com/privacy"'),
    "Privacy link must point to https://ecourtsindia.com/privacy"
  );
});

test("formatHumanDate formats dates in human form across languages with Today/Tomorrow/in N days", () => {
  const now = new Date(2026, 11, 5); // 5 Dec 2026
  assert.match(
    formatHumanDate("2026-12-05", "en-IN", { now }),
    /5 Dec 2026 \(Today\)/
  );
  assert.match(
    formatHumanDate("2026-12-06", "en-IN", { now }),
    /6 Dec 2026 \(Tomorrow\)/
  );
  assert.match(
    formatHumanDate("2026-12-07", "en-IN", { now }),
    /7 Dec 2026 \(in 2 days\)/
  );
  assert.equal(
    formatHumanDate("2025-01-10", "en-IN", { now }).includes("Today"),
    false
  );
  assert.ok(formatHumanDate("2026-12-05", "hi-IN", { now }).includes("आज"));
  assert.ok(formatHumanDate("2026-12-05", "mr-IN", { now }).includes("आज"));
  assert.ok(formatHumanDate("2026-12-05", "ta-IN", { now }).includes("இன்று"));
  assert.ok(formatHumanDate("2026-12-05", "bn-IN", { now }).includes("আজ"));
});

test("mapHearingHistory maps businessOnDate, purposeOfListing, hearingDate newest-first with fallbacks", () => {
  const mapped = mapHearingHistory(
    [
      {
        business: "2026-11-01",
        purpose: "",
        date: "",
      },
      {
        business: "2026-12-04",
        purpose: "Arguments",
        date: "2026-12-07",
      },
    ],
    "en-IN",
    new Date(2026, 11, 5)
  );
  assert.equal(mapped.length, 2);
  assert.ok(mapped[0].heardOnLabel.includes("4 Dec 2026"));
  assert.equal(mapped[0].purposeLabel, "Arguments");
  assert.ok(mapped[0].nextDateLabel.includes("7 Dec 2026"));
  assert.equal(mapped[1].purposeLabel, "Not stated");
  assert.equal(mapped[1].nextDateLabel, "None");
});

test("buildResultsSummary computes counts and earliest upcoming hearing", () => {
  const now = new Date(2026, 11, 5);
  const summary = buildResultsSummary(
    [
      {
        cnr: "MHPU010000012024",
        caseNumber: "RCS 1/2024",
        petitioners: ["Alice"],
        respondents: ["Bob"],
        courtName: "District Court Pune",
        courtLevel: "District Court",
        caseType: "Regular Civil Suit",
        status: "Pending",
        filingDate: "2024-01-01",
        filingYear: "2024",
        nextHearingDate: "2026-12-10",
        decisionDate: "",
        actsAndSections: "",
        matchedAs: null,
      },
      {
        cnr: "MHPU010000022024",
        caseNumber: "RCS 2/2024",
        petitioners: ["Alice"],
        respondents: ["Carol"],
        courtName: "High Court Bombay",
        courtLevel: "High Court",
        caseType: "Writ Petition",
        status: "Disposed",
        filingDate: "2024-02-01",
        filingYear: "2024",
        nextHearingDate: "",
        decisionDate: "2025-05-01",
        actsAndSections: "",
        matchedAs: null,
      },
    ],
    "en-IN",
    now
  );
  assert.equal(summary.total, 2);
  assert.equal(summary.pending, 1);
  assert.equal(summary.disposed, 1);
  assert.ok(summary.summaryText.includes("We found 2 possible matches"));
  assert.ok(summary.summaryText.includes("District Court Pune"));
});

test("AI context builders never leak party names or CNRs", () => {
  const secretPetitioner = "SecretPetitionerXyz";
  const secretRespondent = "SecretRespondentAbc";
  const secretCnr = "MHPU019999882024";

  const summary = buildResultsSummary([], "en-IN");
  const prompt = buildSafeResultsAiPrompt(
    [
      {
        cnr: secretCnr,
        caseNumber: "RCS 9/2024",
        petitioners: [secretPetitioner],
        respondents: [secretRespondent],
        courtName: "District Court Pune",
        courtLevel: "District Court",
        caseType: "Regular Civil Suit",
        status: "Pending",
        filingDate: "2024-01-01",
        filingYear: "2024",
        nextHearingDate: "2026-12-10",
        decisionDate: "",
        actsAndSections: "CPC 9",
        matchedAs: null,
      },
    ],
    summary
  );

  assert.equal(prompt.includes(secretPetitioner), false);
  assert.equal(prompt.includes(secretRespondent), false);
  assert.equal(prompt.includes(secretCnr), false);

  const sanitized = sanitizeCaseForAi({
    cnr: secretCnr,
    court: "District Court Pune",
    case_type: "Regular Civil Suit",
    status: "Pending",
    stage: "Arguments",
    next_hearing: "2026-12-10",
    is_disposed: false,
    last_hearing: "2026-11-01",
    petitioners: [secretPetitioner],
    respondents: [secretRespondent],
    acts_and_sections: "CPC 9",
    provisions: [],
    last_order: "Adjourned",
    recent_hearings: [],
  });
  assert.equal(sanitized.cnr, "WITHHELD");
  assert.deepEqual(sanitized.petitioners, []);
  assert.deepEqual(sanitized.respondents, []);
});

test("lookupGlossaryMeaning returns general meaning for known terms", () => {
  assert.ok(lookupGlossaryMeaning("Arguments")?.startsWith("General meaning:"));
  assert.ok(
    lookupGlossaryMeaning("Criminal Miscellaneous")?.startsWith("General meaning:")
  );
});

test("normalizeCaseDetailResponse maps full case fixture, new empty case, and disposed case", () => {
  const fullJson = {
    data: {
      courtCaseData: {
        courtName: "District Court Pune",
        caseType: "Criminal Miscellaneous",
        caseCategory: "Criminal",
        caseStatus: "Pending",
        stage: "Arguments",
        filingNumber: "FIL/2026/101",
        filingDate: "2026-11-20",
        registrationNumber: "REG/2026/202",
        registrationDate: "2026-11-22",
        firstHearingDate: "2026-11-25",
        nextHearingDate: "2026-12-20",
        lastHearingDate: "2026-12-01",
        judges: ["Hon. A. B. Sharma"],
        petitioners: ["Ramesh Kumar"],
        respondents: ["State of Maharashtra"],
        petitionerAdvocates: ["Adv. S. Deshmukh"],
        respondentAdvocates: ["Public Prosecutor"],
        firDetails: {
          policeStation: "Shivajinagar PS",
          firNumber: "456",
          year: "2026",
        },
        actsAndSections: "BNS Section 303",
        provisions: [
          {
            actName: "Bharatiya Nyaya Sanhita, 2023",
            section: "303",
            title: "Theft",
            description: "Whoever commits theft...",
          },
        ],
        historyOfCaseHearings: [
          {
            businessOnDate: "2026-12-01",
            hearingDate: "2026-12-20",
            purposeOfListing: "Arguments",
          },
        ],
        interimOrders: [
          {
            orderNumber: "1",
            orderDate: "2026-11-26",
            orderDetails: "Notice issued to respondent",
          },
        ],
        judgmentOrders: [],
        interlocutoryApplications: [{ iaNumber: "IA 1/2026", status: "Pending" }],
        notices: [{ noticeType: "Summons", issueDate: "2026-11-23" }],
        processes: [],
        taggedMatters: [],
        linkCases: [],
        earlierCourtDetails: [],
        filedDocuments: [{ documentName: "Vakalatnama" }],
        caveatDetails: [],
      },
      entityInfo: {
        dateModified: "2026-12-02T10:00:00Z",
      },
    },
  };

  const full = normalizeCaseDetailResponse("MHPU010012342026", fullJson);
  assert.equal(full.cnr, "MHPU010012342026");
  assert.equal(full.category, "Criminal");
  assert.equal(full.filing_number, "FIL/2026/101");
  assert.equal(full.registration_number, "REG/2026/202");
  assert.deepEqual(full.judges, ["Hon. A. B. Sharma"]);
  assert.deepEqual(full.petitioner_advocates, ["Adv. S. Deshmukh"]);
  assert.deepEqual(full.respondent_advocates, ["Public Prosecutor"]);
  assert.equal(full.fir_details?.policeStation, "Shivajinagar PS");
  assert.equal(full.fir_details?.firNumber, "456");
  assert.equal(full.fir_details?.year, "2026");
  assert.equal(full.orders?.length, 1);
  assert.equal(full.other_sections?.interlocutoryApplications.length, 1);
  assert.equal(full.other_sections?.notices.length, 1);
  assert.equal(full.other_sections?.filedDocuments.length, 1);
  assert.equal(full.date_modified, "2026-12-02T10:00:00Z");

  // New case with empty arrays
  const emptyJson = {
    data: {
      courtCaseData: {
        courtName: "District Court Karnal",
        caseType: "Civil Suit",
        caseStatus: "Pending",
        filingDate: "2026-12-04",
        historyOfCaseHearings: [],
        interimOrders: [],
        judgmentOrders: [],
      },
    },
  };
  const empty = normalizeCaseDetailResponse("HRKR020042462026", emptyJson);
  assert.equal(empty.recent_hearings.length, 0);
  assert.equal(empty.orders?.length, 0);
  assert.equal(empty.fir_details, null);

  // Disposed case
  const disposedJson = {
    data: {
      courtCaseData: {
        courtName: "High Court of Bombay",
        caseType: "Writ Petition",
        caseStatus: "Disposed",
        decisionDate: "2026-10-15",
        filingDate: "2025-10-15",
      },
    },
  };
  const disposed = normalizeCaseDetailResponse("HCBM010009992025", disposedJson);
  assert.equal(disposed.is_disposed, true);
  assert.equal(disposed.raw_decision_date, "2026-10-15");
});

test("isPastDate, isRecentFiling, and computeCaseDurationDays handle stale and recent dates", () => {
  const now = new Date("2026-12-05T00:00:00");
  assert.equal(isPastDate("2026-12-04", now), true);
  assert.equal(isPastDate("2026-12-05", now), false);
  assert.equal(isPastDate("2026-12-10", now), false);
  assert.equal(isRecentFiling("2026-11-20", 30, now), true);
  assert.equal(isRecentFiling("2026-09-01", 30, now), false);
  assert.equal(computeCaseDurationDays("2026-11-25", "", now), 10);
  assert.equal(computeCaseDurationDays("2026-10-01", "2026-10-11", now), 10);
});

test("buildCaseExplainPayloadJson never exposes party, advocate, judge names or CNRs", () => {
  const c = normalizeCaseDetailResponse("HRKR020042462026", {
    data: {
      courtCaseData: {
        courtName: "District Court Karnal",
        caseType: "Criminal Miscellaneous",
        caseStatus: "Pending",
        stage: "Appearance",
        filingDate: "2026-11-20",
        nextHearingDate: "2026-12-10",
        judges: ["Hon. Justice Secret Judge"],
        petitioners: ["Ramesh Kumar Secret Petitioner"],
        respondents: ["Suresh Secret Respondent"],
        petitionerAdvocates: ["Adv. Secret Petitioner Counsel"],
        respondentAdvocates: ["Adv. Secret Respondent Counsel"],
        firDetails: {
          policeStation: "Secret Thana",
          firNumber: "999",
          year: "2026",
        },
        actsAndSections: "IPC 420",
        provisions: [
          {
            actName: "Indian Penal Code",
            section: "420",
            title: "Cheating",
          },
        ],
        historyOfCaseHearings: [
          {
            businessOnDate: "2026-12-01",
            hearingDate: "2026-12-10",
            purposeOfListing: "Appearance",
          },
        ],
        interimOrders: [
          {
            orderNumber: "1",
            orderDate: "2026-12-01",
            orderDetails: "Appearance noted",
          },
        ],
      },
    },
  });

  const payload = buildCaseExplainPayloadJson(c, new Date("2026-12-05T12:00:00Z"));
  const serialized = JSON.stringify(payload);
  assert.ok(!serialized.includes("HRKR020042462026"));
  assert.ok(!serialized.includes("Ramesh Kumar"));
  assert.ok(!serialized.includes("Suresh"));
  assert.ok(!serialized.includes("Secret Judge"));
  assert.ok(!serialized.includes("Secret Petitioner Counsel"));
  assert.ok(!serialized.includes("Secret Respondent Counsel"));
  assert.equal(payload.firPoliceStation, "Secret Thana");
  assert.ok(!serialized.includes("999"));
  assert.equal(payload.court, "District Court Karnal");
  assert.equal(payload.firYear, "2026");
  assert.equal(payload.hearingsCount, 1);
  assert.equal(payload.ordersCount, 1);
});

test("fetchCaseProvisions caps at 3 sections and refreshCaseByCnr handles idempotency", async () => {
  let provisionsCalls = 0;
  const mockProvisionsFetcher = (async () => {
    provisionsCalls += 1;
    return new Response(
      JSON.stringify({
        data: {
          provisions: [
            { actName: "Act 1", section: "1", title: "S1" },
            { actName: "Act 2", section: "2", title: "S2" },
            { actName: "Act 3", section: "3", title: "S3" },
            { actName: "Act 4", section: "4", title: "S4" },
          ],
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }) as unknown as typeof fetch;

  process.env.ECOURTS_API_KEY = "test-key-unit";
  const provs = await fetchCaseProvisions("MHPU010012342026", 3, mockProvisionsFetcher);
  assert.equal(provs.length, 3);
  assert.equal(provisionsCalls, 1);

  // Second call hits 10-min cache
  const provsCached = await fetchCaseProvisions("MHPU010012342026", 3, mockProvisionsFetcher);
  assert.equal(provsCached.length, 3);
  assert.equal(provisionsCalls, 1);

  let refreshCalls = 0;
  const mockRefreshFetcher = (async () => {
    refreshCalls += 1;
    return new Response(
      JSON.stringify({
        data: {
          status: "QUEUED",
          message: "Refresh queued",
          estimatedTime: "10 seconds",
        },
      }),
      { status: 202, headers: { "Content-Type": "application/json" } }
    );
  }) as unknown as typeof fetch;

  const r1 = await refreshCaseByCnr("MHPU010012342026", mockRefreshFetcher);
  const r2 = await refreshCaseByCnr("MHPU010012342026", mockRefreshFetcher);
  assert.equal(r1.status, "QUEUED");
  assert.equal(r2.status, "QUEUED");
  assert.equal(refreshCalls, 1);
});

test("case type fallback replaces Unrecognized case type with court text", () => {
  const { cards } = mapV2PageToCards(
    {
      results: [
        {
          cnr: "MHPU010012342026",
          caseType: "999",
          caseTypeRaw: "Spl. Civil Suit",
          courtCode: "DC01",
          caseStatus: "PENDING",
          petitioners: ["A"],
          respondents: ["B"],
        },
      ],
      descriptions: {
        enumLookup: {
          caseType: { "999": "Unrecognized case type" },
        },
      },
    },
    "any"
  );
  assert.equal(cards[0]?.caseType, "Spl. civil suit");

  const detail = normalizeCaseDetailResponse("MHPU010012342026", {
    data: {
      courtCaseData: {
        courtName: "District Court Pune",
        caseType: "999",
        caseTypeRaw: "Spl. Civil Suit",
        caseStatus: "Pending",
      },
      descriptions: {
        enumLookup: {
          caseType: { "999": "Unrecognized case type" },
        },
      },
    },
  });
  assert.equal(detail.case_type, "Spl. civil suit");
});

test("RecordsPanel removes side panel and CaseDetailsCard has no external links", () => {
  const recordsPanelSrc = fs.readFileSync(
    path.join(process.cwd(), "src/components/RecordsPanel.tsx"),
    "utf8"
  );
  assert.ok(!recordsPanelSrc.includes("<aside"));
  assert.ok(!recordsPanelSrc.includes("drawerCase"));
  assert.ok(!recordsPanelSrc.includes('role="dialog"'));

  const cardSrc = fs.readFileSync(
    path.join(process.cwd(), "src/components/CaseDetailsCard.tsx"),
    "utf8"
  );
  assert.ok(!cardSrc.includes("http://"));
  assert.ok(!cardSrc.includes("https://"));
  assert.ok(!cardSrc.includes('target="_blank"'));
});

test("records-i18n includes new-chat case card copy and follow-up chips in all 5 languages", () => {
  for (const lang of LANGUAGES) {
    const copy = RECORDS_PAGE_COPY[lang.code];
    assert.ok(copy.backToResults.trim().length > 0);
    assert.ok(copy.caseExplanationTitle.trim().length > 0);
    assert.ok(copy.regenerateBtn.trim().length > 0);
    assert.ok(copy.copySummaryBtn.trim().length > 0);
    assert.ok(copy.recentFilingBanner.trim().length > 0);
    assert.equal(copy.caseFollowUpChips.length, 4);
  }
});

test("normalizeRawCaseType converts raw codes to readable sentence case", () => {
  assert.equal(normalizeRawCaseType("MISCCASE"), "Miscellaneous case");
  assert.equal(normalizeRawCaseType("CRLMP"), "Criminal miscellaneous petition");
  assert.equal(normalizeRawCaseType("WP_C"), "Writ petition (civil)");
  assert.equal(normalizeRawCaseType("CIVILSUIT"), "Civil suit");
});

test("lookupGlossaryMeaning uses exact match only and returns null for unmatched types", () => {
  assert.ok(lookupGlossaryMeaning("Criminal Miscellaneous")?.startsWith("General meaning:"));
  assert.ok(lookupGlossaryMeaning("CC")?.startsWith("General meaning:"));
  assert.ok(lookupGlossaryMeaning("CRLMP")?.startsWith("General meaning:"));
  // Substring false positives must return null
  assert.equal(lookupGlossaryMeaning("Execution Petition"), null);
  assert.equal(lookupGlossaryMeaning("Motor Accident Claim"), null);
  assert.equal(lookupGlossaryMeaning("Accountability Appeal"), null);
  assert.equal(lookupGlossaryMeaning("Miscellaneous Case"), null);
});

test("buildCaseExplainPayloadJson includes all non-name fields and omits firNumber/names/CNR", () => {
  const c = normalizeCaseDetailResponse("HRKR020042462026", {
    data: {
      courtCaseData: {
        courtName: "District Court Karnal",
        caseType: "Criminal Miscellaneous",
        caseCategory: "Criminal",
        caseStatus: "Pending",
        stage: "Appearance",
        filingNumber: "FIL/2026/12",
        filingDate: "2026-11-20",
        registrationNumber: "REG/2026/34",
        registrationDate: "2026-11-21",
        firstHearingDate: "2026-11-25",
        nextHearingDate: "2026-12-10",
        judges: ["Hon. Justice Secret Judge"],
        petitioners: ["Ramesh Kumar Secret Petitioner"],
        respondents: ["Suresh Secret Respondent"],
        petitionerAdvocates: ["Adv. Secret Petitioner Counsel"],
        respondentAdvocates: ["Adv. Secret Respondent Counsel"],
        firDetails: {
          policeStation: "Karnal Sadar PS",
          firNumber: "SECRET_FIR_999",
          year: "2026",
        },
        actsAndSections: "IPC 420",
        historyOfCaseHearings: [
          {
            businessOnDate: "2026-12-01",
            hearingDate: "2026-12-10",
            purposeOfListing: "Appearance",
          },
        ],
        interimOrders: [
          {
            orderNumber: "1",
            orderDate: "2026-12-01",
            orderDetails: "Appearance noted",
          },
        ],
        interlocutoryApplications: [{ iaNumber: "IA 1/2026" }],
        notices: [{ noticeType: "Summons" }],
      },
    },
  });

  const payload = buildCaseExplainPayloadJson(c, new Date("2026-12-05T00:00:00"));
  const serialized = JSON.stringify(payload);
  assert.ok(!serialized.includes("HRKR020042462026"));
  assert.ok(!serialized.includes("Ramesh Kumar"));
  assert.ok(!serialized.includes("Suresh"));
  assert.ok(!serialized.includes("Secret Judge"));
  assert.ok(!serialized.includes("SECRET_FIR_999"));
  assert.equal(payload.filingNumber, "FIL/2026/12");
  assert.equal(payload.registrationNumber, "REG/2026/34");
  assert.equal(payload.firPoliceStation, "Karnal Sadar PS");
  assert.equal(payload.firYear, "2026");
  assert.equal(payload.interlocutoryApplicationsCount, 1);
  assert.equal(payload.noticesCount, 1);
  assert.equal(payload.isRecentFiling, true);
  assert.equal(payload.hearings.length, 1);
  assert.equal(payload.orders.length, 1);
});

test("Full details mode, stale-date labels, and filter bar min-w-0 are wired", () => {
  const recordsPanelSrc = fs.readFileSync(
    path.join(process.cwd(), "src/components/RecordsPanel.tsx"),
    "utf8"
  );
  assert.ok(recordsPanelSrc.includes('handleOpenCase(card, "details")'));
  assert.ok(recordsPanelSrc.includes('handleOpenCase(card, "explain")'));
  assert.ok(recordsPanelSrc.includes('t("results.lastListedLabel")'));
  assert.ok(recordsPanelSrc.includes('t("results.dateHasPassed")'));
  assert.ok(!recordsPanelSrc.includes("min-w-[max-content]"));

  const pageSrc = fs.readFileSync(
    path.join(process.cwd(), "src/app/page.tsx"),
    "utf8"
  );
  assert.ok(pageSrc.includes('"Case details"'));
  assert.ok(pageSrc.includes('if (mode === "explain")'));
  assert.ok(pageSrc.includes("flex w-full justify-end"));
  assert.ok(pageSrc.includes("ml-auto flex max-w-[85%]"));

  const cardSrc = fs.readFileSync(
    path.join(process.cwd(), "src/components/CaseDetailsCard.tsx"),
    "utf8"
  );
  assert.ok(!cardSrc.includes("explainCaseBtn"));
  assert.ok(!cardSrc.includes("onExplainCase"));
});

test("rows per page options, default 5, page-size transition, and pagination text", () => {
  assert.equal(DEFAULT_ROWS_PER_PAGE, 5);
  assert.deepEqual([...ROWS_PER_PAGE_OPTIONS], [5, 10, 25, 50, 100]);

  // Page 3 at size 5 starts at item index 10 (11th item) -> size 10 is Page 2 (items 11-20)
  assert.equal(computePageForFirstVisibleItem(3, 5, 10, 500), 2);
  // Size 25 -> Page 1 (items 1-25)
  assert.equal(computePageForFirstVisibleItem(3, 5, 25, 500), 1);

  for (const size of ROWS_PER_PAGE_OPTIONS) {
    assert.equal(
      formatPaginationRangeText(1, size, 500),
      `Showing 1-${size} of 500`
    );
  }
});

test("formatPartiesSummary handles 1, 3, 45 parties, 200-char unbroken name, and empty list", () => {
  const empty = formatPartiesSummary([], []);
  assert.equal(empty.isEmpty, true);

  const one = formatPartiesSummary(["Ramesh Kumar"], ["State"]);
  assert.equal(one.isEmpty, false);
  assert.equal(one.extraPetitioners, 0);
  assert.equal(one.extraRespondents, 0);

  const three = formatPartiesSummary(["P1", "P2", "P3"], ["R1"]);
  assert.equal(three.extraPetitioners, 2);
  assert.equal(three.extraRespondents, 0);

  const fortyFiveP = Array.from({ length: 45 }, (_, i) => `Petitioner_${i + 1}`);
  const longName = "X".repeat(200);
  const fortyFive = formatPartiesSummary(fortyFiveP, [longName]);
  assert.equal(fortyFive.firstPetitioner, "Petitioner_1");
  assert.equal(fortyFive.extraPetitioners, 44);
  assert.equal(fortyFive.firstRespondent.length, 200);
});

test("RecordsPanel toolbar order, summary card removal, and fixed table layout", () => {
  const src = fs.readFileSync(
    path.join(process.cwd(), "src/components/RecordsPanel.tsx"),
    "utf8"
  );
  // Summary card JSX removed, while summary sentence still built for Listen & AI
  assert.ok(!src.includes("{summary.summaryText}"));
  assert.ok(src.includes("onSpeakText(summary.summaryText)"));
  assert.ok(src.includes("buildSafeResultsAiPrompt(searchData.results, summary)"));

  // CSV button sits immediately before Cards/Table toggle
  const csvIdx = src.indexOf("handleDownloadCsv");
  const toggleIdx = src.indexOf('setViewMode("cards")');
  assert.ok(csvIdx > 0 && toggleIdx > csvIdx);

  // Table uses table-fixed + colgroup + Hide names disables tooltips
  assert.ok(src.includes("table-fixed"));
  assert.ok(src.includes("<colgroup>"));
  assert.ok(src.includes("title={hideNames ? undefined : card.courtName}"));
});
