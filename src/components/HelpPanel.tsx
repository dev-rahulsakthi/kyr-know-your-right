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
      <section className="rounded-2xl bg-white p-6 shadow-[0_2px_12px_rgb(0,0,0,0.03)] ring-1 ring-slate-900/[0.05]">
        <h2 className="text-[22px] font-bold tracking-tight text-[#0F172A]">
          Free legal aid contacts
        </h2>

        <div className="mt-4 divide-y divide-slate-100">
          {HELPLINES.map((item) => (
            <div
              key={item.number}
              className="flex flex-col gap-3 py-4 first:pt-2 last:pb-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
            >
              <div className="min-w-0 flex-1">
                <h3 className="text-[16px] font-semibold text-[#0F172A]">
                  {item.name}
                </h3>
                <p className="mt-0.5 text-[14px] text-[#475569]">
                  {item.purpose}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <a
                  href={`tel:${item.number}`}
                  className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-full bg-[#1F3A8A] px-4 text-[14px] font-semibold text-white tabular-nums shadow-xs transition-colors duration-150 hover:bg-[#172D6B] sm:flex-none"
                >
                  <Phone
                    className="h-4 w-4 shrink-0"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>Call {item.number}</span>
                </a>

                <button
                  type="button"
                  onClick={() => void handleCopy(item.number)}
                  aria-label={`Copy ${item.name} number ${item.number}`}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full bg-[#FAFAF9] px-3.5 text-[14px] font-semibold text-[#475569] ring-1 ring-slate-900/10 transition-colors duration-150 hover:bg-[#E8EDF9] hover:text-[#1F3A8A]"
                >
                  <Copy className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  <span>Copy</span>
                </button>
              </div>
            </div>
          ))}
        </div>

        <p className="mt-4 border-t border-slate-100 pt-4 text-[14px] text-[#475569]">
          For unpaid wages or workplace disputes, visit your District Labour
          Commissioner office.
        </p>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[14px] text-[#475569]">
          <span className="tabular-nums">
            Numbers last checked: 29 November 2026
          </span>
          <a
            href="https://nalsa.gov.in"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-semibold text-[#1F3A8A] hover:underline"
          >
            <span>Official NALSA website</span>
            <ExternalLink
              className="h-4 w-4 shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </a>
        </div>
      </section>

      <section className="rounded-2xl bg-white p-6 shadow-[0_2px_12px_rgb(0,0,0,0.03)] ring-1 ring-slate-900/[0.05]">
        <h2 className="text-[22px] font-bold tracking-tight text-[#0F172A]">
          How to use KYR
        </h2>
        <ol className="mt-4 space-y-4 text-[16px] text-[#0F172A]">
          <li className="flex gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E8EDF9] text-[14px] font-bold text-[#1F3A8A] tabular-nums">
              1
            </span>
            <div>
              <strong className="block font-semibold text-[#0F172A]">
                Speak or type your problem
              </strong>
              <span className="text-[14px] text-[#475569]">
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
              <strong className="block font-semibold text-[#0F172A]">
                Understand your rights
              </strong>
              <span className="text-[14px] text-[#475569]">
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
              <strong className="block font-semibold text-[#0F172A]">
                Check case status or call free legal aid
              </strong>
              <span className="text-[14px] text-[#475569]">
                Look up a 16-character CNR in Case status, or call NALSA 15100
                for a free lawyer.
              </span>
            </div>
          </li>
        </ol>
      </section>
    </div>
  );
}
