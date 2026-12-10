"use client";

import React, { useEffect, useState } from "react";
import { RefreshCw, WifiOff } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
let globalListenersAttached = false;

function notifyListeners() {
  for (const listener of listeners) listener();
}

function getCapturedPrompt(): BeforeInstallPromptEvent | null {
  if (deferredPrompt) return deferredPrompt;
  if (typeof window !== "undefined") {
    const win = window as unknown as {
      __kyrInstallPrompt?: BeforeInstallPromptEvent | null;
    };
    if (win.__kyrInstallPrompt) {
      deferredPrompt = win.__kyrInstallPrompt;
      return deferredPrompt;
    }
  }
  return null;
}

function ensureInstallListeners() {
  if (globalListenersAttached || typeof window === "undefined") return;
  globalListenersAttached = true;
  getCapturedPrompt();
  window.addEventListener("beforeinstallprompt", (e: Event) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    notifyListeners();
  });
  window.addEventListener("kyr-install-available", () => {
    getCapturedPrompt();
    notifyListeners();
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    (
      window as unknown as {
        __kyrInstallPrompt?: BeforeInstallPromptEvent | null;
      }
    ).__kyrInstallPrompt = null;
    notifyListeners();
  });
}

ensureInstallListeners();

export function usePwaInstall() {
  const [canInstall, setCanInstall] = useState(() =>
    Boolean(getCapturedPrompt())
  );
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIosSafari, setIsIosSafari] = useState(false);

  useEffect(() => {
    ensureInstallListeners();
    if (typeof window !== "undefined") {
      const standalone =
        window.matchMedia?.("(display-mode: standalone)")?.matches ||
        Boolean((window.navigator as { standalone?: boolean }).standalone);
      setIsStandalone(standalone);
      const ua = window.navigator.userAgent;
      const isIos =
        /iPad|iPhone|iPod/.test(ua) ||
        (window.navigator.platform === "MacIntel" &&
          window.navigator.maxTouchPoints > 1);
      const isSafari =
        /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
      setIsIosSafari(isIos && isSafari && !standalone);
    }
    const sync = () => setCanInstall(Boolean(getCapturedPrompt()));
    listeners.add(sync);
    sync();
    return () => {
      listeners.delete(sync);
    };
  }, []);

  const promptInstall = async (): Promise<boolean> => {
    const promptEvt = getCapturedPrompt();
    if (!promptEvt) return false;
    await promptEvt.prompt();
    try {
      await promptEvt.userChoice;
    } catch {
      // ignore choice errors
    }
    deferredPrompt = null;
    if (typeof window !== "undefined") {
      (
        window as unknown as {
          __kyrInstallPrompt?: BeforeInstallPromptEvent | null;
        }
      ).__kyrInstallPrompt = null;
    }
    notifyListeners();
    return true;
  };

  return { canInstall, isStandalone, isIosSafari, promptInstall };
}

export default function PwaShell() {
  const { t } = useLanguage();
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsOffline(!navigator.onLine);
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      process.env.NODE_ENV !== "production" ||
      !("serviceWorker" in navigator)
    ) {
      return;
    }

    let cancelled = false;
    navigator.serviceWorker
      .register("/sw.js")
      .then((reg) => {
        if (cancelled) return;
        if (reg.waiting) {
          setWaitingWorker(reg.waiting);
        }
        reg.addEventListener("updatefound", () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (
              installing.state === "installed" &&
              navigator.serviceWorker.controller
            ) {
              setWaitingWorker(installing);
            }
          });
        });
      })
      .catch(() => {
        // Ignore service worker registration errors
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleReload = () => {
    if (waitingWorker) {
      waitingWorker.postMessage({ type: "SKIP_WAITING" });
    }
    window.location.reload();
  };

  if (!waitingWorker && !isOffline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed right-4 bottom-4 z-50 flex flex-col items-end gap-2"
    >
      {isOffline && (
        <div className="flex items-center gap-2 rounded-2xl bg-[#92400E] px-3.5 py-2 text-[13px] font-medium text-white shadow-lg">
          <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t("chat.pwaOfflineNotice")}</span>
        </div>
      )}
      {waitingWorker && (
        <div className="flex items-center gap-2 rounded-2xl bg-[#0F172A] px-3.5 py-2 text-[13px] font-medium text-white shadow-lg">
          <button
            type="button"
            onClick={handleReload}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#1F3A8A] px-3 py-1 text-[12px] font-semibold text-white hover:bg-[#172D6B]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {t("chat.pwaUpdateAvailable")} — {t("chat.pwaReload")}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
