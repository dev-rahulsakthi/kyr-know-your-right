"use client";

import React from "react";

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

export default function HelpPanel() {
  return (
    <div className="space-y-6">
      <section className="rounded-[16px] border border-[#E7E4DD] bg-white p-6">
        <h2 className="font-heading text-2xl font-semibold text-[#1B1A17]">
          Free legal aid contacts
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E7E4DD] text-[#6B6860]">
                <th className="py-2.5 pr-4 font-semibold">Name</th>
                <th className="py-2.5 pr-4 font-semibold">Number</th>
                <th className="py-2.5 font-semibold">What it is for</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E4DD]">
              {HELPLINES.map((item) => (
                <tr key={item.number}>
                  <td className="py-3 pr-4 font-semibold text-[#1B1A17]">
                    {item.name}
                  </td>
                  <td className="py-3 pr-4 whitespace-nowrap">
                    <a
                      href={`tel:${item.number}`}
                      className="inline-block rounded-[8px] bg-[#E8EDF9] px-2.5 py-1 font-mono text-sm font-bold text-[#1F3A8A] hover:underline focus:outline-none focus:ring-2 focus:ring-[#1F3A8A]"
                    >
                      {item.number}
                    </a>
                  </td>
                  <td className="py-3 text-[#6B6860]">{item.purpose}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-sm text-[#6B6860]">
          Labour disputes: visit your District Labour Commissioner office or{" "}
          <span className="font-mono text-xs">samadhan.labour.gov.in</span>.
        </p>
      </section>

      <section className="rounded-[16px] border border-[#E7E4DD] bg-white p-6">
        <h2 className="font-heading text-xl font-semibold text-[#1B1A17]">
          How to use KYR
        </h2>
        <ol className="mt-4 space-y-4 text-base text-[#1B1A17]">
          <li className="flex gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E8EDF9] text-sm font-bold text-[#1F3A8A]">
              1
            </span>
            <div>
              <strong className="block font-semibold text-[#1B1A17]">
                Speak or type your problem
              </strong>
              <span className="text-sm text-[#6B6860]">
                Pick Hindi, Marathi, Tamil, Bengali, or English in the composer,
                tap the microphone (up to 29 seconds), or type your question.
              </span>
            </div>
          </li>
          <li className="flex gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E8EDF9] text-sm font-bold text-[#1F3A8A]">
              2
            </span>
            <div>
              <strong className="block font-semibold text-[#1B1A17]">
                Understand your rights
              </strong>
              <span className="text-sm text-[#6B6860]">
                Read or listen to plain-language legal information, next steps,
                and cited sources.
              </span>
            </div>
          </li>
          <li className="flex gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E8EDF9] text-sm font-bold text-[#1F3A8A]">
              3
            </span>
            <div>
              <strong className="block font-semibold text-[#1B1A17]">
                Check case status or call free legal aid
              </strong>
              <span className="text-sm text-[#6B6860]">
                Use Case status to look up a 16-character CNR, or call NALSA
                15100 for a free lawyer.
              </span>
            </div>
          </li>
        </ol>
      </section>
    </div>
  );
}
