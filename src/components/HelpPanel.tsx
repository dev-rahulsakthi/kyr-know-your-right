"use client";

import React from "react";
import {
  Copy,
  ExternalLink,
  FileSearch,
  Globe,
  Mic,
  Paperclip,
  Phone,
  Search,
  ShieldCheck,
} from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import {
  LEGAL_REVIEW_STATUS,
  TRANSLATION_REVIEW_STATUS,
} from "@/lib/brand";
import { HELPLINES_LAST_VERIFIED, VERIFIED_HELPLINES } from "@/lib/helplines";

interface HelpPanelProps {
  onCopyNumber?: (number: string) => void;
}

export default function HelpPanel({ onCopyNumber }: HelpPanelProps) {
  const { t, uiLanguage } = useLanguage();

  const helplines = VERIFIED_HELPLINES.map((h) => ({
    name: t(h.labelKey),
    number: h.number,
    purpose: t(h.labelKey) + " — " + t(h.whenToCallKey),
    whenToCall: t(h.whenToCallKey),
  }));

  const handleCopy = async (num: string) => {
    try {
      await navigator.clipboard.writeText(num);
      onCopyNumber?.(num);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      lang={uiLanguage === "xx" ? "en" : uiLanguage}
      className="space-y-6"
    >
      <section className="rounded-2xl bg-white p-4 shadow-[0_2px_12px_rgb(0,0,0,0.03)] ring-1 ring-slate-900/[0.05] sm:p-6">
        <h2 className="text-[22px] font-bold tracking-tight text-[#0F172A]">
          {t("help.helplinesTitle")}
        </h2>
        <p className="mt-1 text-[14px] text-[#475569]">{t("help.subtitle")}</p>

        <div className="mt-4 divide-y divide-slate-100">
          {helplines.map((item) => (
            <div
              key={item.number}
              className="flex flex-col gap-3 py-4 first:pt-2 last:pb-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
            >
              <div className="min-w-0 flex-1">
                <h3 className="text-[16px] font-semibold text-[#0F172A]">
                  {item.name}
                </h3>
                <p className="mt-0.5 text-[14px] text-[#475569]">
                  {item.whenToCall}
                </p>
              </div>

              <div className="flex flex-wrap shrink-0 items-center gap-2">
                <a
                  href={`tel:${item.number}`}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full bg-[#1F3A8A] px-4 text-[14px] font-semibold text-white tabular-nums shadow-xs transition-colors duration-150 hover:bg-[#172D6B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] focus-visible:ring-offset-2 sm:flex-none"
                >
                  <Phone
                    className="h-4 w-4 shrink-0"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>
                    {t("help.callBtn")} {item.number}
                  </span>
                </a>

                <button
                  type="button"
                  onClick={() => void handleCopy(item.number)}
                  aria-label={`${t("help.copyNumber")}: ${item.number}`}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-[#FAFAF9] px-3.5 text-[14px] font-semibold text-[#475569] ring-1 ring-slate-900/10 transition-colors duration-150 hover:bg-[#E8EDF9] hover:text-[#1F3A8A]"
                >
                  <Copy className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  <span>{t("chat.copy")}</span>
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[13px] text-[#475569]">
          <p>{t("help.lastVerified", { date: HELPLINES_LAST_VERIFIED })}</p>
          <a
            href="https://nalsa.gov.in"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center gap-1.5 font-semibold text-[#1F3A8A] hover:underline"
          >
            <span>NALSA</span>
            <ExternalLink
              className="h-4 w-4 shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </a>
        </div>
      </section>

      {/* <section className="rounded-2xl bg-white p-6 shadow-[0_2px_12px_rgb(0,0,0,0.03)] ring-1 ring-slate-900/[0.05]">
        <h2 className="text-[22px] font-bold tracking-tight text-[#0F172A]">
          {t("help.howToUseTitle")}
        </h2>
        <ol className="mt-4 space-y-3 text-[15px] leading-relaxed text-[#0F172A]">
          <li>{t("help.step1")}</li>
          <li>{t("help.step2")}</li>
          <li>{t("help.step3")}</li>
          <li>{t("help.step4")}</li>
          <li>{t("help.step5")}</li>
          <li>{t("help.step6")}</li>
        </ol>
        {(LEGAL_REVIEW_STATUS === "draft" ||
          TRANSLATION_REVIEW_STATUS === "draft") && (
          <p className="mt-4 rounded-xl bg-[#FFFBEB] px-4 py-3 text-[13px] font-medium text-[#92400E] ring-1 ring-amber-900/10">
            {t("privacy.draftNotice")}
          </p>
        )}
      </section> */}

      <section className="rounded-2xl bg-white p-4 shadow-[0_2px_12px_rgb(0,0,0,0.03)] ring-1 ring-slate-900/[0.05] sm:p-6">
        <h2 className="text-[22px] font-bold tracking-tight text-[#0F172A]">
          {t("help.howToUseTitle")}
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {(
            [
              { key: "help.step1", Icon: Globe },
              { key: "help.step2", Icon: Mic },
              { key: "help.step3", Icon: Paperclip },
              { key: "help.step4", Icon: FileSearch },
              { key: "help.step5", Icon: Search },
              { key: "help.step6", Icon: ShieldCheck },
            ] as const
          ).map(({ key, Icon }, idx) => {
            const raw = t(key);
            const stripped = raw.replace(/^\s*\d+\.\s*/, "");
            const colonIdx = stripped.indexOf(":");
            const title =
              colonIdx > 0 ? stripped.slice(0, colonIdx).trim() : "";
            const body =
              colonIdx > 0 ? stripped.slice(colonIdx + 1).trim() : stripped;
            return (
              <div
                key={key}
                className="flex flex-col gap-2 rounded-xl bg-[#FAFAF9] p-4 ring-1 ring-slate-900/[0.05]"
              >
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E8EDF9] text-[#1F3A8A]">
                    <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#1F3A8A] px-1.5 text-[11px] font-bold text-white">
                    {idx + 1}
                  </span>
                  {title && (
                    <h3 className="min-w-0 break-words text-[15px] font-semibold text-[#0F172A]">
                      {title}
                    </h3>
                  )}
                </div>
                <p className="text-[14px] leading-relaxed text-[#475569]">
                  {body}
                </p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
