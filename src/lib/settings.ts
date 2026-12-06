"use client";

import { useCallback, useEffect, useState } from "react";
import { LANGUAGES, LanguageCode } from "./types";

export type VoiceGender = "female" | "male";

export interface KyrSettings {
  handsFreeDefault: boolean;
  voiceReplies: boolean;
  voiceGender: VoiceGender;
  handsFreeConsentGiven: boolean;
  uiLanguage: LanguageCode;
}

export const SETTINGS_STORAGE_KEY = "kyr.settings.v1";

export const DEFAULT_SETTINGS: KyrSettings = {
  handsFreeDefault: true,
  voiceReplies: true,
  voiceGender: "female",
  handsFreeConsentGiven: false,
  uiLanguage: "hi-IN",
};

const VALID_LANG_CODES = new Set<string>(LANGUAGES.map((l) => l.code));

/**
 * Validates and normalizes arbitrary parsed JSON into a safe KyrSettings object.
 * Unknown or corrupted fields fall back to DEFAULT_SETTINGS.
 */
export function validateSettings(raw: unknown): KyrSettings {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_SETTINGS };
  }
  const rec = raw as Record<string, unknown>;

  return {
    handsFreeDefault:
      typeof rec.handsFreeDefault === "boolean"
        ? rec.handsFreeDefault
        : DEFAULT_SETTINGS.handsFreeDefault,
    voiceReplies:
      typeof rec.voiceReplies === "boolean"
        ? rec.voiceReplies
        : DEFAULT_SETTINGS.voiceReplies,
    voiceGender:
      rec.voiceGender === "female" || rec.voiceGender === "male"
        ? rec.voiceGender
        : DEFAULT_SETTINGS.voiceGender,
    handsFreeConsentGiven:
      typeof rec.handsFreeConsentGiven === "boolean"
        ? rec.handsFreeConsentGiven
        : DEFAULT_SETTINGS.handsFreeConsentGiven,
    uiLanguage:
      typeof rec.uiLanguage === "string" && VALID_LANG_CODES.has(rec.uiLanguage)
        ? (rec.uiLanguage as LanguageCode)
        : DEFAULT_SETTINGS.uiLanguage,
  };
}

/**
 * Loads settings from localStorage (wrapped in try/catch for private mode safety).
 */
export function loadSettingsFromStorage(
  storage?: Pick<Storage, "getItem"> | null
): KyrSettings {
  try {
    const target =
      storage !== undefined
        ? storage
        : typeof window !== "undefined"
        ? window.localStorage
        : null;
    if (!target) return { ...DEFAULT_SETTINGS };
    const raw = target.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return validateSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/**
 * Saves only allowed preference keys to localStorage (wrapped in try/catch).
 */
export function saveSettingsToStorage(
  settings: KyrSettings,
  storage?: Pick<Storage, "setItem"> | null
): void {
  try {
    const target =
      storage !== undefined
        ? storage
        : typeof window !== "undefined"
        ? window.localStorage
        : null;
    if (!target) return;
    const safe = validateSettings(settings);
    target.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(safe));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export type HandsFreeStartupAction =
  | "unsupported"
  | "off"
  | "auto-arm"
  | "wait-for-gesture"
  | "wait-for-gesture-with-consent";

/**
 * Determines startup behaviour for Hands-free mode based on settings, support, and mic permission.
 */
export function resolveHandsFreeStartupAction(opts: {
  supported: boolean;
  handsFreeDefault: boolean;
  handsFreeConsentGiven: boolean;
  micPermission: "granted" | "denied" | "prompt" | "unknown";
}): HandsFreeStartupAction {
  if (!opts.supported) return "unsupported";
  if (!opts.handsFreeDefault) return "off";
  if (opts.handsFreeConsentGiven && opts.micPermission === "granted") {
    return "auto-arm";
  }
  if (opts.handsFreeConsentGiven) {
    return "wait-for-gesture";
  }
  return "wait-for-gesture-with-consent";
}

/**
 * React hook managing persistent device-only KYR preferences.
 */
export function useKyrSettings() {
  const [settings, setSettings] = useState<KyrSettings>(() => ({
    ...DEFAULT_SETTINGS,
  }));
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const initial = loadSettingsFromStorage();
    setSettings(initial);
    setLoaded(true);
  }, []);

  const updateSettings = useCallback((patch: Partial<KyrSettings>) => {
    setSettings((prev) => {
      const next = validateSettings({ ...prev, ...patch });
      saveSettingsToStorage(next);
      return next;
    });
  }, []);

  const resetSettings = useCallback(() => {
    const fresh = { ...DEFAULT_SETTINGS };
    saveSettingsToStorage(fresh);
    setSettings(fresh);
  }, []);

  return {
    settings,
    loaded,
    updateSettings,
    resetSettings,
  };
}
