"use client";

import React, { useEffect, useId, useState } from "react";
import { Popover } from "react-aria-components";
import { X } from "lucide-react";

/** Phones get a bottom sheet; wider screens a popover under the trigger. */
const SHEET_MAX_WIDTH = 768;

export function useIsPhone(): boolean {
  const [isPhone, setIsPhone] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${SHEET_MAX_WIDTH - 0.02}px)`);
    const update = () => setIsPhone(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return isPhone;
}

/**
 * On phones the hardware back button / back gesture closes an open sheet
 * instead of leaving the page.
 */
function useBackGestureCloses(open: boolean, enabled: boolean, close: () => void) {
  const sheetId = useId();
  useEffect(() => {
    if (!open || !enabled) return;
    window.history.pushState({ kyrBottomSheet: sheetId }, "");
    let poppedByBack = false;
    const onPopState = () => {
      poppedByBack = true;
      close();
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      if (!poppedByBack && window.history.state?.kyrBottomSheet === sheetId) {
        window.history.back();
      }
    };
    // `close` changes identity every render; the effect only follows open/enabled.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, enabled, sheetId]);
}

interface DropdownPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  /** Sheet title on phones. */
  label: string;
  closeLabel: string;
  children: React.ReactNode;
}

/**
 * The surface of a Select or Combobox: a React Aria Popover (focus, dismiss,
 * positioning and flipping are handled by React Aria). Must be rendered
 * inside a react-aria-components <Select>.
 */
export default function DropdownPopover({
  isOpen,
  onClose,
  label,
  closeLabel,
  children,
}: DropdownPopoverProps) {
  const isPhone = useIsPhone();
  useBackGestureCloses(isOpen, isPhone, onClose);

  if (isPhone) {
    return (
      <Popover
        offset={0}
        // Pinned to the bottom of the screen; the huge shadow dims the page.
        className="fixed! inset-x-0! top-auto! bottom-0! left-0! z-50 flex max-h-[70dvh]! w-full! flex-col rounded-t-2xl border-t border-line bg-white shadow-[0_0_0_100vmax_rgba(2,6,23,0.35)] outline-none"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-line px-4 py-2.5">
          <span className="text-body-sm font-semibold text-ink">{label}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="flex h-11 w-11 items-center justify-center rounded-full text-muted hover:bg-sidebar focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col p-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {children}
        </div>
      </Popover>
    );
  }

  return (
    <Popover
      offset={4}
      containerPadding={8}
      className="z-50 flex max-h-[320px] w-(--trigger-width) min-w-[220px] flex-col overflow-hidden rounded-xl border border-line bg-white p-2 shadow-[0_8px_24px_rgba(15,23,42,0.08)] outline-none"
    >
      {children}
    </Popover>
  );
}

/** Loading, error and retry states shared by Select and Combobox. */
export function DropdownStatus({
  loading,
  error,
  onRetry,
  retryLabel,
  loadingLabel,
  RetryIcon,
}: {
  loading: boolean;
  error: string | null;
  onRetry?: () => void;
  retryLabel: string;
  loadingLabel: string;
  RetryIcon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
}) {
  if (loading) {
    return (
      <div className="space-y-1.5 p-1" aria-busy="true">
        <div className="h-9 animate-pulse rounded-lg bg-sidebar" />
        <div className="h-9 animate-pulse rounded-lg bg-sidebar" />
        <p className="px-2 py-1 text-caption text-muted">{loadingLabel}</p>
      </div>
    );
  }
  if (!error) return null;
  return (
    <div className="space-y-2 p-2 text-caption text-danger">
      <p>{error}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-danger-soft px-3 text-caption font-semibold text-danger"
        >
          <RetryIcon className="h-3.5 w-3.5" aria-hidden />
          <span>{retryLabel}</span>
        </button>
      )}
    </div>
  );
}

/** Shared option row look: 44 px target, active/selected states via React Aria data attributes. */
export const OPTION_CLASS =
  "indic-reading flex min-h-[44px] cursor-pointer items-center justify-between gap-2 rounded-lg px-3 text-body text-ink outline-none md:text-body-sm data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 data-[focused]:border-l-[3px] data-[focused]:border-l-primary data-[focused]:bg-primary-soft data-[focused]:pl-[9px] data-[hovered]:bg-sidebar data-[selected]:font-semibold data-[selected]:text-primary";

export const TRIGGER_BASE_CLASS =
  "inline-flex items-center justify-between gap-2 text-left transition-colors outline-none data-[focus-visible]:ring-2 data-[focus-visible]:ring-primary data-[focus-visible]:ring-offset-2 data-[disabled]:cursor-not-allowed data-[disabled]:opacity-60";
