"use client";

import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import {
  AlertTriangle,
  Briefcase,
  Check,
  ClipboardCopy,
  Download,
  ExternalLink,
  HelpCircle,
  ImagePlus,
  Info,
  Link2,
  Loader2,
  Package,
  Phone,
  PhoneCall,
  Printer,
  QrCode,
  ShieldAlert,
  SkipForward,
  TrendingUp,
  UserX,
  Volume2,
} from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import CapturedDrawer from "@/features/cyber/CapturedDrawer";
import CyberVoiceStage from "@/features/cyber/CyberVoiceStage";
import {
  CYBER_FLOW_TIMEOUTS,
  cyberFlowReducer,
  getTimeoutForState,
  initialCyberFlowContext,
  type CyberFlowCause,
  type CyberFlowContext,
  type CyberFlowEvent,
} from "@/features/cyber/flow";
import {
  CYBER_CATEGORIES,
  CYBER_QUESTION_TREE,
  CYBER_VOICE_LANGUAGES,
  GUIDANCE_PLANS,
  extractFieldsFromText,
  formatAnswerForField,
  getCategoryMeta,
  getNextQuestion,
  getProgressCounts,
  isRecentLossText,
  type CapturedAnswer,
  type CyberCategoryId,
  type QuestionConfig,
} from "@/features/cyber/question-engine";
import { getCyberResponse, type CyberResponseAction } from "@/features/cyber/responses";
import { CyberFlowTrace, type CyberTraceEvent } from "@/features/cyber/trace";
import type { CyberCaseDraft, CyberPartner } from "@/features/cyber/types";
import { startWavRecording, type RecorderHandle } from "@/lib/audio-recorder";
import {
  buildBankLetter,
  buildPortalFields,
  parseCyberCommand,
} from "@/lib/cyber/builders";
import { MAX_DESCRIPTION_CHARS, extractHeuristicDraft, fillEmptyFields } from "@/lib/cyber/extract";
import { CYBER_FACTS } from "@/lib/cyber/facts";
import { findPartner } from "@/lib/cyber/partners";
import { detectSensitiveCredential } from "@/lib/spoken-numbers";
import {
  startBrowserSpeechRecognition,
  stopSpeaking,
  type BrowserSpeechHandle,
} from "@/lib/speech-client";
import type { LanguageCode } from "@/lib/types";
import type { ScreenVoiceHandler } from "@/lib/voice-guided";

const MAX_CLIP_SECONDS = 28;
const FLOW_STAGE_LABELS = [
  "Tell us what happened",
  "Answer a few questions",
  "Confirm details",
  "Your next steps",
] as const;

type GuidedStage = 0 | 1 | 2 | 3;

export interface CyberFraudPanelProps {
  languageCode: LanguageCode;
  onChangeLanguage?: (lang: LanguageCode) => void;
  sarvamConfigured: boolean;
  clearSignal: number;
  onShowToast: (msg: string) => void;
  onSpeakText?: (text: string) => void | Promise<void>;
  pauseHandsFree?: () => Promise<void>;
  resumeHandsFree?: () => void;
  voiceRepliesEnabled: boolean;
  prefill?: { id: number; text: string } | null;
  partnerId?: string | null;
  voiceHandlerRef?: React.MutableRefObject<ScreenVoiceHandler | null>;
}

type CyberCounterEvent =
  | "cyber_visit"
  | "story_submitted"
  | "voice_started"
  | "voice_completed"
  | "details_ready"
  | "portal_copied"
  | "bank_letter_copied"
  | "call_tapped"
  | "reminder_downloaded";

function trackCyberEvent(event: CyberCounterEvent) {
  try {
    void fetch("/api/cyber", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "event", event }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // ignore
  }
}

function todayIso(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function CategoryIcon({ icon }: { icon: string }) {
  switch (icon) {
    case "phone":
      return <PhoneCall className="h-5 w-5" aria-hidden="true" />;
    case "qr":
      return <QrCode className="h-5 w-5" aria-hidden="true" />;
    case "link":
      return <Link2 className="h-5 w-5" aria-hidden="true" />;
    case "shield":
      return <ShieldAlert className="h-5 w-5" aria-hidden="true" />;
    case "trending":
      return <TrendingUp className="h-5 w-5" aria-hidden="true" />;
    case "alert":
      return <AlertTriangle className="h-5 w-5" aria-hidden="true" />;
    case "briefcase":
      return <Briefcase className="h-5 w-5" aria-hidden="true" />;
    case "package":
      return <Package className="h-5 w-5" aria-hidden="true" />;
    case "user":
      return <UserX className="h-5 w-5" aria-hidden="true" />;
    default:
      return <HelpCircle className="h-5 w-5" aria-hidden="true" />;
  }
}

export default function CyberFraudPanel({
  languageCode,
  onChangeLanguage,
  sarvamConfigured,
  clearSignal,
  onShowToast,
  onSpeakText,
  pauseHandsFree,
  resumeHandsFree,
  voiceRepliesEnabled,
  prefill,
  partnerId,
  voiceHandlerRef,
}: CyberFraudPanelProps) {
  const { t, uiLanguage } = useLanguage();

  const [stage, setStage] = useState<GuidedStage>(0);
  const [voiceLang, setVoiceLang] = useState<string>(languageCode);
  const [category, setCategory] = useState<CyberCategoryId>("other");
  const [description, setDescription] = useState("");
  const [draft, setDraft] = useState<CyberCaseDraft | null>(null);
  const [answers, setAnswers] = useState<Record<string, CapturedAnswer>>({});
  const [pendingConfirm, setPendingConfirm] = useState<{
    question: QuestionConfig;
    value: string;
  } | null>(null);

  const [privateMode, setPrivateMode] = useState(false);
  const [privacyInfoOpen, setPrivacyInfoOpen] = useState(false);
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [recentLossAlert, setRecentLossAlert] = useState(false);
  const [safety, setSafety] = useState({ selfHarm: false, emergency: false });
  const [selfHarmPaused, setSelfHarmPaused] = useState(false);
  const [credentialWarn, setCredentialWarn] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showTypeBox, setShowTypeBox] = useState(false);
  const [typedAnswer, setTypedAnswer] = useState("");
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [speakingNow, setSpeakingNow] = useState(false);
  const [liveCaption, setLiveCaption] = useState("");
  const [readingShot, setReadingShot] = useState(false);
  const [editingSummaryField, setEditingSummaryField] = useState<string | null>(null);
  const [editingSummaryVal, setEditingSummaryVal] = useState("");
  const [showFullPortal, setShowFullPortal] = useState(false);

  const recorderRef = useRef<RecorderHandle | null>(null);
  const browserSpeechRef = useRef<BrowserSpeechHandle | null>(null);
  const clipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const captureFinishRef = useRef<((text: string) => void) | null>(null);
  const guideCancelRef = useRef(true);
  const welcomeSpokenRef = useRef(false);
  const lastPrefillIdRef = useRef<number | null>(null);
  const lastClearSignalRef = useRef(clearSignal);
  const shotInputRef = useRef<HTMLInputElement | null>(null);

  const traceRef = useRef<CyberFlowTrace>(new CyberFlowTrace());
  const [traceEvents, setTraceEvents] = useState<readonly CyberTraceEvent[]>([]);
  const [debugTraceOpen, setDebugTraceOpen] = useState(
    () =>
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("debug") === "1"
  );

  const [flowCtx, rawDispatchFlow] = useReducer(
    cyberFlowReducer,
    false,
    initialCyberFlowContext
  );
  const flowCtxRef = useRef<CyberFlowContext>(flowCtx);
  const activeAbortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);
  const handsFreePausedByUsRef = useRef(false);
  const lastTapMsRef = useRef(0);
  const lastSpokenTextRef = useRef("");
  const pendingRetryRef = useRef<(() => void) | null>(null);
  const offlineRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const offlineAttemptRef = useRef(0);
  const [activeCause, setActiveCause] = useState<CyberFlowCause | null>(null);

  useEffect(() => {
    setVoiceLang(languageCode);
  }, [languageCode]);

  const logTrace = useCallback(
    (stateName: string, eventName: string, opts?: { errorCode?: string; ms?: number }) => {
      traceRef.current.push({ state: stateName, event: eventName, ...opts });
    },
    []
  );

  const dispatchFlow = useCallback(
    (event: CyberFlowEvent) => {
      const next = cyberFlowReducer(flowCtxRef.current, event);
      flowCtxRef.current = next;
      rawDispatchFlow(event);
      logTrace(next.state, `flow:${event.type}`, {
        errorCode: next.errorCause ?? undefined,
      });
      return next;
    },
    [logTrace]
  );

  const ensureHandsFreePaused = useCallback(async () => {
    if (handsFreePausedByUsRef.current) return;
    handsFreePausedByUsRef.current = true;
    logTrace(flowCtxRef.current.state, "handsfree:pause");
    await pauseHandsFree?.();
  }, [logTrace, pauseHandsFree]);

  const ensureHandsFreeResumed = useCallback(() => {
    if (!handsFreePausedByUsRef.current) return;
    handsFreePausedByUsRef.current = false;
    logTrace(flowCtxRef.current.state, "handsfree:resume");
    resumeHandsFree?.();
  }, [logTrace, resumeHandsFree]);

  const abortActiveAsync = useCallback(() => {
    if (activeAbortRef.current) {
      activeAbortRef.current.abort();
      activeAbortRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("debug") === "1"
    ) {
      setDebugTraceOpen(true);
    }
    return traceRef.current.subscribe(() => {
      setTraceEvents([...traceRef.current.getAll()]);
    });
  }, []);

  const stopVoice = useCallback(() => {
    const active = !guideCancelRef.current;
    guideCancelRef.current = true;
    abortActiveAsync();
    if (active) stopSpeaking();
    captureFinishRef.current?.("");
    if (clipTimerRef.current) clearTimeout(clipTimerRef.current);
    clipTimerRef.current = null;
    if (offlineRetryTimerRef.current) {
      clearTimeout(offlineRetryTimerRef.current);
      offlineRetryTimerRef.current = null;
    }
    browserSpeechRef.current?.stop();
    browserSpeechRef.current = null;
    if (recorderRef.current) {
      void recorderRef.current.stop();
      recorderRef.current = null;
    }
    setRecording(false);
    setTranscribing(false);
    setSpeakingNow(false);
    ensureHandsFreeResumed();
  }, [abortActiveAsync, ensureHandsFreeResumed]);

  const presentCause = useCallback(
    async (cause: CyberFlowCause, opts: { speak?: boolean; retryFn?: () => void } = {}) => {
      if (!mountedRef.current) return;
      setActiveCause(cause);
      const entry = getCyberResponse(cause, languageCode);
      setError(entry.text);
      if (opts.retryFn) pendingRetryRef.current = opts.retryFn;
      if (
        cause === "offline" ||
        cause === "stt_failed" ||
        cause === "mic_denied" ||
        cause === "mic_not_found" ||
        cause === "mic_busy" ||
        cause === "recording_failed" ||
        cause === "ai_failed"
      ) {
        setShowTypeBox(true);
      }
      if (opts.speak !== false && voiceRepliesEnabled && cause !== "tts_blocked" && onSpeakText) {
        try {
          await onSpeakText(entry.spoken);
        } catch {
          // ignore TTS failures here
        }
      }
    },
    [languageCode, onSpeakText, voiceRepliesEnabled]
  );

  useEffect(() => {
    mountedRef.current = true;
    trackCyberEvent("cyber_visit");
    return () => {
      mountedRef.current = false;
      stopVoice();
    };
  }, [stopVoice]);

  useEffect(() => {
    const onVis = () => {
      logTrace(document.visibilityState, `visibility:${document.visibilityState}`);
      if (document.visibilityState === "hidden") {
        const s = flowCtxRef.current.state;
        if (
          s === "WELCOMING" ||
          s === "LISTENING_STORY" ||
          s === "TRANSCRIBING" ||
          s === "ANALYSING" ||
          s === "READING_SUMMARY" ||
          s === "ASKING" ||
          s === "LISTENING_ANSWER" ||
          s === "CONFIRMING"
        ) {
          stopVoice();
          dispatchFlow({ type: "PAUSE", cause: "tab_paused" });
          setActiveCause("tab_paused");
          setError(getCyberResponse("tab_paused", languageCode).text);
        }
      }
    };
    const onOnline = () => {
      logTrace("online", "network:online");
      if (flowCtxRef.current.errorCause === "offline") {
        offlineAttemptRef.current = 0;
        if (offlineRetryTimerRef.current) {
          clearTimeout(offlineRetryTimerRef.current);
          offlineRetryTimerRef.current = null;
        }
        void presentCause("back_online");
        if (pendingRetryRef.current) {
          const fn = pendingRetryRef.current;
          pendingRetryRef.current = null;
          fn();
        }
      }
    };
    const onOffline = () => {
      logTrace("offline", "network:offline");
      const s = flowCtxRef.current.state;
      if (s === "ANALYSING" || s === "TRANSCRIBING" || s === "LISTENING_ANSWER") {
        abortActiveAsync();
        dispatchFlow({ type: "FAIL", cause: "offline" });
        void presentCause("offline");
      }
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [abortActiveAsync, dispatchFlow, languageCode, logTrace, presentCause, stopVoice]);

  useEffect(() => {
    const timeoutMs = getTimeoutForState(flowCtx.state);
    if (!timeoutMs) return;
    const expectedRunId = flowCtx.runId;
    const timer = setTimeout(() => {
      if (!mountedRef.current || flowCtxRef.current.runId !== expectedRunId) return;
      logTrace(flowCtxRef.current.state, "watchdog:timeout", {
        errorCode: "TIMEOUT",
        ms: timeoutMs,
      });
      abortActiveAsync();
      stopVoice();
      dispatchFlow({ type: "TIMEOUT" });
      void presentCause("timeout");
    }, timeoutMs);
    return () => clearTimeout(timer);
  }, [abortActiveAsync, dispatchFlow, flowCtx.runId, flowCtx.state, logTrace, presentCause, stopVoice]);

  useEffect(() => {
    if (flowCtx.state !== "LISTENING_STORY" && flowCtx.state !== "LISTENING_ANSWER") {
      return;
    }
    const expectedRunId = flowCtx.runId;
    const iv = setInterval(() => {
      if (!mountedRef.current || flowCtxRef.current.runId !== expectedRunId) return;
      const before = flowCtxRef.current.idlePrompts;
      dispatchFlow({ type: "IDLE_TICK" });
      if (before < CYBER_FLOW_TIMEOUTS.MAX_IDLE_PROMPTS) {
        const entry = getCyberResponse("idle_prompt", languageCode);
        setActiveCause("idle_prompt");
        if (voiceRepliesEnabled && onSpeakText) {
          void Promise.resolve(onSpeakText(entry.spoken)).catch(() => undefined);
        }
      } else {
        setShowTypeBox(true);
      }
    }, CYBER_FLOW_TIMEOUTS.IDLE_PROMPT_MS);
    return () => clearInterval(iv);
  }, [dispatchFlow, flowCtx.runId, flowCtx.state, languageCode, onSpeakText, voiceRepliesEnabled]);

  const partner: CyberPartner | null = useMemo(() => findPartner(partnerId), [partnerId]);

  const resetAll = useCallback(() => {
    stopVoice();
    dispatchFlow({ type: "RESET" });
    setStage(0);
    setCategory("other");
    setDescription("");
    setDraft(null);
    setAnswers({});
    setPendingConfirm(null);
    setRecentLossAlert(false);
    setSafety({ selfHarm: false, emergency: false });
    setSelfHarmPaused(false);
    setCredentialWarn(false);
    setActiveCause(null);
    setError(null);
    setLiveCaption("");
    setTypedAnswer("");
    setShowAllCategories(false);
    pendingRetryRef.current = null;
    offlineAttemptRef.current = 0;
  }, [dispatchFlow, stopVoice]);

  useEffect(() => {
    if (lastClearSignalRef.current === clearSignal) return;
    lastClearSignalRef.current = clearSignal;
    resetAll();
  }, [clearSignal, resetAll]);

  const say = useCallback(
    async (text: string, signal?: AbortSignal) => {
      if (!onSpeakText || !voiceRepliesEnabled || !text.trim() || !mountedRef.current || signal?.aborted) {
        return;
      }
      const t0 = Date.now();
      lastSpokenTextRef.current = text;
      logTrace(flowCtxRef.current.state, "tts:start");
      setSpeakingNow(true);
      try {
        await Promise.race([
          Promise.resolve(onSpeakText(text)),
          new Promise<void>((_, reject) => {
            const timer = setTimeout(
              () => reject(new Error("TTS_TIMEOUT")),
              CYBER_FLOW_TIMEOUTS.SPEECH_PLAYBACK_MS
            );
            signal?.addEventListener(
              "abort",
              () => {
                clearTimeout(timer);
                stopSpeaking();
                reject(new Error("ABORTED"));
              },
              { once: true }
            );
          }),
        ]);
        if (mountedRef.current) logTrace(flowCtxRef.current.state, "tts:end", { ms: Date.now() - t0 });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "";
        if (msg === "ABORTED") return;
        logTrace(flowCtxRef.current.state, "tts:error", {
          errorCode: msg === "TTS_TIMEOUT" ? "TIMEOUT" : "TTS_BLOCKED",
          ms: Date.now() - t0,
        });
        if (mountedRef.current) setActiveCause("tts_blocked");
      } finally {
        if (mountedRef.current) setSpeakingNow(false);
      }
    },
    [logTrace, onSpeakText, voiceRepliesEnabled]
  );

  type SttResult =
    | { ok: true; text: string }
    | { ok: false; cause: "rate_limited" | "offline" | "timeout" | "stt_failed" };

  const transcribeBlob = async (blob: Blob, signal?: AbortSignal): Promise<SttResult> => {
    const t0 = Date.now();
    logTrace(flowCtxRef.current.state, "stt:request");
    const ctrl = new AbortController();
    const timeoutId = setTimeout(() => ctrl.abort(), CYBER_FLOW_TIMEOUTS.TRANSCRIBE_TIMEOUT_MS);
    const onParentAbort = () => ctrl.abort();
    signal?.addEventListener("abort", onParentAbort, { once: true });
    try {
      const formData = new FormData();
      formData.append("file", blob, "cyber.wav");
      formData.append("language_code", voiceLang);
      const res = await fetch("/api/stt", { method: "POST", body: formData, signal: ctrl.signal });
      if (!res.ok) {
        logTrace(flowCtxRef.current.state, "stt:error", {
          errorCode: String(res.status),
          ms: Date.now() - t0,
        });
        return { ok: false, cause: res.status === 429 ? "rate_limited" : "stt_failed" };
      }
      const data = (await res.json()) as { transcript?: string };
      const txt = (data.transcript || "").trim();
      logTrace(flowCtxRef.current.state, `stt:result_len_${txt.length}`, { ms: Date.now() - t0 });
      return { ok: true, text: txt };
    } catch (err) {
      const isAbort = err instanceof Error && err.name === "AbortError";
      const offlineNow = typeof navigator !== "undefined" && !navigator.onLine;
      logTrace(flowCtxRef.current.state, "stt:network_error", {
        errorCode: offlineNow ? "OFFLINE" : isAbort ? "TIMEOUT" : "NETWORK",
        ms: Date.now() - t0,
      });
      return {
        ok: false,
        cause: offlineNow ? "offline" : isAbort ? "timeout" : "stt_failed",
      };
    } finally {
      clearTimeout(timeoutId);
      signal?.removeEventListener("abort", onParentAbort);
    }
  };

  const classifyMicError = (err: unknown): CyberFlowCause => {
    const name = err instanceof Error ? err.name : "";
    if (name === "NotAllowedError" || name === "PermissionDeniedError") return "mic_denied";
    if (name === "NotFoundError" || name === "DevicesNotFoundError") return "mic_not_found";
    if (name === "NotReadableError" || name === "TrackStartError") return "mic_busy";
    return "recording_failed";
  };

  const captureOnce = (mode: "story" | "answer", signal?: AbortSignal): Promise<string> =>
    new Promise((resolve) => {
      let settled = false;
      const maxListenMs =
        mode === "story"
          ? CYBER_FLOW_TIMEOUTS.STORY_LISTEN_MAX_MS
          : CYBER_FLOW_TIMEOUTS.ANSWER_LISTEN_MAX_MS;
      const silenceStopMs =
        mode === "story"
          ? CYBER_FLOW_TIMEOUTS.STORY_SILENCE_STOP_MS
          : CYBER_FLOW_TIMEOUTS.ANSWER_SILENCE_STOP_MS;

      const finish = (text: string) => {
        if (settled) return;
        settled = true;
        captureFinishRef.current = null;
        if (clipTimerRef.current) clearTimeout(clipTimerRef.current);
        clipTimerRef.current = null;
        recorderRef.current = null;
        browserSpeechRef.current = null;
        if (mountedRef.current) setRecording(false);
        const cred = detectSensitiveCredential(text);
        if (cred.detected) {
          if (mountedRef.current) {
            setCredentialWarn(true);
            dispatchFlow({ type: "FAIL", cause: "otp_spoken" });
            void presentCause("otp_spoken");
          }
          resolve("");
          return;
        }
        resolve(cred.sanitized);
      };

      if (signal?.aborted) {
        finish("");
        return;
      }
      signal?.addEventListener("abort", () => finish(""), { once: true });

      const startBrowserFallback = () => {
        if (settled || guideCancelRef.current || signal?.aborted) return finish("");
        setRecording(true);
        const handle = startBrowserSpeechRecognition(
          voiceLang as LanguageCode,
          (transcript) => finish(transcript.trim()),
          () => {
            setShowTypeBox(true);
            void presentCause("stt_failed", { speak: false });
            finish("");
          }
        );
        if (!handle) {
          setShowTypeBox(true);
          void presentCause("stt_failed", { speak: false });
          finish("");
          return;
        }
        browserSpeechRef.current = handle;
      };

      captureFinishRef.current = finish;
      if (sarvamConfigured) {
        startWavRecording(
          () => {},
          undefined,
          {
            silenceStopMs,
            noSpeechTimeoutMs: CYBER_FLOW_TIMEOUTS.IDLE_PROMPT_MS,
            onVadStop: (blob, reason) => {
              logTrace(flowCtxRef.current.state, `mic:vad_${reason}`);
              if (reason === "no-speech") return finish("");
              setTranscribing(true);
              dispatchFlow({ type: "SPEECH_CAPTURED" });
              void transcribeBlob(blob, signal).then((res) => {
                if (mountedRef.current) setTranscribing(false);
                if (!res.ok) {
                  if (res.cause === "offline" || res.cause === "rate_limited") {
                    dispatchFlow({ type: "FAIL", cause: res.cause });
                    void presentCause(res.cause);
                    finish("");
                    return;
                  }
                  startBrowserFallback();
                  return;
                }
                dispatchFlow({ type: "TRANSCRIBE_OK" });
                finish(res.text);
              });
            },
          }
        )
          .then((handle) => {
            if (settled || guideCancelRef.current || signal?.aborted) {
              void handle.stop();
              return finish("");
            }
            recorderRef.current = handle;
            setRecording(true);
            logTrace(flowCtxRef.current.state, "mic:recording_started");
            clipTimerRef.current = setTimeout(() => {
              void handle.stop().then((blob) =>
                transcribeBlob(blob, signal).then((res) => {
                  if (!res.ok) startBrowserFallback();
                  else finish(res.text);
                })
              );
            }, Math.min(MAX_CLIP_SECONDS * 1000, maxListenMs));
          })
          .catch((err) => {
            const cause = classifyMicError(err);
            logTrace(flowCtxRef.current.state, "mic:error", { errorCode: cause });
            if (cause === "mic_denied" || cause === "mic_not_found" || cause === "mic_busy") {
              dispatchFlow({ type: "FAIL", cause });
              void presentCause(cause);
              finish("");
              return;
            }
            startBrowserFallback();
          });
        return;
      }
      startBrowserFallback();
    });

  const currentQuestion = useMemo(
    () => (stage === 1 ? getNextQuestion(category, answers) : null),
    [answers, category, stage]
  );

  const progressCounts = useMemo(
    () => getProgressCounts(category, answers),
    [answers, category]
  );

  const scheduleOfflineRetry = useCallback((retryFn: () => void) => {
    pendingRetryRef.current = retryFn;
    const idx = Math.min(
      offlineAttemptRef.current,
      CYBER_FLOW_TIMEOUTS.OFFLINE_BACKOFF_MS.length - 1
    );
    const delay = CYBER_FLOW_TIMEOUTS.OFFLINE_BACKOFF_MS[idx];
    offlineAttemptRef.current += 1;
    if (offlineRetryTimerRef.current) clearTimeout(offlineRetryTimerRef.current);
    offlineRetryTimerRef.current = setTimeout(() => {
      if (!mountedRef.current) return;
      if (typeof navigator !== "undefined" && navigator.onLine) {
        offlineAttemptRef.current = 0;
        retryFn();
      } else {
        scheduleOfflineRetry(retryFn);
      }
    }, delay);
  }, []);

  const handleStorySubmit = async (
    rawStory: string,
    opts: { forceLocalBasics?: boolean; speakNext?: boolean } = {}
  ) => {
    const extracted = extractFieldsFromText(rawStory, languageCode);
    if (extracted.credentialDetected) {
      setCredentialWarn(true);
      void presentCause("otp_spoken");
    }
    const cleanText = extracted.sanitizedText;
    if (!cleanText || loading) return;

    stopVoice();
    setDescription(cleanText);
    if (isRecentLossText(cleanText)) setRecentLossAlert(true);
    setLoading(true);
    setError(null);
    setActiveCause(null);
    dispatchFlow({ type: "SPEECH_CAPTURED" });
    dispatchFlow({ type: "TRANSCRIBE_OK" });

    const ctrl = new AbortController();
    activeAbortRef.current = ctrl;

    let finalDraft: CyberCaseDraft = extracted.draft;
    let chosenCategory = extracted.category;

    try {
      if (!privateMode && !opts.forceLocalBasics) {
        const timer = setTimeout(() => ctrl.abort(), CYBER_FLOW_TIMEOUTS.ANALYSE_TIMEOUT_MS);
        try {
          const res = await fetch("/api/cyber", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "intake",
              description: cleanText,
              languageCode,
              today: todayIso(),
              privateMode: false,
            }),
            signal: ctrl.signal,
          });
          clearTimeout(timer);
          if (res.status === 429) {
            dispatchFlow({ type: "FAIL", cause: "rate_limited" });
            void presentCause("rate_limited", {
              retryFn: () => void handleStorySubmit(cleanText, opts),
            });
            return;
          }
          if (!res.ok) {
            dispatchFlow({ type: "FAIL", cause: "ai_failed" });
            void presentCause("ai_failed", {
              retryFn: () => void handleStorySubmit(cleanText, opts),
            });
            return;
          }
          const data = (await res.json()) as {
            draft?: CyberCaseDraft;
            selfHarm?: boolean;
            emergency?: boolean;
            credentialWarning?: boolean;
          };
          if (data.credentialWarning) setCredentialWarn(true);
          if (data.selfHarm) {
            setSafety({ selfHarm: true, emergency: Boolean(data.emergency) });
            setSelfHarmPaused(true);
            dispatchFlow({ type: "FAIL", cause: "safety_paused" });
            return;
          }
          if (data.emergency) setSafety({ selfHarm: false, emergency: true });
          if (data.draft) {
            finalDraft = fillEmptyFields(extracted.draft, data.draft);
            const catMeta = CYBER_CATEGORIES.find((c) => c.mapsFrom.includes(finalDraft.fraudType));
            if (catMeta) chosenCategory = catMeta.id;
            if (finalDraft.urgency === "call_now") setRecentLossAlert(true);
          }
        } catch (err) {
          clearTimeout(timer);
          if (!mountedRef.current || ctrl.signal.aborted) return;
          const isAbort = err instanceof Error && err.name === "AbortError";
          const offlineNow = typeof navigator !== "undefined" && !navigator.onLine;
          const cause: CyberFlowCause = offlineNow ? "offline" : isAbort ? "timeout" : "ai_failed";
          dispatchFlow({ type: "FAIL", cause });
          const retryFn = () => void handleStorySubmit(cleanText, opts);
          void presentCause(cause, { retryFn });
          if (cause === "offline") scheduleOfflineRetry(retryFn);
          return;
        }
      }

      if (!mountedRef.current) return;
      setDraft(finalDraft);
      setCategory(chosenCategory);
      setAnswers(extracted.answers);
      trackCyberEvent("details_ready");

      const nextQ = getNextQuestion(chosenCategory, extracted.answers);
      dispatchFlow({ type: "ANALYSE_OK", hasMissingQuestions: Boolean(nextQ) });
      setStage(nextQ ? 1 : 2);

      if (opts.speakNext !== false && voiceRepliesEnabled) {
        if (nextQ) {
          await say(nextQ.prompt);
        } else {
          await say("I have captured your details. Please check if everything looks right.");
        }
      }
    } finally {
      if (activeAbortRef.current === ctrl) activeAbortRef.current = null;
      if (mountedRef.current) setLoading(false);
    }
  };

  const commitAnswer = useCallback(
    (question: QuestionConfig, value: string, status: "answered" | "skipped" | "not_sure") => {
      setAnswers((prev) => {
        const next = {
          ...prev,
          [question.field]: {
            field: question.field,
            label: question.label,
            value,
            status,
          },
        };
        const upcoming = getNextQuestion(category, next);
        if (!upcoming) {
          setStage(2);
        } else if (voiceRepliesEnabled) {
          void say(upcoming.prompt);
        }
        return next;
      });
      setPendingConfirm(null);
      setTypedAnswer("");
      setLiveCaption("");
      if (
        status === "answered" &&
        question.inputMode === "date" &&
        isRecentLossText(value)
      ) {
        setRecentLossAlert(true);
      }
    },
    [category, say, voiceRepliesEnabled]
  );

  const handleQuestionResponse = (rawInput: string, skipConfirm = false) => {
    if (!currentQuestion) return;
    const cred = detectSensitiveCredential(rawInput);
    if (cred.detected) {
      setCredentialWarn(true);
      void presentCause("otp_spoken");
      return;
    }
    const clean = cred.sanitized.trim();
    if (!clean) return;

    const cmd = parseCyberCommand(clean);
    if (cmd?.type === "stop") {
      stopVoice();
      dispatchFlow({ type: "PAUSE", cause: "tab_paused" });
      setActiveCause("tab_paused");
      return;
    }
    if (cmd?.type === "skip") {
      commitAnswer(currentQuestion, "", "skipped");
      return;
    }

    if (/don.?t (know|remember|have)/i.test(clean)) {
      commitAnswer(currentQuestion, "Not sure", "not_sure");
      return;
    }

    const formatted = formatAnswerForField(currentQuestion.inputMode, clean);
    if (skipConfirm) {
      commitAnswer(currentQuestion, formatted.value, "answered");
      return;
    }
    // Goal 1: Never auto-send; show what KYR understood and allow quick "Yes / Change"
    setPendingConfirm({ question: currentQuestion, value: formatted.value });
    if (voiceRepliesEnabled) {
      void say(`I understood ${formatted.value}. Is that right?`);
    }
  };

  const handleOrbTap = async () => {
    const now = Date.now();
    if (now - lastTapMsRef.current < 300) return;
    lastTapMsRef.current = now;
    logTrace(flowCtxRef.current.state, "orb:tap");

    setAudioUnlocked(true);
    dispatchFlow({ type: "UNLOCK_AUDIO" });
    setActiveCause(null);
    setError(null);

    if (speakingNow || recording) {
      stopVoice();
      dispatchFlow({ type: "PAUSE", cause: "tab_paused" });
      setActiveCause("tab_paused");
      return;
    }

    abortActiveAsync();
    const ctrl = new AbortController();
    activeAbortRef.current = ctrl;
    const signal = ctrl.signal;

    if (!welcomeSpokenRef.current && stage === 0 && !description) {
      welcomeSpokenRef.current = true;
      trackCyberEvent("voice_started");
      if (voiceRepliesEnabled) {
        dispatchFlow({ type: "START_WELCOME" });
        await ensureHandsFreePaused();
        await say("Hello, I am KYR. Tell me what happened. I will guide you step by step.", signal);
        dispatchFlow({ type: "WELCOME_DONE" });
        if (signal.aborted || !mountedRef.current) {
          ensureHandsFreeResumed();
          return;
        }
      }
    }

    guideCancelRef.current = false;
    dispatchFlow({ type: stage === 0 ? "START_LISTEN_STORY" : "ASK_QUESTION", index: 0 });
    await ensureHandsFreePaused();
    let heard = "";
    try {
      heard = await captureOnce(stage === 0 ? "story" : "answer", signal);
    } finally {
      guideCancelRef.current = true;
      if (activeAbortRef.current === ctrl) activeAbortRef.current = null;
      ensureHandsFreeResumed();
    }

    if (!heard || !mountedRef.current || signal.aborted) return;
    setLiveCaption(heard);

    // Handle confirmation response if waiting on "Yes / Change"
    if (pendingConfirm) {
      const cmd = parseCyberCommand(heard);
      if (cmd?.type === "yes") {
        commitAnswer(pendingConfirm.question, pendingConfirm.value, "answered");
        return;
      }
      if (cmd?.type === "no" || cmd?.type === "correct") {
        setPendingConfirm(null);
        setShowTypeBox(true);
        return;
      }
    }

    if (stage === 0) {
      await handleStorySubmit(heard);
    } else if (stage === 1 && currentQuestion) {
      handleQuestionResponse(heard, false);
    }
  };

  useEffect(() => {
    if (!prefill || prefill.id === lastPrefillIdRef.current) return;
    lastPrefillIdRef.current = prefill.id;
    setAudioUnlocked(true);
    welcomeSpokenRef.current = true;
    const text = prefill.text.slice(0, MAX_DESCRIPTION_CHARS);
    setDescription(text);
    void handleStorySubmit(text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill]);

  useEffect(() => {
    if (!voiceHandlerRef) return;
    voiceHandlerRef.current = {
      onWake: () => null,
      onTranscript: async (transcript) => {
        setLiveCaption(transcript);
        if (stage === 0) {
          await handleStorySubmit(transcript);
          return { ok: true, reply: "", continueFollowUp: false };
        }
        if (stage === 1 && currentQuestion) {
          handleQuestionResponse(transcript, false);
          return { ok: true, reply: "", continueFollowUp: false };
        }
        return { ok: false };
      },
      cancel: () => stopVoice(),
    };
    return () => {
      voiceHandlerRef.current = null;
    };
  });

  const handleScreenshot = async (file: File) => {
    if (file.size > 5 * 1024 * 1024) {
      setError(t("cyber.screenshot.tooLarge"));
      return;
    }
    setReadingShot(true);
    setError(null);
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
      const imageBase64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
      const res = await fetch("/api/cyber", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "screenshot",
          imageBase64,
          mimeType: "image/jpeg",
          languageCode,
        }),
      });
      const data = (await res.json()) as { text?: string | null };
      if (!res.ok || !data.text) {
        setError(t("cyber.screenshot.failed"));
        return;
      }
      const combined = `${description.trimEnd()}\n${data.text}`.trim().slice(0, MAX_DESCRIPTION_CHARS);
      onShowToast(t("cyber.screenshot.added"));
      await handleStorySubmit(combined);
    } catch {
      setError(t("cyber.screenshot.failed"));
    } finally {
      setReadingShot(false);
    }
  };

  const handleResponseAction = (action: CyberResponseAction) => {
    setActiveCause(null);
    setError(null);
    if (action === "retry") {
      if (pendingRetryRef.current) {
        const fn = pendingRetryRef.current;
        pendingRetryRef.current = null;
        fn();
      } else {
        void handleOrbTap();
      }
      return;
    }
    if (action === "type") {
      setShowTypeBox(true);
      return;
    }
    if (action === "basics") {
      if (description.trim()) {
        void handleStorySubmit(description, { forceLocalBasics: true });
      }
      return;
    }
    if (action === "hear" && lastSpokenTextRef.current) {
      void say(lastSpokenTextRef.current);
      return;
    }
    if (action === "resume") {
      dispatchFlow({ type: "RESUME" });
      void handleOrbTap();
    }
  };

  const categoryMeta = getCategoryMeta(category);
  const guidancePlan = GUIDANCE_PLANS[category];
  const mergedDraft: CyberCaseDraft = useMemo(() => {
    const base = draft ?? extractHeuristicDraft(description, { today: new Date(), languageCode });
    return { ...base, fraudType: base.fraudType === "other" ? categoryMeta.defaultFraudType : base.fraudType };
  }, [categoryMeta.defaultFraudType, description, draft, languageCode]);

  const portalFields = useMemo(() => buildPortalFields(mergedDraft), [mergedDraft]);
  const bankLetter = useMemo(
    () =>
      buildBankLetter(mergedDraft, {
        partner,
        todayIso: todayIso(),
        rbiLine: t("cyber.review.bankWindowBody"),
      }),
    [mergedDraft, partner, t]
  );

  const capturedList = useMemo(() => {
    const tree = CYBER_QUESTION_TREE[category] ?? CYBER_QUESTION_TREE.other;
    return tree
      .map((q) => answers[q.field])
      .filter((x): x is CapturedAnswer => Boolean(x));
  }, [answers, category]);

  const summaryPlainText = useMemo(() => {
    const lines = [
      `KYR Cyber Fraud Summary (${todayIso()})`,
      `Type: ${categoryMeta.label}`,
      ...capturedList.map((c) => `${c.label}: ${c.value || c.status}`),
      "",
      "Next steps:",
      ...guidancePlan.steps.map((s, i) => `${i + 1}. ${s}`),
      "",
      "Note: Submit this yourself on cybercrime.gov.in or call 1930. KYR does not file complaints.",
    ];
    return lines.join("\n");
  }, [capturedList, categoryMeta.label, guidancePlan.steps]);

  const copyText = async (text: string, ev?: CyberCounterEvent) => {
    try {
      await navigator.clipboard.writeText(text);
      if (ev) trackCyberEvent(ev);
      onShowToast(t("cyber.copied"));
    } catch {
      // ignore
    }
  };

  const downloadSummaryTxt = () => {
    trackCyberEvent("reminder_downloaded");
    const blob = new Blob([summaryPlainText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kyr-cyber-summary-${todayIso()}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const statusTextLine = recording
    ? "Listening…"
    : loading || transcribing
    ? "Thinking…"
    : speakingNow
    ? "Speaking…"
    : audioUnlocked
    ? "Idle — tap mic to speak"
    : "Tap mic to start";

  const activeResponse = activeCause ? getCyberResponse(activeCause, languageCode) : null;

  if (selfHarmPaused) {
    return (
      <div
        lang={uiLanguage === "xx" ? "en" : uiLanguage}
        role="alert"
        className="mx-auto max-w-2xl space-y-4 rounded-2xl border border-amber-300 bg-amber-50 p-6"
      >
        <h2 className="text-[22px] font-bold text-amber-950">{t("cyber.selfHarmTitle")}</h2>
        <p className="text-[18px] leading-[1.7] text-amber-900">{t("cyber.selfHarmBody")}</p>
        <div className="flex flex-wrap gap-3">
          <a
            href={`tel:${CYBER_FACTS.emergency112.value}`}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#B42318] px-5 py-2.5 text-[16px] font-semibold text-white"
          >
            <Phone className="h-5 w-5" /> 112
          </a>
          <a
            href={`tel:${CYBER_FACTS.nalsa15100.value}`}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#1F3A8A] px-5 py-2.5 text-[16px] font-semibold text-white"
          >
            <Phone className="h-5 w-5" /> 15100
          </a>
          <button
            type="button"
            onClick={() => setSelfHarmPaused(false)}
            className="inline-flex min-h-[44px] items-center rounded-full bg-white px-5 py-2.5 text-[16px] font-semibold text-[#0F172A] ring-1 ring-slate-900/15"
          >
            {t("cyber.selfHarmContinue")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      lang={uiLanguage === "xx" ? "en" : uiLanguage}
      className="mx-auto max-w-2xl space-y-5 pb-12"
    >
      {/* Slim always-visible top progress + language + private mode */}
      <div className="space-y-3 rounded-2xl bg-white p-4 shadow-[0_2px_10px_rgb(0,0,0,0.03)] ring-1 ring-slate-900/[0.06]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[14px] font-bold text-[#1F3A8A]">
            {t("cyber.guided.stepOf4", { step: String(stage + 1), label: FLOW_STAGE_LABELS[stage] })}
          </span>
          <select
            aria-label={t("cyber.guided.voiceLangLabel")}
            value={voiceLang}
            onChange={(e) => {
              const next = e.target.value;
              setVoiceLang(next);
              const meta = CYBER_VOICE_LANGUAGES.find((l) => l.code === next);
              if (meta && onChangeLanguage) onChangeLanguage(meta.i18nCode);
            }}
            className="min-h-[44px] rounded-full border border-slate-200 bg-[#F8FAFC] px-3 text-[14px] font-semibold text-[#0F172A]"
          >
            {CYBER_VOICE_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.nativeLabel} ({l.label})
              </option>
            ))}
          </select>
        </div>

        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
          <div
            className="h-full rounded-full bg-[#1F3A8A] transition-all duration-300"
            style={{ width: `${((stage + 1) / 4) * 100}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-[14px] font-medium text-[#0F172A]">
            <input
              type="checkbox"
              className="h-5 w-5 accent-[#1F3A8A]"
              checked={privateMode}
              onChange={(e) => setPrivateMode(e.target.checked)}
            />
            <span>{t("cyber.guided.privateModeLabel")}</span>
          </label>
          <button
            type="button"
            onClick={() => setPrivacyInfoOpen((v) => !v)}
            aria-expanded={privacyInfoOpen}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-full px-3 text-[13px] font-semibold text-[#1F3A8A] hover:bg-[#F8FAFC]"
          >
            <Info className="h-4 w-4" aria-hidden="true" />
            {t("cyber.guided.howDataHandled")}
          </button>
        </div>

        {privacyInfoOpen && (
          <p className="rounded-xl bg-[#F8FAFC] p-3 text-[14px] leading-[1.6] text-[#475569]">
            {t("cyber.guided.howDataBody")}
          </p>
        )}
      </div>

      {partner && (
        <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-900/10">
          <p className="text-[16px] font-semibold text-[#0F172A]">
            {t("cyber.partner.sentBy", { name: partner.name })}
          </p>
          <p className="mt-0.5 text-[14px] text-[#475569]">{t("cyber.partner.trust")}</p>
        </div>
      )}

      {/* Step 0 Safety First card when money was lost in the last few hours */}
      {recentLossAlert && (
        <div
          role="alert"
          data-testid="cyber-safety-first-card"
          className="rounded-2xl border-2 border-[#B42318] bg-[#FDECEA] p-5 text-[#0F172A]"
        >
          <p className="text-[18px] font-bold text-[#B42318]">
            {t("cyber.guided.safetyFirstTitle")}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a
              href={`tel:${CYBER_FACTS.helpline1930.value}`}
              onClick={() => trackCyberEvent("call_tapped")}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#B42318] px-5 py-2.5 text-[16px] font-bold text-white"
            >
              <Phone className="h-5 w-5" aria-hidden="true" />
              {t("cyber.guided.call1930Now")}
            </a>
          </div>
        </div>
      )}

      {(safety.emergency || category === "social_sextortion") && (
        <div role="alert" className="rounded-2xl border border-amber-300 bg-amber-50 p-4">
          <p className="text-[16px] font-bold text-amber-950">{t("cyber.emergencyTitle")}</p>
          <p className="mt-1 text-[15px] text-amber-900">{t("cyber.emergencyBody")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a
              href={`tel:${CYBER_FACTS.emergency112.value}`}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#B42318] px-4 py-2 text-[15px] font-semibold text-white"
            >
              <Phone className="h-4 w-4" /> 112
            </a>
            {category === "social_sextortion" && (
              <a
                href={`tel:${CYBER_FACTS.childline1098.value}`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-white px-4 py-2 text-[15px] font-semibold text-amber-950 ring-1 ring-amber-400"
              >
                <Phone className="h-4 w-4" /> 1098
              </a>
            )}
          </div>
        </div>
      )}

      {credentialWarn && (
        <p
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-[16px] font-semibold text-amber-950"
        >
          {t("cyber.credentialWarning")}
        </p>
      )}

      {activeResponse ? (
        <div
          role="status"
          aria-live="polite"
          data-testid="cyber-flow-response"
          className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-[#0F172A]"
        >
          <p className="text-[16px] font-medium leading-[1.6]">{activeResponse.text}</p>
          {activeResponse.actions.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {activeResponse.actions.map((act, idx) => (
                <button
                  key={act}
                  type="button"
                  onClick={() => handleResponseAction(act)}
                  className={`inline-flex min-h-[44px] items-center rounded-full px-4 py-2 text-[15px] font-semibold ${
                    idx === 0
                      ? "bg-[#1F3A8A] text-white"
                      : "bg-white text-[#0F172A] ring-1 ring-slate-900/15"
                  }`}
                >
                  {t(`cyber.flowActions.${act}`)}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        error && (
          <p role="alert" aria-live="polite" className="rounded-xl bg-[#FDECEA] p-4 text-[16px] text-[#B42318]">
            {error}
          </p>
        )
      )}

      {/* STAGE 0: Identify the problem */}
      {stage === 0 && (
        <div className="space-y-5">
          <section className="rounded-2xl bg-white p-6 shadow-[0_2px_12px_rgb(0,0,0,0.04)] ring-1 ring-slate-900/[0.06]">
            <h2 className="text-[22px] font-bold leading-[1.35] text-[#0F172A]">
              {t("cyber.guided.greetingTitle")}
            </h2>
            <p className="mt-2 text-[18px] leading-[1.6] text-[#475569]">
              {t("cyber.guided.greetingSubtitle")}
            </p>

            <div className="mt-4 flex flex-col gap-2.5">
              {[
                t("cyber.exampleChips.0"),
                t("cyber.exampleChips.1"),
                t("cyber.exampleChips.2"),
              ].map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={loading}
                  onClick={() => void handleStorySubmit(chip)}
                  className="min-h-[48px] w-full rounded-2xl bg-[#F8FAFC] px-4 py-3 text-left text-[18px] font-medium text-[#1F3A8A] ring-1 ring-[#1F3A8A]/20 hover:bg-[#E8EDF9] disabled:opacity-50"
                >
                  {chip}
                </button>
              ))}
            </div>
          </section>

          <CyberVoiceStage
            orbListening={recording}
            orbThinking={loading || transcribing}
            speakingNow={speakingNow}
            disabled={loading || transcribing}
            statusText={statusTextLine}
            voiceInputLabel={t("cyber.guided.voiceInputLabel")}
            liveCaption={liveCaption}
            youCanSayText="Say what happened, or say 'stop' anytime."
            showTypeBox={showTypeBox}
            typeLabel={t("cyber.typeInstead")}
            hideTypeLabel={t("cyber.hideTyping")}
            pauseLabel={t("cyber.pauseBtn")}
            showPause={recording || speakingNow || loading || transcribing}
            onPause={() => {
              stopVoice();
              dispatchFlow({ type: "PAUSE", cause: "tab_paused" });
              setActiveCause("tab_paused");
            }}
            startOverLabel={description ? t("cyber.startOverBtn") : undefined}
            onStartOver={resetAll}
            onOrbClick={() => void handleOrbTap()}
            onToggleType={() => setShowTypeBox((v) => !v)}
          />

          {showTypeBox && (
            <div className="space-y-3 rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06]">
              <textarea
                id="cyber-description"
                rows={4}
                maxLength={MAX_DESCRIPTION_CHARS}
                value={description}
                onChange={(e) => {
                  const cred = detectSensitiveCredential(e.target.value);
                  if (cred.detected) {
                    setCredentialWarn(true);
                    setDescription(cred.sanitized);
                    return;
                  }
                  setDescription(e.target.value);
                }}
                placeholder={t("cyber.guided.storyPlaceholder")}
                className="w-full rounded-xl border border-slate-300 p-3 text-[18px] leading-[1.6] text-[#0F172A]"
              />
              <button
                type="button"
                disabled={!description.trim() || loading}
                onClick={() => void handleStorySubmit(description)}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#1F3A8A] px-6 py-3 text-[18px] font-semibold text-white disabled:opacity-50"
              >
                {loading && <Loader2 className="h-5 w-5 animate-spin" />}
                {t("cyber.guided.continueBtn")}
              </button>
            </div>
          )}

          {/* Secondary actions: Screenshot & 10-category picker */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 ring-1 ring-slate-900/[0.06]">
            <div>
              <input
                ref={shotInputRef}
                type="file"
                accept=".png,.jpg,.jpeg,.webp"
                className="sr-only"
                tabIndex={-1}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void handleScreenshot(f);
                }}
              />
              <button
                type="button"
                disabled={readingShot || loading}
                onClick={() => shotInputRef.current?.click()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#F8FAFC] px-4 py-2 text-[15px] font-semibold text-[#1F3A8A] ring-1 ring-slate-900/10"
              >
                {readingShot ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
                {readingShot ? t("cyber.screenshot.reading") : t("cyber.screenshot.button")}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setShowAllCategories((v) => !v)}
              className="inline-flex min-h-[44px] items-center rounded-full px-4 py-2 text-[15px] font-semibold text-[#1F3A8A] hover:bg-[#F8FAFC]"
            >
              {showAllCategories ? "Hide fraud types" : "Not sure? Pick fraud type"}
            </button>
          </div>

          {showAllCategories && (
            <div className="grid gap-2.5 sm:grid-cols-2" data-testid="cyber-category-grid">
              {CYBER_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setCategory(cat.id);
                    setStage(1);
                    const q = getNextQuestion(cat.id, answers);
                    if (q && voiceRepliesEnabled) void say(q.prompt);
                  }}
                  className="flex min-h-[56px] items-start gap-3 rounded-2xl bg-white p-4 text-left ring-1 ring-slate-900/10 hover:bg-[#F8FAFC]"
                >
                  <span className="mt-0.5 text-[#1F3A8A]">
                    <CategoryIcon icon={cat.icon} />
                  </span>
                  <span>
                    <span className="block text-[16px] font-bold text-[#0F172A]">{cat.label}</span>
                    <span className="block text-[14px] text-[#475569]">{cat.shortDesc}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* STAGE 1: Guided Questioning (ONE question at a time) */}
      {stage === 1 && currentQuestion && (
        <div className="space-y-5">
          <CapturedDrawer
            answeredCount={progressCounts.answered}
            totalCount={progressCounts.total}
            items={capturedList}
            labels={{
              title: t("cyber.guided.capturedTitle"),
              progress: t("cyber.guided.capturedProgress", {
                answered: String(progressCounts.answered),
                total: String(progressCounts.total),
              }),
              empty: t("cyber.guided.capturedEmpty"),
              save: t("cyber.guided.saveBtn"),
            }}
            onEditItem={(field, val) => {
              setAnswers((prev) => ({
                ...prev,
                [field]: {
                  ...(prev[field] ?? { field, label: field, status: "answered" }),
                  value: val,
                  status: "answered",
                },
              }));
            }}
          />

          <section
            aria-live="polite"
            data-testid="cyber-question-card"
            className="space-y-4 rounded-2xl bg-white p-6 shadow-[0_2px_12px_rgb(0,0,0,0.05)] ring-1 ring-slate-900/[0.06]"
          >
            <p className="text-[13px] font-bold uppercase tracking-wide text-[#1F3A8A]">
              {categoryMeta.label}
            </p>
            <h2 className="text-[22px] font-bold leading-[1.35] text-[#0F172A]">
              {currentQuestion.prompt}
            </h2>
            <p className="text-[16px] text-[#475569]">{currentQuestion.whyWeAsk}</p>

            {/* Quick-reply chips */}
            {!pendingConfirm && (
              <div className="flex flex-wrap gap-2 pt-1">
                {currentQuestion.quickChips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => handleQuestionResponse(chip, true)}
                    className="min-h-[44px] rounded-full bg-[#E8EDF9] px-4 py-2 text-[16px] font-semibold text-[#1F3A8A] hover:bg-[#D6E0F5]"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            )}

            {/* Confirm what KYR understood (Yes / Change) */}
            {pendingConfirm && (
              <div
                data-testid="cyber-confirm-chip"
                className="space-y-3 rounded-2xl border border-[#1F3A8A]/25 bg-[#F8FAFC] p-4"
              >
                <p className="text-[18px] font-semibold text-[#0F172A]">
                  {t("cyber.guided.understoodPrefix")}{" "}
                  <span className="text-[#1F3A8A]">{pendingConfirm.value}</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      commitAnswer(pendingConfirm.question, pendingConfirm.value, "answered")
                    }
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#1F3A8A] px-5 py-2 text-[16px] font-semibold text-white"
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                    {t("cyber.guided.yesBtn")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTypedAnswer(pendingConfirm.value);
                      setPendingConfirm(null);
                      setShowTypeBox(true);
                    }}
                    className="inline-flex min-h-[44px] items-center rounded-full bg-white px-5 py-2 text-[16px] font-semibold text-[#0F172A] ring-1 ring-slate-900/15"
                  >
                    {t("cyber.guided.changeBtn")}
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => commitAnswer(currentQuestion, "", "skipped")}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-slate-100 px-4 py-2 text-[15px] font-semibold text-[#0F172A] hover:bg-slate-200"
              >
                <SkipForward className="h-4 w-4" aria-hidden="true" />
                {t("cyber.guided.skipBtn")}
              </button>
              <button
                type="button"
                onClick={() => commitAnswer(currentQuestion, "Not sure", "not_sure")}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-amber-50 px-4 py-2 text-[15px] font-semibold text-amber-950 ring-1 ring-amber-300"
              >
                <HelpCircle className="h-4 w-4" aria-hidden="true" />
                {t("cyber.guided.dontKnowBtn")}
              </button>
            </div>
          </section>

          <CyberVoiceStage
            orbListening={recording}
            orbThinking={loading || transcribing}
            speakingNow={speakingNow}
            disabled={loading || transcribing}
            statusText={statusTextLine}
            voiceInputLabel={t("cyber.guided.voiceInputLabel")}
            liveCaption={liveCaption}
            youCanSayText="Speak your answer, or say 'skip' or 'stop'."
            showTypeBox={showTypeBox}
            typeLabel={t("cyber.typeInstead")}
            hideTypeLabel={t("cyber.hideTyping")}
            pauseLabel={t("cyber.pauseBtn")}
            showPause={recording || speakingNow || loading || transcribing}
            onPause={() => {
              stopVoice();
              dispatchFlow({ type: "PAUSE", cause: "tab_paused" });
              setActiveCause("tab_paused");
            }}
            startOverLabel={t("cyber.startOverBtn")}
            onStartOver={resetAll}
            onOrbClick={() => void handleOrbTap()}
            onToggleType={() => setShowTypeBox((v) => !v)}
          />

          {showTypeBox && (
            <form
              className="flex gap-2 rounded-2xl bg-white p-4 ring-1 ring-slate-900/[0.06]"
              onSubmit={(e) => {
                e.preventDefault();
                if (typedAnswer.trim()) handleQuestionResponse(typedAnswer, false);
              }}
            >
              <input
                type="text"
                value={typedAnswer}
                onChange={(e) => setTypedAnswer(e.target.value)}
                placeholder={t("cyber.guided.answerPlaceholder")}
                className="min-h-[48px] flex-1 rounded-xl border border-slate-300 px-3 text-[18px] text-[#0F172A]"
              />
              <button
                type="submit"
                className="min-h-[48px] rounded-full bg-[#1F3A8A] px-5 text-[16px] font-semibold text-white"
              >
                {t("cyber.guided.nextBtn")}
              </button>
            </form>
          )}
        </div>
      )}

      {/* STAGE 2: Confirm Summary */}
      {stage === 2 && (
        <section className="space-y-4 rounded-2xl bg-white p-6 shadow-[0_2px_12px_rgb(0,0,0,0.04)] ring-1 ring-slate-900/[0.06]">
          <h2 className="text-[22px] font-bold text-[#0F172A]">{t("cyber.guided.confirmTitle")}</h2>
          <p className="text-[18px] text-[#475569]">
            {t("cyber.guided.confirmSubtitle")}
          </p>

          <div className="rounded-xl bg-[#F8FAFC] p-4">
            <p className="text-[13px] font-semibold text-[#64748B]">{t("cyber.guided.fraudTypeHeading")}</p>
            <p className="text-[18px] font-bold text-[#0F172A]">{categoryMeta.label}</p>
          </div>

          <ul className="divide-y divide-slate-200">
            {capturedList.map((item) => {
              const isEd = editingSummaryField === item.field;
              return (
                <li key={item.field} className="py-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-semibold text-[#64748B]">{item.label}</p>
                      {isEd ? (
                        <form
                          className="mt-1.5 flex gap-2"
                          onSubmit={(e) => {
                            e.preventDefault();
                            setAnswers((prev) => ({
                              ...prev,
                              [item.field]: { ...item, value: editingSummaryVal, status: "answered" },
                            }));
                            setEditingSummaryField(null);
                          }}
                        >
                          <input
                            type="text"
                            value={editingSummaryVal}
                            onChange={(e) => setEditingSummaryVal(e.target.value)}
                            className="min-h-[44px] flex-1 rounded-xl border border-slate-300 px-3 text-[16px]"
                            autoFocus
                          />
                          <button
                            type="submit"
                            className="min-h-[44px] rounded-xl bg-[#1F3A8A] px-4 text-[15px] font-semibold text-white"
                          >
                            {t("cyber.guided.saveBtn")}
                          </button>
                        </form>
                      ) : (
                        <p className="text-[18px] font-semibold text-[#0F172A]">
                          {item.value || (item.status === "skipped" ? t("cyber.guided.skipBtn") : t("cyber.guided.dontKnowBtn"))}
                        </p>
                      )}
                    </div>
                    {!isEd && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSummaryField(item.field);
                          setEditingSummaryVal(item.value);
                        }}
                        className="min-h-[44px] rounded-full bg-slate-100 px-4 text-[15px] font-semibold text-[#0F172A]"
                      >
                        {t("cyber.guided.changeBtn")}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                trackCyberEvent("voice_completed");
                setStage(3);
                if (voiceRepliesEnabled) {
                  void say(guidancePlan.steps[0] ?? "Here are your next steps.");
                }
              }}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-full bg-[#1F3A8A] px-6 py-3 text-[18px] font-bold text-white"
            >
              {t("cyber.guided.looksRightBtn")}
            </button>
          </div>
        </section>
      )}

      {/* STAGE 3: Guidance & Ready-to-Submit Summary */}
      {stage === 3 && (
        <div className="space-y-5">
          <section className="space-y-4 rounded-2xl bg-white p-6 shadow-[0_2px_12px_rgb(0,0,0,0.04)] ring-1 ring-slate-900/[0.06]">
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4">
              <p className="text-[16px] font-bold text-amber-950">
                {t("cyber.guided.submitSelfTitle")}
              </p>
              <p className="mt-1 text-[15px] text-amber-900">
                {t("cyber.guided.submitSelfBody")}
              </p>
            </div>

            <h2 className="text-[22px] font-bold text-[#0F172A]">{t("cyber.guided.nextStepsTitle")}</h2>
            <ol className="space-y-3">
              {guidancePlan.steps.map((stepText, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-3 rounded-xl bg-[#F8FAFC] p-3.5 text-[18px] leading-[1.5] text-[#0F172A]"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#1F3A8A] text-[14px] font-bold text-white">
                    {idx + 1}
                  </span>
                  <span>{stepText}</span>
                </li>
              ))}
            </ol>

            <div className="rounded-xl bg-[#F8FAFC] p-4">
              <h3 className="text-[18px] font-bold text-[#0F172A]">{t("cyber.guided.whatToCarry")}</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-[16px] text-[#475569]">
                {guidancePlan.whatToCarry.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl bg-[#F8FAFC] p-4">
              <h3 className="text-[18px] font-bold text-[#0F172A]">{t("cyber.guided.whatToSay")}</h3>
              <p className="mt-1.5 text-[18px] leading-[1.6] text-[#0F172A]">
                {guidancePlan.whatToSay}
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5 pt-2">
              <a
                href={`tel:${CYBER_FACTS.helpline1930.value}`}
                onClick={() => trackCyberEvent("call_tapped")}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#B42318] px-5 py-2.5 text-[16px] font-bold text-white"
              >
                <Phone className="h-5 w-5" aria-hidden="true" />
                {t("cyber.guided.call1930Btn")}
              </a>
              <a
                href={CYBER_FACTS.portalUrl.value}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#1F3A8A] px-5 py-2.5 text-[16px] font-bold text-white"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                {t("cyber.guided.openPortalBtn")}
              </a>
              <button
                type="button"
                onClick={() => void copyText(summaryPlainText, "portal_copied")}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#F8FAFC] px-4 py-2.5 text-[16px] font-semibold text-[#0F172A] ring-1 ring-slate-900/15"
              >
                <ClipboardCopy className="h-4 w-4" aria-hidden="true" />
                {t("cyber.guided.copySummaryBtn")}
              </button>
              <button
                type="button"
                onClick={downloadSummaryTxt}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#F8FAFC] px-4 py-2.5 text-[16px] font-semibold text-[#0F172A] ring-1 ring-slate-900/15"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                {t("cyber.guided.downloadTxtBtn")}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#F8FAFC] px-4 py-2.5 text-[16px] font-semibold text-[#0F172A] ring-1 ring-slate-900/15"
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                {t("cyber.guided.printPdfBtn")}
              </button>
              <button
                type="button"
                onClick={() => void say(summaryPlainText)}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#F8FAFC] px-4 py-2.5 text-[16px] font-semibold text-[#1F3A8A] ring-1 ring-[#1F3A8A]/20"
              >
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                {t("cyber.guided.readAloudBtn")}
              </button>
            </div>

            <div className="border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setShowFullPortal((v) => !v)}
                className="min-h-[44px] text-[15px] font-semibold text-[#1F3A8A]"
              >
                {showFullPortal ? "Hide portal fields & bank letter" : "Show portal fields & bank dispute letter"}
              </button>
              {showFullPortal && (
                <div className="mt-3 space-y-3">
                  {portalFields.map((pf) => (
                    <div key={pf.id} className="flex items-center justify-between gap-2 rounded-xl bg-[#F8FAFC] p-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-semibold text-[#64748B]">
                          {t(`cyber.report.portalFields.${pf.id}`)}
                        </p>
                        <p className="break-words text-[15px] text-[#0F172A]">
                          {pf.value || "—"}
                        </p>
                      </div>
                      {pf.value && (
                        <button
                          type="button"
                          onClick={() => void copyText(pf.value, "portal_copied")}
                          className="min-h-[44px] rounded-full bg-white px-3 text-[14px] font-semibold text-[#1F3A8A] ring-1 ring-slate-900/10"
                        >
                          {t("cyber.guided.copyBtn")}
                        </button>
                      )}
                    </div>
                  ))}
                  <div className="rounded-xl bg-[#F8FAFC] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[14px] font-bold text-[#0F172A]">{t("cyber.guided.bankLetterTitle")}</p>
                      <button
                        type="button"
                        onClick={() => void copyText(bankLetter, "bank_letter_copied")}
                        className="min-h-[44px] rounded-full bg-white px-3 text-[14px] font-semibold text-[#1F3A8A] ring-1 ring-slate-900/10"
                      >
                        {t("cyber.guided.copyLetterBtn")}
                      </button>
                    </div>
                    <pre className="mt-2 whitespace-pre-wrap text-[14px] text-[#475569]">
                      {bankLetter}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          </section>

          <button
            type="button"
            onClick={resetAll}
            className="min-h-[44px] rounded-full bg-white px-5 py-2 text-[15px] font-semibold text-[#475569] ring-1 ring-slate-900/10"
          >
            {t("cyber.startOverBtn")}
          </button>
        </div>
      )}

      {debugTraceOpen && (
        <aside
          data-testid="cyber-flow-trace"
          className="rounded-xl border border-slate-300 bg-slate-900 p-3 font-mono text-[11px] text-slate-100"
        >
          <p className="mb-1 font-bold">Flow Trace ({traceEvents.length})</p>
          <ul className="max-h-40 space-y-0.5 overflow-auto">
            {traceEvents.slice(-20).map((ev, i) => (
              <li key={i}>
                {ev.time} [{ev.state}] {ev.event}
                {ev.errorCode ? ` err=${ev.errorCode}` : ""}
                {ev.ms !== undefined ? ` (${ev.ms}ms)` : ""}
              </li>
            ))}
          </ul>
        </aside>
      )}
    </div>
  );
}
