"use client";

import React, { useState } from "react";
import { Scale, ExternalLink, Phone, AlertTriangle, CheckCircle2, Download, Plus, Check } from "lucide-react";
import { LAWYER_UI_COPY } from "@/lib/i18n/lawyer-copy";
import type { LawyerChatBotReply } from "./lawyer-flow";
import type { LawyerResultItem } from "@/lib/lawyers";

interface LawyerChatCardsProps {
  reply: LawyerChatBotReply;
  onQuickReply: (text: string) => void;
}

function FreeLegalAidCard() {
  return (
    <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5 text-sm text-emerald-950">
      <div className="flex items-center gap-2 font-semibold text-emerald-900">
        <Scale className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{LAWYER_UI_COPY.freeHelpTitle}</span>
      </div>
      <p className="mt-1 text-xs text-emerald-900/90">{LAWYER_UI_COPY.freeHelpSubtitle}</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <a
          href="tel:15100"
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800"
        >
          <Phone className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{LAWYER_UI_COPY.nalsaLabel}</span>
        </a>
        <a
          href={LAWYER_UI_COPY.nalsaUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-900 hover:bg-emerald-100"
        >
          <span>{LAWYER_UI_COPY.nalsaSiteLabel}</span>
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
        <a
          href={LAWYER_UI_COPY.teleLawUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-900 hover:bg-emerald-100"
        >
          <span>{LAWYER_UI_COPY.teleLawLabel}</span>
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
      </div>
      <p className="mt-2 text-xs text-emerald-900/80">{LAWYER_UI_COPY.dlsaHint}</p>
    </div>
  );
}

export function LawyerChatCards({ reply, onQuickReply }: LawyerChatCardsProps) {
  const [savedLawyers, setSavedLawyers] = useState<LawyerResultItem[]>([]);

  const toggleSavedLawyer = (lawyer: LawyerResultItem) => {
    setSavedLawyers((prev) => {
      const exists = prev.some((item) => item.name === lawyer.name);
      return exists ? prev.filter((item) => item.name !== lawyer.name) : [...prev, lawyer];
    });
  };

  const handleDownloadMeetingSummary = () => {
    const base = reply.meetingSummary || "";
    const savedSection =
      savedLawyers.length > 0
        ? `\n\nSelected directory profiles (added by you):\n${savedLawyers
            .map((l) => `- ${l.name}${l.court ? ` (${l.court})` : ""} — ${l.profileUrl}`)
            .join("\n")}`
        : "";
    const content = `${base}${savedSection}\n\n${LAWYER_UI_COPY.footerNotice}\n`;
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "kyr-lawyer-meeting-prep.txt";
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
            className="rounded-full border border-[var(--border)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--ink)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
          >
            {chip}
          </button>
        ))}
        {reply.allowSkip && (
          <>
            <button
              type="button"
              onClick={() => onQuickReply(LAWYER_UI_COPY.skipLabel)}
              className="rounded-full border border-dashed border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs text-[var(--muted)] hover:text-[var(--ink)]"
            >
              {LAWYER_UI_COPY.skipLabel}
            </button>
            <button
              type="button"
              onClick={() => onQuickReply(LAWYER_UI_COPY.dontKnowLabel)}
              className="rounded-full border border-dashed border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs text-[var(--muted)] hover:text-[var(--ink)]"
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
      <div className="mt-3 space-y-3">
        <FreeLegalAidCard />
        {reply.meetingSummary && (
          <div className="rounded-xl border border-[var(--border)] bg-white p-3.5 text-xs text-[var(--ink)]">
            <div className="font-semibold text-sm">{LAWYER_UI_COPY.meetingTitle}</div>
            <pre className="mt-2 whitespace-pre-wrap font-sans leading-relaxed text-[var(--muted)]">
              {reply.meetingSummary}
            </pre>
            <button
              type="button"
              onClick={handleDownloadMeetingSummary}
              className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--accent-soft)]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{LAWYER_UI_COPY.downloadSummaryLabel}</span>
            </button>
          </div>
        )}
        <p className="text-[11px] text-[var(--muted)]">{LAWYER_UI_COPY.footerNotice}</p>
      </div>
    );
  }

  const search = reply.searchResult;
  const lawyers = search?.lawyers || [];
  const isApiMode = search?.mode === "api" && !reply.privateMode;

  return (
    <div className="mt-3 space-y-3">
      <div className="rounded-xl border border-amber-200 bg-amber-50/90 p-3 text-xs text-amber-950">
        <div className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <p className="leading-relaxed">{LAWYER_UI_COPY.disclaimer}</p>
        </div>
      </div>

      {search && (
        <div className="rounded-xl border border-[var(--border)] bg-white p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-[var(--ink)]">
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
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-95"
            >
              <span>{LAWYER_UI_COPY.openDirectoryLabel}</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
          {search.error && (
            <p className="mt-2 text-xs text-[var(--muted)]">{search.error}</p>
          )}
        </div>
      )}

      {lawyers.length > 0 && (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {lawyers.map((lawyer) => {
            const isSaved = savedLawyers.some((s) => s.name === lawyer.name);
            return (
              <div
                key={lawyer.name}
                className="flex flex-col justify-between rounded-xl border border-[var(--border)] bg-white p-3 text-xs"
              >
                <div>
                  <div className="text-sm font-semibold text-[var(--ink)]">{lawyer.name}</div>
                  <div className="mt-1 space-y-0.5 text-[var(--muted)]">
                    {(lawyer.court || lawyer.stateCode) && (
                      <div>{[lawyer.court, lawyer.stateCode].filter(Boolean).join(" · ")}</div>
                    )}
                    {typeof lawyer.caseCount === "number" && (
                      <div>
                        {lawyer.caseCount} {LAWYER_UI_COPY.casesLabel}
                      </div>
                    )}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <a
                    href={lawyer.profileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)]"
                  >
                    <span>{LAWYER_UI_COPY.viewProfileLabel}</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                  <button
                    type="button"
                    onClick={() => toggleSavedLawyer(lawyer)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      isSaved
                        ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                        : "border-[var(--border)] bg-white text-[var(--muted)] hover:text-[var(--ink)]"
                    }`}
                  >
                    {isSaved ? (
                      <>
                        <Check className="h-3 w-3" aria-hidden="true" />
                        <span>{LAWYER_UI_COPY.addedToSummaryLabel}</span>
                      </>
                    ) : (
                      <>
                        <Plus className="h-3 w-3" aria-hidden="true" />
                        <span>{LAWYER_UI_COPY.addToSummaryLabel}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="rounded-xl border border-[var(--border)] bg-white p-3.5 text-xs">
        <div className="font-semibold text-sm text-[var(--ink)]">{LAWYER_UI_COPY.chooseTitle}</div>
        <ul className="mt-2 space-y-1.5 text-[var(--muted)]">
          {LAWYER_UI_COPY.chooseChecklist.map((item) => (
            <li key={item} className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      {reply.meetingSummary && (
        <div className="rounded-xl border border-[var(--border)] bg-white p-3.5 text-xs text-[var(--ink)]">
          <div className="font-semibold text-sm">{LAWYER_UI_COPY.meetingTitle}</div>
          <pre className="mt-2 whitespace-pre-wrap font-sans leading-relaxed text-[var(--muted)]">
            {reply.meetingSummary}
          </pre>
          <button
            type="button"
            onClick={handleDownloadMeetingSummary}
            className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--accent-soft)]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{LAWYER_UI_COPY.downloadSummaryLabel}</span>
          </button>
        </div>
      )}

      <FreeLegalAidCard />

      <p className="text-[11px] text-[var(--muted)]">{LAWYER_UI_COPY.footerNotice}</p>
    </div>
  );
}
