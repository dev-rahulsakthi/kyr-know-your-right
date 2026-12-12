import assert from "node:assert/strict";
import test from "node:test";
import {
  addDaysIso,
  assessUrgency,
  buildBankLetter,
  buildFollowUpIcs,
  buildPortalFields,
  emptyDraft,
  evidenceChecklist,
  extractAmounts,
  extractHeuristicDraft,
  findMissingFields,
  guessFraudType,
  isValidReference,
  mergeDrafts,
  nextFollowUpDate,
  normalizeAiDraft,
  parseJsonObject,
  redactIdentifiers,
  validateSavedCase,
  appendVoiceAnswers,
  detectCyberFraudIntent,
  fillEmptyFields,
  voiceQuestionsFor,
  parseCyberCommand,
  daysSinceIncident,
  buildShareText,
  findPartner,
} from "../src/lib/cyber-fraud";

const STORY =
  "Yesterday a man called me on WhatsApp from 98765 43210 saying he was from SBI. " +
  "He sent a link www.sbi-kyc-update.in and I paid Rs 25,000 to fraudster99@okaxis. " +
  "UTR 412345678901. Later another ₹1.5 lakh was debited.";

test("heuristic extraction finds identifiers without inventing anything", () => {
  const d = extractHeuristicDraft(STORY);
  assert.deepEqual(d.suspect.phones, ["9876543210"]);
  assert.deepEqual(d.suspect.upiIds, ["fraudster99@okaxis"]);
  assert.deepEqual(d.suspect.urls, ["www.sbi-kyc-update.in"]);
  assert.equal(d.transactions[0]?.reference, "412345678901");
  assert.equal(d.totalAmount, 150000);
  assert.equal(d.moneyLost, true);
  assert.equal(d.platform, "WhatsApp");
  assert.equal(d.incidentDate, "", "relative dates are left for the AI or the user");
  assert.equal(d.narrativeEnglish, "");
});

test("amount parsing handles rupee symbols, Rs, lakh and commas", () => {
  assert.deepEqual(extractAmounts("lost ₹2,500 and Rs. 10000 and 3 lakh rupees"), [
    2500, 10000, 300000,
  ]);
});

test("fraud type guessing", () => {
  assert.equal(guessFraudType("they said digital arrest by CBI"), "impersonation");
  assert.equal(guessFraudType("part-time job liking YouTube videos task"), "job_task");
  assert.equal(guessFraudType("paid through PhonePe QR code"), "upi");
  assert.equal(guessFraudType("someone is threatening to leak morphed photos"), "sextortion");
});

test("emails are not mistaken for UPI ids", () => {
  const d = extractHeuristicDraft("mail from support@bank-help.com, pay to abc@ybl");
  assert.deepEqual(d.suspect.emails, ["support@bank-help.com"]);
  assert.deepEqual(d.suspect.upiIds, ["abc@ybl"]);
});

test("AI JSON parsing tolerates fences and think blocks", () => {
  const raw = '<think>hmm</think>```json\n{"fraudType":"upi","moneyLost":true}\n```';
  assert.deepEqual(parseJsonObject(raw), { fraudType: "upi", moneyLost: true });
  assert.equal(parseJsonObject("no json here"), null);
});

test("merge drops AI identifiers that are not in the user's own words", () => {
  const ai = normalizeAiDraft({
    fraudType: "upi",
    moneyLost: true,
    incidentDate: "2026-12-11",
    totalAmount: 175000,
    transactions: [
      { reference: "412345678901", amount: 25000 },
      { reference: "999999999999", amount: 150000 },
    ],
    suspect: { phones: ["9876543210", "9123456780"], upiIds: ["fraudster99@okaxis"] },
    narrativeEnglish: "I was cheated.",
  });
  const merged = mergeDrafts(ai, extractHeuristicDraft(STORY), STORY);
  assert.deepEqual(merged.suspect.phones, ["9876543210"]);
  assert.deepEqual(
    merged.transactions.map((t) => t.reference),
    ["412345678901", ""],
    "hallucinated UTR is blanked, its amount kept for the user to check"
  );
  assert.equal(merged.totalAmount, 175000);
  assert.equal(merged.incidentDate, "2026-12-11");
});

test("normalizeAiDraft rejects bad types and formats", () => {
  const d = normalizeAiDraft({
    fraudType: "made_up",
    incidentDate: "11/12/2026",
    incidentTime: "4pm",
    totalAmount: "₹ 5,000",
  });
  assert.equal(d.fraudType, "other");
  assert.equal(d.incidentDate, "");
  assert.equal(d.incidentTime, "");
  assert.equal(d.totalAmount, 5000);
});

test("urgency: recent money loss means call 1930 now", () => {
  const now = new Date("2026-12-12T10:00:00");
  const d = { ...emptyDraft(), moneyLost: true, incidentDate: "2026-12-11" };
  assert.equal(assessUrgency(d, now), "call_now");
  assert.equal(assessUrgency({ ...d, incidentDate: "" }, now), "call_now");
  assert.equal(assessUrgency({ ...d, incidentDate: "2026-12-01" }, now), "report_soon");
  assert.equal(assessUrgency({ ...d, moneyLost: false }, now), "standard");
});

test("missing fields and evidence checklist", () => {
  const d = { ...emptyDraft(), moneyLost: true, fraudType: "investment" as const };
  const missing = findMissingFields(d);
  for (const m of ["incidentDate", "amount", "transactionRef", "suspectContact", "narrativeShort"]) {
    assert.ok(missing.includes(m as never), m);
  }
  const items = evidenceChecklist("investment", true);
  assert.ok(items.includes("paymentScreenshots"));
  assert.ok(items.includes("websiteScreenshot"));
  assert.equal(items[items.length - 1], "idProof");
  assert.ok(!evidenceChecklist("account_hacked", false).includes("bankStatement"));
});

test("portal fields and bank letter use only known values", () => {
  const d = extractHeuristicDraft(STORY);
  const fields = buildPortalFields(d);
  const byId = Object.fromEntries(fields.map((f) => [f.id, f.value]));
  assert.equal(byId.category, "Online Financial Fraud");
  assert.equal(byId.suspectUpi, "fraudster99@okaxis");
  assert.ok("description" in byId, "description is always listed, even if empty");
  assert.ok(!("suspectEmails" in byId), "empty optional fields are hidden");

  const letter = buildBankLetter(d, "31512250012345");
  assert.match(letter, /412345678901/);
  assert.match(letter, /31512250012345/);
  assert.match(letter, /\[your account number\]/);
});

test("follow-up dates and calendar file", () => {
  assert.equal(addDaysIso("2026-12-28", 7), "2027-01-04");
  const entry = { id: "a1", channel: "portal" as const, reference: "ACK123", filedOn: "2026-12-01", note: "" };
  assert.equal(nextFollowUpDate(entry, "2026-12-05"), "2026-12-08");
  assert.equal(nextFollowUpDate(entry, "2026-12-09"), "2026-12-15");
  assert.equal(nextFollowUpDate(entry, "2027-02-01"), null);
  const ics = buildFollowUpIcs(entry, { summary: "Check, now", description: "Line" })!;
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 3);
  assert.match(ics, /SUMMARY:Check\\, now/);
  assert.match(ics, /DTSTART;VALUE=DATE:20261231/);
});

test("reference validation and redaction before AI", () => {
  assert.ok(isValidReference("31512250012345"));
  assert.ok(isValidReference("FIR-12/2026"));
  assert.ok(!isValidReference("ab"));
  assert.ok(!isValidReference("<script>"));
  const red = redactIdentifiers("Ack 31512250012345 assigned, call 9876543210 or x@ybl");
  assert.ok(!/\d{8,}/.test(red));
  assert.ok(!red.includes("x@ybl"));
});

test("saved case validation drops malformed data", () => {
  assert.equal(validateSavedCase({ version: 2 }), null);
  const saved = validateSavedCase({
    version: 1,
    description: "x",
    draft: { fraudType: "upi", moneyLost: true },
    evidenceDone: ["bankSms", 5],
    tracker: [
      { id: "1", channel: "police", reference: "FIR-1", filedOn: "2026-12-01" },
      { id: "2", channel: "bad", reference: "", filedOn: "2026-12-01" },
    ],
  })!;
  assert.equal(saved.draft?.moneyLost, true);
  assert.deepEqual(saved.evidenceDone, ["bankSms"]);
  assert.equal(saved.tracker.length, 1);
  assert.equal(saved.tracker[0].channel, "police");
});

test("fraud intent: victims are routed, questions about the law stay in chat", () => {
  assert.ok(detectCyberFraudIntent("I was scammed, Rs 25000 debited from my account"));
  assert.ok(detectCyberFraudIntent("someone cheated me on WhatsApp and I paid 5000"));
  assert.ok(detectCyberFraudIntent("मेरे साथ ऑनलाइन ठगी हुई, खाते से पैसे कट गए"));
  assert.ok(detectCyberFraudIntent("ஆன்லைன் மோசடியில் பணம் போய்விட்டது"));
  assert.ok(detectCyberFraudIntent("অনলাইনে প্রতারণা করে টাকা নিয়ে গেছে"));
  assert.ok(!detectCyberFraudIntent("What is the punishment for online fraud?"));
  assert.ok(!detectCyberFraudIntent("ऑनलाइन धोखाधड़ी की सजा क्या है?"));
  assert.ok(!detectCyberFraudIntent("My landlord wants to evict me"));
  assert.ok(!detectCyberFraudIntent("fraud"));
});

test("voice questions follow the missing fields, in a fixed order", () => {
  const d = { ...emptyDraft(), moneyLost: true };
  assert.deepEqual(voiceQuestionsFor(d), [
    "incidentDate",
    "amount",
    "transactionRef",
    "fromBank",
    "suspectContact",
    "platform",
  ]);
  const full = extractHeuristicDraft(STORY);
  assert.ok(!voiceQuestionsFor(full).includes("suspectContact"));
  assert.ok(!voiceQuestionsFor(full).includes("amount"));
});

test("spoken answers are appended with English context labels", () => {
  const out = appendVoiceAnswers("I was cheated.", [
    { field: "amount", text: "pachees hazaar" },
    { field: "platform", text: "  " },
  ]);
  assert.match(out, /Additional details:\nTotal amount lost: pachees hazaar$/);
  assert.equal(appendVoiceAnswers("same", []), "same");
});

test("filling from spoken answers never overwrites what the user typed", () => {
  const current = {
    ...emptyDraft(),
    moneyLost: true,
    totalAmount: 30000,
    platform: "Telegram",
    narrativeEnglish: "My own words.",
    transactions: [{ reference: "", amount: 30000, date: "", fromBank: "", toAccount: "" }],
    suspect: { ...emptyDraft().suspect, phones: ["9876543210"] },
  };
  const fresh = {
    ...emptyDraft(),
    moneyLost: true,
    incidentDate: "2026-12-11",
    totalAmount: 25000,
    platform: "WhatsApp",
    narrativeEnglish: "AI narrative including the spoken answers, much longer than before.",
    transactions: [{ reference: "412345678901", amount: 30000, date: "2026-12-11", fromBank: "SBI", toAccount: "" }],
    suspect: { ...emptyDraft().suspect, phones: ["9876543210"], upiIds: ["x@ybl"] },
  };
  const edited = fillEmptyFields(current, fresh, { narrativeEditedByUser: true });
  assert.equal(edited.totalAmount, 30000, "typed amount kept");
  assert.equal(edited.platform, "Telegram", "typed platform kept");
  assert.equal(edited.incidentDate, "2026-12-11", "empty date filled");
  assert.equal(edited.narrativeEnglish, "My own words.", "edited narrative kept");
  assert.deepEqual(edited.suspect.upiIds, ["x@ybl"]);
  assert.equal(edited.suspect.phones.length, 1, "no duplicate phones");
  assert.equal(edited.transactions.length, 1, "answer merged into the existing transaction");
  assert.equal(edited.transactions[0].reference, "412345678901");
  assert.equal(edited.transactions[0].fromBank, "SBI");

  const untouched = fillEmptyFields(current, fresh, { narrativeEditedByUser: false });
  assert.match(untouched.narrativeEnglish, /spoken answers/, "AI narrative refreshed when not edited");
});

test("transaction references must look like references", () => {
  const d = normalizeAiDraft({
    transactions: [
      { reference: "Hello", amount: 100 },
      { reference: "4123 4567 8901", amount: 200 },
      { reference: "I don't know", amount: 300 },
    ],
  });
  assert.deepEqual(
    d.transactions.map((t) => t.reference),
    ["", "412345678901", ""],
    "spoken filler is rejected; spaced digits are accepted"
  );
});

test("voice commands in 5 languages; long stories are never commands", () => {
  const type = (s: string) => {
    const c = parseCyberCommand(s);
    return c ? (c.type === "goto" ? `goto${c.step}` : c.type) : null;
  };
  assert.equal(type("Next"), "next");
  assert.equal(type("Hey Kural, go back"), "back");
  assert.equal(type("read it again"), "read");
  assert.equal(type("call 1930"), "call");
  assert.equal(type("show the evidence"), "goto2");
  assert.equal(type("open the portal"), "goto3");
  assert.equal(type("ask me the questions"), "ask");
  assert.equal(type("stop"), "stop");
  assert.equal(type("what can I say?"), "help");
  assert.equal(type("आगे"), "next");
  assert.equal(type("आगे की कार्रवाई"), "goto4", "Follow-up step name, not 'next'");
  assert.equal(type("सबूत दिखाओ"), "goto2");
  assert.equal(type("पढ़ो"), "read");
  assert.equal(type("पुढे"), "next");
  assert.equal(type("அடுத்து"), "next");
  assert.equal(type("படி"), "read");
  assert.equal(type("পরের ধাপ"), "next");
  assert.equal(type("প্রমাণ"), "goto2");
  assert.equal(
    type("Yesterday a man called me from SBI and took Rs 25000, what should I do next?"),
    null
  );
  assert.equal(type("hello"), null);
});

test("before a story exists, a short story mentioning a call is the story, not a command", () => {
  const story = "एक कॉल आया, 5000 कट गए";
  assert.equal(parseCyberCommand(story)?.type, "call", "without context it looks like a command");
  assert.equal(parseCyberCommand(story, { storyExpected: true }), null);
  assert.equal(parseCyberCommand("I want to file a complaint, someone took 2000", { storyExpected: true }), null);
  assert.equal(parseCyberCommand("call 1930", { storyExpected: true })?.type, "call");
  assert.equal(parseCyberCommand("help", { storyExpected: true })?.type, "help");
});

test("amounts: unit words must end the word; Indian-language currency words count", () => {
  const cases: Record<string, number[]> = {
    "Mere account se Rs 8,000 kat gaye": [8000], // not 80 lakh ("k" of "kat")
    "Rs.500 kept": [500],
    "Rs 5k": [5000],
    "25 hazaar rupaye": [25000],
    "25,000 rupaye chale gaye": [25000],
    "2,500 रुपये": [2500],
    "50 हज़ार रुपये": [50000],
    "1.2 लाख रुपये": [120000],
    "5000 ரூபாய்": [5000],
    "15,000 টাকা": [15000],
    "INR 2,00,000": [200000],
    "4 baje 9876501234 se": [],
    "hours 5000": [],
  };
  for (const [text, expected] of Object.entries(cases)) {
    assert.deepEqual(extractAmounts(text), expected, text);
  }
});

test("bank letter: optional RBI paragraph, partner bank name as fallback", () => {
  const d = extractHeuristicDraft("Rs 5,000 went to fraud@ybl, UTR 412345678901");
  const letter = buildBankLetter(d, "", "KYR Demo Bank (sample partner)");
  assert.match(letter, /RBI\/2017-18\/15 dated 6 July 2017/);
  assert.match(letter, /Keep the next paragraph only if you did not make or approve the payment yourself/);
  assert.match(letter, /KYR Demo Bank/);
});

test("days since incident", () => {
  assert.equal(daysSinceIncident("2026-12-10", "2026-12-12"), 2);
  assert.equal(daysSinceIncident("2026-12-12", "2026-12-12"), 0);
  assert.equal(daysSinceIncident("", "2026-12-12"), null);
  assert.equal(daysSinceIncident("2026-12-20", "2026-12-12"), null);
});

test("share text has the case facts and next steps, no empty fields", () => {
  const d = extractHeuristicDraft(
    "Rs 25,000 went to fraudster99@okaxis, UTR 412345678901. Caller 9876543210."
  );
  const text = buildShareText(d, {
    heading: "H",
    fraudType: "Type",
    date: "Date",
    amount: "Amount",
    reference: "UTR",
    sentTo: "Sent to",
    scammer: "Scammer",
    next: "Call 1930",
  });
  assert.match(text, /UTR: 412345678901/);
  assert.match(text, /fraudster99@okaxis/);
  assert.match(text, /9876543210/);
  assert.ok(text.endsWith("\n\nCall 1930"));
  assert.doesNotMatch(text, /Date:/, "no date line when the date is unknown");
});

test("partners: only listed ids are accepted", () => {
  assert.equal(findPartner("demo-bank")?.kind, "bank");
  assert.equal(findPartner("DEMO-BANK ")?.id, "demo-bank");
  assert.equal(findPartner("sbi"), null);
  assert.equal(findPartner(null), null);
});

test("funnel events: only allow-listed events are counted, and nothing else is accepted", async () => {
  const { POST } = await import("../src/app/api/cyber/route");
  const { NextRequest } = await import("next/server");
  const send = (body: unknown) =>
    POST(
      new NextRequest("http://localhost/api/cyber", {
        method: "POST",
        body: JSON.stringify(body),
        headers: { "Content-Type": "application/json" },
      })
    );
  assert.equal((await send({ action: "event", event: "share" })).status, 200);
  assert.equal((await send({ action: "event", event: "portal_copy" })).status, 200);
  assert.equal((await send({ action: "event", event: "steal_data" })).status, 400);
  assert.equal((await send({ action: "event" })).status, 400);
});
