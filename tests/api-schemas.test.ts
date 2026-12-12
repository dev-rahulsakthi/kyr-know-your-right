import test from "node:test";
import assert from "node:assert/strict";
import {
  chatRequestSchema,
  cyberRequestSchema,
  lawyerRequestSchema,
  parseBody,
  ttsRequestSchema,
} from "../src/lib/api-schemas";
import { validateRecordsSearchInput } from "../src/lib/records-search";

test("chat: defaults match the old hand-written checks", () => {
  const body = parseBody(chatRequestSchema, { message: "  hello  " });
  assert.ok(body);
  assert.equal(body.message, "hello");
  assert.equal(body.languageCode, "en-IN");
  assert.equal(body.topic, "");
  assert.deepEqual(body.history, []);
  assert.equal(body.caseContext, null);
  assert.equal(body.caseExplain, false);
});

test("chat: unknown language falls back to English, bad history turns are dropped", () => {
  const body = parseBody(chatRequestSchema, {
    message: "hi",
    languageCode: "fr-FR",
    history: [{ role: "user", text: "ok" }, { role: "hacker", text: 1 }, "x", null],
  });
  assert.ok(body);
  assert.equal(body.languageCode, "en-IN");
  assert.deepEqual(body.history, [{ role: "user", text: "ok" }]);
});

test("chat: a body that is not an object is rejected", () => {
  assert.equal(parseBody(chatRequestSchema, null), null);
  assert.equal(parseBody(chatRequestSchema, "hello"), null);
});

test("tts: pace is clamped and defaults to 1", () => {
  assert.equal(parseBody(ttsRequestSchema, { text: "a", pace: 9 })?.pace, 2);
  assert.equal(parseBody(ttsRequestSchema, { text: "a", pace: 0.1 })?.pace, 0.5);
  assert.equal(parseBody(ttsRequestSchema, { text: "a", pace: "fast" })?.pace, 1);
  assert.equal(parseBody(ttsRequestSchema, { text: "a", speaker: " Anushka " })?.speaker, "anushka");
});

test("cyber: actions are told apart; bad dates and languages fall back", () => {
  const intake = parseBody(cyberRequestSchema, {
    action: "intake",
    description: " story ",
    today: "12/12/2026",
    languageCode: "ta-IN",
  });
  assert.ok(intake && intake.action === "intake");
  assert.equal(intake.description, "story");
  assert.equal(intake.today, undefined);
  assert.equal(intake.languageCode, "ta-IN");
  assert.equal(parseBody(cyberRequestSchema, { action: "delete-everything" }), null);
});

test("records: keeps its friendly messages, drops a district without a state", () => {
  assert.throws(() => validateRecordsSearchInput({ name: "ab", consent: true }), /at least 3/);
  assert.throws(() => validateRecordsSearchInput({ name: "Ravi Kumar" }), /permission/);
  assert.throws(
    () => validateRecordsSearchInput("nonsense" as unknown as Record<string, unknown>),
    /at least 3/
  );
  const ok = validateRecordsSearchInput({
    name: " Ravi Kumar ",
    consent: true,
    districtCode: "5",
    role: "judge",
  });
  assert.equal(ok.name, "Ravi Kumar");
  assert.equal(ok.districtCode, "");
  assert.equal(ok.role, "any");
  assert.equal(ok.matchMode, "exact");
});

test("lawyer schema: codes are checked, unknown case types fall back to 'other'", () => {

  assert.deepEqual(parseBody(lawyerRequestSchema, { action: "place", place: "  Pune " }), {
    action: "place",
    place: "Pune",
  });
  assert.deepEqual(
    parseBody(lawyerRequestSchema, { action: "advocates", caseType: "cheque", stateCode: "mh", districtCode: "25" }),
    { action: "advocates", caseType: "cheque", stateCode: "MH", districtCode: "25" }
  );
  const bad = parseBody(lawyerRequestSchema, {
    action: "advocates",
    caseType: "anything; DROP",
    stateCode: "Maharashtra",
    districtCode: "25 OR 1",
    advocates: "Ramesh Kumar",
  });
  assert.deepEqual(bad, { action: "advocates", caseType: "other", stateCode: "", districtCode: "" });
  assert.equal(parseBody(lawyerRequestSchema, { action: "search", name: "Ramesh" }), null);
});
