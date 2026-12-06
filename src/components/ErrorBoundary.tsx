"use client";

import React from "react";
import { Phone, RotateCcw } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { VERIFIED_HELPLINES } from "@/lib/helplines";

interface ErrorBoundaryInnerProps {
  children: React.ReactNode;
  title: string;
  body: string;
  reloadLabel: string;
  helplineLabels: Record<string, string>;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class ErrorBoundaryInner extends React.Component<
  ErrorBoundaryInnerProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryInnerProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAFAF9] p-6 text-[#0F172A]">
        <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-900/10">
          <h1 className="text-[22px] font-bold text-[#0F172A]">
            {this.props.title}
          </h1>
          <p className="mt-2 text-[15px] text-[#475569]">{this.props.body}</p>

          <div className="mt-4 flex flex-wrap gap-2">
            {VERIFIED_HELPLINES.slice(0, 4).map((h) => (
              <a
                key={h.number}
                href={`tel:${h.number}`}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#FDECEA] px-3.5 text-[13px] font-semibold text-[#B42318]"
              >
                <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {this.props.helplineLabels[h.number]} {h.number}
                </span>
              </a>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              if (typeof window !== "undefined") {
                window.location.reload();
              }
            }}
            className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#1F3A8A] px-5 text-[14px] font-semibold text-white hover:bg-[#172D6B]"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>{this.props.reloadLabel}</span>
          </button>
        </div>
      </div>
    );
  }
}

export default function ErrorBoundary({
  children,
}: {
  children: React.ReactNode;
}) {
  const { t } = useLanguage();
  const helplineLabels: Record<string, string> = {};
  for (const h of VERIFIED_HELPLINES) {
    helplineLabels[h.number] = t(h.labelKey);
  }

  return (
    <ErrorBoundaryInner
      title={t("errors.ERROR_BOUNDARY_TITLE")}
      body={t("errors.ERROR_BOUNDARY_BODY")}
      reloadLabel={t("errors.RELOAD_PAGE")}
      helplineLabels={helplineLabels}
    >
      {children}
    </ErrorBoundaryInner>
  );
}
