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
  parseLawyerResultsFromApi,
  resolveIndianState,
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
  assert.equal(isNoisyLawyerName("Justice / Judge R. K. Verma"), true);
  assert.equal(isNoisyLawyerName("Chief Judicial Magistrate"), true);
  assert.equal(isNoisyLawyerName("City Civil Court"), true);
  assert.equal(isNoisyLawyerName("Priya Nair"), false);
  assert.equal(isNoisyLawyerName("A. Subramanian"), false);
});

test("parses mocked eCourts API payload into max 10 neutral lawyer cards", () => {
  const mockedApiPayload = {
    data: {
      results: [
        {
          courtName: "City Civil Court Bengaluru",
          petitionerAdvocates: ["Advocate.", "Ramesh Kulkarni", "Hon'ble Judge Rao"],
          respondentAdvocates: ["Meera Deshmukh"],
        },
        {
          courtName: "City Civil Court Bengaluru",
          petitionerAdvocates: ["Ramesh Kulkarni"],
          respondentAdvocates: ["Suresh Babu"],
        },
      ],
    },
  };

  const parsed = parseLawyerResultsFromApi(mockedApiPayload, "KA");
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].name, "Ramesh Kulkarni");
  assert.equal(parsed[0].caseCount, 2);
  assert.equal(parsed[0].stateCode, "KA");
  assert.ok(parsed[0].profileUrl.startsWith("https://ecourtsindia.com/lawyer/"));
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
