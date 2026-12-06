"use client";

import React from "react";
import { Lock, Scale, ShieldCheck, Trash2 } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import {
  LEGAL_REVIEW_STATUS,
  PRIVACY_LAST_REVIEWED,
  TEAM_NAME,
  TRANSLATION_REVIEW_STATUS,
} from "@/lib/brand";

interface PrivacyPanelProps {
  onClearSession?: () => void;
  countersEnabled?: boolean;
}

export default function PrivacyPanel({
  onClearSession,
  countersEnabled = false,
}: PrivacyPanelProps) {
  const { t, uiLanguage } = useLanguage();
  const isDraft =
    LEGAL_REVIEW_STATUS === "draft" || TRANSLATION_REVIEW_STATUS === "draft";

  const dataFlowRows = [
    {
      service: "Sarvam AI",
      receives: t("privacy.sarvamReceives"),
      why: t("privacy.sarvamWhy"),
    },
    {
      service: "Groq / Google Gemini / Anthropic",
      receives: t("privacy.aiReceives"),
      why: t("privacy.aiWhy"),
    },
    {
      service: "eCourtsIndia",
      receives: t("privacy.ecourtsReceives"),
      why: t("privacy.ecourtsWhy"),
    },
    {
      service: "Google Speech (Chrome)",
      receives: t("privacy.googleSpeechReceives"),
      why: t("privacy.googleSpeechWhy"),
    },
  ];

  return (
    <div
      lang={uiLanguage === "xx" ? "en" : uiLanguage}
      className="space-y-6"
    >
      <section className="rounded-2xl bg-white p-6 shadow-[0_2px_12px_rgb(0,0,0,0.03)] ring-1 ring-slate-900/[0.05]">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8EDF9] text-[#1F3A8A]">
            <ShieldCheck className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <div>
            <h2 className="text-[22px] font-bold tracking-tight text-[#0F172A]">
              {t("privacy.title")}
            </h2>
            <p className="text-[14px] text-[#475569]">{t("privacy.subtitle")}</p>
          </div>
        </div>

        <div className="mt-5 space-y-4 text-[14px] leading-[1.65] text-[#475569]">
          <p className="text-[#0F172A]">{t("privacy.exactSummary")}</p>

          <p className="rounded-xl bg-[#FAFAF9] px-4 py-3 text-[13px] ring-1 ring-slate-900/[0.05]">
            {t("privacy.dpdpNote")}
          </p>

          <div>
            <h3 className="mb-2 text-[16px] font-semibold text-[#0F172A]">
              {t("privacy.dataFlowTitle")}
            </h3>
            {/* Stacked cards below 640px (sm) */}
            <div className="space-y-3 md:hidden">
              {dataFlowRows.map((row) => (
                <div
                  key={row.service}
                  className="rounded-xl border border-[#E7E4DD] bg-[#FAFAF9] p-3.5 text-[13px]"
                >
                  <div className="font-semibold text-[#0F172A]">
                    {row.service}
                  </div>
                  <div className="mt-1.5">
                    <span className="font-semibold text-[#475569]">
                      {t("privacy.colReceives")}:{" "}
                    </span>
                    <span>{row.receives}</span>
                  </div>
                  <div className="mt-1">
                    <span className="font-semibold text-[#475569]">
                      {t("privacy.colWhy")}:{" "}
                    </span>
                    <span>{row.why}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Table from md (768px) up */}
            <div className="hidden overflow-x-auto rounded-xl border border-[#E7E4DD] md:block">
              <table className="w-full text-left text-[13px]">
                <thead className="bg-[#FAFAF9] text-[#0F172A]">
                  <tr>
                    <th scope="col" className="px-3 py-2.5 font-semibold">
                      {t("privacy.colService")}
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">
                      {t("privacy.colReceives")}
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">
                      {t("privacy.colWhy")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {dataFlowRows.map((row) => (
                    <tr key={row.service}>
                      <td className="px-3 py-2.5 font-semibold text-[#0F172A]">
                        {row.service}
                      </td>
                      <td className="px-3 py-2.5">{row.receives}</td>
                      <td className="px-3 py-2.5">{row.why}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex gap-3 pt-1">
            <Lock
              className="mt-0.5 h-5 w-5 shrink-0 text-[#1F3A8A]"
              strokeWidth={1.75}
            />
            <div>
              <h3 className="font-semibold text-[#0F172A]">
                {t("privacy.localPrefsTitle")}
              </h3>
              <p className="mt-0.5 text-[14px]">
                {t("privacy.localPrefsBody")}
              </p>
              <p className="mt-1.5 text-[14px]">
                {t("privacy.offlineCacheNote")}
              </p>
              <p className="mt-1.5 text-[14px]">
                <a
                  href="https://ecourtsindia.com/privacy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#1F3A8A] underline hover:text-[#172D6B]"
                >
                  {t("records.ecourtsPrivacyLinkLabel")}
                </a>
                .
              </p>
            </div>
          </div>

          <p className="text-[12px] text-[#6B6860]">
            {t("privacy.countersStatusLabel")}:{" "}
            {countersEnabled
              ? t("privacy.countersStatusOn")
              : t("privacy.countersStatusOff")}
          </p>

          <p className="text-[12px] text-[#6B6860]">
            {t("privacy.lastReviewedLabel", { date: PRIVACY_LAST_REVIEWED })}
          </p>
        </div>

        {onClearSession && (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClearSession}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#FAFAF9] px-4 text-[14px] font-semibold text-[#0F172A] ring-1 ring-slate-900/10 transition-colors duration-150 hover:bg-[#FDECEA] hover:text-[#B42318] hover:ring-red-900/15"
            >
              <Trash2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>{t("privacy.clearSessionBtn")}</span>
            </button>
          </div>
        )}
      </section>

      <section className="rounded-2xl bg-white p-6 shadow-[0_2px_12px_rgb(0,0,0,0.03)] ring-1 ring-slate-900/[0.05]">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8EDF9] text-[#1F3A8A]">
            <Scale className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <h2 className="text-[22px] font-bold tracking-tight text-[#0F172A]">
            {t("privacy.aboutTitle")}
          </h2>
        </div>

        <p className="mt-4 text-[14px] leading-[1.6] text-[#475569]">
          {t("privacy.aboutBody", { teamName: TEAM_NAME })}
        </p>

        <p className="mt-2 text-[13px] text-[#475569]">
          <span className="font-semibold text-[#0F172A]">
            {t("privacy.architectureLink")}:
          </span>{" "}
          <code className="rounded bg-[#FAFAF9] px-1.5 py-0.5 text-[12px]">
            {"docs/architecture.md"}
          </code>{" "}
          ·{" "}
          <span className="font-semibold text-[#0F172A]">
            {t("privacy.securityLink")}:
          </span>{" "}
          <code className="rounded bg-[#FAFAF9] px-1.5 py-0.5 text-[12px]">
            {"docs/security-notes.md"}
          </code>
        </p>

        {isDraft && (
          <p className="mt-3 rounded-xl bg-[#FFFBEB] px-4 py-3 text-[13px] font-medium text-[#92400E] ring-1 ring-amber-900/10">
            {t("privacy.draftNotice")}
          </p>
        )}
      </section>
    </div>
  );
}
