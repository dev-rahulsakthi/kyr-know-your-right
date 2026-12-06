"use client";

import React from "react";
import { Lock, Scale, ShieldCheck, Trash2 } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";

interface PrivacyPanelProps {
  onClearSession?: () => void;
}

export default function PrivacyPanel({ onClearSession }: PrivacyPanelProps) {
  const { t, uiLanguage } = useLanguage();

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

        <div className="mt-5 divide-y divide-slate-100 text-[15px] leading-[1.6] text-[#475569]">
          <div className="flex gap-3 py-3.5 first:pt-0">
            <Lock
              className="mt-0.5 h-5 w-5 shrink-0 text-[#1F3A8A]"
              strokeWidth={1.75}
            />
            <div>
              <h3 className="font-semibold text-[#0F172A]">
                {t("privacy.noStorageTitle")}
              </h3>
              <p className="mt-0.5 text-[14px]">
                {t("privacy.noStorageBody")}
              </p>
            </div>
          </div>

          <div className="flex gap-3 py-3.5">
            <ShieldCheck
              className="mt-0.5 h-5 w-5 shrink-0 text-[#1F3A8A]"
              strokeWidth={1.75}
            />
            <div>
              <h3 className="font-semibold text-[#0F172A]">
                {t("privacy.aiPrivacyTitle")}
              </h3>
              <p className="mt-0.5 text-[14px]">
                {t("privacy.aiPrivacyBody")}
              </p>
            </div>
          </div>

          <div className="flex gap-3 py-3.5">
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
        </div>

        {onClearSession && (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClearSession}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[#FAFAF9] px-4 text-[14px] font-semibold text-[#0F172A] ring-1 ring-slate-900/10 transition-colors duration-150 hover:bg-[#FDECEA] hover:text-[#B42318] hover:ring-red-900/15"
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
          {t("privacy.aboutBody")}
        </p>
      </section>
    </div>
  );
}
