"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Info,
  Loader2,
  RefreshCw,
  Volume2,
} from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { formatNumberLocalized } from "@/lib/i18n/index";
import {
  computeCaseDurationDays,
  formatHumanDate,
  isPastDate,
  isRecentFiling,
} from "@/lib/records-format";
import { lookupGlossaryMeaning } from "@/lib/legal-glossary";
import { CaseRecord, LanguageCode } from "@/lib/types";
import AddHearingToCalendarButton from "@/components/AddHearingToCalendarButton";
import PrintableChecklistButton from "@/components/PrintableChecklistButton";

interface CaseDetailsCardProps {
  caseRecord: CaseRecord;
  languageCode: LanguageCode;
  hideNames: boolean;
  disableCopySummary?: boolean;
  collapsed?: boolean;
  canToggleCollapse?: boolean;
  onToggleCollapse?: () => void;
  onListenExplanation?: () => void;
  onCaseUpdated?: (updated: CaseRecord) => void;
  onShowToast?: (msg: string) => void;
}

function StatusBadge({
  status,
  t,
}: {
  status: string;
  t: (k: string) => string;
}) {
  const upper = status.toUpperCase();
  if (upper.includes("PENDING")) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#FEF3C7] px-3 py-1 text-[12px] font-semibold text-[#92400E]">
        <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{t("results.statusPending")}</span>
      </span>
    );
  }
  if (upper.includes("DISPOSED") || upper.includes("DECIDED")) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#DCFCE7] px-3 py-1 text-[12px] font-semibold text-[#166534]">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{t("results.statusDecided")}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-slate-200 px-3 py-1 text-[12px] font-semibold text-[#0F172A]">
      <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{t("results.statusUnknown")}</span>
    </span>
  );
}

export function CaseDetailsCardSkeleton() {
  const { t } = useLanguage();
  return (
    <div
      aria-busy="true"
      aria-label={t("a11y.loadingCaseDetails")}
      className="w-full animate-pulse rounded-2xl bg-white p-5 shadow-[0_2px_12px_rgb(0,0,0,0.04)] ring-1 ring-slate-900/[0.08]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="h-5 w-40 rounded-md bg-slate-200" />
        <div className="h-6 w-20 rounded-full bg-slate-200" />
      </div>
      <div className="mt-3 h-6 w-3/4 rounded-md bg-slate-200" />
      <div className="mt-2 h-4 w-48 rounded-md bg-slate-100" />
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="h-14 rounded-xl bg-slate-100" />
        <div className="h-14 rounded-xl bg-slate-100" />
        <div className="h-14 rounded-xl bg-slate-100" />
        <div className="h-14 rounded-xl bg-slate-100" />
      </div>
    </div>
  );
}

export default function CaseDetailsCard({
  caseRecord,
  hideNames,
  disableCopySummary = false,
  collapsed = false,
  canToggleCollapse = false,
  onToggleCollapse,
  onListenExplanation,
  onCaseUpdated,
  onShowToast,
}: CaseDetailsCardProps) {
  const { t, tPlural, uiLanguage } = useLanguage();
  const [copiedCnr, setCopiedCnr] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [confirmRefresh, setConfirmRefresh] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshMsg, setRefreshMsg] = useState<string | null>(null);

  const safeCaseType =
    caseRecord.case_type && !/^unrecognized/i.test(caseRecord.case_type)
      ? caseRecord.case_type
      : t("results.filterCaseType");

  const glossary = lookupGlossaryMeaning(safeCaseType, uiLanguage);
  const titleText =
    caseRecord.petitioners.length > 0 || caseRecord.respondents.length > 0
      ? `${caseRecord.petitioners.join(", ") || t("caseCard.petitionersLabel")} vs ${
          caseRecord.respondents.join(", ") || t("caseCard.respondentsLabel")
        }`
      : safeCaseType;

  const rawNext =
    caseRecord.raw_next_hearing_date ||
    (!caseRecord.is_disposed ? caseRecord.next_hearing : "");
  const isStalePendingDate = Boolean(
    !caseRecord.is_disposed && rawNext && isPastDate(rawNext)
  );
  const recentFiling = isRecentFiling(caseRecord.filing_date);
  const durationDays = computeCaseDurationDays(
    caseRecord.filing_date,
    caseRecord.raw_decision_date
  );

  const summaryDateText = caseRecord.is_disposed
    ? caseRecord.raw_decision_date
      ? `${t("results.decisionDateLabel")}: ${formatHumanDate(
          caseRecord.raw_decision_date,
          uiLanguage
        )}`
      : t("results.statusDecided")
    : rawNext
    ? `${
        isStalePendingDate
          ? t("results.lastListedLabel")
          : t("caseCard.nextHearing")
      }: ${formatHumanDate(rawNext, uiLanguage, {
        includeRelative: !isStalePendingDate,
      })}`
    : `${t("caseCard.nextHearing")}: ${t("caseCard.notScheduled")}`;

  const handleCopyCnr = async () => {
    if (hideNames) return;
    try {
      await navigator.clipboard.writeText(caseRecord.cnr);
      setCopiedCnr(true);
      onShowToast?.(t("toasts.copiedCnr"));
      setTimeout(() => setCopiedCnr(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleCopySummary = async () => {
    try {
      const nextText = caseRecord.is_disposed
        ? caseRecord.raw_decision_date
          ? formatHumanDate(caseRecord.raw_decision_date, uiLanguage)
          : t("results.statusDecided")
        : rawNext
        ? formatHumanDate(rawNext, uiLanguage, { includeRelative: true })
        : t("caseCard.notScheduled");

      const lines = [
        `${t("caseStatus.caseTypeLabel")}: ${safeCaseType}`,
        `${t("caseStatus.courtLabel")}: ${caseRecord.court}`,
        `${t("caseStatus.statusLabel")}: ${
          caseRecord.is_disposed
            ? t("results.statusDecided")
            : t("results.statusPending")
        }`,
        `${t("caseCard.stageOrPurpose")}: ${
          caseRecord.stage || t("caseCard.notSpecified")
        }`,
        `${t("caseCard.filed")}: ${
          caseRecord.filing_date
            ? formatHumanDate(caseRecord.filing_date, uiLanguage)
            : t("caseCard.notAvailable")
        }`,
        `${
          caseRecord.is_disposed
            ? t("caseCard.decidedOn")
            : t("caseCard.nextHearing")
        }: ${nextText}`,
        `${t("caseCard.sectionsCitedHeading")}: ${
          caseRecord.acts_and_sections || t("caseCard.notSpecified")
        }`,
      ];
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedSummary(true);
      onShowToast?.(t("toasts.copiedSummary"));
      setTimeout(() => setCopiedSummary(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleRefreshCase = async () => {
    setConfirmRefresh(false);
    setRefreshing(true);
    setRefreshMsg(t("caseCard.refreshingWait"));
    try {
      const res = await fetch("/api/case", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cnr: caseRecord.cnr, action: "refresh" }),
      });
      if (!res.ok) {
        setRefreshMsg(t("errors.REFRESH_FAILED"));
        setRefreshing(false);
        return;
      }

      await new Promise((resolve) => setTimeout(resolve, 10_000));

      const freshRes = await fetch(
        `/api/case?cnr=${encodeURIComponent(
          caseRecord.cnr
        )}&includeProvisions=1&fresh=1`
      );
      const freshData = (await freshRes.json().catch(() => ({}))) as {
        case?: CaseRecord;
      };
      if (freshRes.ok && freshData.case) {
        onCaseUpdated?.(freshData.case);
        setRefreshMsg(t("caseCard.refreshUpdated"));
      } else {
        setRefreshMsg(t("caseCard.refreshQueued"));
      }
    } catch {
      setRefreshMsg(t("errors.UPSTREAM_NETWORK"));
    } finally {
      setRefreshing(false);
    }
  };

  if (collapsed) {
    return (
      <div className="sticky top-14 z-20 w-full">
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-expanded="false"
          className="flex w-full items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 text-left shadow-[0_4px_16px_rgb(0,0,0,0.06)] ring-1 ring-slate-900/[0.08] transition-colors hover:bg-[#FAFAF9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
        >
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <span className="truncate text-[14px] font-semibold text-[#0F172A]">
              {safeCaseType}
            </span>
            <StatusBadge status={caseRecord.status} t={t} />
            <span className="text-[13px] text-[#475569]">{summaryDateText}</span>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 text-[13px] font-semibold text-[#1F3A8A]">
            <span>{t("caseCard.expand")}</span>
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          </span>
        </button>
      </div>
    );
  }

  const otherSections = caseRecord.other_sections;
  const hasOtherSections = Boolean(
    otherSections &&
      (otherSections.interlocutoryApplications.length > 0 ||
        otherSections.notices.length > 0 ||
        otherSections.processes.length > 0 ||
        otherSections.taggedMatters.length > 0 ||
        otherSections.linkCases.length > 0 ||
        otherSections.earlierCourtDetails.length > 0 ||
        otherSections.filedDocuments.length > 0 ||
        otherSections.caveatDetails.length > 0)
  );

  const hasPeople =
    caseRecord.petitioners.length > 0 ||
    caseRecord.respondents.length > 0 ||
    (caseRecord.petitioner_advocates &&
      caseRecord.petitioner_advocates.length > 0) ||
    (caseRecord.respondent_advocates &&
      caseRecord.respondent_advocates.length > 0) ||
    (caseRecord.judges && caseRecord.judges.length > 0);

  return (
    <section
      aria-label={t("a11y.caseCardLabel")}
      className="w-full rounded-2xl bg-white p-5 shadow-[0_2px_12px_rgb(0,0,0,0.04)] ring-1 ring-slate-900/[0.08] sm:p-6"
    >
      {/* 1. Header row */}
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              title={
                hideNames ? undefined : caseRecord.case_type_raw || undefined
              }
              className="text-[13px] font-semibold text-[#1F3A8A]"
            >
              {safeCaseType}
            </span>
            {caseRecord.category && (
              <span className="rounded-full bg-[#F3F1EB] px-2.5 py-0.5 text-[12px] font-medium text-[#475569]">
                {caseRecord.category}
              </span>
            )}
            <StatusBadge status={caseRecord.status} t={t} />
          </div>
          <p lang="en" className="text-[14px] text-[#475569]">
            {caseRecord.court}
          </p>
        </div>

        {canToggleCollapse && onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-expanded="true"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-full bg-[#FAFAF9] px-3 text-[12px] font-semibold text-[#475569] ring-1 ring-slate-900/10 hover:bg-[#F3F1EB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
          >
            <span>{t("caseCard.collapse")}</span>
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* 2. Title, CNR + Copy, Last updated */}
      <div className="mt-3 space-y-1.5">
        <h2
          lang="en"
          className={`text-[18px] font-bold leading-snug text-[#0F172A] ${
            hideNames ? "select-none blur-sm" : ""
          }`}
        >
          {titleText}
        </h2>
        {glossary && (
          <p className="text-[13px] text-[#475569]">{glossary}</p>
        )}
        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[13px] text-[#475569]">
          <span className="font-medium text-[#0F172A]">
            {t("results.cnrLabel")}:{" "}
            <span className={hideNames ? "select-none blur-sm" : "tabular-nums"}>
              {caseRecord.cnr}
            </span>
          </span>
          <button
            type="button"
            disabled={hideNames}
            onClick={() => void handleCopyCnr()}
            aria-label={t("a11y.copyCnr")}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-full bg-[#FAFAF9] px-2.5 text-[12px] font-semibold text-[#1F3A8A] ring-1 ring-slate-900/10 hover:bg-[#E8EDF9] disabled:opacity-50"
          >
            {copiedCnr ? (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{copiedCnr ? t("toasts.copied") : t("chat.copy")}</span>
          </button>
          {caseRecord.date_modified && (
            <span className="text-[12px] text-[#6B6860]">
              {t("caseCard.lastUpdated", {
                date: formatHumanDate(caseRecord.date_modified, uiLanguage),
              })}
            </span>
          )}
        </div>
      </div>

      {/* 3. Key facts grid */}
      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-xl bg-[#FAFAF9] p-3 ring-1 ring-slate-900/[0.05]">
          <p className="text-[12px] font-medium text-[#6B6860]">
            {t("caseCard.filed")}
          </p>
          <p className="mt-0.5 text-[14px] font-semibold text-[#0F172A]">
            {caseRecord.filing_date
              ? formatHumanDate(caseRecord.filing_date, uiLanguage)
              : t("caseCard.notAvailable")}
            {caseRecord.filing_number ? ` · ${caseRecord.filing_number}` : ""}
          </p>
        </div>

        <div className="rounded-xl bg-[#FAFAF9] p-3 ring-1 ring-slate-900/[0.05]">
          <p className="text-[12px] font-medium text-[#6B6860]">
            {t("caseCard.registrationNumberAndDate")}
          </p>
          <p className="mt-0.5 text-[14px] font-semibold text-[#0F172A]">
            {caseRecord.registration_number || t("caseCard.notAvailable")}
            {caseRecord.registration_date
              ? ` · ${formatHumanDate(caseRecord.registration_date, uiLanguage)}`
              : ""}
          </p>
        </div>

        <div className="rounded-xl bg-[#FAFAF9] p-3 ring-1 ring-slate-900/[0.05]">
          <p className="text-[12px] font-medium text-[#6B6860]">
            {t("caseCard.stageOrPurpose")}
          </p>
          <p className="mt-0.5 text-[14px] font-semibold text-[#0F172A]">
            {caseRecord.stage || t("caseCard.notSpecified")}
          </p>
        </div>

        <div className="rounded-xl bg-[#FAFAF9] p-3 ring-1 ring-slate-900/[0.05]">
          <p className="text-[12px] font-medium text-[#6B6860]">
            {caseRecord.is_disposed
              ? t("caseCard.decidedOn")
              : isStalePendingDate
              ? t("caseCard.lastListedDate")
              : t("caseCard.nextHearing")}
          </p>
          <div className="mt-0.5 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[14px] font-semibold text-[#0F172A]">
              {caseRecord.is_disposed
                ? caseRecord.raw_decision_date
                  ? formatHumanDate(caseRecord.raw_decision_date, uiLanguage)
                  : t("caseCard.notRecorded")
                : rawNext
                ? formatHumanDate(rawNext, uiLanguage, {
                    includeRelative: !isStalePendingDate,
                  })
                : t("caseCard.notScheduled")}
            </p>
            {isStalePendingDate && (
              <button
                type="button"
                disabled={refreshing}
                onClick={() => setConfirmRefresh(true)}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-white px-3 text-[12px] font-semibold text-[#1F3A8A] ring-1 ring-[#1F3A8A]/25 hover:bg-[#E8EDF9]"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                <span>{t("caseCard.refreshBtn")}</span>
              </button>
            )}
          </div>
          {isStalePendingDate && (
            <p className="mt-1 text-[12px] text-[#92400E]">
              {t("caseCard.staleDateHint")}
            </p>
          )}
        </div>

        {durationDays !== null && (
          <div className="rounded-xl bg-[#FAFAF9] p-3 ring-1 ring-slate-900/[0.05] sm:col-span-2">
            <p className="text-[12px] font-medium text-[#6B6860]">
              {t("caseCard.caseDuration")}
            </p>
            <p className="mt-0.5 text-[14px] font-semibold text-[#0F172A]">
              {tPlural("caseCard.durationDays", durationDays, {
                count: formatNumberLocalized(durationDays, uiLanguage),
              })}
              {caseRecord.is_disposed
                ? t("caseCard.durationFilingToDecision")
                : t("caseCard.durationSinceFiling")}
            </p>
          </div>
        )}
      </div>

      {/* 4. Recent filing 30-day banner */}
      {recentFiling && (
        <div
          role="status"
          className="mt-3 flex items-start gap-2 rounded-xl bg-[#FFFBEB] p-3 text-[13px] text-[#92400E] ring-1 ring-amber-900/10"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t("caseCard.recentFilingBanner")}</span>
        </div>
      )}

      {/* 5. Collapsible sections */}
      <div className="mt-4 space-y-2.5">
        {hasPeople && (
          <details
            open
            className="rounded-xl bg-[#FAFAF9] px-4 py-3 ring-1 ring-slate-900/[0.06]"
          >
            <summary className="cursor-pointer text-[14px] font-semibold text-[#0F172A]">
              {t("caseCard.peopleHeading")}
            </summary>
            <div
              lang="en"
              className={`mt-2 space-y-1.5 text-[13px] text-[#475569] ${
                hideNames ? "select-none blur-sm" : ""
              }`}
            >
              {caseRecord.petitioners.length > 0 && (
                <p>
                  <span className="font-semibold text-[#0F172A]">
                    {t("caseCard.petitionersLabel")}
                  </span>{" "}
                  {caseRecord.petitioners.join(", ")}
                </p>
              )}
              {caseRecord.respondents.length > 0 && (
                <p>
                  <span className="font-semibold text-[#0F172A]">
                    {t("caseCard.respondentsLabel")}
                  </span>{" "}
                  {caseRecord.respondents.join(", ")}
                </p>
              )}
              {caseRecord.petitioner_advocates &&
                caseRecord.petitioner_advocates.length > 0 && (
                  <p>
                    <span className="font-semibold text-[#0F172A]">
                      {t("caseCard.petitionerAdvocatesLabel")}
                    </span>{" "}
                    {caseRecord.petitioner_advocates.join(", ")}
                  </p>
                )}
              {caseRecord.respondent_advocates &&
                caseRecord.respondent_advocates.length > 0 && (
                  <p>
                    <span className="font-semibold text-[#0F172A]">
                      {t("caseCard.respondentAdvocatesLabel")}
                    </span>{" "}
                    {caseRecord.respondent_advocates.join(", ")}
                  </p>
                )}
              {caseRecord.judges && caseRecord.judges.length > 0 && (
                <p>
                  <span className="font-semibold text-[#0F172A]">
                    {t("caseCard.judgesLabel")}
                  </span>{" "}
                  {caseRecord.judges.join(", ")}
                </p>
              )}
            </div>
          </details>
        )}

        {caseRecord.fir_details && (
          <details className="rounded-xl bg-[#FAFAF9] px-4 py-3 ring-1 ring-slate-900/[0.06]">
            <summary className="cursor-pointer text-[14px] font-semibold text-[#0F172A]">
              {t("caseCard.firDetailsHeading")}
            </summary>
            <div className="mt-2 space-y-1 text-[13px] text-[#475569]">
              {caseRecord.fir_details.policeStation && (
                <p>
                  <span className="font-semibold text-[#0F172A]">
                    {t("caseCard.policeStationLabel")}
                  </span>{" "}
                  <span lang="en">{caseRecord.fir_details.policeStation}</span>
                </p>
              )}
              {caseRecord.fir_details.firNumber && (
                <p>
                  <span className="font-semibold text-[#0F172A]">
                    {t("caseCard.firNumberLabel")}
                  </span>{" "}
                  {caseRecord.fir_details.firNumber}
                </p>
              )}
              {caseRecord.fir_details.year && (
                <p>
                  <span className="font-semibold text-[#0F172A]">
                    {t("caseCard.yearLabel")}
                  </span>{" "}
                  {caseRecord.fir_details.year}
                </p>
              )}
            </div>
          </details>
        )}

        <details
          open
          className="rounded-xl bg-[#FAFAF9] px-4 py-3 ring-1 ring-slate-900/[0.06]"
        >
          <summary className="cursor-pointer text-[14px] font-semibold text-[#0F172A]">
            {t("caseCard.sectionsCitedHeading")}
          </summary>
          <div className="mt-2 space-y-2 text-[13px] text-[#475569]">
            <p lang="en">
              {caseRecord.acts_and_sections || t("caseCard.noSectionsRecorded")}
            </p>
            {caseRecord.provision_details &&
              caseRecord.provision_details.length > 0 && (
                <div className="space-y-2 pt-1">
                  <p className="text-[12px] font-medium text-[#6B6860]">
                    {t("caseCard.indiaCodeSource")}
                  </p>
                  {caseRecord.provision_details.slice(0, 3).map((p, idx) => (
                    <div
                      key={`${p.act}-${p.number}-${idx}`}
                      lang="en"
                      className="rounded-lg bg-white p-3 ring-1 ring-slate-900/[0.05]"
                    >
                      <p className="font-semibold text-[#0F172A]">
                        {p.act} · {p.number}
                      </p>
                      <p className="mt-1 whitespace-pre-line text-[12px] text-[#475569]">
                        {p.text}
                      </p>
                      {p.note && (
                        <p className="mt-1 text-[12px] italic text-[#6B6860]">
                          {p.note}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
          </div>
        </details>

        <details className="rounded-xl bg-[#FAFAF9] px-4 py-3 ring-1 ring-slate-900/[0.06]">
          <summary className="cursor-pointer text-[14px] font-semibold text-[#0F172A]">
            {t("caseCard.ordersHeading")}
          </summary>
          <div className="mt-2 space-y-2 text-[13px] text-[#475569]">
            {caseRecord.orders && caseRecord.orders.length > 0 ? (
              caseRecord.orders.map((ord, idx) => (
                <div
                  key={`${ord.date}-${idx}`}
                  className="rounded-lg bg-white p-2.5 ring-1 ring-slate-900/[0.05]"
                >
                  <p className="text-[12px] font-semibold text-[#0F172A]">
                    {ord.kind === "Judgment"
                      ? t("caseCard.judgmentOrder")
                      : t("caseCard.interimOrder")}{" "}
                    ·{" "}
                    {ord.date
                      ? formatHumanDate(ord.date, uiLanguage)
                      : t("caseCard.notRecorded")}
                  </p>
                  <p lang="en" className="mt-0.5 text-[13px] text-[#475569]">
                    {ord.description}
                  </p>
                </div>
              ))
            ) : (
              <p>{t("caseCard.noOrdersPublished")}</p>
            )}
          </div>
        </details>

        <details
          open
          className="rounded-xl bg-[#FAFAF9] px-4 py-3 ring-1 ring-slate-900/[0.06]"
        >
          <summary className="cursor-pointer text-[14px] font-semibold text-[#0F172A]">
            {t("caseCard.hearingHistoryHeading")}
          </summary>
          <div className="mt-2 space-y-2 text-[13px] text-[#475569]">
            {caseRecord.recent_hearings.length > 0 ? (
              [...caseRecord.recent_hearings]
                .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
                .map((h, idx) => (
                  <div
                    key={`${h.date}-${idx}`}
                    className="rounded-lg bg-white p-2.5 ring-1 ring-slate-900/[0.05]"
                  >
                    <p className="text-[12px] font-semibold text-[#0F172A]">
                      {t("caseCard.hearingDateLabel")}{" "}
                      {h.date
                        ? formatHumanDate(h.date, uiLanguage)
                        : t("caseCard.notRecorded")}
                    </p>
                    <p className="mt-0.5 text-[12px] text-[#475569]">
                      {t("caseCard.businessRecordedLabel")}{" "}
                      {h.business
                        ? formatHumanDate(h.business, uiLanguage)
                        : t("caseCard.notRecorded")}
                    </p>
                    <p className="mt-0.5 text-[12px] text-[#475569]">
                      {t("caseCard.purposeLabel")}{" "}
                      <span lang="en">
                        {h.purpose || t("caseCard.notSpecified")}
                      </span>
                    </p>
                  </div>
                ))
            ) : (
              <p>{t("caseCard.noHearingsPublished")}</p>
            )}
          </div>
        </details>

        {hasOtherSections && otherSections && (
          <details className="rounded-xl bg-[#FAFAF9] px-4 py-3 ring-1 ring-slate-900/[0.06]">
            <summary className="cursor-pointer text-[14px] font-semibold text-[#0F172A]">
              {t("caseCard.otherRecordsHeading")}
            </summary>
            <div lang="en" className="mt-2 space-y-2 text-[12px] text-[#475569]">
              {otherSections.interlocutoryApplications.length > 0 && (
                <div>
                  <p className="font-semibold text-[#0F172A]">
                    {t("caseCard.applicationsLabel")}
                  </p>
                  <ul className="list-disc pl-4">
                    {otherSections.interlocutoryApplications.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}
              {otherSections.notices.length > 0 && (
                <div>
                  <p className="font-semibold text-[#0F172A]">
                    {t("caseCard.noticesLabel")}
                  </p>
                  <ul className="list-disc pl-4">
                    {otherSections.notices.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}
              {otherSections.processes.length > 0 && (
                <div>
                  <p className="font-semibold text-[#0F172A]">
                    {t("caseCard.processesLabel")}
                  </p>
                  <ul className="list-disc pl-4">
                    {otherSections.processes.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}
              {(otherSections.linkCases.length > 0 ||
                otherSections.taggedMatters.length > 0) && (
                <div>
                  <p className="font-semibold text-[#0F172A]">
                    {t("caseCard.linkedMattersLabel")}
                  </p>
                  <ul className="list-disc pl-4">
                    {[
                      ...otherSections.linkCases,
                      ...otherSections.taggedMatters,
                    ].map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}
              {otherSections.earlierCourtDetails.length > 0 && (
                <div>
                  <p className="font-semibold text-[#0F172A]">
                    {t("caseCard.earlierCourtLabel")}
                  </p>
                  <ul className="list-disc pl-4">
                    {otherSections.earlierCourtDetails.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}
              {otherSections.filedDocuments.length > 0 && (
                <div>
                  <p className="font-semibold text-[#0F172A]">
                    {t("caseCard.filedDocumentsLabel")}
                  </p>
                  <ul className="list-disc pl-4">
                    {otherSections.filedDocuments.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}
              {otherSections.caveatDetails.length > 0 && (
                <div>
                  <p className="font-semibold text-[#0F172A]">
                    {t("caseCard.caveatDetailsLabel")}
                  </p>
                  <ul className="list-disc pl-4">
                    {otherSections.caveatDetails.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </details>
        )}
      </div>

      {/* Refresh confirmation dialog */}
      {confirmRefresh && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label={t("a11y.confirmCourtRefresh")}
          className="mt-4 rounded-xl bg-[#FFFBEB] p-3.5 text-[13px] text-[#92400E] ring-1 ring-amber-900/15"
        >
          <p className="font-semibold">{t("caseCard.refreshConfirmTitle")}</p>
          <p className="mt-1">{t("caseCard.refreshConfirmBody")}</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleRefreshCase()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#1F3A8A] px-3.5 text-[12px] font-semibold text-white hover:bg-[#172D6B]"
            >
              {t("caseCard.confirmRefreshBtn")}
            </button>
            <button
              type="button"
              onClick={() => setConfirmRefresh(false)}
              className="inline-flex min-h-[36px] items-center rounded-full bg-white px-3.5 text-[12px] font-semibold text-[#475569] ring-1 ring-slate-900/10 hover:bg-[#F3F1EB]"
            >
              {t("nav.cancel")}
            </button>
          </div>
        </div>
      )}

      {refreshMsg && (
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-[#F3F1EB] px-3 py-2 text-[12px] text-[#0F172A]">
          {refreshing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1F3A8A]" />
          ) : (
            <AlertCircle className="h-3.5 w-3.5 text-[#1F3A8A]" />
          )}
          <span>{refreshMsg}</span>
        </div>
      )}

      {/* 6. Footer buttons */}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
        {onListenExplanation && (
          <button
            type="button"
            onClick={onListenExplanation}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#FAFAF9] px-3.5 text-[13px] font-semibold text-[#0F172A] ring-1 ring-slate-900/10 hover:bg-[#E8EDF9] hover:text-[#1F3A8A]"
          >
            <Volume2 className="h-4 w-4" aria-hidden="true" />
            <span>{t("records.listenBtn")}</span>
          </button>
        )}

        <button
          type="button"
          disabled={disableCopySummary}
          onClick={() => void handleCopySummary()}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#FAFAF9] px-3.5 text-[13px] font-semibold text-[#0F172A] ring-1 ring-slate-900/10 hover:bg-[#E8EDF9] hover:text-[#1F3A8A] disabled:cursor-not-allowed disabled:opacity-45"
        >
          {copiedSummary ? (
            <Check className="h-4 w-4 text-[#1F3A8A]" aria-hidden="true" />
          ) : (
            <Copy className="h-4 w-4" aria-hidden="true" />
          )}
          <span>
            {copiedSummary
              ? t("caseCard.copiedSummaryBtn")
              : t("caseCard.copySummaryBtn")}
          </span>
        </button>

        <button
          type="button"
          disabled={refreshing}
          onClick={() => setConfirmRefresh(true)}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#FAFAF9] px-3.5 text-[13px] font-semibold text-[#1F3A8A] ring-1 ring-[#1F3A8A]/20 hover:bg-[#E8EDF9] disabled:opacity-50"
        >
          <RefreshCw
            className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          <span>{t("caseCard.refreshFromCourtBtn")}</span>
        </button>

        <AddHearingToCalendarButton
          courtName={caseRecord.court}
          hearingDate={caseRecord.raw_next_hearing_date || caseRecord.next_hearing}
          stage={caseRecord.stage}
          cnr={caseRecord.cnr}
          isDisposed={caseRecord.is_disposed}
        />

        <PrintableChecklistButton mode="stage" stage={caseRecord.stage} />
      </div>
    </section>
  );
}
