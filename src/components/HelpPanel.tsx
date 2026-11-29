"use client";

import React from "react";
import { Copy, ExternalLink, Phone } from "lucide-react";

interface HelpPanelProps {
  onCopyNumber?: (number: string) => void;
}

const HELPLINES = [
  {
    name: "NALSA free legal aid",
    number: "15100",
    purpose:
      "24x7 toll-free legal aid and free lawyer support for women, workers, SC/ST, and eligible citizens.",
  },
  {
    name: "Emergency and police",
    number: "112",
    purpose: "Immediate police, fire, or medical emergency response.",
  },
  {
    name: "Women helpline",
    number: "181",
    purpose: "24x7 support for women facing domestic violence or distress.",
  },
  {
    name: "Child helpline",
    number: "1098",
    purpose: "Emergency help and protection for children in danger or abuse.",
  },
  {
    name: "National consumer helpline",
    number: "1915",
    purpose: "Report defective goods, unfair charges, or refund delays.",
  },
];

export default function HelpPanel({ onCopyNumber }: HelpPanelProps) {
  const handleCopy = async (num: string) => {
    try {
      await navigator.clipboard.writeText(num);
      onCopyNumber?.(num);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-[12px] border border-[#E7E4DD] bg-white p-6">
        <h2 className="font-heading text-[24px] font-semibold leading-snug text-[#1B1A17]">
          Free legal aid contacts
        </h2>

        <div className="mt-4 divide-y divide-[#E7E4DD]">
          {HELPLINES.map((item) => (
            <div
              key={item.number}
              className="flex flex-col gap-3 py-4 first:pt-2 last:pb-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
            >
              <div className="min-w-0 flex-1">
                <h3 className="text-[16px] font-semibold text-[#1B1A17]">
                  {item.name}
                </h3>
                <p className="mt-0.5 text-[14px] text-[#6B6860]">
                  {item.purpose}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <a
                  href={`tel:${item.number}`}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-[8px] bg-[#1F3A8A] px-4 text-[14px] font-semibold text-white tabular-nums transition-colors duration-150 hover:bg-[#172D6B] active:bg-[#132559] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] focus-visible:ring-offset-2 sm:flex-none"
                >
                  <Phone
                    className="h-5 w-5 shrink-0"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>Call {item.number}</span>
                </a>

                <button
                  type="button"
                  onClick={() => void handleCopy(item.number)}
                  aria-label={`Copy ${item.name} number ${item.number}`}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[8px] border border-[#E7E4DD] bg-white px-3 text-[14px] font-semibold text-[#6B6860] transition-colors duration-150 hover:bg-[#FBFAF7] hover:text-[#1B1A17] active:bg-[#E7E4DD]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] focus-visible:ring-offset-2"
                >
                  <Copy className="h-5 w-5 shrink-0" strokeWidth={1.75} />
                  <span>Copy</span>
                </button>
              </div>
            </div>
          ))}
        </div>

        <p className="mt-4 border-t border-[#E7E4DD] pt-4 text-[14px] text-[#6B6860]">
          For unpaid wages or workplace disputes, visit your District Labour
          Commissioner office.
        </p>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[14px] text-[#6B6860]">
          <span className="tabular-nums">
            Numbers last checked: 29 November 2026
          </span>
          <a
            href="https://nalsa.gov.in"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-semibold text-[#1F3A8A] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] focus-visible:ring-offset-2 rounded-[8px]"
          >
            <span>Official NALSA website</span>
            <ExternalLink
              className="h-5 w-5 shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </a>
        </div>
      </section>

      <section className="rounded-[12px] border border-[#E7E4DD] bg-white p-6">
        <h2 className="font-heading text-[24px] font-semibold leading-snug text-[#1B1A17]">
          How to use KYR
        </h2>
        <ol className="mt-4 space-y-4 text-[16px] text-[#1B1A17]">
          <li className="flex gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E8EDF9] text-[14px] font-bold text-[#1F3A8A] tabular-nums">
              1
            </span>
            <div>
              <strong className="block font-semibold text-[#1B1A17]">
                Speak or type your problem
              </strong>
              <span className="text-[14px] text-[#6B6860]">
                Choose your language, tap the microphone for up to 29 seconds,
                or type your question.
              </span>
            </div>
          </li>
          <li className="flex gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E8EDF9] text-[14px] font-bold text-[#1F3A8A] tabular-nums">
              2
            </span>
            <div>
              <strong className="block font-semibold text-[#1B1A17]">
                Understand your rights
              </strong>
              <span className="text-[14px] text-[#6B6860]">
                Read or listen to plain-language legal information, next steps,
                and cited sources.
              </span>
            </div>
          </li>
          <li className="flex gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E8EDF9] text-[14px] font-bold text-[#1F3A8A] tabular-nums">
              3
            </span>
            <div>
              <strong className="block font-semibold text-[#1B1A17]">
                Check case status or call free legal aid
              </strong>
              <span className="text-[14px] text-[#6B6860]">
                Look up a 16-character CNR in Case status, or call NALSA 15100
                for a free lawyer.
              </span>
            </div>
          </li>
        </ol>
      </section>

      <section
        id="about-and-privacy"
        className="rounded-[12px] border border-[#E7E4DD] bg-white p-6"
      >
        <h2 className="font-heading text-[24px] font-semibold leading-snug text-[#1B1A17]">
          About and privacy
        </h2>
        <div className="mt-3 space-y-2 text-[14px] text-[#6B6860]">
          <p>
            No audio, transcripts or CNR numbers are stored. Session data lives
            in memory only and is aligned with the DPDP Act 2023.
          </p>
          <p className="font-medium text-[#1B1A17]">Built by Nellai Habitants.</p>
          <p>Voice by Sarvam, answers by Gemini, case data by eCourtsIndia.</p>
        </div>
      </section>
    </div>
  );
}
