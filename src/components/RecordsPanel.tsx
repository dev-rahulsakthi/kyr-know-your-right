"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronsLeft,
  ChevronsRight,
  Clock,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileSearch,
  Info,
  LayoutGrid,
  Loader2,
  MessageSquare,
  RefreshCw,
  Search,
  Square,
  Table2,
  Volume2,
} from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import Select from "@/components/ui/Select";
import Combobox from "@/components/ui/Combobox";
import {
  formatNumberLocalized,
  mapServerErrorToMessage,
} from "@/lib/i18n/index";
import {
  RECORDS_ERROR_MESSAGES,
  RECORDS_PAGE_COPY,
} from "@/lib/records-i18n";
import { lookupGlossaryMeaning } from "@/lib/legal-glossary";
import {
  DEFAULT_ROWS_PER_PAGE,
  ROWS_PER_PAGE_OPTIONS,
  buildResultsSummary,
  buildSafeResultsAiPrompt,
  computePageForFirstVisibleItem,
  formatHumanDate,
  formatPaginationRangeText,
  formatPartiesSummary,
  isPastDate,
} from "@/lib/records-format";
import type {
  FacetOptionItem,
  RecordMatchCard,
  RecordsErrorType,
  RecordsMatchMode,
  RecordsRoleFilter,
  RecordsSearchResponse,
  RecordsStatusFilter,
} from "@/lib/records-search";
import { LanguageCode } from "@/lib/types";

interface RecordsPanelProps {
  languageCode: LanguageCode;
  voiceRepliesEnabled: boolean;
  clearSignal?: number;
  onSpeakText: (text: string) => Promise<void>;
  onShowToast?: (msg: string) => void;
  onAskKyrAboutRecords: (safePrompt?: string) => void;
  onOpenCaseChat?: (
    card: RecordMatchCard,
    mode: "details" | "explain",
    opts?: { disableCopySummary?: boolean; forceHideNames?: boolean }
  ) => { ok: boolean; error?: string } | void;
}

function escapeCsvCell(val: string): string {
  const s = String(val ?? "");
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function StatusBadge({
  status,
  t,
}: {
  status: "Pending" | "Disposed" | "Unknown";
  t: (k: string) => string;
}) {
  if (status === "Pending") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#FEF3C7] px-3 py-1 text-[12px] font-semibold text-[#92400E]">
        <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{t("results.statusPending")}</span>
      </span>
    );
  }
  if (status === "Disposed") {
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

export default function RecordsPanel({
  languageCode,
  voiceRepliesEnabled,
  clearSignal = 0,
  onSpeakText,
  onShowToast,
  onAskKyrAboutRecords,
  onOpenCaseChat,
}: RecordsPanelProps) {
  const { t, uiLanguage } = useLanguage();
  const copy = RECORDS_PAGE_COPY[languageCode] ?? RECORDS_PAGE_COPY["en-IN"];
  const errCopy =
    RECORDS_ERROR_MESSAGES[languageCode] ?? RECORDS_ERROR_MESSAGES["en-IN"];
  const searchParams = useSearchParams();
  const isDebugMode = searchParams.get("debug") === "1";

  const [listenNotice, setListenNotice] = useState<string | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const [debugErrorLine, setDebugErrorLine] = useState<string | null>(null);

  // Privacy blur toggle (memory-only, default off)
  const [hideNames, setHideNames] = useState(false);

  // Facets catalog state
  const [facetsLoading, setFacetsLoading] = useState(true);
  const [facetsError, setFacetsError] = useState<string | null>(null);
  const [states, setStates] = useState<FacetOptionItem[]>([]);
  const [districtsByState, setDistrictsByState] = useState<
    Record<string, FacetOptionItem[]>
  >({});

  // Form fields (memory-only)
  const [fullName, setFullName] = useState("");
  const [stateCode, setStateCode] = useState("");
  const [districtCode, setDistrictCode] = useState("");
  const [role, setRole] = useState<RecordsRoleFilter>("any");
  const [caseStatus, setCaseStatus] = useState<RecordsStatusFilter>("any");
  const [matchMode, setMatchMode] = useState<RecordsMatchMode>("exact");
  const [consentType, setConsentType] = useState<"" | "own" | "other">("");
  const consent = consentType !== "";
  const [showCsvConfirm, setShowCsvConfirm] = useState(false);
  const [showWhyTooltip, setShowWhyTooltip] = useState(false);

  // Search state & results
  const [searching, setSearching] = useState(false);
  const [progressCount, setProgressCount] = useState(0);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchData, setSearchData] = useState<RecordsSearchResponse | null>(
    null
  );

  // Client-side filter, sort, view, pagination
  const [activeTab, setActiveTab] = useState<"all" | "pending" | "disposed">(
    "all"
  );
  const [filterYear, setFilterYear] = useState("");
  const [filterCourtLevel, setFilterCourtLevel] = useState("");
  const [filterCaseType, setFilterCaseType] = useState("");
  const [withinQuery, setWithinQuery] = useState("");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "nextHearing">(
    "newest"
  );
  const [viewMode, setViewMode] = useState<"cards" | "table">("cards");
  const [rowsPerPage, setRowsPerPage] = useState<number>(DEFAULT_ROWS_PER_PAGE);
  const [clientPage, setClientPage] = useState(1);
  const [expandedPartiesCnr, setExpandedPartiesCnr] = useState<string | null>(
    null
  );
  const resultsListRef = useRef<HTMLElement | null>(null);

  // Selected card highlight when returning from Case explanation chat
  const [detailError, setDetailError] = useState<string | null>(null);
  const [selectedCnr, setSelectedCnr] = useState<string | null>(null);

  const loadFacets = useCallback(async () => {
    setFacetsLoading(true);
    setFacetsError(null);
    try {
      const res = await fetch("/api/records/facets");
      const data = (await res.json()) as {
        states?: FacetOptionItem[];
        districtsByState?: Record<string, FacetOptionItem[]>;
        error?: string;
      };
      if (!res.ok) {
        setFacetsError(t("errors.FACETS_LOAD_FAILED"));
        return;
      }
      setStates(Array.isArray(data.states) ? data.states : []);
      setDistrictsByState(data.districtsByState || {});
    } catch {
      setFacetsError(t("errors.FACETS_LOAD_FAILED"));
    } finally {
      setFacetsLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void loadFacets();
  }, [loadFacets]);

  // Clear all memory when leaving or clicking "Clear my data"
  useEffect(() => {
    if (clearSignal === 0) return;
    setFullName("");
    setStateCode("");
    setDistrictCode("");
    setRole("any");
    setCaseStatus("any");
    setMatchMode("exact");
    setConsentType("");
    setShowCsvConfirm(false);
    setShowWhyTooltip(false);
    setHideNames(false);
    setSearchData(null);
    setSearchError(null);
    setDebugErrorLine(null);
    setProgressCount(0);
    setActiveTab("all");
    setFilterYear("");
    setFilterCourtLevel("");
    setFilterCaseType("");
    setWithinQuery("");
    setClientPage(1);
    setExpandedPartiesCnr(null);
    setDetailError(null);
    setSelectedCnr(null);
    void fetch("/api/records/search", { method: "DELETE" }).catch(() => {});
  }, [clearSignal]);

  const availableDistricts = stateCode ? districtsByState[stateCode] || [] : [];

  const runSearch = async () => {
    setSearchError(null);
    setDebugErrorLine(null);
    setProgressCount(0);

    const trimmed = fullName.trim();
    if (trimmed.length < 3) {
      setSearchError(t("errors.NAME_TOO_SHORT"));
      return;
    }
    if (!consent) {
      setSearchError(t("errors.CONSENT_REQUIRED"));
      return;
    }

    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;

    setSearching(true);
    setSearchData(null);
    setSelectedCnr(null);
    setActiveTab("all");
    setFilterYear("");
    setFilterCourtLevel("");
    setFilterCaseType("");
    setWithinQuery("");
    setClientPage(1);
    setExpandedPartiesCnr(null);

    const mapErrorMsg = (
      errorType?: RecordsErrorType,
      fallbackMsg?: string
    ): string => {
      return mapServerErrorToMessage(
        uiLanguage,
        errorType,
        fallbackMsg || errCopy.UPSTREAM_SERVER
      );
    };

    try {
      const res = await fetch("/api/records/search", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/x-ndjson",
        },
        signal: controller.signal,
        body: JSON.stringify({
          name: trimmed,
          stateCode,
          districtCode,
          role,
          status: caseStatus,
          matchMode,
          consent,
        }),
      });

      const isNdjson = res.headers
        .get("content-type")
        ?.includes("application/x-ndjson");

      if (!isNdjson || !res.body) {
        const data = (await res.json()) as RecordsSearchResponse & {
          error?: string;
          errorType?: RecordsErrorType;
          status?: number;
          upstreamCode?: string;
          elapsedMs?: number;
          partialData?: RecordsSearchResponse;
        };
        if (!res.ok) {
          if (data.partialData) setSearchData(data.partialData);
          setSearchError(mapErrorMsg(data.errorType, data.error));
          if (data.errorType) {
            setDebugErrorLine(
              `Debug: ${data.errorType} ${data.status ?? res.status} ${data.upstreamCode ?? "-"} ${data.elapsedMs ?? 0}ms`
            );
          }
          return;
        }
        setSearchData(data);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          const trimmedLine = line.trim();
          if (!trimmedLine) continue;
          const msg = JSON.parse(trimmedLine) as {
            type: "page" | "done" | "error";
            cards?: RecordMatchCard[];
            count?: number;
            truncated?: boolean;
            data?: RecordsSearchResponse;
            error?: string;
            errorType?: RecordsErrorType;
            status?: number;
            upstreamCode?: string;
            elapsedMs?: number;
            partialData?: RecordsSearchResponse;
          };
          if (msg.type === "page") {
            if (typeof msg.count === "number") setProgressCount(msg.count);
            const incoming = Array.isArray(msg.cards) ? msg.cards : [];
            setSearchData((prev) => {
              const merged = [...(prev?.results || []), ...incoming];
              let pending = 0;
              let disposed = 0;
              for (const c of merged) {
                if (c.status === "Pending") pending++;
                else if (c.status === "Disposed") disposed++;
              }
              return {
                results: merged,
                totalHits: merged.length,
                truncated: Boolean(msg.truncated),
                statusCounts: { pending, disposed },
              };
            });
          } else if (msg.type === "done" && msg.data) {
            setSearchData(msg.data);
          } else if (msg.type === "error") {
            if (msg.partialData) {
              setSearchData(msg.partialData);
            }
            setSearchError(mapErrorMsg(msg.errorType, msg.error));
            if (msg.errorType) {
              setDebugErrorLine(
                `Debug: ${msg.errorType} ${msg.status ?? 502} ${msg.upstreamCode ?? "-"} ${msg.elapsedMs ?? 0}ms`
              );
            }
          }
        }
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return;
      }
      setSearchError(errCopy.UPSTREAM_NETWORK);
      setDebugErrorLine("Debug: UPSTREAM_NETWORK 0 CLIENT_FETCH_ERROR 0ms");
    } finally {
      if (searchAbortRef.current === controller) {
        searchAbortRef.current = null;
      }
      setSearching(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch();
  };

  const summary = useMemo(
    () => buildResultsSummary(searchData?.results || [], languageCode),
    [searchData, languageCode]
  );

  // Available facet options from fetched results
  const yearOptions = useMemo(() => {
    if (!searchData) return [];
    return [
      ...new Set(searchData.results.map((r) => r.filingYear).filter(Boolean)),
    ].sort((a, b) => b.localeCompare(a));
  }, [searchData]);

  const courtLevelOptions = useMemo(() => {
    if (!searchData) return [];
    return [
      ...new Set(searchData.results.map((r) => r.courtLevel).filter(Boolean)),
    ];
  }, [searchData]);

  const caseTypeOptions = useMemo(() => {
    if (!searchData) return [];
    return [
      ...new Set(searchData.results.map((r) => r.caseType).filter(Boolean)),
    ].sort((a, b) => a.localeCompare(b));
  }, [searchData]);

  const filteredAndSorted = useMemo(() => {
    if (!searchData) return [];
    const q = withinQuery.trim().toLowerCase();

    const filtered = searchData.results.filter((r) => {
      if (activeTab === "pending" && r.status !== "Pending") return false;
      if (activeTab === "disposed" && r.status !== "Disposed") return false;
      if (filterYear && r.filingYear !== filterYear) return false;
      if (filterCourtLevel && r.courtLevel !== filterCourtLevel) return false;
      if (filterCaseType && r.caseType !== filterCaseType) return false;
      if (q) {
        const hay = [
          r.cnr,
          r.caseNumber,
          r.courtName,
          r.caseType,
          r.actsAndSections,
          ...r.petitioners,
          ...r.respondents,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === "oldest") {
        return (a.filingDate || "9999").localeCompare(b.filingDate || "9999");
      }
      if (sortBy === "nextHearing") {
        return (a.nextHearingDate || "9999").localeCompare(
          b.nextHearingDate || "9999"
        );
      }
      return (b.filingDate || "").localeCompare(a.filingDate || "");
    });
  }, [
    searchData,
    activeTab,
    filterYear,
    filterCourtLevel,
    filterCaseType,
    withinQuery,
    sortBy,
  ]);

  const totalClientPages = Math.max(
    1,
    Math.ceil(filteredAndSorted.length / rowsPerPage)
  );
  const safeClientPage = Math.min(clientPage, totalClientPages);
  const pagedResults = filteredAndSorted.slice(
    (safeClientPage - 1) * rowsPerPage,
    safeClientPage * rowsPerPage
  );
  const paginationRangeText = formatPaginationRangeText(
    safeClientPage,
    rowsPerPage,
    filteredAndSorted.length,
    uiLanguage
  );

  const handleCopyCnr = async (cnr: string) => {
    if (hideNames) return;
    try {
      await navigator.clipboard.writeText(cnr);
      onShowToast?.(t("toasts.copiedCnr"));
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadCsv = () => {
    if (hideNames || !filteredAndSorted.length) return;
    const headers = [
      t("results.csvHeaders.caseCol"),
      t("results.csvHeaders.cnr"),
      t("results.csvHeaders.petitioners"),
      t("results.csvHeaders.respondents"),
      t("results.csvHeaders.court"),
      t("results.csvHeaders.courtLevel"),
      t("results.csvHeaders.caseType"),
      t("results.csvHeaders.status"),
      t("results.csvHeaders.filingDate"),
      t("results.csvHeaders.nextHearingDate"),
      t("results.csvHeaders.decisionDate"),
      t("results.csvHeaders.actsAndSections"),
    ];
    const rows = filteredAndSorted.map((r) =>
      [
        r.caseNumber,
        r.cnr,
        r.petitioners.join("; "),
        r.respondents.join("; "),
        r.courtName,
        r.courtLevel,
        r.caseType,
        r.status,
        r.filingDate,
        r.nextHearingDate,
        r.decisionDate,
        r.actsAndSections,
      ]
        .map(escapeCsvCell)
        .join(",")
    );
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = t("results.csvFilename");
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleOpenCase = (
    card: RecordMatchCard,
    mode: "details" | "explain"
  ) => {
    setDetailError(null);
    setSelectedCnr(card.cnr);
    const res = onOpenCaseChat?.(card, mode, {
      disableCopySummary: consentType === "other",
      forceHideNames: consentType === "other",
    });
    if (res && !res.ok && res.error) {
      setDetailError(res.error);
    }
  };

  // Listen button reads ONLY the plain-language summary (never names or CNRs)
  const handleListenSummary = async () => {
    if (!voiceRepliesEnabled) {
      setListenNotice(copy.listenOffNote);
      return;
    }
    setListenNotice(null);
    if (searchData) {
      await onSpeakText(summary.summaryText);
    }
  };

  const sensitiveClass = hideNames ? "blur-[5px] select-none kyr-no-select" : "";
  return (
    <div lang={languageCode} className="min-w-0 space-y-6 overflow-x-clip">
      {/* Search Form */}
      <section className="rounded-2xl bg-white p-6 shadow-[0_2px_12px_rgb(0,0,0,0.03)] ring-1 ring-slate-900/[0.05]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[22px] font-bold tracking-tight text-[#0F172A]">
              {copy.formTitle}
            </h2>
            <p className="mt-0.5 text-[14px] text-[#475569]">
              {copy.formSubtitle}
            </p>
          </div>
          {facetsError && (
            <button
              type="button"
              onClick={() => void loadFacets()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#E8EDF9] px-4 text-[13px] font-semibold text-[#1F3A8A] hover:bg-[#DCE4F7]"
            >
              <RefreshCw className="h-4 w-4" strokeWidth={1.75} />
              <span>{copy.retryBtn}</span>
            </button>
          )}
        </div>

        {facetsLoading ? (
          <div className="mt-4 flex items-center gap-2.5 rounded-xl bg-[#FAFAF9] p-4 text-[14px] text-[#475569]">
            <Loader2 className="h-4 w-4 animate-spin text-[#1F3A8A]" />
            <span>{t("records.loadingStates")}</span>
          </div>
        ) : facetsError ? (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-xl bg-[#FDECEA] p-4 text-[14px] text-[#B42318]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{facetsError}</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label
                  htmlFor="records-full-name"
                  className="mb-1.5 block text-[14px] font-semibold text-[#0F172A]"
                >
                  {copy.fullNameLabel}{" "}
                  <span className="text-[#B42318]">*</span>
                </label>
                <input
                  id="records-full-name"
                  type="text"
                  required
                  minLength={3}
                  autoComplete="off"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={copy.fullNamePlaceholder}
                  className="min-h-[44px] w-full rounded-[10px] border border-[#E7E4DD] bg-[#FAFAF9] px-3.5 text-[15px] text-[#0F172A] placeholder:text-[#6B6860] focus:border-[#1F3A8A] focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
                />
              </div>

              <div>
                <label
                  id="records-state-label"
                  htmlFor="records-state"
                  className="mb-1.5 block text-[14px] font-semibold text-[#0F172A]"
                >
                  {copy.stateLabel}
                </label>
                <Combobox
                  id="records-state"
                  ariaLabelledBy="records-state-label"
                  ariaLabel={copy.stateLabel}
                  value={stateCode}
                  placeholder={copy.allStates}
                  searchPlaceholder={t("dropdown.searchStates")}
                  loading={facetsLoading}
                  error={facetsError}
                  onRetry={() => void loadFacets()}
                  retryLabel={copy.retryBtn}
                  options={[
                    { value: "", label: copy.allStates },
                    ...states.map((s) => ({ value: s.value, label: s.label })),
                  ]}
                  onChange={(nextVal) => {
                    setStateCode(nextVal);
                    setDistrictCode("");
                  }}
                  triggerClassName="min-h-[44px] w-full rounded-[10px] border border-[#E7E4DD] bg-[#FAFAF9] px-3 text-[14px] text-[#0F172A] hover:bg-white focus:border-[#1F3A8A] focus:bg-white"
                />
              </div>

              <div>
                <label
                  id="records-district-label"
                  htmlFor="records-district"
                  className="mb-1.5 block text-[14px] font-semibold text-[#0F172A]"
                >
                  {copy.districtLabel}
                </label>
                <Combobox
                  id="records-district"
                  ariaLabelledBy="records-district-label"
                  ariaLabel={copy.districtLabel}
                  disabled={!stateCode || availableDistricts.length === 0}
                  disabledHint={!stateCode ? t("dropdown.chooseStateFirst") : undefined}
                  value={districtCode}
                  placeholder={copy.allDistricts}
                  searchPlaceholder={t("dropdown.searchDistricts")}
                  loading={facetsLoading}
                  error={facetsError}
                  onRetry={() => void loadFacets()}
                  retryLabel={copy.retryBtn}
                  options={[
                    { value: "", label: copy.allDistricts },
                    ...availableDistricts.map((d) => ({
                      value: d.value,
                      label: d.label,
                    })),
                  ]}
                  onChange={(nextVal) => setDistrictCode(nextVal)}
                  triggerClassName="min-h-[44px] w-full rounded-[10px] border border-[#E7E4DD] bg-[#FAFAF9] px-3 text-[14px] text-[#0F172A] hover:bg-white focus:border-[#1F3A8A] focus:bg-white"
                />
              </div>
            </div>

            {!stateCode && (
              <p className="text-[13px] text-[#475569]">{copy.noStateHint}</p>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <fieldset>
                <legend className="mb-1.5 text-[14px] font-semibold text-[#0F172A]">
                  {copy.roleLabel}
                </legend>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ["any", copy.roleAny],
                      ["petitioner", copy.rolePetitioner],
                      ["respondent", copy.roleRespondent],
                    ] as const
                  ).map(([val, label]) => {
                    const active = role === val;
                    return (
                      <label
                        key={val}
                        className={`inline-flex min-h-[40px] cursor-pointer items-center rounded-full px-3.5 text-[13px] font-semibold transition-colors ${
                          active
                            ? "bg-[#1F3A8A] text-white"
                            : "bg-[#FAFAF9] text-[#475569] ring-1 ring-slate-900/10 hover:text-[#0F172A]"
                        }`}
                      >
                        <input
                          type="radio"
                          name="records-role"
                          value={val}
                          checked={active}
                          onChange={() => setRole(val)}
                          className="sr-only"
                        />
                        <span>{label}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset>
                <legend className="mb-1.5 text-[14px] font-semibold text-[#0F172A]">
                  {copy.statusLabel}
                </legend>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ["any", copy.statusAny],
                      ["pending", copy.statusPending],
                      ["disposed", copy.statusDisposed],
                    ] as const
                  ).map(([val, label]) => {
                    const active = caseStatus === val;
                    return (
                      <label
                        key={val}
                        className={`inline-flex min-h-[40px] cursor-pointer items-center rounded-full px-3.5 text-[13px] font-semibold transition-colors ${
                          active
                            ? "bg-[#1F3A8A] text-white"
                            : "bg-[#FAFAF9] text-[#475569] ring-1 ring-slate-900/10 hover:text-[#0F172A]"
                        }`}
                      >
                        <input
                          type="radio"
                          name="records-status"
                          value={val}
                          checked={active}
                          onChange={() => setCaseStatus(val)}
                          className="sr-only"
                        />
                        <span>{label}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            </div>

            <fieldset>
              <legend className="mb-1.5 text-[14px] font-semibold text-[#0F172A]">
                {copy.matchLabel}
              </legend>
              <div className="inline-flex rounded-full bg-[#FAFAF9] p-1 ring-1 ring-slate-900/10">
                {(
                  [
                    ["exact", copy.matchExact],
                    ["fuzzy", copy.matchFuzzy],
                  ] as const
                ).map(([val, label]) => {
                  const active = matchMode === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setMatchMode(val)}
                      className={`min-h-[36px] rounded-full px-4 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] ${
                        active
                          ? "bg-[#1F3A8A] text-white shadow-xs"
                          : "text-[#475569] hover:text-[#0F172A]"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <fieldset className="space-y-2">
              <legend className="sr-only">{copy.consentLabel}</legend>
              <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border border-[#E7E4DD] bg-[#FAFAF9] px-4 py-2.5 text-[14px] text-[#0F172A]">
                <input
                  type="radio"
                  name="records-consent-type"
                  value="own"
                  checked={consentType === "own"}
                  onChange={() => setConsentType("own")}
                  className="h-4 w-4 shrink-0 accent-[#1F3A8A]"
                />
                <span>{t("records.consentOwn")}</span>
              </label>
              <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border border-[#E7E4DD] bg-[#FAFAF9] px-4 py-2.5 text-[14px] text-[#0F172A]">
                <input
                  type="radio"
                  name="records-consent-type"
                  value="other"
                  checked={consentType === "other"}
                  onChange={() => {
                    setConsentType("other");
                    setHideNames(true);
                  }}
                  className="h-4 w-4 shrink-0 accent-[#1F3A8A]"
                />
                <span>{t("records.consentOther")}</span>
              </label>
              {consentType === "other" && (
                <p className="rounded-xl bg-[#FFFBEB] px-3.5 py-2 text-[13px] font-medium text-[#92400E] ring-1 ring-amber-900/15">
                  {t("records.consentOtherReminder")}
                </p>
              )}
            </fieldset>

            {searchError && (
              <div
                role="alert"
                className="space-y-1.5 rounded-xl bg-[#FDECEA] p-3.5 text-[14px] text-[#B42318]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{searchError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void runSearch()}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-white px-3 text-[13px] font-semibold text-[#B42318] ring-1 ring-red-900/15 hover:bg-[#FADBD8]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{copy.retryBtn}</span>
                  </button>
                </div>
                {isDebugMode && debugErrorLine && (
                  <p className="font-mono text-[12px] text-[#7F1D1D]">
                    {debugErrorLine}
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2.5">
              {searching && (
                <button
                  type="button"
                  onClick={() => searchAbortRef.current?.abort()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#FDECEA] px-4 text-[14px] font-semibold text-[#B42318] hover:bg-[#FADBD8]"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>{t("chat.stopRecording")}</span>
                </button>
              )}
              <button
                type="submit"
                disabled={searching}
                className="sticky bottom-2 z-10 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#1F3A8A] px-6 text-[15px] font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-[#172D6B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] disabled:opacity-60 sm:static sm:w-auto"
              >
                {searching ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" strokeWidth={1.75} />
                )}
                <span>
                  {searching
                    ? searchData && progressCount > 0
                      ? `Loading more... ${progressCount} so far`
                      : `${copy.searchingPrefix} ${progressCount} ${copy.searchingSuffix}`.trim()
                    : copy.findMyCasesBtn}
                </span>
              </button>
            </div>
          </form>
        )}

        <p className="mt-4 border-t border-slate-100 pt-3 text-[13px] leading-relaxed text-[#475569]">
          {copy.privacyNote}{" "}
          <a
            href="https://ecourtsindia.com/privacy"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[#1F3A8A] underline hover:text-[#172D6B]"
          >
            {copy.ecourtsPrivacyLinkLabel}
            <span className="sr-only"> ({copy.opensNewTab})</span>
          </a>
          .
        </p>
      </section>

      {/* Results List */}
      {searchData && (
        <div className="space-y-4">
          <section
            ref={resultsListRef}
            className="min-w-0 space-y-4 rounded-2xl bg-white p-5 shadow-[0_2px_12px_rgb(0,0,0,0.03)] ring-1 ring-slate-900/[0.05] sm:p-6"
          >
            {searchData.truncated && (
              <p className="rounded-xl bg-[#FEF3C7]/70 px-4 py-2.5 text-[13px] font-medium text-[#92400E]">
                {copy.truncatedNotice}
              </p>
            )}

            {/* Top utility row: Results header notice + Why? tooltip + Hide names toggle */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-[#475569]">
                  <span>{t("records.resultsHeaderNotice")}</span>
                  <button
                    type="button"
                    aria-expanded={showWhyTooltip}
                    onClick={() => setShowWhyTooltip((v) => !v)}
                    className="font-semibold text-[#1F3A8A] underline-offset-2 hover:underline"
                  >
                    {t("records.whyLimitBtn")}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] leading-snug text-[#64748B]">
                    {t("records.hideNamesHelper")}
                  </span>
                  {hideNames && (
                    <span className="rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-semibold text-[#92400E]">
                      {t("records.namesHidden")}
                    </span>
                  )}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={hideNames}
                    onClick={() => setHideNames((v) => !v)}
                    className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition-colors ${
                      hideNames
                        ? "bg-[#1F3A8A] text-white"
                        : "bg-[#FAFAF9] text-[#0F172A] ring-1 ring-slate-900/10 hover:bg-[#E8EDF9]"
                    }`}
                  >
                    {hideNames ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>{t("records.hideNames")}</span>
                  </button>
                </div>
              </div>

              {showWhyTooltip && (
                <p className="rounded-xl bg-[#FAFAF9] px-3.5 py-2 text-[12px] text-[#475569] ring-1 ring-slate-900/10">
                  {t("records.whyLimitTooltip")}
                </p>
              )}

              {consentType === "other" && (
                <p className="rounded-xl bg-[#FFFBEB] px-3.5 py-2 text-[12px] font-medium text-[#92400E] ring-1 ring-amber-900/15">
                  {t("records.consentOtherReminder")}
                </p>
              )}
            </div>

            {/* Single-row Toolbar (wraps below 1100px; icon-only actions below 640px) */}
            <div className="flex flex-col gap-3 border-b border-slate-100 pb-3 min-[1100px]:flex-row min-[1100px]:items-center min-[1100px]:justify-between">
              <div className="no-scrollbar flex flex-nowrap gap-1.5 overflow-x-auto pb-1" role="tablist">
                {(
                  [
                    ["all", copy.tabAll, searchData.totalHits],
                    [
                      "pending",
                      copy.tabPending,
                      searchData.statusCounts.pending,
                    ],
                    [
                      "disposed",
                      copy.tabDisposed,
                      searchData.statusCounts.disposed,
                    ],
                  ] as const
                ).map(([tabKey, label, count]) => {
                  const active = activeTab === tabKey;
                  return (
                    <button
                      key={tabKey}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setActiveTab(tabKey);
                        setClientPage(1);
                      }}
                      className={`min-h-[44px] shrink-0 rounded-full px-3.5 text-[13px] font-semibold tabular-nums transition-colors ${
                        active
                          ? "bg-[#1F3A8A] text-white"
                          : "bg-[#FAFAF9] text-[#475569] hover:text-[#0F172A]"
                      }`}
                    >
                      {label} ({count})
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                {searchData.results.length > 0 && (
                  <>
                    <button
                      type="button"
                      aria-label={copy.listenBtn}
                      title={copy.listenBtn}
                      onClick={() => void handleListenSummary()}
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#E8EDF9] text-[#1F3A8A] transition-colors hover:bg-[#DCE4F7]"
                    >
                      <Volume2 className="h-4 w-4" strokeWidth={1.75} />
                    </button>

                    <button
                      type="button"
                      aria-label={t("records.askBtn")}
                      title={t("records.askBtn")}
                      onClick={() =>
                        onAskKyrAboutRecords(
                          buildSafeResultsAiPrompt(searchData.results, summary)
                        )
                      }
                      className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#1F3A8A] px-3 text-[12px] font-semibold text-white transition-colors hover:bg-[#172D6B] sm:px-3.5"
                    >
                      <MessageSquare className="h-4 w-4" strokeWidth={1.75} />
                      <span className="hidden sm:inline">
                        {t("records.askKyrCompact")}
                      </span>
                    </button>

                    <button
                      type="button"
                      aria-label={copy.downloadCsvBtn}
                      title={copy.downloadCsvBtn}
                      disabled={
                        hideNames ||
                        consentType === "other" ||
                        filteredAndSorted.length === 0
                      }
                      onClick={() => setShowCsvConfirm(true)}
                      className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#FAFAF9] px-3 text-[12px] font-semibold text-[#0F172A] ring-1 ring-slate-900/10 transition-colors hover:bg-[#E8EDF9] disabled:cursor-not-allowed disabled:opacity-45 sm:px-3.5"
                    >
                      <Download className="h-4 w-4" strokeWidth={1.75} />
                      <span className="hidden sm:inline">
                        {copy.downloadCsvBtn}
                      </span>
                    </button>
                  </>
                )}

                <div className="hidden items-center rounded-full bg-[#FAFAF9] p-1 ring-1 ring-slate-900/10 min-[900px]:inline-flex">
                  <button
                    type="button"
                    aria-pressed={viewMode === "cards"}
                    onClick={() => setViewMode("cards")}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[12px] font-semibold ${
                      viewMode === "cards"
                        ? "bg-[#1F3A8A] text-white"
                        : "text-[#475569]"
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    <span>{copy.viewCards}</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={viewMode === "table"}
                    onClick={() => setViewMode("table")}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[12px] font-semibold ${
                      viewMode === "table"
                        ? "bg-[#1F3A8A] text-white"
                        : "text-[#475569]"
                    }`}
                  >
                    <Table2 className="h-3.5 w-3.5" />
                    <span>{copy.viewTable}</span>
                  </button>
                </div>
              </div>
            </div>

            {showCsvConfirm && (
              <div
                role="region"
                aria-label={t("records.csvConfirmTitle")}
                className="rounded-xl bg-[#FFFBEB] p-3.5 text-[13px] text-[#92400E] ring-1 ring-amber-900/15"
              >
                <p className="font-semibold">{t("records.csvConfirmTitle")}</p>
                <p className="mt-1">{t("records.csvConfirmBody")}</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowCsvConfirm(false);
                      handleDownloadCsv();
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#1F3A8A] px-3.5 text-[12px] font-semibold text-white hover:bg-[#172D6B]"
                  >
                    {t("records.csvConfirmBtn")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCsvConfirm(false)}
                    className="inline-flex min-h-[36px] items-center rounded-full bg-white px-3.5 text-[12px] font-semibold text-[#475569] ring-1 ring-slate-900/10 hover:bg-[#F3F1EB]"
                  >
                    {t("nav.cancel")}
                  </button>
                </div>
              </div>
            )}

            {listenNotice && (
              <p className="text-[13px] font-medium text-[#92400E]">
                {listenNotice}
              </p>
            )}

              {/* Filters & Sort */}
              {searchData.results.length > 0 && (
                <div className="grid grid-cols-1 gap-2.5 min-[640px]:grid-cols-2 min-[1100px]:grid-cols-4">
                  <input
                    type="search"
                    value={withinQuery}
                    onChange={(e) => {
                      setWithinQuery(e.target.value);
                      setClientPage(1);
                    }}
                    placeholder={copy.filterSearchPlaceholder}
                    aria-label={copy.filterSearchPlaceholder}
                    className="min-h-[44px] w-full min-w-0 rounded-[10px] border border-[#E7E4DD] bg-[#FAFAF9] px-3 text-[14px] text-[#0F172A] placeholder:text-[#6B6860] focus:border-[#1F3A8A] focus:bg-white focus-visible:outline-none min-[640px]:col-span-2 min-[1100px]:col-span-4"
                  />

                  <Select
                    ariaLabel={copy.filterYear}
                    value={filterYear}
                    placeholder={copy.allYears}
                    options={[
                      { value: "", label: copy.allYears },
                      ...yearOptions.map((y) => ({ value: y, label: y })),
                    ]}
                    onChange={(nextVal) => {
                      setFilterYear(nextVal);
                      setClientPage(1);
                    }}
                    triggerClassName="min-h-[44px] w-full min-w-0 rounded-[10px] border border-[#E7E4DD] bg-[#FAFAF9] px-3 text-[14px] text-[#0F172A] hover:bg-white"
                  />

                  <Select
                    ariaLabel={copy.filterCourtLevel}
                    value={filterCourtLevel}
                    placeholder={copy.allCourtLevels}
                    options={[
                      { value: "", label: copy.allCourtLevels },
                      ...courtLevelOptions.map((lvl) => ({
                        value: lvl,
                        label: lvl,
                      })),
                    ]}
                    onChange={(nextVal) => {
                      setFilterCourtLevel(nextVal);
                      setClientPage(1);
                    }}
                    triggerClassName="min-h-[44px] w-full min-w-0 rounded-[10px] border border-[#E7E4DD] bg-[#FAFAF9] px-3 text-[14px] text-[#0F172A] hover:bg-white"
                  />

                  <Select
                    ariaLabel={copy.sortLabel}
                    value={sortBy}
                    options={[
                      { value: "newest", label: copy.sortNewest },
                      { value: "oldest", label: copy.sortOldest },
                      { value: "nextHearing", label: copy.sortNextHearing },
                    ]}
                    onChange={(nextVal) =>
                      setSortBy(
                        nextVal as "newest" | "oldest" | "nextHearing"
                      )
                    }
                    triggerClassName="min-h-[44px] w-full min-w-0 rounded-[10px] border border-[#E7E4DD] bg-[#FAFAF9] px-3 text-[14px] text-[#0F172A] hover:bg-white"
                  />

                  <Combobox
                    ariaLabel={copy.filterCaseType}
                    value={filterCaseType}
                    placeholder={copy.allCaseTypes}
                    searchPlaceholder={t("dropdown.searchCaseTypes")}
                    options={[
                      { value: "", label: copy.allCaseTypes },
                      ...caseTypeOptions.map((ct) => ({
                        value: ct,
                        label: ct,
                      })),
                    ]}
                    onChange={(nextVal) => {
                      setFilterCaseType(nextVal);
                      setClientPage(1);
                    }}
                    triggerClassName="min-h-[44px] w-full min-w-0 rounded-[10px] border border-[#E7E4DD] bg-[#FAFAF9] px-3 text-[14px] text-[#0F172A] hover:bg-white"
                  />
                </div>
              )}

              {detailError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl bg-[#FDECEA] p-3 text-[13px] text-[#B42318]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{detailError}</span>
                </div>
              )}

              {pagedResults.length === 0 ? (
                <div className="rounded-xl bg-[#FAFAF9] p-4 text-[14px] leading-relaxed text-[#475569] ring-1 ring-slate-900/[0.05]">
                  {copy.noMatchesMsg}
                </div>
              ) : (
                <>
                  {viewMode === "table" && (
                    <div className="hidden overflow-x-clip rounded-xl border border-[#E7E4DD] min-[900px]:block">
                      <table className="w-full table-fixed divide-y divide-slate-200 text-left text-[13px]">
                        <colgroup>
                          <col style={{ width: "18%" }} />
                          <col style={{ width: "23%" }} />
                          <col style={{ width: "17%" }} />
                          <col style={{ width: "11%" }} />
                          <col style={{ width: "11%" }} />
                          <col style={{ width: "10%" }} />
                          <col style={{ width: "10%" }} />
                        </colgroup>
                        <thead className="sticky top-0 z-10 bg-[#FAFAF9] text-[#0F172A]">
                          <tr>
                            <th scope="col" className="px-3 py-3 font-semibold whitespace-nowrap">
                              {t("results.tableHeaders.caseCol")}
                            </th>
                            <th scope="col" className="px-3 py-3 font-semibold">
                              {t("results.tableHeaders.parties")}
                            </th>
                            <th scope="col" className="px-3 py-3 font-semibold">
                              {t("results.tableHeaders.court")}
                            </th>
                            <th scope="col" className="px-3 py-3 font-semibold">
                              {t("results.tableHeaders.type")}
                            </th>
                            <th scope="col" className="px-3 py-3 font-semibold whitespace-nowrap">
                              {t("results.tableHeaders.status")}
                            </th>
                            <th scope="col" className="px-3 py-3 font-semibold whitespace-nowrap">
                              {t("results.tableHeaders.filed")}
                            </th>
                            <th scope="col" className="px-3 py-3 font-semibold">
                              {t("results.tableHeaders.nextOrDecided")}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white text-[#475569]">
                          {pagedResults.map((card) => {
                            const parties = formatPartiesSummary(
                              card.petitioners,
                              card.respondents
                            );
                            const isExpanded = expandedPartiesCnr === card.cnr;
                            const isStale =
                              card.status !== "Disposed" &&
                              Boolean(card.nextHearingDate) &&
                              isPastDate(card.nextHearingDate);
                            const hasMoreParties =
                              parties.extraPetitioners > 0 ||
                              parties.extraRespondents > 0;

                            return (
                              <tr
                                key={card.cnr}
                                tabIndex={0}
                                role="button"
                                aria-label={t("a11y.openFullDetailsFor", {
                                  target: hideNames ? t("results.tableHeaders.caseCol") : card.cnr,
                                })}
                                onClick={() => handleOpenCase(card, "details")}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    handleOpenCase(card, "details");
                                  }
                                }}
                                className={`cursor-pointer align-top transition-colors hover:bg-[#F3F1EB]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1F3A8A] ${
                                  selectedCnr === card.cnr
                                    ? "bg-[#E8EDF9]/40"
                                    : ""
                                }`}
                              >
                                <td
                                  className={`min-w-0 px-3 py-3 text-[12px] font-medium text-[#0F172A] tabular-nums whitespace-nowrap ${sensitiveClass}`}
                                  title={hideNames ? undefined : card.cnr}
                                >
                                  <span className="block truncate">{card.cnr}</span>
                                </td>

                                <td className="min-w-0 px-3 py-3 [overflow-wrap:anywhere]">
                                  {parties.isEmpty ? (
                                    <span className="text-[#6B6860]">
                                      {t("results.partiesNotListed")}
                                    </span>
                                  ) : consentType === "other" ? (
                                    <div className={sensitiveClass}>
                                      <span className="line-clamp-2 font-medium text-[#0F172A]">
                                        {card.matchedAs === "respondent"
                                          ? parties.firstRespondent
                                          : parties.firstPetitioner}
                                      </span>
                                    </div>
                                  ) : (
                                    <div className="space-y-1">
                                      <div className={sensitiveClass}>
                                        <span className="line-clamp-2 font-medium text-[#0F172A]">
                                          {parties.firstPetitioner}
                                        </span>
                                        {parties.extraPetitioners > 0 && (
                                          <span className="mt-0.5 inline-block rounded-full bg-[#E8EDF9] px-1.5 py-0.5 text-[10px] font-semibold text-[#1F3A8A]">
                                            {t("results.moreCount", {
                                              count: formatNumberLocalized(
                                                parties.extraPetitioners,
                                                uiLanguage
                                              ),
                                            })}
                                          </span>
                                        )}
                                        <span className="mx-1 text-[11px] text-[#6B6860]">
                                          vs
                                        </span>
                                        <span className="line-clamp-2 font-medium text-[#0F172A]">
                                          {parties.firstRespondent}
                                        </span>
                                        {parties.extraRespondents > 0 && (
                                          <span className="mt-0.5 inline-block rounded-full bg-[#E8EDF9] px-1.5 py-0.5 text-[10px] font-semibold text-[#1F3A8A]">
                                            {t("results.moreCount", {
                                              count: formatNumberLocalized(
                                                parties.extraRespondents,
                                                uiLanguage
                                              ),
                                            })}
                                          </span>
                                        )}
                                      </div>

                                      {hasMoreParties && (
                                        <button
                                          type="button"
                                          aria-expanded={isExpanded}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setExpandedPartiesCnr((prev) =>
                                              prev === card.cnr ? null : card.cnr
                                            );
                                          }}
                                          className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#1F3A8A] hover:underline"
                                        >
                                          {isExpanded ? (
                                            <>
                                              <ChevronUp className="h-3 w-3" />
                                              <span>{t("results.hideAll")}</span>
                                            </>
                                          ) : (
                                            <>
                                              <ChevronDown className="h-3 w-3" />
                                              <span>{t("results.showAll")}</span>
                                            </>
                                          )}
                                        </button>
                                      )}

                                      {isExpanded && (
                                        <div
                                          onClick={(e) => e.stopPropagation()}
                                          className={`max-h-[160px] overflow-y-auto rounded-lg bg-[#FAFAF9] p-2 text-[11px] ring-1 ring-slate-900/10 ${sensitiveClass}`}
                                        >
                                          <p className="font-semibold text-[#0F172A]">
                                            {t("results.petitionersCount", {
                                              count: formatNumberLocalized(
                                                card.petitioners.length,
                                                uiLanguage
                                              ),
                                            })}
                                          </p>
                                          <ul className="list-disc pl-4">
                                            {card.petitioners.map((p, idx) => (
                                              <li key={idx}>{p}</li>
                                            ))}
                                          </ul>
                                          <p className="mt-1 font-semibold text-[#0F172A]">
                                            {t("results.respondentsCount", {
                                              count: formatNumberLocalized(
                                                card.respondents.length,
                                                uiLanguage
                                              ),
                                            })}
                                          </p>
                                          <ul className="list-disc pl-4">
                                            {card.respondents.map((r, idx) => (
                                              <li key={idx}>{r}</li>
                                            ))}
                                          </ul>
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </td>

                                <td
                                  className="min-w-0 px-3 py-3 [overflow-wrap:anywhere]"
                                  title={hideNames ? undefined : card.courtName}
                                >
                                  <span className="line-clamp-2">
                                    {card.courtName}
                                  </span>
                                </td>

                                <td
                                  className="min-w-0 px-3 py-3 [overflow-wrap:anywhere]"
                                  title={
                                    hideNames
                                      ? undefined
                                      : card.caseTypeRaw || card.caseType
                                  }
                                >
                                  <span className="line-clamp-2">
                                    {card.caseType}
                                  </span>
                                </td>

                                <td className="min-w-0 px-3 py-3 whitespace-nowrap">
                                  <StatusBadge status={card.status} t={t} />
                                </td>

                                <td className="min-w-0 px-3 py-3 tabular-nums whitespace-nowrap text-[12px]">
                                  {card.filingDate
                                    ? formatHumanDate(
                                        card.filingDate,
                                        uiLanguage,
                                        { includeRelative: false }
                                      )
                                    : "—"}
                                </td>

                                <td className="min-w-0 px-3 py-3 tabular-nums whitespace-nowrap text-[12px]">
                                  {card.status === "Disposed" &&
                                  card.decisionDate ? (
                                    formatHumanDate(
                                      card.decisionDate,
                                      uiLanguage,
                                      { includeRelative: false }
                                    )
                                  ) : card.nextHearingDate ? (
                                    isStale ? (
                                      <span
                                        title={t("results.dateHasPassed")}
                                        className="text-[#92400E]"
                                      >
                                        {t("results.lastListedLabel")}:{" "}
                                        {formatHumanDate(
                                          card.nextHearingDate,
                                          uiLanguage,
                                          { includeRelative: false }
                                        )}
                                      </span>
                                    ) : (
                                      formatHumanDate(
                                        card.nextHearingDate,
                                        uiLanguage,
                                        { includeRelative: false }
                                      )
                                    )
                                  ) : (
                                    "—"
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div
                    className={`space-y-3 ${
                      viewMode === "table" ? "min-[900px]:hidden" : ""
                    }`}
                  >
                    {pagedResults.map((card) => {
                      const isSelected = selectedCnr === card.cnr;
                      const glossary =
                        lookupGlossaryMeaning(card.caseType) ||
                        (card.caseTypeRaw
                          ? lookupGlossaryMeaning(card.caseTypeRaw)
                          : null);
                      const isStale =
                        card.status !== "Disposed" &&
                        Boolean(card.nextHearingDate) &&
                        isPastDate(card.nextHearingDate);
                      const parties = formatPartiesSummary(
                        card.petitioners,
                        card.respondents
                      );
                      const extraPartiesCount = Math.max(
                        0,
                        parties.totalParties - 2
                      );
                      return (
                        <article
                          key={card.cnr}
                          className={`rounded-xl p-4 transition-colors ${
                            isSelected
                              ? "bg-[#E8EDF9]/40 ring-2 ring-[#1F3A8A]"
                              : "bg-[#FAFAF9] ring-1 ring-slate-900/[0.06]"
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <h4
                                className={`line-clamp-2 text-[16px] font-semibold text-[#0F172A] [overflow-wrap:anywhere] ${sensitiveClass}`}
                              >
                                {parties.isEmpty
                                  ? t("results.partiesNotListed")
                                  : consentType === "other"
                                  ? card.matchedAs === "respondent"
                                    ? parties.firstRespondent
                                    : parties.firstPetitioner
                                  : `${parties.firstPetitioner} vs ${parties.firstRespondent}`}
                              </h4>
                              {consentType !== "other" && extraPartiesCount > 0 && (
                                <span
                                  className={`mt-1 inline-block rounded-full bg-[#E8EDF9] px-2 py-0.5 text-[11px] font-semibold text-[#1F3A8A] ${sensitiveClass}`}
                                >
                                  {t("results.morePartiesCount", {
                                    count: formatNumberLocalized(
                                      extraPartiesCount,
                                      uiLanguage
                                    ),
                                  })}
                                </span>
                              )}
                              <p className="mt-0.5 text-[14px] text-[#475569]">
                                {card.courtName} ·{" "}
                                <span
                                  title={
                                    hideNames ? undefined : card.caseTypeRaw
                                  }
                                >
                                  {card.caseType}
                                </span>
                              </p>
                              {glossary && (
                                <p className="mt-1 flex items-start gap-1 text-[12px] text-[#1F3A8A]">
                                  <Info
                                    className="mt-0.5 h-3.5 w-3.5 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>{glossary}</span>
                                </p>
                              )}
                            </div>
                            <StatusBadge status={card.status} t={t} />
                          </div>

                          <div className="mt-3 grid grid-cols-1 gap-1.5 text-[13px] text-[#475569] sm:grid-cols-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-[#0F172A]">
                                {t("results.cnrLabel")}:
                              </span>{" "}
                              <span className={`tabular-nums ${sensitiveClass}`}>
                                {card.cnr}
                              </span>
                              <button
                                type="button"
                                disabled={hideNames}
                                onClick={() => void handleCopyCnr(card.cnr)}
                                aria-label={t("a11y.copyCnr")}
                                className="inline-flex h-7 items-center gap-1 rounded-full bg-white px-2 text-[11px] font-semibold text-[#475569] ring-1 ring-slate-900/10 hover:bg-[#E8EDF9] hover:text-[#1F3A8A] disabled:opacity-40"
                              >
                                <Copy className="h-3 w-3" />
                                <span>{t("chat.copy")}</span>
                              </button>
                            </div>

                            {card.filingDate && (
                              <div>
                                <span className="font-semibold text-[#0F172A]">
                                  {copy.filingDateLabel}:
                                </span>{" "}
                                <span className="tabular-nums">
                                  {formatHumanDate(
                                    card.filingDate,
                                    languageCode,
                                    { includeRelative: false }
                                  )}
                                </span>
                              </div>
                            )}

                            {(card.nextHearingDate || card.decisionDate) && (
                              <div>
                                <span className="font-semibold text-[#0F172A]">
                                  {card.status === "Disposed" &&
                                  card.decisionDate
                                    ? t("results.decisionDateLabel")
                                    : isStale
                                    ? t("results.lastListedLabel")
                                    : t("results.nextHearingLabel")}
                                  :
                                </span>{" "}
                                <span className="tabular-nums">
                                  {card.status === "Disposed" &&
                                  card.decisionDate
                                    ? formatHumanDate(
                                        card.decisionDate,
                                        uiLanguage,
                                        { includeRelative: false }
                                      )
                                    : formatHumanDate(
                                        card.nextHearingDate,
                                        uiLanguage,
                                        { includeRelative: !isStale }
                                      )}
                                </span>
                                {isStale && (
                                  <span className="ml-1.5 text-[12px] text-[#92400E]">
                                    {t("results.dateHasPassed")}
                                  </span>
                                )}
                              </div>
                            )}

                            {card.matchedAs && (
                              <div>
                                <span className="font-semibold text-[#1F3A8A]">
                                  {card.matchedAs === "petitioner"
                                    ? copy.matchedAsPetitioner
                                    : copy.matchedAsRespondent}
                                </span>
                              </div>
                            )}
                          </div>

                          {card.actsAndSections && (
                            <p className="mt-2 text-[13px] text-[#475569]">
                              <span className="font-semibold text-[#0F172A]">
                                {copy.actsLabel}:
                              </span>{" "}
                              {card.actsAndSections}
                            </p>
                          )}

                          <div className="mt-3 flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenCase(card, "details")}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#E8EDF9] px-4 text-[13px] font-semibold text-[#1F3A8A] hover:bg-[#DCE4F7]"
                            >
                              <FileSearch
                                className="h-4 w-4"
                                strokeWidth={1.75}
                              />
                              <span>{copy.fullDetailsBtn}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenCase(card, "explain")}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#1F3A8A] px-4 text-[13px] font-semibold text-white hover:bg-[#172D6B]"
                            >
                              <MessageSquare
                                className="h-4 w-4"
                                strokeWidth={1.75}
                              />
                              <span>{copy.explainCaseBtn}</span>
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </>
              )}

              {/* Rows per page + Client-side Pagination */}
              {filteredAndSorted.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                  <div className="flex items-center gap-2 text-[13px] text-[#475569]">
                    <label
                      htmlFor="records-rows-per-page"
                      className="font-medium text-[#0F172A]"
                    >
                      {t("results.rowsPerPage")}
                    </label>
                    <Select
                      id="records-rows-per-page"
                      ariaLabel={t("results.rowsPerPage")}
                      value={String(rowsPerPage)}
                      options={ROWS_PER_PAGE_OPTIONS.map((opt) => ({
                        value: String(opt),
                        label: String(opt),
                      }))}
                      onChange={(nextVal) => {
                        const nextSize = Number(nextVal);
                        const nextPage = computePageForFirstVisibleItem(
                          safeClientPage,
                          rowsPerPage,
                          nextSize,
                          filteredAndSorted.length
                        );
                        setRowsPerPage(nextSize);
                        setClientPage(nextPage);
                        setExpandedPartiesCnr(null);
                        resultsListRef.current?.scrollIntoView({
                          behavior: "smooth",
                          block: "start",
                        });
                      }}
                      triggerClassName="min-h-[44px] rounded-[8px] border border-[#E7E4DD] bg-[#FAFAF9] px-2.5 text-[13px] font-medium text-[#0F172A] hover:bg-white"
                    />
                  </div>

                  <div className="text-[13px] font-medium text-[#475569] tabular-nums">
                    {paginationRangeText} ·{" "}
                    {t("results.pageOf", {
                      page: formatNumberLocalized(safeClientPage, uiLanguage),
                      totalPages: formatNumberLocalized(
                        totalClientPages,
                        uiLanguage
                      ),
                    })}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safeClientPage <= 1}
                      onClick={() => setClientPage(1)}
                      aria-label={t("a11y.firstPage")}
                      className="hidden min-h-[44px] items-center gap-1 rounded-full bg-[#FAFAF9] px-3 text-[13px] font-semibold text-[#0F172A] ring-1 ring-slate-900/10 hover:bg-[#E8EDF9] disabled:opacity-40 sm:inline-flex"
                    >
                      <ChevronsLeft className="h-4 w-4" />
                      <span>{t("results.firstBtn")}</span>
                    </button>

                    <button
                      type="button"
                      disabled={safeClientPage <= 1}
                      onClick={() => setClientPage((p) => Math.max(1, p - 1))}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-[#FAFAF9] px-3.5 text-[13px] font-semibold text-[#0F172A] ring-1 ring-slate-900/10 hover:bg-[#E8EDF9] disabled:opacity-40"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      <span>{t("results.prevBtn")}</span>
                    </button>

                    <button
                      type="button"
                      disabled={safeClientPage >= totalClientPages}
                      onClick={() =>
                        setClientPage((p) => Math.min(totalClientPages, p + 1))
                      }
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-[#FAFAF9] px-3.5 text-[13px] font-semibold text-[#0F172A] ring-1 ring-slate-900/10 hover:bg-[#E8EDF9] disabled:opacity-40"
                    >
                      <span>{t("results.nextBtn")}</span>
                      <ChevronRight className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      disabled={safeClientPage >= totalClientPages}
                      onClick={() => setClientPage(totalClientPages)}
                      aria-label={t("a11y.lastPage")}
                      className="hidden min-h-[44px] items-center gap-1 rounded-full bg-[#FAFAF9] px-3 text-[13px] font-semibold text-[#0F172A] ring-1 ring-slate-900/10 hover:bg-[#E8EDF9] disabled:opacity-40 sm:inline-flex"
                    >
                      <span>{t("results.lastBtn")}</span>
                      <ChevronsRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}

              <p className="text-[12px] text-[#475569]">
                {copy.singleCaveat} {copy.dataFromNote}
              </p>
              <p className="rounded-xl bg-[#FEF3C7]/60 px-4 py-3 text-[13px] font-medium text-[#92400E]">
                {copy.noScreeningNotice}
              </p>
            </section>
        </div>
      )}
    </div>
  );
}
