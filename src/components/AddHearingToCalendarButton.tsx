"use client";

import React, { useState } from "react";
import { CalendarPlus } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import {
  buildGoogleCalendarUrl,
  buildHearingIcs,
  isFutureHearingDate,
  parseHearingDateIso,
  pickCalendarAction,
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
  const [popupBlocked, setPopupBlocked] = useState(false);

  if (isDisposed || !isFutureHearingDate(hearingDate)) {
    return null;
  }

  const isoDate = parseHearingDateIso(hearingDate);
  if (!isoDate) {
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

  const downloadIcs = () => {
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
  };

  const openIcsBlobInSameTab = (ics: string) => {
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    window.location.href = url;
  };

  const handleMainClick = () => {
    setPopupBlocked(false);

    const action = pickCalendarAction({
      userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "",
      platform: typeof navigator !== "undefined" ? navigator.platform : "",
      maxTouchPoints:
        typeof navigator !== "undefined" ? navigator.maxTouchPoints : 0,
    });

    if (action === "ios-share") {
      const ics = buildHearingIcs(eventInput);
      if (!ics) return;

      try {
        const file = new File([ics], `kyr-hearing-${isoDate}.ics`, {
          type: "text/calendar",
        });
        if (
          typeof navigator !== "undefined" &&
          typeof navigator.canShare === "function" &&
          navigator.canShare({ files: [file] }) &&
          typeof navigator.share === "function"
        ) {
          void navigator
            .share({
              files: [file],
              title: eventInput.title,
            })
            .catch((err: unknown) => {
              const name =
                err && typeof err === "object" && "name" in err
                  ? String((err as { name?: unknown }).name)
                  : "";
              if (name === "AbortError") return;
              openIcsBlobInSameTab(ics);
            });
          return;
        }
      } catch {
        // Fall through to opening blob URL in same tab
      }

      openIcsBlobInSameTab(ics);
      return;
    }

    if (googleUrl) {
      const win = window.open(googleUrl, "_blank", "noopener,noreferrer");
      if (win) return;
      setPopupBlocked(true);
    }

    downloadIcs();
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={handleMainClick}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#FAFAF9] px-3.5 text-[13px] font-semibold text-[#1F3A8A] ring-1 ring-[#1F3A8A]/25 transition-colors hover:bg-[#E8EDF9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
        >
          <CalendarPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t("caseStatus.addToCalendar")}</span>
        </button>

        {cnr && cnr !== "WITHHELD" && cnr.length >= 4 && (
          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-[12px] text-[#475569]">
            <input
              type="checkbox"
              checked={includeLast4}
              onChange={(e) => setIncludeLast4(e.target.checked)}
              className="h-4 w-4 shrink-0 rounded border-[#E7E4DD] accent-[#1F3A8A]"
            />
            <span>{t("caseStatus.includeCaseIdEnding")}</span>
          </label>
        )}
      </div>

      {popupBlocked && (
        <p role="status" className="text-[12px] text-[#92400E]">
          {t("caseStatus.calendarPopupBlocked")}
        </p>
      )}
    </div>
  );
}
