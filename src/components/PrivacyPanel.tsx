"use client";

import React from "react";
import { Lock, Scale, ShieldCheck, Trash2 } from "lucide-react";

interface PrivacyPanelProps {
  onClearSession?: () => void;
}

export default function PrivacyPanel({ onClearSession }: PrivacyPanelProps) {
  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-white p-6 shadow-[0_2px_12px_rgb(0,0,0,0.03)] ring-1 ring-slate-900/[0.05]">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8EDF9] text-[#1F3A8A]">
            <ShieldCheck className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <div>
            <h2 className="text-[22px] font-bold tracking-tight text-[#0F172A]">
              Privacy and data handling
            </h2>
            <p className="text-[14px] text-[#475569]">
              Designed around the Digital Personal Data Protection (DPDP) Act,
              2023.
            </p>
          </div>
        </div>

        <div className="mt-5 divide-y divide-slate-100 text-[15px] leading-[1.6] text-[#475569]">
          <div className="flex gap-3 py-3.5 first:pt-0">
            <Lock
              className="mt-0.5 h-5 w-5 shrink-0 text-[#1F3A8A]"
              strokeWidth={1.75}
            />
            <div>
              <h3 className="font-semibold text-[#0F172A]">
                No permanent storage
              </h3>
              <p className="mt-0.5 text-[14px]">
                Audio recordings, voice transcripts, chat messages, and 16-digit
                CNR numbers are never saved to a database or user profile.
              </p>
            </div>
          </div>

          <div className="flex gap-3 py-3.5">
            <Trash2
              className="mt-0.5 h-5 w-5 shrink-0 text-[#1F3A8A]"
              strokeWidth={1.75}
            />
            <div>
              <h3 className="font-semibold text-[#0F172A]">
                Session-only memory
              </h3>
              <p className="mt-0.5 text-[14px]">
                Your recent chats stay only in your browser tab&apos;s memory.
                Closing the tab or clicking{" "}
                <span className="font-medium text-[#0F172A]">
                  Clear my data
                </span>{" "}
                wipes everything immediately.
              </p>
            </div>
          </div>
        </div>

        {onClearSession && (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClearSession}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[#FAFAF9] px-4 text-[14px] font-semibold text-[#0F172A] ring-1 ring-slate-900/10 transition-colors duration-150 hover:bg-[#FDECEA] hover:text-[#B42318] hover:ring-red-900/15"
            >
              <Trash2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>Clear current session data</span>
            </button>
          </div>
        )}
      </section>

      <section className="rounded-2xl bg-white p-6 shadow-[0_2px_12px_rgb(0,0,0,0.03)] ring-1 ring-slate-900/[0.05]">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8EDF9] text-[#1F3A8A]">
            <Scale className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <h2 className="text-[22px] font-bold tracking-tight text-[#0F172A]">
            About KYR (Know Your Right)
          </h2>
        </div>

        <div className="mt-4 space-y-3 text-[14px] leading-[1.6] text-[#475569]">
          <p>
            KYR provides plain-language legal information in Indian languages to
            help citizens understand their rights and next steps. It is an
            informational assistant and does not replace a qualified advocate or
            formal legal advice.
          </p>
          <p className="font-semibold text-[#0F172A]">Built by Kural Labs.</p>
          <p>
            Voice recognition and speech by Sarvam, legal explanations by
            Gemini, and case lookup powered by eCourtsIndia.
          </p>
        </div>
      </section>
    </div>
  );
}
