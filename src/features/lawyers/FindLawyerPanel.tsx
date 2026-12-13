"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle } from "lucide-react";
import Select from "@/components/ui/Select";
import Combobox from "@/components/ui/Combobox";
import { startWavRecording } from "@/lib/audio-recorder";
import {
  isWebSpeechSupported,
  startBrowserSpeechRecognition,
} from "@/lib/speech-client";
import type { ScreenVoiceHandler } from "@/lib/voice-guided";
import type { LanguageCode } from "@/lib/types";
import { LAWYER_UI_COPY } from "@/lib/i18n/lawyer-copy";
import {
  getCitiesForState,
  getStateDropdownOptions,
  INDIA_STATE_CODES,
  type LawyerSearchResponse,
} from "@/lib/lawyers";
import {
  applyVoiceTranscriptToForm,
  buildDeepLinkFallbackResult,
  buildFirstMeetingSummary,
  COURT_LEVEL_OPTIONS,
  createEmptyLawyerForm,
  formatFormConfirmationLine,
  getNextMissingFormField,
  PROBLEM_TYPE_OPTIONS,
  type LawyerChatBotReply,
  type LawyerFormFieldKey,
  type LawyerFormState,
} from "./lawyer-flow";
import {
  LawyerChatCards,
  type LawyerResultsFilterState,
} from "./LawyerChatCards";

export interface FindLawyerPanelProps {
  languageCode: LanguageCode;
  sarvamConfigured: boolean;
  sttConfigured?: boolean;
  onSpeakText: (text: string, replyLanguage?: LanguageCode) => Promise<void>;
  onVoiceStateChange?: (state: "idle" | "listening" | "thinking" | "speaking") => void;
  voiceHandlerRef?: React.MutableRefObject<ScreenVoiceHandler | null>;
  pauseHandsFree?: () => Promise<void>;
  resumeHandsFree?: () => void;
  prefill?: Partial<LawyerFormState> | null;
  autoListenSignal?: number;
  clearSignal?: number;
}

let inMemoryLawyerPanelSession: {
  formState: LawyerFormState;
  resultReply: LawyerChatBotReply | null;
  viewMode: "cards" | "table";
  filters: LawyerResultsFilterState;
} | null = null;

const DEFAULT_FILTERS: LawyerResultsFilterState = {
  withinQuery: "",
  filterCourt: "",
  filterCity: "",
  sortBy: "city_first",
};

export default function FindLawyerPanel({
  languageCode,
  sarvamConfigured,
  sttConfigured,
  onSpeakText,
  onVoiceStateChange,
  voiceHandlerRef,
  pauseHandsFree,
  resumeHandsFree,
  prefill,
  autoListenSignal = 0,
  clearSignal = 0,
}: FindLawyerPanelProps) {
  const [formState, setFormState] = useState<LawyerFormState>(() => {
    if (prefill && (prefill.problem || prefill.stateCode || prefill.city)) {
      return { ...createEmptyLawyerForm(), ...prefill };
    }
    if (inMemoryLawyerPanelSession?.formState) {
      return inMemoryLawyerPanelSession.formState;
    }
    return {
      ...createEmptyLawyerForm(),
      ...(prefill || {}),
    };
  });
  const formRef = useRef<LawyerFormState>(formState);
  formRef.current = formState;

  const [highlightedFields, setHighlightedFields] = useState<LawyerFormFieldKey[]>([]);
  const [confirmPrompt, setConfirmPrompt] = useState<string | null>(null);
  const [activeMissingField, setActiveMissingField] = useState<LawyerFormFieldKey | null>(null);
  const [localListening, setLocalListening] = useState(false);
  const [searching, setSearching] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resultReply, setResultReply] = useState<LawyerChatBotReply | null>(
    () => inMemoryLawyerPanelSession?.resultReply ?? null
  );
  const [viewMode, setViewMode] = useState<"cards" | "table">(
    () => inMemoryLawyerPanelSession?.viewMode ?? "cards"
  );
  const [filters, setFilters] = useState<LawyerResultsFilterState>(
    () => inMemoryLawyerPanelSession?.filters ?? DEFAULT_FILTERS
  );

  useEffect(() => {
    inMemoryLawyerPanelSession = { formState, resultReply, viewMode, filters };
  }, [formState, resultReply, viewMode, filters]);

  const recorderStopRef = useRef<(() => Promise<void>) | null>(null);
  const browserSpeechStopRef = useRef<{ stop: () => void } | null>(null);
  const expectedFieldRef = useRef<LawyerFormFieldKey | null>(null);
  expectedFieldRef.current = activeMissingField;

  const problemContainerRef = useRef<HTMLDivElement | null>(null);
  const stateContainerRef = useRef<HTMLDivElement | null>(null);
  const cityContainerRef = useRef<HTMLDivElement | null>(null);

  const speechSupported = useMemo(() => {
    if (typeof window === "undefined") return true;
    return Boolean(
      isWebSpeechSupported() ||
        (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia)
    );
  }, []);

  const stateOptions = useMemo(() => getStateDropdownOptions(), []);
  const cityOptions = useMemo(
    () => getCitiesForState(formState.stateCode),
    [formState.stateCode]
  );

  // Sync incoming prefill (e.g., from fraud/salary/consumer chat or wake phrase)
  useEffect(() => {
    if (!prefill) return;
    setFormState((prev) => {
      const nextStateCode = prefill.stateCode ?? prev.stateCode;
      const stateChanged = Boolean(prefill.stateCode && prefill.stateCode !== prev.stateCode);
      const stateName =
        prefill.stateName ||
        INDIA_STATE_CODES.find((s) => s.code === nextStateCode)?.name ||
        prev.stateName;
      return {
        ...prev,
        ...prefill,
        stateCode: nextStateCode,
        stateName,
        city: prefill.city !== undefined ? prefill.city : stateChanged ? "" : prev.city,
      };
    });
  }, [prefill]);

  // Reset on "Clear my data"
  useEffect(() => {
    if (clearSignal === 0) return;
    inMemoryLawyerPanelSession = null;
    setFormState(createEmptyLawyerForm());
    setHighlightedFields([]);
    setConfirmPrompt(null);
    setActiveMissingField(null);
    setErrorMsg(null);
    setResultReply(null);
    setViewMode("cards");
    setFilters(DEFAULT_FILTERS);
  }, [clearSignal]);

  const flashHighlights = useCallback((fields: LawyerFormFieldKey[]) => {
    if (fields.length === 0) return;
    setHighlightedFields(fields);
    window.setTimeout(() => {
      setHighlightedFields((curr) => curr.filter((f) => !fields.includes(f)));
    }, 2200);
  }, []);

  const focusFieldDropdown = useCallback((field: LawyerFormFieldKey) => {
    const targetRef =
      field === "problem"
        ? problemContainerRef
        : field === "stateCode"
        ? stateContainerRef
        : field === "city"
        ? cityContainerRef
        : null;
    const btn = targetRef?.current?.querySelector("button");
    if (btn) {
      btn.focus({ preventScroll: false });
    }
  }, []);

  const runLawyerSearch = useCallback(
    async (formSnapshot: LawyerFormState, skipSpeak = false) => {
      if (!formSnapshot.problem || !formSnapshot.stateCode) {
        const missing = getNextMissingFormField(formSnapshot);
        if (missing) {
          setActiveMissingField(missing);
          const askText =
            missing === "problem"
              ? LAWYER_UI_COPY.askMissingProblem
              : missing === "stateCode"
              ? LAWYER_UI_COPY.askMissingState
              : LAWYER_UI_COPY.askMissingCity;
          setConfirmPrompt(askText);
          focusFieldDropdown(missing);
          if (!skipSpeak) {
            await onSpeakText(askText, languageCode);
          }
        }
        return;
      }

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setErrorMsg(LAWYER_UI_COPY.offlineError);
        const offlineResult = buildDeepLinkFallbackResult(
          {
            stateCode: formSnapshot.stateCode,
            stateName: formSnapshot.stateName,
          },
          "upstream",
          LAWYER_UI_COPY.offlineError
        );
        setResultReply({
          kind: "results",
          draft: {
            problem: formSnapshot.problem,
            stateCode: formSnapshot.stateCode,
            stateName: formSnapshot.stateName,
            location: formSnapshot.city || formSnapshot.stateName,
            courtLevel: formSnapshot.courtLevel,
          },
          searchResult: offlineResult,
          meetingSummary: buildFirstMeetingSummary({
            problem: formSnapshot.problem,
            stateCode: formSnapshot.stateCode,
            stateName: formSnapshot.stateName,
            location: formSnapshot.city || formSnapshot.stateName,
            courtLevel: formSnapshot.courtLevel,
          }),
        });
        return;
      }

      setSearching(true);
      setErrorMsg(null);
      setConfirmPrompt(null);
      setActiveMissingField(null);

      const draftPayload = {
        problem: formSnapshot.problem,
        location:
          formSnapshot.city && formSnapshot.city !== "Not sure"
            ? formSnapshot.city
            : formSnapshot.stateName,
        stateCode: formSnapshot.stateCode,
        stateName: formSnapshot.stateName,
        courtLevel: formSnapshot.courtLevel,
      };

      let searchResult: LawyerSearchResponse;
      try {
        const res = await fetch("/api/lawyers/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(draftPayload),
        });
        searchResult = (await res.json()) as LawyerSearchResponse;
      } catch {
        searchResult = buildDeepLinkFallbackResult(
          draftPayload,
          "upstream",
          LAWYER_UI_COPY.offlineError
        );
      } finally {
        setSearching(false);
      }

      setResultReply({
        kind: "results",
        draft: draftPayload,
        searchResult,
        meetingSummary: buildFirstMeetingSummary(draftPayload),
      });

      const spoken =
        searchResult.lawyers.length > 0
          ? `Found ${searchResult.lawyers.length} advocate profiles from eCourtsIndia.`
          : LAWYER_UI_COPY.noResultsMessage;
      if (!skipSpeak) {
        await onSpeakText(spoken, languageCode);
      }
      return spoken;
    },
    [focusFieldDropdown, languageCode, onSpeakText]
  );

  const logLawyerVoiceDebug = useCallback(
    (event: string, detail: Record<string, unknown>) => {
      if (typeof window !== "undefined" && window.location.search.includes("debug=1")) {
        console.info("[lawyer-voice]", {
          event,
          screenOwner: "lawyer",
          ...detail,
        });
      }
    },
    []
  );

  const handleTranscriptInput = useCallback(
    async (transcript: string, replyLang?: LanguageCode, fromHandsFree = false) => {
      const targetLang = replyLang || languageCode;
      setErrorMsg(null);

      const outcome = applyVoiceTranscriptToForm(
        transcript,
        formRef.current,
        expectedFieldRef.current
      );

      logLawyerVoiceDebug("transcript", {
        recognizerState: fromHandsFree ? "hands-free" : "manual",
        rawTranscript: transcript,
        extractedFields: outcome.nextForm,
        command: outcome.command,
        unclear: outcome.unclear,
      });

      if (outcome.unclear) {
        setConfirmPrompt(LAWYER_UI_COPY.unclearTranscript);
        if (!fromHandsFree) {
          await onSpeakText(LAWYER_UI_COPY.unclearTranscript, targetLang);
        }
        return {
          ok: false,
          reply: LAWYER_UI_COPY.unclearTranscript,
          replyLanguage: targetLang,
          continueFollowUp: true,
        };
      }

      if (outcome.command === "search") {
        const spoken = await runLawyerSearch(formRef.current, fromHandsFree);
        return {
          ok: true,
          reply: spoken || LAWYER_UI_COPY.searchStarted,
          replyLanguage: targetLang,
          continueFollowUp: false,
        };
      }

      if (outcome.command === "change_details") {
        setConfirmPrompt(LAWYER_UI_COPY.askMissingProblem);
        setActiveMissingField("problem");
        focusFieldDropdown("problem");
        if (!fromHandsFree) {
          await onSpeakText(LAWYER_UI_COPY.askMissingProblem, targetLang);
        }
        return {
          ok: true,
          reply: LAWYER_UI_COPY.askMissingProblem,
          replyLanguage: targetLang,
          continueFollowUp: true,
        };
      }

      setFormState(outcome.nextForm);
      formRef.current = outcome.nextForm;
      flashHighlights(outcome.changedFields);

      if (outcome.command === "start_over") {
        setResultReply(null);
        setConfirmPrompt(LAWYER_UI_COPY.askMissingProblem);
        setActiveMissingField("problem");
        focusFieldDropdown("problem");
        if (!fromHandsFree) {
          await onSpeakText(LAWYER_UI_COPY.askMissingProblem, targetLang);
        }
        return {
          ok: true,
          reply: LAWYER_UI_COPY.askMissingProblem,
          replyLanguage: targetLang,
          continueFollowUp: true,
        };
      }

      const missing = getNextMissingFormField(outcome.nextForm);
      if (missing) {
        setActiveMissingField(missing);
        const prompt =
          missing === "problem"
            ? LAWYER_UI_COPY.askMissingProblem
            : missing === "stateCode"
            ? LAWYER_UI_COPY.askMissingState
            : LAWYER_UI_COPY.askMissingCity;
        setConfirmPrompt(prompt);
        focusFieldDropdown(missing);
        if (!fromHandsFree) {
          await onSpeakText(prompt, targetLang);
        }
        return {
          ok: true,
          reply: prompt,
          replyLanguage: targetLang,
          continueFollowUp: true,
        };
      }

      setActiveMissingField(null);
      const confirmLine = formatFormConfirmationLine(outcome.nextForm);
      setConfirmPrompt(confirmLine);
      if (!fromHandsFree) {
        await onSpeakText(confirmLine, targetLang);
      }
      return {
        ok: true,
        reply: confirmLine,
        replyLanguage: targetLang,
        continueFollowUp: true,
      };
    },
    [flashHighlights, focusFieldDropdown, languageCode, onSpeakText, runLawyerSearch]
  );

  const stopManualMic = useCallback(async () => {
    if (recorderStopRef.current) {
      await recorderStopRef.current();
      recorderStopRef.current = null;
    }
    if (browserSpeechStopRef.current) {
      browserSpeechStopRef.current.stop();
      browserSpeechStopRef.current = null;
    }
    setLocalListening(false);
    onVoiceStateChange?.("idle");
    resumeHandsFree?.();
  }, [onVoiceStateChange, resumeHandsFree]);

  const startManualMic = useCallback(async () => {
    if (!speechSupported) {
      setErrorMsg(LAWYER_UI_COPY.micUnsupported);
      return;
    }
    if (localListening) {
      await stopManualMic();
      return;
    }
    setErrorMsg(null);
    await pauseHandsFree?.();
    setLocalListening(true);
    onVoiceStateChange?.("listening");
    logLawyerVoiceDebug("mic-start", { recognizerState: "listening" });

    const canUseSttApi = sarvamConfigured || sttConfigured;
    const processRecordedBlob = async (blob: Blob) => {
      recorderStopRef.current = null;
      setLocalListening(false);
      if (blob.size < 2000) {
        onVoiceStateChange?.("idle");
        setErrorMsg(LAWYER_UI_COPY.noSpeechDetected);
        resumeHandsFree?.();
        return;
      }
      onVoiceStateChange?.("thinking");
      try {
        const fd = new FormData();
        fd.append("file", blob, "recording.wav");
        fd.append("language_code", "unknown");
        const res = await fetch("/api/stt", { method: "POST", body: fd });
        const data = (await res.json()) as { transcript?: string };
        const text = (data.transcript || "").trim();
        if (!text) {
          onVoiceStateChange?.("idle");
          setErrorMsg(LAWYER_UI_COPY.noSpeechDetected);
        } else {
          await handleTranscriptInput(text, languageCode);
          onVoiceStateChange?.("idle");
        }
      } catch (err) {
        onVoiceStateChange?.("idle");
        logLawyerVoiceDebug("stt-error", {
          error: err instanceof Error ? err.message : "unknown",
        });
        setErrorMsg(LAWYER_UI_COPY.noSpeechDetected);
      } finally {
        resumeHandsFree?.();
      }
    };

    if (canUseSttApi) {
      try {
        const handle = await startWavRecording(async (blob) => {
          await processRecordedBlob(blob);
        });
        recorderStopRef.current = async () => {
          const blob = await handle.stop();
          await processRecordedBlob(blob);
        };
        return;
      } catch (err) {
        setLocalListening(false);
        onVoiceStateChange?.("idle");
        const denied = err instanceof Error && /permission|notallowed/i.test(err.name + err.message);
        logLawyerVoiceDebug("mic-error", {
          error: err instanceof Error ? err.message : "unknown",
        });
        setErrorMsg(denied ? LAWYER_UI_COPY.micDenied : LAWYER_UI_COPY.micUnsupported);
        resumeHandsFree?.();
        return;
      }
    }

    if (isWebSpeechSupported()) {
      const launchBrowserRecognition = (retrying = false) => {
        try {
          const rec = startBrowserSpeechRecognition(
            languageCode,
            (finalText) => {
              browserSpeechStopRef.current = null;
              setLocalListening(false);
              if (finalText.trim()) {
                onVoiceStateChange?.("thinking");
                void handleTranscriptInput(finalText, languageCode).finally(() => {
                  onVoiceStateChange?.("idle");
                  resumeHandsFree?.();
                });
              } else {
                onVoiceStateChange?.("idle");
                setErrorMsg(LAWYER_UI_COPY.noSpeechDetected);
                resumeHandsFree?.();
              }
            },
            (errText) => {
              browserSpeechStopRef.current = null;
              if (
                !retrying &&
                /InvalidStateError|already\s*started/i.test(errText)
              ) {
                logLawyerVoiceDebug("recognizer-restart", { error: errText });
                launchBrowserRecognition(true);
                return;
              }
              setLocalListening(false);
              onVoiceStateChange?.("idle");
              logLawyerVoiceDebug("recognizer-error", { error: errText });
              setErrorMsg(
                /not-allowed|permission/i.test(errText)
                  ? LAWYER_UI_COPY.micDenied
                  : LAWYER_UI_COPY.noSpeechDetected
              );
              resumeHandsFree?.();
            }
          );
          browserSpeechStopRef.current = rec;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (!retrying && /InvalidStateError|already\s*started/i.test(msg)) {
            browserSpeechStopRef.current?.stop();
            browserSpeechStopRef.current = null;
            launchBrowserRecognition(true);
            return;
          }
          setLocalListening(false);
          onVoiceStateChange?.("idle");
          logLawyerVoiceDebug("recognizer-exception", { error: msg });
          setErrorMsg(LAWYER_UI_COPY.noSpeechDetected);
          resumeHandsFree?.();
        }
      };
      launchBrowserRecognition(false);
      return;
    }

    setLocalListening(false);
    onVoiceStateChange?.("idle");
    setErrorMsg(LAWYER_UI_COPY.micUnsupported);
    resumeHandsFree?.();
  }, [
    handleTranscriptInput,
    languageCode,
    localListening,
    logLawyerVoiceDebug,
    onVoiceStateChange,
    pauseHandsFree,
    resumeHandsFree,
    sarvamConfigured,
    speechSupported,
    stopManualMic,
    sttConfigured,
  ]);

  const handleTranscriptRef = useRef(handleTranscriptInput);
  handleTranscriptRef.current = handleTranscriptInput;
  const startManualMicRef = useRef(startManualMic);
  startManualMicRef.current = startManualMic;
  const stopManualMicRef = useRef(stopManualMic);
  stopManualMicRef.current = stopManualMic;
  const localListeningRef = useRef(localListening);
  localListeningRef.current = localListening;

  // Match CaseStatusPanel: register voiceHandlerRef stably with cleanup on unmount (StrictMode safe)
  useEffect(() => {
    if (!voiceHandlerRef) return;
    voiceHandlerRef.current = {
      onWake: () => "",
      onTranscript: async (transcript, replyLang) =>
        await handleTranscriptRef.current(transcript, replyLang, true),
      onTapOrb: () => {
        if (localListeningRef.current) {
          void stopManualMicRef.current();
        } else {
          void startManualMicRef.current();
        }
      },
      cancel: () => {
        if (recorderStopRef.current) void recorderStopRef.current();
        browserSpeechStopRef.current?.stop();
        setLocalListening(false);
        onVoiceStateChange?.("idle");
      },
    };
    return () => {
      voiceHandlerRef.current = null;
    };
  }, [onVoiceStateChange, voiceHandlerRef]);

  useEffect(() => {
    if (autoListenSignal === 0) return;
    const timer = window.setTimeout(() => {
      if (speechSupported) {
        void startManualMicRef.current();
      }
    }, 250);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoListenSignal]);

  const handleFormFieldChange = (key: LawyerFormFieldKey, value: string) => {
    setErrorMsg(null);
    setFormState((prev) => {
      const next: LawyerFormState = { ...prev };
      if (key === "problem") next.problem = value;
      if (key === "stateCode") {
        next.stateCode = value;
        next.stateName = INDIA_STATE_CODES.find((s) => s.code === value)?.name || "";
        // Changing state clears city so we never keep a mismatched city
        next.city = "";
      }
      if (key === "city") next.city = value;
      if (key === "courtLevel") next.courtLevel = value;
      formRef.current = next;

      const nextMissing = getNextMissingFormField(next);
      setActiveMissingField(nextMissing);
      return next;
    });
  };

  const isHighlighted = (field: LawyerFormFieldKey) => highlightedFields.includes(field);
  const canSearch = Boolean(formState.problem && formState.stateCode);

  const activeChips: string[] = useMemo(() => {
    if (!activeMissingField) return [];
    if (activeMissingField === "problem") {
      return PROBLEM_TYPE_OPTIONS.map((o) => o.label);
    }
    if (activeMissingField === "city" && formState.stateCode) {
      return cityOptions.slice(0, 8).map((c) => c.label);
    }
    return [];
  }, [activeMissingField, cityOptions, formState.stateCode]);

  const recordsTriggerClass =
    "min-h-[44px] w-full rounded-[10px] border border-[#E7E4DD] bg-[#FAFAF9] px-3 text-[14px] text-[#0F172A] hover:bg-white focus:border-[#1F3A8A] focus:bg-white";

  return (
    <div className="space-y-6">
      {/* Card 2: Form card matching CaseStatusPanel CNR card */}
      <section className="rounded-[12px] border border-[#E7E4DD] bg-white p-4 sm:p-6">
        <h2 className="font-heading text-[24px] font-semibold leading-snug text-[#1B1A17]">
          {LAWYER_UI_COPY.screenTitle}
        </h2>
        <p className="mt-1 text-[14px] text-[#6B6860]">{LAWYER_UI_COPY.formSubtitle}</p>

        {!speechSupported && (
          <div
            role="status"
            className="mt-3 rounded-[8px] border border-amber-200 bg-amber-50 p-3 text-[14px] text-amber-900"
          >
            {LAWYER_UI_COPY.micUnsupported}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runLawyerSearch(formState);
          }}
          className="mt-4 space-y-4"
        >
          <div
            ref={problemContainerRef}
            className={`rounded-[8px] transition-all ${
              isHighlighted("problem") ? "ring-2 ring-emerald-500 ring-offset-2" : ""
            }`}
          >
            <label
              htmlFor="lawyer-problem"
              className="mb-1.5 block text-[14px] font-semibold text-[#1B1A17]"
            >
              {LAWYER_UI_COPY.problemLabel}
            </label>
            <Select
              id="lawyer-problem"
              ariaLabel={LAWYER_UI_COPY.problemLabel}
              value={formState.problem}
              options={PROBLEM_TYPE_OPTIONS}
              placeholder={LAWYER_UI_COPY.problemPlaceholder}
              onChange={(val) => handleFormFieldChange("problem", val)}
              triggerClassName={recordsTriggerClass}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div
              ref={stateContainerRef}
              className={`min-w-0 rounded-[10px] transition-all ${
                isHighlighted("stateCode") ? "ring-2 ring-emerald-500 ring-offset-2" : ""
              }`}
            >
              <label
                htmlFor="lawyer-state"
                className="mb-1.5 block text-[14px] font-semibold text-[#0F172A]"
              >
                {LAWYER_UI_COPY.stateLabel}
              </label>
              <Combobox
                id="lawyer-state"
                ariaLabel={LAWYER_UI_COPY.stateLabel}
                value={formState.stateCode}
                options={stateOptions}
                placeholder={LAWYER_UI_COPY.statePlaceholder}
                searchPlaceholder={LAWYER_UI_COPY.statePlaceholder}
                onChange={(val) => handleFormFieldChange("stateCode", val)}
                triggerClassName={recordsTriggerClass}
              />
            </div>

            <div
              ref={cityContainerRef}
              className={`min-w-0 rounded-[10px] transition-all ${
                isHighlighted("city") ? "ring-2 ring-emerald-500 ring-offset-2" : ""
              }`}
            >
              <label
                htmlFor="lawyer-city"
                className="mb-1.5 block text-[14px] font-semibold text-[#0F172A]"
              >
                {LAWYER_UI_COPY.cityLabel}
              </label>
              <Combobox
                id="lawyer-city"
                ariaLabel={LAWYER_UI_COPY.cityLabel}
                value={formState.city}
                options={cityOptions}
                disabled={!formState.stateCode}
                disabledHint={!formState.stateCode ? LAWYER_UI_COPY.cityDisabledHint : undefined}
                placeholder={LAWYER_UI_COPY.cityPlaceholder}
                searchPlaceholder={LAWYER_UI_COPY.cityPlaceholder}
                onChange={(val) => handleFormFieldChange("city", val)}
                triggerClassName={recordsTriggerClass}
              />
            </div>
          </div>

          <div
            className={`min-w-0 rounded-[10px] transition-all ${
              isHighlighted("courtLevel") ? "ring-2 ring-emerald-500 ring-offset-2" : ""
            }`}
          >
            <label
              htmlFor="lawyer-court"
              className="mb-1.5 block text-[14px] font-semibold text-[#0F172A]"
            >
              {LAWYER_UI_COPY.courtLevelLabel}
            </label>
            <Select
              id="lawyer-court"
              ariaLabel={LAWYER_UI_COPY.courtLevelLabel}
              value={formState.courtLevel}
              options={COURT_LEVEL_OPTIONS}
              onChange={(val) => handleFormFieldChange("courtLevel", val)}
              triggerClassName={recordsTriggerClass}
            />
          </div>

          <button
            type="submit"
            disabled={!canSearch || searching}
            className="min-h-[48px] w-full rounded-[8px] bg-[#1F3A8A] px-4 text-[16px] font-semibold text-white transition-colors duration-150 hover:bg-[#172D6B] active:bg-[#132559] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] focus-visible:ring-offset-2 disabled:opacity-45"
          >
            {searching ? LAWYER_UI_COPY.searchingButton : LAWYER_UI_COPY.findLawyersButton}
          </button>
        </form>

        {errorMsg && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-[8px] border border-[#B42318]/30 bg-[#FDECEA] p-3 text-[14px] font-medium text-[#B42318]"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        <p className="mt-4 text-[14px] text-[#6B6860]">{LAWYER_UI_COPY.formFooterNote}</p>
      </section>

      {/* Results below the form card */}
      {resultReply && (
        <section
          aria-live="polite"
          className="rounded-[12px] border border-[#E7E4DD] bg-white p-4 sm:p-6"
        >
          <LawyerChatCards
            reply={resultReply}
            onQuickReply={(txt) => void handleTranscriptInput(txt, languageCode)}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            filters={filters}
            onFiltersChange={setFilters}
          />
        </section>
      )}
    </div>
  );
}
