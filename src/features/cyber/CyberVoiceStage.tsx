"use client";

import React from "react";
import { Edit3, Loader2, Mic, Square, Volume2 } from "lucide-react";

interface CyberVoiceStageProps {
  orbListening: boolean;
  orbThinking: boolean;
  speakingNow: boolean;
  disabled: boolean;
  statusText: string;
  liveCaption: string | null;
  youCanSayText: string;
  headphoneTip: string;
  showTypeBox: boolean;
  typeLabel: string;
  hideTypeLabel: string;
  onOrbClick: () => void;
  onToggleType: () => void;
}

export default function CyberVoiceStage({
  orbListening,
  orbThinking,
  speakingNow,
  disabled,
  statusText,
  liveCaption,
  youCanSayText,
  headphoneTip,
  showTypeBox,
  typeLabel,
  hideTypeLabel,
  onOrbClick,
  onToggleType,
}: CyberVoiceStageProps) {
  return (
    <section className="rounded-2xl bg-white p-5 text-center shadow-[0_2px_12px_rgb(0,0,0,0.04)] ring-1 ring-slate-900/[0.06]">
      <div className="flex flex-col items-center">
        <button
          type="button"
          onClick={onOrbClick}
          disabled={disabled}
          aria-pressed={orbListening}
          aria-label={statusText}
          className={`kyr-orb-size flex items-center justify-center rounded-full text-white shadow-lg transition-transform focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1F3A8A]/30 active:scale-95 disabled:opacity-60 ${
            orbListening
              ? "bg-[#B42318] motion-safe:animate-pulse"
              : speakingNow
              ? "bg-[#1F3A8A] motion-safe:animate-pulse"
              : "bg-[#1F3A8A] hover:bg-[#172D6B]"
          }`}
        >
          {orbThinking ? (
            <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />
          ) : speakingNow ? (
            <Volume2 className="h-8 w-8" aria-hidden="true" />
          ) : orbListening ? (
            <Square className="h-7 w-7" aria-hidden="true" />
          ) : (
            <Mic className="h-8 w-8" aria-hidden="true" />
          )}
        </button>

        <p className="mt-3 text-[16px] font-bold text-[#0F172A]" aria-live="polite">
          {statusText}
        </p>

        {liveCaption && (
          <p
            className="mt-2 max-w-md rounded-xl bg-[#F8FAFC] px-3.5 py-2 text-[14px] text-[#0F172A] ring-1 ring-slate-900/[0.05]"
            aria-live="polite"
          >
            {liveCaption}
          </p>
        )}

        <div className="mt-4">
          <button
            type="button"
            onClick={onToggleType}
            aria-expanded={showTypeBox}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#F8FAFC] px-4 py-2 text-[14px] font-semibold text-[#0F172A] ring-1 ring-slate-900/10 hover:bg-[#E8EDF9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
          >
            <Edit3 className="h-4 w-4" aria-hidden="true" />
            {showTypeBox ? hideTypeLabel : typeLabel}
          </button>
        </div>

        <p className="mt-3 text-[13px] text-[#475569]">{youCanSayText}</p>
        <p className="mt-1 text-[12px] text-[#64748B]">{headphoneTip}</p>
      </div>
    </section>
  );
}
