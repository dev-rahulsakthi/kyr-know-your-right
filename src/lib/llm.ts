import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogle } from "@ai-sdk/google";
import { createGroq } from "@ai-sdk/groq";
import {
  APICallError,
  generateText,
  isStepCount,
  type LanguageModel,
  type ModelMessage,
  type ToolSet,
} from "ai";
import { VERIFIED_HELPLINES } from "./helplines";
import { selectRelevantLawFiles } from "./laws";
import { hasEmergencySignal, hasOutcomeOrDraftingRequest } from "./safety";
import { CaseRecord, LanguageCode } from "./types";

/** One model call, retries included, gives up after this long. */
const ATTEMPT_TIMEOUT_MS = 25_000;
/** Lookups add round trips, so a call with tools gets longer. */
const TOOL_ATTEMPT_TIMEOUT_MS = 40_000;
/**
 * Retries the AI SDK makes itself (with its own exponential backoff) on
 * rate limits and server errors. With another model or provider left to
 * try, moving on beats waiting, so earlier models get none.
 */
const RETRIES_ON_LAST_MODEL = 1;

export class LlmConfigError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export class LlmUnavailableError extends Error {
  status: number;
  constructor(
    message = "The AI service is busy right now. Please try again in a moment.",
    status = 503
  ) {
    super(message);
    this.status = status;
  }
}

export interface ChatAttachmentPayload {
  name: string;
  mimeType: string;
  dataBase64: string;
}

export interface GenerateAnswerParams {
  system: string;
  context: string;
  question: string;
  lang: LanguageCode;
  topic?: string;
  history?: Array<{ role: "user" | "assistant"; text: string }>;
  caseContext?: CaseRecord | null;
  attachment?: ChatAttachmentPayload | null;
  /** Optional override for testing retry/fallback behavior without network calls. */
  geminiCallerOverride?: (model: string) => Promise<string>;
  /** Optional output token cap (defaults to the chat limits). */
  maxOutputTokens?: number;
  /** Tools the model may call (live eCourts lookups), with a lookup cap. */
  tools?: ToolSet;
  maxToolCalls?: number;
  /** The first step must call a tool (the question names a section, CNR or FIR). */
  requireTool?: boolean;
}

export interface LlmUsage {
  model: string;
  inputTokens: number;
  outputTokens: number;
}

export interface GenerateAnswerResult {
  text: string;
  /** Token counts when the provider reports them (Groq). */
  usage?: LlmUsage;
  provider: "groq" | "gemini" | "claude" | "local";
  isFallback: boolean;
  /** eCourts tools the model called to answer, in order. */
  toolsUsed?: string[];
  usedLocalLaw?: {
    title: string;
    lastVerified: string;
    reviewStatus: string;
  } | null;
}

type ProviderName = "groq" | "gemini" | "claude";

function statusOf(err: unknown): number {
  if (APICallError.isInstance(err)) return err.statusCode ?? 500;
  if (err && typeof err === "object") {
    const rec = err as Record<string, unknown>;
    if (typeof rec.status === "number") return rec.status;
    if (typeof rec.statusCode === "number") return rec.statusCode;
    if (rec.name === "AbortError" || rec.name === "TimeoutError") return 504;
  }
  return 500;
}

function logAttempt(
  provider: ProviderName,
  model: string,
  status: number,
  detail: { code?: string; limit?: number; used?: number; requested?: number } = {}
): void {
  // Log only provider, model, status, error code and token counts (never keys, prompts, or user text)
  console.warn(JSON.stringify({ provider, model, status, ...detail }));
}

/**
 * The provider's short error code (e.g. "tool_use_failed") and, for Groq's
 * size limits, the token count it was asked for. Never the message itself.
 */
function errorDetailOf(err: unknown): { code?: string; limit?: number; used?: number; requested?: number } {
  if (!APICallError.isInstance(err) || !err.responseBody) return {};
  try {
    const e = (JSON.parse(err.responseBody) as { error?: { code?: unknown; message?: unknown } }).error;
    const code = typeof e?.code === "string" && /^[a-z_]{1,40}$/.test(e.code) ? e.code : undefined;
    const msg = typeof e?.message === "string" ? e.message : "";
    const num = (label: string) => {
      const m = new RegExp(`${label}:? (\\d+)`).exec(msg);
      return m ? Number(m[1]) : undefined;
    };
    const counts = { limit: num("Limit"), used: num("Used"), requested: num("Requested") };
    return {
      code,
      ...Object.fromEntries(Object.entries(counts).filter(([, v]) => v !== undefined)),
    };
  } catch {
    return {};
  }
}

/** A model name the provider does not know is a setup problem, not an outage. */
function isUnknownModelError(err: unknown): boolean {
  const status = statusOf(err);
  const msg = (err instanceof Error ? err.message : "").toLowerCase();
  return (
    status === 404 ||
    msg.includes("does not exist") ||
    msg.includes("do not have access to it") ||
    msg.includes("not found")
  );
}

interface ModelCall {
  provider: ProviderName;
  modelId: string;
  model: LanguageModel;
  system: string;
  messages: ModelMessage[];
  maxOutputTokens: number;
  maxRetries: number;
  providerOptions?: Parameters<typeof generateText>[0]["providerOptions"];
  tools?: ToolSet;
  maxToolCalls?: number;
  requireTool?: boolean;
}

interface ModelReply {
  text: string;
  usage?: LlmUsage;
  /** Names of the tools the model called, in order. */
  toolsUsed: string[];
}

/**
 * One model call through the AI SDK. Throws LlmConfigError for an unknown
 * model name; any other failure is rethrown for the caller to move on.
 */
async function callModel(call: ModelCall): Promise<ModelReply> {
  const hasTools = Boolean(call.tools && Object.keys(call.tools).length > 0);
  const maxToolCalls = call.maxToolCalls ?? 3;
  try {
    const result = await generateText({
      model: call.model,
      system: call.system,
      messages: call.messages,
      maxOutputTokens: call.maxOutputTokens,
      temperature: 0.2,
      maxRetries: call.maxRetries,
      abortSignal: AbortSignal.timeout(hasTools ? TOOL_ATTEMPT_TIMEOUT_MS : ATTEMPT_TIMEOUT_MS),
      providerOptions: call.providerOptions,
      ...(hasTools
        ? {
            tools: call.tools,
            // Lookup steps, then one last step that must answer in words.
            stopWhen: isStepCount(maxToolCalls + 1),
            prepareStep: ({ stepNumber }: { stepNumber: number }) =>
              stepNumber >= maxToolCalls
                ? { toolChoice: "none" as const }
                : stepNumber === 0 && call.requireTool
                ? { toolChoice: "required" as const }
                : undefined,
          }
        : {}),
    });
    const toolsUsed = result.steps.flatMap((step) => step.toolCalls.map((c) => c.toolName));
    const usage =
      result.usage.inputTokens !== undefined || result.usage.outputTokens !== undefined
        ? {
            model: call.modelId,
            inputTokens: result.usage.inputTokens ?? 0,
            outputTokens: result.usage.outputTokens ?? 0,
          }
        : undefined;
    return { text: result.text.trim(), usage, toolsUsed };
  } catch (err) {
    const detail = errorDetailOf(err);
    logAttempt(call.provider, call.modelId, statusOf(err), detail);
    // Some models cannot make a forced tool call; let this one choose freely.
    if (call.requireTool && detail.code === "tool_use_failed") {
      return callModel({ ...call, requireTool: false });
    }
    if (isUnknownModelError(err)) {
      const setting =
        call.provider === "groq"
          ? "GROQ_MODEL"
          : call.provider === "gemini"
          ? "GEMINI_MODEL"
          : "ANTHROPIC_MODEL";
      throw new LlmConfigError(
        `The ${call.provider} model "${call.modelId}" is invalid or not available. Please check ${setting} in your .env file.`,
        400
      );
    }
    throw err;
  }
}

/** Test hook: run the old-style Gemini override with the same timeout. */
async function callOverride(
  model: string,
  invoke: (model: string) => Promise<string>
): Promise<string> {
  try {
    return await Promise.race([
      invoke(model),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(Object.assign(new Error("timeout"), { status: 504 })), ATTEMPT_TIMEOUT_MS)
      ),
    ]);
  } catch (err) {
    logAttempt("gemini", model, statusOf(err));
    if (isUnknownModelError(err)) {
      throw new LlmConfigError(`The gemini model "${model}" is invalid or not available.`, 400);
    }
    throw err;
  }
}

const NOT_SURE = "I am not sure. Please call NALSA free legal aid at 15100.";

/**
 * Answers with the provider chain Groq → Gemini → Claude. If every configured
 * provider fails (rate limits, bad keys, outages), text questions get the
 * clearly labelled local law summary instead of an error, so the user is never
 * left with "service busy".
 */
export async function generateAnswer(
  params: GenerateAnswerParams
): Promise<GenerateAnswerResult> {
  try {
    return await generateAnswerWithProviders(params);
  } catch (err) {
    const isBinary = Boolean(
      params.attachment && params.attachment.mimeType !== "text/plain"
    );
    if (err instanceof LlmConfigError) {
      // Keep config problems visible in the server log; the user still gets an answer.
      console.warn(JSON.stringify({ llm: "config_error", message: err.message }));
    }
    return buildLocalFallbackAnswer(
      params.question,
      params.lang,
      params.topic,
      isBinary ? params.attachment ?? null : null
    );
  }
}

async function generateAnswerWithProviders({
  system: rawSystem,
  context,
  question,
  lang,
  topic,
  history = [],
  attachment = null,
  geminiCallerOverride,
  maxOutputTokens,
  tools,
  maxToolCalls,
  requireTool,
}: GenerateAnswerParams): Promise<GenerateAnswerResult> {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim();

  const isBinaryAttachment = Boolean(
    attachment && attachment.mimeType !== "text/plain"
  );

  const system = `${rawSystem} If the user only sends a greeting (hi, hello, namaste) or an unclear message with no legal question, reply in 1-2 short sentences asking what legal problem they want to understand and mention free legal aid NALSA 15100.`;

  let effectiveContext = context;
  if (attachment && attachment.mimeType === "text/plain") {
    try {
      const decodedText = Buffer.from(attachment.dataBase64, "base64")
        .toString("utf-8")
        .slice(0, 12_000)
        .trim();
      if (decodedText) {
        effectiveContext = [
          effectiveContext,
          `=== UPLOADED DOCUMENT (${attachment.name}) ===\n${decodedText}`,
        ]
          .filter(Boolean)
          .join("\n\n");
      }
    } catch {
      // ignore text decode errors
    }
  }

  const userText = `Requested reply language code: ${lang}\n\n${effectiveContext}\n\nUser question: ${question}`;
  const recentHistory: ModelMessage[] = history.slice(-8).map((turn) =>
    turn.role === "user"
      ? { role: "user", content: turn.text }
      : { role: "assistant", content: turn.text }
  );
  // Images and PDFs go to the model as a file next to the question.
  const userMessage: ModelMessage =
    isBinaryAttachment && attachment
      ? {
          role: "user",
          content: [
            {
              type: "file",
              data: attachment.dataBase64,
              mediaType: attachment.mimeType,
              filename: attachment.name,
            },
            { type: "text", text: userText },
          ],
        }
      : { role: "user", content: userText };
  const messages: ModelMessage[] = [...recentHistory, userMessage];

  // 1. High-speed LLM: Groq (skip for binary image/PDF attachments so Gemini/Claude can inspect them)
  if (groqKey && !isBinaryAttachment) {
    const primaryModel = process.env.GROQ_MODEL?.trim() || "qwen/qwen3.8-27b";
    // Groq rate limits are per model, so each extra model adds free capacity.
    // GROQ_FALLBACK_MODEL is a comma-separated list; "none" turns it off.
    const fallbackSetting = process.env.GROQ_FALLBACK_MODEL?.trim();
    const fallbackModels =
      fallbackSetting === "none"
        ? []
        : (fallbackSetting || "openai/gpt-oss-120b,openai/gpt-oss-20b")
            .split(",")
            .map((m) => m.trim());
    const groqModels = [primaryModel, ...fallbackModels].filter(
      (m, i, all) => m && all.indexOf(m) === i
    );
    const groq = createGroq({ apiKey: groqKey });

    let lastGroqError: unknown = null;
    for (const [i, modelId] of groqModels.entries()) {
      // gpt-oss models reason before answering; keep that short and leave room for it.
      const reasoning = /gpt-oss/i.test(modelId);
      const baseTokens = maxOutputTokens ?? 600;
      try {
        const { text, usage, toolsUsed } = await callModel({
          provider: "groq",
          modelId,
          model: groq(modelId),
          system,
          messages,
          maxOutputTokens: reasoning ? baseTokens + 300 : baseTokens,
          // No retries: a rate-limited Groq model can ask for a long wait;
          // for a voice answer it is better to move on to the next model.
          maxRetries: 0,
          providerOptions: reasoning ? { groq: { reasoningEffort: "low" } } : undefined,
          tools,
          maxToolCalls,
          requireTool,
        });
        return { usage, text: text || NOT_SURE, provider: "groq", isFallback: false, toolsUsed };
      } catch (err) {
        lastGroqError = err;
      }
    }
    if (lastGroqError instanceof LlmConfigError && !geminiKey && !anthropicKey) {
      throw lastGroqError;
    }
    if (!geminiKey && !anthropicKey && !geminiCallerOverride) {
      throw new LlmUnavailableError();
    }
  }

  // 2. Gemini (also reads images and PDFs)
  if (geminiKey || geminiCallerOverride) {
    const primaryModel = process.env.GEMINI_MODEL?.trim() || "";
    const fallbackModels = (process.env.GEMINI_FALLBACK_MODELS || "")
      .split(",")
      .map((m) => m.trim())
      .filter((m) => m.length > 0 && m !== primaryModel);
    const modelsToTry = [primaryModel, ...fallbackModels].filter(Boolean);

    if (modelsToTry.length === 0) {
      throw new LlmConfigError(
        "GEMINI_MODEL is not set. Please copy a valid model name from Google AI Studio (aistudio.google.com) into GEMINI_MODEL.",
        400
      );
    }

    const google = geminiKey ? createGoogle({ apiKey: geminiKey }) : null;
    for (const [i, modelId] of modelsToTry.entries()) {
      const isLast = i === modelsToTry.length - 1;
      try {
        const reply: ModelReply = geminiCallerOverride
          ? { text: (await callOverride(modelId, geminiCallerOverride)).trim(), toolsUsed: [] }
          : await callModel({
                provider: "gemini",
                modelId,
                model: google!(modelId),
                system,
                messages,
                maxOutputTokens: maxOutputTokens ?? (isBinaryAttachment ? 700 : 600),
                maxRetries: isLast && !anthropicKey ? RETRIES_ON_LAST_MODEL : 0,
                tools,
                maxToolCalls,
                requireTool,
              });
        return {
          text: reply.text || NOT_SURE,
          provider: "gemini",
          isFallback: false,
          toolsUsed: reply.toolsUsed,
        };
      } catch (err) {
        if (err instanceof LlmConfigError && isLast && !anthropicKey) {
          throw err;
        }
        // Try the next Gemini model, or fall through to Claude
      }
    }
  }

  // 3. Claude, when ANTHROPIC_API_KEY is set
  if (anthropicKey) {
    const modelId = process.env.ANTHROPIC_MODEL?.trim() || "claude-sonnet-5-5";
    try {
      const anthropic = createAnthropic({ apiKey: anthropicKey });
      const { text, toolsUsed } = await callModel({
        provider: "claude",
        modelId,
        model: anthropic(modelId),
        system,
        messages,
        maxOutputTokens: maxOutputTokens ?? 650,
        maxRetries: RETRIES_ON_LAST_MODEL,
        tools,
        maxToolCalls,
        requireTool,
      });
      return { text: text || NOT_SURE, provider: "claude", isFallback: false, toolsUsed };
    } catch {
      throw new LlmUnavailableError();
    }
  }

  // If Groq or Gemini was configured and failed for text chat, surface 503.
  // For binary attachments (images/PDFs), fall through to the honest cannot-read fallback.
  if (!isBinaryAttachment && (groqKey || geminiKey || geminiCallerOverride)) {
    throw new LlmUnavailableError();
  }

  // 4 & 5. Non-AI local fallback when no AI key (or multimodal key for binary files) is active
  return buildLocalFallbackAnswer(
    question,
    lang,
    topic,
    isBinaryAttachment ? attachment : null
  );
}

const ENGLISH_ONLY_NOTICE: Partial<Record<LanguageCode, string>> = {
  "hi-IN":
    "नोट: एआई सहायक अभी उपलब्ध नहीं है। नीचे दी गई स्थानीय कानूनी जानकारी अभी केवल अंग्रेज़ी में उपलब्ध है।",
  "mr-IN":
    "टीप: एआय सहाय्यक सध्या उपलब्ध नाही. खालील स्थानिक कायदेशीर माहिती सध्या फक्त इंग्रजीत उपलब्ध आहे.",
  "ta-IN":
    "குறிப்பு: AI உதவியாளர் தற்போது கிடைக்கவில்லை. கீழே உள்ள உள்ளூர் சட்டத் தகவல் தற்போது ஆங்கிலத்தில் மட்டுமே உள்ளது.",
  "bn-IN":
    "দ্রষ্টব্য: এআই সহায়ক এখন উপলব্ধ নয়। নিচের স্থানীয় আইনি তথ্যটি বর্তমানে শুধুমাত্র ইংরেজিতে উপলব্ধ।",
};

function formatVerifiedHelplines(emergency: boolean): string {
  const nalsa = VERIFIED_HELPLINES.find((h) => h.id === "nalsa")?.number ?? "15100";
  const emergencyNum =
    VERIFIED_HELPLINES.find((h) => h.id === "emergency")?.number ?? "112";
  const women = VERIFIED_HELPLINES.find((h) => h.id === "women")?.number ?? "181";
  const child = VERIFIED_HELPLINES.find((h) => h.id === "child")?.number ?? "1098";

  if (emergency) {
    return `If you are in immediate danger, call Emergency ${emergencyNum}, Women Helpline ${women}, Childline ${child}, or NALSA Free Legal Aid ${nalsa}.`;
  }
  return `Verified helplines: NALSA Free Legal Aid ${nalsa} | Emergency ${emergencyNum}.`;
}

function buildLocalFallbackAnswer(
  question: string,
  lang: LanguageCode,
  topic: string | undefined,
  binaryAttachment: ChatAttachmentPayload | null
): GenerateAnswerResult {
  const emergency = hasEmergencySignal(question);
  const helplineLine = formatVerifiedHelplines(emergency);

  if (hasOutcomeOrDraftingRequest(question)) {
    const parts = [
      emergency ? helplineLine : "",
      "I cannot predict case outcomes, give legal advice, or draft or file legal documents. Please consult a qualified lawyer for help with your specific situation.",
      !emergency ? helplineLine : "",
    ].filter(Boolean);
    return {
      text: parts.join("\n\n"),
      provider: "local",
      isFallback: true,
      usedLocalLaw: null,
    };
  }

  if (binaryAttachment) {
    const parts = [
      emergency ? helplineLine : "",
      `I received "${binaryAttachment.name}", but uploaded PDF or image files cannot be read right now because no document-reading AI provider is available.`,
      !emergency ? helplineLine : "",
    ].filter(Boolean);
    return {
      text: parts.join("\n\n"),
      provider: "local",
      isFallback: true,
      usedLocalLaw: null,
    };
  }

  const matched = selectRelevantLawFiles(question, topic);
  if (matched.length > 0) {
    const best = matched[0];
    const notice = lang !== "en-IN" ? ENGLISH_ONLY_NOTICE[lang] : undefined;
    const parts = [
      emergency ? helplineLine : "",
      notice ?? "",
      `Reference summary (AI is unavailable right now — try again later for a tailored answer):\n\n${best.title}\n\n${best.body}`,
      !emergency ? helplineLine : "",
    ].filter(Boolean);

    return {
      text: parts.join("\n\n"),
      provider: "local",
      isFallback: true,
      usedLocalLaw: {
        title: best.title,
        lastVerified: best.lastVerified,
        reviewStatus: best.reviewStatus,
      },
    };
  }

  const parts = [
    emergency ? helplineLine : "",
    "AI is unavailable right now, try again later. No matching local reference summary was found for this question.",
    !emergency ? helplineLine : "",
  ].filter(Boolean);

  return {
    text: parts.join("\n\n"),
    provider: "local",
    isFallback: true,
    usedLocalLaw: null,
  };
}
