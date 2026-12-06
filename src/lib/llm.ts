import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI } from "@google/genai";
import { getDemoResponse } from "./demo-responses";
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
  history?: Array<{ role: "user" | "assistant"; text: string }>;
  caseContext?: CaseRecord | null;
  attachment?: ChatAttachmentPayload | null;
  /** Optional override for testing retry/fallback behavior without network calls. */
  geminiCallerOverride?: (model: string) => Promise<string>;
}

export interface GenerateAnswerResult {
  text: string;
  provider: "groq" | "gemini" | "claude" | "demo";
  isDemo: boolean;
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
  messages: Array<{ role: string; content: string }>
): Promise<string> {
  let lastError: unknown;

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
            max_tokens: 600,
            temperature: 0.2,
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

        if (NON_RETRYABLE_STATUSES.has(status) || !RETRYABLE_STATUSES.has(status) || attempt > MAX_RETRIES) {
          throw err;
        }

        const baseMs = 1000 * Math.pow(2, attempt - 1);
        const jitterMs = Math.floor(Math.random() * 250);
        await sleep(baseMs + jitterMs);
        continue;
      }

      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content || "";
      return text.trim();
    } catch (err) {
      lastError = err;
      if (err instanceof LlmConfigError) {
        throw err;
      }
      const status = extractStatusCode(err);
      logAttempt("groq", model, status, attempt);

      if (NON_RETRYABLE_STATUSES.has(status) || !RETRYABLE_STATUSES.has(status) || attempt > MAX_RETRIES) {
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

export async function generateAnswer({
  system: rawSystem,
  context,
  question,
  lang,
  history = [],
  caseContext = null,
  attachment = null,
  geminiCallerOverride,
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
    const model = process.env.GROQ_MODEL?.trim() || "qwen/qwen3.8-27b";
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

    try {
      const text = await callGroqWithRetries(groqKey, model, messages);
      return {
        text:
          text ||
          "I am not sure. Please call NALSA free legal aid at 15100.",
        provider: "groq",
        isDemo: false,
      };
    } catch (err) {
      if (err instanceof LlmConfigError && !geminiKey && !anthropicKey) {
        throw err;
      }
      if (!geminiKey && !anthropicKey && !geminiCallerOverride) {
        throw new LlmUnavailableError();
      }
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
                maxOutputTokens: 700,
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
              max_output_tokens: 600,
            },
          });
          return (interaction.output_text || "").trim();
        });

        return {
          text:
            text ||
            "I am not sure. Please call NALSA free legal aid at 15100.",
          provider: "gemini",
          isDemo: false,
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
          max_tokens: 650,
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
        isDemo: false,
      };
    } catch (err) {
      logAttempt("claude", model, extractStatusCode(err), 1);
      throw new LlmUnavailableError();
    }
  }

  // If Groq (without binary attachment) or Gemini was configured and failed
  if ((groqKey && !isBinaryAttachment) || geminiKey || geminiCallerOverride) {
    throw new LlmUnavailableError();
  }

  // 4. Demo / text-only fallback for uploaded binary files when no multimodal key is active
  if (isBinaryAttachment && attachment) {
    return {
      text: `I received "${attachment.name}". To read scanned notices, court summons, or PDFs directly, configure GEMINI_API_KEY or ANTHROPIC_API_KEY on the server. Meanwhile, check the document for: (1) the court or sender name, (2) any 16-character CNR number to look up in Case status, and (3) any hearing or reply deadline. For free legal help, call NALSA 15100.`,
      provider: "demo",
      isDemo: true,
    };
  }

  // 5. Demo Mode when no AI key is set
  return {
    text: getDemoResponse(question, lang, caseContext),
    provider: "demo",
    isDemo: true,
  };
}
