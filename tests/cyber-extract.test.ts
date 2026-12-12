import assert from "node:assert/strict";
import test from "node:test";
import {
  assessUrgency,
  classifyFraudType,
  detectCyberFraudIntent,
  extractAmounts,
  extractDateAndTime,
  extractHeuristicDraft,
  mergeDrafts,
  workingDaysBetween,
} from "../src/lib/cyber/extract";

const FIXED_TODAY = new Date("2026-12-12T12:00:00Z");

test("extractAmounts handles rupee symbols, Indian grouping, lakh, crore, and spoken words", () => {
  assert.deepEqual(extractAmounts("I lost ₹1,25,000 and Rs 5000"), [125000, 5000]);
  assert.deepEqual(extractAmounts("1.5 lakh was debited"), [150000]);
  assert.deepEqual(extractAmounts("pachchis hazaar kat gaye"), [25000]);
});

test("extractDateAndTime resolves relative dates against fixed today and Indic numerals", () => {
  assert.equal(extractDateAndTime("yesterday at 4:30 pm", FIXED_TODAY).date, "2026-12-11");
  assert.equal(extractDateAndTime("yesterday at 4:30 pm", FIXED_TODAY).time, "16:30");
  assert.equal(extractDateAndTime("2 days ago", FIXED_TODAY).date, "2026-12-10");
  assert.equal(extractDateAndTime("10/12/2026", FIXED_TODAY).date, "2026-12-10");
  assert.equal(extractDateAndTime("११/१२/२०२६", FIXED_TODAY).date, "2026-12-11");
});

test("extractHeuristicDraft extracts phones, UPI, UTR, URLs, emails, banks, and apps without inventing", () => {
  const story =
    "Yesterday on PhonePe from SBI A/c no 123456789012, I lost ₹25,000 to fraud99@okaxis. UTR 412356789012. Caller +91 98765 43210 sent https://fake-kyc.example and used AnyDesk. Email help@fake.in";
  const draft = extractHeuristicDraft(story, { today: FIXED_TODAY });
  assert.equal(draft.totalAmountInr, 25000);
  assert.equal(draft.incidentDate, "2026-12-11");
  assert.ok(draft.suspect.phones.includes("9876543210"));
  assert.ok(draft.suspect.upiIds.includes("fraud99@okaxis"));
  assert.ok(!draft.suspect.upiIds.includes("help@fake.in"));
  assert.ok(draft.suspect.emails.includes("help@fake.in"));
  assert.ok(draft.suspect.websites.includes("https://fake-kyc.example"));
  assert.ok(draft.suspect.appNames.includes("AnyDesk"));
  assert.equal(draft.transactions[0]?.utr, "412356789012");
  assert.equal(draft.transactions[0]?.fromBankOrApp, "PhonePe");
  assert.equal(draft.transactions[0]?.fromAccountLast4, "9012");
});

test("mergeDrafts drops AI-invented identifiers not present in input", () => {
  const input = "I lost ₹10,000 yesterday to demo@okaxis";
  const heuristic = extractHeuristicDraft(input, { today: FIXED_TODAY });
  const merged = mergeDrafts(
    {
      fraudType: "upi_payment_fraud",
      suspect: {
        phones: ["9999999999"],
        upiIds: ["demo@okaxis", "invented@ybl"],
        websites: ["https://invented.example"],
      },
      transactions: [{ utr: "999988887777", amountInr: 10000 }],
    },
    heuristic,
    input,
    FIXED_TODAY
  );
  assert.deepEqual(merged.suspect.phones, []);
  assert.deepEqual(merged.suspect.upiIds, ["demo@okaxis"]);
  assert.deepEqual(merged.suspect.websites, []);
  assert.equal(merged.transactions.some((t) => t.utr === "999988887777"), false);
});

test("workingDaysBetween excludes Saturdays and Sundays across month boundaries", () => {
  // 2026-12-11 (Fri) -> 2026-12-14 (Mon) = 1 working day (Mon)
  assert.equal(workingDaysBetween("2026-12-11", "2026-12-14"), 1);
  // 2026-11-27 (Fri) -> 2026-12-02 (Wed) = Mon, Tue, Wed = 3 working days
  assert.equal(workingDaysBetween("2026-11-27", "2026-12-02"), 3);
});

test("urgency, fraud classification, and chat fraud intent detection", () => {
  const recent = extractHeuristicDraft("Today I lost ₹5000", { today: FIXED_TODAY });
  assert.equal(assessUrgency(recent, FIXED_TODAY), "call_now");

  const older = extractHeuristicDraft("On 01/12/2026 I lost ₹5000", { today: FIXED_TODAY });
  assert.equal(assessUrgency(older, FIXED_TODAY), "report_soon");

  assert.equal(
    classifyFraudType("CBI officer threatened digital arrest over FedEx parcel"),
    "courier_or_digital_arrest_scam"
  );
  assert.equal(
    classifyFraudType("Telegram group paid task rating scam"),
    "job_or_task_scam"
  );
  assert.equal(detectCyberFraudIntent("I was cheated online and lost ₹15,000"), true);
  assert.equal(detectCyberFraudIntent("What is the punishment for cyber fraud?"), false);
});
