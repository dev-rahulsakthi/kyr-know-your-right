"use client";

import React, { useState } from "react";
import {
  ClipboardCopy,
  Download,
  ExternalLink,
  Phone,
  Printer,
  Volume2,
} from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import type { CyberChatBotReply } from "@/features/cyber/chat-cyber-flow";
import {
  GUIDANCE_PLANS,
  getCategoryMeta,
  type CapturedAnswer,
  type CyberCategoryId,
} from "@/features/cyber/question-engine";
import { CYBER_FACTS } from "@/lib/cyber/facts";

interface CyberChatCardsProps {
  reply: CyberChatBotReply;
  isLatest: boolean;
  onSelectChip: (text: string) => void;
  onEditCaptured?: (field: string, value: string) => void;
  onSpeakText?: (text: string) => void | Promise<void>;
  onCopyText?: (text: string) => void;
}

export default function CyberChatCards({
  reply,
  isLatest,
  onSelectChip,
  onEditCaptured,
  onSpeakText,
  onCopyText,
}: CyberChatCardsProps) {
  const { t } = useLanguage();
  const [editingField, setEditingField] = useState<string | null>(null);
  const [editVal, setEditVal] = useState("");

  if (reply.kind === "urgency_1930") {
    return (
      <div
        role="alert"
        data-testid="cyber-chat-urgency"
        className="rounded-2xl border-2 border-[#B42318] bg-[#FDECEA] p-4 text-[#0F172A]"
      >
        <p className="text-[18px] font-bold leading-[1.5] text-[#B42318]">{reply.text}</p>
        <div className="mt-3">
          <a
            href={`tel:${CYBER_FACTS.helpline1930.value}`}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#B42318] px-5 py-2.5 text-[16px] font-bold text-white"
          >
            <Phone className="h-5 w-5" aria-hidden="true" />
            {t("cyber.guided.call1930Now")}
          </a>
        </div>
      </div>
    );
  }

  if (reply.kind === "safety_pause") {
    return (
      <div
        role="alert"
        className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-[#0F172A]"
      >
        <p className="text-[18px] leading-[1.6] text-amber-950">{reply.text}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <a
            href={`tel:${CYBER_FACTS.helpline1930.value}`}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#B42318] px-4 py-2 text-[16px] font-bold text-white"
          >
            <Phone className="h-4 w-4" aria-hidden="true" />
            {t("cyber.guided.call1930Btn")}
          </a>
          <a
            href={`tel:${CYBER_FACTS.emergency112.value}`}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-white px-4 py-2 text-[16px] font-bold text-[#B42318] ring-1 ring-red-900/20"
          >
            <Phone className="h-4 w-4" aria-hidden="true" />
            112
          </a>
          {isLatest &&
            reply.chips?.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => onSelectChip(c)}
                className="min-h-[44px] rounded-full bg-[#1F3A8A] px-4 py-2 text-[15px] font-semibold text-white"
              >
                {c}
              </button>
            ))}
        </div>
      </div>
    );
  }

  if (reply.kind === "question" || reply.kind === "confirm_value" || reply.kind === "clarify") {
    return (
      <div className="space-y-2.5" data-testid="cyber-chat-question">
        <p className="text-[18px] font-medium leading-[1.55] text-[#0F172A]">{reply.text}</p>
        {reply.hint && <p className="text-[15px] text-[#475569]">{reply.hint}</p>}
        {isLatest && reply.chips && reply.chips.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {reply.chips.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => onSelectChip(chip)}
                className={`min-h-[44px] rounded-full px-4 py-2 text-[15px] font-semibold transition-colors ${
                  chip === "Skip"
                    ? "bg-slate-100 text-[#0F172A] hover:bg-slate-200"
                    : chip === "I don't know"
                    ? "bg-amber-50 text-amber-950 ring-1 ring-amber-300"
                    : chip === "Yes"
                    ? "bg-[#1F3A8A] text-white"
                    : "bg-[#E8EDF9] text-[#1F3A8A] hover:bg-[#D6E0F5]"
                }`}
              >
                {chip}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (reply.kind === "summary_checklist" && reply.category && reply.answers) {
    const catMeta = getCategoryMeta(reply.category as CyberCategoryId);
    const plan = GUIDANCE_PLANS[reply.category as CyberCategoryId];
    const captured = Object.values(reply.answers) as CapturedAnswer[];

    const plainText = [
      `KYR Cyber Fraud Summary`,
      `Type: ${catMeta.label}`,
      ...captured.map((c) => `${c.label}: ${c.value || c.status}`),
      "",
      "Next steps:",
      ...plan.steps.map((s, i) => `${i + 1}. ${s}`),
      "",
      "Submit this yourself on cybercrime.gov.in or call 1930. KYR files nothing and stores nothing on its server.",
    ].join("\n");

    const downloadTxt = () => {
      const blob = new Blob([plainText], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `kyr-cyber-summary.txt`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    return (
      <div className="space-y-4" data-testid="cyber-chat-summary">
        <div className="rounded-xl bg-[#F8FAFC] p-3.5">
          <p className="text-[13px] font-semibold text-[#64748B]">{t("cyber.guided.fraudTypeHeading")}</p>
          <p className="text-[18px] font-bold text-[#0F172A]">{catMeta.label}</p>
        </div>

        <ul className="divide-y divide-slate-200">
          {captured.map((item) => {
            const isEd = editingField === item.field;
            return (
              <li key={item.field} className="py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold text-[#64748B]">{item.label}</p>
                    {isEd ? (
                      <form
                        className="mt-1 flex gap-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          onEditCaptured?.(item.field, editVal);
                          setEditingField(null);
                        }}
                      >
                        <input
                          type="text"
                          value={editVal}
                          onChange={(e) => setEditVal(e.target.value)}
                          className="min-h-[44px] flex-1 rounded-xl border border-slate-300 px-3 text-[16px]"
                          autoFocus
                        />
                        <button
                          type="submit"
                          className="min-h-[44px] rounded-xl bg-[#1F3A8A] px-4 text-[15px] font-semibold text-white"
                        >
                          {t("cyber.guided.saveBtn")}
                        </button>
                      </form>
                    ) : (
                      <p className="text-[17px] font-semibold text-[#0F172A]">
                        {item.value || (item.status === "skipped" ? "Skipped" : "Not sure")}
                      </p>
                    )}
                  </div>
                  {!isEd && onEditCaptured && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingField(item.field);
                        setEditVal(item.value);
                      }}
                      className="min-h-[44px] rounded-full bg-slate-100 px-3.5 text-[14px] font-semibold text-[#0F172A]"
                    >
                      {t("cyber.guided.changeBtn")}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        <div className="space-y-2">
          <h3 className="text-[18px] font-bold text-[#0F172A]">{t("cyber.guided.nextStepsTitle")}</h3>
          <ol className="space-y-2">
            {plan.steps.map((s, i) => (
              <li key={i} className="flex items-start gap-2.5 rounded-xl bg-[#F8FAFC] p-3 text-[16px] text-[#0F172A]">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1F3A8A] text-[13px] font-bold text-white">
                  {i + 1}
                </span>
                <span>{s}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className="rounded-xl bg-[#F8FAFC] p-3.5">
          <p className="text-[15px] font-bold text-[#0F172A]">{t("cyber.guided.whatToCarry")}</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[15px] text-[#475569]">
            {plan.whatToCarry.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <p className="mt-2.5 text-[15px] font-bold text-[#0F172A]">{t("cyber.guided.whatToSay")}</p>
          <p className="mt-0.5 text-[15px] text-[#0F172A]">{plan.whatToSay}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href={`tel:${CYBER_FACTS.helpline1930.value}`}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#B42318] px-4 py-2 text-[15px] font-bold text-white"
          >
            <Phone className="h-4 w-4" aria-hidden="true" />
            {t("cyber.guided.call1930Btn")}
          </a>
          <a
            href={CYBER_FACTS.portalUrl.value}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#1F3A8A] px-4 py-2 text-[15px] font-bold text-white"
          >
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            {t("cyber.guided.openPortalBtn")}
          </a>
          <button
            type="button"
            onClick={() => onCopyText?.(plainText)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#F8FAFC] px-4 py-2 text-[15px] font-semibold text-[#0F172A] ring-1 ring-slate-900/15"
          >
            <ClipboardCopy className="h-4 w-4" aria-hidden="true" />
            {t("cyber.guided.copyBtn")}
          </button>
          <button
            type="button"
            onClick={downloadTxt}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#F8FAFC] px-4 py-2 text-[15px] font-semibold text-[#0F172A] ring-1 ring-slate-900/15"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {t("cyber.guided.downloadTxtBtn")}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#F8FAFC] px-4 py-2 text-[15px] font-semibold text-[#0F172A] ring-1 ring-slate-900/15"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            {t("cyber.guided.printPdfBtn")}
          </button>
          <button
            type="button"
            onClick={() => void onSpeakText?.(plainText)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#F8FAFC] px-4 py-2 text-[15px] font-semibold text-[#1F3A8A] ring-1 ring-[#1F3A8A]/20"
          >
            <Volume2 className="h-4 w-4" aria-hidden="true" />
            {t("cyber.guided.readAloudBtn")}
          </button>
        </div>

        <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-[15px] font-semibold text-amber-950">
          {t("cyber.guided.submitSelfTitle")} {t("cyber.guided.submitSelfBody")}
        </p>
      </div>
    );
  }

  return <p className="text-[18px] leading-[1.6] text-[#0F172A]">{reply.text}</p>;
}
