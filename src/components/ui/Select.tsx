"use client";

import React, { useMemo, useState } from "react";
import {
  Button,
  Header,
  ListBox,
  ListBoxItem,
  ListBoxSection,
  ListLayout,
  Select as AriaSelect,
  SelectValue,
  Virtualizer,
  type Key,
} from "react-aria-components";
import { Check, ChevronDown, RefreshCw } from "lucide-react";
import DropdownPopover, {
  DropdownStatus,
  OPTION_CLASS,
  TRIGGER_BASE_CLASS,
} from "./DropdownPopover";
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

/** Long lists (court districts) render only the rows in view. */
const VIRTUAL_THRESHOLD = 150;
const ROW_HEIGHT_PX = 44;

/** Consecutive options with the same `group` become one titled section. */
function groupOptions(options: readonly DropdownOption[]) {
  const groups: Array<{ name: string | undefined; items: DropdownOption[] }> = [];
  for (const opt of options) {
    const last = groups[groups.length - 1];
    if (last && last.name === opt.group) last.items.push(opt);
    else groups.push({ name: opt.group, items: [opt] });
  }
  return groups;
}

function OptionRow({ opt }: { opt: DropdownOption }) {
  return (
    <ListBoxItem
      id={opt.value}
      textValue={opt.label}
      isDisabled={opt.disabled}
      className={OPTION_CLASS}
    >
      {({ isSelected }) => (
        <>
          <span className="min-w-0 flex-1 truncate">{opt.label}</span>
          {opt.hint && (
            <span className="shrink-0 text-caption font-normal text-subtle">{opt.hint}</span>
          )}
          {isSelected && (
            <Check className="h-4 w-4 shrink-0 text-primary" strokeWidth={2} aria-hidden="true" />
          )}
        </>
      )}
    </ListBoxItem>
  );
}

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
  const [open, setOpen] = useState(false);

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value]
  );
  const groups = useMemo(() => groupOptions(options), [options]);
  const displayLabel = selectedOption?.label ?? placeholder ?? "";
  const isPlaceholder = !selectedOption && Boolean(placeholder);
  const listLabel = ariaLabel || placeholder || t("nav.selectLanguage");

  const listBox = (
    <ListBox
      aria-label={ariaLabel || placeholder}
      className="kyr-scroll-region min-h-0 flex-1 overflow-y-auto outline-none"
      style={
        options.length > VIRTUAL_THRESHOLD
          ? { height: Math.min(280, options.length * ROW_HEIGHT_PX) }
          : undefined
      }
      renderEmptyState={() => (
        <p className="p-3 text-caption text-muted">{t("dropdown.noMatches")}</p>
      )}
    >
      {groups.map((g, i) =>
        g.name ? (
          <ListBoxSection key={`${g.name}-${i}`} id={`group-${i}`}>
            <Header className="px-3 pt-2 pb-1 text-caption font-semibold text-subtle">
              {g.name}
            </Header>
            {g.items.map((opt) => (
              <OptionRow key={opt.value} opt={opt} />
            ))}
          </ListBoxSection>
        ) : (
          g.items.map((opt) => <OptionRow key={opt.value} opt={opt} />)
        )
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
        onOpenChange={setOpen}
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
          {icon && (
            <span className="shrink-0" aria-hidden="true">
              {icon}
            </span>
          )}
          {compactLabel ? (
            <SelectValue className="flex min-w-0 flex-1">
              <span className="font-semibold md:hidden">{compactLabel}</span>
              <span
                className={`hidden min-w-0 flex-1 truncate md:inline ${
                  isPlaceholder ? "text-subtle" : ""
                }`}
              >
                {displayLabel}
              </span>
            </SelectValue>
          ) : (
            <SelectValue
              title={displayLabel}
              className={`min-w-0 flex-1 truncate ${isPlaceholder ? "text-subtle" : ""}`}
            >
              {displayLabel}
            </SelectValue>
          )}
          <ChevronDown
            className={`${chevronClassName} shrink-0 text-muted transition-transform duration-150 ${
              open ? "rotate-180" : ""
            }`}
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </Button>

        <DropdownPopover
          isOpen={open}
          onClose={() => setOpen(false)}
          label={listLabel}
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
          ) : options.length > VIRTUAL_THRESHOLD ? (
            <Virtualizer layout={ListLayout} layoutOptions={{ rowHeight: ROW_HEIGHT_PX }}>
              {listBox}
            </Virtualizer>
          ) : (
            listBox
          )}
        </DropdownPopover>
      </AriaSelect>

      {disabled && disabledHint && (
        <p className="mt-1 text-caption text-subtle">{disabledHint}</p>
      )}
    </>
  );
}
