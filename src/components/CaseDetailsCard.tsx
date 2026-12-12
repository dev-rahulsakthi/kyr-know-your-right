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
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-warning-line px-3 py-1 text-caption font-semibold text-warning">
        <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{t("results.statusPending")}</span>
      </span>
    );
  }
  if (upper.includes("DISPOSED") || upper.includes("DECIDED")) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-success-soft px-3 py-1 text-caption font-semibold text-success">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{t("results.statusDecided")}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-line px-3 py-1 text-caption font-semibold text-ink">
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
        <div className="h-5 w-40 rounded-lg bg-line" />
        <div className="h-6 w-20 rounded-full bg-line" />
      </div>
      <div className="mt-3 h-6 w-3/4 rounded-lg bg-line" />
      <div className="mt-2 h-4 w-48 rounded-lg bg-sunken" />
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="h-14 rounded-xl bg-sunken" />
        <div className="h-14 rounded-xl bg-sunken" />
        <div className="h-14 rounded-xl bg-sunken" />
        <div className="h-14 rounded-xl bg-sunken" />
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
          className="flex w-full items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 text-left shadow-[0_4px_16px_rgb(0,0,0,0.06)] ring-1 ring-slate-900/[0.08] transition-colors hover:bg-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <span className="truncate text-body-sm font-semibold text-ink">
              {safeCaseType}
            </span>
            <StatusBadge status={caseRecord.status} t={t} />
            <span className="text-caption text-muted">{summaryDateText}</span>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 text-caption font-semibold text-primary">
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
      className="kyr-break-anywhere w-full rounded-2xl bg-white p-4 shadow-[0_2px_12px_rgb(0,0,0,0.04)] ring-1 ring-slate-900/[0.08] sm:p-6"
    >
      {/* 1. Header row */}
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              title={
                hideNames ? undefined : caseRecord.case_type_raw || undefined
              }
              className="text-caption font-semibold text-primary"
            >
              {safeCaseType}
            </span>
            {caseRecord.category && (
              <span className="rounded-full bg-sidebar px-2.5 py-0.5 text-caption font-medium text-muted">
                {caseRecord.category}
              </span>
            )}
            <StatusBadge status={caseRecord.status} t={t} />
          </div>
          <p lang="en" className="text-body-sm text-muted">
            {caseRecord.court}
          </p>
        </div>

        {canToggleCollapse && onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-expanded="true"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-full bg-paper px-3 text-caption font-semibold text-muted ring-1 ring-slate-900/10 hover:bg-sidebar focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
          className={`text-body-lg font-bold leading-snug text-ink ${
            hideNames ? "select-none blur-sm" : ""
          }`}
        >
          {titleText}
        </h2>
        {glossary && (
          <p className="text-caption text-muted">{glossary}</p>
        )}
        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-caption text-muted">
          <span className="font-medium text-ink">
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
            className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-paper px-3 text-caption font-semibold text-primary ring-1 ring-slate-900/10 hover:bg-primary-soft disabled:opacity-50 sm:px-2.5"
          >
            {copiedCnr ? (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{copiedCnr ? t("toasts.copied") : t("chat.copy")}</span>
          </button>
          {caseRecord.date_modified && (
            <span className="text-caption text-subtle">
              {t("caseCard.lastUpdated", {
                date: formatHumanDate(caseRecord.date_modified, uiLanguage),
              })}
            </span>
          )}
        </div>
      </div>

      {/* 3. Key facts grid */}
      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-xl bg-paper p-3 ring-1 ring-slate-900/[0.05]">
          <p className="text-caption font-medium text-subtle">
            {t("caseCard.filed")}
          </p>
          <p className="mt-0.5 text-body-sm font-semibold text-ink">
            {caseRecord.filing_date
              ? formatHumanDate(caseRecord.filing_date, uiLanguage)
              : t("caseCard.notAvailable")}
            {caseRecord.filing_number ? ` · ${caseRecord.filing_number}` : ""}
          </p>
        </div>

        <div className="rounded-xl bg-paper p-3 ring-1 ring-slate-900/[0.05]">
          <p className="text-caption font-medium text-subtle">
            {t("caseCard.registrationNumberAndDate")}
          </p>
          <p className="mt-0.5 text-body-sm font-semibold text-ink">
            {caseRecord.registration_number || t("caseCard.notAvailable")}
            {caseRecord.registration_date
              ? ` · ${formatHumanDate(caseRecord.registration_date, uiLanguage)}`
              : ""}
          </p>
        </div>

        <div className="rounded-xl bg-paper p-3 ring-1 ring-slate-900/[0.05]">
          <p className="text-caption font-medium text-subtle">
            {t("caseCard.stageOrPurpose")}
          </p>
          <p className="mt-0.5 text-body-sm font-semibold text-ink">
            {caseRecord.stage || t("caseCard.notSpecified")}
          </p>
        </div>

        <div className="rounded-xl bg-paper p-3 ring-1 ring-slate-900/[0.05]">
          <p className="text-caption font-medium text-subtle">
            {caseRecord.is_disposed
              ? t("caseCard.decidedOn")
              : isStalePendingDate
              ? t("caseCard.lastListedDate")
              : t("caseCard.nextHearing")}
          </p>
          <div className="mt-0.5 flex flex-wrap items-center justify-between gap-2">
            <p className="text-body-sm font-semibold text-ink">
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
                className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-white px-3 text-caption font-semibold text-primary ring-1 ring-primary/25 hover:bg-primary-soft"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                <span>{t("caseCard.refreshBtn")}</span>
              </button>
            )}
          </div>
          {isStalePendingDate && (
            <p className="mt-1 text-caption text-warning">
              {t("caseCard.staleDateHint")}
            </p>
          )}
        </div>

        {durationDays !== null && (
          <div className="rounded-xl bg-paper p-3 ring-1 ring-slate-900/[0.05] sm:col-span-2">
            <p className="text-caption font-medium text-subtle">
              {t("caseCard.caseDuration")}
            </p>
            <p className="mt-0.5 text-body-sm font-semibold text-ink">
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
          className="mt-3 flex items-start gap-2 rounded-xl bg-warning-soft p-3 text-caption text-warning ring-1 ring-amber-900/10"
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
            className="rounded-xl bg-paper px-4 py-3 ring-1 ring-slate-900/[0.06]"
          >
            <summary className="cursor-pointer text-body-sm font-semibold text-ink">
              {t("caseCard.peopleHeading")}
            </summary>
            <div
              lang="en"
              className={`mt-2 space-y-1.5 text-caption text-muted ${
                hideNames ? "select-none blur-sm" : ""
              }`}
            >
              {caseRecord.petitioners.length > 0 && (
                <p>
                  <span className="font-semibold text-ink">
                    {t("caseCard.petitionersLabel")}
                  </span>{" "}
                  {caseRecord.petitioners.join(", ")}
                </p>
              )}
              {caseRecord.respondents.length > 0 && (
                <p>
                  <span className="font-semibold text-ink">
                    {t("caseCard.respondentsLabel")}
                  </span>{" "}
                  {caseRecord.respondents.join(", ")}
                </p>
              )}
              {caseRecord.petitioner_advocates &&
                caseRecord.petitioner_advocates.length > 0 && (
                  <p>
                    <span className="font-semibold text-ink">
                      {t("caseCard.petitionerAdvocatesLabel")}
                    </span>{" "}
                    {caseRecord.petitioner_advocates.join(", ")}
                  </p>
                )}
              {caseRecord.respondent_advocates &&
                caseRecord.respondent_advocates.length > 0 && (
                  <p>
                    <span className="font-semibold text-ink">
                      {t("caseCard.respondentAdvocatesLabel")}
                    </span>{" "}
                    {caseRecord.respondent_advocates.join(", ")}
                  </p>
                )}
              {caseRecord.judges && caseRecord.judges.length > 0 && (
                <p>
                  <span className="font-semibold text-ink">
                    {t("caseCard.judgesLabel")}
                  </span>{" "}
                  {caseRecord.judges.join(", ")}
                </p>
              )}
            </div>
          </details>
        )}

        {caseRecord.fir_details && (
          <details className="rounded-xl bg-paper px-4 py-3 ring-1 ring-slate-900/[0.06]">
            <summary className="cursor-pointer text-body-sm font-semibold text-ink">
              {t("caseCard.firDetailsHeading")}
            </summary>
            <div className="mt-2 space-y-1 text-caption text-muted">
              {caseRecord.fir_details.policeStation && (
                <p>
                  <span className="font-semibold text-ink">
                    {t("caseCard.policeStationLabel")}
                  </span>{" "}
                  <span lang="en">{caseRecord.fir_details.policeStation}</span>
                </p>
              )}
              {caseRecord.fir_details.firNumber && (
                <p>
                  <span className="font-semibold text-ink">
                    {t("caseCard.firNumberLabel")}
                  </span>{" "}
                  {caseRecord.fir_details.firNumber}
                </p>
              )}
              {caseRecord.fir_details.year && (
                <p>
                  <span className="font-semibold text-ink">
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
          className="rounded-xl bg-paper px-4 py-3 ring-1 ring-slate-900/[0.06]"
        >
          <summary className="cursor-pointer text-body-sm font-semibold text-ink">
            {t("caseCard.sectionsCitedHeading")}
          </summary>
          <div className="mt-2 space-y-2 text-caption text-muted">
            <p lang="en">
              {caseRecord.acts_and_sections || t("caseCard.noSectionsRecorded")}
            </p>
            {caseRecord.provision_details &&
              caseRecord.provision_details.length > 0 && (
                <div className="space-y-2 pt-1">
                  <p className="text-caption font-medium text-subtle">
                    {t("caseCard.indiaCodeSource")}
                  </p>
                  {caseRecord.provision_details.slice(0, 3).map((p, idx) => (
                    <div
                      key={`${p.act}-${p.number}-${idx}`}
                      lang="en"
                      className="rounded-lg bg-white p-3 ring-1 ring-slate-900/[0.05]"
                    >
                      <p className="font-semibold text-ink">
                        {p.act} · {p.number}
                      </p>
                      <p className="mt-1 whitespace-pre-line text-caption text-muted">
                        {p.text}
                      </p>
                      {p.note && (
                        <p className="mt-1 text-caption italic text-subtle">
                          {p.note}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
          </div>
        </details>

        <details className="rounded-xl bg-paper px-4 py-3 ring-1 ring-slate-900/[0.06]">
          <summary className="cursor-pointer text-body-sm font-semibold text-ink">
            {t("caseCard.ordersHeading")}
          </summary>
          <div className="mt-2 space-y-2 text-caption text-muted">
            {caseRecord.orders && caseRecord.orders.length > 0 ? (
              caseRecord.orders.map((ord, idx) => (
                <div
                  key={`${ord.date}-${idx}`}
                  className="rounded-lg bg-white p-2.5 ring-1 ring-slate-900/[0.05]"
                >
                  <p className="text-caption font-semibold text-ink">
                    {ord.kind === "Judgment"
                      ? t("caseCard.judgmentOrder")
                      : t("caseCard.interimOrder")}{" "}
                    ·{" "}
                    {ord.date
                      ? formatHumanDate(ord.date, uiLanguage)
                      : t("caseCard.notRecorded")}
                  </p>
                  <p lang="en" className="mt-0.5 text-caption text-muted">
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
          className="rounded-xl bg-paper px-4 py-3 ring-1 ring-slate-900/[0.06]"
        >
          <summary className="cursor-pointer text-body-sm font-semibold text-ink">
            {t("caseCard.hearingHistoryHeading")}
          </summary>
          <div className="mt-2 space-y-2 text-caption text-muted">
            {caseRecord.recent_hearings.length > 0 ? (
              [...caseRecord.recent_hearings]
                .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
                .map((h, idx) => (
                  <div
                    key={`${h.date}-${idx}`}
                    className="rounded-lg bg-white p-2.5 ring-1 ring-slate-900/[0.05]"
                  >
                    <p className="text-caption font-semibold text-ink">
                      {t("caseCard.hearingDateLabel")}{" "}
                      {h.date
                        ? formatHumanDate(h.date, uiLanguage)
                        : t("caseCard.notRecorded")}
                    </p>
                    <p className="mt-0.5 text-caption text-muted">
                      {t("caseCard.businessRecordedLabel")}{" "}
                      {h.business
                        ? formatHumanDate(h.business, uiLanguage)
                        : t("caseCard.notRecorded")}
                    </p>
                    <p className="mt-0.5 text-caption text-muted">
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
          <details className="rounded-xl bg-paper px-4 py-3 ring-1 ring-slate-900/[0.06]">
            <summary className="cursor-pointer text-body-sm font-semibold text-ink">
              {t("caseCard.otherRecordsHeading")}
            </summary>
            <div lang="en" className="mt-2 space-y-2 text-caption text-muted">
              {otherSections.interlocutoryApplications.length > 0 && (
                <div>
                  <p className="font-semibold text-ink">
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
                  <p className="font-semibold text-ink">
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
                  <p className="font-semibold text-ink">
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
                  <p className="font-semibold text-ink">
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
                  <p className="font-semibold text-ink">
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
                  <p className="font-semibold text-ink">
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
                  <p className="font-semibold text-ink">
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
          className="mt-4 rounded-xl bg-warning-soft p-3.5 text-caption text-warning ring-1 ring-amber-900/15"
        >
          <p className="font-semibold">{t("caseCard.refreshConfirmTitle")}</p>
          <p className="mt-1">{t("caseCard.refreshConfirmBody")}</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleRefreshCase()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-primary px-3.5 text-caption font-semibold text-white hover:bg-primary-hover sm:min-h-[44px]"
            >
              {t("caseCard.confirmRefreshBtn")}
            </button>
            <button
              type="button"
              onClick={() => setConfirmRefresh(false)}
              className="inline-flex min-h-[44px] items-center rounded-full bg-white px-3.5 text-caption font-semibold text-muted ring-1 ring-slate-900/10 hover:bg-sidebar sm:min-h-[44px]"
            >
              {t("nav.cancel")}
            </button>
          </div>
        </div>
      )}

      {refreshMsg && (
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-sidebar px-3 py-2 text-caption text-ink">
          {refreshing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
          ) : (
            <AlertCircle className="h-3.5 w-3.5 text-primary" />
          )}
          <span>{refreshMsg}</span>
        </div>
      )}

      {/* 6. Footer buttons */}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
        {onListenExplanation && (
          <button
            type="button"
            onClick={onListenExplanation}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-paper px-3.5 text-caption font-semibold text-ink ring-1 ring-slate-900/10 hover:bg-primary-soft hover:text-primary"
          >
            <Volume2 className="h-4 w-4" aria-hidden="true" />
            <span>{t("records.listenBtn")}</span>
          </button>
        )}

        <button
          type="button"
          disabled={disableCopySummary}
          onClick={() => void handleCopySummary()}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-paper px-3.5 text-caption font-semibold text-ink ring-1 ring-slate-900/10 hover:bg-primary-soft hover:text-primary disabled:cursor-not-allowed disabled:opacity-45"
        >
          {copiedSummary ? (
            <Check className="h-4 w-4 text-primary" aria-hidden="true" />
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
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-paper px-3.5 text-caption font-semibold text-primary ring-1 ring-primary/20 hover:bg-primary-soft disabled:opacity-50"
        >
          <RefreshCw
            className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          <span>{t("caseCard.refreshFromCourtBtn")}</span>
        </button>

        <PrintableChecklistButton mode="stage" stage={caseRecord.stage} />
      </div>
    </section>
  );
}
