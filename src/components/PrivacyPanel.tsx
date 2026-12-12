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
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
            <ShieldCheck className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <div>
            <h2 className="text-title font-bold tracking-tight text-ink">
              {t("privacy.title")}
            </h2>
            <p className="text-body-sm text-muted">{t("privacy.subtitle")}</p>
          </div>
        </div>

        <div className="mt-5 space-y-4 text-body-sm leading-[1.65] text-muted">
          <p className="text-ink">{t("privacy.exactSummary")}</p>

          <p className="rounded-xl bg-paper px-4 py-3 text-caption ring-1 ring-slate-900/[0.05]">
            {t("privacy.dpdpNote")}
          </p>

          <div className="flex gap-3 pt-1">
            <Lock
              className="mt-0.5 h-5 w-5 shrink-0 text-primary"
              strokeWidth={1.75}
            />
            <div>
              <h3 className="font-semibold text-ink">
                {t("privacy.localPrefsTitle")}
              </h3>
              <p className="mt-0.5 text-body-sm">
                {t("privacy.localPrefsBody")}
              </p>
              <p className="mt-1.5 text-body-sm">
                {t("privacy.offlineCacheNote")}
              </p>
              <p className="mt-1.5 text-body-sm">
                <a
                  href="https://ecourtsindia.com/privacy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="-my-2 inline-flex min-h-[44px] items-center font-semibold text-primary underline hover:text-primary-hover md:my-0 md:inline"
                >
                  {t("records.ecourtsPrivacyLinkLabel")}
                </a>
                .
              </p>
            </div>
          </div>

          <p className="text-caption text-subtle">
            {t("privacy.countersStatusLabel")}:{" "}
            {countersEnabled
              ? t("privacy.countersStatusOn")
              : t("privacy.countersStatusOff")}
          </p>

          <p className="text-caption text-subtle">
            {t("privacy.lastReviewedLabel", { date: PRIVACY_LAST_REVIEWED })}
          </p>
        </div>

        {onClearSession && (
          <div className="mt-4 border-t border-line pt-4">
            <button
              type="button"
              onClick={onClearSession}
              className="inline-flex min-h-[44px] max-w-full items-center gap-2 rounded-full bg-paper px-4 py-2 text-left text-body-sm font-semibold text-ink ring-1 ring-slate-900/10 transition-colors duration-150 hover:bg-danger-soft hover:text-danger hover:ring-red-900/15"
            >
              <Trash2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>{t("privacy.clearSessionBtn")}</span>
            </button>
          </div>
        )}
      </section>

      <section className="kyr-break-anywhere rounded-2xl bg-white p-4 shadow-[0_2px_12px_rgb(0,0,0,0.03)] ring-1 ring-slate-900/[0.05] sm:p-6">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
            <Scale className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <h2 className="text-title font-bold tracking-tight text-ink">
            {t("privacy.aboutTitle")}
          </h2>
        </div>

        <p className="mt-4 text-body-sm leading-[1.65] text-muted">
          {t("privacy.aboutBody", { teamName: TEAM_NAME })}
        </p>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-line bg-paper p-4">
            <div className="flex items-center gap-2">
              <Layers
                className="h-4 w-4 shrink-0 text-primary"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <h3 className="text-body-sm font-semibold text-ink">
                {t("privacy.architectureLink")}
              </h3>
            </div>
            <ul className="mt-3 list-disc space-y-2 pl-4 text-caption leading-[1.6] text-muted">
              <li>{t("privacy.archPoint1")}</li>
              <li>{t("privacy.archPoint2")}</li>
              <li>{t("privacy.archPoint3")}</li>
              <li>{t("privacy.archPoint4")}</li>
            </ul>
          </div>

          <div className="rounded-xl border border-line bg-paper p-4">
            <div className="flex items-center gap-2">
              <Shield
                className="h-4 w-4 shrink-0 text-primary"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <h3 className="text-body-sm font-semibold text-ink">
                {t("privacy.securityLink")}
              </h3>
            </div>
            <ul className="mt-3 list-disc space-y-2 pl-4 text-caption leading-[1.6] text-muted">
              <li>{t("privacy.secPoint1")}</li>
              <li>{t("privacy.secPoint2")}</li>
              <li>{t("privacy.secPoint3")}</li>
              <li>{t("privacy.secPoint4")}</li>
            </ul>
          </div>
        </div>

        {isDraft && (
          <p className="mt-3 rounded-xl bg-warning-soft px-4 py-3 text-caption font-medium text-warning ring-1 ring-amber-900/10">
            {t("privacy.draftNotice")}
          </p>
        )}
      </section>
    </div>
  );
}
