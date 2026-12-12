import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI } from "@google/genai";
import { VERIFIED_HELPLINES } from "./helplines";
import { selectRelevantLawFiles } from "./laws";
import { hasEmergencySignal, hasOutcomeOrDraftingRequest } from "./safety";
import { CaseRecord, LanguageCode } from "./types";

const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);
const NON_RETRYABLE_STATUSES = new Set([400, 401, 403]);
const MAX_RETRIES = 3; // 1 initial attempt + up to 3 retries
const ATTEMPT_TIMEOUT_MS = 25_000;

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
  usedLocalLaw?: {
    title: string;
    lastVerified: string;
    reviewStatus: string;
  } | null;
}

function extractStatusCode(err: unknown): number {
  if (err && typeof err === "object") {
    const rec = err as Record<string, unknown>;
    if (typeof rec.status === "number") return rec.status;
    if (typeof rec.statusCode === "number") return rec.statusCode;
    const msg = typeof rec.message === "string" ? rec.message : "";
    const match = msg.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
    if (match) return Number(match[1]);
  }
  return 500;
}

/**
 * Rate limits (429) rarely clear within seconds: retry once, then let the next
 * provider (or the local fallback) answer instead of keeping the user waiting.
 */
function retryBudget(status: number): number {
  return status === 429 ? 1 : MAX_RETRIES;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const err = new Error("Request timed out") as Error & { status?: number };
      err.status = 504;
      reject(err);
    }, timeoutMs);

    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

function logAttempt(
  provider: "groq" | "gemini" | "claude",
  model: string,
  status: number,
  attempt: number
): void {
  // Log only provider, model, status code, and attempt number (never keys, prompts, or user text)
  console.warn(JSON.stringify({ provider, model, status, attempt }));
}

async function callGroqWithRetries(
  apiKey: string,
  model: string,
  messages: Array<{ role: string; content: string }>,
  maxTokens = 600,
  opts: { retryRateLimit?: boolean; onUsage?: (u: LlmUsage) => void } = {}
): Promise<string> {
  let lastError: unknown;
  const retryRateLimit = opts.retryRateLimit ?? true;
  // gpt-oss models reason before answering; keep that short and leave room for it.
  const reasoning = /gpt-oss/i.test(model);

  for (let attempt = 1; attempt <= MAX_RETRIES + 1; attempt++) {
    try {
      const res = await withTimeout(
        fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            messages,
            max_tokens: reasoning ? maxTokens + 300 : maxTokens,
            temperature: 0.2,
            ...(reasoning ? { reasoning_effort: "low" } : {}),
          }),
        }),
        ATTEMPT_TIMEOUT_MS
      );

      if (!res.ok) {
        const status = res.status;
        logAttempt("groq", model, status, attempt);
        let errorData: { error?: { message?: string } } | null = null;
        try {
          errorData = (await res.json()) as { error?: { message?: string } };
        } catch {
          // ignore
        }

        const msg =
          errorData?.error?.message || `Groq API responded with status ${status}`;
        if (
          status === 404 ||
          msg.includes("does not exist") ||
          msg.includes("do not have access to it")
        ) {
          throw new LlmConfigError(
            `The Groq model "${model}" is invalid or not available. Please check GROQ_MODEL in your .env file.`,
            400
          );
        }

        const err = new Error(msg) as Error & { status?: number };
        err.status = status;

        if (
          NON_RETRYABLE_STATUSES.has(status) ||
          !RETRYABLE_STATUSES.has(status) ||
          attempt > retryBudget(status) ||
          (status === 429 && !retryRateLimit)
        ) {
          throw err;
        }

        const baseMs = 1000 * Math.pow(2, attempt - 1);
        const jitterMs = Math.floor(Math.random() * 250);
        await sleep(baseMs + jitterMs);
        continue;
      }

      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      if (data.usage) {
        opts.onUsage?.({
          model,
          inputTokens: data.usage.prompt_tokens ?? 0,
          outputTokens: data.usage.completion_tokens ?? 0,
        });
      }
      const text = data.choices?.[0]?.message?.content || "";
      return text.trim();
    } catch (err) {
      lastError = err;
      if (err instanceof LlmConfigError) {
        throw err;
      }
      const status = extractStatusCode(err);
      logAttempt("groq", model, status, attempt);

      if (
        NON_RETRYABLE_STATUSES.has(status) ||
        !RETRYABLE_STATUSES.has(status) ||
        attempt > retryBudget(status) ||
        (status === 429 && !retryRateLimit)
      ) {
        throw err;
      }

      const baseMs = 1000 * Math.pow(2, attempt - 1);
      const jitterMs = Math.floor(Math.random() * 250);
      await sleep(baseMs + jitterMs);
    }
  }

  throw lastError;
}

async function callGeminiWithRetries(
  model: string,
  invoke: () => Promise<string>
): Promise<string> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_RETRIES + 1; attempt++) {
    try {
      const text = await withTimeout(invoke(), ATTEMPT_TIMEOUT_MS);
      return text;
    } catch (err) {
      lastError = err;
      const status = extractStatusCode(err);
      logAttempt("gemini", model, status, attempt);

      const msg = err instanceof Error ? err.message.toLowerCase() : "";
      if (
        status === 404 ||
        msg.includes("not found") ||
        (msg.includes("model") && (msg.includes("invalid") || msg.includes("unsupported") || status === 400))
      ) {
        throw new LlmConfigError(
          `The Gemini model "${model}" was rejected. Please check GEMINI_MODEL in Google AI Studio (aistudio.google.com) and update your .env file.`,
          400
        );
      }

      if (NON_RETRYABLE_STATUSES.has(status)) {
        throw err;
      }

      if (!RETRYABLE_STATUSES.has(status) || attempt > MAX_RETRIES) {
        break;
      }

      // Exponential backoff (~1s, 2s, 4s) with small jitter
      const baseMs = 1000 * Math.pow(2, attempt - 1);
      const jitterMs = Math.floor(Math.random() * 250);
      await sleep(baseMs + jitterMs);
    }
  }

  throw lastError;
}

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
    const recentHistory = history.slice(-8).map((turn) => ({
      role: turn.role,
      content: turn.text,
    }));
    const userContent = `Requested reply language code: ${lang}\n\n${effectiveContext}\n\nUser question: ${question}`;

    const messages = [
      { role: "system", content: system },
      ...recentHistory,
      { role: "user", content: userContent },
    ];

    let lastGroqError: unknown = null;
    let usage: LlmUsage | undefined;
    for (const [i, model] of groqModels.entries()) {
      try {
        const text = await callGroqWithRetries(
          groqKey,
          model,
          messages,
          maxOutputTokens ?? 600,
          // With another model left to try, a rate limit moves on at once.
          {
            retryRateLimit: i === groqModels.length - 1,
            onUsage: (u) => {
              usage = u;
            },
          }
        );
        return {
          usage,
          text:
            text ||
            "I am not sure. Please call NALSA free legal aid at 15100.",
          provider: "groq",
          isFallback: false,
        };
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

  // 2. Free-first: Gemini Interactions API (stateless store: false) or generateContent for multimodal attachments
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

    const historyText =
      history.length > 0
        ? history
            .slice(-6)
            .map((t) => `${t.role === "user" ? "User" : "Assistant"}: ${t.text}`)
            .join("\n")
        : "";

    const inputPrompt = [
      `Requested reply language code: ${lang}`,
      effectiveContext,
      historyText ? `=== RECENT CONVERSATION ===\n${historyText}` : "",
      `User question: ${question}`,
    ]
      .filter(Boolean)
      .join("\n\n");

    const ai = geminiKey ? new GoogleGenAI({ apiKey: geminiKey }) : null;

    for (const model of modelsToTry) {
      try {
        const text = await callGeminiWithRetries(model, async () => {
          if (geminiCallerOverride) {
            return await geminiCallerOverride(model);
          }
          if (isBinaryAttachment && attachment) {
            const response = await ai!.models.generateContent({
              model,
              contents: [
                {
                  role: "user",
                  parts: [
                    { text: inputPrompt },
                    {
                      inlineData: {
                        mimeType: attachment.mimeType,
                        data: attachment.dataBase64,
                      },
                    },
                  ],
                },
              ],
              config: {
                systemInstruction: system,
                maxOutputTokens: maxOutputTokens ?? 700,
                temperature: 0.2,
              },
            });
            return (response.text || "").trim();
          }
          const interaction = await ai!.interactions.create({
            model,
            input: inputPrompt,
            system_instruction: system,
            store: false,
            generation_config: {
              max_output_tokens: maxOutputTokens ?? 600,
            },
          });
          return (interaction.output_text || "").trim();
        });

        return {
          text:
            text ||
            "I am not sure. Please call NALSA free legal aid at 15100.",
          provider: "gemini",
          isFallback: false,
        };
      } catch (err) {
        if (err instanceof LlmConfigError) {
          if (model === modelsToTry[modelsToTry.length - 1] && !anthropicKey) {
            throw err;
          }
        }
        // Try next fallback model or fall through to Claude
      }
    }
  }

  // 3. Provider fallback: Anthropic Claude if ANTHROPIC_API_KEY is set
  if (anthropicKey) {
    const model = process.env.ANTHROPIC_MODEL?.trim() || "claude-sonnet-5-5";
    try {
      const client = new Anthropic({ apiKey: anthropicKey });
      const recentHistory = history.slice(-8).map((turn) => ({
        role: turn.role,
        content: turn.text,
      }));
      const userText = `Requested reply language code: ${lang}\n\n${effectiveContext}\n\nUser question: ${question}`;

      let userContent: Anthropic.MessageParam["content"] = userText;
      if (isBinaryAttachment && attachment) {
        if (attachment.mimeType === "application/pdf") {
          userContent = [
            {
              type: "document",
              source: {
                type: "base64",
                media_type: "application/pdf",
                data: attachment.dataBase64,
              },
            },
            { type: "text", text: userText },
          ];
        } else if (
          attachment.mimeType === "image/png" ||
          attachment.mimeType === "image/jpeg" ||
          attachment.mimeType === "image/webp"
        ) {
          userContent = [
            {
              type: "image",
              source: {
                type: "base64",
                media_type: attachment.mimeType,
                data: attachment.dataBase64,
              },
            },
            { type: "text", text: userText },
          ];
        }
      }

      const response = await withTimeout(
        client.messages.create({
          model,
          max_tokens: maxOutputTokens ?? 650,
          system,
          messages: [
            ...recentHistory,
            {
              role: "user",
              content: userContent,
            },
          ],
        }),
        ATTEMPT_TIMEOUT_MS
      );

      const textBlock = response.content.find((b) => b.type === "text");
      const text =
        textBlock && "text" in textBlock
          ? textBlock.text.trim()
          : "I am not sure. Please call NALSA free legal aid at 15100.";

      return {
        text,
        provider: "claude",
        isFallback: false,
      };
    } catch (err) {
      logAttempt("claude", model, extractStatusCode(err), 1);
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
