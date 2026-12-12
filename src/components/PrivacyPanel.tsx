"use client";

import React from "react";
import { Layers, Lock, Scale, Shield, ShieldCheck, Trash2 } from "lucide-react";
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

  return (
    <div
      lang={uiLanguage === "xx" ? "en" : uiLanguage}
      className="space-y-6"
    >
      <section className="kyr-break-anywhere rounded-2xl bg-white p-4 shadow-[0_2px_12px_rgb(0,0,0,0.03)] ring-1 ring-slate-900/[0.05] sm:p-6">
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

          <div className="rounded-xl border border-slate-200 bg-[#FAFAF9] p-4">
            <h3 className="font-semibold text-[#0F172A]">{t("cyber.dataHandledTitle")}</h3>
            <p className="mt-1 text-[13px] text-[#475569]">{t("cyber.privacyOneLine")}</p>
            <p className="mt-1 text-[13px] text-[#475569]">{t("cyber.privacyDetails")}</p>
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
                  className="-my-2 inline-flex min-h-[44px] items-center font-semibold text-[#1F3A8A] underline hover:text-[#172D6B] md:my-0 md:inline md:min-h-0"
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
              className="inline-flex min-h-[44px] max-w-full items-center gap-2 rounded-full bg-[#FAFAF9] px-4 py-2 text-left text-[14px] font-semibold text-[#0F172A] ring-1 ring-slate-900/10 transition-colors duration-150 hover:bg-[#FDECEA] hover:text-[#B42318] hover:ring-red-900/15"
            >
              <Trash2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>{t("privacy.clearSessionBtn")}</span>
            </button>
          </div>
        )}
      </section>

      <section className="kyr-break-anywhere rounded-2xl bg-white p-4 shadow-[0_2px_12px_rgb(0,0,0,0.03)] ring-1 ring-slate-900/[0.05] sm:p-6">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8EDF9] text-[#1F3A8A]">
            <Scale className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <h2 className="text-[22px] font-bold tracking-tight text-[#0F172A]">
            {t("privacy.aboutTitle")}
          </h2>
        </div>

        <p className="mt-4 text-[14px] leading-[1.65] text-[#475569]">
          {t("privacy.aboutBody", { teamName: TEAM_NAME })}
        </p>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-[#E7E4DD] bg-[#FAFAF9] p-4">
            <div className="flex items-center gap-2">
              <Layers
                className="h-4 w-4 shrink-0 text-[#1F3A8A]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <h3 className="text-[15px] font-semibold text-[#0F172A]">
                {t("privacy.architectureLink")}
              </h3>
            </div>
            <ul className="mt-3 list-disc space-y-2 pl-4 text-[13px] leading-[1.6] text-[#475569]">
              <li>{t("privacy.archPoint1")}</li>
              <li>{t("privacy.archPoint2")}</li>
              <li>{t("privacy.archPoint3")}</li>
              <li>{t("privacy.archPoint4")}</li>
            </ul>
          </div>

          <div className="rounded-xl border border-[#E7E4DD] bg-[#FAFAF9] p-4">
            <div className="flex items-center gap-2">
              <Shield
                className="h-4 w-4 shrink-0 text-[#1F3A8A]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <h3 className="text-[15px] font-semibold text-[#0F172A]">
                {t("privacy.securityLink")}
              </h3>
            </div>
            <ul className="mt-3 list-disc space-y-2 pl-4 text-[13px] leading-[1.6] text-[#475569]">
              <li>{t("privacy.secPoint1")}</li>
              <li>{t("privacy.secPoint2")}</li>
              <li>{t("privacy.secPoint3")}</li>
              <li>{t("privacy.secPoint4")}</li>
            </ul>
          </div>
        </div>

        {isDraft && (
          <p className="mt-3 rounded-xl bg-[#FFFBEB] px-4 py-3 text-[13px] font-medium text-[#92400E] ring-1 ring-amber-900/10">
            {t("privacy.draftNotice")}
          </p>
        )}
      </section>
    </div>
  );
}
