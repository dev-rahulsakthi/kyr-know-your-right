import test from "node:test";
import assert from "node:assert/strict";
import { inferTopicFromQuestion } from "../src/lib/topic-infer";

test("inferTopicFromQuestion picks the topic of the demo questions", () => {
  assert.equal(
    inferTopicFromQuestion(
      "My employer has not paid my salary for 3 months, and terminated me yesterday. What are my rights?"
    ),
    "labour"
  );
  assert.equal(
    inferTopicFromQuestion(
      "An online seller sold me a defective phone and refuses to repair or refund it. What can I do?"
    ),
    "consumer"
  );
  assert.equal(inferTopicFromQuestion("मुझे 3 महीने से वेतन नहीं मिला है"), "labour");
  assert.equal(inferTopicFromQuestion("My landlord wants to evict me without notice"), "property");
  assert.equal(inferTopicFromQuestion("The police refused to register my FIR"), "police_fir");
});

test("inferTopicFromQuestion returns null when nothing clear matches", () => {
  assert.equal(inferTopicFromQuestion("hello"), null);
  assert.equal(inferTopicFromQuestion("What should I do now?"), null);
});

test("extractDateAndTime reads '20 minutes ago' as today with a clock time", () => {
  const { extractDateAndTime } = require("../src/lib/cyber/extract") as typeof import("../src/lib/cyber/extract");
  const now = new Date(2026, 11, 13, 14, 30);
  assert.deepEqual(extractDateAndTime("stole ₹25,000 from my UPI 20 minutes ago", now), { date: "2026-12-13", time: "14:10" });
  assert.deepEqual(extractDateAndTime("2 घंटे पहले पैसे कट गए", now), { date: "2026-12-13", time: "12:30" });
  assert.deepEqual(extractDateAndTime("it happened 3 days ago", now).date, "2026-12-10");
});
