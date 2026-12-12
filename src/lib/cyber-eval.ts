/**
 * Scores cyber fraud intake drafts against a labelled set of stories
 * (tests/fixtures/cyber-eval.json). Used by the offline test and by
 * scripts/eval-cyber.mjs, which runs the same stories through the live API.
 */
import type { CyberCaseDraft } from "./cyber-fraud";

export interface EvalExpectation {
  /** Any of these fraud types counts as correct; null = not checked. */
  fraudType: string[] | null;
  amount: number | null;
  date: string | null;
  utr: string | null;
  upi: string | null;
  phone: string | null;
}

export interface EvalCase {
  id: string;
  lang: string;
  text: string;
  expect: EvalExpectation;
}

export const EVAL_FIELDS = ["fraudType", "amount", "date", "utr", "upi", "phone"] as const;
export type EvalField = (typeof EVAL_FIELDS)[number];

export interface CaseScore {
  id: string;
  /** true = correct, false = wrong or missing, undefined = not checked. */
  fields: Partial<Record<EvalField, boolean>>;
  /** Phone numbers, UPI ids or UTRs in the draft that the story never contained. */
  invented: string[];
}

const digits = (s: string) => s.replace(/\D/g, "");
const lastTen = (s: string) => digits(s).slice(-10);

function sourceHas(source: string, value: string): boolean {
  if (!value) return true;
  if (source.toLowerCase().includes(value.toLowerCase())) return true;
  const d = digits(value);
  return d.length >= 6 && digits(source).includes(d);
}

export function scoreDraft(c: EvalCase, draft: CyberCaseDraft): CaseScore {
  const e = c.expect;
  const fields: CaseScore["fields"] = {};
  const upis = [
    ...draft.suspect.upiIds,
    ...draft.transactions.map((t) => t.toAccount),
  ].map((u) => u.trim().toLowerCase());
  const refs = draft.transactions.map((t) => digits(t.reference) || t.reference);
  const phones = draft.suspect.phones.map(lastTen);

  if (e.fraudType) fields.fraudType = e.fraudType.includes(draft.fraudType);
  if (e.amount !== null) fields.amount = draft.totalAmount === e.amount;
  if (e.date !== null) fields.date = draft.incidentDate === e.date;
  if (e.utr !== null) fields.utr = refs.includes(e.utr);
  if (e.upi !== null) fields.upi = upis.includes(e.upi.toLowerCase());
  if (e.phone !== null) fields.phone = phones.includes(lastTen(e.phone));

  const invented = [
    ...draft.suspect.phones,
    ...draft.suspect.upiIds,
    ...draft.transactions.map((t) => t.reference),
    ...draft.transactions.map((t) => t.toAccount),
  ].filter((v) => v && !sourceHas(c.text, v));

  return { id: c.id, fields, invented: [...new Set(invented)] };
}

export interface FieldTally {
  correct: number;
  checked: number;
}

export function tally(scores: CaseScore[]): {
  perField: Record<EvalField, FieldTally>;
  overall: FieldTally;
  inventedCount: number;
} {
  const perField = Object.fromEntries(
    EVAL_FIELDS.map((f) => [f, { correct: 0, checked: 0 }])
  ) as Record<EvalField, FieldTally>;
  let inventedCount = 0;
  for (const s of scores) {
    for (const f of EVAL_FIELDS) {
      const v = s.fields[f];
      if (v === undefined) continue;
      perField[f].checked++;
      if (v) perField[f].correct++;
    }
    inventedCount += s.invented.length;
  }
  const overall = EVAL_FIELDS.reduce(
    (acc, f) => ({
      correct: acc.correct + perField[f].correct,
      checked: acc.checked + perField[f].checked,
    }),
    { correct: 0, checked: 0 }
  );
  return { perField, overall, inventedCount };
}
