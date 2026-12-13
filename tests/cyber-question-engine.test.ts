import test from "node:test";
import assert from "node:assert/strict";
import {
  handleCyberChatTurn,
  initialCyberChatState,
} from "../src/features/cyber/chat-cyber-flow";
import { classifyChatIntent } from "../src/features/cyber/intent-router";
import {
  CYBER_CATEGORIES,
  CYBER_QUESTION_TREE,
  GUIDANCE_PLANS,
  extractFieldsFromText,
  formatAnswerForField,
  getNextQuestion,
  getProgressCounts,
  isRecentLossText,
  validateQuestionAnswer,
} from "../src/features/cyber/question-engine";

test("all 10 fraud categories have question trees and guidance plans", () => {
  assert.equal(CYBER_CATEGORIES.length, 10);
  for (const cat of CYBER_CATEGORIES) {
    const questions = CYBER_QUESTION_TREE[cat.id];
    assert.ok(Array.isArray(questions) && questions.length >= 4, `Missing questions for ${cat.id}`);
    const plan = GUIDANCE_PLANS[cat.id];
    assert.ok(plan && plan.steps.length >= 3, `Missing guidance steps for ${cat.id}`);
    assert.ok(plan.whatToCarry.length >= 2, `Missing whatToCarry for ${cat.id}`);
    assert.ok(plan.whatToSay.length > 10, `Missing whatToSay for ${cat.id}`);
  }
});

test("intent router classifies CYBER_FRAUD, CASE_STATUS, CHECK_RECORDS, HELP, GENERAL, AMBIGUOUS", () => {
  assert.equal(classifyChatIntent("Someone called pretending to be my bank and took money").intent, "CYBER_FRAUD");
  assert.equal(classifyChatIntent("Check my case status MHPU020056782022").intent, "CASE_STATUS");
  assert.equal(classifyChatIntent("Check my records for cases in my name").intent, "CHECK_RECORDS");
  assert.equal(classifyChatIntent("What is the legal aid helpline number?").intent, "HELP");
  assert.equal(classifyChatIntent("What are tenant rights for security deposit?").intent, "GENERAL");
  assert.equal(classifyChatIntent("I got a weird call today").intent, "AMBIGUOUS");
});

test("sextortion asks safety and platform before amount", () => {
  const sextortionQs = CYBER_QUESTION_TREE.social_sextortion;
  assert.equal(sextortionQs[0].field, "areYouSafe");
  assert.equal(sextortionQs[1].field, "platform");
  assert.notEqual(sextortionQs[0].field, "amount");
});

test("extractFieldsFromText extracts multiple fields from a long story and skips answered questions", () => {
  const story =
    "Yesterday someone called from fake SBI KYC and I lost Rs 25,000 via UPI to fraud99@okaxis UTR 412300000001";
  const res = extractFieldsFromText(story, "en-IN", new Date("2026-12-12T10:00:00Z"));
  assert.equal(res.category, "fake_bank_call");
  assert.equal(res.answers.amount?.value, "₹25,000");
  assert.ok(res.answers.incidentDate?.value.includes("2026-12-11"));
  assert.ok(res.answers.fromBankOrApp?.value.includes("SBI"));
  assert.equal(res.answers.utr?.value, "4123 0000 0001");
  assert.ok(res.answers.suspectContact?.value.includes("fraud99@okaxis"));

  const nextQ = getNextQuestion(res.category, res.answers);
  assert.equal(nextQ?.field, "callerAction");

  const counts = getProgressCounts(res.category, res.answers);
  assert.equal(counts.answered, 5);
  assert.equal(counts.total, 6);
});

test("vague-answer follow-up asks once for invalid UTR or phone, then moves on", () => {
  const utrCheck = validateQuestionAnswer("utr", "12345");
  assert.equal(utrCheck.valid, false);
  assert.ok(utrCheck.followUpPrompt?.includes("12 digits"));

  const phoneCheck = validateQuestionAnswer("contact", "98765");
  assert.equal(phoneCheck.valid, false);
  assert.ok(phoneCheck.followUpPrompt?.includes("10 digits"));
});

test("extractFieldsFromText immediately redacts OTP, PIN, and Aadhaar", () => {
  const story = "My OTP is 482910, PIN is 1234, Aadhaar 998877665544, lost 10000";
  const res = extractFieldsFromText(story, "en-IN");
  assert.equal(res.credentialDetected, true);
  assert.ok(!res.sanitizedText.includes("482910"));
  assert.ok(!res.sanitizedText.includes("998877665544"));
});

test("topic switching mid-flow pauses cyber flow without losing collected answers", () => {
  let state = initialCyberChatState();
  const start = handleCyberChatTurn(
    state,
    "Someone called from fake SBI KYC and I lost Rs 15,000",
    "en-IN"
  );
  assert.equal(start.action, "handled");
  state = start.nextState;
  assert.equal(state.answers.amount?.value, "₹15,000");

  // User switches topic mid-flow to check case status
  const switched = handleCyberChatTurn(state, "Check my case status", "en-IN");
  assert.equal(switched.action, "switch_topic");
  assert.equal(switched.switchIntent, "CASE_STATUS");
  assert.equal(switched.nextState.pausedForTopicSwitch, true);
  // Collected amount is still preserved!
  assert.equal(switched.nextState.answers.amount?.value, "₹15,000");

  // Resume fraud details
  const resumed = handleCyberChatTurn(switched.nextState, "Continue fraud details", "en-IN");
  assert.equal(resumed.action, "handled");
  assert.equal(resumed.nextState.pausedForTopicSwitch, false);
  assert.equal(resumed.nextState.answers.amount?.value, "₹15,000");
});

test("formatAnswerForField normalises spoken Indian amounts and UPI IDs", () => {
  assert.equal(formatAnswerForField("amount", "ten thousand").value, "₹10,000");
  assert.equal(formatAnswerForField("contact", "rahul at oksbi").value, "rahul@oksbi");
  assert.equal(formatAnswerForField("utr", "412300000001").value, "4123 0000 0001");
});

test("isRecentLossText detects recent-loss phrasing", () => {
  assert.equal(isRecentLossText("I lost money in the last few hours"), true);
  assert.equal(isRecentLossText("It happened last month"), false);
});

test("demo OTP question: 'tricked me into sharing an OTP' is not asked again", () => {
  const otp =
    "Someone tricked me into sharing an OTP and stole ₹25,000 from my UPI account 20 minutes ago. What should I do?";
  const res = extractFieldsFromText(otp, "en-IN", new Date("2026-12-13T10:00:00Z"));
  assert.equal(res.category, "otp_sim_swap");
  assert.equal(res.answers.callerAction?.value, "Shared OTP");
  assert.equal(getNextQuestion(res.category, res.answers)?.field, "fromBankOrApp");
  assert.deepEqual(getProgressCounts(res.category, res.answers), { answered: 3, total: 5 });

  const bankCall = extractFieldsFromText(
    "Yesterday someone called from fake SBI KYC and I shared the OTP, lost Rs 25,000",
    "en-IN",
    new Date("2026-12-13T10:00:00Z")
  );
  assert.equal(bankCall.category, "fake_bank_call");
  assert.equal(bankCall.answers.callerAction?.value, "Share OTP");

  // No action mentioned: still asked.
  const none = extractFieldsFromText("I lost Rs 2000 to OTP fraud today", "en-IN");
  assert.equal(none.answers.callerAction, undefined);
});

test("demo questions: OTP theft opens the fraud flow; salary and defective-phone questions stay in chat", () => {
  const otp =
    "Someone tricked me into sharing an OTP and stole ₹25,000 from my UPI account 20 minutes ago. What should I do?";
  assert.equal(classifyChatIntent(otp).intent, "CYBER_FRAUD");
  assert.equal(classifyChatIntent("I gave my OTP to a caller and money went from my bank").intent, "CYBER_FRAUD");
  assert.equal(classifyChatIntent("He stole Rs 5000 through a fake payment link").intent, "CYBER_FRAUD");

  const turn = handleCyberChatTurn(initialCyberChatState(), otp, "en-IN");
  assert.equal(turn.action, "handled");
  assert.equal(turn.replies[0].kind, "urgency_1930");

  for (const q of [
    "My employer has not paid my salary for 3 months, and terminated me yesterday. What are my rights?",
    "An online seller sold me a defective phone and refuses to repair or refund it. What can I do?",
    "My neighbour stole my bicycle. Can I file an FIR?",
    "What is the punishment for sharing someone's OTP under the IT Act?",
  ]) {
    assert.notEqual(classifyChatIntent(q).intent, "CYBER_FRAUD", q);
  }
});
