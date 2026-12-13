"use client";

import React from "react";
import { Edit3, Loader2, Mic, Pause, RotateCcw, Square, Volume2 } from "lucide-react";

interface CyberVoiceStageProps {
  orbListening: boolean;
  orbThinking: boolean;
  speakingNow: boolean;
  disabled: boolean;
  statusText: string;
  voiceInputLabel: string;
  liveCaption: string | null;
  youCanSayText: string;
  showTypeBox: boolean;
  typeLabel: string;
  hideTypeLabel: string;
  pauseLabel?: string;
  showPause?: boolean;
  onPause?: () => void;
  startOverLabel?: string;
  onStartOver?: () => void;
  onOrbClick: () => void;
  onToggleType: () => void;
}

const WAVE_BARS = [16, 28, 38, 24, 40, 30, 18];

export default function CyberVoiceStage({
  orbListening,
  orbThinking,
  speakingNow,
  disabled,
  statusText,
  voiceInputLabel,
  liveCaption,
  youCanSayText,
  showTypeBox,
  typeLabel,
  hideTypeLabel,
  pauseLabel,
  showPause,
  onPause,
  startOverLabel,
  onStartOver,
  onOrbClick,
  onToggleType,
}: CyberVoiceStageProps) {
  return (
    <section
      aria-label={voiceInputLabel}
      className="rounded-2xl bg-white p-6 text-center shadow-[0_2px_12px_rgb(0,0,0,0.04)] ring-1 ring-slate-900/[0.06]"
    >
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

        {/* Live waveform while listening */}
        {orbListening && (
          <div
            aria-hidden="true"
            data-testid="cyber-live-waveform"
            className="mt-4 flex h-10 items-center justify-center gap-1.5"
          >
            {WAVE_BARS.map((h, i) => (
              <span
                key={i}
                style={{ height: `${h}px`, animationDelay: `${i * 90}ms` }}
                className="w-1.5 rounded-full bg-[#B42318] motion-safe:animate-pulse"
              />
            ))}
          </div>
        )}

        <p className="mt-3 text-[18px] font-bold text-[#0F172A]" aria-live="polite">
          {statusText}
        </p>

        {liveCaption && (
          <p
            className="mt-3 max-w-lg rounded-xl bg-[#F8FAFC] px-4 py-3 text-[18px] leading-[1.5] text-[#0F172A] ring-1 ring-slate-900/[0.06]"
            aria-live="polite"
          >
            {liveCaption}
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={onToggleType}
            aria-expanded={showTypeBox}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#F8FAFC] px-4 py-2 text-[15px] font-semibold text-[#0F172A] ring-1 ring-slate-900/10 hover:bg-[#E8EDF9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
          >
            <Edit3 className="h-4 w-4" aria-hidden="true" />
            {showTypeBox ? hideTypeLabel : typeLabel}
          </button>
          {showPause && onPause && pauseLabel && (
            <button
              type="button"
              onClick={onPause}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#F8FAFC] px-4 py-2 text-[15px] font-semibold text-[#0F172A] ring-1 ring-slate-900/10 hover:bg-[#E8EDF9]"
            >
              <Pause className="h-4 w-4" aria-hidden="true" />
              {pauseLabel}
            </button>
          )}
          {onStartOver && startOverLabel && (
            <button
              type="button"
              onClick={onStartOver}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-white px-4 py-2 text-[15px] font-semibold text-[#475569] ring-1 ring-slate-900/10 hover:bg-slate-50"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              {startOverLabel}
            </button>
          )}
        </div>

        <p className="mt-3 text-[14px] text-[#475569]">{youCanSayText}</p>
      </div>
    </section>
  );
}
