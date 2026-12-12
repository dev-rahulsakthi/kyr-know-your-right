import assert from "node:assert/strict";
import test from "node:test";
import {
  buildBankLetter,
  buildFollowUpIcs,
  buildPortalFields,
  buildShareText,
  parseCyberCommand,
} from "../src/lib/cyber/builders";
import { extractHeuristicDraft } from "../src/lib/cyber/extract";

test("parseCyberCommand supports 5 languages and avoids false positives inside stories", () => {
  assert.deepEqual(parseCyberCommand("yes"), { type: "yes" });
  assert.deepEqual(parseCyberCommand("हाँ"), { type: "yes" });
  assert.deepEqual(parseCyberCommand("होय"), { type: "yes" });
  assert.deepEqual(parseCyberCommand("ஆம்"), { type: "yes" });
  assert.deepEqual(parseCyberCommand("হ্যাঁ"), { type: "yes" });
  assert.deepEqual(parseCyberCommand("no"), { type: "no" });
  assert.deepEqual(parseCyberCommand("repeat"), { type: "repeat" });
  assert.deepEqual(parseCyberCommand("skip"), { type: "skip" });
  assert.deepEqual(parseCyberCommand("slower"), { type: "slower" });
  assert.deepEqual(parseCyberCommand("faster"), { type: "faster" });
  assert.deepEqual(parseCyberCommand("copy all"), { type: "copy_all" });
  assert.deepEqual(parseCyberCommand("copy bank letter"), { type: "copy_bank_letter" });
  assert.deepEqual(parseCyberCommand("download reminders"), { type: "download_reminders" });
  assert.deepEqual(parseCyberCommand("I am done"), { type: "done" });
  assert.deepEqual(parseCyberCommand("start over"), { type: "start_over" });
  assert.deepEqual(parseCyberCommand("change the amount to 25,000"), {
    type: "set_field",
    field: "amount",
    value: "25,000",
  });
  assert.equal(
    parseCyberCommand("next day he called me and took 5000 rupees", { storyExpected: true }),
    null
  );
});

test("bank letter, portal fields, .ics reminders, and share text preserve privacy rules", () => {
  const draft = extractHeuristicDraft(
    "Yesterday on SBI A/c no 123456789012 I lost ₹25,000 to demo99@okaxis UTR 412356789012"
  );
  const letter = buildBankLetter(draft, { todayIso: "2026-12-12" });
  assert.ok(letter.includes("XXXX9012"));
  assert.ok(!letter.includes("123456789012"));

  const fields = buildPortalFields(draft);
  assert.ok(fields.some((f) => f.id === "totalAmount" && f.value.includes("25,000")));

  const ics = buildFollowUpIcs({
    id: "t1",
    channel: "portal",
    reference: "ACK-999999",
    filedOn: "2026-12-12",
    note: "personal note",
  });
  assert.ok(ics?.includes("BEGIN:VCALENDAR"));
  assert.ok(ics?.includes("Check your cyber fraud complaint status"));
  assert.ok(!ics?.includes("ACK-999999"));

  const share = buildShareText(draft, {
    heading: "Cyber fraud summary",
    fraudType: "UPI fraud",
    date: "Date",
    amount: "Amount",
    next: "Call 1930",
  });
  assert.ok(!share.includes("412356789012"));
  assert.ok(!share.includes("demo99@okaxis"));
});
