"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, RefreshCw, Search, X } from "lucide-react";
import ListboxPopover from "./ListboxPopover";
import {
  filterAndRankOptions,
  type DropdownOption,
} from "@/lib/search-match";
import { useLanguage } from "@/components/LanguageProvider";

export interface ComboboxProps {
  id?: string;
  value: string;
  options: readonly DropdownOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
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
  lang?: string;
}

const VIRTUAL_THRESHOLD = 150;
const ROW_HEIGHT_PX = 40;

function HighlightedLabel({
  label,
  start,
  end,
}: {
  label: string;
  start: number;
  end: number;
}) {
  if (start < 0 || end <= start || end > label.length) {
    return <>{label}</>;
  }
  return (
    <>
      {label.slice(0, start)}
      <mark className="rounded bg-[#E8EDF9] px-0.5 text-[#0F172A]">
        {label.slice(start, end)}
      </mark>
      {label.slice(end)}
    </>
  );
}

export default function Combobox({
  id,
  value,
  options,
  onChange,
  placeholder,
  searchPlaceholder,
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
  lang,
}: ComboboxProps) {
  const { t } = useLanguage();
  const baseId = useId();
  const listboxId = `${baseId}-listbox`;
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [scrollTop, setScrollTop] = useState(0);

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value]
  );

  const matches = useMemo(
    () => filterAndRankOptions(options, query),
    [options, query]
  );

  const openMenu = () => {
    if (disabled) return;
    setQuery("");
    setScrollTop(0);
    const selIdx = options.findIndex((o) => o.value === value && !o.disabled);
    setActiveIndex(selIdx >= 0 ? selIdx : 0);
    setOpen(true);
  };

  const closeMenu = (returnFocus = false) => {
    setOpen(false);
    setQuery("");
    if (returnFocus) {
      requestAnimationFrame(() => triggerRef.current?.focus());
    }
  };

  const commitMatchIndex = (idx: number) => {
    const match = matches[idx];
    if (!match || match.option.disabled) return;
    onChange(match.option.value);
    closeMenu(true);
  };

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  useEffect(() => {
    setActiveIndex(matches.length > 0 ? 0 : -1);
    setScrollTop(0);
  }, [query, matches.length]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const el = document.getElementById(`${baseId}-copt-${activeIndex}`);
    el?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex, baseId]);

  const moveActive = (delta: number) => {
    if (matches.length === 0) return;
    setActiveIndex((prev) => {
      const next = prev < 0 ? 0 : prev + delta;
      return Math.max(0, Math.min(matches.length - 1, next));
    });
  };

  const handleNavigationKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      moveActive(1);
      return true;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      moveActive(-1);
      return true;
    }
    if (e.key === "Home") {
      e.preventDefault();
      if (matches.length > 0) setActiveIndex(0);
      return true;
    }
    if (e.key === "End") {
      e.preventDefault();
      if (matches.length > 0) setActiveIndex(matches.length - 1);
      return true;
    }
    if (e.key === "PageDown") {
      e.preventDefault();
      moveActive(8);
      return true;
    }
    if (e.key === "PageUp") {
      e.preventDefault();
      moveActive(-8);
      return true;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (activeIndex >= 0) commitMatchIndex(activeIndex);
      return true;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      closeMenu(true);
      return true;
    }
    if (e.key === "Tab") {
      closeMenu(false);
      return false;
    }
    return false;
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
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
      }
      return;
    }
    handleNavigationKey(e);
  };

  const displayLabel = selectedOption?.label ?? placeholder ?? "";
  const isPlaceholder = !selectedOption && Boolean(placeholder);
  const useWindowing = matches.length > VIRTUAL_THRESHOLD;
  const startIdx = useWindowing
    ? Math.max(0, Math.floor(scrollTop / ROW_HEIGHT_PX) - 4)
    : 0;
  const endIdx = useWindowing
    ? Math.min(matches.length, startIdx + 16)
    : matches.length;
  const visibleSlice = matches.slice(startIdx, endIdx);

  const searchHeader = (
    <div className="relative flex items-center">
      <Search
        className="pointer-events-none absolute left-3 h-4 w-4 text-[#6B6860]"
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <input
        ref={inputRef}
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => handleNavigationKey(e)}
        placeholder={searchPlaceholder || t("dropdown.searchPlaceholder")}
        aria-label={searchPlaceholder || t("dropdown.searchPlaceholder")}
        aria-controls={listboxId}
        aria-activedescendant={
          activeIndex >= 0 ? `${baseId}-copt-${activeIndex}` : undefined
        }
        className="min-h-[40px] w-full rounded-[8px] border border-[#E7E4DD] bg-[#FAFAF9] py-1.5 pr-9 pl-9 text-[16px] text-[#0F172A] placeholder:text-[#6B6860] focus:border-[#1F3A8A] focus:bg-white focus:outline-none md:text-[14px]"
      />
      {query && (
        <button
          type="button"
          onClick={() => {
            setQuery("");
            inputRef.current?.focus();
          }}
          aria-label={t("dropdown.clearSearch")}
          className="absolute right-1 flex h-10 w-10 items-center justify-center rounded-full text-[#475569] hover:bg-[#E7E4DD]/60 sm:right-1.5 sm:h-8 sm:w-8"
        >
          <X className="h-4 w-4" strokeWidth={1.75} />
        </button>
      )}
    </div>
  );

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
          open && activeIndex >= 0 ? `${baseId}-copt-${activeIndex}` : undefined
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
        onKeyDown={handleTriggerKeyDown}
        className={`inline-flex items-center justify-between gap-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${triggerClassName}`}
      >
        <span
          className={`min-w-0 flex-1 truncate ${
            isPlaceholder ? "text-[#6B6860]" : ""
          }`}
        >
          {displayLabel}
        </span>
        <ChevronDown
          className={`h-[18px] w-[18px] shrink-0 text-[#475569] transition-transform duration-150 ${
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
        label={ariaLabel || placeholder || t("dropdown.searchPlaceholder")}
        closeLabel={t("dropdown.close")}
        headerSlot={searchHeader}
      >
        <div className="sr-only" aria-live="polite">
          {t("dropdown.resultsCount", { count: matches.length })}
        </div>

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
        ) : matches.length === 0 ? (
          <div className="space-y-1 p-3 text-[13px] text-[#475569]">
            <p className="font-semibold text-[#0F172A]">
              {t("dropdown.noMatches")}
            </p>
            <p>{t("dropdown.noMatchesHint")}</p>
          </div>
        ) : (
          <div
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
                ? { height: Math.min(280, matches.length * ROW_HEIGHT_PX), overflowY: "auto" }
                : undefined
            }
          >
            {useWindowing && startIdx > 0 && (
              <div style={{ height: startIdx * ROW_HEIGHT_PX }} aria-hidden="true" />
            )}
            {visibleSlice.map((match, offset) => {
              const idx = startIdx + offset;
              const opt = match.option;
              const selected = opt.value === value;
              const active = idx === activeIndex;
              return (
                <div
                  key={`${opt.value}-${idx}`}
                  id={`${baseId}-copt-${idx}`}
                  role="option"
                  aria-selected={selected}
                  aria-disabled={opt.disabled || undefined}
                  onMouseEnter={() => {
                    if (!opt.disabled) setActiveIndex(idx);
                  }}
                  onClick={() => {
                    if (!opt.disabled) commitMatchIndex(idx);
                  }}
                  className={`indic-reading flex min-h-[44px] cursor-pointer items-center justify-between gap-2 rounded-[8px] px-3 text-[16px] md:min-h-[40px] md:text-[15px] ${
                    opt.disabled
                      ? "cursor-not-allowed opacity-50"
                      : active
                      ? "border-l-[3px] border-l-[#1F3A8A] bg-[#E8EDF9] pl-[9px]"
                      : "hover:bg-[#F3F1EB]"
                  } ${selected ? "font-semibold text-[#1F3A8A]" : "text-[#0F172A]"}`}
                >
                  <span className="min-w-0 flex-1 truncate">
                    <HighlightedLabel
                      label={opt.label}
                      start={match.matchStart}
                      end={match.matchEnd}
                    />
                  </span>
                  {selected && (
                    <Check
                      className="h-4 w-4 shrink-0 text-[#1F3A8A]"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  )}
                </div>
              );
            })}
            {useWindowing && endIdx < matches.length && (
              <div
                style={{ height: (matches.length - endIdx) * ROW_HEIGHT_PX }}
                aria-hidden="true"
              />
            )}
          </div>
        )}
      </ListboxPopover>
    </>
  );
}
