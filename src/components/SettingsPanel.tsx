"use client";

import React, { useState } from "react";
import { Globe, Mic, Play, RotateCcw, SlidersHorizontal, Volume2 } from "lucide-react";
import { UiStrings } from "@/lib/i18n";
import {
  KyrSettings,
  SPEECH_RATE_OPTIONS,
  VoiceGender,
} from "@/lib/settings";
import { LANGUAGES, LanguageCode } from "@/lib/types";
import { useLanguage } from "@/components/LanguageProvider";
import { ScoredMicrophoneCandidate } from "@/lib/mic-select";
import { isBluetoothDeviceLabel } from "@/lib/mic-devices";
import { AUDIO_UI_COPY } from "@/lib/i18n/audio-copy";
import {
  getAudioProcessingEnabled,
  setAudioProcessingEnabled,
} from "@/lib/audio-recorder";
import { WakeEngineTier } from "@/lib/wake-engine";
import { getWakeEngineLabelKey, WakeEngineStatus } from "@/lib/voice-countdown";
import { SpeakResult } from "@/lib/speech-client";
import Select from "@/components/ui/Select";

interface SettingsPanelProps {
  languageCode: LanguageCode;
  ui: UiStrings;
  settings: KyrSettings;
  wakeEngineTier: WakeEngineTier | null;
  vertexLiveConfigured?: boolean;
  handsFreeActive: boolean;
  onToggleSpokenReplies: () => void;
  onChangeVoiceGender: (gender: VoiceGender) => void;
  onChangeSpeechRate: (rate: number) => void;
  onPlaySample: () => Promise<SpeakResult>;
  onToggleHandsFree: () => void;
  onResetSettings: () => void;
  scoredCandidates: ScoredMicrophoneCandidate[];
  manualMicOverrideId: string | null;
  selectedMicId: string | null;
  onSelectMic: (id: string) => void;
  micTestRunning: boolean;
  micTestVolume: number;
  micTestMessage: string | null;
  onRunMicTest: () => Promise<void>;
}

export default function SettingsPanel({
  languageCode,
  ui,
  settings,
  wakeEngineTier,
  vertexLiveConfigured = false,
  handsFreeActive,
  onToggleSpokenReplies,
  onChangeVoiceGender,
  onChangeSpeechRate,
  onPlaySample,
  onToggleHandsFree,
  onResetSettings,
  scoredCandidates,
  manualMicOverrideId,
  selectedMicId,
  onSelectMic,
  micTestRunning,
  micTestVolume,
  micTestMessage,
  onRunMicTest,
}: SettingsPanelProps) {
  const { t, setLanguage, uiLanguage } = useLanguage();
  const [sampleLoading, setSampleLoading] = useState(false);
  const [sampleNote, setSampleNote] = useState<string | null>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [audioProcOn, setAudioProcOn] = useState(() => getAudioProcessingEnabled());
  const isDebugMode =
    typeof window !== "undefined" && window.location.search.includes("debug=1");
  const systemDefaultCand = scoredCandidates.find((c) => c.isSystemDefault);

  const handsFreeUnsupported = !vertexLiveConfigured && wakeEngineTier === "none";
  const selectedCand = selectedMicId
    ? scoredCandidates.find((c) => c.deviceId === selectedMicId)
    : scoredCandidates.find((c) => c.isSystemDefault) ?? scoredCandidates[0];
  const isBt = isBluetoothDeviceLabel(selectedCand?.label || "");

  const handleSampleClick = async () => {
    if (sampleLoading) return;
    setSampleLoading(true);
    setSampleNote(null);
    try {
      const res = await onPlaySample();
      if (res.playbackBlocked) {
        setSampleNote(t("chat.playbackBlockedTitle"));
      } else if (res.noDeviceVoice) {
        setSampleNote(t("toasts.noDeviceVoice"));
      } else if (res.genderMismatch) {
        setSampleNote(t("toasts.noDeviceVoice"));
      }
    } catch {
      setSampleNote(t("errors.GENERIC"));
    } finally {
      setSampleLoading(false);
    }
  };

  return (
    <div lang={uiLanguage === "xx" ? "en" : languageCode} className="space-y-6">
      {/* Language Preference */}
      <section className="rounded-2xl bg-white p-4 shadow-[0_2px_12px_rgb(0,0,0,0.03)] ring-1 ring-slate-900/[0.05] sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8EDF9] text-[#1F3A8A]">
              <Globe className="h-5 w-5" strokeWidth={1.75} />
            </span>
            <div>
              <h2 className="text-[22px] font-bold tracking-tight text-[#0F172A]">
                {t("settings.languageSection")}
              </h2>
              <p className="text-[14px] text-[#475569]">
                {t("settings.languageLabel")}
              </p>
            </div>
          </div>

          <Select
            id="settings-language-select"
            ariaLabel={t("settings.languageLabel")}
            value={languageCode}
            lang={languageCode}
            icon={<Globe className="h-4 w-4 text-[#1F3A8A]" strokeWidth={1.75} />}
            options={LANGUAGES.map((l) => ({
              value: l.code,
              label: l.nativeLabel,
              hint: l.label !== l.nativeLabel ? l.label : undefined,
            }))}
            onChange={(val) => setLanguage(val as LanguageCode)}
            triggerClassName="min-h-[44px] w-full rounded-full border border-[#E7E4DD] bg-[#FAFAF9] px-4 text-[14px] font-semibold text-[#0F172A] hover:bg-white sm:w-auto"
          />
        </div>
      </section>

      {/* Voice Preferences */}
      <section className="rounded-2xl bg-white p-4 shadow-[0_2px_12px_rgb(0,0,0,0.03)] ring-1 ring-slate-900/[0.05] sm:p-6">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8EDF9] text-[#1F3A8A]">
            <Volume2 className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <div>
            <h2 className="text-[22px] font-bold tracking-tight text-[#0F172A]">
              {t("settings.voiceSection")}
            </h2>
          </div>
        </div>

        <div className="mt-5 divide-y divide-slate-100">
          {/* Spoken replies */}
          <div className="flex items-center justify-between gap-4 py-4 first:pt-2 last:pb-2">
            <div className="min-w-0">
              <h3 className="text-[16px] font-semibold text-[#0F172A]">
                {t("settings.spokenReplies")}
              </h3>
            </div>
            <div className="flex shrink-0 items-center gap-2.5">
              <button
                type="button"
                role="switch"
                aria-checked={settings.voiceReplies}
                aria-label={t("settings.spokenReplies")}
                onClick={onToggleSpokenReplies}
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
              >
                <span
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                    settings.voiceReplies ? "bg-[#1F3A8A]" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
                      settings.voiceReplies ? "translate-x-5.5" : "translate-x-1"
                    }`}
                  />
                </span>
              </button>
            </div>
          </div>

          {/* Voice gender & sample */}
          <div className="flex flex-col gap-3 py-4 first:pt-2 last:pb-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div className="min-w-0">
              <h3 className="text-[16px] font-semibold text-[#0F172A]">
                {t("settings.voiceLabel")}
              </h3>
              {sampleNote && (
                <p className="mt-1.5 text-[14px] text-[#92400E]">
                  {sampleNote}
                </p>
              )}
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
              <div
                role="group"
                aria-label={ui.voiceLabel}
                className="inline-flex rounded-full bg-[#FAFAF9] p-1 ring-1 ring-slate-900/10"
              >
                {(["female", "male"] as VoiceGender[]).map((g) => {
                  const active = settings.voiceGender === g;
                  return (
                    <button
                      key={g}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setSampleNote(null);
                        onChangeVoiceGender(g);
                      }}
                      className={`min-h-[44px] rounded-full px-4 py-1.5 text-[14px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] sm:min-h-0 ${
                        active
                          ? "bg-[#1F3A8A] text-white shadow-xs"
                          : "text-[#475569] hover:text-[#0F172A]"
                      }`}
                    >
                      {g === "female" ? ui.voiceFemale : ui.voiceMale}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => void handleSampleClick()}
                disabled={sampleLoading}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-[#E8EDF9] px-4 text-[14px] font-semibold text-[#1F3A8A] transition-colors duration-150 hover:bg-[#DCE4F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] disabled:opacity-60"
              >
                {sampleLoading ? (
                  <span
                    className="inline-flex h-4 items-end gap-[2px]"
                    aria-hidden="true"
                  >
                    <span className="h-2 w-[2.5px] animate-pulse rounded-full bg-[#1F3A8A]" />
                    <span className="h-4 w-[2.5px] animate-pulse rounded-full bg-[#1F3A8A] [animation-delay:150ms]" />
                    <span className="h-2.5 w-[2.5px] animate-pulse rounded-full bg-[#1F3A8A] [animation-delay:300ms]" />
                  </span>
                ) : (
                  <Play className="h-4 w-4 fill-current" strokeWidth={1.75} />
                )}
                <span>{sampleLoading ? ui.playingSample : t("settings.testVoice")}</span>
              </button>
            </div>
          </div>

          {/* Speaking speed */}
          <div className="flex flex-col gap-3 py-4 first:pt-2 last:pb-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div className="min-w-0">
              <h3 className="text-[16px] font-semibold text-[#0F172A]">
                {t("settings.speakingSpeed")}
              </h3>
            </div>
            <div
              role="group"
              aria-label={t("settings.speakingSpeed")}
              className="inline-flex flex-wrap gap-1 rounded-2xl bg-[#FAFAF9] p-1 ring-1 ring-slate-900/10 sm:gap-0 sm:rounded-full"
            >
              {SPEECH_RATE_OPTIONS.map((opt) => {
                const active = Math.abs(settings.speechRate - opt.value) < 0.01;
                const labelKey =
                  opt.id === "verySlow"
                    ? "settings.speedVerySlow"
                    : opt.id === "slow"
                    ? "settings.speedSlow"
                    : opt.id === "fast"
                    ? "settings.speedFast"
                    : "settings.speedNormal";
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setSampleNote(null);
                      onChangeSpeechRate(opt.value);
                    }}
                    className={`min-h-[44px] rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] sm:min-h-0 ${
                      active
                        ? "bg-[#1F3A8A] text-white shadow-xs"
                        : "text-[#475569] hover:text-[#0F172A]"
                    }`}
                  >
                    {t(labelKey)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Hands-free Section */}
      <section className="rounded-2xl bg-white p-4 shadow-[0_2px_12px_rgb(0,0,0,0.03)] ring-1 ring-slate-900/[0.05] sm:p-6">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8EDF9] text-[#1F3A8A]">
            <Mic className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <div>
            <h2 className="text-[22px] font-bold tracking-tight text-[#0F172A]">
              {t("settings.handsFreeSection")}
            </h2>
          </div>
        </div>

        <div className="mt-5 divide-y divide-slate-100">
          <div className="flex items-start justify-between gap-4 py-4 first:pt-2 last:pb-2">
            <div className="min-w-0">
              <h3 className="text-[16px] font-semibold text-[#0F172A]">
                {vertexLiveConfigured ? t("liveVoice.title") : ui.listenForWake}
              </h3>
              {handsFreeUnsupported ? (
                <p className="mt-0.5 text-[14px] font-medium text-[#92400E]">
                  {ui.handsFreeUnavailable}
                </p>
              ) : (
                <p className="mt-0.5 text-[14px] leading-relaxed text-[#475569]">
                  {vertexLiveConfigured ? t("liveVoice.subtitle") : ui.handsFreeExplain}
                </p>
              )}
              <p className="mt-1 text-[13px] font-medium text-[#475569]">
                {t("settings.handsFreeEngineLabel")}:{" "}
                {vertexLiveConfigured
                  ? t("liveVoice.buttonLabel")
                  : t(
                      getWakeEngineLabelKey(
                        (wakeEngineTier === "porcupine-worker" ||
                        wakeEngineTier === "porcupine-main"
                          ? "picovoice"
                          : wakeEngineTier === "speech-recognition"
                          ? "browser"
                          : "unavailable") as WakeEngineStatus
                      )
                    )}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2.5 pt-0.5">
              <button
                type="button"
                role="switch"
                aria-checked={!handsFreeUnsupported && handsFreeActive}
                aria-label={
                  vertexLiveConfigured
                    ? t("liveVoice.title")
                    : t("settings.listenForWake")
                }
                disabled={handsFreeUnsupported}
                onClick={onToggleHandsFree}
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                    !handsFreeUnsupported && handsFreeActive
                      ? "bg-[#1F3A8A]"
                      : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
                      !handsFreeUnsupported && handsFreeActive
                        ? "translate-x-5.5"
                        : "translate-x-1"
                    }`}
                  />
                </span>
              </button>
            </div>
          </div>

          {!handsFreeUnsupported && (
            <div className="pt-4">
              <button
                type="button"
                aria-expanded={advancedOpen}
                onClick={() => setAdvancedOpen((prev) => !prev)}
                className="inline-flex min-h-[44px] items-center text-[14px] font-semibold text-[#1F3A8A] hover:underline"
              >
                {t("settings.micSection")}
              </button>

              {advancedOpen && (
                <div className="mt-3 space-y-3 rounded-xl bg-[#FAFAF9] p-4 ring-1 ring-slate-900/[0.05]">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <label
                      id="settings-mic-label"
                      htmlFor="settings-mic-select"
                      className="shrink-0 text-[14px] font-semibold text-[#0F172A]"
                    >
                      {t("settings.micLabel")}
                    </label>
                    <Select
                      id="settings-mic-select"
                      ariaLabel={t("settings.micLabel")}
                      ariaLabelledBy="settings-mic-label"
                      value={manualMicOverrideId || ""}
                      options={[
                        { value: "", label: AUDIO_UI_COPY.systemDefaultLabel },
                        ...scoredCandidates.map((c) => ({
                          value: c.deviceId,
                          label: c.label,
                        })),
                      ]}
                      onChange={(val) => onSelectMic(val)}
                      triggerClassName="min-h-[44px] w-full rounded-full bg-white px-4 py-2 text-[14px] font-medium text-[#0F172A] ring-1 ring-slate-900/10 sm:w-auto sm:min-w-0 sm:flex-1"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => void onRunMicTest()}
                      disabled={micTestRunning}
                      className="inline-flex min-h-[44px] shrink-0 items-center rounded-full bg-[#E8EDF9] px-4 text-[14px] font-semibold text-[#1F3A8A] transition-colors hover:bg-[#DCE4F7] disabled:opacity-60"
                    >
                      {micTestRunning
                        ? t("settings.micTesting")
                        : t("settings.micTestBtn")}
                    </button>
                    {(micTestRunning || micTestMessage) && (
                      <div className="flex w-full min-w-0 flex-1 items-center gap-2.5 sm:w-auto sm:min-w-[180px]">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
                          <div
                            className="h-full rounded-full bg-[#1F3A8A] transition-[width] duration-75"
                            style={{
                              width: `${Math.min(
                                100,
                                Math.round(micTestVolume * 800)
                              )}%`,
                            }}
                          />
                        </div>
                        {micTestMessage && (
                          <span className="text-[14px] font-medium text-[#0F172A]">
                            {micTestMessage}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <p className="text-[13px] leading-relaxed text-[#475569]">
                    {AUDIO_UI_COPY.browserWakeNote}
                    {systemDefaultCand ? `: ${systemDefaultCand.label}. ` : ". "}
                    {AUDIO_UI_COPY.browserWakeHowTo}
                  </p>

                  {isDebugMode && (
                    <label className="flex cursor-pointer items-center gap-2 text-[13px] text-[#475569]">
                      <input
                        type="checkbox"
                        checked={audioProcOn}
                        onChange={(e) => {
                          const next = e.target.checked;
                          setAudioProcOn(next);
                          setAudioProcessingEnabled(next);
                          console.info("[audio-debug] audioProcessing:", next);
                        }}
                        className="h-4 w-4 accent-[#1F3A8A]"
                      />
                      <span>{AUDIO_UI_COPY.debugProcessingToggle}</span>
                    </label>
                  )}

                  {isBt && null}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Device Preferences & Reset Section */}
      <section className="rounded-2xl bg-white p-4 shadow-[0_2px_12px_rgb(0,0,0,0.03)] ring-1 ring-slate-900/[0.05] sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8EDF9] text-[#1F3A8A]">
              <SlidersHorizontal className="h-5 w-5" strokeWidth={1.75} />
            </span>
            <div>
              <h2 className="text-[22px] font-bold tracking-tight text-[#0F172A]">
                {ui.settingsSectionPrivacy}
              </h2>
              <p className="mt-0.5 text-[14px] text-[#475569]">
                {ui.settingsPrivacyNote}
              </p>
            </div>
          </div>

          {!confirmReset && (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 self-start rounded-full bg-[#FDECEA] px-4 text-[14px] font-semibold text-[#B42318] transition-colors duration-150 hover:bg-[#FADBD8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B42318] sm:self-center"
            >
              <RotateCcw className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>{ui.resetSettings}</span>
            </button>
          )}
        </div>

        {confirmReset && (
          <div className="mt-5 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[14px] font-medium text-[#0F172A]">
              {ui.resetConfirm}
            </p>
            <div className="flex shrink-0 flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  onResetSettings();
                  setConfirmReset(false);
                }}
                className="inline-flex min-h-[44px] items-center rounded-full bg-[#B42318] px-4 text-[14px] font-semibold text-white transition-colors hover:bg-[#911B12]"
              >
                {ui.resetSettings}
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="inline-flex min-h-[44px] items-center rounded-full bg-[#FAFAF9] px-4 text-[14px] font-semibold text-[#475569] ring-1 ring-slate-900/10 transition-colors hover:bg-[#F3F1EB]"
              >
                {ui.cancel}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
