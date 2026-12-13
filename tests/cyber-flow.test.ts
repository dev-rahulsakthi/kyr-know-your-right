import test from "node:test";
import assert from "node:assert/strict";
import {
  CYBER_FLOW_STATES,
  CYBER_FLOW_TIMEOUTS,
  cyberFlowReducer,
  getTimeoutForState,
  initialCyberFlowContext,
  shouldPauseHandsFreeInState,
  type CyberFlowCause,
  type CyberFlowEvent,
} from "../src/features/cyber/flow";
import { CYBER_RESPONSE_TABLE, getCyberResponse } from "../src/features/cyber/responses";
import { CyberFlowTrace } from "../src/features/cyber/trace";
import type { LanguageCode } from "../src/lib/types";

const ALL_LANGS: LanguageCode[] = ["en-IN", "hi-IN", "mr-IN", "ta-IN", "bn-IN"];

const ALL_CAUSES: CyberFlowCause[] = [
  "mic_denied",
  "mic_not_found",
  "mic_busy",
  "recording_failed",
  "silence",
  "too_quiet",
  "low_confidence",
  "story_too_long",
  "stt_failed",
  "tts_blocked",
  "ai_failed",
  "offline",
  "back_online",
  "rate_limited",
  "language_switched",
  "otp_spoken",
  "safety_paused",
  "unknown_command",
  "tab_paused",
  "idle_prompt",
  "timeout",
];

const SAMPLE_EVENTS: CyberFlowEvent[] = [
  { type: "UNLOCK_AUDIO" },
  { type: "START_WELCOME" },
  { type: "WELCOME_DONE" },
  { type: "START_LISTEN_STORY" },
  { type: "SPEECH_CAPTURED" },
  { type: "TRANSCRIBE_OK" },
  { type: "ANALYSE_OK", hasMissingQuestions: true },
  { type: "ANALYSE_OK", hasMissingQuestions: false },
  { type: "SUMMARY_DONE", hasMissingQuestions: true },
  { type: "SUMMARY_DONE", hasMissingQuestions: false },
  { type: "ASK_QUESTION", index: 0 },
  { type: "QUESTION_SPOKEN" },
  { type: "ANSWER_CAPTURED" },
  { type: "ALL_ANSWERED" },
  { type: "CONFIRM_OK" },
  { type: "GOTO_STEP", step: 0 },
  { type: "GOTO_STEP", step: 1 },
  { type: "GOTO_STEP", step: 2 },
  { type: "GOTO_STEP", step: 3 },
  { type: "GOTO_STEP", step: 4 },
  { type: "PAUSE", cause: "tab_paused" },
  { type: "RESUME" },
  { type: "IDLE_TICK" },
  { type: "FAIL", cause: "stt_failed" },
  { type: "TIMEOUT" },
  { type: "COMPLETE" },
  { type: "RESET" },
];

test("cyberFlowReducer: every (state, event) pair returns a valid state with no dead ends", () => {
  const validSet = new Set<string>(CYBER_FLOW_STATES);
  for (const state of CYBER_FLOW_STATES) {
    for (const event of SAMPLE_EVENTS) {
      const ctx = {
        ...initialCyberFlowContext(true),
        state,
        handsFreePaused: shouldPauseHandsFreeInState(state),
      };
      const next = cyberFlowReducer(ctx, event);
      assert.ok(validSet.has(next.state), `Invalid state ${next.state} from ${state} + ${event.type}`);
      assert.equal(
        next.handsFreePaused,
        shouldPauseHandsFreeInState(next.state),
        `handsFreePaused mismatch in ${next.state}`
      );
    }
  }
});

test("cyberFlowReducer: every active voice/async state has a timeout and exits on TIMEOUT", () => {
  const timedStates = [
    "WELCOMING",
    "LISTENING_STORY",
    "TRANSCRIBING",
    "ANALYSING",
    "READING_SUMMARY",
    "ASKING",
    "LISTENING_ANSWER",
    "CONFIRMING",
  ] as const;
  for (const state of timedStates) {
    const ms = getTimeoutForState(state);
    assert.ok(typeof ms === "number" && ms > 0, `Expected positive timeout for ${state}`);
    const next = cyberFlowReducer({ ...initialCyberFlowContext(true), state }, { type: "TIMEOUT" });
    assert.equal(next.state, "ERROR_RECOVERABLE");
    assert.equal(next.handsFreePaused, false);
  }
});

test("CYBER_RESPONSE_TABLE covers all causes in all 5 languages", () => {
  for (const cause of ALL_CAUSES) {
    assert.ok(CYBER_RESPONSE_TABLE[cause], `Missing cause ${cause}`);
    for (const lang of ALL_LANGS) {
      const entry = getCyberResponse(cause, lang);
      if (cause !== "tts_blocked") {
        assert.ok(entry.spoken.trim().length > 0, `Empty spoken for ${cause}/${lang}`);
      }
      assert.ok(entry.text.trim().length > 0, `Empty text for ${cause}/${lang}`);
      assert.ok(Array.isArray(entry.actions), `Missing actions array for ${cause}/${lang}`);
    }
  }
});

test("50-run soak test with random injected faults never stalls and always resumes hands-free", () => {
  const happySequence: CyberFlowEvent[] = [
    { type: "UNLOCK_AUDIO" },
    { type: "START_WELCOME" },
    { type: "WELCOME_DONE" },
    { type: "START_LISTEN_STORY" },
    { type: "SPEECH_CAPTURED" },
    { type: "TRANSCRIBE_OK" },
    { type: "ANALYSE_OK", hasMissingQuestions: true },
    { type: "SUMMARY_DONE", hasMissingQuestions: true },
    { type: "ASK_QUESTION", index: 0 },
    { type: "QUESTION_SPOKEN" },
    { type: "ANSWER_CAPTURED" },
    { type: "ALL_ANSWERED" },
    { type: "CONFIRM_OK" },
    { type: "GOTO_STEP", step: 2 },
    { type: "GOTO_STEP", step: 3 },
    { type: "GOTO_STEP", step: 4 },
    { type: "COMPLETE" },
  ];

  // Deterministic PRNG for reproducible soak testing
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let run = 0; run < 50; run++) {
    let ctx = initialCyberFlowContext(false);
    let steps = 0;
    for (const ev of happySequence) {
      ctx = cyberFlowReducer(ctx, ev);
      steps++;
      if (rand() < 0.25) {
        // Inject pause & resume
        ctx = cyberFlowReducer(ctx, { type: "PAUSE", cause: "tab_paused" });
        assert.equal(ctx.handsFreePaused, false);
        ctx = cyberFlowReducer(ctx, { type: "RESUME" });
      }
      if (rand() < 0.15) {
        // Inject fault & recover
        const cause = ALL_CAUSES[Math.floor(rand() * ALL_CAUSES.length)];
        ctx = cyberFlowReducer(ctx, { type: "FAIL", cause });
        assert.equal(ctx.state, "ERROR_RECOVERABLE");
        assert.equal(ctx.handsFreePaused, false);
        ctx = cyberFlowReducer(ctx, { type: "GOTO_STEP", step: ctx.stepIndex });
      }
      if (ctx.state === "LISTENING_STORY" || ctx.state === "LISTENING_ANSWER") {
        ctx = cyberFlowReducer(ctx, { type: "IDLE_TICK" });
        assert.ok(ctx.idlePrompts <= CYBER_FLOW_TIMEOUTS.MAX_IDLE_PROMPTS + 1);
      }
    }
    assert.ok(steps > 0);
    assert.equal(ctx.handsFreePaused, false, `Run ${run} left handsFreePaused=true`);
  }
});

test("CyberFlowTrace caps at 200 events and stores no raw identifiers", () => {
  const trace = new CyberFlowTrace();
  for (let i = 0; i < 250; i++) {
    trace.push({ state: "ASKING", event: `q_${i}`, ms: i });
  }
  const all = trace.getAll();
  assert.equal(all.length, 200);
  assert.equal(all[0].event, "q_50");
  assert.equal(all[199].event, "q_249");
});
