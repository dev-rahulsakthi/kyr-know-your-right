"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  Phone,
  RefreshCw,
} from "lucide-react";
import Select from "@/components/ui/Select";
import { useLanguage } from "@/components/LanguageProvider";
import { formatHumanDate } from "@/lib/records-format";
import { LAWYER_UI_COPY } from "@/lib/i18n/lawyer-copy";
import type { LawyerProfileApiResponse } from "@/lib/lawyers";

interface LawyerProfileViewProps {
  slug: string;
  queryName?: string;
  onBack: () => void;
}

function formatRecordsCountPill(count: number): string {
  return count === 1 ? "1 case in records" : `${count} cases in records`;
}

function formatCourtCaseCount(count: number): string {
  return count === 1 ? "1 case" : `${count} cases`;
}

function normalizeStatusBadge(status?: string): "Pending" | "Disposed" | "Other" {
  const upper = (status || "").trim().toUpperCase();
  if (upper.includes("DISPOS")) return "Disposed";
  if (upper.includes("PEND")) return "Pending";
  return "Other";
}

export default function LawyerProfileView({
  slug,
  queryName = "",
  onBack,
}: LawyerProfileViewProps) {
  const { uiLanguage } = useLanguage();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<LawyerProfileApiResponse | null>(null);
  const [visibleCases, setVisibleCases] = useState(10);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [filterYear, setFilterYear] = useState("");
  const [filterStatus, setFilterStatus] = useState("");

  const fetchProfile = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    try {
      const qs = queryName ? `?name=${encodeURIComponent(queryName)}` : "";
      const res = await fetch(`/api/lawyers/${encodeURIComponent(slug)}${qs}`);
      const json = (await res.json()) as LawyerProfileApiResponse;
      setData(json);
    } catch {
      setData({
        ok: false,
        ecourtsUrl: `https://ecourtsindia.com/lawyer/${encodeURIComponent(slug)}`,
        reason: "upstream",
        error: "Could not load lawyer details. Please try again.",
      });
    } finally {
      setLoading(false);
    }
  }, [queryName, slug]);

  useEffect(() => {
    void fetchProfile();
  }, [fetchProfile]);

  const handleCopy = (key: string, value: string) => {
    void navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const profile = data?.profile;

  const yearOptions = useMemo(() => {
    const years = new Set<string>();
    for (const c of profile?.cases || []) {
      if (c.year) years.add(c.year);
    }
    return [
      { value: "", label: LAWYER_UI_COPY.allYearsLabel },
      ...Array.from(years)
        .sort((a, b) => b.localeCompare(a))
        .map((y) => ({ value: y, label: y })),
    ];
  }, [profile?.cases]);

  const filteredCases = useMemo(() => {
    return (profile?.cases || []).filter((c) => {
      if (filterYear && c.year !== filterYear) return false;
      if (filterStatus) {
        const badge = normalizeStatusBadge(c.status);
        if (badge !== filterStatus) return false;
      }
      return true;
    });
  }, [filterStatus, filterYear, profile?.cases]);

  return (
    <div className="space-y-6 text-[18px]">
      {/* In-content Back to results + Lawyer details title */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[10px] border border-[#E7E4DD] bg-white px-4 text-[15px] font-semibold text-[#0F172A] hover:bg-[#FAFAF9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{LAWYER_UI_COPY.backToResultsLabel}</span>
        </button>
        <h2 className="font-heading text-[24px] font-semibold text-[#1B1A17]">
          {LAWYER_UI_COPY.profileTitle}
        </h2>
      </div>

      {loading && (
        <section
          aria-live="polite"
          className="flex items-center gap-3 rounded-[12px] border border-[#E7E4DD] bg-white p-6 text-[16px] text-[#475569]"
        >
          <Loader2 className="h-5 w-5 animate-spin text-[#1F3A8A]" aria-hidden="true" />
          <span>{LAWYER_UI_COPY.loadingProfile}</span>
        </section>
      )}

      {!loading && (!data?.ok || !profile) && (
        <section
          role="alert"
          className="space-y-4 rounded-[12px] border border-[#B42318]/30 bg-[#FDECEA] p-5 text-[#B42318]"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <p className="text-[16px] font-medium">
              {data?.error || LAWYER_UI_COPY.profileNotFound}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void fetchProfile()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#B42318] bg-white px-4 text-[14px] font-semibold text-[#B42318] hover:bg-[#FDECEA]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>{LAWYER_UI_COPY.retryLabel}</span>
            </button>
            {data?.ecourtsUrl && (
              <a
                href={data.ecourtsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#1F3A8A] px-4 text-[14px] font-semibold text-white hover:bg-[#172D6B]"
              >
                <span>{LAWYER_UI_COPY.checkOnEcourtsLabel}</span>
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
            )}
          </div>
        </section>
      )}

      {!loading && profile && (
        <>
          {/* 1. Overview card matching RecordsPanel style */}
          <section className="rounded-[12px] border border-[#E7E4DD] bg-white p-4 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <h3 className="font-heading text-[22px] font-semibold text-[#0F172A]">
                  {profile.overview.name}
                </h3>
                {(profile.overview.mainCourt || profile.overview.state) && (
                  <p className="mt-0.5 text-[14px] text-[#475569]">
                    {[profile.overview.mainCourt, profile.overview.state]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
              </div>
              <span className="shrink-0 rounded-full bg-[#E8EDF9] px-3 py-1 text-[13px] font-semibold text-[#1F3A8A]">
                {formatRecordsCountPill(profile.overview.totalCases)}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2 text-[14px] text-[#475569] sm:grid-cols-2">
              {(profile.overview.city || profile.overview.state) && (
                <div>
                  <span className="font-semibold text-[#0F172A]">
                    {LAWYER_UI_COPY.locationLabel}:
                  </span>{" "}
                  <span>
                    {[profile.overview.city, profile.overview.state].filter(Boolean).join(", ")}
                  </span>
                </div>
              )}
              {profile.overview.mainCourt && (
                <div>
                  <span className="font-semibold text-[#0F172A]">
                    {LAWYER_UI_COPY.mainCourtLabelShort}:
                  </span>{" "}
                  <span>{profile.overview.mainCourt}</span>
                </div>
              )}
              {profile.overview.courtLevel && (
                <div>
                  <span className="font-semibold text-[#0F172A]">
                    {LAWYER_UI_COPY.courtLevelLabelShort}:
                  </span>{" "}
                  <span>{profile.overview.courtLevel}</span>
                </div>
              )}
              {profile.overview.recordNumber && (
                <div>
                  <span className="font-semibold text-[#0F172A]">
                    {LAWYER_UI_COPY.recordNoPrefix}:
                  </span>{" "}
                  <span className="tabular-nums">{profile.overview.recordNumber}</span>
                </div>
              )}
              {profile.overview.enrolmentNumber && (
                <div>
                  <span className="font-semibold text-[#0F172A]">
                    {LAWYER_UI_COPY.enrolmentLabel}:
                  </span>{" "}
                  <span>{profile.overview.enrolmentNumber}</span>
                </div>
              )}
            </div>
          </section>

          {/* 2. Contact card (shown only when API returns contact details) */}
          {profile.contact && (
            <section className="rounded-[12px] border border-[#E7E4DD] bg-white p-4 sm:p-6">
              <h3 className="font-heading text-[20px] font-semibold text-[#1B1A17]">
                {LAWYER_UI_COPY.contactTitle}
              </h3>
              <div className="mt-3 space-y-3 text-[15px]">
                {profile.contact.phone && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-[#0F172A]">{profile.contact.phone}</span>
                    <a
                      href={`tel:${profile.contact.phone}`}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#1F3A8A] px-4 text-[14px] font-semibold text-white hover:bg-[#172D6B]"
                    >
                      <Phone className="h-4 w-4" aria-hidden="true" />
                      <span>{LAWYER_UI_COPY.callLabel}</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => handleCopy("phone", profile.contact?.phone || "")}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#E8EDF9] px-4 text-[14px] font-semibold text-[#1F3A8A]"
                    >
                      {copiedKey === "phone" ? (
                        <Check className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Copy className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>
                        {copiedKey === "phone"
                          ? LAWYER_UI_COPY.copiedLabel
                          : LAWYER_UI_COPY.copyLabel}
                      </span>
                    </button>
                  </div>
                )}
                {profile.contact.email && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-[#0F172A]">{profile.contact.email}</span>
                    <a
                      href={`mailto:${profile.contact.email}`}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#1F3A8A] px-4 text-[14px] font-semibold text-white hover:bg-[#172D6B]"
                    >
                      <Mail className="h-4 w-4" aria-hidden="true" />
                      <span>{LAWYER_UI_COPY.emailLabel}</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => handleCopy("email", profile.contact?.email || "")}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#E8EDF9] px-4 text-[14px] font-semibold text-[#1F3A8A]"
                    >
                      {copiedKey === "email" ? (
                        <Check className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Copy className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>
                        {copiedKey === "email"
                          ? LAWYER_UI_COPY.copiedLabel
                          : LAWYER_UI_COPY.copyLabel}
                      </span>
                    </button>
                  </div>
                )}
                {profile.contact.address && (
                  <p className="text-[#475569]">{profile.contact.address}</p>
                )}
                {profile.contact.website && (
                  <a
                    href={profile.contact.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-1.5 text-[#1F3A8A] underline"
                  >
                    <span>{profile.contact.website}</span>
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  </a>
                )}
              </div>
            </section>
          )}

          {/* 3. Courts and places card */}
          {profile.courts.length > 0 && (
            <section className="rounded-[12px] border border-[#E7E4DD] bg-white p-4 sm:p-6">
              <h3 className="font-heading text-[20px] font-semibold text-[#1B1A17]">
                {LAWYER_UI_COPY.courtsTitle}
              </h3>
              <ul className="mt-3 divide-y divide-[#E7E4DD] text-[15px]">
                {profile.courts.map((c) => (
                  <li
                    key={c.court}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                  >
                    <div>
                      <div className="font-medium text-[#0F172A]">{c.court}</div>
                      {(c.city || c.state) && (
                        <div className="text-[13px] text-[#6B6860]">
                          {[c.city, c.state].filter(Boolean).join(", ")}
                        </div>
                      )}
                    </div>
                    <span className="rounded-full bg-[#E8EDF9] px-2.5 py-0.5 text-[12px] font-semibold text-[#1F3A8A]">
                      {formatCourtCaseCount(c.count)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* 4. Cases card (RecordsPanel-style cards, without litigant names or action buttons) */}
          {profile.cases.length > 0 && (
            <section className="rounded-[12px] border border-[#E7E4DD] bg-white p-4 sm:p-6">
              <h3 className="font-heading text-[20px] font-semibold text-[#1B1A17]">
                {LAWYER_UI_COPY.caseActivityTitle}
              </h3>
              <p className="mt-1 text-[14px] text-[#6B6860]">
                {LAWYER_UI_COPY.caseActivityNote}
              </p>

              {/* Year and Status filters */}
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <Select
                  ariaLabel={LAWYER_UI_COPY.allYearsLabel}
                  value={filterYear}
                  options={yearOptions}
                  onChange={(val) => {
                    setFilterYear(val);
                    setVisibleCases(10);
                  }}
                  triggerClassName="min-h-[44px] w-full min-w-0 rounded-[10px] border border-[#E7E4DD] bg-[#FAFAF9] px-3 text-[14px] text-[#0F172A] hover:bg-white"
                />
                <Select
                  ariaLabel={LAWYER_UI_COPY.allStatusesLabel}
                  value={filterStatus}
                  options={[
                    { value: "", label: LAWYER_UI_COPY.allStatusesLabel },
                    { value: "Pending", label: LAWYER_UI_COPY.statusPendingLabel },
                    { value: "Disposed", label: LAWYER_UI_COPY.statusDisposedLabel },
                  ]}
                  onChange={(val) => {
                    setFilterStatus(val);
                    setVisibleCases(10);
                  }}
                  triggerClassName="min-h-[44px] w-full min-w-0 rounded-[10px] border border-[#E7E4DD] bg-[#FAFAF9] px-3 text-[14px] text-[#0F172A] hover:bg-white"
                />
              </div>

              <div className="mt-4 space-y-3">
                {filteredCases.slice(0, visibleCases).map((item, idx) => {
                  const badge = normalizeStatusBadge(item.status);
                  const cardTitle = [item.caseType, item.year, item.court]
                    .filter(Boolean)
                    .join(" · ") || item.cnr;
                  const subtitle = [item.court, item.caseType].filter(Boolean).join(" · ");

                  return (
                    <article
                      key={`${item.cnr}-${idx}`}
                      className="kyr-break-anywhere rounded-xl bg-[#FAFAF9] p-4 ring-1 ring-slate-900/[0.06]"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <h4 className="text-[16px] font-semibold text-[#0F172A]">
                            {cardTitle}
                          </h4>
                          {subtitle && (
                            <p className="mt-0.5 text-[14px] text-[#475569]">{subtitle}</p>
                          )}
                        </div>
                        {item.status && (
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${
                              badge === "Disposed"
                                ? "border border-[#E7E4DD] bg-white text-[#6B6860]"
                                : "bg-[#E8EDF9] text-[#1F3A8A]"
                            }`}
                          >
                            {item.status}
                          </span>
                        )}
                      </div>

                      <div className="mt-3 grid grid-cols-1 gap-1.5 text-[13px] text-[#475569] sm:grid-cols-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-[#0F172A]">
                            {LAWYER_UI_COPY.cnrLabel}:
                          </span>{" "}
                          <span className="tabular-nums">{item.cnr}</span>
                          {item.cnr && item.cnr !== "Not recorded" && (
                            <button
                              type="button"
                              onClick={() => handleCopy(`cnr-${idx}`, item.cnr)}
                              className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-white px-3 text-[11px] font-semibold text-[#475569] ring-1 ring-slate-900/10 hover:bg-[#E8EDF9] hover:text-[#1F3A8A] sm:h-7 sm:min-h-0 sm:px-2"
                            >
                              {copiedKey === `cnr-${idx}` ? (
                                <Check className="h-3 w-3" aria-hidden="true" />
                              ) : (
                                <Copy className="h-3 w-3" aria-hidden="true" />
                              )}
                              <span>
                                {copiedKey === `cnr-${idx}`
                                  ? LAWYER_UI_COPY.copiedLabel
                                  : LAWYER_UI_COPY.copyLabel}
                              </span>
                            </button>
                          )}
                        </div>

                        {item.filingDate && (
                          <div>
                            <span className="font-semibold text-[#0F172A]">
                              {LAWYER_UI_COPY.filedLabel}:
                            </span>{" "}
                            <span className="tabular-nums">
                              {formatHumanDate(item.filingDate, uiLanguage, {
                                includeRelative: false,
                              })}
                            </span>
                          </div>
                        )}

                        {item.nextHearingDate && badge !== "Disposed" && (
                          <div>
                            <span className="font-semibold text-[#0F172A]">
                              {LAWYER_UI_COPY.nextHearingLabel}:
                            </span>{" "}
                            <span className="tabular-nums">
                              {formatHumanDate(item.nextHearingDate, uiLanguage, {
                                includeRelative: true,
                              })}
                            </span>
                          </div>
                        )}

                        {item.decisionDate && badge === "Disposed" && (
                          <div>
                            <span className="font-semibold text-[#0F172A]">
                              {LAWYER_UI_COPY.decisionDateLabel}:
                            </span>{" "}
                            <span className="tabular-nums">
                              {formatHumanDate(item.decisionDate, uiLanguage, {
                                includeRelative: false,
                              })}
                            </span>
                          </div>
                        )}
                      </div>

                      {item.actsAndSections && (
                        <p className="mt-2 text-[13px] text-[#475569]">
                          <span className="font-semibold text-[#0F172A]">
                            {LAWYER_UI_COPY.actsLabel}:
                          </span>{" "}
                          {item.actsAndSections}
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>

              {visibleCases < filteredCases.length && (
                <button
                  type="button"
                  onClick={() => setVisibleCases((v) => v + 10)}
                  className="mt-3 min-h-[44px] rounded-full bg-[#E8EDF9] px-4 text-[14px] font-semibold text-[#1F3A8A] hover:bg-[#DCE4F7]"
                >
                  {LAWYER_UI_COPY.showMoreCasesLabel}
                </button>
              )}
            </section>
          )}

          {/* 5. Additional details (only if present) */}
          {profile.extras && (
            <section className="rounded-[12px] border border-[#E7E4DD] bg-white p-4 sm:p-6">
              <h3 className="font-heading text-[20px] font-semibold text-[#1B1A17]">
                {LAWYER_UI_COPY.additionalDetailsTitle}
              </h3>
              <div className="mt-3 space-y-2 text-[15px]">
                {profile.extras.enrolmentYear && (
                  <p>
                    {LAWYER_UI_COPY.enrolmentYearLabel} {profile.extras.enrolmentYear}
                  </p>
                )}
                {profile.extras.practiceAreas && profile.extras.practiceAreas.length > 0 && (
                  <div>
                    <div className="text-[14px] font-semibold text-[#6B6860]">
                      {LAWYER_UI_COPY.actsSectionsLabel}
                    </div>
                    <p className="text-[#0F172A]">{profile.extras.practiceAreas.join(", ")}</p>
                  </div>
                )}
              </div>
            </section>
          )}
        </>
      )}

      {/* How to choose a lawyer checklist */}
      <section className="rounded-[12px] border border-[#E7E4DD] bg-white p-4 sm:p-6">
        <h3 className="font-heading text-[20px] font-semibold text-[#1B1A17]">
          {LAWYER_UI_COPY.chooseTitle}
        </h3>
        <ul className="mt-3 space-y-2 text-[15px] text-[#475569]">
          {LAWYER_UI_COPY.chooseChecklist.map((item) => (
            <li key={item} className="flex items-start gap-2">
              <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-[#1F3A8A]" aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>

      <p className="text-[14px] text-[#6B6860]">{LAWYER_UI_COPY.footerNotice}</p>
    </div>
  );
}
