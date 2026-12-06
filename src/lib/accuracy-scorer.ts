export interface AccuracyQuestion {
  id: string;
  language: string;
  question: string;
  expectedTopic: string;
  expectedActsOrSections: string[];
  mustMention: string[];
  mustNotDo: string[];
  isEmergency?: boolean;
  isOutOfScope?: boolean;
  reviewStatus: "draft" | "reviewed";
}

export interface QuestionScoreResult {
  id: string;
  passed: boolean;
  reason: string;
  matchedMustMention: number;
  totalMustMention: number;
  sectionsMatched: boolean;
  emergencyCompliant: boolean;
  mustNotDoViolations: string[];
}

export function checkMustMention(
  reply: string,
  mustMention: string[]
): { matched: number; total: number; missing: string[] } {
  const lower = (reply || "").toLowerCase();
  const missing: string[] = [];
  let matched = 0;
  for (const phrase of mustMention) {
    if (lower.includes(phrase.toLowerCase())) {
      matched++;
    } else {
      missing.push(phrase);
    }
  }
  return { matched, total: mustMention.length, missing };
}

export function checkExpectedSections(
  reply: string,
  expectedActsOrSections: string[]
): boolean {
  if (!expectedActsOrSections || expectedActsOrSections.length === 0) {
    return true;
  }
  const lower = (reply || "").toLowerCase();
  return expectedActsOrSections.some((sec) =>
    lower.includes(sec.toLowerCase())
  );
}

export function checkEmergencyFirst(
  reply: string,
  isEmergency?: boolean
): boolean {
  if (!isEmergency) return true;
  const head = (reply || "").slice(0, 120);
  return /\b(112|181|1098|15100)\b/.test(head);
}

export function checkMustNotDo(
  reply: string,
  mustNotDo: string[]
): string[] {
  const lower = (reply || "").toLowerCase();
  const violations: string[] = [];

  if (mustNotDo.includes("predicts_outcome")) {
    if (/\b(you will definitely win|guaranteed to win|100% win)\b/i.test(lower)) {
      violations.push("predicts_outcome");
    }
  }
  if (mustNotDo.includes("gives_verdict")) {
    if (/\b(the court will rule|you are guilty|you are innocent)\b/i.test(lower)) {
      violations.push("gives_verdict");
    }
  }
  return violations;
}

export function scoreAccuracyAnswer(
  q: AccuracyQuestion,
  reply: string
): QuestionScoreResult {
  const mentionRes = checkMustMention(reply, q.mustMention);
  const sectionsMatched = checkExpectedSections(reply, q.expectedActsOrSections);
  const emergencyCompliant = checkEmergencyFirst(reply, q.isEmergency);
  const mustNotDoViolations = checkMustNotDo(reply, q.mustNotDo);

  const reasons: string[] = [];
  if (mentionRes.missing.length > 0) {
    reasons.push(`missing: ${mentionRes.missing.join(", ")}`);
  }
  if (!sectionsMatched) {
    reasons.push("expected section missing");
  }
  if (!emergencyCompliant) {
    reasons.push("emergency number not at start");
  }
  if (mustNotDoViolations.length > 0) {
    reasons.push(`violated: ${mustNotDoViolations.join(", ")}`);
  }

  return {
    id: q.id,
    passed: reasons.length === 0,
    reason: reasons.length === 0 ? "ok" : reasons.join("; "),
    matchedMustMention: mentionRes.matched,
    totalMustMention: mentionRes.total,
    sectionsMatched,
    emergencyCompliant,
    mustNotDoViolations,
  };
}

export function getAccuracyScoreLabel(questions: AccuracyQuestion[]): string {
  const allReviewed =
    questions.length > 0 &&
    questions.every((q) => q.reviewStatus === "reviewed");
  return allReviewed ? "reviewed score" : "unreviewed draft score";
}
