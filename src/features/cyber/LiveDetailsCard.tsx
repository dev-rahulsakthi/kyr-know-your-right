"use client";

import React, { useState } from "react";
import { AlertCircle, CheckCircle2, ChevronDown, CircleDashed, Edit3 } from "lucide-react";
import type { CyberCaseDraft } from "@/features/cyber/types";
import type { CyberEditableVoiceField } from "@/lib/cyber/builders";
import { formatInr } from "@/lib/cyber/builders";
import { formatUtrGrouped, maskAccountLast4 } from "@/lib/spoken-numbers";

interface LiveDetailsCardProps {
  draft: CyberCaseDraft | null;
  labels: {
    title: string;
    progress: string;
    heard: string;
    missing: string;
    check: string;
    tapToEdit: string;
    save: string;
    emptyValue: string;
    fraudTypeLabel: string;
    rows: {
      fraudType: string;
      amount: string;
      dateTime: string;
      bankApp: string;
      utr: string;
      scammerUpi: string;
      scammerContact: string;
    };
    hints?: {
      utr?: string;
      scammerUpi?: string;
    };
  };
  onEditField: (field: CyberEditableVoiceField, value: string) => void;
}

export default function LiveDetailsCard({
  draft,
  labels,
  onEditField,
}: LiveDetailsCardProps) {
  const [editingKey, setEditingKey] = useState<CyberEditableVoiceField | null>(null);
  const [editingVal, setEditingVal] = useState("");
  const [manualExpand, setManualExpand] = useState(false);

  const primaryTx = draft?.transactions[0];
  const rawUtr = draft?.transactions.find((t) => t.utr)?.utr || "";
  const formattedUtr = rawUtr ? formatUtrGrouped(rawUtr) : "";
  const rawBank = primaryTx?.fromBankOrApp || "";
  const last4 = primaryTx?.fromAccountLast4
    ? maskAccountLast4(primaryTx.fromAccountLast4)
    : "";
  const contact = [
    ...(draft?.suspect.phones || []),
    ...(draft?.suspect.websites || []),
    ...(draft?.suspect.appNames || []),
  ]
    .filter(Boolean)
    .join(", ");

  const rows: Array<{
    key: CyberEditableVoiceField | "fraudType";
    label: string;
    value: string;
    status: "heard" | "missing" | "check";
    editable: boolean;
  }> = [
    {
      key: "fraudType",
      label: labels.rows.fraudType,
      value: draft ? labels.fraudTypeLabel : "",
      status: draft ? (draft.fraudType === "other" ? "check" : "heard") : "missing",
      editable: false,
    },
    {
      key: "amount",
      label: labels.rows.amount,
      value: draft && draft.totalAmountInr !== null ? formatInr(draft.totalAmountInr) : "",
      status: draft && draft.totalAmountInr !== null ? "heard" : "missing",
      editable: true,
    },
    {
      key: "incidentDate",
      label: labels.rows.dateTime,
      value: draft ? [draft.incidentDate, draft.incidentTime].filter(Boolean).join(" ") : "",
      status: draft?.incidentDate ? "heard" : "missing",
      editable: true,
    },
    {
      key: "fromBankOrApp",
      label: labels.rows.bankApp,
      value: [rawBank, last4].filter(Boolean).join(" · "),
      status: rawBank ? "heard" : "missing",
      editable: true,
    },
    {
      key: "utr",
      label: labels.rows.utr,
      value: formattedUtr,
      status: rawUtr
        ? primaryTx?.needsCheck || rawUtr.replace(/\D/g, "").length !== 12
          ? "check"
          : "heard"
        : "missing",
      editable: true,
    },
    {
      key: "upi",
      label: labels.rows.scammerUpi,
      value: draft?.suspect.upiIds.join(", ") || "",
      status: draft && draft.suspect.upiIds.length > 0 ? "heard" : "missing",
      editable: true,
    },
    {
      key: "phone",
      label: labels.rows.scammerContact,
      value: contact,
      status: contact ? "heard" : "missing",
      editable: true,
    },
  ];

  const filled = rows.filter((r) => r.status !== "missing").length;
  const progressText = labels.progress
    .replace("{filled}", String(filled))
    .replace("{total}", String(rows.length));
  const expanded = filled > 0 || manualExpand;

  return (
    <aside
      aria-label={labels.title}
      className="rounded-2xl bg-white p-5 shadow-[0_2px_12px_rgb(0,0,0,0.04)] ring-1 ring-slate-900/[0.06]"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[18px] font-bold text-[#0F172A]">{labels.title}</h3>
        <button
          type="button"
          onClick={() => setManualExpand((v) => !v)}
          aria-expanded={expanded}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#E8EDF9] px-3 py-1 text-[12px] font-semibold text-[#1F3A8A]"
          aria-live="polite"
        >
          <span>{progressText}</span>
          {filled === 0 && (
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${expanded ? "rotate-180" : ""}`}
              aria-hidden="true"
            />
          )}
        </button>
      </div>

      {expanded && (
        <ul className="mt-3 divide-y divide-slate-200/80" aria-live="polite">
        {rows.map((row) => {
          const isEditing = editingKey === row.key;
          const badgeCls =
            row.status === "heard"
              ? "bg-emerald-50 text-emerald-800"
              : row.status === "check"
              ? "bg-amber-50 text-amber-900"
              : "bg-slate-100 text-slate-600";
          const statusText = labels[row.status];
          const hint =
            row.key === "utr"
              ? labels.hints?.utr
              : row.key === "upi"
              ? labels.hints?.scammerUpi
              : undefined;

          return (
            <li key={row.key} className="py-2.5 motion-safe:transition-colors">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-semibold text-[#64748B]">{row.label}</p>
                  {hint && <p className="text-[11px] text-[#64748B]">{hint}</p>}
                  {isEditing ? (
                    <form
                      className="mt-1 flex items-center gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (row.key !== "fraudType") onEditField(row.key, editingVal);
                        setEditingKey(null);
                      }}
                    >
                      <input
                        type="text"
                        className="min-h-[40px] flex-1 rounded-lg border border-slate-300 px-2.5 text-[16px] text-[#0F172A]"
                        value={editingVal}
                        onChange={(e) => setEditingVal(e.target.value)}
                        autoFocus
                      />
                      <button
                        type="submit"
                        className="min-h-[44px] rounded-lg bg-[#1F3A8A] px-3 text-[14px] font-semibold text-white"
                      >
                        {labels.save}
                      </button>
                    </form>
                  ) : row.value ? (
                    <p className="mt-0.5 break-words text-[15px] font-semibold text-[#0F172A]">
                      {row.value}
                    </p>
                  ) : (
                    <p className="mt-0.5 text-[14px] italic text-[#64748B]">
                      {labels.emptyValue}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${badgeCls}`}
                  >
                    {row.status === "heard" ? (
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : row.status === "check" ? (
                      <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <CircleDashed className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {statusText}
                  </span>

                  {row.editable && draft && !isEditing && (
                    <button
                      type="button"
                      className="kyr-tap-44 inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#475569] hover:bg-slate-100 hover:text-[#0F172A]"
                      aria-label={`${labels.tapToEdit}: ${row.label}`}
                      title={labels.tapToEdit}
                      onClick={() => {
                        setEditingKey(row.key as CyberEditableVoiceField);
                        setEditingVal(row.value);
                      }}
                    >
                      <Edit3 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
        </ul>
      )}
    </aside>
  );
}
