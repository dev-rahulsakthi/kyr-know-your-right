"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, RefreshCw } from "lucide-react";
import ListboxPopover from "./ListboxPopover";
import type { DropdownOption } from "@/lib/search-match";
import { useLanguage } from "@/components/LanguageProvider";

export interface SelectProps {
  id?: string;
  value: string;
  options: readonly DropdownOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  disabled?: boolean;
  disabledHint?: string;
  invalid?: boolean;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  retryLabel?: string;
  triggerClassName?: string;
  compactLabel?: string;
  icon?: React.ReactNode;
  chevronClassName?: string;
  lang?: string;
}

const VIRTUAL_THRESHOLD = 150;
const ROW_HEIGHT_PX = 40;

export default function Select({
  id,
  value,
  options,
  onChange,
  placeholder,
  ariaLabel,
  ariaLabelledBy,
  disabled = false,
  disabledHint,
  invalid = false,
  loading = false,
  error = null,
  onRetry,
  retryLabel = "Retry",
  triggerClassName = "",
  compactLabel,
  icon,
  chevronClassName = "h-[18px] w-[18px]",
  lang,
}: SelectProps) {
  const { t } = useLanguage();
  const baseId = useId();
  const listboxId = `${baseId}-listbox`;
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const typeBufferRef = useRef("");
  const typeTimerRef = useRef<number | null>(null);
  const listScrollRef = useRef<HTMLDivElement | null>(null);

  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [scrollTop, setScrollTop] = useState(0);

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value]
  );

  const enabledIndices = useMemo(
    () =>
      options
        .map((o, idx) => (!o.disabled ? idx : -1))
        .filter((idx) => idx >= 0),
    [options]
  );

  const openMenu = () => {
    if (disabled) return;
    const selIdx = options.findIndex((o) => o.value === value && !o.disabled);
    setActiveIndex(selIdx >= 0 ? selIdx : enabledIndices[0] ?? -1);
    setOpen(true);
  };

  const closeMenu = (returnFocus = false) => {
    setOpen(false);
    if (returnFocus) {
      requestAnimationFrame(() => triggerRef.current?.focus());
    }
  };

  const commitIndex = (idx: number) => {
    const opt = options[idx];
    if (!opt || opt.disabled) return;
    onChange(opt.value);
    closeMenu(true);
  };

  const moveActive = (delta: number) => {
    if (enabledIndices.length === 0) return;
    const curPos = enabledIndices.indexOf(activeIndex);
    if (curPos < 0) {
      setActiveIndex(enabledIndices[0]);
      return;
    }
    const nextPos = Math.max(
      0,
      Math.min(enabledIndices.length - 1, curPos + delta)
    );
    setActiveIndex(enabledIndices[nextPos]);
  };

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const el = document.getElementById(`${baseId}-opt-${activeIndex}`);
    el?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex, baseId]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (!open) {
      if (
        e.key === "ArrowDown" ||
        e.key === "ArrowUp" ||
        e.key === "Enter" ||
        e.key === " "
      ) {
        e.preventDefault();
        openMenu();
        return;
      }
    } else {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        moveActive(1);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        moveActive(-1);
        return;
      }
      if (e.key === "Home") {
        e.preventDefault();
        if (enabledIndices.length > 0) setActiveIndex(enabledIndices[0]);
        return;
      }
      if (e.key === "End") {
        e.preventDefault();
        if (enabledIndices.length > 0) {
          setActiveIndex(enabledIndices[enabledIndices.length - 1]);
        }
        return;
      }
      if (e.key === "PageDown") {
        e.preventDefault();
        moveActive(8);
        return;
      }
      if (e.key === "PageUp") {
        e.preventDefault();
        moveActive(-8);
        return;
      }
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (activeIndex >= 0) commitIndex(activeIndex);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        closeMenu(true);
        return;
      }
      if (e.key === "Tab") {
        closeMenu(false);
        return;
      }
    }

    // Type-ahead (resets after 600ms)
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      typeBufferRef.current += e.key.toLowerCase();
      if (typeTimerRef.current) window.clearTimeout(typeTimerRef.current);
      typeTimerRef.current = window.setTimeout(() => {
        typeBufferRef.current = "";
      }, 600);

      const q = typeBufferRef.current;
      const matchIdx = options.findIndex(
        (o) => !o.disabled && o.label.toLowerCase().startsWith(q)
      );
      if (matchIdx >= 0) {
        if (open) {
          setActiveIndex(matchIdx);
        } else {
          onChange(options[matchIdx].value);
        }
      }
    }
  };

  const displayLabel = selectedOption?.label ?? placeholder ?? "";
  const isPlaceholder = !selectedOption && Boolean(placeholder);
  const useWindowing = options.length > VIRTUAL_THRESHOLD;
  const startIdx = useWindowing
    ? Math.max(0, Math.floor(scrollTop / ROW_HEIGHT_PX) - 4)
    : 0;
  const endIdx = useWindowing
    ? Math.min(options.length, startIdx + 16)
    : options.length;
  const visibleSlice = options.slice(startIdx, endIdx);

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={
          open && activeIndex >= 0 ? `${baseId}-opt-${activeIndex}` : undefined
        }
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-disabled={disabled || undefined}
        aria-invalid={invalid || undefined}
        aria-busy={loading || undefined}
        disabled={disabled}
        title={displayLabel}
        lang={lang}
        onClick={() => (open ? closeMenu(false) : openMenu())}
        onKeyDown={handleKeyDown}
        className={`inline-flex items-center justify-between gap-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${triggerClassName}`}
      >
        {icon && (
          <span className="shrink-0" aria-hidden="true">
            {icon}
          </span>
        )}
        {compactLabel ? (
          <>
            <span className="font-semibold md:hidden">{compactLabel}</span>
            <span
              className={`hidden min-w-0 flex-1 truncate md:inline ${
                isPlaceholder ? "text-[#6B6860]" : ""
              }`}
            >
              {displayLabel}
            </span>
          </>
        ) : (
          <span
            className={`min-w-0 flex-1 truncate ${
              isPlaceholder ? "text-[#6B6860]" : ""
            }`}
          >
            {displayLabel}
          </span>
        )}
        <ChevronDown
          className={`${chevronClassName} shrink-0 text-[#475569] transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </button>

      {disabled && disabledHint && (
        <p className="mt-1 text-[12px] text-[#6B6860]">{disabledHint}</p>
      )}

      <ListboxPopover
        open={open}
        onClose={() => closeMenu(true)}
        triggerRef={triggerRef}
        label={ariaLabel || placeholder || t("nav.selectLanguage")}
        closeLabel={t("dropdown.close")}
      >
        {loading ? (
          <div className="space-y-1.5 p-1" aria-busy="true">
            <div className="h-9 animate-pulse rounded-[8px] bg-[#F3F1EB]" />
            <div className="h-9 animate-pulse rounded-[8px] bg-[#F3F1EB]" />
            <p className="px-2 py-1 text-[13px] text-[#475569]">
              {t("dropdown.loading")}
            </p>
          </div>
        ) : error ? (
          <div className="space-y-2 p-2 text-[13px] text-[#B42318]">
            <p>{error}</p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#FDECEA] px-3 text-[13px] font-semibold text-[#B42318] md:min-h-[36px]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{retryLabel}</span>
              </button>
            )}
          </div>
        ) : options.length === 0 ? (
          <p className="p-3 text-[13px] text-[#475569]">
            {t("dropdown.noMatches")}
          </p>
        ) : (
          <div
            ref={listScrollRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel || placeholder}
            onScroll={(e) => {
              if (useWindowing) {
                setScrollTop((e.currentTarget as HTMLDivElement).scrollTop);
              }
            }}
            style={
              useWindowing
                ? { height: Math.min(280, options.length * ROW_HEIGHT_PX), overflowY: "auto" }
                : undefined
            }
          >
            {useWindowing && startIdx > 0 && (
              <div style={{ height: startIdx * ROW_HEIGHT_PX }} aria-hidden="true" />
            )}
            {visibleSlice.map((opt, offset) => {
              const idx = startIdx + offset;
              const selected = opt.value === value;
              const active = idx === activeIndex;
              const prevGroup = idx > 0 ? options[idx - 1]?.group : undefined;
              const showGroup = opt.group && opt.group !== prevGroup;

              return (
                <React.Fragment key={`${opt.value}-${idx}`}>
                  {showGroup && (
                    <div className="px-3 pt-2 pb-1 text-[11px] font-semibold text-[#6B6860]">
                      {opt.group}
                    </div>
                  )}
                  <div
                    id={`${baseId}-opt-${idx}`}
                    role="option"
                    aria-selected={selected}
                    aria-disabled={opt.disabled || undefined}
                    onMouseEnter={() => {
                      if (!opt.disabled) setActiveIndex(idx);
                    }}
                    onClick={() => {
                      if (!opt.disabled) commitIndex(idx);
                    }}
                    className={`indic-reading flex min-h-[44px] cursor-pointer items-center justify-between gap-2 rounded-[8px] px-3 text-[16px] md:min-h-[40px] md:text-[15px] ${
                      opt.disabled
                        ? "cursor-not-allowed opacity-50"
                        : active
                        ? "border-l-[3px] border-l-[#1F3A8A] bg-[#E8EDF9] pl-[9px]"
                        : "hover:bg-[#F3F1EB]"
                    } ${selected ? "font-semibold text-[#1F3A8A]" : "text-[#0F172A]"}`}
                  >
                    <span className="min-w-0 flex-1 truncate">{opt.label}</span>
                    {opt.hint && (
                      <span className="shrink-0 text-[12px] font-normal text-[#6B6860]">
                        {opt.hint}
                      </span>
                    )}
                    {selected && (
                      <Check
                        className="h-4 w-4 shrink-0 text-[#1F3A8A]"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    )}
                  </div>
                </React.Fragment>
              );
            })}
            {useWindowing && endIdx < options.length && (
              <div
                style={{ height: (options.length - endIdx) * ROW_HEIGHT_PX }}
                aria-hidden="true"
              />
            )}
          </div>
        )}
      </ListboxPopover>
    </>
  );
}
