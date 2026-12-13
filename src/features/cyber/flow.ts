export const CYBER_FLOW_TIMEOUTS = {
  WELCOME_SPEECH_MS: 20_000,
  STORY_LISTEN_MAX_MS: 90_000,
  STORY_SILENCE_STOP_MS: 2_500,
  ANSWER_LISTEN_MAX_MS: 20_000,
  ANSWER_SILENCE_STOP_MS: 2_000,
  TRANSCRIBE_TIMEOUT_MS: 15_000,
  ANALYSE_TIMEOUT_MS: 25_000,
  SPEECH_PLAYBACK_MS: 60_000,
  IDLE_PROMPT_MS: 8_000,
  MAX_IDLE_PROMPTS: 2,
  OFFLINE_BACKOFF_MS: [2_000, 4_000, 8_000, 16_000] as readonly number[],
} as const;

export const CYBER_FLOW_STATES = [
  "IDLE",
  "AUDIO_LOCKED",
  "WELCOMING",
  "LISTENING_STORY",
  "TRANSCRIBING",
  "ANALYSING",
  "READING_SUMMARY",
  "ASKING",
  "LISTENING_ANSWER",
  "CONFIRMING",
  "EVIDENCE",
  "REPORT",
  "FOLLOW_UP",
  "PAUSED",
  "ERROR_RECOVERABLE",
  "DONE",
] as const;

export type CyberFlowState = (typeof CYBER_FLOW_STATES)[number];

export type CyberFlowCause =
  | "mic_denied"
  | "mic_not_found"
  | "mic_busy"
  | "recording_failed"
  | "silence"
  | "too_quiet"
  | "low_confidence"
  | "story_too_long"
  | "stt_failed"
  | "tts_blocked"
  | "ai_failed"
  | "offline"
  | "back_online"
  | "rate_limited"
  | "language_switched"
  | "otp_spoken"
  | "safety_paused"
  | "unknown_command"
  | "tab_paused"
  | "idle_prompt"
  | "timeout";

export interface CyberFlowContext {
  state: CyberFlowState;
  runId: number;
  pausedFromState: CyberFlowState | null;
  questionIndex: number;
  idlePrompts: number;
  retryCount: number;
  errorCause: CyberFlowCause | null;
  handsFreePaused: boolean;
  stepIndex: 0 | 1 | 2 | 3 | 4;
}

export type CyberFlowEvent =
  | { type: "UNLOCK_AUDIO" }
  | { type: "START_WELCOME" }
  | { type: "WELCOME_DONE" }
  | { type: "START_LISTEN_STORY" }
  | { type: "SPEECH_CAPTURED" }
  | { type: "TRANSCRIBE_OK" }
  | { type: "ANALYSE_OK"; hasMissingQuestions: boolean }
  | { type: "SUMMARY_DONE"; hasMissingQuestions: boolean }
  | { type: "ASK_QUESTION"; index: number }
  | { type: "QUESTION_SPOKEN" }
  | { type: "ANSWER_CAPTURED" }
  | { type: "ALL_ANSWERED" }
  | { type: "CONFIRM_OK" }
  | { type: "GOTO_STEP"; step: 0 | 1 | 2 | 3 | 4 }
  | { type: "PAUSE"; cause?: CyberFlowCause }
  | { type: "RESUME" }
  | { type: "IDLE_TICK" }
  | { type: "FAIL"; cause: CyberFlowCause }
  | { type: "TIMEOUT" }
  | { type: "COMPLETE" }
  | { type: "RESET" };

export function initialCyberFlowContext(audioUnlocked = false): CyberFlowContext {
  return {
    state: audioUnlocked ? "IDLE" : "AUDIO_LOCKED",
    runId: 1,
    pausedFromState: null,
    questionIndex: 0,
    idlePrompts: 0,
    retryCount: 0,
    errorCause: null,
    handsFreePaused: false,
    stepIndex: 0,
  };
}

export function getTimeoutForState(state: CyberFlowState): number | null {
  switch (state) {
    case "WELCOMING":
      return CYBER_FLOW_TIMEOUTS.WELCOME_SPEECH_MS;
    case "LISTENING_STORY":
      return CYBER_FLOW_TIMEOUTS.STORY_LISTEN_MAX_MS;
    case "TRANSCRIBING":
      return CYBER_FLOW_TIMEOUTS.TRANSCRIBE_TIMEOUT_MS;
    case "ANALYSING":
      return CYBER_FLOW_TIMEOUTS.ANALYSE_TIMEOUT_MS;
    case "READING_SUMMARY":
    case "ASKING":
    case "CONFIRMING":
      return CYBER_FLOW_TIMEOUTS.SPEECH_PLAYBACK_MS;
    case "LISTENING_ANSWER":
      return CYBER_FLOW_TIMEOUTS.ANSWER_LISTEN_MAX_MS;
    default:
      return null;
  }
}

export function shouldPauseHandsFreeInState(state: CyberFlowState): boolean {
  return (
    state === "WELCOMING" ||
    state === "LISTENING_STORY" ||
    state === "READING_SUMMARY" ||
    state === "ASKING" ||
    state === "LISTENING_ANSWER" ||
    state === "CONFIRMING"
  );
}

function stepToState(step: 0 | 1 | 2 | 3 | 4): CyberFlowState {
  if (step === 0) return "IDLE";
  if (step === 1) return "READING_SUMMARY";
  if (step === 2) return "EVIDENCE";
  if (step === 3) return "REPORT";
  return "FOLLOW_UP";
}

/**
 * Pure deterministic reducer for Cyber fraud help voice flow.
 * Every (state, event) pair returns a valid next context (no dead ends).
 */
export function cyberFlowReducer(
  ctx: CyberFlowContext,
  event: CyberFlowEvent
): CyberFlowContext {
  if (event.type === "RESET") {
    return {
      ...initialCyberFlowContext(true),
      runId: ctx.runId + 1,
    };
  }

  if (event.type === "PAUSE") {
    const resumeTarget =
      ctx.state === "PAUSED" || ctx.state === "ERROR_RECOVERABLE"
        ? ctx.pausedFromState ?? "IDLE"
        : ctx.state;
    return {
      ...ctx,
      state: "PAUSED",
      runId: ctx.runId + 1,
      pausedFromState: resumeTarget,
      errorCause: event.cause ?? null,
      handsFreePaused: false,
    };
  }

  if (event.type === "RESUME") {
    const target = ctx.pausedFromState ?? "IDLE";
    return {
      ...ctx,
      state: target === "PAUSED" ? "IDLE" : target,
      runId: ctx.runId + 1,
      pausedFromState: null,
      idlePrompts: 0,
      errorCause: null,
      handsFreePaused: shouldPauseHandsFreeInState(target),
    };
  }

  if (event.type === "GOTO_STEP") {
    const nextState = stepToState(event.step);
    return {
      ...ctx,
      state: nextState,
      stepIndex: event.step,
      runId: ctx.runId + 1,
      errorCause: null,
      idlePrompts: 0,
      handsFreePaused: shouldPauseHandsFreeInState(nextState),
    };
  }

  if (event.type === "FAIL") {
    return {
      ...ctx,
      state: "ERROR_RECOVERABLE",
      runId: ctx.runId + 1,
      pausedFromState:
        ctx.state === "ERROR_RECOVERABLE" ? ctx.pausedFromState : ctx.state,
      errorCause: event.cause,
      retryCount: ctx.retryCount + 1,
      handsFreePaused: false,
    };
  }

  if (event.type === "TIMEOUT") {
    return {
      ...ctx,
      state: "ERROR_RECOVERABLE",
      runId: ctx.runId + 1,
      pausedFromState:
        ctx.state === "ERROR_RECOVERABLE" ? ctx.pausedFromState : ctx.state,
      errorCause: "timeout",
      retryCount: ctx.retryCount + 1,
      handsFreePaused: false,
    };
  }

  if (event.type === "IDLE_TICK") {
    if (ctx.state !== "LISTENING_STORY" && ctx.state !== "LISTENING_ANSWER") {
      return ctx;
    }
    const nextIdle = ctx.idlePrompts + 1;
    if (nextIdle > CYBER_FLOW_TIMEOUTS.MAX_IDLE_PROMPTS) {
      return {
        ...ctx,
        state: "ERROR_RECOVERABLE",
        runId: ctx.runId + 1,
        pausedFromState: ctx.state,
        errorCause: "silence",
        idlePrompts: nextIdle,
        handsFreePaused: false,
      };
    }
    return {
      ...ctx,
      idlePrompts: nextIdle,
      errorCause: "idle_prompt",
    };
  }

  switch (ctx.state) {
    case "AUDIO_LOCKED":
      if (event.type === "UNLOCK_AUDIO" || event.type === "START_WELCOME") {
        return {
          ...ctx,
          state: "WELCOMING",
          handsFreePaused: true,
          errorCause: null,
        };
      }
      if (event.type === "START_LISTEN_STORY") {
        return {
          ...ctx,
          state: "LISTENING_STORY",
          handsFreePaused: true,
          idlePrompts: 0,
          errorCause: null,
        };
      }
      return ctx;

    case "IDLE":
      if (event.type === "START_WELCOME") {
        return { ...ctx, state: "WELCOMING", handsFreePaused: true, errorCause: null };
      }
      if (event.type === "START_LISTEN_STORY") {
        return {
          ...ctx,
          state: "LISTENING_STORY",
          handsFreePaused: true,
          idlePrompts: 0,
          errorCause: null,
        };
      }
      if (event.type === "SPEECH_CAPTURED") {
        return { ...ctx, state: "TRANSCRIBING", handsFreePaused: false, errorCause: null };
      }
      if (event.type === "TRANSCRIBE_OK") {
        return { ...ctx, state: "ANALYSING", handsFreePaused: false, errorCause: null };
      }
      return ctx;

    case "WELCOMING":
      if (event.type === "WELCOME_DONE" || event.type === "START_LISTEN_STORY") {
        return {
          ...ctx,
          state: "LISTENING_STORY",
          handsFreePaused: true,
          idlePrompts: 0,
          errorCause: null,
        };
      }
      return ctx;

    case "LISTENING_STORY":
      if (event.type === "SPEECH_CAPTURED") {
        return {
          ...ctx,
          state: "TRANSCRIBING",
          handsFreePaused: false,
          idlePrompts: 0,
          errorCause: null,
        };
      }
      if (event.type === "TRANSCRIBE_OK") {
        return { ...ctx, state: "ANALYSING", handsFreePaused: false, errorCause: null };
      }
      return ctx;

    case "TRANSCRIBING":
      if (event.type === "TRANSCRIBE_OK") {
        return { ...ctx, state: "ANALYSING", handsFreePaused: false, errorCause: null };
      }
      if (event.type === "ANSWER_CAPTURED") {
        return { ...ctx, state: "ANALYSING", handsFreePaused: false, errorCause: null };
      }
      return ctx;

    case "ANALYSING":
      if (event.type === "ANALYSE_OK") {
        return {
          ...ctx,
          state: "READING_SUMMARY",
          stepIndex: 1,
          handsFreePaused: true,
          retryCount: 0,
          errorCause: null,
        };
      }
      return ctx;

    case "READING_SUMMARY":
      if (event.type === "SUMMARY_DONE") {
        return {
          ...ctx,
          state: event.hasMissingQuestions ? "ASKING" : "CONFIRMING",
          questionIndex: 0,
          handsFreePaused: true,
          errorCause: null,
        };
      }
      if (event.type === "ASK_QUESTION") {
        return {
          ...ctx,
          state: "ASKING",
          questionIndex: event.index,
          handsFreePaused: true,
        };
      }
      return ctx;

    case "ASKING":
      if (event.type === "QUESTION_SPOKEN") {
        return {
          ...ctx,
          state: "LISTENING_ANSWER",
          handsFreePaused: true,
          idlePrompts: 0,
          errorCause: null,
        };
      }
      return ctx;

    case "LISTENING_ANSWER":
      if (event.type === "ANSWER_CAPTURED") {
        return {
          ...ctx,
          state: "ASKING",
          questionIndex: ctx.questionIndex + 1,
          handsFreePaused: true,
          idlePrompts: 0,
        };
      }
      if (event.type === "ALL_ANSWERED") {
        return {
          ...ctx,
          state: "CONFIRMING",
          handsFreePaused: true,
          idlePrompts: 0,
        };
      }
      return ctx;

    case "CONFIRMING":
      if (event.type === "CONFIRM_OK") {
        return {
          ...ctx,
          state: "EVIDENCE",
          stepIndex: 2,
          handsFreePaused: false,
          errorCause: null,
        };
      }
      return ctx;

    case "EVIDENCE":
      if (event.type === "COMPLETE") {
        return { ...ctx, state: "REPORT", stepIndex: 3, handsFreePaused: false };
      }
      return ctx;

    case "REPORT":
      if (event.type === "COMPLETE") {
        return { ...ctx, state: "FOLLOW_UP", stepIndex: 4, handsFreePaused: false };
      }
      return ctx;

    case "FOLLOW_UP":
      if (event.type === "COMPLETE") {
        return { ...ctx, state: "DONE", handsFreePaused: false };
      }
      return ctx;

    case "PAUSED":
    case "ERROR_RECOVERABLE":
      if (event.type === "START_LISTEN_STORY") {
        return {
          ...ctx,
          state: "LISTENING_STORY",
          handsFreePaused: true,
          idlePrompts: 0,
          errorCause: null,
        };
      }
      if (event.type === "TRANSCRIBE_OK") {
        return {
          ...ctx,
          state: "ANALYSING",
          handsFreePaused: false,
          errorCause: null,
        };
      }
      return ctx;

    case "DONE":
      return ctx;
  }
}
