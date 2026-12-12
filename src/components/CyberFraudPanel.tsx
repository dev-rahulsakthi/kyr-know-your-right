"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CalendarPlus,
  Check,
  ChevronDown,
  ClipboardCopy,
  Download,
  ExternalLink,
  FileSearch,
  ImagePlus,
  Info,
  Loader2,
  Mic,
  Phone,
  Plus,
  RotateCcw,
  Square,
  Trash2,
  Share2,
  Volume2,
} from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { startWavRecording, type RecorderHandle } from "@/lib/audio-recorder";
import {
  startBrowserSpeechRecognition,
  stopSpeaking,
  type BrowserSpeechHandle,
} from "@/lib/speech-client";
import {
  CYBER_HELPLINE,
  CYBER_PORTAL_URL,
  CYBER_STORAGE_KEY,
  FRAUD_TYPES,
  MAX_DESCRIPTION_CHARS,
  RECOMMENDED_NARRATIVE_CHARS,
  assessUrgency,
  buildBankLetter,
  buildFollowUpIcs,
  buildPortalFields,
  evidenceChecklist,
  appendVoiceAnswers,
  fillEmptyFields,
  findMissingFields,
  isValidReference,
  voiceQuestionsFor,
  parseCyberCommand,
  type CyberStepIndex,
  buildShareText,
  daysSinceIncident,
  findPartner,
  type CyberPartner,
  nextFollowUpDate,
  validateSavedCase,
  type CyberCaseDraft,
  type EvidenceItemId,
  type FilingChannel,
  type FraudTransaction,
  type FraudType,
  type SavedCyberCase,
  type SuspectDetails,
  type TrackerEntry,
  type VoiceQuestionField,
} from "@/lib/cyber-fraud";
import type { LanguageCode } from "@/lib/types";
import type { ScreenVoiceHandler } from "@/lib/voice-guided";

const MAX_CLIP_SECONDS = 28;
const STEP_KEYS = ["describe", "review", "evidence", "portal", "track"] as const;
const SUSPECT_KEYS: Array<keyof SuspectDetails> = [
  "phones",
  "upiIds",
  "bankAccounts",
  "urls",
  "emails",
  "socialHandles",
];
const CHANNELS: FilingChannel[] = ["portal", "helpline", "police", "bank"];

interface CyberFraudPanelProps {
  languageCode: LanguageCode;
  sarvamConfigured: boolean;
  clearSignal: number;
  onShowToast: (msg: string) => void;
  onSpeakText?: (text: string) => void | Promise<void>;
  onOpenCaseStatus: () => void;
  pauseHandsFree?: () => Promise<void>;
  resumeHandsFree?: () => void;
  /** Speak results and guide the user by voice. */
  voiceRepliesEnabled: boolean;
  /** A fraud report spoken or typed in chat, handed over to this screen. */
  prefill?: { id: number; text: string } | null;
  /** Lets hands-free ("Hey Kural, next") drive this screen. */
  voiceHandlerRef?: React.MutableRefObject<ScreenVoiceHandler | null>;
}

interface GuideState {
  active: boolean;
  index: number;
  total: number;
  field: VoiceQuestionField | null;
  phase: "asking" | "listening" | "updating";
  heard: string;
}

const GUIDE_IDLE: GuideState = {
  active: false,
  index: 0,
  total: 0,
  field: null,
  phase: "asking",
  heard: "",
};

function todayIso(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}

function downloadText(filename: string, text: string, mime: string) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const card = "card";
const inputCls = "field";
const labelCls = "mb-1.5 block text-body-sm font-semibold text-ink";
const primaryBtn = "btn btn-primary";
const secondaryBtn = "btn btn-secondary";
const emergencyBtn = "btn btn-emergency";

/** Comma-separated list input that only commits on blur (so typing a comma is not swallowed). */
function ListInput({
  id,
  value,
  onCommit,
}: {
  id: string;
  value: string[];
  onCommit: (v: string[]) => void;
}) {
  const [text, setText] = useState(value.join(", "));
  useEffect(() => {
    setText(value.join(", "));
  }, [value]);
  return (
    <input
      id={id}
      type="text"
      className={inputCls}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() =>
        onCommit(
          text
            .split(/[,\n]/)
            .map((s) => s.trim())
            .filter(Boolean)
        )
      }
    />
  );
}


type FunnelEvent =
  | "partner_visit"
  | "voice_guide"
  | "portal_copy"
  | "letter_copy"
  | "share"
  | "tracker_add";

/** Anonymous funnel count (no content). Fire and forget; never blocks the user. */
function trackEvent(event: FunnelEvent) {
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

export default function CyberFraudPanel({
  languageCode,
  sarvamConfigured,
  clearSignal,
  onShowToast,
  onSpeakText,
  onOpenCaseStatus,
  pauseHandsFree,
  resumeHandsFree,
  voiceRepliesEnabled,
  prefill,
  voiceHandlerRef,
}: CyberFraudPanelProps) {
  const { t, uiLanguage } = useLanguage();

  const [step, setStep] = useState(0);
  const [description, setDescription] = useState("");
  const [draft, setDraft] = useState<CyberCaseDraft | null>(null);
  const [aiUsed, setAiUsed] = useState(true);
  const [safety, setSafety] = useState({ selfHarm: false, emergency: false });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [evidenceDone, setEvidenceDone] = useState<EvidenceItemId[]>([]);
  const [tracker, setTracker] = useState<TrackerEntry[]>([]);
  const [remember, setRemember] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const recorderRef = useRef<RecorderHandle | null>(null);
  const browserSpeechRef = useRef<BrowserSpeechHandle | null>(null);
  const clipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [entryChannel, setEntryChannel] = useState<FilingChannel>("portal");
  const [entryRef, setEntryRef] = useState("");
  const [entryDate, setEntryDate] = useState(todayIso());
  const [entryNote, setEntryNote] = useState("");
  const [entryError, setEntryError] = useState<string | null>(null);

  const [statusText, setStatusText] = useState("");
  const [statusExplanation, setStatusExplanation] = useState<string | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);

  const loadedRef = useRef(false);
  const [guide, setGuide] = useState<GuideState>(GUIDE_IDLE);
  const [commandListening, setCommandListening] = useState(false);
  const [readingShot, setReadingShot] = useState(false);
  const [partner, setPartner] = useState<CyberPartner | null>(null);
  /** When the user started telling us (typing, speaking, screenshot or chat hand-off). */
  const startedAtRef = useRef<number | null>(null);
  const [readyMs, setReadyMs] = useState<number | null>(null);
  const markStart = () => {
    if (startedAtRef.current === null) startedAtRef.current = Date.now();
  };

  useEffect(() => {
    const found = findPartner(new URLSearchParams(window.location.search).get("partner"));
    setPartner(found);
    if (found) trackEvent("partner_visit");
  }, []);
  const shotInputRef = useRef<HTMLInputElement | null>(null);
  const [lastCommandHeard, setLastCommandHeard] = useState("");
  // true whenever no voice round or one-off capture is running
  const guideCancelRef = useRef(true);
  const lastInputWasVoiceRef = useRef(false);
  const narrativeEditedRef = useRef(false);
  /** Resolves the answer currently being captured, so Stop never leaves it hanging. */
  const captureFinishRef = useRef<((text: string) => void) | null>(null);
  const stepperRef = useRef<HTMLOListElement | null>(null);
  const prevStepRef = useRef(step);

  // When the step changes, bring the step bar back into view (long steps leave you at the bottom).
  useEffect(() => {
    if (prevStepRef.current === step) return;
    prevStepRef.current = step;
    const el = stepperRef.current;
    if (el && el.getBoundingClientRect().top < 0) {
      el.scrollIntoView({ block: "start", behavior: "smooth" });
    }
  }, [step]);

  // ---- persistence (opt-in, this browser only) ----
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(CYBER_STORAGE_KEY);
      const saved = raw ? validateSavedCase(JSON.parse(raw)) : null;
      if (saved) {
        setDescription(saved.description);
        setDraft(saved.draft);
        setEvidenceDone(saved.evidenceDone);
        setTracker(saved.tracker);
        setRemember(true);
        if (saved.tracker.length > 0) setStep(4);
        else if (saved.draft) setStep(1);
      }
    } catch {
      // storage unavailable
    }
    loadedRef.current = true;
  }, []);

  useEffect(() => {
    if (!loadedRef.current) return;
    try {
      if (!remember) {
        window.localStorage.removeItem(CYBER_STORAGE_KEY);
        return;
      }
      const data: SavedCyberCase = {
        version: 1,
        description,
        draft,
        evidenceDone,
        tracker,
        savedAt: new Date().toISOString(),
      };
      window.localStorage.setItem(CYBER_STORAGE_KEY, JSON.stringify(data));
    } catch {
      // storage unavailable
    }
  }, [remember, description, draft, evidenceDone, tracker]);

  const stopVoice = useCallback(() => {
    const guiding = !guideCancelRef.current;
    guideCancelRef.current = true;
    if (guiding) stopSpeaking();
    captureFinishRef.current?.("");
    if (clipTimerRef.current) clearTimeout(clipTimerRef.current);
    clipTimerRef.current = null;
    browserSpeechRef.current?.stop();
    browserSpeechRef.current = null;
    if (recorderRef.current) {
      void recorderRef.current.stop();
      recorderRef.current = null;
    }
    setRecording(false);
  }, []);

  const resetAll = useCallback(() => {
    stopVoice();
    startedAtRef.current = null;
    setReadyMs(null);
    setStep(0);
    setDescription("");
    setDraft(null);
    setAiUsed(true);
    setSafety({ selfHarm: false, emergency: false });
    setError(null);
    setEvidenceDone([]);
    setTracker([]);
    setStatusText("");
    setStatusExplanation(null);
    setEntryRef("");
    setEntryNote("");
    setEntryError(null);
    setConfirmReset(false);
    try {
      window.localStorage.removeItem(CYBER_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, [stopVoice]);

  // "Clear my data" from the sidebar
  const lastClearSignal = useRef(clearSignal);
  useEffect(() => {
    if (lastClearSignal.current === clearSignal) return;
    lastClearSignal.current = clearSignal;
    resetAll();
    setRemember(false);
  }, [clearSignal, resetAll]);

  useEffect(() => () => stopVoice(), [stopVoice]);

  // ---- voice input ----
  const appendTranscript = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    lastInputWasVoiceRef.current = true;
    setDescription((prev) =>
      (prev ? `${prev.trimEnd()} ${clean}` : clean).slice(0, MAX_DESCRIPTION_CHARS)
    );
  };

  /** Sends one recording to speech-to-text; "" when nothing usable came back. */
  const transcribeBlob = async (blob: Blob): Promise<string> => {
    try {
      const formData = new FormData();
      formData.append("file", blob, "cyber.wav");
      formData.append("language_code", languageCode);
      const res = await fetch("/api/stt", { method: "POST", body: formData });
      const data = (await res.json()) as { transcript?: string };
      return res.ok && data.transcript ? data.transcript.trim() : "";
    } catch {
      return "";
    }
  };

  const transcribe = async (blob: Blob) => {
    setTranscribing(true);
    try {
      const text = await transcribeBlob(blob);
      if (!text) {
        setError(t("cyber.micError"));
        return;
      }
      appendTranscript(text);
    } finally {
      setTranscribing(false);
      resumeHandsFree?.();
    }
  };

  /** Speaks and waits until playback has finished (so the mic never hears KYR). */
  const say = async (text: string) => {
    if (!onSpeakText || !text.trim()) return;
    try {
      await onSpeakText(text);
    } catch {
      // speech is best effort; the text is always on screen
    }
  };

  /**
   * Records one spoken answer and stops by itself after a pause in speech
   * (Sarvam path) or when the browser recogniser ends. Resolves "" on silence.
   */
  const captureOnce = (): Promise<string> =>
    new Promise((resolve) => {
      let settled = false;
      // eslint-disable-next-line prefer-const

      const finish = (text: string) => {
        if (settled) return;
        settled = true;
        captureFinishRef.current = null;
        if (clipTimerRef.current) clearTimeout(clipTimerRef.current);
        clipTimerRef.current = null;
        recorderRef.current = null;
        browserSpeechRef.current = null;
        setRecording(false);
        resolve(text);
      };
      captureFinishRef.current = finish;
      if (sarvamConfigured) {
        startWavRecording(
          () => {},
          undefined,
          {
            silenceStopMs: 1800,
            noSpeechTimeoutMs: 8000,
            onVadStop: (blob, reason) => {
              if (reason === "no-speech") return finish("");
              void transcribeBlob(blob).then(finish);
            },
          }
        )
          .then((handle) => {
            if (settled || guideCancelRef.current) {
              void handle.stop();
              return finish("");
            }
            recorderRef.current = handle;
            setRecording(true);
            clipTimerRef.current = setTimeout(() => {
              void handle.stop().then((blob) => transcribeBlob(blob)).then(finish);
            }, MAX_CLIP_SECONDS * 1000);
          })
          .catch(() => finish(""));
        return;
      }
      setRecording(true);
      browserSpeechRef.current = startBrowserSpeechRecognition(
        languageCode,
        (transcript) => finish(transcript.trim()),
        () => finish("")
      );
    });

  const toggleVoice = async () => {
    markStart();
    if (recording) {
      if (recorderRef.current) {
        const handle = recorderRef.current;
        recorderRef.current = null;
        if (clipTimerRef.current) clearTimeout(clipTimerRef.current);
        setRecording(false);
        const blob = await handle.stop();
        await transcribe(blob);
      } else {
        stopVoice();
        resumeHandsFree?.();
      }
      return;
    }
    setError(null);
    await pauseHandsFree?.();
    if (sarvamConfigured) {
      try {
        const handle = await startWavRecording(async (blob) => {
          recorderRef.current = null;
          setRecording(false);
          await transcribe(blob);
        });
        recorderRef.current = handle;
        setRecording(true);
        clipTimerRef.current = setTimeout(() => {
          if (recorderRef.current === handle) void toggleVoiceStop(handle);
        }, MAX_CLIP_SECONDS * 1000);
      } catch {
        setError(t("cyber.micError"));
        resumeHandsFree?.();
      }
      return;
    }
    setRecording(true);
    browserSpeechRef.current = startBrowserSpeechRecognition(
      languageCode,
      (transcript) => {
        setRecording(false);
        browserSpeechRef.current = null;
        appendTranscript(transcript);
        resumeHandsFree?.();
      },
      () => {
        setRecording(false);
        browserSpeechRef.current = null;
        setError(t("cyber.micError"));
        resumeHandsFree?.();
      }
    );
  };

  const toggleVoiceStop = async (handle: RecorderHandle) => {
    recorderRef.current = null;
    setRecording(false);
    const blob = await handle.stop();
    await transcribe(blob);
  };

  // ---- intake ----
  type IntakeResponse = {
    draft?: CyberCaseDraft;
    aiUsed?: boolean;
    selfHarm?: boolean;
    emergency?: boolean;
  };

  const requestIntake = async (text: string): Promise<IntakeResponse | null> => {
    try {
      const res = await fetch("/api/cyber", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "intake",
          description: text,
          languageCode,
          today: todayIso(),
        }),
      });
      const data = (await res.json()) as IntakeResponse;
      return res.ok && data.draft ? data : null;
    } catch {
      return null;
    }
  };

  /** Asks each missing detail by voice, then fills only the empty fields. */
  const runGuide = async (base: CyberCaseDraft, baseDescription: string) => {
    const questions = voiceQuestionsFor(base);
    if (questions.length === 0) {
      await say(t("cyber.voice.allSet"));
      return;
    }
    guideCancelRef.current = false;
    trackEvent("voice_guide");
    await pauseHandsFree?.();
    const answers: Array<{ field: VoiceQuestionField; text: string }> = [];
    try {
      setGuide({ ...GUIDE_IDLE, active: true, total: questions.length });
      await say(t("cyber.voice.guideIntro", { count: questions.length }));
      for (let i = 0; i < questions.length; i++) {
        if (guideCancelRef.current) return;
        const field = questions[i];
        setGuide((g) => ({ ...g, index: i, field, phase: "asking", heard: "" }));
        await say(t(`cyber.voice.questions.${field}`));
        if (guideCancelRef.current) return;
        setGuide((g) => ({ ...g, phase: "listening" }));
        const heard = await captureOnce();
        if (guideCancelRef.current) return;
        setGuide((g) => ({ ...g, heard }));
        if (heard) answers.push({ field, text: heard });
      }
      if (answers.length === 0) {
        await say(t("cyber.voice.guideNothing"));
        return;
      }
      setGuide((g) => ({ ...g, phase: "updating", field: null }));
      const fullDescription = appendVoiceAnswers(baseDescription, answers);
      setDescription(fullDescription);
      const data = await requestIntake(fullDescription);
      if (data?.draft) {
        const fresh = data.draft;
        setDraft((cur) =>
          cur
            ? fillEmptyFields(cur, fresh, { narrativeEditedByUser: narrativeEditedRef.current })
            : fresh
        );
      }
      if (!guideCancelRef.current) await say(t("cyber.voice.guideDone"));
    } finally {
      guideCancelRef.current = true;
      setGuide(GUIDE_IDLE);
      resumeHandsFree?.();
    }
  };

  const analyse = async (textOverride?: string, opts: { voice?: boolean } = {}) => {
    const text = (textOverride ?? description).trim();
    if (!text || loading) return;
    markStart();
    const voiceFlow = opts.voice ?? lastInputWasVoiceRef.current;
    stopVoice();
    setLoading(true);
    setError(null);
    let fresh: CyberCaseDraft | null = null;
    try {
      const data = await requestIntake(text);
      if (!data?.draft) {
        setError(t("cyber.errorGeneric"));
        return;
      }
      fresh = data.draft;
      narrativeEditedRef.current = false;
      if (startedAtRef.current !== null) {
        const started = startedAtRef.current;
        setReadyMs((cur) => cur ?? Date.now() - started);
      }
      setDraft(fresh);
      setAiUsed(Boolean(data.aiUsed));
      setSafety({ selfHarm: Boolean(data.selfHarm), emergency: Boolean(data.emergency) });
      setStep(1);
    } finally {
      setLoading(false);
    }
    if (!fresh) return;

    if (voiceRepliesEnabled || voiceFlow) {
      const urgencyNow = assessUrgency(fresh);
      await say(
        [
          fresh.summaryLocal,
          urgencyNow === "call_now"
            ? t("cyber.voice.spokenUrgent")
            : urgencyNow === "report_soon"
            ? t("cyber.voice.spokenReportSoon")
            : "",
        ]
          .filter(Boolean)
          .join(" ")
      );
    }
    if (voiceFlow) await runGuide(fresh, text);
  };

  // A fraud report handed over from chat ("I was cheated online…")
  const lastPrefillId = useRef<number | null>(null);
  useEffect(() => {
    if (!prefill || prefill.id === lastPrefillId.current) return;
    lastPrefillId.current = prefill.id;
    markStart();
    const text = prefill.text.slice(0, MAX_DESCRIPTION_CHARS);
    setStep(0);
    setDescription(text);
    void analyse(text, { voice: voiceRepliesEnabled });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill]);

  // ---- screenshot auto-fill ----
  /** Downsizes to at most 1600px JPEG so uploads stay small and fast. */
  const imageToJpegBase64 = async (file: File): Promise<string> => {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    return dataUrl.slice(dataUrl.indexOf(",") + 1);
  };

  const readScreenshot = async (file: File) => {
    setError(null);
    if (!file.type.startsWith("image/")) {
      setError(t("cyber.screenshot.failed"));
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setError(t("cyber.screenshot.tooLarge"));
      return;
    }
    setReadingShot(true);
    markStart();
    try {
      const imageBase64 = await imageToJpegBase64(file);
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
      const data = (await res.json()) as { text?: string | null; reason?: string; error?: string };
      if (res.status === 413) {
        setError(t("cyber.screenshot.tooLarge"));
        return;
      }
      if (!res.ok) {
        setError(t("cyber.screenshot.failed"));
        return;
      }
      if (!data.text) {
        setError(
          data.reason === "AI_UNAVAILABLE"
            ? t("cyber.screenshot.unavailable")
            : t("cyber.screenshot.nothingFound")
        );
        return;
      }
      const combined = `${description.trimEnd()}${description.trim() ? "\n\n" : ""}${t(
        "cyber.screenshot.label"
      )}:\n${data.text}`.slice(0, MAX_DESCRIPTION_CHARS);
      setDescription(combined);
      if (!draft) {
        await analyse(combined);
        return;
      }
      const fresh = await requestIntake(combined);
      if (fresh?.draft) {
        const next = fresh.draft;
        setDraft((cur) =>
          cur ? fillEmptyFields(cur, next, { narrativeEditedByUser: narrativeEditedRef.current }) : next
        );
      }
      onShowToast?.(t("cyber.screenshot.added"));
    } catch {
      setError(t("cyber.screenshot.failed"));
    } finally {
      setReadingShot(false);
    }
  };

  const screenshotControl = (
    <div>
      <input
        ref={shotInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void readScreenshot(f);
        }}
      />
      <button
        type="button"
        className="btn btn-quiet -ml-3 text-primary"
        onClick={() => shotInputRef.current?.click()}
        disabled={readingShot || loading || recording || guide.active}
      >
        {readingShot ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
        {readingShot ? t("cyber.screenshot.reading") : t("cyber.screenshot.button")}
      </button>
      <p className="mt-1 text-caption text-subtle">{t("cyber.screenshot.privacy")}</p>
    </div>
  );

  // ---- voice commands ----
  /** What "read" says on each step. */
  const readStepText = (index: number): string => {
    if (!draft || index === 0) return t("cyber.describeHint");
    if (index === 1) {
      const missingNow = findMissingFields(draft);
      return [
        draft.summaryLocal,
        missingNow.length > 0
          ? `${t("cyber.missingTitle")}: ${missingNow
              .map((m) => t(`cyber.missing.${m}`, { min: RECOMMENDED_NARRATIVE_CHARS }))
              .join(". ")}`
          : t("cyber.voice.allSet"),
      ]
        .filter(Boolean)
        .join(" ");
    }
    if (index === 2) {
      return evidenceChecklist(draft.fraudType, draft.moneyLost)
        .map((i) => t(`cyber.evidence.${i}`))
        .join(". ");
    }
    if (index === 3) {
      return (["step1", "step2", "step3", "step4", "step5"] as const)
        .map((k) => t(`cyber.portalSteps.${k}`))
        .join(" ");
    }
    const today = todayIso();
    const lines = tracker.map((e) => {
      const next = nextFollowUpDate(e, today);
      return `${t(`cyber.channel.${e.channel}`)}: ${
        next ? t("cyber.nextCheck", { date: next }) : t("cyber.noMoreChecks")
      }`;
    });
    return [...lines, lines.length ? t("cyber.checkStatusHow") : t("cyber.trackHint")].join(" ");
  };

  const goToStep = (index: number): string => {
    const target = Math.max(0, Math.min(STEP_KEYS.length - 1, index)) as CyberStepIndex;
    if (target > 0 && !draft) return t("cyber.voice.needStoryFirst");
    setStep(target);
    return t("cyber.voice.nowOn", { step: t(`cyber.steps.${STEP_KEYS[target]}`) });
  };

  /**
   * Runs a spoken command and returns what to say back (null = say nothing,
   * e.g. when the action speaks for itself). On the first step, anything that
   * is not a command is the user's story.
   */
  const executeVoiceInput = (heard: string): string | null => {
    const text = heard.trim();
    if (!text) return null;
    const cmd = parseCyberCommand(text, { storyExpected: step === 0 || !draft });
    if (!cmd) {
      if (step === 0 || !draft) {
        const combined = (description ? `${description.trimEnd()} ${text}` : text).slice(
          0,
          MAX_DESCRIPTION_CHARS
        );
        setDescription(combined);
        void analyse(combined, { voice: true });
        return null;
      }
      return t("cyber.voice.notUnderstood");
    }
    switch (cmd.type) {
      case "next":
        return goToStep(step + 1);
      case "back":
        return goToStep(step - 1);
      case "goto":
        return goToStep(cmd.step);
      case "read":
        return readStepText(step);
      case "ask":
        if (!draft) return t("cyber.voice.needStoryFirst");
        setStep(1);
        void runGuide(draft, description);
        return null;
      case "call":
        window.location.href = `tel:${CYBER_HELPLINE}`;
        return t("cyber.voice.callingHelpline");
      case "stop":
        stopVoice();
        stopSpeaking();
        return null;
      case "help":
        return t("cyber.voice.commandsHelp");
    }
  };

  /** Tap-to-talk: listen once, run the command, say the reply. */
  const listenForCommand = async () => {
    if (commandListening) {
      stopVoice();
      return;
    }
    stopSpeaking();
    setError(null);
    guideCancelRef.current = false;
    setCommandListening(true);
    await pauseHandsFree?.();
    let heard = "";
    try {
      heard = await captureOnce();
    } finally {
      guideCancelRef.current = true;
      setCommandListening(false);
      resumeHandsFree?.();
    }
    setLastCommandHeard(heard);
    const reply = executeVoiceInput(heard);
    if (reply) await say(reply);
  };

  // Hands-free: "Hey Kural, next" while this screen is open.
  useEffect(() => {
    if (!voiceHandlerRef) return;
    voiceHandlerRef.current = {
      onWake: () => null,
      onTranscript: async (transcript) => {
        setLastCommandHeard(transcript);
        const reply = executeVoiceInput(transcript);
        return reply ? { ok: true, reply, continueFollowUp: false } : { ok: false };
      },
      cancel: () => stopVoice(),
    };
    return () => {
      voiceHandlerRef.current = null;
    };
  });

  // ---- derived ----
  const urgency = draft ? assessUrgency(draft) : null;
  const missing = useMemo(() => (draft ? findMissingFields(draft) : []), [draft]);
  const evidenceItems = useMemo(
    () => (draft ? evidenceChecklist(draft.fraudType, draft.moneyLost) : []),
    [draft]
  );
  const portalFields = useMemo(() => (draft ? buildPortalFields(draft) : []), [draft]);
  const bankLetter = useMemo(
    () =>
      draft
        ? buildBankLetter(
            draft,
            tracker.find((e) => e.channel !== "bank")?.reference,
            partner?.kind === "bank" ? partner.name : ""
          )
        : "",
    [draft, tracker, partner]
  );
  const showSafety =
    safety.selfHarm || safety.emergency || draft?.fraudType === "sextortion";

  const updateDraft = (patch: Partial<CyberCaseDraft>) =>
    setDraft((d) => (d ? { ...d, ...patch } : d));
  const updateSuspect = (key: keyof SuspectDetails, value: string[]) =>
    setDraft((d) => (d ? { ...d, suspect: { ...d.suspect, [key]: value } } : d));
  const updateTx = (i: number, patch: Partial<FraudTransaction>) =>
    setDraft((d) =>
      d
        ? {
            ...d,
            transactions: d.transactions.map((tx, j) => (j === i ? { ...tx, ...patch } : tx)),
          }
        : d
    );

  const copy = async (text: string, event?: FunnelEvent) => {
    try {
      await navigator.clipboard.writeText(text);
      if (event) trackEvent(event);
      onShowToast(t("cyber.copied"));
    } catch {
      // ignore
    }
  };

  const shareWithFamily = async () => {
    if (!draft) return;
    const text = buildShareText(draft, {
      heading: t("cyber.share.heading"),
      fraudType: t(`cyber.fraudTypes.${draft.fraudType}`),
      date: t("cyber.fields.incidentDate"),
      amount: t("cyber.fields.totalAmount"),
      reference: t("cyber.fields.reference"),
      sentTo: t("cyber.fields.toAccount"),
      scammer: t("cyber.fields.suspect"),
      next: t("cyber.share.next"),
    });
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: t("cyber.share.heading"), text });
        trackEvent("share");
        return;
      }
      await navigator.clipboard.writeText(text);
      trackEvent("share");
      onShowToast(t("cyber.share.copied"));
    } catch (err) {
      // The user closing the share sheet is not an error.
      if ((err as Error)?.name !== "AbortError") onShowToast(t("cyber.share.failed"));
    }
  };

  const addEntry = () => {
    if (!isValidReference(entryRef)) {
      setEntryError(t("cyber.invalidReference"));
      return;
    }
    trackEvent("tracker_add");
    setTracker((prev) => [
      ...prev,
      {
        id: newId(),
        channel: entryChannel,
        reference: entryRef.trim(),
        filedOn: entryDate || todayIso(),
        note: entryNote.trim(),
      },
    ]);
    setEntryRef("");
    setEntryNote("");
    setEntryError(null);
  };

  const downloadReminders = (entry: TrackerEntry) => {
    const ics = buildFollowUpIcs(entry, {
      summary: t("cyber.reminderSummary"),
      description: `${t("cyber.reminderDescription")} (${entry.reference})`,
    });
    if (ics) downloadText(`kyr-cyber-followup-${entry.filedOn}.ics`, ics, "text/calendar");
  };

  const explainStatus = async () => {
    if (!statusText.trim() || statusLoading) return;
    setStatusLoading(true);
    setStatusExplanation(null);
    try {
      const res = await fetch("/api/cyber", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "status",
          statusText,
          fraudType: draft?.fraudType ?? "other",
          languageCode,
        }),
      });
      const data = (await res.json()) as { explanation?: string | null };
      const explanation = data.explanation || t("cyber.explainUnavailable");
      setStatusExplanation(explanation);
      if (voiceRepliesEnabled) void say(explanation);
    } catch {
      setStatusExplanation(t("cyber.explainUnavailable"));
    } finally {
      setStatusLoading(false);
    }
  };

  // ---- render helpers ----
  const callButton = (
    <a href={`tel:${CYBER_HELPLINE}`} className={emergencyBtn}>
      <Phone className="h-5 w-5" strokeWidth={2} />
      {t("cyber.callNow")}
    </a>
  );

  const daysSince = draft ? daysSinceIncident(draft.incidentDate, todayIso()) : null;

  const urgentBanner =
    urgency === "call_now" || (!draft && step === 0) ? (
      <div
        role="alert"
        className="rounded-2xl border border-danger/25 bg-danger-soft p-4"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
          <div className="flex gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger" aria-hidden="true" />
            <div>
              <p className="text-body font-bold text-danger-strong">{t("cyber.urgentTitle")}</p>
              {!draft && (
                <p className="mt-1 text-body-sm text-danger-strong">
                  {t("cyber.urgentBody")} {t("cyber.urgentBank")}
                </p>
              )}
              {draft?.moneyLost && daysSince !== null && (
                <p className="mt-1 text-body-sm font-semibold text-danger-strong">
                  {t("cyber.bankDeadline.daysSince", { days: daysSince })}
                </p>
              )}
            </div>
          </div>
          <div className="shrink-0 [&>a]:w-full sm:[&>a]:w-auto">{callButton}</div>
        </div>
      </div>
    ) : urgency === "report_soon" ? (
      <div className="rounded-2xl border border-warning-line bg-warning-soft p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-body font-bold text-warning-strong">{t("cyber.reportSoonTitle")}</p>
            <p className="mt-1 text-body-sm text-warning-strong">{t("cyber.reportSoonBody")}</p>
          </div>
          <div className="shrink-0">{callButton}</div>
        </div>
      </div>
    ) : null;

  const stepper = (
    <div className="min-w-0 flex-1">
    <div className="sm:hidden" aria-hidden="true">
      <p className="text-body-sm font-semibold text-ink">
        {t("cyber.stepProgress", { current: step + 1, total: STEP_KEYS.length })}
        <span className="text-muted"> · {t(`cyber.steps.${STEP_KEYS[step]}`)}</span>
      </p>
      <div className="mt-2 flex gap-1">
        {STEP_KEYS.map((key, i) => (
          <span
            key={key}
            className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-primary" : "bg-line"}`}
          />
        ))}
      </div>
    </div>
    <ol
      ref={stepperRef}
      className="sr-only scroll-mt-20 sm:not-sr-only sm:flex sm:flex-wrap sm:gap-2"
      aria-label={t("cyber.stepsLabel")}
    >
      {STEP_KEYS.map((key, i) => {
        const enabled = i === 0 || Boolean(draft);
        const active = i === step;
        return (
          <li key={key}>
            <button
              type="button"
              disabled={!enabled}
              aria-current={active ? "step" : undefined}
              onClick={() => setStep(i)}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-body-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-40 ${
                active
                  ? "bg-primary text-white"
                  : "bg-white text-ink ring-1 ring-line-strong hover:bg-sunken"
              }`}
            >
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full text-caption font-bold ${
                  active ? "bg-white/20" : "bg-sunken"
                }`}
              >
                {i + 1}
              </span>
              {t(`cyber.steps.${key}`)}
            </button>
          </li>
        );
      })}
    </ol>
    </div>
  );

  const navButtons = step === 0 && !draft ? null : (
    <div className="flex flex-wrap justify-between gap-3">
      {step > 0 ? (
        <button
          type="button"
          className={secondaryBtn}
          onClick={() => setStep((s) => Math.max(0, s - 1))}
        >
          {t("cyber.back")}
        </button>
      ) : (
        <span />
      )}
      {step < STEP_KEYS.length - 1 && (
        <button
          type="button"
          className={primaryBtn}
          onClick={() => setStep((s) => Math.min(STEP_KEYS.length - 1, s + 1))}
          disabled={!draft}
        >
          {t("cyber.next")}
        </button>
      )}
    </div>
  );

  // ---- steps ----
  const describeStep = (
    <section className={card}>
      <h3 className="text-body-lg font-bold text-ink">{t("cyber.describeTitle")}</h3>
      <p className="mt-1 text-body-sm text-muted">{t("cyber.describeHint")}</p>
      <label htmlFor="cyber-description" className="sr-only">
        {t("cyber.describeTitle")}
      </label>
      <textarea
        id="cyber-description"
        rows={7}
        maxLength={MAX_DESCRIPTION_CHARS}
        className={`${inputCls} mt-4 min-h-[160px] leading-relaxed`}
        placeholder={t("cyber.describePlaceholder")}
        value={description}
        onChange={(e) => {
          if (e.target.value) markStart();
          setDescription(e.target.value);
        }}
      />
      {description.length > 0 && (
        <div className="mt-1 flex justify-end text-caption text-subtle">
          {t("cyber.charCount", { count: description.length, max: MAX_DESCRIPTION_CHARS })}
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={
            recording
              ? `${secondaryBtn} bg-danger-soft text-danger ring-1 ring-danger`
              : description.trim()
              ? secondaryBtn
              : primaryBtn
          }
          onClick={() => void toggleVoice()}
          disabled={transcribing || loading}
          aria-pressed={recording}
        >
          {recording ? <Square className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          {recording ? t("cyber.stopSpeaking") : t("cyber.speak")}
        </button>
        {(description.trim() || loading) && (
          <button
            type="button"
            className={primaryBtn}
            onClick={() => void analyse()}
            disabled={!description.trim() || loading || recording || transcribing}
          >
            {loading && <Loader2 className="h-5 w-5 animate-spin" />}
            {loading ? t("cyber.analysing") : t("cyber.analyse")}
          </button>
        )}
        {(recording || transcribing) && (
          <span className="text-body-sm text-muted" aria-live="polite">
            {recording ? t("cyber.listening") : t("cyber.transcribing")}
          </span>
        )}
      </div>
      <div className="mt-5 border-t border-line pt-4">
        {screenshotControl}
        <p className="mt-3 text-caption text-subtle">{t("cyber.privacyNote")}</p>
      </div>
    </section>
  );

  const reviewStep = draft && (
    <section className={`${card} space-y-5`}>
      <div>
        <h3 className="text-body-lg font-bold text-ink">{t("cyber.reviewTitle")}</h3>
        <p className="mt-1 text-body-sm text-muted">{t("cyber.reviewHint")}</p>
        {readyMs !== null && (
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-success-soft px-3 py-1 text-caption font-semibold text-success">
            <Check className="h-4 w-4" />
            {t("cyber.readyIn", { seconds: Math.max(1, Math.round(readyMs / 1000)) })}
          </p>
        )}
      </div>
      {guide.active ? (
        <div className="rounded-xl border-2 border-primary bg-primary-soft p-4" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-caption font-semibold text-primary">
              {t("cyber.voice.progress", { current: guide.index + 1, total: guide.total })}
            </p>
            <button type="button" className={secondaryBtn} onClick={stopVoice}>
              <Square className="h-4 w-4" />
              {t("cyber.voice.stopGuide")}
            </button>
          </div>
          {guide.field && (
            <p className="mt-2 text-body-lg font-semibold text-ink">
              {t(`cyber.voice.questions.${guide.field}`)}
            </p>
          )}
          {(guide.phase === "listening" || guide.phase === "updating") && (
            <p className="mt-2 flex items-center gap-2 text-body-sm text-muted">
              {guide.phase === "listening" ? (
                <Mic className="h-4 w-4 animate-pulse text-danger" />
              ) : (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              {guide.phase === "listening" ? t("cyber.voice.listening") : t("cyber.voice.updating")}
            </p>
          )}
          {guide.heard && (
            <p className="mt-1 text-body-sm text-ink">
              {t("cyber.voice.heard", { text: guide.heard })}
            </p>
          )}
        </div>
      ) : (
        voiceQuestionsFor(draft).length > 0 && (
          <button
            type="button"
            className={primaryBtn}
            onClick={() => void runGuide(draft, description)}
            disabled={recording || transcribing || loading}
          >
            <Mic className="h-5 w-5" />
            {t("cyber.voice.answerByVoice")}
          </button>
        )
      )}
      {!guide.active && screenshotControl}

      {!aiUsed && (
        <p className="rounded-xl bg-warning-soft p-3 text-body-sm text-warning-strong">
          {t("cyber.aiUnavailable")}
        </p>
      )}
      {draft.summaryLocal && (
        <div className="rounded-xl bg-sunken p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-caption font-semibold uppercase tracking-wide text-subtle">
              {t("cyber.summaryLabel")}
            </p>
            {onSpeakText && (
              <button
                type="button"
                onClick={() => void onSpeakText(draft.summaryLocal)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-primary hover:bg-white"
                aria-label={t("cyber.readAloud")}
                title={t("cyber.readAloud")}
              >
                <Volume2 className="h-5 w-5" />
              </button>
            )}
          </div>
          <p className="mt-1 text-body-sm text-ink">{draft.summaryLocal}</p>
        </div>
      )}

      {missing.length > 0 && (
        <div className="rounded-xl border border-line p-4">
          <p className="text-body-sm font-semibold text-ink">{t("cyber.missingTitle")}</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-body-sm text-muted">
            {missing.map((m) => (
              <li key={m}>{t(`cyber.missing.${m}`, { min: RECOMMENDED_NARRATIVE_CHARS })}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="cyber-type" className={labelCls}>
            {t("cyber.fields.fraudType")}
          </label>
          <select
            id="cyber-type"
            className={inputCls}
            value={draft.fraudType}
            onChange={(e) => updateDraft({ fraudType: e.target.value as FraudType })}
          >
            {FRAUD_TYPES.map((ft) => (
              <option key={ft} value={ft}>
                {t(`cyber.fraudTypes.${ft}`)}
              </option>
            ))}
          </select>
        </div>
        <label className="flex min-h-[44px] items-center gap-3 sm:col-span-2">
          <input
            type="checkbox"
            className="h-5 w-5 accent-primary"
            checked={draft.moneyLost}
            onChange={(e) => updateDraft({ moneyLost: e.target.checked })}
          />
          <span className="text-body-sm text-ink">{t("cyber.fields.moneyLost")}</span>
        </label>
        <div>
          <label htmlFor="cyber-date" className={labelCls}>
            {t("cyber.fields.incidentDate")}
          </label>
          <input
            id="cyber-date"
            type="date"
            max={todayIso()}
            className={inputCls}
            value={draft.incidentDate}
            onChange={(e) => updateDraft({ incidentDate: e.target.value })}
          />
        </div>
        <div>
          <label htmlFor="cyber-time" className={labelCls}>
            {t("cyber.fields.incidentTime")}
          </label>
          <input
            id="cyber-time"
            type="time"
            className={inputCls}
            value={draft.incidentTime}
            onChange={(e) => updateDraft({ incidentTime: e.target.value })}
          />
        </div>
        {draft.moneyLost && (
          <div>
            <label htmlFor="cyber-amount" className={labelCls}>
              {t("cyber.fields.totalAmount")}
            </label>
            <input
              id="cyber-amount"
              type="number"
              min={0}
              inputMode="decimal"
              className={inputCls}
              value={draft.totalAmount ?? ""}
              onChange={(e) =>
                updateDraft({ totalAmount: e.target.value ? Number(e.target.value) : null })
              }
            />
          </div>
        )}
        <div>
          <label htmlFor="cyber-platform" className={labelCls}>
            {t("cyber.fields.platform")}
          </label>
          <input
            id="cyber-platform"
            type="text"
            className={inputCls}
            value={draft.platform}
            onChange={(e) => updateDraft({ platform: e.target.value })}
          />
        </div>
      </div>

      {draft.moneyLost && (
        <div>
          <p className="text-body-sm font-semibold text-ink">{t("cyber.fields.transactions")}</p>
          <div className="mt-2 space-y-3">
            {draft.transactions.map((tx, i) => (
              <div key={i} className="grid gap-3 rounded-xl border border-line p-3 sm:grid-cols-2">
                <div>
                  <label htmlFor={`tx-ref-${i}`} className={labelCls}>
                    {t("cyber.fields.reference")}
                  </label>
                  <input
                    id={`tx-ref-${i}`}
                    className={inputCls}
                    value={tx.reference}
                    onChange={(e) => updateTx(i, { reference: e.target.value })}
                  />
                </div>
                <div>
                  <label htmlFor={`tx-amt-${i}`} className={labelCls}>
                    {t("cyber.fields.amount")}
                  </label>
                  <input
                    id={`tx-amt-${i}`}
                    type="number"
                    min={0}
                    inputMode="decimal"
                    className={inputCls}
                    value={tx.amount ?? ""}
                    onChange={(e) =>
                      updateTx(i, { amount: e.target.value ? Number(e.target.value) : null })
                    }
                  />
                </div>
                <div>
                  <label htmlFor={`tx-date-${i}`} className={labelCls}>
                    {t("cyber.fields.date")}
                  </label>
                  <input
                    id={`tx-date-${i}`}
                    type="date"
                    className={inputCls}
                    value={tx.date}
                    onChange={(e) => updateTx(i, { date: e.target.value })}
                  />
                </div>
                <div>
                  <label htmlFor={`tx-from-${i}`} className={labelCls}>
                    {t("cyber.fields.fromBank")}
                  </label>
                  <input
                    id={`tx-from-${i}`}
                    className={inputCls}
                    value={tx.fromBank}
                    onChange={(e) => updateTx(i, { fromBank: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor={`tx-to-${i}`} className={labelCls}>
                    {t("cyber.fields.toAccount")}
                  </label>
                  <input
                    id={`tx-to-${i}`}
                    className={inputCls}
                    value={tx.toAccount}
                    onChange={(e) => updateTx(i, { toAccount: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="button"
                    className={`${secondaryBtn} text-danger`}
                    onClick={() =>
                      updateDraft({ transactions: draft.transactions.filter((_, j) => j !== i) })
                    }
                  >
                    <Trash2 className="h-4 w-4" />
                    {t("cyber.fields.removeTransaction")}
                  </button>
                </div>
              </div>
            ))}
            <button
              type="button"
              className={secondaryBtn}
              onClick={() =>
                updateDraft({
                  transactions: [
                    ...draft.transactions,
                    { reference: "", amount: null, date: "", fromBank: "", toAccount: "" },
                  ],
                })
              }
            >
              <Plus className="h-4 w-4" />
              {t("cyber.fields.addTransaction")}
            </button>
          </div>
        </div>
      )}

      <div>
        <p className="text-body-sm font-semibold text-ink">{t("cyber.fields.suspect")}</p>
        <p className="text-caption text-subtle">{t("cyber.fields.listHint")}</p>
        {(() => {
          const shown = SUSPECT_KEYS.filter(
            (key, i) => i < 2 || draft.suspect[key].length > 0
          );
          const folded = SUSPECT_KEYS.filter((key) => !shown.includes(key));
          const field = (key: (typeof SUSPECT_KEYS)[number]) => (
            <div key={key}>
              <label htmlFor={`sus-${key}`} className={labelCls}>
                {t(`cyber.fields.${key}`)}
              </label>
              <ListInput
                id={`sus-${key}`}
                value={draft.suspect[key]}
                onCommit={(v) => updateSuspect(key, v)}
              />
            </div>
          );
          return (
            <>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">{shown.map(field)}</div>
              {folded.length > 0 && (
                <details className="group mt-3">
                  <summary className="inline-flex min-h-[44px] cursor-pointer list-none items-center gap-1.5 rounded-full text-body-sm font-semibold text-primary hover:text-primary-hover [&::-webkit-details-marker]:hidden">
                    <Plus className="h-4 w-4 transition-transform group-open:rotate-45" aria-hidden="true" />
                    {t("cyber.fields.moreSuspect")}
                  </summary>
                  <div className="mt-2 grid gap-3 sm:grid-cols-2">{folded.map(field)}</div>
                </details>
              )}
            </>
          );
        })()}
      </div>

      <div>
        <label htmlFor="cyber-narrative" className={labelCls}>
          {t("cyber.fields.narrative")}
        </label>
        <p className="mb-2 text-caption text-subtle">{t("cyber.fields.narrativeHint")}</p>
        <textarea
          id="cyber-narrative"
          rows={7}
          className={`${inputCls} leading-relaxed`}
          value={draft.narrativeEnglish}
          onChange={(e) => {
            narrativeEditedRef.current = true;
            updateDraft({ narrativeEnglish: e.target.value });
          }}
        />
        <div className="mt-1 flex justify-end text-caption text-subtle">
          {t("cyber.charCount", { count: draft.narrativeEnglish.length, max: 3000 })}
        </div>
      </div>
    </section>
  );

  const evidenceStep = draft && (
    <section className={card}>
      <h3 className="text-body-lg font-bold text-ink">{t("cyber.evidenceTitle")}</h3>
      <p className="mt-1 text-body-sm text-muted">{t("cyber.evidenceHint")}</p>
      <p className="mt-3 text-body-sm font-semibold text-primary" aria-live="polite">
        {t("cyber.evidenceProgress", {
          done: evidenceItems.filter((i) => evidenceDone.includes(i)).length,
          total: evidenceItems.length,
        })}
      </p>
      {onSpeakText && (
        <button
          type="button"
          className={`${secondaryBtn} mt-3`}
          onClick={() =>
            void say(evidenceItems.map((i) => t(`cyber.evidence.${i}`)).join(". "))
          }
        >
          <Volume2 className="h-4 w-4" />
          {t("cyber.readAloud")}
        </button>
      )}
      <ul className="mt-3 space-y-2">
        {evidenceItems.map((item) => {
          const done = evidenceDone.includes(item);
          return (
            <li key={item}>
              <label className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-xl border border-line p-3 hover:bg-sunken">
                <input
                  type="checkbox"
                  className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
                  checked={done}
                  onChange={() =>
                    setEvidenceDone((prev) =>
                      done ? prev.filter((x) => x !== item) : [...prev, item]
                    )
                  }
                />
                <span className={`text-body-sm ${done ? "text-subtle line-through" : "text-ink"}`}>
                  {t(`cyber.evidence.${item}`)}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-caption text-subtle">{t("cyber.evidenceTip")}</p>
    </section>
  );

  const portalStep = draft && (
    <div className="space-y-6">
      <section className={card}>
        <h3 className="text-body-lg font-bold text-ink">{t("cyber.portalTitle")}</h3>
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-body-sm text-muted">
          {(["step1", "step2", "step3", "step4", "step5"] as const).map((k) => (
            <li key={k}>{t(`cyber.portalSteps.${k}`)}</li>
          ))}
        </ol>
        <div className="mt-4 flex flex-wrap gap-3">
          {onSpeakText && (
            <button
              type="button"
              className={secondaryBtn}
              onClick={() =>
                void say(
                  (["step1", "step2", "step3", "step4", "step5"] as const)
                    .map((k) => t(`cyber.portalSteps.${k}`))
                    .join(" ")
                )
              }
            >
              <Volume2 className="h-4 w-4" />
              {t("cyber.readAloud")}
            </button>
          )}
          <a
            href={CYBER_PORTAL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={`${primaryBtn} max-sm:order-first max-sm:w-full`}
          >
            <ExternalLink className="h-5 w-5" />
            {t("cyber.openPortal")}
          </a>
          <button
            type="button"
            className={secondaryBtn}
            onClick={() =>
              void copy(
                portalFields
                  .map((f) => `${t(`cyber.portalFields.${f.id}`)}:\n${f.value}`)
                  .join("\n\n"),
                "portal_copy"
              )
            }
          >
            <ClipboardCopy className="h-5 w-5" />
            {t("cyber.copyAll")}
          </button>
          <button type="button" className={secondaryBtn} onClick={() => void shareWithFamily()}>
            <Share2 className="h-5 w-5" />
            {t("cyber.share.button")}
          </button>
        </div>
        <p className="mt-3 text-caption text-subtle">
          {t("cyber.share.hint")} {t("cyber.categoryNote")}
        </p>

        <ul className="mt-4 divide-y divide-line">
          {portalFields.map((f) => (
            <li key={f.id} className="flex items-start justify-between gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-caption font-semibold text-subtle">
                  {t(`cyber.portalFields.${f.id}`)}
                </p>
                <p className="mt-0.5 whitespace-pre-wrap break-words text-body-sm text-ink">
                  {f.value || <span className="italic text-subtle">{t("cyber.emptyValue")}</span>}
                </p>
                {f.id === "description" &&
                  f.value.length < RECOMMENDED_NARRATIVE_CHARS && (
                    <p className="mt-1 text-caption text-warning">{t("cyber.descriptionTooShort")}</p>
                  )}
              </div>
              {f.value && (
                <button
                  type="button"
                  className="btn btn-quiet -mr-3 shrink-0 text-primary"
                  onClick={() => void copy(f.value, "portal_copy")}
                >
                  <ClipboardCopy className="h-4 w-4" />
                  {t("cyber.copy")}
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      {draft.moneyLost && (
        <section className="rounded-2xl border border-warning-line bg-warning-soft p-4 sm:p-5">
          <h3 className="text-body-lg font-bold text-warning-strong">{t("cyber.bankDeadline.title")}</h3>
          <p className="mt-1 text-body-sm text-warning-strong">{t("cyber.bankDeadline.body")}</p>
          {daysSince !== null && (
            <p className="mt-2 text-body-sm font-semibold text-warning-strong">
              {t("cyber.bankDeadline.daysSince", { days: daysSince })}
            </p>
          )}
        </section>
      )}

      {draft.moneyLost && (
        <details className={`${card} group`}>
          <summary className="flex min-h-[44px] cursor-pointer list-none items-start justify-between gap-3 [&::-webkit-details-marker]:hidden">
            <span>
              <span className="block font-display text-body-lg font-bold text-ink">{t("cyber.bankLetterTitle")}</span>
              <span className="mt-1 block text-body-sm text-muted">{t("cyber.bankLetterHint")}</span>
            </span>
            <ChevronDown className="mt-1 h-5 w-5 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <pre
            tabIndex={0}
            aria-label={t("cyber.bankLetterTitle")}
            className="mt-3 max-h-[360px] overflow-auto whitespace-pre-wrap rounded-xl bg-sunken p-4 font-sans text-body-sm leading-relaxed text-ink">
            {bankLetter}
          </pre>
          <div className="mt-3 flex flex-wrap gap-3">
            <button type="button" className={secondaryBtn} onClick={() => void copy(bankLetter, "letter_copy")}>
              <ClipboardCopy className="h-4 w-4" />
              {t("cyber.copy")}
            </button>
            <button
              type="button"
              className={secondaryBtn}
              onClick={() => {
                downloadText("kyr-bank-letter.txt", bankLetter, "text/plain");
                trackEvent("letter_copy");
              }}
            >
              <Download className="h-4 w-4" />
              {t("cyber.downloadLetter")}
            </button>
          </div>
        </details>
      )}
    </div>
  );

  const today = todayIso();
  const trackStep = draft && (
    <div className="space-y-6">
      <section className={card}>
        <h3 className="text-body-lg font-bold text-ink">{t("cyber.trackTitle")}</h3>
        <p className="mt-1 text-body-sm text-muted">{t("cyber.trackHint")}</p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="trk-channel" className={labelCls}>
              {t("cyber.channelLabel")}
            </label>
            <select
              id="trk-channel"
              className={inputCls}
              value={entryChannel}
              onChange={(e) => setEntryChannel(e.target.value as FilingChannel)}
            >
              {CHANNELS.map((c) => (
                <option key={c} value={c}>
                  {t(`cyber.channel.${c}`)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="trk-ref" className={labelCls}>
              {t("cyber.referenceLabel")}
            </label>
            <input
              id="trk-ref"
              className={inputCls}
              value={entryRef}
              onChange={(e) => setEntryRef(e.target.value)}
              aria-invalid={Boolean(entryError)}
              aria-describedby={entryError ? "trk-ref-err" : undefined}
            />
          </div>
          <div>
            <label htmlFor="trk-date" className={labelCls}>
              {t("cyber.filedOnLabel")}
            </label>
            <input
              id="trk-date"
              type="date"
              max={today}
              className={inputCls}
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="trk-note" className={labelCls}>
              {t("cyber.noteLabel")}
            </label>
            <input
              id="trk-note"
              className={inputCls}
              maxLength={300}
              value={entryNote}
              onChange={(e) => setEntryNote(e.target.value)}
            />
          </div>
        </div>
        {entryError && (
          <p id="trk-ref-err" className="mt-2 text-body-sm text-danger">
            {entryError}
          </p>
        )}
        <button type="button" className={`${primaryBtn} mt-3`} onClick={addEntry}>
          <Plus className="h-5 w-5" />
          {t("cyber.addEntry")}
        </button>

        <div className="mt-5">
          {tracker.length === 0 ? (
            <p className="text-body-sm text-subtle">{t("cyber.noEntries")}</p>
          ) : (
            <ul className="space-y-3">
              {tracker.map((entry) => {
                const next = nextFollowUpDate(entry, today);
                return (
                  <li key={entry.id} className="rounded-xl border border-line p-4">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <p className="text-caption font-semibold text-subtle">
                          {t(`cyber.channel.${entry.channel}`)} · {entry.filedOn}
                        </p>
                        <p className="break-all font-mono text-body font-semibold text-ink">
                          {entry.reference}
                        </p>
                        {entry.note && <p className="text-body-sm text-muted">{entry.note}</p>}
                        <p className="mt-1 text-body-sm text-primary">
                          {next ? t("cyber.nextCheck", { date: next }) : t("cyber.noMoreChecks")}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-wrap gap-2">
                        <button
                          type="button"
                          className={secondaryBtn}
                          onClick={() => downloadReminders(entry)}
                        >
                          <CalendarPlus className="h-4 w-4" />
                          {t("cyber.addReminders")}
                        </button>
                        <button
                          type="button"
                          className={`${secondaryBtn} text-danger`}
                          onClick={() => setTracker((prev) => prev.filter((e) => e.id !== entry.id))}
                          aria-label={t("cyber.removeEntry")}
                          title={t("cyber.removeEntry")}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <p className="mt-4 text-body-sm text-muted">{t("cyber.checkStatusHow")}</p>
      </section>

      <section className={card}>
        <h3 className="text-body-lg font-bold text-ink">{t("cyber.explainTitle")}</h3>
        <p className="mt-1 text-body-sm text-muted">{t("cyber.explainHint")}</p>
        <label htmlFor="cyber-status" className="sr-only">
          {t("cyber.explainTitle")}
        </label>
        <textarea
          id="cyber-status"
          rows={3}
          maxLength={1000}
          className={`${inputCls} mt-3`}
          placeholder={t("cyber.explainPlaceholder")}
          value={statusText}
          onChange={(e) => setStatusText(e.target.value)}
        />
        <div className="mt-3 flex flex-wrap gap-3">
        <button
          type="button"
          className={recording ? `${secondaryBtn} bg-danger-soft text-danger ring-1 ring-danger` : secondaryBtn}
          aria-pressed={recording}
          onClick={async () => {
            if (recording) {
              stopVoice();
              return;
            }
            guideCancelRef.current = false;
            await pauseHandsFree?.();
            const heard = await captureOnce();
            guideCancelRef.current = true;
            resumeHandsFree?.();
            if (heard) setStatusText(heard.slice(0, 1000));
          }}
          disabled={statusLoading}
        >
          {recording ? <Square className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          {recording ? t("cyber.stopSpeaking") : t("cyber.voice.speakStatus")}
        </button>
        <button
          type="button"
          className={primaryBtn}
          onClick={() => void explainStatus()}
          disabled={!statusText.trim() || statusLoading}
        >
          {statusLoading && <Loader2 className="h-5 w-5 animate-spin" />}
          {statusLoading ? t("cyber.explaining") : t("cyber.explain")}
        </button>
        </div>
        {statusExplanation && (
          <div className="mt-4 rounded-xl bg-sunken p-4" aria-live="polite">
            <div className="flex items-start justify-between gap-2">
              <p className="whitespace-pre-wrap text-body-sm text-ink">{statusExplanation}</p>
              {onSpeakText && (
                <button
                  type="button"
                  onClick={() => void onSpeakText(statusExplanation)}
                  className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-primary hover:bg-white"
                  aria-label={t("cyber.readAloud")}
                  title={t("cyber.readAloud")}
                >
                  <Volume2 className="h-5 w-5" />
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      <section className={`${card} flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between`}>
        <p className="text-body-sm text-muted">{t("cyber.courtLink")}</p>
        <button type="button" className={`${secondaryBtn} shrink-0`} onClick={onOpenCaseStatus}>
          <FileSearch className="h-4 w-4" />
          {t("cyber.openCaseStatus")}
        </button>
      </section>
    </div>
  );

  return (
    <div lang={uiLanguage === "xx" ? "en" : uiLanguage} className="space-y-5">
      <header className="pt-1">
        <h2 className="text-title-lg font-bold tracking-tight text-ink">{t("cyber.title")}</h2>
        <p className="mt-1 max-w-prose text-body text-muted">{t("cyber.subtitle")}</p>
      </header>

      {partner && (
        <div className="rounded-2xl border border-line-strong bg-white p-4 text-body-sm text-ink">
          <p className="font-semibold">{t("cyber.partner.sentBy", { name: partner.name })}</p>
          <p className="mt-1 text-muted">{t("cyber.partner.trust")}</p>
          {partner.helpline && (
            <a href={`tel:${partner.helpline}`} className={`${secondaryBtn} mt-3`}>
              <Phone className="h-5 w-5" />
              {t("cyber.partner.callBank", { name: partner.name, phone: partner.helpline })}
            </a>
          )}
        </div>
      )}

      {showSafety && (
        <div role="alert" className="rounded-2xl border border-warning-line bg-warning-soft p-4 sm:p-5">
          <p className="text-body font-bold text-warning-strong">{t("cyber.safetyTitle")}</p>
          <p className="mt-1 text-body-sm text-warning-strong">{t("cyber.safetyBody")}</p>
          <a href="tel:112" className={`${emergencyBtn} mt-3`}>
            <Phone className="h-5 w-5" />
            112
          </a>
        </div>
      )}

      {urgentBanner}

      <div className="flex items-center gap-3">
        {stepper}
        <button
          type="button"
          onClick={() => void listenForCommand()}
          disabled={loading || guide.active || (recording && !commandListening)}
          aria-pressed={commandListening}
          className={
            commandListening
              ? `${secondaryBtn} shrink-0 bg-danger-soft text-danger ring-1 ring-danger max-sm:w-11 max-sm:px-0`
              : `${secondaryBtn} shrink-0 max-sm:w-11 max-sm:px-0`
          }
        >
          {commandListening ? (
            <Square className="h-5 w-5" />
          ) : (
            <Mic className="h-5 w-5" />
          )}
          <span className="sr-only sm:not-sr-only">
            {commandListening ? t("cyber.voice.listening") : t("cyber.voice.commandButton")}
          </span>
        </button>
      </div>
      <p className="-mt-3 text-caption text-subtle empty:hidden" aria-live="polite">
        {lastCommandHeard
          ? t("cyber.voice.heard", { text: lastCommandHeard })
          : commandListening
          ? t("cyber.voice.commandsHelp")
          : null}
      </p>

      {error && (
        <p role="alert" className="rounded-xl bg-danger-soft p-3 text-body-sm text-danger">
          {error}
        </p>
      )}

      {step === 0 && describeStep}
      {step === 1 && reviewStep}
      {step === 2 && evidenceStep}
      {step === 3 && portalStep}
      {step === 4 && trackStep}

      {navButtons}

      <footer className="space-y-3 border-t border-line pt-5">
        <p className="flex gap-2.5 text-body-sm text-muted">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <span>{t("cyber.notFilingNote")}</span>
        </p>
        <label className="flex min-h-[44px] cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
          />
          <span>
            <span className="block text-body-sm font-medium text-ink">{t("cyber.rememberLabel")}</span>
            <span className="block text-caption text-subtle">{t("cyber.rememberHint")}</span>
          </span>
        </label>
        {confirmReset ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-body-sm text-ink">{t("cyber.startOverConfirm")}</span>
            <button type="button" className={emergencyBtn} onClick={resetAll}>
              <Check className="h-4 w-4" />
              {t("cyber.startOver")}
            </button>
            <button type="button" className={secondaryBtn} onClick={() => setConfirmReset(false)}>
              {t("cyber.cancel")}
            </button>
          </div>
        ) : description || draft || tracker.length > 0 ? (
          <button
            type="button"
            className="btn btn-quiet -ml-3 text-muted"
            onClick={() => setConfirmReset(true)}
          >
            <RotateCcw className="h-4 w-4" />
            {t("cyber.startOver")}
          </button>
        ) : null}
        <p className="pt-2 text-center text-caption text-subtle">{t("cyber.disclaimer")}</p>
      </footer>
    </div>
  );
}
