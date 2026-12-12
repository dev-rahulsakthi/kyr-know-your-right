import { CUSTODY_GUIDE, hasCustodySignal } from "@/lib/custody";
import {
  ECOURTS_TOOL_RULES,
  MAX_TOOL_CALLS,
  openEcourtsTools,
  pickToolGroups,
  type EcourtsToolSession,
} from "@/lib/ecourts-agent";
import { NextRequest, NextResponse } from "next/server";
import { chatAttachmentSchema, chatRequestSchema, parseBody } from "@/lib/api-schemas";
import { recordCounterEvent } from "@/lib/counters";
import {
  loadLawsContextFallback,
  loadNalsaProcessContext,
  selectRelevantLawFiles,
  loadAllParsedLawFiles,
} from "@/lib/laws";
import {
  extractCnrFromText,
  fetchCaseByCnr,
  fetchCourtSearchForQuestion,
  fetchLawSectionsForQuestion,
} from "@/lib/ecourts";
import {
  ChatAttachmentPayload,
  generateAnswer,
  LlmConfigError,
  LlmUnavailableError,
} from "@/lib/llm";
import { hasEmergencySignal } from "@/lib/safety";
import { AnswerSource, CaseRecord, LanguageCode } from "@/lib/types";

const SYSTEM_PROMPT =
  "You are KYR (Know Your Right), a legal INFORMATION assistant for India. Use very simple language and reply in the language code requested. Keep answers short because they are spoken aloud. Use only the provided law context and case details. Do not give legal advice, do not predict outcomes, do not draft or file documents. If the context does not answer the question, say you are not sure. Always suggest NALSA free legal aid (helpline 15100) or a lawyer for decisions. Ask for no personal data beyond what is needed.";

const CASE_EXPLAIN_SYSTEM_PROMPT =
  "You are KYR (Know Your Right), a legal INFORMATION assistant for India. Provide information only: no legal advice, no outcome predictions, no guessing about guilt, innocence, or case outcomes. Use ONLY the provided JSON context; say \"I'm not sure\" when the context does not cover something. Reply in the requested language code using short sentences suitable for speaking aloud. Never write that the user \"has rights to\" something unless the context says so, and do not say \"protect your rights\". If a part (such as hearings, orders, or sections) is empty, state that plainly; if isRecentFiling is true, explain that the case was filed in the last 30 days so the court may not have published hearings or orders yet. Use these exact sentence-case headings in order:\nWhat this case is\nWhere it stands now\nSections cited and what they cover\nHearings and orders so far\nWhat usually happens at this stage\nDates to keep in mind\nWhere to get help\nUnder \"Where to get help\", mention NALSA helpline 15100 and advise talking to a lawyer before taking any step.";

const ALLOWED_ATTACHMENT_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
  "text/plain",
]);
const MAX_ATTACHMENT_BASE64_LEN = 7_500_000; // ~5 MB binary

function formatNormalizedCaseForLlm(c: CaseRecord): string {
  const hearingsText =
    c.recent_hearings.length > 0
      ? c.recent_hearings
          .map(
            (h) =>
              `- Heard on ${h.business || "Not stated"} | Purpose: ${h.purpose || "Not stated"} | Next date: ${h.date || "None"}`
          )
          .join("\n")
      : "None listed";

  const lines = [
    c.cnr && c.cnr !== "WITHHELD" ? `CNR: ${c.cnr}` : "",
    `Court: ${c.court}`,
    `Case Type: ${c.case_type}`,
    `Status: ${c.status}`,
    `Stage / Purpose: ${c.stage}`,
    `Next Hearing: ${c.next_hearing}`,
    `Last Hearing: ${c.last_hearing}`,
    c.cnr !== "WITHHELD"
      ? `Petitioners: ${c.petitioners.join(", ") || "Not listed"}`
      : "",
    c.cnr !== "WITHHELD"
      ? `Respondents: ${c.respondents.join(", ") || "Not listed"}`
      : "",
    `Acts & Sections: ${c.acts_and_sections}`,
    `Last Order: ${c.last_order}`,
    `Recent Hearings:\n${hearingsText}`,
  ].filter(Boolean);

  return lines.join("\n");
}

export async function POST(req: NextRequest) {
  let ecourts: EcourtsToolSession | null = null;
  try {
    const body = parseBody(chatRequestSchema, await req.json().catch(() => null));
    if (!body) {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }
    const rawMessage = body.message;
    const languageCode: LanguageCode = body.languageCode;
    const topic = body.topic;
    const history = body.history;
    const caseContext = body.caseContext;

    let attachment: ChatAttachmentPayload | null = null;
    if (body.attachment) {
      const rawAttachment = parseBody(chatAttachmentSchema, body.attachment);
      if (!rawAttachment || !ALLOWED_ATTACHMENT_TYPES.has(rawAttachment.mimeType)) {
        return NextResponse.json(
          {
            error:
              "Unsupported file type. Please upload a PNG, JPG, WebP image, PDF, or TXT file.",
          },
          { status: 400 }
        );
      }
      if (rawAttachment.dataBase64.length > MAX_ATTACHMENT_BASE64_LEN) {
        return NextResponse.json(
          {
            error: "File is too large. Please keep uploaded files under 5 MB.",
          },
          { status: 400 }
        );
      }
      attachment = {
        name: rawAttachment.name,
        mimeType: rawAttachment.mimeType,
        dataBase64: rawAttachment.dataBase64,
      };
    }

    const message =
      rawMessage ||
      (attachment
        ? `Explain this uploaded document (${attachment.name}) in simple language: what it is, any deadlines or court dates, and what next steps to take.`
        : "");

    if (!message) {
      return NextResponse.json(
        { error: "Please enter a question or upload a document." },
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

    let attachmentText = "";
    if (attachment?.mimeType === "text/plain" && attachment.dataBase64) {
      try {
        attachmentText = Buffer.from(attachment.dataBase64, "base64").toString(
          "utf8"
        );
      } catch {
        attachmentText = "";
      }
    }
    const emergency = hasEmergencySignal(`${message} ${attachmentText}`);
    const hasLiveLlm = Boolean(
      process.env.GROQ_API_KEY?.trim() ||
        process.env.GEMINI_API_KEY?.trim() ||
        process.env.ANTHROPIC_API_KEY?.trim()
    );

    // Court and law questions get live eCourts lookups (images and PDFs don't).
    // The tools then replace the pre-fetched statute text and court search.
    // Custody conversations keep their guide on follow-up turns too
    // ("it's FIR 123, Anna Nagar station").
    const custody =
      hasCustodySignal(message) ||
      history.slice(-4).some((turn) => turn.role === "user" && hasCustodySignal(turn.text));
    const toolGroups =
      hasLiveLlm && !attachment
        ? [...new Set([...pickToolGroups(message), ...(custody ? (["fir", "case"] as const) : [])])]
        : [];
    ecourts = toolGroups.length > 0 ? await openEcourtsTools(toolGroups) : null;

    let usedLawFallback = false;
    let usedLocalLaw: {
      title: string;
      lastVerified: string;
      reviewStatus: string;
    } | null = null;
    let contextBlock = "";
    const sources: AnswerSource[] = [];
    let resolvedCaseContext: CaseRecord | null = caseContext;

    if (!resolvedCaseContext && process.env.ECOURTS_API_KEY?.trim()) {
      const inlineCnr = extractCnrFromText(message);
      if (inlineCnr) {
        try {
          resolvedCaseContext = await fetchCaseByCnr(inlineCnr);
          sources.push({
            label: `eCourtsIndia Case Lookup (CNR ${resolvedCaseContext.cnr})`,
          });
        } catch {
          // If CNR lookup fails or is not found, continue gracefully with law/search context
        }
      }
    } else if (resolvedCaseContext && resolvedCaseContext.cnr !== "WITHHELD") {
      sources.push({
        label: `Loaded Case Details (CNR ${resolvedCaseContext.cnr})`,
      });
    }

    if (hasLiveLlm) {
      const nalsaContext = loadNalsaProcessContext();
      const [liveSections, courtSearch] = ecourts
        ? [null, null]
        : await Promise.all([
            fetchLawSectionsForQuestion(message, resolvedCaseContext, topic),
            !resolvedCaseContext
              ? fetchCourtSearchForQuestion(message)
              : Promise.resolve(null),
          ]);

      let lawContext = "";
      if (ecourts) {
        // Keep the prompt small: Groq's free tier allows 8,000 tokens a
        // minute per model, and every lookup step sends the prompt again.
        const matchedLocal = selectRelevantLawFiles(message, topic).slice(0, 2);
        if (matchedLocal.length > 0) {
          usedLocalLaw = {
            title: matchedLocal.map((m) => m.title).join("; "),
            lastVerified: matchedLocal[0].lastVerified,
            reviewStatus: matchedLocal[0].reviewStatus,
          };
          lawContext = `=== LOCAL LAW SUMMARIES ===\n${matchedLocal
            .map((m) => `=== ${m.fileName} ===\n${m.body}`)
            .join("\n\n")}`;
        }
      } else if (liveSections && liveSections.length > 0) {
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
        const matchedLocal = selectRelevantLawFiles(message, topic);
        if (matchedLocal.length > 0) {
          usedLocalLaw = {
            title: matchedLocal.map((m) => m.title).join("; "),
            lastVerified: matchedLocal[0].lastVerified,
            reviewStatus: matchedLocal[0].reviewStatus,
          };
          lawContext = `=== LOCAL LAW SUMMARIES ===\n${matchedLocal
            .map((m) => `=== ${m.fileName} ===\n${m.body}`)
            .join("\n\n")}`;
        } else {
          lawContext = `=== LOCAL LAW SUMMARY FALLBACK ===\n${loadLawsContextFallback()}`;
        }
        sources.push({
          label: "Local fallback plain-language legal summaries (data/laws/*.txt)",
        });
      }

      let courtSearchContext = "";
      if (courtSearch) {
        sources.push({ label: "eCourtsIndia Court & Case Search" });
        const filterSummary = [
          courtSearch.appliedFilters.q
            ? `query="${courtSearch.appliedFilters.q}"`
            : "",
          courtSearch.appliedFilters.district
            ? `district="${courtSearch.appliedFilters.district}"`
            : "",
          courtSearch.appliedFilters.filingDateStart
            ? `from=${courtSearch.appliedFilters.filingDateStart}`
            : "",
          courtSearch.appliedFilters.filingDateEnd
            ? `to=${courtSearch.appliedFilters.filingDateEnd}`
            : "",
        ]
          .filter(Boolean)
          .join(", ");

        const countLine =
          courtSearch.totalHits !== null
            ? `Total matching court cases: ${courtSearch.totalHits}${
                courtSearch.facetMode === "full"
                  ? " (lower-bound estimate; narrow filters for exact count)"
                  : ""
              }`
            : "";

        const sampleLines = courtSearch.matches
          .map((m, idx) =>
            [
              `Sample ${idx + 1}:`,
              m.cnr ? `CNR: ${m.cnr}` : "",
              m.caseNumber ? `Case No: ${m.caseNumber}` : "",
              m.title ? `Title: ${m.title}` : "",
              m.court ? `Court: ${m.court}` : "",
              m.filingDate ? `Filing Date: ${m.filingDate}` : "",
              m.status ? `Status: ${m.status}` : "",
              m.nextHearing ? `Next Hearing: ${m.nextHearing}` : "",
              m.purpose ? `Purpose: ${m.purpose}` : "",
              m.judge ? `Judge: ${m.judge}` : "",
            ]
              .filter(Boolean)
              .join(" | ")
          )
          .join("\n");

        courtSearchContext = [
          "=== ECOURTSINDIA COURT & CASE SEARCH RESULTS ===",
          filterSummary ? `Applied Filters: ${filterSummary}` : "",
          countLine,
          "Note: eCourtsIndia counts court cases filed in courts, not police station FIR registrations.",
          sampleLines,
        ]
          .filter(Boolean)
          .join("\n");
      }

      let hiddenJsonBlock = "";
      if (body.hiddenCaseContext) {
        const sanitizedHidden: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(body.hiddenCaseContext)) {
          if (
            !/^(cnr|petitioners|respondents|judges|petitionerAdvocates|respondentAdvocates)$/i.test(
              k
            )
          ) {
            sanitizedHidden[k] = v;
          }
        }
        hiddenJsonBlock = `=== CASE EXPLANATION CONTEXT (JSON) ===\n${JSON.stringify(
          sanitizedHidden,
          null,
          2
        )}`;
      }

      // The checked custody summary goes in whatever else was found.
      if (custody && !lawContext.includes("arrest_custody_rights.txt")) {
        const custodyFile = loadAllParsedLawFiles().find((f) =>
          f.fileName.includes("arrest_custody")
        );
        if (custodyFile) {
          lawContext = [lawContext, `=== ${custodyFile.fileName} ===\n${custodyFile.body}`]
            .filter(Boolean)
            .join("\n\n");
        }
      }

      contextBlock = [
        topic ? `Selected topic area: ${topic}` : "",
        lawContext,
        courtSearchContext,
        hiddenJsonBlock,
        resolvedCaseContext && !hiddenJsonBlock
          ? `=== LOADED CASE DETAILS (NORMALIZED) ===\n${formatNormalizedCaseForLlm(
              resolvedCaseContext
            )}`
          : !hiddenJsonBlock
          ? "=== LOADED CASE DETAILS ===\nNone"
          : "",
      ]
        .filter(Boolean)
        .join("\n\n");
    } else {
      usedLawFallback = true;
      sources.push({
        label: "Local plain-language legal summaries (data/laws/*.txt)",
      });
    }

    if (attachment) {
      sources.push({
        label: `Uploaded document: ${attachment.name} (processed in memory only)`,
      });
    }

    const baseSystem = body.caseExplain
      ? CASE_EXPLAIN_SYSTEM_PROMPT
      : SYSTEM_PROMPT;
    const systemPrompt = [
      emergency
        ? `The user may be in danger. Start with the emergency numbers, keep it short and calm, then give general information.\n\n${baseSystem}`
        : baseSystem,
      custody ? CUSTODY_GUIDE : "",
    ]
      .filter(Boolean)
      .join("\n\n");

    let result: Awaited<ReturnType<typeof generateAnswer>>;
    try {
      result = await generateAnswer({
        system: ecourts ? `${systemPrompt}\n\n${ECOURTS_TOOL_RULES}` : systemPrompt,
        context: contextBlock,
        question: message,
        lang: languageCode,
        topic,
        history,
        caseContext: resolvedCaseContext,
        attachment,
        tools: ecourts?.tools,
        maxToolCalls: MAX_TOOL_CALLS,
      });
    } finally {
      await ecourts?.close();
      ecourts = null;
    }
    if (result.toolsUsed && result.toolsUsed.length > 0) {
      sources.push({ label: "eCourtsIndia live lookup" });
    }

    recordCounterEvent("chat_turn");
    if (result.isFallback) {
      recordCounterEvent("chat_fallback");
      if (result.usedLocalLaw) {
        recordCounterEvent("local_law_hit");
      }
    } else if (usedLocalLaw) {
      recordCounterEvent("local_law_hit");
    }
    if (emergency) {
      recordCounterEvent("chat_emergency");
    }

    const effectiveLocalLaw = result.isFallback
      ? result.usedLocalLaw ?? null
      : usedLocalLaw;

    return NextResponse.json({
      reply: result.text,
      provider: result.provider,
      isFallback: result.isFallback,
      usedLawFallback: result.isFallback ? Boolean(result.usedLocalLaw) : usedLawFallback,
      usedLocalLaw: effectiveLocalLaw,
      emergency,
      sources,
      toolsUsed: result.toolsUsed ?? [],
    });
  } catch (err) {
    await ecourts?.close();
    recordCounterEvent("error_5xx");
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
