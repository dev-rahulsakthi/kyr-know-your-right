import { parseCyberCommand } from "../../lib/cyber/builders";
import { hasEmergencySignal, hasSelfHarmSignal } from "../../lib/safety";
import type { LanguageCode } from "../../lib/types";
import { classifyChatIntent, type ChatIntent } from "./intent-router";
import {
  CYBER_QUESTION_TREE,
  GUIDANCE_PLANS,
  extractFieldsFromText,
  getCategoryMeta,
  getNextQuestion,
  getProgressCounts,
  isRecentLossText,
  validateQuestionAnswer,
  type AnswerStatus,
  type CapturedAnswer,
  type CyberCategoryId,
  type QuestionConfig,
} from "./question-engine";

export interface CyberChatState {
  active: boolean;
  pausedForTopicSwitch: boolean;
  pausedForSafety: boolean;
  awaitingClarify: boolean;
  category: CyberCategoryId;
  answers: Record<string, CapturedAnswer>;
  pendingConfirm: { question: QuestionConfig; value: string } | null;
  followUpAskedField: string | null;
  recentLossAlert: boolean;
  completed: boolean;
  storyText: string;
}

export interface CyberChatBotReply {
  kind:
    | "text"
    | "urgency_1930"
    | "question"
    | "confirm_value"
    | "summary_checklist"
    | "safety_pause"
    | "clarify";
  text: string;
  hint?: string;
  chips?: string[];
  question?: QuestionConfig;
  category?: CyberCategoryId;
  answers?: Record<string, CapturedAnswer>;
}

export interface CyberChatTurnResult {
  action: "handled" | "switch_topic" | "not_cyber";
  switchIntent?: ChatIntent;
  nextState: CyberChatState;
  replies: CyberChatBotReply[];
  credentialWarning?: boolean;
}

export function initialCyberChatState(): CyberChatState {
  return {
    active: false,
    pausedForTopicSwitch: false,
    pausedForSafety: false,
    awaitingClarify: false,
    category: "other",
    answers: {},
    pendingConfirm: null,
    followUpAskedField: null,
    recentLossAlert: false,
    completed: false,
    storyText: "",
  };
}

function summarizeExtracted(answers: Record<string, CapturedAnswer>): string {
  const parts = Object.values(answers)
    .filter((a) => a.status === "answered" && a.value)
    .map((a) => `${a.label}: ${a.value}`);
  return parts.join(" · ");
}

export function startCyberChatFlow(
  prevState: CyberChatState,
  rawText: string,
  lang: LanguageCode = "en-IN"
): CyberChatTurnResult {
  const extracted = extractFieldsFromText(rawText, lang);
  const recentLoss = prevState.recentLossAlert || isRecentLossText(rawText);
  const replies: CyberChatBotReply[] = [];

  if (recentLoss) {
    replies.push({
      kind: "urgency_1930",
      text: "Call 1930 now and ask your bank to freeze the transaction. The first hours matter most.",
    });
  }

  const catMeta = getCategoryMeta(extracted.category);
  const extractedSummary = summarizeExtracted(extracted.answers);
  const introText = extractedSummary
    ? `I'm sorry this happened. This sounds like ${catMeta.label}. I understood: ${extractedSummary}. Let's fill in the remaining details.`
    : `I'm sorry this happened. This sounds like ${catMeta.label}. I'll ask a few quick questions so we can prepare your complaint details.`;

  replies.push({
    kind: "text",
    text: introText,
  });

  const nextQ = getNextQuestion(extracted.category, extracted.answers);
  const nextState: CyberChatState = {
    ...prevState,
    active: true,
    pausedForTopicSwitch: false,
    pausedForSafety: false,
    awaitingClarify: false,
    category: extracted.category,
    answers: extracted.answers,
    pendingConfirm: null,
    followUpAskedField: null,
    recentLossAlert: recentLoss,
    completed: !nextQ,
    storyText: extracted.sanitizedText,
  };

  if (nextQ) {
    replies.push({
      kind: "question",
      text: nextQ.prompt,
      hint: nextQ.whyWeAsk,
      chips: [...nextQ.quickChips, "Skip", "I don't know"],
      question: nextQ,
      category: extracted.category,
    });
  } else {
    replies.push(buildSummaryReply(extracted.category, extracted.answers));
  }

  return {
    action: "handled",
    nextState,
    replies,
    credentialWarning: extracted.credentialDetected,
  };
}

function buildSummaryReply(
  category: CyberCategoryId,
  answers: Record<string, CapturedAnswer>
): CyberChatBotReply {
  const catMeta = getCategoryMeta(category);
  const plan = GUIDANCE_PLANS[category];
  return {
    kind: "summary_checklist",
    text: `Here is your prepared summary for ${catMeta.label} and your next steps in order. ${plan.steps[0]}`,
    category,
    answers,
  };
}

export function commitCyberAnswerInState(
  state: CyberChatState,
  field: string,
  label: string,
  value: string,
  status: AnswerStatus
): { nextState: CyberChatState; replies: CyberChatBotReply[] } {
  const nextAnswers: Record<string, CapturedAnswer> = {
    ...state.answers,
    [field]: { field, label, value, status },
  };
  const nextQ = getNextQuestion(state.category, nextAnswers);
  const replies: CyberChatBotReply[] = [];

  if (nextQ) {
    replies.push({
      kind: "question",
      text: nextQ.prompt,
      hint: nextQ.whyWeAsk,
      chips: [...nextQ.quickChips, "Skip", "I don't know"],
      question: nextQ,
      category: state.category,
    });
  } else {
    replies.push(buildSummaryReply(state.category, nextAnswers));
  }

  return {
    nextState: {
      ...state,
      answers: nextAnswers,
      pendingConfirm: null,
      followUpAskedField: null,
      completed: !nextQ,
    },
    replies,
  };
}

export function handleCyberChatTurn(
  state: CyberChatState,
  rawText: string,
  lang: LanguageCode = "en-IN"
): CyberChatTurnResult {
  const trimmed = rawText.trim();

  // Safety / distress check first
  if (hasSelfHarmSignal(trimmed) || hasEmergencySignal(trimmed)) {
    return {
      action: "handled",
      nextState: { ...state, pausedForSafety: true },
      replies: [
        {
          kind: "safety_pause",
          text: "Your safety matters most right now. Please call 112 for immediate emergency help or 1930 for cyber fraud support. We can continue whenever you are ready.",
          chips: ["Continue fraud details"],
        },
      ],
    };
  }

  // If not yet in cyber flow, run intent router
  if (!state.active || state.pausedForTopicSwitch) {
    if (state.pausedForTopicSwitch && /continue|resume|fraud details/i.test(trimmed)) {
      const nextQ = getNextQuestion(state.category, state.answers);
      return {
        action: "handled",
        nextState: { ...state, active: true, pausedForTopicSwitch: false },
        replies: nextQ
          ? [
              {
                kind: "question",
                text: nextQ.prompt,
                hint: nextQ.whyWeAsk,
                chips: [...nextQ.quickChips, "Skip", "I don't know"],
                question: nextQ,
                category: state.category,
              },
            ]
          : [buildSummaryReply(state.category, state.answers)],
      };
    }

    const intentRes = classifyChatIntent(trimmed);
    if (intentRes.intent === "CYBER_FRAUD") {
      return startCyberChatFlow(state, trimmed, lang);
    }
    if (intentRes.intent === "AMBIGUOUS") {
      return {
        action: "handled",
        nextState: { ...state, awaitingClarify: true },
        replies: [
          {
            kind: "clarify",
            text: "I can help with that. Is this about losing money or a suspicious call, link, or account?",
            chips: [
              "Yes, I lost money",
              "It's a suspicious call or link",
              "No, ask a general question",
            ],
          },
        ],
      };
    }
    if (state.awaitingClarify && /yes|lost money|suspicious call|link/i.test(trimmed)) {
      return startCyberChatFlow(state, trimmed, lang);
    }
    return {
      action: "not_cyber",
      switchIntent: intentRes.intent,
      nextState: { ...state, awaitingClarify: false },
      replies: [],
    };
  }

  // Mid-flow: check for "stop"
  const cmd = parseCyberCommand(trimmed);
  if (cmd?.type === "stop") {
    return {
      action: "handled",
      nextState: { ...state, pausedForSafety: true },
      replies: [
        {
          kind: "safety_pause",
          text: "I have paused the questions. Take your time — you can call 1930 anytime, or tap below when you are ready to continue.",
          chips: ["Continue fraud details"],
        },
      ],
    };
  }

  if (state.pausedForSafety && /continue|resume/i.test(trimmed)) {
    const nextQ = getNextQuestion(state.category, state.answers);
    return {
      action: "handled",
      nextState: { ...state, pausedForSafety: false },
      replies: nextQ
        ? [
            {
              kind: "question",
              text: nextQ.prompt,
              hint: nextQ.whyWeAsk,
              chips: [...nextQ.quickChips, "Skip", "I don't know"],
              question: nextQ,
              category: state.category,
            },
          ]
        : [buildSummaryReply(state.category, state.answers)],
    };
  }

  // Mid-flow: check if user is switching topics to Case status / Check records / Help
  const midIntent = classifyChatIntent(trimmed);
  if (
    midIntent.intent === "CASE_STATUS" ||
    midIntent.intent === "CHECK_RECORDS" ||
    midIntent.intent === "HELP"
  ) {
    return {
      action: "switch_topic",
      switchIntent: midIntent.intent,
      nextState: { ...state, pausedForTopicSwitch: true },
      replies: [],
    };
  }

  // Handle Yes / Change confirmation if pending
  if (state.pendingConfirm) {
    if (cmd?.type === "yes" || /^yes$/i.test(trimmed)) {
      const res = commitCyberAnswerInState(
        state,
        state.pendingConfirm.question.field,
        state.pendingConfirm.question.label,
        state.pendingConfirm.value,
        "answered"
      );
      return { action: "handled", ...res };
    }
    if (cmd?.type === "no" || cmd?.type === "correct" || /^change$/i.test(trimmed)) {
      return {
        action: "handled",
        nextState: { ...state, pendingConfirm: null },
        replies: [
          {
            kind: "question",
            text: `Okay, please share ${state.pendingConfirm.question.label.toLowerCase()} again.`,
            hint: state.pendingConfirm.question.whyWeAsk,
            chips: [...state.pendingConfirm.question.quickChips, "Skip", "I don't know"],
            question: state.pendingConfirm.question,
            category: state.category,
          },
        ],
      };
    }
  }

  const currentQ = getNextQuestion(state.category, state.answers);
  if (!currentQ) {
    return {
      action: "handled",
      nextState: { ...state, completed: true },
      replies: [buildSummaryReply(state.category, state.answers)],
    };
  }

  // Redact sensitive credentials immediately
  const extracted = extractFieldsFromText(trimmed, lang);
  const clean = extracted.sanitizedText;
  if (!clean && extracted.credentialDetected) {
    return {
      action: "handled",
      nextState: state,
      credentialWarning: true,
      replies: [
        {
          kind: "text",
          text: "Please never share your OTP, PIN, CVV, card number, or Aadhaar. I removed it for your safety.",
        },
        {
          kind: "question",
          text: currentQ.prompt,
          hint: currentQ.whyWeAsk,
          chips: [...currentQ.quickChips, "Skip", "I don't know"],
          question: currentQ,
          category: state.category,
        },
      ],
    };
  }

  if (cmd?.type === "skip" || /^skip$/i.test(clean)) {
    const res = commitCyberAnswerInState(state, currentQ.field, currentQ.label, "", "skipped");
    return { action: "handled", ...res, credentialWarning: extracted.credentialDetected };
  }

  if (/^(i )?don.?t (know|remember|have)/i.test(clean)) {
    const res = commitCyberAnswerInState(
      state,
      currentQ.field,
      currentQ.label,
      "Not sure",
      "not_sure"
    );
    return { action: "handled", ...res, credentialWarning: extracted.credentialDetected };
  }

  // Validate vague/invalid answer once before accepting
  const check = validateQuestionAnswer(currentQ.inputMode, clean);
  if (!check.valid && check.followUpPrompt && state.followUpAskedField !== currentQ.field) {
    return {
      action: "handled",
      nextState: { ...state, followUpAskedField: currentQ.field },
      credentialWarning: extracted.credentialDetected,
      replies: [
        {
          kind: "question",
          text: check.followUpPrompt,
          hint: currentQ.whyWeAsk,
          chips: ["Skip", "I don't know"],
          question: currentQ,
          category: state.category,
        },
      ],
    };
  }

  // Quick-chip exact matches skip confirmation; spoken/typed answers confirm in one line
  const isExactChip = currentQ.quickChips.some(
    (c) => c.toLowerCase() === clean.toLowerCase()
  );
  if (isExactChip) {
    const res = commitCyberAnswerInState(
      state,
      currentQ.field,
      currentQ.label,
      check.formatted,
      "answered"
    );
    return { action: "handled", ...res, credentialWarning: extracted.credentialDetected };
  }

  return {
    action: "handled",
    nextState: {
      ...state,
      pendingConfirm: { question: currentQ, value: check.formatted },
      followUpAskedField: null,
    },
    credentialWarning: extracted.credentialDetected,
    replies: [
      {
        kind: "confirm_value",
        text: `I understood: ${check.formatted}. Correct?`,
        chips: ["Yes", "Change"],
        question: currentQ,
      },
    ],
  };
}

export function getCyberChatProgress(state: CyberChatState): { answered: number; total: number } {
  return getProgressCounts(state.category, state.answers);
}

export function getCyberCapturedList(state: CyberChatState): CapturedAnswer[] {
  const tree = CYBER_QUESTION_TREE[state.category] ?? CYBER_QUESTION_TREE.other;
  return tree.map((q) => state.answers[q.field]).filter((x): x is CapturedAnswer => Boolean(x));
}
