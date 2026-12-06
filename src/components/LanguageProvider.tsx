"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  CATALOGS,
  detectBrowserLanguage,
  getCatalog,
  translate,
  translatePlural,
  type TranslationCatalog,
  type UiLanguageCode,
} from "@/lib/i18n/index";
import {
  loadSettingsFromStorage,
  saveSettingsToStorage,
  SETTINGS_STORAGE_KEY,
} from "@/lib/settings";
import { LANGUAGES, type LanguageCode } from "@/lib/types";

interface LanguageContextValue {
  uiLanguage: UiLanguageCode;
  languageCode: LanguageCode;
  isPseudo: boolean;
  setLanguage: (lang: LanguageCode) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
  tPlural: (
    key: string,
    count: number,
    params?: Record<string, string | number>
  ) => string;
  catalog: TranslationCatalog;
}

const VALID_LANG_SET = new Set<string>(LANGUAGES.map((l) => l.code));

const LanguageContext = createContext<LanguageContextValue | null>(null);

function resolveInitialLanguage(): UiLanguageCode {
  if (typeof window !== "undefined") {
    try {
      const sp = new URLSearchParams(window.location.search);
      const urlLang = sp.get("lang");
      if (urlLang === "xx") return "xx";
      if (urlLang && VALID_LANG_SET.has(urlLang)) {
        return urlLang as LanguageCode;
      }
    } catch {
      // ignore URL errors
    }
    try {
      const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (raw) {
        const loaded = loadSettingsFromStorage(window.localStorage);
        if (VALID_LANG_SET.has(loaded.uiLanguage)) {
          return loaded.uiLanguage;
        }
      }
    } catch {
      // private mode / storage disabled fallback
    }
    return detectBrowserLanguage();
  }
  return "en-IN";
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [uiLanguage, setUiLanguage] = useState<UiLanguageCode>("en-IN");

  useEffect(() => {
    setUiLanguage(resolveInitialLanguage());
  }, []);

  const languageCode: LanguageCode =
    uiLanguage === "xx" ? "en-IN" : uiLanguage;
  const isPseudo = uiLanguage === "xx";

  const setLanguage = useCallback((nextLang: LanguageCode) => {
    setUiLanguage(nextLang);
    try {
      const current = loadSettingsFromStorage();
      saveSettingsToStorage({ ...current, uiLanguage: nextLang });
    } catch {
      // ignore storage errors
    }
  }, []);

  const t = useCallback(
    (key: string, params?: Record<string, string | number>) =>
      translate(uiLanguage, key, params),
    [uiLanguage]
  );

  const tPlural = useCallback(
    (key: string, count: number, params?: Record<string, string | number>) =>
      translatePlural(uiLanguage, key, count, params),
    [uiLanguage]
  );

  const catalog = useMemo(() => getCatalog(uiLanguage), [uiLanguage]);

  // Update <html lang>, dir, document.title, and meta description on language change
  useEffect(() => {
    if (typeof document === "undefined") return;
    const shortLang = uiLanguage === "xx" ? "en" : uiLanguage.split("-")[0];
    document.documentElement.lang = shortLang;
    document.documentElement.dir = "ltr";
    document.title = t("meta.title");
    const descMeta = document.querySelector('meta[name="description"]');
    if (descMeta) {
      descMeta.setAttribute("content", t("meta.description"));
    }
  }, [uiLanguage, t]);

  const value = useMemo<LanguageContextValue>(
    () => ({
      uiLanguage,
      languageCode,
      isPseudo,
      setLanguage,
      t,
      tPlural,
      catalog,
    }),
    [uiLanguage, languageCode, isPseudo, setLanguage, t, tPlural, catalog]
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (ctx) return ctx;
  // Safe fallback for isolated unit/component rendering outside provider
  return {
    uiLanguage: "en-IN",
    languageCode: "en-IN",
    isPseudo: false,
    setLanguage: () => {},
    t: (key, params) => translate("en-IN", key, params),
    tPlural: (key, count, params) =>
      translatePlural("en-IN", key, count, params),
    catalog: CATALOGS["en-IN"],
  };
}
