"use client";

import React, { useRef, useState } from "react";
import { CalendarPlus, ChevronDown, Download, ExternalLink } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import ListboxPopover from "@/components/ui/ListboxPopover";
import {
  buildGoogleCalendarUrl,
  buildHearingIcs,
  buildOutlookCalendarUrl,
  isFutureHearingDate,
  parseHearingDateIso,
} from "@/lib/ics";

interface AddHearingToCalendarButtonProps {
  courtName: string;
  hearingDate: string;
  stage: string;
  cnr?: string;
  isDisposed?: boolean;
}

export default function AddHearingToCalendarButton({
  courtName,
  hearingDate,
  stage,
  cnr,
  isDisposed = false,
}: AddHearingToCalendarButtonProps) {
  const { t } = useLanguage();
  const [includeLast4, setIncludeLast4] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  if (isDisposed || !isFutureHearingDate(hearingDate)) {
    return null;
  }

  const eventInput = {
    courtName,
    hearingDate,
    stage,
    cnrLast4:
      includeLast4 && cnr && cnr !== "WITHHELD" ? cnr.slice(-4) : undefined,
    title: t("ics.title"),
    description: t("ics.description", { stage: stage || "-" }),
  };

  const googleUrl = buildGoogleCalendarUrl(eventInput);
  const outlookUrl = buildOutlookCalendarUrl(eventInput);

  const handleDownload = () => {
    const isoDate = parseHearingDateIso(hearingDate);
    if (!isoDate) return;
    const ics = buildHearingIcs(eventInput);
    if (!ics) return;

    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kyr-hearing-${isoDate}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setMenuOpen(false);
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((prev) => !prev)}
        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#FAFAF9] px-3.5 text-[13px] font-semibold text-[#1F3A8A] ring-1 ring-[#1F3A8A]/25 transition-colors hover:bg-[#E8EDF9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
      >
        <CalendarPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{t("caseStatus.addToCalendar")}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
            menuOpen ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      <ListboxPopover
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        triggerRef={triggerRef}
        label={t("caseStatus.addToCalendar")}
        closeLabel={t("dropdown.close")}
      >
        <div role="menu" aria-label={t("caseStatus.addToCalendar")} className="space-y-0.5">
          {googleUrl && (
            <a
              role="menuitem"
              href={googleUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMenuOpen(false)}
              className="flex min-h-[44px] items-center justify-between gap-2 rounded-[8px] px-3 text-[14px] font-medium text-[#0F172A] hover:bg-[#F3F1EB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] md:min-h-[40px]"
            >
              <span>{t("caseStatus.calendarGoogle")}</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#475569]" aria-hidden="true" />
            </a>
          )}
          {outlookUrl && (
            <a
              role="menuitem"
              href={outlookUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMenuOpen(false)}
              className="flex min-h-[44px] items-center justify-between gap-2 rounded-[8px] px-3 text-[14px] font-medium text-[#0F172A] hover:bg-[#F3F1EB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] md:min-h-[40px]"
            >
              <span>{t("caseStatus.calendarOutlook")}</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#475569]" aria-hidden="true" />
            </a>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={handleDownload}
            className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[8px] px-3 text-left text-[14px] font-medium text-[#0F172A] hover:bg-[#F3F1EB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] md:min-h-[40px]"
          >
            <span>{t("caseStatus.calendarDownloadIcs")}</span>
            <Download className="h-3.5 w-3.5 shrink-0 text-[#475569]" aria-hidden="true" />
          </button>
        </div>
      </ListboxPopover>

      {cnr && cnr !== "WITHHELD" && cnr.length >= 4 && (
        <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-[12px] text-[#475569]">
          <input
            type="checkbox"
            checked={includeLast4}
            onChange={(e) => setIncludeLast4(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-[#E7E4DD] accent-[#1F3A8A]"
          />
          <span>{t("caseStatus.includeCaseIdEnding")}</span>
        </label>
      )}
    </div>
  );
}
