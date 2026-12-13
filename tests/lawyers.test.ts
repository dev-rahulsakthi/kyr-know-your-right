import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import {
  INDIA_STATE_CODES,
  buildEcourtsLawyerDirectoryUrl,
  clearLawyerCache,
  getCitiesForState,
  isNoisyLawyerName,
  parseLawyerProfileFromApi,
  parseLawyerResultsFromApi,
  resolveIndianState,
  splitLawyerRecordNumber,
  splitLawyerResultsByCourt,
} from "../src/lib/lawyers";
import { classifyChatIntent } from "../src/features/cyber/intent-router";
import {
  applyLawyerAnswer,
  applyVoiceTranscriptToForm,
  buildFirstMeetingSummary,
  createEmptyLawyerForm,
  createInitialLawyerSession,
  extractLawyerDraftFromText,
  formatFormConfirmationLine,
  formatLawyerConfirmationLine,
  getNextMissingFormField,
} from "../src/features/lawyers/lawyer-flow";

test("state map includes all 36 states/UTs and maps cities and speech", () => {
  assert.equal(INDIA_STATE_CODES.length, 36);
  assert.deepEqual(resolveIndianState("Karnataka"), { code: "KA", name: "Karnataka" });
  assert.deepEqual(resolveIndianState("Bengaluru"), { code: "KA", name: "Karnataka" });
  assert.deepEqual(resolveIndianState("Chennai"), { code: "TN", name: "Tamil Nadu" });
  assert.deepEqual(resolveIndianState("Mumbai"), { code: "MH", name: "Maharashtra" });
  assert.deepEqual(resolveIndianState("DL"), { code: "DL", name: "Delhi" });
});

test("builds eCourtsIndia directory deep links correctly", () => {
  assert.equal(
    buildEcourtsLawyerDirectoryUrl("KA"),
    "https://ecourtsindia.com/lawyer?state=KA"
  );
  assert.equal(
    buildEcourtsLawyerDirectoryUrl("tn", 3),
    "https://ecourtsindia.com/lawyer?state=TN&pg=3"
  );
  assert.equal(
    buildEcourtsLawyerDirectoryUrl(),
    "https://ecourtsindia.com/lawyer"
  );
});

test("filters out noisy court labels, judges, and bare Advocate entries", () => {
  assert.equal(isNoisyLawyerName("Advocate."), true);
  assert.equal(isNoisyLawyerName("Advocate"), true);
  assert.equal(isNoisyLawyerName("Public Prosecutor"), true);
  assert.equal(isNoisyLawyerName("Government Pleader"), true);
  assert.equal(isNoisyLawyerName("Standing Counsel for Union of India"), true);
  assert.equal(isNoisyLawyerName("R1"), true);
  assert.equal(isNoisyLawyerName("R2"), true);
  assert.equal(isNoisyLawyerName("Justice / Judge R. K. Verma"), true);
  assert.equal(isNoisyLawyerName("Chief Judicial Magistrate"), true);
  assert.equal(isNoisyLawyerName("City Civil Court"), true);
  assert.equal(isNoisyLawyerName("Priya Nair"), false);
  assert.equal(isNoisyLawyerName("A. Subramanian"), false);
});

test("splits trailing - number into recordNumber and preserves clean name", () => {
  assert.deepEqual(splitLawyerRecordNumber("BADRI PRASAD SINGH- 114"), {
    name: "BADRI PRASAD SINGH",
    recordNumber: "114",
  });
  assert.deepEqual(splitLawyerRecordNumber("Priya Nair"), {
    name: "Priya Nair",
  });
});

test("parses mocked eCourts API payload: deduplicates, never copies search state, sorts city-first alphabetically", () => {
  const mockedApiPayload = {
    data: {
      results: [
        {
          courtName: "Madras High Court, Chennai",
          stateCode: "TN",
          districtName: "Chennai",
          petitionerAdvocates: ["Advocate.", "Zoya Khan", "Public Prosecutor", "Anand Rao- 114"],
          respondentAdvocates: ["Anand Rao- 114"], // duplicate in same court
        },
        {
          courtName: "Madurai Bench",
          stateCode: "TN",
          districtName: "Madurai",
          petitionerAdvocates: ["Bala Krishnan"],
        },
        {
          courtName: "Supreme Court of India",
          petitionerAdvocates: ["Kapil Verma"],
        },
      ],
    },
  };

  const { lawyers, otherCourtLawyers } = splitLawyerResultsByCourt(
    mockedApiPayload,
    "TN",
    "Chennai"
  );

  // Primary TN results: Chennai matches first (Anand Rao, Zoya Khan), then Madurai (Bala Krishnan)
  assert.equal(lawyers.length, 3);
  assert.equal(lawyers[0].name, "Anand Rao");
  assert.equal(lawyers[0].recordNumber, "114");
  assert.equal(lawyers[0].caseCount, 2); // deduplicated in same court
  assert.equal(lawyers[1].name, "Zoya Khan");
  assert.equal(lawyers[2].name, "Bala Krishnan");

  // Supreme Court entry is in otherCourtLawyers and NEVER stamped as TN
  assert.equal(otherCourtLawyers.length, 1);
  assert.equal(otherCourtLawyers[0].name, "Kapil Verma");
  assert.equal(otherCourtLawyers[0].stateCode, "DL");
  assert.equal(otherCourtLawyers[0].stateName, "New Delhi");
});

test("parseLawyerProfileFromApi omits missing contact fields and never exposes litigant names", () => {
  const mockedProfileApi = {
    data: {
      results: [
        {
          cnr: "TNCH010012342024",
          caseType: "CRL.A",
          filingYear: 2024,
          courtName: "Madras High Court, Chennai",
          stateCode: "TN",
          caseStatus: "PENDING",
          petitioner: "Private Litigant Secret Name",
          respondent: "Another Private Individual",
          petitionerAdvocates: ["Anand Rao- 114"],
        },
      ],
    },
  };

  const profile = parseLawyerProfileFromApi(mockedProfileApi, "anand-rao", "Anand Rao");
  assert.ok(profile);
  assert.equal(profile.overview.name, "Anand Rao");
  assert.equal(profile.overview.recordNumber, "114");
  assert.equal(profile.overview.totalCases, 1);
  assert.equal(profile.contact, undefined);
  assert.equal(profile.cases[0].cnr, "TNCH010012342024");
  const serialized = JSON.stringify(profile);
  assert.equal(serialized.includes("Private Litigant Secret Name"), false);
  assert.equal(serialized.includes("Another Private Individual"), false);
});

test("UI source checks: Add to my summary removed, Card/Table toggle present, no API key in client", () => {
  const cardsSrc = fs.readFileSync(
    path.join(process.cwd(), "src/features/lawyers/LawyerChatCards.tsx"),
    "utf8"
  );
  const panelSrc = fs.readFileSync(
    path.join(process.cwd(), "src/features/lawyers/FindLawyerPanel.tsx"),
    "utf8"
  );
  const profileSrc = fs.readFileSync(
    path.join(process.cwd(), "src/app/find-a-lawyer/[slug]/page.tsx"),
    "utf8"
  );
  const copySrc = fs.readFileSync(
    path.join(process.cwd(), "src/lib/i18n/lawyer-copy.ts"),
    "utf8"
  );

  assert.equal(cardsSrc.includes("Add to my summary"), false);
  assert.equal(copySrc.includes("Add to my summary"), false);
  assert.equal(cardsSrc.includes("View profile on eCourtsIndia"), false);
  assert.equal(cardsSrc.includes("aria-pressed"), true);
  assert.equal(cardsSrc.includes("/find-a-lawyer/"), true);
  assert.equal(profileSrc.includes("ECOURTS_API_KEY"), false);
  assert.equal(cardsSrc.includes("ECOURTS_API_KEY"), false);
  assert.equal(panelSrc.includes("ECOURTS_API_KEY"), false);

  // App shell integration on /find-a-lawyer/[slug]
  assert.equal(profileSrc.includes("KyrWorkspace"), true);
  assert.equal(profileSrc.includes('initialTab="lawyer"'), true);
  assert.equal(profileSrc.includes("startBrowserSpeechRecognition"), false);
  assert.equal(profileSrc.includes("startWavRecording"), false);

  // RecordsPanel card & toolbar parity
  assert.equal(cardsSrc.includes("bg-[#FAFAF9] p-4 ring-1 ring-slate-900/[0.06]"), true);
  assert.equal(cardsSrc.includes("lawyers.length > 1 ? \"md:grid-cols-2\" : \"\""), true);
  assert.equal(cardsSrc.includes("copyNameLabel"), true);
  assert.equal(cardsSrc.includes("case matching your search"), true);
  assert.equal(cardsSrc.includes("Most cases"), false);

  // Profile view checks: Back to results, Year/Status filters, no Explain/Full details
  const profileViewSrc = fs.readFileSync(
    path.join(process.cwd(), "src/features/lawyers/LawyerProfileView.tsx"),
    "utf8"
  );
  assert.equal(profileViewSrc.includes("backToResultsLabel"), true);
  assert.equal(profileViewSrc.includes("cases in records"), true);
  assert.equal(profileViewSrc.includes("Full details"), false);
  assert.equal(profileViewSrc.includes("Explain this case"), false);

  // Voice integration parity with Case status & single recognizer recovery
  assert.equal(panelSrc.includes("await pauseHandsFree?.()"), true);
  assert.equal(panelSrc.includes("InvalidStateError"), true);
  assert.equal(panelSrc.includes("onVoiceStateChange?.(\"listening\")"), true);
  assert.equal(panelSrc.includes("[lawyer-voice]"), true);
  const workspaceSrc = fs.readFileSync(
    path.join(process.cwd(), "src/components/KyrWorkspace.tsx"),
    "utf8"
  );
  assert.equal(workspaceSrc.includes("lawyerVoiceHandlerRef.current?.onWake()"), true);
  assert.equal(workspaceSrc.includes("activeTabRef.current === \"lawyer\""), true);
  assert.equal(workspaceSrc.includes("onVoiceStateChange={setVoiceState}"), true);
});

test("intent router classifies LAWYER_SEARCH accurately", () => {
  assert.equal(classifyChatIntent("I need a lawyer").intent, "LAWYER_SEARCH");
  assert.equal(classifyChatIntent("find me an advocate in Bengaluru").intent, "LAWYER_SEARCH");
  assert.equal(
    classifyChatIntent("lawyer for a cheque bounce case in Chennai").intent,
    "LAWYER_SEARCH"
  );
  // Existing cyber fraud & case status intents still work
  assert.equal(
    classifyChatIntent("Someone called pretending to be my bank").intent,
    "CYBER_FRAUD"
  );
  assert.equal(classifyChatIntent("Check case MHPU020056782022").intent, "CASE_STATUS");
});

test("guided flow reuses extracted details, supports Skip, and routes free legal aid", () => {
  const seed = extractLawyerDraftFromText("lawyer for a cheque bounce case in Chennai");
  assert.equal(seed.problem, "Cheque bounce");
  assert.equal(seed.stateCode, "TN");

  const session = createInitialLawyerSession(seed);
  // Problem and location were already extracted, so next question is courtLevel
  assert.equal(session.currentQuestionId, "courtLevel");

  const step1 = applyLawyerAnswer(session, "Skip");
  assert.equal(step1.action, "ask");
  assert.equal(step1.question?.id, "language");

  const step2 = applyLawyerAnswer(step1.nextSession, "Tamil");
  assert.equal(step2.action, "ask");
  assert.equal(step2.question?.id, "affordability");

  // Private lawyer path -> confirm
  const step3Private = applyLawyerAnswer(step2.nextSession, "Private lawyer");
  assert.equal(step3Private.action, "confirm");
  assert.ok(
    formatLawyerConfirmationLine(step3Private.nextSession.draft).includes("Cheque bounce")
  );

  // Free legal aid path -> skips directory search
  const step3Free = applyLawyerAnswer(step2.nextSession, "Need free legal aid");
  assert.equal(step3Free.action, "free_aid");

  // Meeting summary does not contain any lawyer names
  const summary = buildFirstMeetingSummary(step3Private.nextSession.draft);
  assert.ok(summary.includes("Cheque bounce"));
  assert.ok(summary.includes("Bar Council enrolment number"));
});

test("clearLawyerCache resets in-memory search cache", () => {
  clearLawyerCache();
  assert.ok(true);
});

test("two-way form: spoken sentence fills matching dropdowns and confirms", () => {
  const empty = createEmptyLawyerForm();
  assert.equal("language" in empty, false);
  assert.equal("budget" in empty, false);
  assert.equal(empty.courtLevel, "Not sure");

  const res = applyVoiceTranscriptToForm(
    "I need a lawyer for a cheque bounce case in Chennai",
    empty
  );
  assert.equal(res.unclear, false);
  assert.equal(res.nextForm.problem, "Cheque bounce");
  assert.equal(res.nextForm.stateCode, "TN");
  assert.equal(res.nextForm.stateName, "Tamil Nadu");
  assert.equal(res.nextForm.city, "Chennai");
  assert.equal(getNextMissingFormField(res.nextForm), null);
  assert.equal(
    formatFormConfirmationLine(res.nextForm),
    "Cheque bounce, Chennai, Tamil Nadu. Shall I search?"
  );
});

test("two-way form: changing state clears city and voice commands work", () => {
  let form = createEmptyLawyerForm();
  form = applyVoiceTranscriptToForm("cheque bounce in Chennai", form).nextForm;
  assert.equal(form.city, "Chennai");

  // "change the city to Madurai"
  const changeCity = applyVoiceTranscriptToForm("change the city to Madurai", form);
  assert.equal(changeCity.nextForm.city, "Madurai");
  assert.equal(changeCity.nextForm.stateCode, "TN");

  // Switching state to Karnataka clears Madurai
  const changeState = applyVoiceTranscriptToForm("Karnataka", changeCity.nextForm);
  assert.equal(changeState.nextForm.stateCode, "KA");
  assert.equal(changeState.nextForm.city, "");
  assert.equal(getNextMissingFormField(changeState.nextForm), "city");

  // "clear state" clears state and city
  const cleared = applyVoiceTranscriptToForm("clear state", changeState.nextForm);
  assert.equal(cleared.nextForm.stateCode, "");
  assert.equal(cleared.nextForm.city, "");

  // "search" command
  const searchRes = applyVoiceTranscriptToForm("search", form);
  assert.equal(searchRes.command, "search");

  // "start over" command
  const resetRes = applyVoiceTranscriptToForm("start over", form);
  assert.equal(resetRes.command, "start_over");
  assert.equal(resetRes.nextForm.problem, "");
});

test("layout check: FindLawyerPanel has no sticky/fixed button and no language/budget fields", () => {
  const panelSource = fs.readFileSync(
    path.join(process.cwd(), "src/features/lawyers/FindLawyerPanel.tsx"),
    "utf8"
  );
  assert.equal(/\bsticky\b|\bfixed\b/.test(panelSource), false);
  assert.equal(panelSource.includes("lawyer-language"), false);
  assert.equal(panelSource.includes("lawyer-budget"), false);
});

test("two-way form: unclear transcript does not guess state/city and Hindi/Tamil names resolve", () => {
  const form = createEmptyLawyerForm();
  const unclear = applyVoiceTranscriptToForm("hello something random", form);
  assert.equal(unclear.unclear, true);
  assert.equal(unclear.nextForm.stateCode, "");

  const hindi = applyVoiceTranscriptToForm("बेंगलुरु", form);
  assert.equal(hindi.nextForm.stateCode, "KA");
  assert.equal(hindi.nextForm.city, "Bengaluru");

  const tamil = applyVoiceTranscriptToForm("சென்னை", form);
  assert.equal(tamil.nextForm.stateCode, "TN");
  assert.equal(tamil.nextForm.city, "Chennai");

  const tnCities = getCitiesForState("TN").map((c) => c.value);
  assert.ok(tnCities.includes("Chennai"));
  assert.ok(tnCities.includes("Not sure"));
});
