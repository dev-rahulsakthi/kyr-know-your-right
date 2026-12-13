import {
  buildEcourtsLawyerDirectoryUrl,
  resolveCityFromText,
  resolveIndianState,
  type LawyerSearchResponse,
} from "../../lib/lawyers";

export type LawyerQuestionId =
  | "problem"
  | "location"
  | "courtLevel"
  | "language"
  | "affordability";

export interface LawyerFlowDraft {
  problem?: string;
  location?: string;
  stateCode?: string;
  stateName?: string;
  courtLevel?: string;
  language?: string;
  affordability?: "private" | "free_aid" | "unsure";
}

export interface LawyerFlowSession {
  active: boolean;
  stage: "collecting" | "confirming" | "free_aid" | "results";
  currentQuestionId: LawyerQuestionId | null;
  draft: LawyerFlowDraft;
  skippedIds: LawyerQuestionId[];
}

export interface LawyerQuestionConfig {
  id: LawyerQuestionId;
  prompt: string;
  chips: string[];
}

export const LAWYER_QUESTIONS: LawyerQuestionConfig[] = [
  {
    id: "problem",
    prompt: "What is the problem you need help with?",
    chips: [
      "Criminal / cyber fraud",
      "Family or divorce",
      "Property",
      "Labour or salary",
      "Consumer dispute",
      "Cheque bounce",
      "Other",
    ],
  },
  {
    id: "location",
    prompt: "Which state and city or district do you need the lawyer in?",
    chips: ["Bengaluru", "Chennai", "Mumbai", "Delhi", "Hyderabad", "Kolkata"],
  },
  {
    id: "courtLevel",
    prompt: "Which court level, if known?",
    chips: [
      "District court",
      "High Court",
      "Consumer commission",
      "Labour court",
      "Not sure",
    ],
  },
  {
    id: "language",
    prompt: "What is your preferred language for the lawyer?",
    chips: ["English", "Hindi", "Kannada", "Tamil", "Telugu", "Marathi", "Bengali", "Any"],
  },
  {
    id: "affordability",
    prompt: "Can you afford a private lawyer, or do you need free legal aid?",
    chips: ["Private lawyer", "Need free legal aid", "Not sure"],
  },
];

export interface LawyerChatBotReply {
  kind: "question" | "confirm" | "free_aid" | "results";
  draft: LawyerFlowDraft;
  chips?: string[];
  allowSkip?: boolean;
  searchResult?: LawyerSearchResponse;
  meetingSummary?: string;
  privateMode?: boolean;
}

export function createInitialLawyerSession(seedDraft: LawyerFlowDraft = {}): LawyerFlowSession {
  const session: LawyerFlowSession = {
    active: true,
    stage: "collecting",
    currentQuestionId: null,
    draft: { ...seedDraft },
    skippedIds: [],
  };
  session.currentQuestionId = findNextMissingLawyerQuestion(session);
  if (!session.currentQuestionId) {
    session.stage = session.draft.affordability === "free_aid" ? "free_aid" : "confirming";
  }
  return session;
}

export function extractLawyerDraftFromText(text: string, existing: LawyerFlowDraft = {}): LawyerFlowDraft {
  const next: LawyerFlowDraft = { ...existing };
  const lower = text.toLowerCase();

  if (!next.problem) {
    if (/(cyber|fraud|scam|upi|otp|phishing|hacked|bank\s*call|criminal|fir|police)/i.test(lower)) {
      next.problem = "Criminal / cyber fraud";
    } else if (/(divorce|custody|maintenance|alimony|matrimonial|family|domestic)/i.test(lower)) {
      next.problem = "Family or divorce";
    } else if (/(property|land|tenant|rent|eviction|flat|builder|title|partition)/i.test(lower)) {
      next.problem = "Property";
    } else if (/(salary|wages|labour|labor|pf\b|epf|termination|fired|employment|gratuity)/i.test(lower)) {
      next.problem = "Labour or salary";
    } else if (/(consumer|refund|defective|warranty|insurance|service\s*deficiency)/i.test(lower)) {
      next.problem = "Consumer dispute";
    } else if (/(cheque|check\s*bounce|138\b|ni\s*act|dishonour)/i.test(lower)) {
      next.problem = "Cheque bounce";
    }
  }

  if (!next.stateCode) {
    const resolved = resolveIndianState(text);
    if (resolved) {
      next.stateCode = resolved.code;
      next.stateName = resolved.name;
      if (!next.location) {
        // Preserve city mention if present, otherwise state name
        next.location = text.trim().length <= 45 ? text.trim() : resolved.name;
      }
    }
  }

  if (!next.courtLevel) {
    if (/high\s*court/i.test(lower)) next.courtLevel = "High Court";
    else if (/district\s*court|sessions|magistrate/i.test(lower)) next.courtLevel = "District court";
    else if (/consumer\s*(commission|forum|court)/i.test(lower)) next.courtLevel = "Consumer commission";
    else if (/labour\s*court|industrial\s*tribunal/i.test(lower)) next.courtLevel = "Labour court";
  }

  if (!next.language) {
    const langMatch = lower.match(/\b(english|hindi|kannada|tamil|telugu|marathi|bengali)\b/i);
    if (langMatch) {
      next.language = langMatch[1][0].toUpperCase() + langMatch[1].slice(1).toLowerCase();
    }
  }

  if (!next.affordability) {
    if (/(free\s*legal\s*aid|free\s*aid|cannot\s*afford|can't\s*afford|no\s*money|nalsa|dlsa|legal\s*aid)/i.test(lower)) {
      next.affordability = "free_aid";
    } else if (/(private\s*lawyer|can\s*afford|paid\s*lawyer|hire\s*a\s*lawyer)/i.test(lower)) {
      next.affordability = "private";
    }
  }

  return next;
}

export function findNextMissingLawyerQuestion(session: LawyerFlowSession): LawyerQuestionId | null {
  for (const q of LAWYER_QUESTIONS) {
    if (session.skippedIds.includes(q.id)) continue;
    if (q.id === "problem" && session.draft.problem) continue;
    if (q.id === "location" && (session.draft.location || session.draft.stateCode)) continue;
    if (q.id === "courtLevel" && session.draft.courtLevel) continue;
    if (q.id === "language" && session.draft.language) continue;
    if (q.id === "affordability" && session.draft.affordability) continue;
    return q.id;
  }
  return null;
}

export function getLawyerQuestionConfig(id: LawyerQuestionId): LawyerQuestionConfig {
  return LAWYER_QUESTIONS.find((q) => q.id === id) ?? LAWYER_QUESTIONS[0];
}

export function formatLawyerConfirmationLine(draft: LawyerFlowDraft): string {
  const parts: string[] = [];
  const problem = draft.problem || "legal";
  parts.push(`Looking for a ${problem} lawyer`);
  if (draft.location || draft.stateName) {
    const place =
      draft.location && draft.stateName && !draft.location.toLowerCase().includes(draft.stateName.toLowerCase())
        ? `${draft.location} (${draft.stateName})`
        : draft.location || draft.stateName;
    parts.push(`in ${place}`);
  }
  if (draft.courtLevel && draft.courtLevel !== "Not sure") {
    parts.push(`for ${draft.courtLevel}`);
  }
  if (draft.language && draft.language !== "Any") {
    parts.push(`speaking ${draft.language}`);
  }
  return `${parts.join(" ")}. Correct?`;
}

export function buildFirstMeetingSummary(draft: LawyerFlowDraft): string {
  const lines = [
    "Prepare for your first meeting with a lawyer:",
    `- Matter: ${draft.problem || "To be explained"}`,
    `- Location / Court: ${draft.location || draft.stateName || "Not specified"}${draft.courtLevel ? ` (${draft.courtLevel})` : ""}`,
    `- Preferred language: ${draft.language || "Any"}`,
    "- Bring: chronological timeline of dates, copies of notices/agreements/SMS/screenshots, payment/UTR receipts, and ID proof.",
    "- Questions to ask up front: Bar Council enrolment number, total fee structure (consultation, drafting, per-hearing), expected timeline, and who will appear in court.",
  ];
  return lines.join("\n");
}

export function isSkipOrUnsure(text: string): boolean {
  const normalized = text.trim().toLowerCase();
  return /^(skip|i\s*don'?t\s*know|dont\s*know|not\s*sure|unsure|pass|any|next)$/i.test(normalized);
}

export function applyLawyerAnswer(
  session: LawyerFlowSession,
  rawAnswer: string
): {
  nextSession: LawyerFlowSession;
  action: "ask" | "confirm" | "free_aid" | "search" | "restart";
  question?: LawyerQuestionConfig;
  confirmText?: string;
} {
  const trimmed = rawAnswer.trim();
  const nextSession: LawyerFlowSession = {
    ...session,
    draft: { ...session.draft },
    skippedIds: [...session.skippedIds],
  };

  if (session.stage === "confirming") {
    if (/^(yes|yes,?\s*search|correct|ok|okay|confirm|search|go\s*ahead|हाँ|हां|हो|ஆம்|হ্যাঁ)/i.test(trimmed)) {
      nextSession.stage = "results";
      return { nextSession, action: "search" };
    }
    if (/^(change|change\s*details|edit|no|start\s*over|reset)/i.test(trimmed)) {
      const restarted = createInitialLawyerSession({});
      const q = restarted.currentQuestionId ? getLawyerQuestionConfig(restarted.currentQuestionId) : LAWYER_QUESTIONS[0];
      return { nextSession: restarted, action: "restart", question: q };
    }
    // If user typed a correction directly (e.g. "Chennai" or "Hindi"), extract and re-confirm
    nextSession.draft = extractLawyerDraftFromText(trimmed, nextSession.draft);
    return {
      nextSession,
      action: "confirm",
      confirmText: formatLawyerConfirmationLine(nextSession.draft),
    };
  }

  const qId = session.currentQuestionId;
  if (!qId) {
    return {
      nextSession: { ...nextSession, stage: "confirming" },
      action: "confirm",
      confirmText: formatLawyerConfirmationLine(nextSession.draft),
    };
  }

  if (isSkipOrUnsure(trimmed)) {
    if (!nextSession.skippedIds.includes(qId)) {
      nextSession.skippedIds.push(qId);
    }
    if (qId === "affordability") {
      nextSession.draft.affordability = "unsure";
    }
  } else {
    switch (qId) {
      case "problem": {
        const extracted = extractLawyerDraftFromText(trimmed);
        nextSession.draft.problem = extracted.problem || trimmed;
        break;
      }
      case "location": {
        const resolved = resolveIndianState(trimmed);
        nextSession.draft.location = trimmed;
        if (resolved) {
          nextSession.draft.stateCode = resolved.code;
          nextSession.draft.stateName = resolved.name;
        }
        break;
      }
      case "courtLevel": {
        const extracted = extractLawyerDraftFromText(trimmed);
        nextSession.draft.courtLevel = extracted.courtLevel || trimmed;
        break;
      }
      case "language": {
        const extracted = extractLawyerDraftFromText(trimmed);
        nextSession.draft.language = extracted.language || trimmed;
        break;
      }
      case "affordability": {
        if (/free|aid|cannot|can't|nalsa|dlsa/i.test(trimmed)) {
          nextSession.draft.affordability = "free_aid";
          nextSession.stage = "free_aid";
          nextSession.currentQuestionId = null;
          return { nextSession, action: "free_aid" };
        }
        nextSession.draft.affordability = /private/i.test(trimmed) ? "private" : "unsure";
        break;
      }
    }
  }

  const nextQ = findNextMissingLawyerQuestion(nextSession);
  if (nextQ) {
    nextSession.currentQuestionId = nextQ;
    nextSession.stage = "collecting";
    return {
      nextSession,
      action: "ask",
      question: getLawyerQuestionConfig(nextQ),
    };
  }

  nextSession.currentQuestionId = null;
  if (nextSession.draft.affordability === "free_aid") {
    nextSession.stage = "free_aid";
    return { nextSession, action: "free_aid" };
  }

  nextSession.stage = "confirming";
  return {
    nextSession,
    action: "confirm",
    confirmText: formatLawyerConfirmationLine(nextSession.draft),
  };
}

export function buildDeepLinkFallbackResult(draft: LawyerFlowDraft, reason?: LawyerSearchResponse["reason"], error?: string): LawyerSearchResponse {
  return {
    mode: "deep_link",
    stateCode: draft.stateCode,
    stateName: draft.stateName,
    deepLinkUrl: buildEcourtsLawyerDirectoryUrl(draft.stateCode),
    lawyers: [],
    reason,
    error,
  };
}

// ============================================================================
// Unified Two-Way Form + Voice State (Find a lawyer screen)
// ============================================================================

export type LawyerFormFieldKey =
  | "problem"
  | "stateCode"
  | "city"
  | "courtLevel";

export interface LawyerFormState {
  problem: string;
  stateCode: string;
  stateName: string;
  city: string;
  courtLevel: string;
}

export const PROBLEM_TYPE_OPTIONS = [
  { value: "Cyber fraud", label: "Cyber fraud" },
  { value: "Cheque bounce", label: "Cheque bounce" },
  { value: "Consumer dispute", label: "Consumer dispute" },
  { value: "Salary or labour", label: "Salary or labour" },
  { value: "Family or divorce", label: "Family or divorce" },
  { value: "Property", label: "Property" },
  { value: "Criminal", label: "Criminal" },
  { value: "Other", label: "Other" },
] as const;

export const COURT_LEVEL_OPTIONS = [
  { value: "Not sure", label: "Not sure" },
  { value: "District court", label: "District court" },
  { value: "High Court", label: "High Court" },
  { value: "Consumer commission", label: "Consumer commission" },
  { value: "Labour court", label: "Labour court" },
] as const;

export function createEmptyLawyerForm(): LawyerFormState {
  return {
    problem: "",
    stateCode: "",
    stateName: "",
    city: "",
    courtLevel: "Not sure",
  };
}

export function extractProblemTypeFromText(text: string): string {
  const lower = text.toLowerCase();
  if (/(cyber|fraud|scam|upi|otp|phishing|hacked|bank\s*call|साइबर|धोखाधड़ी|மோசடி)/i.test(lower)) {
    return "Cyber fraud";
  }
  if (/(cheque|check\s*bounce|138\b|ni\s*act|dishonour|चेक)/i.test(lower)) {
    return "Cheque bounce";
  }
  if (/(consumer|refund|defective|warranty|insurance|service\s*deficiency|उपभोक्ता)/i.test(lower)) {
    return "Consumer dispute";
  }
  if (/(salary|wages|labour|labor|pf\b|epf|termination|fired|employment|gratuity|वेतन|सैलरी)/i.test(lower)) {
    return "Salary or labour";
  }
  if (/(divorce|custody|maintenance|alimony|matrimonial|family|domestic|तलाक|परिवार)/i.test(lower)) {
    return "Family or divorce";
  }
  if (/(property|land|tenant|rent|eviction|flat|builder|title|partition|जमीन|संपत्ति)/i.test(lower)) {
    return "Property";
  }
  if (/(criminal|fir|police|bail|arrest|assault|theft|आपराधिक)/i.test(lower)) {
    return "Criminal";
  }
  if (/\bother\b/i.test(lower)) {
    return "Other";
  }
  return "";
}

export type LawyerVoiceCommand =
  | "none"
  | "search"
  | "start_over"
  | "clear_state"
  | "clear_city"
  | "change_details";

export interface VoiceFormUpdateResult {
  nextForm: LawyerFormState;
  changedFields: LawyerFormFieldKey[];
  command: LawyerVoiceCommand;
  unclear: boolean;
}

/**
 * Extract fields and voice commands from a spoken/typed utterance and apply
 * them onto the shared LawyerFormState.
 * - Changing state clears city unless the new city belongs to that state.
 * - Never guesses a state or city when unclear.
 */
export function applyVoiceTranscriptToForm(
  transcript: string,
  current: LawyerFormState,
  expectedField?: LawyerFormFieldKey | null
): VoiceFormUpdateResult {
  const trimmed = transcript.trim();
  const lower = trimmed.toLowerCase();
  const next: LawyerFormState = { ...current };
  const changed: LawyerFormFieldKey[] = [];

  if (!trimmed) {
    return { nextForm: next, changedFields: [], command: "none", unclear: true };
  }

  // 1. Direct commands
  if (/^(start\s*over|reset|clear\s*all|नया\s*शुरू)$/i.test(lower)) {
    return {
      nextForm: createEmptyLawyerForm(),
      changedFields: ["problem", "stateCode", "city", "courtLevel"],
      command: "start_over",
      unclear: false,
    };
  }

  if (/^(clear\s*state|remove\s*state|reset\s*state)$/i.test(lower)) {
    next.stateCode = "";
    next.stateName = "";
    next.city = "";
    return {
      nextForm: next,
      changedFields: ["stateCode", "city"],
      command: "clear_state",
      unclear: false,
    };
  }

  if (/^(clear\s*city|remove\s*city)$/i.test(lower)) {
    next.city = "";
    return {
      nextForm: next,
      changedFields: ["city"],
      command: "clear_city",
      unclear: false,
    };
  }

  if (/^(change|change\s*details|edit)$/i.test(lower)) {
    return { nextForm: next, changedFields: [], command: "change_details", unclear: false };
  }

  // "yes" / "search" / "find lawyers" when no other fields are being set
  if (/^(yes|yes,?\s*search|search|find\s*lawyers?|go\s*ahead|confirm|हाँ|हां|हो|ஆம்|হ্যাঁ)$/i.test(lower)) {
    return { nextForm: next, changedFields: [], command: "search", unclear: false };
  }

  // "change the city to <X>" / "city to <X>"
  const changeCityMatch = trimmed.match(/(?:change(?:\s+the)?\s+city\s+to|city\s+to)\s+(.+)$/i);
  if (changeCityMatch) {
    const cityPhrase = changeCityMatch[1].trim();
    const resolvedCity = resolveCityFromText(cityPhrase, next.stateCode || undefined) ||
      resolveCityFromText(cityPhrase);
    if (resolvedCity) {
      if (resolvedCity.stateCode !== next.stateCode) {
        next.stateCode = resolvedCity.stateCode;
        next.stateName = resolvedCity.stateName;
        changed.push("stateCode");
      }
      next.city = resolvedCity.city;
      changed.push("city");
      return { nextForm: next, changedFields: changed, command: "none", unclear: false };
    }
    return { nextForm: next, changedFields: [], command: "none", unclear: true };
  }

  // 2. Field extraction from general sentence
  const problem = extractProblemTypeFromText(trimmed);
  if (problem && problem !== next.problem) {
    next.problem = problem;
    changed.push("problem");
  }

  // City resolution (also implies state if state not yet set or changed)
  const cityMatch = resolveCityFromText(trimmed);
  const stateMatch = resolveIndianState(trimmed);

  if (stateMatch && !cityMatch) {
    if (stateMatch.code !== next.stateCode) {
      next.stateCode = stateMatch.code;
      next.stateName = stateMatch.name;
      next.city = "";
      changed.push("stateCode", "city");
    }
  } else if (cityMatch) {
    if (cityMatch.stateCode !== next.stateCode) {
      next.stateCode = cityMatch.stateCode;
      next.stateName = cityMatch.stateName;
      changed.push("stateCode");
    }
    if (cityMatch.city !== next.city) {
      next.city = cityMatch.city;
      changed.push("city");
    }
  }

  // Court level
  if (/high\s*court/i.test(lower) && next.courtLevel !== "High Court") {
    next.courtLevel = "High Court";
    changed.push("courtLevel");
  } else if (/district\s*court|sessions|magistrate/i.test(lower) && next.courtLevel !== "District court") {
    next.courtLevel = "District court";
    changed.push("courtLevel");
  } else if (/consumer\s*(commission|forum|court)/i.test(lower) && next.courtLevel !== "Consumer commission") {
    next.courtLevel = "Consumer commission";
    changed.push("courtLevel");
  } else if (/labour\s*court|labor\s*court|industrial\s*tribunal/i.test(lower) && next.courtLevel !== "Labour court") {
    next.courtLevel = "Labour court";
    changed.push("courtLevel");
  }

  // Handle "not sure" when answering city
  if (expectedField === "city" && /^(not\s*sure|unsure|don'?t\s*know|any)$/i.test(lower)) {
    next.city = "Not sure";
    changed.push("city");
    return { nextForm: next, changedFields: changed, command: "none", unclear: false };
  }

  if (changed.length === 0) {
    return { nextForm: next, changedFields: [], command: "none", unclear: true };
  }

  return { nextForm: next, changedFields: changed, command: "none", unclear: false };
}

export function getNextMissingFormField(form: LawyerFormState): LawyerFormFieldKey | null {
  if (!form.problem) return "problem";
  if (!form.stateCode) return "stateCode";
  if (!form.city) return "city";
  return null;
}

export function formatFormConfirmationLine(form: LawyerFormState): string {
  const parts: string[] = [];
  if (form.problem) parts.push(form.problem);
  if (form.city && form.city !== "Not sure") parts.push(form.city);
  if (form.stateName) parts.push(form.stateName);
  if (form.courtLevel && form.courtLevel !== "Not sure") parts.push(form.courtLevel);
  if (parts.length === 0) return "Shall I search?";
  return `${parts.join(", ")}. Shall I search?`;
}

