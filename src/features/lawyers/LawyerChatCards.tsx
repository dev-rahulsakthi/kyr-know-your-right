"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Scale,
  ExternalLink,
  Phone,
  AlertTriangle,
  CheckCircle2,
  Download,
  LayoutGrid,
  Table2,
  ChevronRight,
  Copy,
  Check,
  FileSearch,
} from "lucide-react";
import Select from "@/components/ui/Select";
import { LAWYER_UI_COPY } from "@/lib/i18n/lawyer-copy";
import type { LawyerChatBotReply } from "./lawyer-flow";
import type { LawyerResultItem } from "@/lib/lawyers";

export interface LawyerResultsFilterState {
  withinQuery: string;
  filterCourt: string;
  filterCity: string;
  sortBy: "city_first" | "name_az";
}

interface LawyerChatCardsProps {
  reply: LawyerChatBotReply;
  onQuickReply: (text: string) => void;
  viewMode?: "cards" | "table";
  onViewModeChange?: (mode: "cards" | "table") => void;
  filters?: LawyerResultsFilterState;
  onFiltersChange?: (next: LawyerResultsFilterState) => void;
}

function formatLawyerCountLine(count: number): string {
  return count === 1 ? "1 lawyer found" : `${count} lawyers found`;
}

function formatSearchMatchCount(count: number): string {
  return count === 1
    ? "1 case matching your search"
    : `${count} cases matching your search`;
}

function formatLawyerLocation(lawyer: LawyerResultItem): string {
  if (lawyer.court && /supreme\s+court/i.test(lawyer.court)) {
    return "New Delhi · Supreme Court";
  }
  const parts = [lawyer.city, lawyer.stateName || lawyer.stateCode].filter(Boolean);
  return parts.join(", ");
}

function buildProfileHref(lawyer: LawyerResultItem): string {
  const slug = lawyer.slug || lawyer.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return `/find-a-lawyer/${encodeURIComponent(slug)}?name=${encodeURIComponent(lawyer.name)}`;
}

function FreeLegalAidCard() {
  return (
    <div className="rounded-[12px] border border-emerald-200 bg-emerald-50/80 p-4 text-[18px] text-emerald-950">
      <div className="flex items-center gap-2 font-semibold text-emerald-900">
        <Scale className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span>{LAWYER_UI_COPY.freeHelpTitle}</span>
      </div>
      <p className="mt-1 text-[16px] text-emerald-900/90">{LAWYER_UI_COPY.freeHelpSubtitle}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <a
          href="tel:15100"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-emerald-700 px-4 text-[14px] font-semibold text-white hover:bg-emerald-800"
        >
          <Phone className="h-4 w-4" aria-hidden="true" />
          <span>{LAWYER_UI_COPY.nalsaLabel}</span>
        </a>
        <a
          href={LAWYER_UI_COPY.nalsaUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-emerald-300 bg-white px-4 text-[14px] font-medium text-emerald-900 hover:bg-emerald-100"
        >
          <span>{LAWYER_UI_COPY.nalsaSiteLabel}</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
        <a
          href={LAWYER_UI_COPY.teleLawUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-emerald-300 bg-white px-4 text-[14px] font-medium text-emerald-900 hover:bg-emerald-100"
        >
          <span>{LAWYER_UI_COPY.teleLawLabel}</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>
      <p className="mt-2.5 text-[14px] text-emerald-900/80">{LAWYER_UI_COPY.dlsaHint}</p>
    </div>
  );
}

function LawyerResultsGrid({ lawyers }: { lawyers: LawyerResultItem[] }) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopyName = (key: string, name: string) => {
    void navigator.clipboard?.writeText(name);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  return (
    <div
      className={`grid grid-cols-1 gap-3 ${
        lawyers.length > 1 ? "md:grid-cols-2" : ""
      }`}
    >
      {lawyers.map((lawyer) => {
        const key = `${lawyer.name}::${lawyer.court || ""}`;
        const locationLabel = formatLawyerLocation(lawyer);
        const subtitle = [lawyer.court, lawyer.stateName || lawyer.stateCode]
          .filter(Boolean)
          .join(" · ");
        const isCopied = copiedKey === key;

        return (
          <article
            key={key}
            className="kyr-break-anywhere flex flex-col justify-between rounded-xl bg-[#FAFAF9] p-4 ring-1 ring-slate-900/[0.06] transition-colors"
          >
            <div>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h4 className="min-w-0 flex-1 text-[18px] font-semibold text-[#0F172A] [overflow-wrap:anywhere]">
                  {lawyer.name}
                </h4>
                {typeof lawyer.caseCount === "number" && (
                  <span className="shrink-0 rounded-full bg-[#E8EDF9] px-2.5 py-0.5 text-[12px] font-semibold text-[#1F3A8A]">
                    {formatSearchMatchCount(lawyer.caseCount)}
                  </span>
                )}
              </div>

              {subtitle && (
                <p className="mt-0.5 text-[14px] text-[#475569]">{subtitle}</p>
              )}

              <div className="mt-3 grid grid-cols-1 gap-1.5 text-[14px] text-[#475569] sm:grid-cols-2">
                {locationLabel && (
                  <div>
                    <span className="font-semibold text-[#0F172A]">
                      {LAWYER_UI_COPY.locationLabel}:
                    </span>{" "}
                    <span>{locationLabel}</span>
                  </div>
                )}
                {lawyer.court && (
                  <div>
                    <span className="font-semibold text-[#0F172A]">
                      {LAWYER_UI_COPY.mainCourtLabelShort}:
                    </span>{" "}
                    <span>{lawyer.court}</span>
                  </div>
                )}
                {lawyer.recordNumber && (
                  <div>
                    <span className="font-semibold text-[#0F172A]">
                      {LAWYER_UI_COPY.recordNoPrefix}:
                    </span>{" "}
                    <span className="tabular-nums">{lawyer.recordNumber}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <Link
                href={buildProfileHref(lawyer)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#1F3A8A] px-4 text-[14px] font-semibold text-white hover:bg-[#172D6B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
              >
                <FileSearch className="h-4 w-4" aria-hidden="true" />
                <span>{LAWYER_UI_COPY.viewDetailsLabel}</span>
              </Link>
              <button
                type="button"
                onClick={() => handleCopyName(key, lawyer.name)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#E8EDF9] px-4 text-[14px] font-semibold text-[#1F3A8A] hover:bg-[#DCE4F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
              >
                {isCopied ? (
                  <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>{LAWYER_UI_COPY.copiedNameLabel}</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    <span>{LAWYER_UI_COPY.copyNameLabel}</span>
                  </>
                )}
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}

function LawyerResultsTable({ lawyers }: { lawyers: LawyerResultItem[] }) {
  return (
    <div className="w-full overflow-x-auto rounded-xl border border-[#E7E4DD] bg-white">
      <table className="w-full min-w-[560px] border-collapse text-left text-[14px]">
        <thead className="bg-[#FAFAF9] text-[#0F172A]">
          <tr className="border-b border-[#E7E4DD]">
            <th scope="col" className="px-3.5 py-3 font-semibold">
              {LAWYER_UI_COPY.tableHeaders.name}
            </th>
            <th scope="col" className="px-3.5 py-3 font-semibold">
              {LAWYER_UI_COPY.tableHeaders.court}
            </th>
            <th scope="col" className="px-3.5 py-3 font-semibold">
              {LAWYER_UI_COPY.tableHeaders.location}
            </th>
            <th scope="col" className="px-3.5 py-3 font-semibold">
              {LAWYER_UI_COPY.tableHeaders.cases}
            </th>
            <th scope="col" className="px-3.5 py-3 font-semibold">
              {LAWYER_UI_COPY.tableHeaders.action}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E7E4DD]">
          {lawyers.map((lawyer) => {
            const locationLabel = formatLawyerLocation(lawyer);
            return (
              <tr
                key={`${lawyer.name}::${lawyer.court || ""}`}
                className="transition-colors hover:bg-[#FAFAF9] focus-within:bg-[#E8EDF9]/40"
              >
                <td className="px-3.5 py-3 font-semibold text-[#0F172A]">
                  <div>{lawyer.name}</div>
                  {lawyer.recordNumber && (
                    <div className="text-[12px] font-normal text-[#6B6860]">
                      {LAWYER_UI_COPY.recordNoPrefix} {lawyer.recordNumber}
                    </div>
                  )}
                </td>
                <td className="px-3.5 py-3 text-[#475569]">{lawyer.court || "—"}</td>
                <td className="px-3.5 py-3 text-[#475569]">{locationLabel || "—"}</td>
                <td className="px-3.5 py-3 tabular-nums text-[#0F172A]">
                  {typeof lawyer.caseCount === "number"
                    ? formatSearchMatchCount(lawyer.caseCount)
                    : "—"}
                </td>
                <td className="px-3.5 py-3">
                  <Link
                    href={buildProfileHref(lawyer)}
                    className="inline-flex min-h-[44px] items-center gap-1 whitespace-nowrap font-semibold text-[#1F3A8A] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
                  >
                    <span>{LAWYER_UI_COPY.viewDetailsLabel}</span>
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function LawyerChatCards({
  reply,
  onQuickReply,
  viewMode: controlledViewMode,
  onViewModeChange,
  filters: controlledFilters,
  onFiltersChange,
}: LawyerChatCardsProps) {
  const [internalViewMode, setInternalViewMode] = useState<"cards" | "table">("cards");
  const viewMode = controlledViewMode ?? internalViewMode;
  const setViewMode = onViewModeChange ?? setInternalViewMode;

  const [internalFilters, setInternalFilters] = useState<LawyerResultsFilterState>({
    withinQuery: "",
    filterCourt: "",
    filterCity: "",
    sortBy: "city_first",
  });
  const filters = controlledFilters ?? internalFilters;
  const setFilters = onFiltersChange ?? setInternalFilters;

  const search = reply.searchResult;
  const rawLawyers = search?.lawyers || [];
  const otherCourtLawyers = search?.otherCourtLawyers || [];
  const isApiMode = search?.mode === "api" && !reply.privateMode;

  const courtOptions = useMemo(() => {
    const set = new Set<string>();
    for (const l of rawLawyers) {
      if (l.court) set.add(l.court);
    }
    return [
      { value: "", label: LAWYER_UI_COPY.allCourtsLabel },
      ...Array.from(set)
        .sort((a, b) => a.localeCompare(b))
        .map((c) => ({ value: c, label: c })),
    ];
  }, [rawLawyers]);

  const cityOptions = useMemo(() => {
    const set = new Set<string>();
    for (const l of rawLawyers) {
      if (l.city) set.add(l.city);
    }
    return [
      { value: "", label: LAWYER_UI_COPY.allCitiesLabel },
      ...Array.from(set)
        .sort((a, b) => a.localeCompare(b))
        .map((c) => ({ value: c, label: c })),
    ];
  }, [rawLawyers]);

  const filteredLawyers = useMemo(() => {
    const q = filters.withinQuery.trim().toLowerCase();
    const filtered = rawLawyers.filter((l) => {
      if (filters.filterCourt && l.court !== filters.filterCourt) return false;
      if (filters.filterCity && l.city !== filters.filterCity) return false;
      if (q) {
        const hay = `${l.name} ${l.court || ""} ${l.city || ""} ${l.stateName || ""} ${l.recordNumber || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (filters.sortBy === "name_az") {
      return [...filtered].sort((a, b) =>
        a.name.localeCompare(b.name, "en", { sensitivity: "base" })
      );
    }
    return filtered;
  }, [filters, rawLawyers]);

  const handleDownloadMeetingSummary = () => {
    const base = reply.meetingSummary || "";
    const content = `${base}\n\n${LAWYER_UI_COPY.footerNotice}\n`;
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "kyr-lawyer-meeting-checklist.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  if (reply.kind === "question" || reply.kind === "confirm") {
    const chips = reply.chips || [];
    return (
      <div className="mt-2.5 flex flex-wrap gap-2">
        {chips.map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => onQuickReply(chip)}
            className="min-h-[44px] rounded-full border border-[#E7E4DD] bg-white px-4 py-1.5 text-[15px] font-medium text-[#1B1A17] transition-colors hover:border-[#1F3A8A]"
          >
            {chip}
          </button>
        ))}
        {reply.allowSkip && (
          <>
            <button
              type="button"
              onClick={() => onQuickReply(LAWYER_UI_COPY.skipLabel)}
              className="min-h-[44px] rounded-full border border-dashed border-[#E7E4DD] bg-[#FBFAF7] px-4 py-1.5 text-[15px] text-[#6B6860] hover:text-[#1B1A17]"
            >
              {LAWYER_UI_COPY.skipLabel}
            </button>
            <button
              type="button"
              onClick={() => onQuickReply(LAWYER_UI_COPY.dontKnowLabel)}
              className="min-h-[44px] rounded-full border border-dashed border-[#E7E4DD] bg-[#FBFAF7] px-4 py-1.5 text-[15px] text-[#6B6860] hover:text-[#1B1A17]"
            >
              {LAWYER_UI_COPY.dontKnowLabel}
            </button>
          </>
        )}
      </div>
    );
  }

  if (reply.kind === "free_aid") {
    return (
      <div className="mt-3 space-y-4">
        <FreeLegalAidCard />
        {reply.meetingSummary && (
          <div className="rounded-[12px] border border-[#E7E4DD] bg-white p-4 text-[16px] text-[#1B1A17]">
            <div className="font-semibold">{LAWYER_UI_COPY.meetingTitle}</div>
            <pre className="mt-2 whitespace-pre-wrap font-sans text-[15px] leading-relaxed text-[#475569]">
              {reply.meetingSummary}
            </pre>
            <button
              type="button"
              onClick={handleDownloadMeetingSummary}
              className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#E8EDF9] px-4 text-[14px] font-semibold text-[#1F3A8A] hover:bg-[#DCE4F7]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>{LAWYER_UI_COPY.downloadSummaryLabel}</span>
            </button>
          </div>
        )}
        <p className="text-[14px] text-[#6B6860]">{LAWYER_UI_COPY.footerNotice}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Yellow neutral-directory disclaimer */}
      <div className="rounded-[12px] border border-amber-200 bg-amber-50/90 p-3.5 text-[15px] text-amber-950">
        <div className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
          <p className="leading-relaxed">{LAWYER_UI_COPY.disclaimer}</p>
        </div>
      </div>

      {/* Live directory strip + small link */}
      {search && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[#E7E4DD] bg-[#FBFAF7] px-4 py-3 text-[15px]">
          <span className="font-medium text-[#1B1A17]">
            {reply.privateMode
              ? LAWYER_UI_COPY.privateModeNote
              : isApiMode
              ? LAWYER_UI_COPY.modeApiLabel
              : LAWYER_UI_COPY.modeDeepLinkLabel}
          </span>
          <a
            href={search.deepLinkUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-semibold text-[#1F3A8A] underline-offset-4 hover:underline"
          >
            <span>{LAWYER_UI_COPY.openDirectoryLabel}</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      )}

      {search?.error && (
        <p className="text-[15px] text-[#6B6860]">{search.error}</p>
      )}

      {/* RecordsPanel-style toolbar + Cards | Table toggle */}
      {rawLawyers.length > 0 && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-2.5 min-[640px]:grid-cols-3">
            <input
              type="search"
              value={filters.withinQuery}
              onChange={(e) =>
                setFilters({ ...filters, withinQuery: e.target.value })
              }
              placeholder={LAWYER_UI_COPY.searchWithinPlaceholder}
              aria-label={LAWYER_UI_COPY.searchWithinPlaceholder}
              className="min-h-[44px] w-full min-w-0 rounded-[10px] border border-[#E7E4DD] bg-[#FAFAF9] px-3 text-[14px] text-[#0F172A] placeholder:text-[#6B6860] focus:border-[#1F3A8A] focus:bg-white focus-visible:outline-none min-[640px]:col-span-3"
            />

            <Select
              ariaLabel={LAWYER_UI_COPY.allCourtsLabel}
              value={filters.filterCourt}
              options={courtOptions}
              onChange={(val) => setFilters({ ...filters, filterCourt: val })}
              triggerClassName="min-h-[44px] w-full min-w-0 rounded-[10px] border border-[#E7E4DD] bg-[#FAFAF9] px-3 text-[14px] text-[#0F172A] hover:bg-white"
            />

            <Select
              ariaLabel={LAWYER_UI_COPY.allCitiesLabel}
              value={filters.filterCity}
              options={cityOptions}
              onChange={(val) => setFilters({ ...filters, filterCity: val })}
              triggerClassName="min-h-[44px] w-full min-w-0 rounded-[10px] border border-[#E7E4DD] bg-[#FAFAF9] px-3 text-[14px] text-[#0F172A] hover:bg-white"
            />

            <Select
              ariaLabel={LAWYER_UI_COPY.sortCityFirstLabel}
              value={filters.sortBy}
              options={[
                { value: "city_first", label: LAWYER_UI_COPY.sortCityFirstLabel },
                { value: "name_az", label: LAWYER_UI_COPY.sortNameAzLabel },
              ]}
              onChange={(val) =>
                setFilters({
                  ...filters,
                  sortBy: val === "name_az" ? "name_az" : "city_first",
                })
              }
              triggerClassName="min-h-[44px] w-full min-w-0 rounded-[10px] border border-[#E7E4DD] bg-[#FAFAF9] px-3 text-[14px] text-[#0F172A] hover:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[16px] font-semibold text-[#1B1A17]" aria-live="polite">
              {formatLawyerCountLine(filteredLawyers.length)}
            </p>
            <div
              role="group"
              aria-label={LAWYER_UI_COPY.resultsViewAria}
              className="inline-flex rounded-[10px] border border-[#E7E4DD] bg-[#FBFAF7] p-1"
            >
              <button
                type="button"
                aria-pressed={viewMode === "cards"}
                onClick={() => setViewMode("cards")}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] px-3.5 text-[15px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] ${
                  viewMode === "cards"
                    ? "bg-[#1F3A8A] text-white"
                    : "text-[#475569] hover:text-[#0F172A]"
                }`}
              >
                <LayoutGrid className="h-4 w-4" aria-hidden="true" />
                <span>{LAWYER_UI_COPY.cardsViewLabel}</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "table"}
                onClick={() => setViewMode("table")}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] px-3.5 text-[15px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] ${
                  viewMode === "table"
                    ? "bg-[#1F3A8A] text-white"
                    : "text-[#475569] hover:text-[#0F172A]"
                }`}
              >
                <Table2 className="h-4 w-4" aria-hidden="true" />
                <span>{LAWYER_UI_COPY.tableViewLabel}</span>
              </button>
            </div>
          </div>

          {filteredLawyers.length === 0 ? (
            <div className="rounded-xl bg-[#FAFAF9] p-4 text-[15px] text-[#475569] ring-1 ring-slate-900/[0.06]">
              {LAWYER_UI_COPY.noMatchingFilters}
            </div>
          ) : viewMode === "cards" ? (
            <LawyerResultsGrid lawyers={filteredLawyers} />
          ) : (
            <LawyerResultsTable lawyers={filteredLawyers} />
          )}
        </div>
      )}

      {/* Collapsed section for Supreme Court / other-state appearances */}
      {otherCourtLawyers.length > 0 && (
        <details className="rounded-[12px] border border-[#E7E4DD] bg-[#FBFAF7] p-3.5">
          <summary className="cursor-pointer list-none text-[16px] font-semibold text-[#1B1A17] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]">
            {LAWYER_UI_COPY.otherCourtsTitle} ({otherCourtLawyers.length})
          </summary>
          <div className="mt-3">
            {viewMode === "cards" ? (
              <LawyerResultsGrid lawyers={otherCourtLawyers} />
            ) : (
              <LawyerResultsTable lawyers={otherCourtLawyers} />
            )}
          </div>
        </details>
      )}

      <div className="rounded-[12px] border border-[#E7E4DD] bg-white p-4 text-[16px]">
        <div className="font-semibold text-[#1B1A17]">{LAWYER_UI_COPY.chooseTitle}</div>
        <ul className="mt-2 space-y-1.5 text-[15px] text-[#475569]">
          {LAWYER_UI_COPY.chooseChecklist.map((item) => (
            <li key={item} className="flex items-start gap-2">
              <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-[#1F3A8A]" aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      {reply.meetingSummary && (
        <div className="rounded-[12px] border border-[#E7E4DD] bg-white p-4 text-[16px] text-[#1B1A17]">
          <div className="font-semibold">{LAWYER_UI_COPY.meetingTitle}</div>
          <pre className="mt-2 whitespace-pre-wrap font-sans text-[15px] leading-relaxed text-[#475569]">
            {reply.meetingSummary}
          </pre>
          <button
            type="button"
            onClick={handleDownloadMeetingSummary}
            className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#E8EDF9] px-4 text-[14px] font-semibold text-[#1F3A8A] hover:bg-[#DCE4F7]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>{LAWYER_UI_COPY.downloadSummaryLabel}</span>
          </button>
        </div>
      )}

      <FreeLegalAidCard />

      <p className="text-[14px] text-[#6B6860]">{LAWYER_UI_COPY.footerNotice}</p>
    </div>
  );
}
