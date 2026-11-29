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

export interface GenerateAnswerParams {
  system: string;
  context: string;
  question: string;
  lang: LanguageCode;
  history?: Array<{ role: "user" | "assistant"; text: string }>;
  caseContext?: CaseRecord | null;
  /** Optional override for testing retry/fallback behavior without network calls. */
  geminiCallerOverride?: (model: string) => Promise<string>;
}

export interface GenerateAnswerResult {
  text: string;
  provider: "gemini" | "claude" | "demo";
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
  provider: "gemini" | "claude",
  model: string,
  status: number,
  attempt: number
): void {
  // Log only provider, model, status code, and attempt number (never keys, prompts, or user text)
  console.warn(JSON.stringify({ provider, model, status, attempt }));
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
  system,
  context,
  question,
  lang,
  history = [],
  caseContext = null,
  geminiCallerOverride,
}: GenerateAnswerParams): Promise<GenerateAnswerResult> {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim();

  // 1. Free-first: Gemini Interactions API (stateless store: false, no previous_interaction_id)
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
      context,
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

  // 2. Provider fallback: Anthropic Claude if ANTHROPIC_API_KEY is set
  if (anthropicKey) {
    const model = process.env.ANTHROPIC_MODEL?.trim() || "claude-sonnet-5-5";
    try {
      const client = new Anthropic({ apiKey: anthropicKey });
      const recentHistory = history.slice(-8).map((turn) => ({
        role: turn.role,
        content: turn.text,
      }));
      const userContent = `Requested reply language code: ${lang}\n\n${context}\n\nUser question: ${question}`;

      const response = await withTimeout(
        client.messages.create({
          model,
          max_tokens: 600,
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

  // If Gemini was configured (or overridden) and failed all models/providers
  if (geminiKey || geminiCallerOverride) {
    throw new LlmUnavailableError();
  }

  // 3. Demo Mode when neither AI key is set
  return {
    text: getDemoResponse(question, lang, caseContext),
    provider: "demo",
    isDemo: true,
  };
}
