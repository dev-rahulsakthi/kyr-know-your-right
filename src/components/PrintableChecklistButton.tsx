"use client";

import React from "react";
import { Printer } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { getStageChecklist, getTopicChecklist } from "@/lib/checklists";
import { TopicId } from "@/lib/types";

interface PrintableChecklistButtonProps {
  mode: "stage" | "topic";
  stage?: string;
  topic?: TopicId;
}

export default function PrintableChecklistButton({
  mode,
  stage = "",
  topic = "general",
}: PrintableChecklistButtonProps) {
  const { t, uiLanguage } = useLanguage();
  const checklist =
    mode === "stage"
      ? getStageChecklist(stage, uiLanguage)
      : getTopicChecklist(topic, uiLanguage);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (typeof window !== "undefined" && typeof window.print === "function") {
            window.print();
          }
        }}
        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-paper px-3.5 text-caption font-semibold text-ink ring-1 ring-slate-900/10 transition-colors hover:bg-primary-soft hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <Printer className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{t("checklist.printBtn")}</span>
      </button>

      <div className="kyr-print-only" aria-hidden="true">
        <h1 className="text-title-lg font-bold text-black">{checklist.title}</h1>
        <ul className="mt-4 list-disc space-y-2 pl-6 text-body-lg text-black">
          {checklist.items.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ul>
        <p className="mt-6 font-semibold text-black">{checklist.footer}</p>
        <p className="mt-2 text-body-sm text-muted">{checklist.printNote}</p>
      </div>
    </>
  );
}
