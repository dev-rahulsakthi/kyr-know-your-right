/**
 * Request schemas for the API routes (zod).
 *
 * Every route used to hand-check `typeof body.x === "string"` and cast the
 * rest. These schemas do the same job in one place and keep the same
 * lenient behaviour: a missing or unknown optional value falls back to the
 * default it had before, so no request that worked starts failing. Only a
 * body that is not a JSON object at all is rejected.
 */
import { z } from "zod";
import type { CaseRecord, LanguageCode } from "./types";
import { LAWYER_CASE_TYPES } from "./lawyer-finder";

export const LANGUAGE_CODES = [
  "hi-IN",
  "mr-IN",
  "ta-IN",
  "bn-IN",
  "en-IN",
] as const satisfies readonly LanguageCode[];

export const languageCodeSchema = z.enum(LANGUAGE_CODES);

/** A supported language code, or English when missing or unknown. */
export const languageOrEnglish = languageCodeSchema.catch("en-IN");

/** A trimmed string, or "" when missing or not a string. */
export const text = z.string().trim().catch("");

/** Parses `raw` with `schema`; `null` when it does not fit. */
export function parseBody<T extends z.ZodType>(
  schema: T,
  raw: unknown
): z.infer<T> | null {
  const result = schema.safeParse(raw);
  return result.success ? result.data : null;
}

// ---- /api/chat ----

const historyItemSchema = z.object({
  role: z.enum(["user", "assistant"]),
  text: z.string(),
});

export const chatAttachmentSchema = z.object({
  name: z.string().min(1).transform((s) => s.slice(0, 120)),
  mimeType: z.string().min(1),
  dataBase64: z.string().min(1),
});

export const chatRequestSchema = z.object({
  message: text,
  languageCode: languageOrEnglish,
  topic: text,
  /** Malformed turns are dropped one by one instead of failing the request. */
  history: z
    .array(z.unknown())
    .catch([])
    .transform((items) =>
      items.flatMap((item) => {
        const turn = historyItemSchema.safeParse(item);
        return turn.success ? [turn.data] : [];
      })
    ),
  caseContext: z
    .custom<CaseRecord>((v) => typeof v === "object" && v !== null)
    .nullable()
    .catch(null),
  caseExplain: z.boolean().catch(false),
  hiddenCaseContext: z
    .record(z.string(), z.unknown())
    .nullable()
    .catch(null),
  /** Checked separately with chatAttachmentSchema, so a bad file gets its own message. */
  attachment: z.unknown().optional(),
});

export type ChatRequest = z.infer<typeof chatRequestSchema>;

// ---- /api/case ----

export const caseRefreshSchema = z.object({
  cnr: z.string().trim().min(1),
  action: z.literal("refresh"),
});

// ---- /api/tts ----

export const ttsRequestSchema = z.object({
  text,
  target_language_code: languageOrEnglish,
  speaker: z.string().trim().toLowerCase().catch(""),
  /** Speaking pace, clamped to 0.5–2.0; 1.0 when missing. */
  pace: z
    .number()
    .catch(1)
    .transform((p) => (Number.isFinite(p) ? Math.min(2, Math.max(0.5, p)) : 1)),
});

// ---- /api/cyber ----

export const cyberRequestSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("intake"),
    description: text,
    languageCode: languageOrEnglish,
    /** YYYY-MM-DD from the browser, so relative dates use the victim's day. */
    today: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional()
      .catch(undefined),
  }),
  z.object({
    action: z.literal("status"),
    statusText: text,
    fraudType: text,
    languageCode: languageOrEnglish,
  }),
  z.object({
    action: z.literal("screenshot"),
    imageBase64: z.string().catch(""),
    mimeType: z.string().catch(""),
    languageCode: languageOrEnglish,
  }),
  z.object({
    action: z.literal("event"),
    event: text,
  }),
]);

export type CyberRequest = z.infer<typeof cyberRequestSchema>;

// ---- /api/lawyer ----

/** A 2-letter eCourts state code, or "" when not one. */
const stateCode = z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).catch("");
/** A numeric eCourts district code, or "" when not one. */
const districtCode = z.string().trim().regex(/^\d{1,4}$/).catch("");

export const lawyerRequestSchema = z.discriminatedUnion("action", [
  /** A place the user named → matching districts (+ courts of the first). */
  z.object({ action: z.literal("place"), place: text }),
  /** Court complexes of one district (the DLSA is at the main one). */
  z.object({ action: z.literal("courts"), stateCode, districtCode, label: text }),
  /** The lawyers on the user's own case, by CNR. */
  z.object({ action: z.literal("case"), cnr: text }),
  /** Advocates who often appear in this kind of case in the district. */
  z.object({
    action: z.literal("advocates"),
    caseType: z.enum(LAWYER_CASE_TYPES).catch("other"),
    stateCode,
    districtCode,
  }),
]);

export type LawyerRequest = z.infer<typeof lawyerRequestSchema>;

// ---- /api/records/search ----

export const recordsSearchSchema = z
  .object({
    name: text,
    consent: z.unknown().optional(),
    stateCode: text,
    districtCode: text,
    role: z.enum(["petitioner", "respondent", "any"]).catch("any"),
    status: z.enum(["pending", "disposed", "any"]).catch("any"),
    matchMode: z.enum(["fuzzy", "exact"]).catch("exact"),
  })
  // A district only means something inside a state.
  .transform((v) => ({ ...v, districtCode: v.stateCode ? v.districtCode : "" }));
