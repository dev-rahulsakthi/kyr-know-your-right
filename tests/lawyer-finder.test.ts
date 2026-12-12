import test from "node:test";
import assert from "node:assert/strict";
import {
  CASE_TYPE_PROVISIONS,
  LAWYER_CASE_TYPES,
  MAX_ADVOCATES,
  advocateKey,
  aggregateAdvocates,
  buildAdvocateSearchArgs,
  classifyCaseType,
  cleanAdvocateName,
  detectCustody,
  detectLawyerIntent,
  extractPlaceHint,
  legalAidEligibility,
  nextEligibilityQuestion,
  parseComplexes,
  parseDistrictMatches,
  parseLawyerCommand,
  parseYesNo,
} from "../src/lib/lawyer-finder";
import { detectCyberFraudIntent } from "../src/lib/cyber-fraud";

test("lawyer intent: asking for a lawyer in all 5 languages", () => {
  for (const text of [
    "I need a lawyer for my case",
    "how can I get free legal aid",
    "मुझे वकील चाहिए",
    "मुफ्त वकील कैसे मिलेगा",
    "मला वकील पाहिजे",
    "कायदेशीर मदत हवी आहे",
    "எனக்கு வக்கீல் வேண்டும்",
    "இலவச சட்ட உதவி எப்படி பெறுவது",
    "আমার একজন উকিল দরকার",
    "আইনি সহায়তা কোথায় পাব",
    "I want to change my lawyer, need a new one",
  ]) {
    assert.equal(detectLawyerIntent(text), true, text);
  }
});

test("lawyer intent: law questions and one's own lawyer stay in chat", () => {
  for (const text of [
    "what is the punishment for fraud",
    "my lawyer is not answering my calls",
    "मेरे वकील ने फीस ज्यादा ली",
    "IPC 498A is now which section",
    "lawyer",
    "can the police arrest without a warrant",
  ]) {
    assert.equal(detectLawyerIntent(text), false, text);
  }
});

test("lawyer intent does not steal cyber fraud reports", () => {
  const story = "I was cheated online, ₹25,000 went from my account through UPI yesterday";
  assert.equal(detectCyberFraudIntent(story), true);
  assert.equal(detectLawyerIntent(story), false);
});

test("case type: each kind in several languages", () => {
  const cases: Array<[string, string]> = [
    ["my cheque bounced and he won't pay", "cheque"],
    ["चेक बाउंस का केस", "cheque"],
    ["my son needs bail", "bail"],
    ["बेटे की जमानत करानी है", "bail"],
    ["பிணை வேண்டும்", "bail"],
    ["husband is not paying maintenance", "family"],
    ["पति घरेलू हिंसा करता है", "family"],
    ["விவாகரத்து வழக்கு", "family"],
    ["স্বামী খোরপোশ দিচ্ছে না", "family"],
    ["employer has not paid my salary for 3 months", "labour"],
    ["मालक पगार देत नाही", "labour"],
    ["the builder delayed my flat and won't refund", "consumer"],
    ["landlord wants to evict me", "property"],
    ["ज़मीन पर कब्ज़ा कर लिया", "property"],
    ["police filed an FIR against me", "criminal"],
    ["போலீஸ் என் மகனை கைது செய்தது", "criminal"],
    ["someone hacked my account and took money", "cyber"],
    ["I need help", "other"],
  ];
  for (const [text, type] of cases) assert.equal(classifyCaseType(text), type, text);
});

test("custody is detected in 5 languages", () => {
  for (const text of [
    "the police took my son last night",
    "my brother was arrested",
    "पुलिस ने बेटे को हिरासत में लिया",
    "पोलिसांनी भावाला अटक केली",
    "போலீஸ் என் மகனை கைது செய்தது",
    "পুলিশ ছেলেকে গ্রেফতার করেছে",
  ]) {
    assert.equal(detectCustody(text), true, text);
  }
  assert.equal(detectCustody("my landlord wants to evict me"), false);
});

test("every searchable case type has act keys; 'other' has none", () => {
  for (const type of LAWYER_CASE_TYPES) {
    const paths = CASE_TYPE_PROVISIONS[type];
    if (type === "other") assert.equal(paths, null);
    else assert.match(paths ?? "", /^\d{4}\/\d+(\|s\|\w+)?(,\d{4}\/\d+(\|s\|\w+)?)*$/, type);
  }
});

test("place hint from English text", () => {
  assert.equal(extractPlaceHint("I need a lawyer in Pune for a cheque case"), "Pune");
  assert.equal(extractPlaceHint("free lawyer near South Goa please"), "South Goa");
  assert.equal(extractPlaceHint("my son is in Police custody"), "");
  assert.equal(extractPlaceHint("मुझे वकील चाहिए"), "");
});

test("legal aid: one yes is enough; all no is not eligible", () => {
  assert.equal(legalAidEligibility({}), "pending");
  assert.equal(legalAidEligibility({ womanOrChild: "yes" }), "eligible");
  assert.equal(legalAidEligibility({ womanOrChild: "no", specialCategory: "yes" }), "eligible");
  assert.equal(
    legalAidEligibility({ womanOrChild: "no", specialCategory: "no", lowIncome: "no" }),
    "not_eligible"
  );
  assert.equal(
    legalAidEligibility({ womanOrChild: "no", specialCategory: "no", lowIncome: "unsure" }),
    "maybe"
  );
  assert.equal(legalAidEligibility({ womanOrChild: "unsure" }), "pending");
});

test("legal aid: questions stop as soon as the answer is known", () => {
  assert.equal(nextEligibilityQuestion({}), "womanOrChild");
  assert.equal(nextEligibilityQuestion({ womanOrChild: "no" }), "specialCategory");
  assert.equal(nextEligibilityQuestion({ womanOrChild: "no", specialCategory: "unsure" }), "lowIncome");
  assert.equal(nextEligibilityQuestion({ womanOrChild: "yes" }), null);
  assert.equal(nextEligibilityQuestion({ womanOrChild: "no", specialCategory: "no", lowIncome: "no" }), null);
});

test("spoken yes / no / not sure in 5 languages", () => {
  const cases: Array<[string, string | null]> = [
    ["yes", "yes"],
    ["Haan", "yes"],
    ["हाँ", "yes"],
    ["होय", "yes"],
    ["ஆமாம்", "yes"],
    ["হ্যাঁ", "yes"],
    ["no", "no"],
    ["नहीं", "no"],
    ["नाही", "no"],
    ["இல்லை", "no"],
    ["না", "no"],
    ["I don't know", "unsure"],
    ["पता नहीं", "unsure"],
    ["தெரியாது", "unsure"],
    ["the police station is far", null],
  ];
  for (const [text, want] of cases) assert.equal(parseYesNo(text), want, text);
});

test("advocate names are cleaned; non-names dropped", () => {
  assert.equal(cleanAdvocateName("Adv. S.K. Sharma "), "S K Sharma");
  assert.equal(cleanAdvocateName("SHRI RAMESH PATIL"), "Ramesh Patil");
  assert.equal(cleanAdvocateName("Party in person"), "");
  assert.equal(cleanAdvocateName("NA"), "");
  assert.equal(cleanAdvocateName("-"), "");
  assert.equal(cleanAdvocateName("12345"), "");
  assert.equal(cleanAdvocateName("kale pramod abaji"), "Kale Pramod Abaji");
  for (const role of ["Protection Officer", "Public Prosecutor", "A.P.P.", "Govt. Pleader", "Legal Aid Counsel"]) {
    assert.equal(cleanAdvocateName(role), "", role);
  }
  assert.equal(advocateKey("Joshi Nilesh Vinayak"), advocateKey("Nilesh Vinayak Joshi"));
});

test("advocates are counted once per case, both sides, top 5, no ranking words", () => {
  const rows = [
    { petitionerAdvocates: ["Adv. Nilesh Joshi"], respondentAdvocates: ["Priya Kulkarni"], courtName: "CJM, Pune" },
    { petitionerAdvocates: ["JOSHI NILESH"], respondentAdvocates: ["Nilesh Joshi"], courtName: "CJM, Pune" },
    { petitionerAdvocates: ["Priya Kulkarni"], respondentAdvocates: ["Party in person"], courtName: "JMFC, Pune" },
    { petitionerAdvocates: ["Single Appearance"], courtName: "CJM, Pune" },
  ];
  const { advocates, casesScanned, topCourt } = aggregateAdvocates(rows);
  assert.equal(casesScanned, 4);
  assert.equal(topCourt, "CJM, Pune");
  assert.ok(advocates.length <= MAX_ADVOCATES);
  const joshi = advocates.find((a) => advocateKey(a.name) === advocateKey("Nilesh Joshi"));
  assert.equal(joshi?.cases, 2, "same person, once per case");
  assert.ok(advocates.some((a) => a.name === "Priya Kulkarni" && a.cases === 2));
  assert.ok(!advocates.some((a) => a.name === "Single Appearance"), "needs at least 2 cases");
  for (const a of advocates) assert.doesNotMatch(a.name, /best|top|recommended/i);
  const many = { petitionerAdvocates: ["Asha One", "Bina Two", "Chetan Three"], respondentAdvocates: ["Deepa Four", "Esha Five", "Farid Six"] };
  assert.equal(aggregateAdvocates([many, many]).advocates.length, MAX_ADVOCATES);
  assert.deepEqual(aggregateAdvocates([]), { advocates: [], casesScanned: 0, topCourt: "" });
  assert.deepEqual(aggregateAdvocates([{ petitionerAdvocates: "not-an-array-but-ok" }, {}]).casesScanned, 2);
});

test("advocate search args: no names, only fixed act keys and the district", () => {
  const args = buildAdvocateSearchArgs("cheque", "MH", "25", 2026)!;
  assert.equal(args.provisionPaths, "1881/26|s|138");
  assert.equal(args.stateCodes, "MH");
  assert.equal(args.districtCodes, "25");
  assert.equal(args.filingYears, "2026,2025");
  assert.equal(args.courtLevels, "DC");
  for (const banned of ["advocates", "litigants", "petitioners", "respondents", "query"]) {
    assert.equal(banned in args, false, banned);
  }
  assert.equal(buildAdvocateSearchArgs("other", "MH", "25", 2026), null);
});

test("district matches and court complexes from eCourts data", () => {
  const matches = parseDistrictMatches({
    groups: [
      {
        field: "districtCode",
        options: [{ value: "25", label: "Pune", parents: { stateCode: "MH" } }, { value: 7 }],
      },
      { field: "stateCode", options: [{ value: "MH", label: "Maharashtra" }] },
    ],
  });
  assert.deepEqual(matches, [{ stateCode: "MH", districtCode: "25", label: "Pune" }]);
  assert.deepEqual(parseDistrictMatches(null), []);

  const complexes = parseComplexes(
    [
      { courtComplexName: "Akurdi, Criminal Court" },
      { courtComplexName: "Baramati, Dist and Session Court" },
      { courtComplexName: "Pune, District and Sessions Court" },
      { courtComplexName: "Pune, Civil and Criminal Court" },
      { courtComplexName: "" },
    ],
    "Pune"
  );
  assert.equal(complexes[0], "Pune, District and Sessions Court");
  assert.equal(complexes.length, 4);
  assert.deepEqual(parseComplexes({}, "Pune"), []);
});

test("voice commands on the lawyer screen", () => {
  assert.deepEqual(parseLawyerCommand("next"), { type: "next" });
  assert.deepEqual(parseLawyerCommand("Hey Kural, आगे"), { type: "next" });
  assert.deepEqual(parseLawyerCommand("पीछे"), { type: "back" });
  assert.deepEqual(parseLawyerCommand("call 15100"), { type: "call", number: "15100" });
  assert.deepEqual(parseLawyerCommand("call Tele-Law"), { type: "call", number: "14454" });
  assert.deepEqual(parseLawyerCommand("அழை"), { type: "call", number: "15100" });
  assert.deepEqual(parseLawyerCommand("থামো"), { type: "stop" });
  assert.deepEqual(parseLawyerCommand("পড়ে শোনাও"), { type: "read" });
  assert.equal(parseLawyerCommand("my husband has not paid maintenance for a year now"), null);
});
