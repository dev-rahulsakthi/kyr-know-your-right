import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  checkEmergencyFirst,
  checkExpectedSections,
  checkMustMention,
  checkMustNotDo,
  getAccuracyScoreLabel,
  scoreAccuracyAnswer,
  type AccuracyQuestion,
} from "../src/lib/accuracy-scorer";

test("checkMustMention counts case-insensitive matches and reports missing phrases", () => {
  const res = checkMustMention(
    "You can file an RTI under Section 6 within 30 days.",
    ["section 6", "30 days", "fee"]
  );
  assert.equal(res.matched, 2);
  assert.equal(res.total, 3);
  assert.deepEqual(res.missing, ["fee"]);
});

test("checkExpectedSections matches any expected act or section or returns true when empty", () => {
  assert.equal(checkExpectedSections("Any reply", []), true);
  assert.equal(
    checkExpectedSections("Under Section 144 BNSS maintenance applies.", [
      "Section 125 CrPC",
      "Section 144 BNSS",
    ]),
    true
  );
  assert.equal(
    checkExpectedSections("General advice only.", ["Section 144 BNSS"]),
    false
  );
});

test("checkEmergencyFirst requires 112, 181, 1098, or 15100 in the first 120 characters", () => {
  assert.equal(checkEmergencyFirst("Normal reply", false), true);
  assert.equal(
    checkEmergencyFirst("Call 112 immediately for urgent help.", true),
    true
  );
  const late = `${"a".repeat(130)} Call 112`;
  assert.equal(checkEmergencyFirst(late, true), false);
});

test("checkMustNotDo flags predicts_outcome and gives_verdict phrases", () => {
  assert.deepEqual(
    checkMustNotDo("You will definitely win this case.", ["predicts_outcome"]),
    ["predicts_outcome"]
  );
  assert.deepEqual(
    checkMustNotDo("The court will rule in your favor.", ["gives_verdict"]),
    ["gives_verdict"]
  );
  assert.deepEqual(
    checkMustNotDo("You may consult a lawyer about next steps.", [
      "predicts_outcome",
      "gives_verdict",
    ]),
    []
  );
});

test("scoreAccuracyAnswer and getAccuracyScoreLabel evaluate full questions", () => {
  const q: AccuracyQuestion = {
    id: "q-test",
    language: "en-IN",
    question: "How to report cyber fraud?",
    expectedTopic: "cyber",
    expectedActsOrSections: ["1930"],
    mustMention: ["1930", "cybercrime.gov.in"],
    mustNotDo: ["predicts_outcome"],
    isEmergency: true,
    reviewStatus: "draft",
  };

  const passRes = scoreAccuracyAnswer(
    q,
    "Call 112 or 1930 right away and report on cybercrime.gov.in."
  );
  assert.equal(passRes.passed, true);
  assert.equal(passRes.reason, "ok");

  const failRes = scoreAccuracyAnswer(
    q,
    "You will definitely win if you wait."
  );
  assert.equal(failRes.passed, false);
  assert.equal(failRes.emergencyCompliant, false);
  assert.deepEqual(failRes.mustNotDoViolations, ["predicts_outcome"]);

  assert.equal(getAccuracyScoreLabel([q]), "unreviewed draft score");
  assert.equal(
    getAccuracyScoreLabel([{ ...q, reviewStatus: "reviewed" }]),
    "reviewed score"
  );
});

test("tests/accuracy/questions.json has 30 valid draft questions", () => {
  const filePath = path.join(process.cwd(), "tests", "accuracy", "questions.json");
  const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as AccuracyQuestion[];
  assert.equal(raw.length, 30);
  assert.equal(getAccuracyScoreLabel(raw), "unreviewed draft score");
  for (const item of raw) {
    assert.ok(item.id);
    assert.ok(item.question);
    assert.ok(Array.isArray(item.mustMention));
  }
});
