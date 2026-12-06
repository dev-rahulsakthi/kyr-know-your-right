"use client";

import { useEffect, useState } from "react";

export function useVisualViewport(debugOverflow = false) {
  const [overflowCount, setOverflowCount] = useState(0);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const root = document.documentElement;
    const vv = window.visualViewport;

    const updateHeight = () => {
      if (vv) {
        root.style.setProperty("--kyr-vvh", `${Math.round(vv.height)}px`);
        const kb = Math.max(0, Math.round(window.innerHeight - vv.height));
        root.style.setProperty("--kyr-kb-inset", `${kb}px`);
      } else {
        root.style.setProperty("--kyr-vvh", `${window.innerHeight}px`);
        root.style.setProperty("--kyr-kb-inset", "0px");
      }
    };

    updateHeight();
    vv?.addEventListener("resize", updateHeight);
    window.addEventListener("resize", updateHeight);

    const navVk = (
      navigator as unknown as {
        virtualKeyboard?: {
          addEventListener?: (t: string, cb: () => void) => void;
          removeEventListener?: (t: string, cb: () => void) => void;
        };
      }
    ).virtualKeyboard;
    navVk?.addEventListener?.("geometrychange", updateHeight);

    return () => {
      vv?.removeEventListener("resize", updateHeight);
      window.removeEventListener("resize", updateHeight);
      navVk?.removeEventListener?.("geometrychange", updateHeight);
    };
  }, []);

  useEffect(() => {
    if (!debugOverflow || typeof window === "undefined") {
      setOverflowCount(0);
      return;
    }

    const markOverflow = () => {
      const vw = window.innerWidth;
      let count = 0;
      const all = document.querySelectorAll<HTMLElement>("body *");
      for (const el of all) {
        if (el.dataset.kyrDebugMarked) {
          el.style.outline = "";
          delete el.dataset.kyrDebugMarked;
        }
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        if (rect.right > vw + 1 || rect.left < -1) {
          el.style.outline = "2px dashed #ef4444";
          el.dataset.kyrDebugMarked = "1";
          count++;
        }
      }
      setOverflowCount(count);
    };

    markOverflow();
    const timer = window.setInterval(markOverflow, 1000);
    window.addEventListener("resize", markOverflow);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("resize", markOverflow);
    };
  }, [debugOverflow]);

  return { overflowCount };
}
