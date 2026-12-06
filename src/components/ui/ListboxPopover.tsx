"use client";

import React, { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";

let activePopoverCloser: (() => void) | null = null;

interface ListboxPopoverProps {
  open: boolean;
  onClose: () => void;
  triggerRef: React.RefObject<HTMLElement | null>;
  label: string;
  closeLabel: string;
  headerSlot?: React.ReactNode;
  children: React.ReactNode;
}

export default function ListboxPopover({
  open,
  onClose,
  triggerRef,
  label,
  closeLabel,
  headerSlot,
  children,
}: ListboxPopoverProps) {
  const sheetId = useId();
  const pathname = usePathname();
  const prevPathRef = useRef(pathname);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [mounted, setMounted] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [vvHeight, setVvHeight] = useState<number | null>(null);
  const [pos, setPos] = useState<{
    top: number;
    bottom: number;
    left: number;
    width: number;
    maxHeight: number;
    flipped: boolean;
    ready: boolean;
  }>({ top: 0, bottom: 0, left: 0, width: 220, maxHeight: 320, flipped: false, ready: false });

  const popoverRef = useRef<HTMLDivElement | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const pushedHistoryRef = useRef(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Close on route change
  useEffect(() => {
    if (prevPathRef.current !== pathname) {
      prevPathRef.current = pathname;
      if (open) onCloseRef.current();
    }
  }, [pathname, open]);

  // Ensure only one popover is open at a time
  useEffect(() => {
    if (!open) return;
    if (activePopoverCloser && activePopoverCloser !== onCloseRef.current) {
      activePopoverCloser();
    }
    const selfClose = () => onCloseRef.current();
    activePopoverCloser = selfClose;
    return () => {
      if (activePopoverCloser === selfClose) {
        activePopoverCloser = null;
      }
    };
  }, [open]);

  // Track mobile (<768px) & visualViewport height
  useLayoutEffect(() => {
    if (!open || typeof window === "undefined") {
      setPos((p) => (p.ready ? { ...p, ready: false } : p));
      return;
    }

    const updateMode = () => {
      setIsMobile(window.innerWidth < 768);
      setVvHeight(window.visualViewport?.height ?? window.innerHeight);
    };

    const updatePosition = () => {
      const trigger = triggerRef.current;
      if (!trigger || window.innerWidth < 768) return;
      const rect = trigger.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      // Close if trigger scrolled completely out of viewport
      if (rect.bottom < 0 || rect.top > vh) {
        onCloseRef.current();
        return;
      }

      const width = Math.min(vw - 16, Math.max(220, Math.round(rect.width)));
      const left = Math.max(8, Math.min(rect.left, vw - width - 8));
      const spaceBelow = vh - rect.bottom - 8;
      const spaceAbove = rect.top - 8;
      const flip = spaceBelow < 180 && spaceAbove > spaceBelow;
      const available = flip ? spaceAbove : spaceBelow;
      const maxHeight = Math.max(140, Math.min(320, Math.floor(available)));
      const top = Math.min(vh - maxHeight - 8, rect.bottom + 4);
      const bottom = Math.max(8, vh - rect.top + 4);

      setPos({ top, bottom, left, width, maxHeight, flipped: flip, ready: true });
    };

    updateMode();
    updatePosition();

    const onResize = () => {
      updateMode();
      updatePosition();
    };
    const onScroll = () => {
      updatePosition();
    };

    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onScroll, true);
    window.visualViewport?.addEventListener("resize", onResize);

    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll, true);
      window.visualViewport?.removeEventListener("resize", onResize);
    };
  }, [open, triggerRef]);

  // Outside click on desktop
  useEffect(() => {
    if (!open || isMobile) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (popoverRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      onCloseRef.current();
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
    };
  }, [open, isMobile, triggerRef]);

  // Mobile scroll lock + hardware back gesture (popstate)
  useEffect(() => {
    if (!open || !isMobile || typeof window === "undefined") return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    if (!pushedHistoryRef.current) {
      window.history.pushState({ kyrBottomSheet: sheetId }, "");
      pushedHistoryRef.current = true;
    }

    const onPopState = () => {
      pushedHistoryRef.current = false;
      onCloseRef.current();
    };
    window.addEventListener("popstate", onPopState);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("popstate", onPopState);
      if (pushedHistoryRef.current) {
        pushedHistoryRef.current = false;
        if (window.history.state?.kyrBottomSheet === sheetId) {
          window.history.back();
        }
      }
    };
  }, [open, isMobile, sheetId]);

  if (!mounted || !open) return null;

  if (isMobile) {
    const maxSheetH = vvHeight ? Math.floor(vvHeight * 0.7) : undefined;
    return createPortal(
      <div
        className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/35 motion-safe:transition-opacity motion-safe:duration-150"
        onClick={() => onClose()}
      >
        <div
          ref={popoverRef}
          style={{ maxHeight: maxSheetH ? `${maxSheetH}px` : "70dvh" }}
          className="flex w-full flex-col rounded-t-[16px] border-t border-[#E7E4DD] bg-white shadow-xl motion-safe:transition-transform motion-safe:duration-150"
          onClick={(e) => e.stopPropagation()}
        >
          <div
            onTouchStart={(e) => {
              touchStartYRef.current = e.touches[0]?.clientY ?? null;
            }}
            onTouchEnd={(e) => {
              const startY = touchStartYRef.current;
              touchStartYRef.current = null;
              const endY = e.changedTouches[0]?.clientY;
              if (startY !== null && endY !== undefined && endY - startY > 50) {
                onClose();
              }
            }}
            className="flex shrink-0 items-center justify-between border-b border-[#E7E4DD] px-4 py-2.5"
          >
            <span className="text-[15px] font-semibold text-[#0F172A]">
              {label}
            </span>
            <button
              type="button"
              onClick={() => onClose()}
              aria-label={closeLabel}
              className="flex h-11 w-11 items-center justify-center rounded-full text-[#475569] hover:bg-[#F3F1EB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
            >
              <X className="h-5 w-5" strokeWidth={1.75} />
            </button>
          </div>
          {headerSlot && (
            <div className="shrink-0 border-b border-[#E7E4DD] p-2.5">
              {headerSlot}
            </div>
          )}
          <div className="kyr-scroll-region min-h-0 flex-1 overflow-y-auto p-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {children}
          </div>
        </div>
      </div>,
      document.body
    );
  }

  return createPortal(
    <div
      ref={popoverRef}
      style={{
        position: "fixed",
        ...(pos.flipped ? { bottom: pos.bottom } : { top: pos.top }),
        left: pos.left,
        width: pos.width,
        maxHeight: pos.maxHeight,
        visibility: pos.ready ? "visible" : "hidden",
      }}
      className="z-50 flex flex-col overflow-hidden rounded-[12px] border border-[#E7E4DD] bg-white p-2 shadow-[0_8px_24px_rgba(15,23,42,0.08)]"
    >
      {headerSlot && <div className="mb-1.5 shrink-0">{headerSlot}</div>}
      <div className="kyr-scroll-region min-h-0 flex-1 overflow-y-auto">
        {children}
      </div>
    </div>,
    document.body
  );
}
