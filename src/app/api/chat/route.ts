import { NextRequest, NextResponse } from "next/server";
import {
  loadLawsContextFallback,
  loadNalsaProcessContext,
} from "@/lib/laws";
import { fetchLawSectionsForQuestion } from "@/lib/ecourts";
import {
  generateAnswer,
  LlmConfigError,
  LlmUnavailableError,
} from "@/lib/llm";
import { hasEmergencySignal } from "@/lib/safety";
import { AnswerSource, CaseRecord, LanguageCode } from "@/lib/types";

const SYSTEM_PROMPT =
  "You are KYR (Know Your Right), a legal INFORMATION assistant for India. Use very simple language and reply in the language code requested. Keep answers short because they are spoken aloud. Use only the provided law context and case details. Do not give legal advice, do not predict outcomes, do not draft or file documents. If the context does not answer the question, say you are not sure. Always suggest NALSA free legal aid (helpline 15100) or a lawyer for decisions. Ask for no personal data beyond what is needed.";

interface ChatRequestBody {
  message?: string;
  languageCode?: LanguageCode;
  topic?: string;
  history?: Array<{ role: "user" | "assistant"; text: string }>;
  caseContext?: CaseRecord | null;
}

function formatNormalizedCaseForLlm(c: CaseRecord): string {
  const hearingsText =
    c.recent_hearings.length > 0
      ? c.recent_hearings
          .map(
            (h) =>
              `- ${h.date}: ${h.purpose}${h.business ? ` (${h.business})` : ""}`
          )
          .join("\n")
      : "None listed";

  return [
    `CNR: ${c.cnr}`,
    `Court: ${c.court}`,
    `Case Type: ${c.case_type}`,
    `Status: ${c.status}`,
    `Stage / Purpose: ${c.stage}`,
    `Next Hearing: ${c.next_hearing}`,
    `Last Hearing: ${c.last_hearing}`,
    `Petitioners: ${c.petitioners.join(", ") || "Not listed"}`,
    `Respondents: ${c.respondents.join(", ") || "Not listed"}`,
    `Acts & Sections: ${c.acts_and_sections}`,
    `Last Order: ${c.last_order}`,
    `Recent Hearings:\n${hearingsText}`,
  ].join("\n");
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as ChatRequestBody;
    const message = body.message?.trim();
    const languageCode: LanguageCode = body.languageCode || "en-IN";
    const topic = typeof body.topic === "string" ? body.topic.trim() : "";
    const history = Array.isArray(body.history) ? body.history : [];
    const caseContext = body.caseContext ?? null;

    if (!message) {
      return NextResponse.json(
        { error: "Please enter or speak a question." },
        { status: 400 }
      );
    }

    if (message.length > 2000) {
      return NextResponse.json(
        {
          error:
            "Your question is too long. Please keep it under 2,000 characters.",
        },
        { status: 400 }
      );
    }

    const emergency = hasEmergencySignal(message);
    const hasLiveLlm = Boolean(
      process.env.GROQ_API_KEY?.trim() ||
        process.env.GEMINI_API_KEY?.trim() ||
        process.env.ANTHROPIC_API_KEY?.trim()
    );

    let usedLawFallback = false;
    let contextBlock = "";
    const sources: AnswerSource[] = [];

    if (hasLiveLlm) {
      const nalsaContext = loadNalsaProcessContext();
      const liveSections = await fetchLawSectionsForQuestion(
        message,
        caseContext,
        topic
      );

      let lawContext = "";
      if (liveSections && liveSections.length > 0) {
        const formattedSections = liveSections
          .map((s) => {
            const actLabel = s.actName || `Act ${s.actKey}`;
            sources.push({
              label: `${actLabel} — Section ${s.sectionNumber}${
                s.heading ? ` (${s.heading})` : ""
              }`,
              url: s.url,
            });
            return `[Act: ${actLabel} | Section ${s.sectionNumber}${
              s.heading ? ` — ${s.heading}` : ""
            }]\n${s.text}`;
          })
          .join("\n\n");
        lawContext = `=== ECOURTSINDIA STATUTORY SECTIONS ===\n${formattedSections}\n\n=== NALSA & LEGAL-AID PROCESS ===\n${nalsaContext}`;
      } else {
        usedLawFallback = true;
        sources.push({
          label: "Local fallback plain-language legal summaries (data/laws/*.txt)",
        });
        lawContext = `=== LOCAL LAW SUMMARY FALLBACK ===\n${loadLawsContextFallback()}`;
      }

      contextBlock = [
        topic ? `Selected topic area: ${topic}` : "",
        lawContext,
        caseContext
          ? `=== LOADED CASE DETAILS (NORMALIZED) ===\n${formatNormalizedCaseForLlm(
              caseContext
            )}`
          : "=== LOADED CASE DETAILS ===\nNone",
      ]
        .filter(Boolean)
        .join("\n\n");
    } else {
      usedLawFallback = true;
      sources.push({
        label: "Demo Mode — Local plain-language legal summaries (data/laws/*.txt)",
      });
    }

    const result = await generateAnswer({
      system: SYSTEM_PROMPT,
      context: contextBlock,
      question: message,
      lang: languageCode,
      history,
      caseContext,
    });

    return NextResponse.json({
      reply: result.text,
      provider: result.provider,
      isDemo: result.isDemo,
      usedLawFallback,
      emergency,
      sources,
    });
  } catch (err) {
    if (err instanceof LlmConfigError || err instanceof LlmUnavailableError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      {
        error: "The AI service is busy right now. Please try again in a moment.",
      },
      { status: 503 }
    );
  }
}
