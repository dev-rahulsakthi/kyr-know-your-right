"use client";

import React, { useMemo, useState } from "react";
import {
  Autocomplete,
  Button,
  Input,
  ListBox,
  ListBoxItem,
  ListLayout,
  SearchField,
  Select as AriaSelect,
  SelectValue,
  Virtualizer,
  type Key,
} from "react-aria-components";
import { Check, ChevronDown, RefreshCw, Search, X } from "lucide-react";
import DropdownPopover, {
  DropdownStatus,
  OPTION_CLASS,
  TRIGGER_BASE_CLASS,
} from "./DropdownPopover";
import { filterAndRankOptions, type DropdownOption } from "@/lib/search-match";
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
const ROW_HEIGHT_PX = 44;

function HighlightedLabel({ label, start, end }: { label: string; start: number; end: number }) {
  if (start < 0 || end <= start || end > label.length) return <>{label}</>;
  return (
    <>
      {label.slice(0, start)}
      <mark className="rounded bg-primary-soft px-0.5 text-ink">{label.slice(start, end)}</mark>
      {label.slice(end)}
    </>
  );
}

/**
 * A select with a search box: React Aria Select + Autocomplete. Matching and
 * ranking stay ours (filterAndRankOptions handles Indian scripts and
 * transliterations), so Autocomplete gets no filter of its own.
 */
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
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value]
  );
  const matches = useMemo(() => filterAndRankOptions(options, query), [options, query]);
  const displayLabel = selectedOption?.label ?? placeholder ?? "";
  const isPlaceholder = !selectedOption && Boolean(placeholder);
  const searchLabel = searchPlaceholder || t("dropdown.searchPlaceholder");

  const setOpenAndReset = (next: boolean) => {
    setOpen(next);
    if (!next) setQuery("");
  };

  const listBox = (
    <ListBox
      aria-label={ariaLabel || placeholder}
      items={matches.map((m) => ({ id: m.option.value, match: m }))}
      className="kyr-scroll-region min-h-0 flex-1 overflow-y-auto outline-none"
      style={
        matches.length > VIRTUAL_THRESHOLD
          ? { height: Math.min(280, matches.length * ROW_HEIGHT_PX) }
          : undefined
      }
      renderEmptyState={() => (
        <div className="space-y-1 p-3 text-caption text-muted">
          <p className="font-semibold text-ink">{t("dropdown.noMatches")}</p>
          <p>{t("dropdown.noMatchesHint")}</p>
        </div>
      )}
    >
      {({ match }) => (
        <ListBoxItem
          id={match.option.value}
          textValue={match.option.label}
          isDisabled={match.option.disabled}
          className={OPTION_CLASS}
        >
          {({ isSelected }) => (
            <>
              <span className="min-w-0 flex-1 truncate">
                <HighlightedLabel
                  label={match.option.label}
                  start={match.matchStart}
                  end={match.matchEnd}
                />
              </span>
              {isSelected && (
                <Check className="h-4 w-4 shrink-0 text-primary" strokeWidth={2} aria-hidden="true" />
              )}
            </>
          )}
        </ListBoxItem>
      )}
    </ListBox>
  );

  return (
    <>
      <AriaSelect
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        value={value === "" ? null : value}
        onChange={(key: Key | null) => {
          if (key !== null) onChange(String(key));
        }}
        isOpen={open}
        onOpenChange={setOpenAndReset}
        isDisabled={disabled}
        isInvalid={invalid}
        placeholder={placeholder}
        className="contents"
      >
        <Button
          id={id}
          lang={lang}
          aria-busy={loading || undefined}
          className={`${TRIGGER_BASE_CLASS} ${triggerClassName}`}
        >
          <SelectValue
            title={displayLabel}
            className={`min-w-0 flex-1 truncate ${isPlaceholder ? "text-subtle" : ""}`}
          >
            {displayLabel}
          </SelectValue>
          <ChevronDown
            className={`h-[18px] w-[18px] shrink-0 text-muted transition-transform duration-150 ${
              open ? "rotate-180" : ""
            }`}
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </Button>

        <DropdownPopover
          isOpen={open}
          onClose={() => setOpenAndReset(false)}
          label={ariaLabel || placeholder || searchLabel}
          closeLabel={t("dropdown.close")}
        >
          {loading || error ? (
            <DropdownStatus
              loading={loading}
              error={error}
              onRetry={onRetry}
              retryLabel={retryLabel}
              loadingLabel={t("dropdown.loading")}
              RetryIcon={RefreshCw}
            />
          ) : (
            <Autocomplete inputValue={query} onInputChange={setQuery}>
              <SearchField
                aria-label={searchLabel}
                autoFocus
                className="group relative mb-1.5 flex shrink-0 items-center"
              >
                <Search
                  className="pointer-events-none absolute left-3 h-4 w-4 text-subtle"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <Input
                  placeholder={searchLabel}
                  className="min-h-[44px] w-full rounded-lg border border-field bg-paper py-1.5 pr-11 pl-9 text-body text-ink placeholder:text-subtle outline-none focus:border-primary focus:bg-white md:text-body-sm [&::-webkit-search-cancel-button]:hidden"
                />
                <Button
                  aria-label={t("dropdown.clearSearch")}
                  className="absolute right-0.5 flex h-11 w-11 items-center justify-center rounded-full text-muted hover:bg-line/60 group-data-[empty]:hidden"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </Button>
              </SearchField>
              <div className="sr-only" aria-live="polite">
                {t("dropdown.resultsCount", { count: matches.length })}
              </div>
              {matches.length > VIRTUAL_THRESHOLD ? (
                <Virtualizer layout={ListLayout} layoutOptions={{ rowHeight: ROW_HEIGHT_PX }}>
                  {listBox}
                </Virtualizer>
              ) : (
                listBox
              )}
            </Autocomplete>
          )}
        </DropdownPopover>
      </AriaSelect>

      {disabled && disabledHint && (
        <p className="mt-1 text-caption text-subtle">{disabledHint}</p>
      )}
    </>
  );
}
