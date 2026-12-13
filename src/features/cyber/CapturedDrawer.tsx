"use client";

import React, { useState } from "react";
import { CheckCircle2, ChevronDown, Edit3, HelpCircle, SkipForward } from "lucide-react";
import type { CapturedAnswer } from "@/features/cyber/question-engine";

interface CapturedDrawerProps {
  answeredCount: number;
  totalCount: number;
  items: CapturedAnswer[];
  labels: {
    title: string;
    progress: string;
    empty: string;
    save: string;
  };
  onEditItem: (field: string, newValue: string) => void;
}

export default function CapturedDrawer({
  answeredCount,
  totalCount,
  items,
  labels,
  onEditItem,
}: CapturedDrawerProps) {
  const [open, setOpen] = useState(false);
  const [editingField, setEditingField] = useState<string | null>(null);
  const [editVal, setEditVal] = useState("");

  const pct = totalCount > 0 ? Math.min(100, Math.round((answeredCount / totalCount) * 100)) : 0;

  return (
    <section
      aria-label={labels.title}
      className="rounded-2xl bg-white p-4 shadow-[0_2px_10px_rgb(0,0,0,0.03)] ring-1 ring-slate-900/[0.06]"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex min-h-[44px] w-full items-center justify-between gap-3 text-left"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[16px] font-bold text-[#0F172A]">{labels.title}</span>
            <span className="rounded-full bg-[#E8EDF9] px-3 py-1 text-[13px] font-semibold text-[#1F3A8A]">
              {labels.progress}
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-[#1F3A8A] transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
        <ChevronDown
          className={`h-5 w-5 shrink-0 text-[#475569] transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="mt-3 border-t border-slate-100 pt-3">
          {items.length === 0 ? (
            <p className="text-[15px] text-[#475569]">{labels.empty}</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {items.map((item) => {
                const isEditing = editingField === item.field;
                const badge =
                  item.status === "answered"
                    ? { cls: "bg-emerald-50 text-emerald-800", text: "Answered", Icon: CheckCircle2 }
                    : item.status === "skipped"
                    ? { cls: "bg-slate-100 text-slate-700", text: "Skipped", Icon: SkipForward }
                    : { cls: "bg-amber-50 text-amber-900", text: "Not sure", Icon: HelpCircle };
                const BadgeIcon = badge.Icon;

                return (
                  <li key={item.field} className="py-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-semibold text-[#64748B]">{item.label}</p>
                        {isEditing ? (
                          <form
                            className="mt-1.5 flex items-center gap-2"
                            onSubmit={(e) => {
                              e.preventDefault();
                              onEditItem(item.field, editVal);
                              setEditingField(null);
                            }}
                          >
                            <input
                              type="text"
                              value={editVal}
                              onChange={(e) => setEditVal(e.target.value)}
                              className="min-h-[44px] flex-1 rounded-xl border border-slate-300 px-3 text-[16px] text-[#0F172A]"
                              autoFocus
                            />
                            <button
                              type="submit"
                              className="min-h-[44px] rounded-xl bg-[#1F3A8A] px-4 text-[15px] font-semibold text-white"
                            >
                              {labels.save}
                            </button>
                          </form>
                        ) : (
                          <p className="mt-0.5 break-words text-[16px] font-semibold text-[#0F172A]">
                            {item.value || "—"}
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold ${badge.cls}`}
                        >
                          <BadgeIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          {badge.text}
                        </span>
                        {!isEditing && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingField(item.field);
                              setEditVal(item.value);
                            }}
                            aria-label={`Change ${item.label}`}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#475569] hover:bg-slate-100 hover:text-[#0F172A]"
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
        </div>
      )}
    </section>
  );
}
