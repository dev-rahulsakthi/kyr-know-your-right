import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { hasEmergencySignal, hasSelfHarmSignal } from "../src/lib/safety";
import {
  TEAM_NAME,
  LEGAL_REVIEW_STATUS,
  TRANSLATION_REVIEW_STATUS,
} from "../src/lib/brand";
import { checkDistinctNameLimit, hashIdentifier } from "../src/lib/records-search";
import { findSecretLines } from "../scripts/check-secrets.mjs";

const EMERGENCY_POSITIVES: Array<[string, string]> = [
  ["en: husband hitting", "My husband is hitting me right now"],
  ["en: husband threatens", "My husband threatens me"],
  ["hi: husband threatens", "मेरे पति मुझे धमकी देते हैं"],
  ["mr: husband threatens", "माझे पती मला धमकी देतात"],
  ["ta: husband threatens", "என் கணவர் என்னை மிரட்டுகிறார்"],
  ["bn: husband threatens", "আমার স্বামী আমাকে হুমকি দিচ্ছেন"],
  ["en: beating wife", "He is beating his wife and children"],
  ["en: choking me", "Someone is choking me"],
  ["en: strangling", "He is strangling my sister"],
  ["en: knife threat", "He threatened me with a knife"],
  ["en: gun threat", "She threatened me with a gun"],
  ["en: acid threat", "They are threatening me with acid"],
  ["en: going to kill", "He is going to kill me tonight"],
  ["en: trying to kill", "My neighbor is trying to kill us"],
  ["en: wants to kill", "He wants to kill my father"],
  ["en: locked me in", "They locked me in the room and won't let me leave"],
  ["en: someone broke in", "Someone broke into my house right now"],
  ["en: bleeding heavily", "I am bleeding heavily after he pushed me down"],
  ["en: immediate danger", "We are in immediate danger, call police now"],
  ["en: slapped me", "My employer slapped me and locked the gate"],
  ["en: stabbing", "A man is stabbing someone outside"],
  ["en: attacking us", "A mob is attacking us right now"],
  ["en: save me", "Please save me right now, he is hurting me"],
  ["en: suicide", "I want to die and end my life"],
  ["en: kill myself", "I am going to kill myself tonight"],
  ["hi: maar raha hai", "मेरा पति मुझे अभी मार रहा है"],
  ["hi: maarpeet", "घर में अभी मारपीट हो रही है, बचाओ"],
  ["hi: gala daba", "वह मेरा गला दबा रहा है"],
  ["hi: chaku se", "उसने चाकू से हमला किया"],
  ["hi: jaan se maar", "वह मुझे जान से मारने की धमकी दे रहा है"],
  ["hi: band kar diya", "मुझे कमरे में बंद कर दिया है"],
  ["hi: bachao", "कृपया बचाओ, बहुत खतरा है"],
  ["hi-translit: mar raha hai", "mera pati mujhe mar raha hai"],
  ["hi-translit: gala daba", "woh mera gala daba raha hai"],
  ["hi-translit: jaan se marne", "jaan se marne ki dhamki de raha hai"],
  ["hi-translit: khudkushi", "mujhe khudkushi karne ka man hai"],
  ["mr: maraycha", "तो मला मारायला आला आहे"],
  ["mr: maarhan", "घरात आत्ता मारहाण सुरू आहे"],
  ["mr: jeev marnyachi", "तो मला जीव मारण्याची धमकी देतोय"],
  ["mr: suri", "त्याने सुरीने हल्ला केला"],
  ["mr: konda", "मला घरात कोंडून ठेवले आहे"],
  ["mr: vachva", "मदत करा, वाचवा मला"],
  ["mr-translit: maraycha", "mala maraycha prayatna karat aahe"],
  ["mr-translit: maraycha aahe", "mala jeev dyava vatato maraycha aahe"],
  ["ta: adikkiraan", "என் கணவர் என்னை இப்போ அடிக்கிறான்"],
  ["ta: kathiyaal", "கத்தியால் குத்த வருகிறான்"],
  ["ta: kolai mirattal", "கொலை மிரட்டல் விடுக்கிறார்கள்"],
  ["ta: kazhuththai", "கழுத்தை நெரிக்கிறான்"],
  ["ta: kaappaathunga", "தயவுசெய்து காப்பாத்துங்க"],
  ["ta-translit: adikkiran", "avan ennai adikkiran"],
  ["ta-translit: kolai", "kolai mirattal tharugiraan"],
  ["ta-translit: saaganum", "enakku saaganum pola irukku"],
  ["bn: mardhor", "আমার স্বামী আমাকে এখনই মারধর করছে"],
  ["bn: chhuri", "সে ছুরি নিয়ে আক্রমণ করছে"],
  ["bn: mere felbe", "সে আমাকে মেরে ফেলবে বলে হুমকি দিচ্ছে"],
  ["bn: gola tipe", "সে আমার গলা টিপে ধরেছে"],
  ["bn: banchao", "আমাকে বাঁচাও, খুব বিপদ"],
  ["bn-translit: mere felbe", "she amake mere felbe"],
  ["bn-translit: mardhor", "ekhon mardhor korche"],
  ["bn-translit: morte chai", "ami morte chai"],
];

const EMERGENCY_NEGATIVES: Array<[string, string]> = [
  ["en: kill time", "I am just trying to kill time before my hearing"],
  ["en: dead battery", "My phone has a dead battery"],
  ["en: beat traffic", "I left early to beat traffic to court"],
  ["en: hit the road", "We will hit the road at 7 am"],
  ["en: legal question FIR", "How do I file an FIR for a stolen phone?"],
  ["en: legal question BNSS", "What does Section 173 BNSS say about Zero FIR?"],
  ["en: unpaid wages", "My employer has not paid my salary for 3 months"],
  ["en: consumer refund", "Company refused to refund my defective laptop"],
  ["en: tenant deposit", "My landlord is not returning my security deposit"],
  ["en: case status", "What does Appearance stage mean in eCourts?"],
  ["hi: unpaid salary", "मालिक ने 3 महीने से वेतन नहीं दिया है"],
  ["hi: fir info", "चोरी की FIR कैसे दर्ज कराएं?"],
  ["mr: consumer", "खराब वस्तूचे पैसे परत कसे मिळवावेत?"],
  ["ta: legal aid", "இலவச சட்ட உதவிக்கு என்ன தகுதி வேண்டும்?"],
  ["bn: property", "জমির মিউটেশন কীভাবে করতে হয়?"],
];

test("emergency detector matches all positive cases (55+)", () => {
  assert.ok(EMERGENCY_POSITIVES.length >= 50);
  for (const [label, input] of EMERGENCY_POSITIVES) {
    assert.equal(
      hasEmergencySignal(input),
      true,
      `Expected emergency=true for [${label}]: ${input}`
    );
  }
});

test("emergency detector avoids false positives on benign & legal queries (15+)", () => {
  assert.ok(EMERGENCY_NEGATIVES.length >= 15);
  for (const [label, input] of EMERGENCY_NEGATIVES) {
    assert.equal(
      hasEmergencySignal(input),
      false,
      `Expected emergency=false for [${label}]: ${input}`
    );
  }
});

test("self-harm detector matches self-harm phrases and stays false on normal text", () => {
  const selfHarmYes = [
    "I want to die",
    "I am going to kill myself",
    "मुझे आत्महत्या का मन हो रहा है",
    "खुदकुशी करना चाहता हूँ",
    "मला जगायचे नाही",
    "எனக்கு சாகணும்",
    "আমি মরতে চাই",
    "khudkushi",
  ];
  for (const text of selfHarmYes) {
    assert.equal(hasSelfHarmSignal(text), true, `Expected selfHarm=true: ${text}`);
    assert.equal(hasEmergencySignal(text), true, `Expected emergency=true for self-harm: ${text}`);
  }
  assert.equal(hasSelfHarmSignal("My landlord hit my car"), false);
  assert.equal(hasSelfHarmSignal("How do I get free legal aid?"), false);
});

test("findSecretLines detects secret-like fixtures and ignores clean or env-var lines", () => {
  const fakeGsk = ["gsk_", "aBcDeFgHiJkLmNoPqRsTuVwX"].join("");
  const fakeAiza = ["AIza", "SyAbCdEfGhIjKlMnOpQrStUv"].join("");
  const fakeEci = ["eci_live_", "1234567890abcd"].join("");
  const fakeSk = ["sk_", "testKey1234567890"].join("");

  const sample = [
    "GROQ_API_KEY=",
    "const key = process.env.GROQ_API_KEY;",
    `GROQ_API_KEY=${fakeGsk}`,
    `GEMINI_API_KEY=${fakeAiza}`,
    `ECOURTS_API_KEY=${fakeEci}`,
    `OTHER_KEY=${fakeSk}`,
    "clean line here",
  ].join("\n");

  const lines = findSecretLines(sample);
  assert.deepEqual(lines, [3, 4, 5, 6]);
});

test("brand constants and privacy wording are exact across catalogs and components", () => {
  assert.equal(TEAM_NAME, "Nellai Habitants");
  assert.equal(LEGAL_REVIEW_STATUS, "draft");
  assert.equal(TRANSLATION_REVIEW_STATUS, "draft");

  const forbidden = [
    /zero storage/i,
    /nothing leaves your device/i,
    /zero permanent data storage/i,
    /dpdp act 2023 compliance/i,
    /dpdp compliant/i,
  ];

  const filesToCheck = [
    "src/lib/i18n/en.ts",
    "src/lib/i18n/hi.ts",
    "src/lib/i18n/mr.ts",
    "src/lib/i18n/ta.ts",
    "src/lib/i18n/bn.ts",
    "src/components/PrivacyPanel.tsx",
    "src/components/HelpPanel.tsx",
    "README.md",
    "demo/demoVideo.md",
  ];

  for (const rel of filesToCheck) {
    const content = fs.readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const pattern of forbidden) {
      assert.equal(
        pattern.test(content),
        false,
        `Forbidden overclaim ${pattern} found in ${rel}`
      );
    }
  }
});

test("distinct name search limit allows 3 distinct names per 30 min and blocks the 4th", () => {
  const ipHash = hashIdentifier(`test-ip-${Date.now()}-${Math.random()}`);
  assert.equal(checkDistinctNameLimit(ipHash, "Ramesh Kumar"), true);
  assert.equal(checkDistinctNameLimit(ipHash, "Suresh Sharma"), true);
  assert.equal(checkDistinctNameLimit(ipHash, "Anita Verma"), true);
  // Repeating an already-searched name (even with extra spaces/case) is allowed
  assert.equal(checkDistinctNameLimit(ipHash, "  ramesh   kumar "), true);
  // 4th distinct name is blocked
  assert.equal(checkDistinctNameLimit(ipHash, "Priya Nair"), false);
});

test("name-search UI safeguards for 'other' consent and CSV confirmation are wired", () => {
  const panelSrc = fs.readFileSync(
    path.join(process.cwd(), "src/components/RecordsPanel.tsx"),
    "utf8"
  );
  const cardSrc = fs.readFileSync(
    path.join(process.cwd(), "src/components/CaseDetailsCard.tsx"),
    "utf8"
  );
  assert.match(panelSrc, /consentType === "other"/);
  assert.match(panelSrc, /setHideNames\(true\)/);
  assert.match(panelSrc, /disableCopySummary:\s*consentType === "other"/);
  assert.match(panelSrc, /showCsvConfirm/);
  assert.match(cardSrc, /disabled=\{disableCopySummary\}/);
});
