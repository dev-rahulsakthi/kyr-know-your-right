"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CalendarPlus,
  Check,
  ClipboardCopy,
  Download,
  ExternalLink,
  ImagePlus,
  Info,
  Loader2,
  Mail,
  Mic,
  Phone,
  Plus,
  RotateCcw,
  Share2,
  ShieldAlert,
  Trash2,
  Volume2,
} from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import Select from "@/components/ui/Select";
import CyberVoiceStage from "@/features/cyber/CyberVoiceStage";
import LiveDetailsCard from "@/features/cyber/LiveDetailsCard";
import {
  FRAUD_TYPES,
  type CyberCaseDraft,
  type CyberPartner,
  type CyberStepIndex,
  type FilingChannel,
  type FraudType,
  type SavedCyberTracker,
  type TrackerEntry,
} from "@/features/cyber/types";
import { startWavRecording, type RecorderHandle } from "@/lib/audio-recorder";
import {
  buildBankLetter,
  buildFollowUpIcs,
  buildPoliceSummary,
  buildPortalFields,
  buildShareText,
  evidenceChecklist,
  formatInr,
  nextFollowUpDate,
  parseCyberCommand,
  type CyberEditableVoiceField,
} from "@/lib/cyber/builders";
import {
  MAX_DESCRIPTION_CHARS,
  MAX_STATUS_CHARS,
  RECOMMENDED_NARRATIVE_CHARS,
  appendVoiceAnswers,
  extractHeuristicDraft,
  fillEmptyFields,
  findMissingFields,
  voiceQuestionsFor,
  workingDaysBetween,
  type VoiceQuestionField,
} from "@/lib/cyber/extract";
import { CYBER_FACTS } from "@/lib/cyber/facts";
import { findPartner } from "@/lib/cyber/partners";
import {
  detectSensitiveCredential,
  formatDigitsForReadback,
  maskAccountLast4,
  normalizeSpokenAmount,
  normalizeSpokenUpi,
  validatePhone10,
  validateUtr,
} from "@/lib/spoken-numbers";
import {
  startBrowserSpeechRecognition,
  stopSpeaking,
  type BrowserSpeechHandle,
} from "@/lib/speech-client";
import type { LanguageCode } from "@/lib/types";
import type { ScreenVoiceHandler } from "@/lib/voice-guided";

const TRACKER_STORAGE_KEY = "kyr.cyberTracker.v1";
const STEP_KEYS = ["describe", "review", "evidence", "portal", "track"] as const;
const CHANNELS: FilingChannel[] = ["helpline", "portal", "bank", "police"];
const MAX_CLIP_SECONDS = 28;

export interface CyberFraudPanelProps {
  languageCode: LanguageCode;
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

export default function CyberFraudPanel({
  languageCode,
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

  const [step, setStep] = useState<CyberStepIndex>(0);
  const [description, setDescription] = useState("");
  const [draft, setDraft] = useState<CyberCaseDraft | null>(null);
  const [privateMode, setPrivateMode] = useState(false);
  const [aiUsed, setAiUsed] = useState(true);
  const [safety, setSafety] = useState({ selfHarm: false, emergency: false });
  const [selfHarmPaused, setSelfHarmPaused] = useState(false);
  const [credentialWarn, setCredentialWarn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showTypeBox, setShowTypeBox] = useState(false);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [speakingNow, setSpeakingNow] = useState(false);
  const [liveCaption, setLiveCaption] = useState("");
  const [showCallConfirm, setShowCallConfirm] = useState(false);
  const [readingShot, setReadingShot] = useState(false);
  const [portalFieldIdx, setPortalFieldIdx] = useState(0);

  const [tracker, setTracker] = useState<TrackerEntry[]>([]);
  const [rememberTracker, setRememberTracker] = useState(false);
  const [entryChannel, setEntryChannel] = useState<FilingChannel>("portal");
  const [entryRef, setEntryRef] = useState("");
  const [entryDate, setEntryDate] = useState(todayIso());
  const [entryNote, setEntryNote] = useState("");

  const [statusText, setStatusText] = useState("");
  const [statusExplanation, setStatusExplanation] = useState<string | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);

  const recorderRef = useRef<RecorderHandle | null>(null);
  const browserSpeechRef = useRef<BrowserSpeechHandle | null>(null);
  const clipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const captureFinishRef = useRef<((text: string) => void) | null>(null);
  const guideCancelRef = useRef(true);
  const lastInputWasVoiceRef = useRef(false);
  const welcomeSpokenRef = useRef(false);
  const lastPrefillIdRef = useRef<number | null>(null);
  const lastClearSignalRef = useRef(clearSignal);
  const shotInputRef = useRef<HTMLInputElement | null>(null);

  const partner: CyberPartner | null = useMemo(
    () => findPartner(partnerId),
    [partnerId]
  );

  useEffect(() => {
    trackCyberEvent("cyber_visit");
  }, []);

  // Opt-in 30-day localStorage tracker restore
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(TRACKER_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as SavedCyberTracker;
      if (parsed.version === 1 && parsed.expiresAt > new Date().toISOString()) {
        setTracker(Array.isArray(parsed.tracker) ? parsed.tracker : []);
        setRememberTracker(true);
      } else {
        window.localStorage.removeItem(TRACKER_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    try {
      if (!rememberTracker) {
        window.localStorage.removeItem(TRACKER_STORAGE_KEY);
        return;
      }
      const now = new Date();
      const exp = new Date(now.getTime() + 30 * 86_400_000);
      const payload: SavedCyberTracker = {
        version: 1,
        savedAt: now.toISOString(),
        expiresAt: exp.toISOString(),
        tracker,
      };
      window.localStorage.setItem(TRACKER_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }, [rememberTracker, tracker]);

  const stopVoice = useCallback(() => {
    const active = !guideCancelRef.current;
    guideCancelRef.current = true;
    if (active) stopSpeaking();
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
    setStep(0);
    setDescription("");
    setDraft(null);
    setSafety({ selfHarm: false, emergency: false });
    setSelfHarmPaused(false);
    setCredentialWarn(false);
    setError(null);
    setLiveCaption("");
    setShowCallConfirm(false);
    setTracker([]);
    setStatusText("");
    setStatusExplanation(null);
    try {
      window.localStorage.removeItem(TRACKER_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, [stopVoice]);

  useEffect(() => {
    if (lastClearSignalRef.current === clearSignal) return;
    lastClearSignalRef.current = clearSignal;
    resetAll();
    setRememberTracker(false);
  }, [clearSignal, resetAll]);

  useEffect(() => () => stopVoice(), [stopVoice]);

  const say = async (text: string) => {
    if (!onSpeakText || !text.trim()) return;
    setSpeakingNow(true);
    try {
      await onSpeakText(text);
    } catch {
      // best effort
    } finally {
      setSpeakingNow(false);
    }
  };

  const transcribeBlob = async (blob: Blob): Promise<{ ok: boolean; text: string }> => {
    try {
      const formData = new FormData();
      formData.append("file", blob, "cyber.wav");
      formData.append("language_code", languageCode);
      const res = await fetch("/api/stt", { method: "POST", body: formData });
      if (!res.ok) return { ok: false, text: "" };
      const data = (await res.json()) as { transcript?: string };
      return { ok: true, text: (data.transcript || "").trim() };
    } catch {
      return { ok: false, text: "" };
    }
  };

  const captureOnce = (): Promise<string> =>
    new Promise((resolve) => {
      let settled = false;
      const finish = (text: string) => {
        if (settled) return;
        settled = true;
        captureFinishRef.current = null;
        if (clipTimerRef.current) clearTimeout(clipTimerRef.current);
        clipTimerRef.current = null;
        recorderRef.current = null;
        browserSpeechRef.current = null;
        setRecording(false);
        const cred = detectSensitiveCredential(text);
        if (cred.detected) {
          setCredentialWarn(true);
          void say(t("cyber.credentialWarning"));
          resolve("");
          return;
        }
        resolve(cred.sanitized);
      };

      const startBrowserFallback = () => {
        if (settled || guideCancelRef.current) return finish("");
        setRecording(true);
        const handle = startBrowserSpeechRecognition(
          languageCode,
          (transcript) => finish(transcript.trim()),
          () => {
            setShowTypeBox(true);
            setError(t("cyber.voice.fallbackToText"));
            finish("");
          }
        );
        if (!handle) {
          setShowTypeBox(true);
          setError(t("cyber.voice.fallbackToText"));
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
            silenceStopMs: 1800,
            noSpeechTimeoutMs: 8000,
            onVadStop: (blob, reason) => {
              if (reason === "no-speech") return finish("");
              setTranscribing(true);
              void transcribeBlob(blob).then(({ ok, text }) => {
                setTranscribing(false);
                if (!ok) {
                  startBrowserFallback();
                  return;
                }
                finish(text);
              });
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
              void handle.stop().then((blob) =>
                transcribeBlob(blob).then(({ ok, text }) => {
                  if (!ok) startBrowserFallback();
                  else finish(text);
                })
              );
            }, MAX_CLIP_SECONDS * 1000);
          })
          .catch(() => startBrowserFallback());
        return;
      }
      startBrowserFallback();
    });

  const requestIntake = async (
    text: string
  ): Promise<{
    draft?: CyberCaseDraft;
    aiUsed?: boolean;
    emergency?: boolean;
    selfHarm?: boolean;
    credentialWarning?: boolean;
  } | null> => {
    if (privateMode) {
      const cred = detectSensitiveCredential(text);
      const localDraft = extractHeuristicDraft(cred.sanitized, {
        today: new Date(),
        languageCode,
      });
      return {
        draft: localDraft,
        aiUsed: false,
        emergency: false,
        selfHarm: false,
        credentialWarning: cred.detected,
      };
    }
    try {
      const res = await fetch("/api/cyber", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "intake",
          description: text,
          languageCode,
          today: todayIso(),
          privateMode,
        }),
      });
      const data = await res.json();
      return res.ok && data.draft ? data : null;
    } catch {
      return null;
    }
  };

  const confirmCriticalDetails = async (target: CyberCaseDraft) => {
    if (guideCancelRef.current) return;
    const parts: string[] = [];
    if (target.totalAmountInr !== null) {
      parts.push(`${t("cyber.liveCard.rows.amount")}: ${formatInr(target.totalAmountInr)}`);
    }
    const utr = target.transactions.find((tx) => tx.utr)?.utr;
    if (utr) {
      parts.push(`${t("cyber.liveCard.rows.utr")}: ${formatDigitsForReadback(utr)}`);
    }
    if (target.suspect.phones[0]) {
      parts.push(
        `${t("cyber.review.phonesLabel")}: ${formatDigitsForReadback(target.suspect.phones[0])}`
      );
    }
    if (target.suspect.upiIds[0]) {
      parts.push(`${t("cyber.liveCard.rows.scammerUpi")}: ${target.suspect.upiIds[0]}`);
    }
    if (parts.length === 0) return;

    await say(t("cyber.voice.confirmPrompt", { summary: parts.join(". ") }));
    if (guideCancelRef.current) return;
    const reply = await captureOnce();
    if (guideCancelRef.current || !reply) return;
    setLiveCaption(reply);
    const cmd = parseCyberCommand(reply);
    if (cmd?.type === "yes") {
      await say(t("cyber.voice.confirmConfirmed"));
    } else if (cmd?.type === "no" || cmd?.type === "correct") {
      setShowTypeBox(true);
      await say(t("cyber.voice.confirmRetry"));
    }
  };

  const runGuide = async (base: CyberCaseDraft, baseDesc: string) => {
    const questions = voiceQuestionsFor(base);
    if (questions.length === 0) {
      await confirmCriticalDetails(base);
      return;
    }
    guideCancelRef.current = false;
    await pauseHandsFree?.();
    const answers: Array<{ field: VoiceQuestionField; text: string }> = [];
    let latestDraft = base;

    try {
      for (let i = 0; i < questions.length; i++) {
        if (guideCancelRef.current) return;
        const field = questions[i];
        await say(t(`cyber.voice.questions.${field}`));
        if (guideCancelRef.current) return;

        let heard = "";
        for (let attempt = 0; attempt < 3; attempt++) {
          heard = await captureOnce();
          if (guideCancelRef.current) return;
          if (heard) {
            const cmd = parseCyberCommand(heard);
            if (cmd?.type === "stop") {
              guideCancelRef.current = true;
              return;
            }
            if (cmd?.type === "skip") {
              heard = "";
              break;
            }
            if (cmd?.type === "repeat") {
              await say(t(`cyber.voice.questions.${field}`));
              heard = "";
              continue;
            }
            if (field === "utr" && /^\d[\d\s-]*$/.test(heard)) {
              const v = validateUtr(heard);
              if (!v.ok && attempt < 2) {
                await say(t("cyber.voice.wrongUtrLength"));
                heard = "";
                continue;
              }
              heard = v.value || heard;
            } else if (field === "suspectContact" && /^\+?\d[\d\s-]*$/.test(heard)) {
              const v = validatePhone10(heard);
              if (!v.ok && attempt < 2) {
                await say(t("cyber.voice.wrongPhoneLength"));
                heard = "";
                continue;
              }
              heard = v.value || heard;
            }
            break;
          }
          if (attempt < 2) {
            await say(t("cyber.voice.retrySilence"));
          } else {
            setShowTypeBox(true);
          }
        }
        if (heard) {
          setLiveCaption(heard);
          answers.push({ field, text: heard });
        }
      }

      if (answers.length > 0) {
        const fullDesc = appendVoiceAnswers(baseDesc, answers);
        setDescription(fullDesc);
        const data = await requestIntake(fullDesc);
        if (data?.draft) {
          const fresh = data.draft;
          latestDraft = fillEmptyFields(latestDraft, fresh);
          setDraft((cur) => (cur ? fillEmptyFields(cur, fresh) : fresh));
        }
      }
      if (!guideCancelRef.current) {
        await confirmCriticalDetails(latestDraft);
      }
    } finally {
      guideCancelRef.current = true;
      resumeHandsFree?.();
    }
  };

  const analyse = async (textOverride?: string, opts: { voice?: boolean } = {}) => {
    const raw = (textOverride ?? description).trim();
    const cred = detectSensitiveCredential(raw);
    if (cred.detected) setCredentialWarn(true);
    const text = cred.sanitized.trim();
    if (!text || loading) return;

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
      if (data.credentialWarning) setCredentialWarn(true);
      fresh = data.draft;
      setDraft(fresh);
      setAiUsed(Boolean(data.aiUsed));
      const isSelfHarm = Boolean(data.selfHarm);
      const isEmergency = Boolean(data.emergency);
      setSafety({ selfHarm: isSelfHarm, emergency: isEmergency });
      if (isSelfHarm) {
        setSelfHarmPaused(true);
        return;
      }
      trackCyberEvent("details_ready");
      setStep(1);
    } finally {
      setLoading(false);
    }
    if (!fresh) return;

    if (voiceRepliesEnabled || voiceFlow) {
      const msg = [
        fresh.summaryLocal,
        fresh.urgency === "call_now"
          ? t("cyber.review.urgencyCallNow")
          : fresh.urgency === "report_soon"
          ? t("cyber.review.urgencyReportSoon")
          : "",
      ]
        .filter(Boolean)
        .join(" ");
      await say(msg);
    }
    if (voiceFlow) await runGuide(fresh, text);
  };

  useEffect(() => {
    if (!prefill || prefill.id === lastPrefillIdRef.current) return;
    lastPrefillIdRef.current = prefill.id;
    setAudioUnlocked(true);
    welcomeSpokenRef.current = true;
    const text = prefill.text.slice(0, MAX_DESCRIPTION_CHARS);
    setStep(0);
    if (text.trim().length < 30 && !/\d{3,}/.test(text)) {
      trackCyberEvent("voice_started");
      void (async () => {
        if (voiceRepliesEnabled) await say(t("cyber.voice.welcome"));
        await handleOrbTap();
      })();
      return;
    }
    setDescription(text);
    void analyse(text, { voice: voiceRepliesEnabled });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill]);

  const portalFields = useMemo(() => (draft ? buildPortalFields(draft) : []), [draft]);
  const bankLetter = useMemo(
    () =>
      draft
        ? buildBankLetter(draft, {
            partner,
            todayIso: todayIso(),
            rbiLine: t("cyber.review.bankWindowBody"),
          })
        : "",
    [draft, partner, t]
  );
  const policeSummary = useMemo(
    () => (draft ? buildPoliceSummary(draft, todayIso()) : ""),
    [draft]
  );

  const copyText = async (text: string, event?: CyberCounterEvent) => {
    try {
      await navigator.clipboard.writeText(text);
      if (event) trackCyberEvent(event);
      onShowToast(t("cyber.copied"));
    } catch {
      // ignore
    }
  };

  const applyFieldEdit = (field: CyberEditableVoiceField, rawVal: string): string => {
    if (!draft) return t("cyber.emptyValue");
    const cred = detectSensitiveCredential(rawVal);
    if (cred.detected) {
      setCredentialWarn(true);
      return t("cyber.credentialWarning");
    }
    const val = cred.sanitized.trim();
    if (!val) return t("cyber.voice.notUnderstood");

    if (field === "amount") {
      const parsed = normalizeSpokenAmount(val);
      if (parsed === null) return t("cyber.voice.notUnderstood");
      setDraft((d) => (d ? { ...d, totalAmountInr: parsed, moneyLost: true } : d));
      return `${t("cyber.liveCard.rows.amount")}: ${formatInr(parsed)}`;
    }
    if (field === "incidentDate") {
      setDraft((d) => (d ? { ...d, incidentDate: val } : d));
      return `${t("cyber.review.dateLabel")}: ${val}`;
    }
    if (field === "incidentTime") {
      setDraft((d) => (d ? { ...d, incidentTime: val } : d));
      return `${t("cyber.review.timeLabel")}: ${val}`;
    }
    if (field === "fromBankOrApp") {
      setDraft((d) => {
        if (!d) return d;
        const txs =
          d.transactions.length > 0
            ? d.transactions.map((tx, idx) =>
                idx === 0 ? { ...tx, fromBankOrApp: val } : tx
              )
            : [
                {
                  amountInr: d.totalAmountInr,
                  dateTime: d.incidentDate,
                  mode: "upi" as const,
                  utr: "",
                  fromBankOrApp: val,
                  fromAccountLast4: "",
                  toAccountOrUpiId: "",
                  toBank: "",
                },
              ];
        return { ...d, transactions: txs };
      });
      return `${t("cyber.liveCard.rows.bankApp")}: ${val}`;
    }
    if (field === "utr") {
      const check = validateUtr(val);
      if (!check.ok) return t("cyber.voice.wrongUtrLength");
      setDraft((d) => {
        if (!d) return d;
        const txs =
          d.transactions.length > 0
            ? d.transactions.map((tx, idx) =>
                idx === 0 ? { ...tx, utr: check.value, needsCheck: false } : tx
              )
            : [
                {
                  amountInr: d.totalAmountInr,
                  dateTime: d.incidentDate,
                  mode: "upi" as const,
                  utr: check.value,
                  fromBankOrApp: "",
                  fromAccountLast4: "",
                  toAccountOrUpiId: "",
                  toBank: "",
                },
              ];
        return { ...d, transactions: txs };
      });
      return `${t("cyber.liveCard.rows.utr")}: ${formatDigitsForReadback(check.value)}`;
    }
    if (field === "upi") {
      const upi = normalizeSpokenUpi(val) || val.replace(/\s+/g, "");
      setDraft((d) =>
        d
          ? {
              ...d,
              suspect: {
                ...d.suspect,
                upiIds: [upi, ...d.suspect.upiIds.filter((u) => u !== upi)],
              },
            }
          : d
      );
      return `${t("cyber.liveCard.rows.scammerUpi")}: ${upi}`;
    }
    if (field === "phone") {
      const check = validatePhone10(val);
      if (!check.ok) return t("cyber.voice.wrongPhoneLength");
      setDraft((d) =>
        d
          ? {
              ...d,
              suspect: {
                ...d.suspect,
                phones: [check.value, ...d.suspect.phones.filter((p) => p !== check.value)],
              },
            }
          : d
      );
      return `${t("cyber.review.phonesLabel")}: ${formatDigitsForReadback(check.value)}`;
    }
    return t("cyber.voice.notUnderstood");
  };

  const readStepText = (idx: CyberStepIndex): string => {
    if (!draft || idx === 0) return t("cyber.describeHint");
    if (idx === 1) return draft.summaryLocal || t("cyber.review.title");
    if (idx === 2) {
      return evidenceChecklist(draft.fraudType, draft.moneyLost)
        .map((id) => t(`cyber.evidence.items.${id}`))
        .join(". ");
    }
    if (idx === 3 && portalFields.length > 0) {
      const pf = portalFields[Math.min(portalFieldIdx, portalFields.length - 1)];
      return t("cyber.voice.portalFieldRead", {
        field: t(`cyber.report.portalFields.${pf.id}`),
        value: pf.value || t("cyber.emptyValue"),
      });
    }
    return t("cyber.track.hint");
  };

  const goToStep = (target: number): string => {
    const clamped = Math.max(0, Math.min(4, target)) as CyberStepIndex;
    if (clamped > 0 && !draft) return t("cyber.describeHint");
    setStep(clamped);
    if (clamped === 3) setPortalFieldIdx(0);
    if (clamped >= 3) trackCyberEvent("voice_completed");
    return t(`cyber.steps.${STEP_KEYS[clamped]}`);
  };

  const executeVoiceInput = (heard: string): string | null => {
    const cred = detectSensitiveCredential(heard);
    if (cred.detected) {
      setCredentialWarn(true);
      return t("cyber.credentialWarning");
    }
    const text = cred.sanitized.trim();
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
        if (step === 3 && portalFieldIdx < portalFields.length - 1) {
          const nextIdx = portalFieldIdx + 1;
          setPortalFieldIdx(nextIdx);
          const pf = portalFields[nextIdx];
          return t("cyber.voice.portalFieldRead", {
            field: t(`cyber.report.portalFields.${pf.id}`),
            value: pf.value || t("cyber.emptyValue"),
          });
        }
        return goToStep(step + 1);
      case "back":
        return goToStep(step - 1);
      case "goto":
        return goToStep(cmd.step);
      case "read":
      case "repeat":
        return readStepText(step);
      case "ask":
        if (!draft) return t("cyber.describeHint");
        setStep(1);
        void runGuide(draft, description);
        return null;
      case "call":
        setShowCallConfirm(true);
        trackCyberEvent("call_tapped");
        return t("cyber.tapToCall");
      case "stop":
        stopVoice();
        stopSpeaking();
        return null;
      case "help":
        return t("cyber.voice.youCanSayHint", {
          commands: t(`cyber.voice.stepHints.${STEP_KEYS[step]}`),
        });
      case "yes":
        return goToStep(step + 1);
      case "no":
      case "correct":
        setShowTypeBox(true);
        return t("cyber.voice.confirmRetry");
      case "skip":
        return goToStep(step + 1);
      case "slower":
        return t("cyber.voice.slowerReply");
      case "faster":
        return t("cyber.voice.fasterReply");
      case "copy": {
        if (step === 3 && portalFields.length > 0) {
          const pf = portalFields[Math.min(portalFieldIdx, portalFields.length - 1)];
          if (pf.value) {
            void copyText(pf.value, "portal_copied");
            return t("cyber.voice.copiedField", {
              field: t(`cyber.report.portalFields.${pf.id}`),
            });
          }
        }
        return t("cyber.voice.notUnderstood");
      }
      case "copy_all": {
        const all = portalFields
          .filter((pf) => pf.value)
          .map((pf) => `${t(`cyber.report.portalFields.${pf.id}`)}: ${pf.value}`)
          .join("\n\n");
        void copyText(all, "portal_copied");
        return t("cyber.copied");
      }
      case "copy_bank_letter":
        void copyText(bankLetter, "bank_letter_copied");
        return t("cyber.copied");
      case "download_reminders":
        if (tracker.length > 0) {
          const ics = buildFollowUpIcs(tracker[0]);
          if (ics) {
            trackCyberEvent("reminder_downloaded");
            const blob = new Blob([ics], { type: "text/calendar" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `kyr-cyber-followup-${tracker[0].filedOn}.ics`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          }
        }
        return t("cyber.track.downloadIcs");
      case "done":
        trackCyberEvent("voice_completed");
        return t("cyber.voice.doneReply");
      case "start_over":
        resetAll();
        return t("cyber.voice.welcome");
      case "set_field":
        return applyFieldEdit(cmd.field, cmd.value);
    }
  };

  const handleOrbTap = async () => {
    const firstTap = !audioUnlocked;
    setAudioUnlocked(true);
    if (speakingNow) {
      stopSpeaking();
      setSpeakingNow(false);
      return;
    }
    if (recording) {
      stopVoice();
      return;
    }
    if (firstTap && voiceRepliesEnabled && !welcomeSpokenRef.current && step === 0 && !draft) {
      welcomeSpokenRef.current = true;
      trackCyberEvent("voice_started");
      await pauseHandsFree?.();
      await say(t("cyber.voice.welcome"));
    }
    guideCancelRef.current = false;
    await pauseHandsFree?.();
    let heard = "";
    try {
      heard = await captureOnce();
    } finally {
      guideCancelRef.current = true;
      resumeHandsFree?.();
    }
    if (heard) {
      setLiveCaption(heard);
      const reply = executeVoiceInput(heard);
      if (reply) await say(reply);
    }
  };

  useEffect(() => {
    if (!voiceHandlerRef) return;
    voiceHandlerRef.current = {
      onWake: () => null,
      onTranscript: async (transcript) => {
        setLiveCaption(transcript);
        const reply = executeVoiceInput(transcript);
        return reply ? { ok: true, reply, continueFollowUp: false } : { ok: false };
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
      setDescription(combined);
      onShowToast(t("cyber.screenshot.added"));
      await analyse(combined);
    } catch {
      setError(t("cyber.screenshot.failed"));
    } finally {
      setReadingShot(false);
    }
  };

  const workingDays = draft
    ? workingDaysBetween(draft.incidentDate, todayIso())
    : null;
  const evidenceItems = draft
    ? evidenceChecklist(draft.fraudType, draft.moneyLost)
    : [];

  const statusTextLine = !audioUnlocked
    ? t("cyber.voice.tapToStart")
    : recording
    ? t("cyber.voice.statusListening")
    : loading || transcribing
    ? t("cyber.voice.statusThinking")
    : speakingNow
    ? t("cyber.voice.statusSpeaking")
    : t("cyber.voice.statusWaiting");

  if (selfHarmPaused) {
    return (
      <div
        lang={uiLanguage === "xx" ? "en" : uiLanguage}
        role="alert"
        className="mx-auto max-w-2xl space-y-4 rounded-2xl border border-amber-300 bg-amber-50 p-6"
      >
        <h2 className="text-[20px] font-bold text-amber-950">{t("cyber.selfHarmTitle")}</h2>
        <p className="text-[16px] leading-[1.7] text-amber-900">{t("cyber.selfHarmBody")}</p>
        <div className="flex flex-wrap gap-3">
          <a
            href={`tel:${CYBER_FACTS.emergency112.value}`}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#B42318] px-5 py-2.5 text-[15px] font-semibold text-white"
          >
            <Phone className="h-5 w-5" /> 112
          </a>
          <a
            href={`tel:${CYBER_FACTS.nalsa15100.value}`}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#1F3A8A] px-5 py-2.5 text-[15px] font-semibold text-white"
          >
            <Phone className="h-5 w-5" /> 15100
          </a>
          <button
            type="button"
            onClick={() => {
              setSelfHarmPaused(false);
              setStep(1);
            }}
            className="inline-flex min-h-[44px] items-center rounded-full bg-white px-5 py-2.5 text-[15px] font-semibold text-[#0F172A] ring-1 ring-slate-900/15"
          >
            {t("cyber.selfHarmContinue")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div lang={uiLanguage === "xx" ? "en" : uiLanguage} className="space-y-5 pb-20 sm:pb-0">
      <header>
        <h2 className="text-[24px] font-bold tracking-tight text-[#0F172A]">{t("cyber.title")}</h2>
        <p className="mt-1 text-[15px] leading-[1.7] text-[#475569]">{t("cyber.subtitle")}</p>
      </header>

      {partner && (
        <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-900/10">
          <p className="text-[15px] font-semibold text-[#0F172A]">
            {t("cyber.partner.sentBy", { name: partner.name })}
          </p>
          <p className="mt-0.5 text-[13px] text-[#475569]">{t("cyber.partner.trust")}</p>
        </div>
      )}

      {(safety.emergency || draft?.fraudType === "sextortion_or_blackmail") && (
        <div role="alert" className="rounded-2xl border border-amber-300 bg-amber-50 p-4">
          <p className="text-[16px] font-bold text-amber-950">{t("cyber.emergencyTitle")}</p>
          <p className="mt-1 text-[14px] text-amber-900">{t("cyber.emergencyBody")}</p>
          {draft?.fraudType === "sextortion_or_blackmail" && (
            <p className="mt-1 text-[14px] font-semibold text-amber-950">
              {t("cyber.sextortionMinorNote")}
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <a
              href={`tel:${CYBER_FACTS.emergency112.value}`}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#B42318] px-4 py-2 text-[14px] font-semibold text-white"
            >
              <Phone className="h-4 w-4" /> 112
            </a>
            {draft?.fraudType === "sextortion_or_blackmail" && (
              <a
                href={`tel:${CYBER_FACTS.childline1098.value}`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-white px-4 py-2 text-[14px] font-semibold text-amber-950 ring-1 ring-amber-400"
              >
                <Phone className="h-4 w-4" /> 1098
              </a>
            )}
          </div>
        </div>
      )}

      {/* Always-visible 1930 strip */}
      <div className="rounded-2xl border border-red-200 bg-[#FDECEA] p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#B42318]" aria-hidden="true" />
            <p className="text-[16px] font-bold text-[#7A1811]">{t("cyber.urgentStrip")}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href={`tel:${CYBER_FACTS.helpline1930.value}`}
              onClick={() => trackCyberEvent("call_tapped")}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#B42318] px-5 py-2 text-[15px] font-semibold text-white hover:bg-[#911B12]"
            >
              <Phone className="h-5 w-5" />
              {t("cyber.callHelpline")}
            </a>
            <button
              type="button"
              onClick={() => void copyText(CYBER_FACTS.helpline1930.value)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-white px-4 py-2 text-[14px] font-semibold text-[#0F172A] ring-1 ring-slate-900/10"
            >
              <ClipboardCopy className="h-4 w-4" />
              {t("cyber.copyNumber")}
            </button>
          </div>
        </div>
      </div>

      {showCallConfirm && (
        <div className="rounded-2xl border-2 border-[#B42318] bg-white p-4 text-center">
          <a
            href={`tel:${CYBER_FACTS.helpline1930.value}`}
            onClick={() => trackCyberEvent("call_tapped")}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#B42318] px-5 py-3 text-[16px] font-bold text-white"
          >
            <Phone className="h-5 w-5" />
            {t("cyber.tapToCall")}
          </a>
        </div>
      )}

      {credentialWarn && (
        <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-[14px] font-semibold text-amber-950">
          {t("cyber.credentialWarning")}
        </p>
      )}

      {error && (
        <p role="alert" className="rounded-xl bg-[#FDECEA] p-3 text-[14px] text-[#B42318]">
          {error}
        </p>
      )}

      {/* 2-column layout at 1024px+ */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-start">
        <div className="min-w-0 space-y-5">
          <CyberVoiceStage
            orbListening={recording}
            orbThinking={loading || transcribing}
            speakingNow={speakingNow}
            disabled={loading || transcribing}
            statusText={statusTextLine}
            liveCaption={liveCaption ? t("cyber.voice.heard", { text: liveCaption }) : null}
            youCanSayText={t("cyber.voice.youCanSayHint", {
              commands: t(`cyber.voice.stepHints.${STEP_KEYS[step]}`),
            })}
            headphoneTip={t("cyber.voice.headphoneTip")}
            showTypeBox={showTypeBox}
            typeLabel={t("cyber.typeInstead")}
            hideTypeLabel={t("cyber.hideTyping")}
            onOrbClick={() => void handleOrbTap()}
            onToggleType={() => setShowTypeBox((v) => !v)}
          />

          {/* Stepper */}
          <ol className="flex flex-wrap gap-2" aria-label={t("cyber.stepsLabel")}>
            {STEP_KEYS.map((key, idx) => {
              const enabled = idx === 0 || Boolean(draft);
              const active = idx === step;
              return (
                <li key={key}>
                  <button
                    type="button"
                    disabled={!enabled}
                    aria-current={active ? "step" : undefined}
                    onClick={() => setStep(idx as CyberStepIndex)}
                    className={`inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-[14px] font-semibold disabled:opacity-40 ${
                      active
                        ? "bg-[#1F3A8A] text-white"
                        : "bg-white text-[#0F172A] ring-1 ring-slate-900/10"
                    }`}
                  >
                    <span>{idx + 1}.</span>
                    <span>{t(`cyber.steps.${key}`)}</span>
                  </button>
                </li>
              );
            })}
          </ol>

          {/* Step 0: Tell us */}
          {step === 0 && (
            <section className="space-y-4 rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06]">
              <p className="text-[14px] leading-[1.7] text-[#475569]">{t("cyber.describeHint")}</p>

              <label className="flex min-h-[44px] cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-[#1F3A8A]"
                  checked={privateMode}
                  onChange={(e) => setPrivateMode(e.target.checked)}
                />
                <span>
                  <span className="block text-[14px] font-semibold text-[#0F172A]">
                    {t("cyber.privateMode")}
                  </span>
                  <span className="block text-[12px] text-[#64748B]">
                    {t("cyber.privateModeHint")}
                  </span>
                </span>
              </label>

              {showTypeBox && (
                <div className="space-y-3">
                  <textarea
                    id="cyber-description"
                    rows={5}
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
                    placeholder={t("cyber.describePlaceholder")}
                    className="w-full rounded-xl border border-slate-300 p-3 text-[16px] leading-[1.6] text-[#0F172A]"
                  />
                  <button
                    type="button"
                    disabled={!description.trim() || loading}
                    onClick={() => void analyse()}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#1F3A8A] px-5 py-2.5 text-[15px] font-semibold text-white disabled:opacity-50"
                  >
                    {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                    {loading ? t("cyber.analysing") : t("cyber.analyse")}
                  </button>
                </div>
              )}

              <div className="border-t border-slate-200 pt-3">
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
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#F8FAFC] px-4 py-2 text-[14px] font-semibold text-[#1F3A8A] ring-1 ring-slate-900/10"
                >
                  {readingShot ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ImagePlus className="h-4 w-4" />
                  )}
                  {readingShot ? t("cyber.screenshot.reading") : t("cyber.screenshot.button")}
                </button>
                <p className="mt-3 text-[13px] text-[#475569]">{t("cyber.privacyOneLine")}</p>
                <details className="mt-1.5">
                  <summary className="cursor-pointer text-[13px] font-semibold text-[#1F3A8A]">
                    {t("cyber.dataHandledTitle")}
                  </summary>
                  <p className="mt-1 text-[13px] text-[#475569]">{t("cyber.privacyDetails")}</p>
                </details>
              </div>
            </section>
          )}

          {/* Step 1: Check details */}
          {step === 1 && draft && (
            <section className="space-y-4 rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[18px] font-bold text-[#0F172A]">{t("cyber.review.title")}</h3>
                <button
                  type="button"
                  onClick={() => void runGuide(draft, description)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#1F3A8A] px-4 py-2 text-[14px] font-semibold text-white"
                >
                  <Mic className="h-4 w-4" />
                  {t("cyber.review.answerByVoice")}
                </button>
              </div>

              {!aiUsed && (
                <p className="rounded-xl bg-amber-50 p-3 text-[14px] text-amber-950">
                  {t("cyber.aiFallbackNote")}
                </p>
              )}

              {draft.summaryLocal && (
                <div className="rounded-xl bg-[#F8FAFC] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold uppercase text-[#64748B]">
                      {t("cyber.review.summaryLabel")}
                    </span>
                    <button
                      type="button"
                      onClick={() => void say(draft.summaryLocal)}
                      className="inline-flex min-h-[36px] items-center gap-1 text-[13px] font-semibold text-[#1F3A8A]"
                    >
                      <Volume2 className="h-4 w-4" />
                      {t("cyber.readAloud")}
                    </button>
                  </div>
                  <p className="mt-1 text-[15px] leading-[1.7] text-[#0F172A]">
                    {draft.summaryLocal}
                  </p>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[13px] font-semibold text-[#0F172A]">
                    {t("cyber.review.fraudTypeLabel")}
                  </label>
                  <Select
                    value={draft.fraudType}
                    onChange={(v) => setDraft({ ...draft, fraudType: v as FraudType })}
                    options={FRAUD_TYPES.map((ft) => ({
                      value: ft,
                      label: t(`cyber.fraudTypes.${ft}`),
                    }))}
                  />
                </div>
                <div>
                  <label htmlFor="cyber-review-date" className="mb-1 block text-[13px] font-semibold text-[#0F172A]">
                    {t("cyber.review.dateLabel")}
                  </label>
                  <input
                    id="cyber-review-date"
                    type="date"
                    max={todayIso()}
                    value={draft.incidentDate}
                    onChange={(e) => setDraft({ ...draft, incidentDate: e.target.value })}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-[16px]"
                  />
                </div>
                <div>
                  <label htmlFor="cyber-review-amount" className="mb-1 block text-[13px] font-semibold text-[#0F172A]">
                    {t("cyber.review.amountLabel")}
                  </label>
                  <input
                    id="cyber-review-amount"
                    type="number"
                    min={0}
                    value={draft.totalAmountInr ?? ""}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        totalAmountInr: e.target.value ? Number(e.target.value) : null,
                        moneyLost: Boolean(e.target.value),
                      })
                    }
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-[16px]"
                  />
                </div>
                <div>
                  <label htmlFor="cyber-review-utr" className="mb-1 block text-[13px] font-semibold text-[#0F172A]">
                    {t("cyber.review.utrLabel")}
                  </label>
                  <input
                    id="cyber-review-utr"
                    type="text"
                    value={draft.transactions[0]?.utr || ""}
                    onChange={(e) => applyFieldEdit("utr", e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-[16px]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="cyber-review-narrative" className="mb-1 block text-[13px] font-semibold text-[#0F172A]">
                  {t("cyber.review.narrativeLabel")}
                </label>
                <textarea
                  id="cyber-review-narrative"
                  rows={4}
                  value={draft.narrative}
                  onChange={(e) => {
                    const cred = detectSensitiveCredential(e.target.value);
                    if (cred.detected) {
                      setCredentialWarn(true);
                      setDraft({ ...draft, narrative: cred.sanitized });
                      return;
                    }
                    setDraft({ ...draft, narrative: e.target.value });
                  }}
                  className="w-full rounded-xl border border-slate-300 p-3 text-[16px] leading-[1.6]"
                />
                {draft.narrative.trim().length < RECOMMENDED_NARRATIVE_CHARS && (
                  <p className="mt-1 text-[13px] text-[#64748B]">
                    {t("cyber.review.narrativeShortHint", { min: RECOMMENDED_NARRATIVE_CHARS })}
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4">
                <p className="text-[14px] font-bold text-[#1F3A8A]">
                  {t("cyber.review.bankWindowTitle")}
                </p>
                <p className="mt-1 text-[13px] leading-[1.65] text-[#0F172A]">
                  {t("cyber.review.bankWindowBody")}
                </p>
                {workingDays !== null && (
                  <p className="mt-1 text-[13px] font-semibold text-[#1F3A8A]">
                    {t("cyber.review.bankWindowDays", { days: workingDays })}
                  </p>
                )}
                <a
                  href={CYBER_FACTS.rbiCircularRef.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-flex items-center gap-1 text-[13px] font-semibold text-[#1F3A8A] underline"
                >
                  {CYBER_FACTS.rbiCircularRef.value}
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </section>
          )}

          {/* Step 2: Evidence */}
          {step === 2 && draft && (
            <section className="space-y-4 rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06]">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[18px] font-bold text-[#0F172A]">{t("cyber.evidence.title")}</h3>
                <span className="rounded-full bg-[#E8EDF9] px-3 py-1 text-[12px] font-semibold text-[#1F3A8A]">
                  {t("cyber.evidence.progress", {
                    done: draft.evidenceDone.length,
                    total: evidenceItems.length,
                  })}
                </span>
              </div>
              <p className="text-[14px] text-[#475569]">{t("cyber.evidence.hint")}</p>
              <ul className="space-y-2.5">
                {evidenceItems.map((id) => {
                  const checked = draft.evidenceDone.includes(id);
                  return (
                    <li key={id}>
                      <label className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-xl bg-[#F8FAFC] p-3">
                        <input
                          type="checkbox"
                          className="mt-1 h-5 w-5 shrink-0 accent-[#1F3A8A]"
                          checked={checked}
                          onChange={() =>
                            setDraft({
                              ...draft,
                              evidenceDone: checked
                                ? draft.evidenceDone.filter((x) => x !== id)
                                : [...draft.evidenceDone, id],
                            })
                          }
                        />
                        <span className="text-[15px] leading-[1.6] text-[#0F172A]">
                          {t(`cyber.evidence.items.${id}`)}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* Step 3: Report */}
          {step === 3 && draft && (
            <div className="space-y-4">
              <div className="rounded-xl bg-amber-50 p-3 text-[14px] font-semibold text-amber-950">
                {t("cyber.report.disclaimerLine")}
              </div>

              {/* Channel 1: 1930 */}
              <section className="space-y-3 rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06]">
                <h3 className="text-[17px] font-bold text-[#0F172A]">
                  {t("cyber.report.channelHelplineTitle")}
                </h3>
                <p className="rounded-xl bg-[#F8FAFC] p-3 text-[14px] leading-[1.6] text-[#0F172A]">
                  {t("cyber.report.channelHelplineScript", {
                    amount: formatInr(draft.totalAmountInr) || "-",
                    date: draft.incidentDate || "-",
                    fraudType: t(`cyber.fraudTypes.${draft.fraudType}`),
                    utr: draft.transactions[0]?.utr || "-",
                  })}
                </p>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={`tel:${CYBER_FACTS.helpline1930.value}`}
                    onClick={() => trackCyberEvent("call_tapped")}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#B42318] px-4 py-2 text-[14px] font-semibold text-white"
                  >
                    <Phone className="h-4 w-4" />
                    {t("cyber.callHelpline")}
                  </a>
                  <button
                    type="button"
                    onClick={() =>
                      void say(
                        t("cyber.report.channelHelplineScript", {
                          amount: formatInr(draft.totalAmountInr) || "-",
                          date: draft.incidentDate || "-",
                          fraudType: t(`cyber.fraudTypes.${draft.fraudType}`),
                          utr: draft.transactions[0]?.utr || "-",
                        })
                      )
                    }
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#F8FAFC] px-4 py-2 text-[14px] font-semibold text-[#0F172A] ring-1 ring-slate-900/10"
                  >
                    <Volume2 className="h-4 w-4" />
                    {t("cyber.readAloud")}
                  </button>
                </div>
              </section>

              {/* Channel 2: Portal */}
              <section className="space-y-3 rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-[17px] font-bold text-[#0F172A]">
                    {t("cyber.report.channelPortalTitle")}
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={CYBER_FACTS.portalUrl.value}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#1F3A8A] px-4 py-2 text-[14px] font-semibold text-white"
                    >
                      {t("cyber.report.openPortal")}
                      <ExternalLink className="h-4 w-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        void copyText(
                          portalFields
                            .filter((pf) => pf.value)
                            .map((pf) => `${t(`cyber.report.portalFields.${pf.id}`)}: ${pf.value}`)
                            .join("\n\n"),
                          "portal_copied"
                        )
                      }
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#F8FAFC] px-4 py-2 text-[14px] font-semibold text-[#0F172A] ring-1 ring-slate-900/10"
                    >
                      <ClipboardCopy className="h-4 w-4" />
                      {t("cyber.report.copyAll")}
                    </button>
                  </div>
                </div>
                <p className="text-[13px] text-amber-900">{t("cyber.report.portalStepsNote")}</p>
                <div className="divide-y divide-slate-200">
                  {portalFields.map((pf) => (
                    <div key={pf.id} className="flex items-start justify-between gap-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="text-[12px] font-semibold text-[#64748B]">
                          {t(`cyber.report.portalFields.${pf.id}`)}
                        </p>
                        <p className="break-words text-[14px] text-[#0F172A]">
                          {pf.value || t("cyber.emptyValue")}
                        </p>
                      </div>
                      {pf.value && (
                        <button
                          type="button"
                          onClick={() => void copyText(pf.value, "portal_copied")}
                          className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-lg bg-[#F8FAFC] px-3 text-[13px] font-semibold text-[#1F3A8A] ring-1 ring-slate-900/10"
                        >
                          <ClipboardCopy className="h-3.5 w-3.5" />
                          {t("cyber.report.copy")}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </section>

              {/* Channel 3: Bank dispute letter */}
              <section className="space-y-3 rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06]">
                <h3 className="text-[17px] font-bold text-[#0F172A]">
                  {t("cyber.report.channelBankTitle")}
                </h3>
                <pre className="max-h-60 overflow-auto whitespace-pre-wrap rounded-xl bg-[#F8FAFC] p-3 text-[13px] text-[#0F172A]">
                  {bankLetter}
                </pre>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void copyText(bankLetter, "bank_letter_copied")}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#1F3A8A] px-4 py-2 text-[14px] font-semibold text-white"
                  >
                    <ClipboardCopy className="h-4 w-4" />
                    {t("cyber.report.copyLetter")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      trackCyberEvent("bank_letter_copied");
                      const blob = new Blob([bankLetter], { type: "text/plain" });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = "kyr-bank-dispute-letter.txt";
                      a.click();
                      setTimeout(() => URL.revokeObjectURL(url), 1000);
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#F8FAFC] px-4 py-2 text-[14px] font-semibold text-[#0F172A] ring-1 ring-slate-900/10"
                  >
                    <Download className="h-4 w-4" />
                    {t("cyber.report.downloadLetter")}
                  </button>
                  <a
                    href={`mailto:?subject=${encodeURIComponent(
                      "Urgent: Unauthorised / Fraudulent Transaction Dispute"
                    )}&body=${encodeURIComponent(bankLetter)}`}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#F8FAFC] px-4 py-2 text-[14px] font-semibold text-[#0F172A] ring-1 ring-slate-900/10"
                  >
                    <Mail className="h-4 w-4" />
                    {t("cyber.report.emailDraft")}
                  </a>
                </div>
              </section>

              {/* Channel 4: Local police / cyber cell */}
              <section className="space-y-3 rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06]">
                <h3 className="text-[17px] font-bold text-[#0F172A]">
                  {t("cyber.report.channelPoliceTitle")}
                </h3>
                <p className="text-[14px] text-[#475569]">{t("cyber.report.policeNote")}</p>
                <button
                  type="button"
                  onClick={() => void copyText(policeSummary, "portal_copied")}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#F8FAFC] px-4 py-2 text-[14px] font-semibold text-[#0F172A] ring-1 ring-slate-900/10"
                >
                  <ClipboardCopy className="h-4 w-4" />
                  {t("cyber.report.copyPolice")}
                </button>
              </section>
            </div>
          )}

          {/* Step 4: Follow up */}
          {step === 4 && draft && (
            <div className="space-y-4">
              <section className="space-y-4 rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06]">
                <h3 className="text-[18px] font-bold text-[#0F172A]">{t("cyber.track.title")}</h3>
                <p className="text-[14px] text-[#475569]">{t("cyber.track.hint")}</p>

                <label className="flex min-h-[44px] cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-[#1F3A8A]"
                    checked={rememberTracker}
                    onChange={(e) => setRememberTracker(e.target.checked)}
                  />
                  <span className="text-[14px] font-semibold text-[#0F172A]">
                    {t("cyber.track.rememberLabel")}
                  </span>
                </label>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[13px] font-semibold">
                      {t("cyber.track.channelLabel")}
                    </label>
                    <Select
                      value={entryChannel}
                      onChange={(v) => setEntryChannel(v as FilingChannel)}
                      options={CHANNELS.map((c) => ({
                        value: c,
                        label: t(`cyber.track.channels.${c}`),
                      }))}
                    />
                  </div>
                  <div>
                    <label htmlFor="cyber-trk-ref" className="mb-1 block text-[13px] font-semibold">
                      {t("cyber.track.refLabel")}
                    </label>
                    <input
                      id="cyber-trk-ref"
                      type="text"
                      value={entryRef}
                      onChange={(e) => setEntryRef(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-[16px]"
                    />
                  </div>
                  <div>
                    <label htmlFor="cyber-trk-date" className="mb-1 block text-[13px] font-semibold">
                      {t("cyber.track.dateLabel")}
                    </label>
                    <input
                      id="cyber-trk-date"
                      type="date"
                      max={todayIso()}
                      value={entryDate}
                      onChange={(e) => setEntryDate(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-[16px]"
                    />
                  </div>
                  <div>
                    <label htmlFor="cyber-trk-note" className="mb-1 block text-[13px] font-semibold">
                      {t("cyber.track.noteLabel")}
                    </label>
                    <input
                      id="cyber-trk-note"
                      type="text"
                      value={entryNote}
                      onChange={(e) => setEntryNote(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-[16px]"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (!entryRef.trim()) return;
                    setTracker((prev) => [
                      ...prev,
                      {
                        id: Math.random().toString(36).slice(2, 10),
                        channel: entryChannel,
                        reference: entryRef.trim(),
                        filedOn: entryDate || todayIso(),
                        note: entryNote.trim(),
                      },
                    ]);
                    setEntryRef("");
                    setEntryNote("");
                  }}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#1F3A8A] px-5 py-2 text-[14px] font-semibold text-white"
                >
                  <Plus className="h-4 w-4" />
                  {t("cyber.track.addBtn")}
                </button>

                {tracker.length > 0 && (
                  <ul className="space-y-2.5">
                    {tracker.map((item) => {
                      const next = nextFollowUpDate(item, todayIso());
                      return (
                        <li
                          key={item.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3"
                        >
                          <div>
                            <p className="text-[12px] font-semibold text-[#64748B]">
                              {t(`cyber.track.channels.${item.channel}`)} · {item.filedOn}
                            </p>
                            <p className="font-mono text-[15px] font-bold text-[#0F172A]">
                              {item.reference}
                            </p>
                            {next && (
                              <p className="text-[13px] text-[#1F3A8A]">
                                {t("cyber.track.nextCheck", { date: next })}
                              </p>
                            )}
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const ics = buildFollowUpIcs(item);
                                if (!ics) return;
                                trackCyberEvent("reminder_downloaded");
                                const blob = new Blob([ics], { type: "text/calendar" });
                                const url = URL.createObjectURL(blob);
                                const a = document.createElement("a");
                                a.href = url;
                                a.download = `kyr-cyber-followup-${item.filedOn}.ics`;
                                a.click();
                                setTimeout(() => URL.revokeObjectURL(url), 1000);
                              }}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#F8FAFC] px-3.5 py-2 text-[13px] font-semibold text-[#0F172A] ring-1 ring-slate-900/10"
                            >
                              <CalendarPlus className="h-4 w-4" />
                              {t("cyber.track.downloadIcs")}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setTracker((prev) => prev.filter((x) => x.id !== item.id))
                              }
                              aria-label={t("cyber.track.clearSaved")}
                              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-[#FDECEA] text-[#B42318]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <section className="space-y-3 rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06]">
                <h3 className="text-[17px] font-bold text-[#0F172A]">
                  {t("cyber.track.statusTitle")}
                </h3>
                <textarea
                  rows={3}
                  maxLength={MAX_STATUS_CHARS}
                  value={statusText}
                  onChange={(e) => setStatusText(e.target.value)}
                  placeholder={t("cyber.track.statusPlaceholder")}
                  className="w-full rounded-xl border border-slate-300 p-3 text-[16px]"
                />
                <button
                  type="button"
                  disabled={!statusText.trim() || statusLoading}
                  onClick={async () => {
                    setStatusLoading(true);
                    try {
                      const res = await fetch("/api/cyber", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          action: "status",
                          statusText,
                          fraudType: draft.fraudType,
                          languageCode,
                        }),
                      });
                      const data = (await res.json()) as { explanation?: string | null };
                      setStatusExplanation(
                        data.explanation || t("cyber.track.statusUnavailable")
                      );
                    } catch {
                      setStatusExplanation(t("cyber.track.statusUnavailable"));
                    } finally {
                      setStatusLoading(false);
                    }
                  }}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#1F3A8A] px-5 py-2 text-[14px] font-semibold text-white disabled:opacity-50"
                >
                  {statusLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                  {t("cyber.track.statusBtn")}
                </button>
                {statusExplanation && (
                  <p className="rounded-xl bg-[#F8FAFC] p-3 text-[15px] leading-[1.7] text-[#0F172A]">
                    {statusExplanation}
                  </p>
                )}
              </section>

              <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06]">
                <div>
                  <button
                    type="button"
                    onClick={async () => {
                      const text = buildShareText(draft, {
                        heading: t("cyber.title"),
                        fraudType: t(`cyber.fraudTypes.${draft.fraudType}`),
                        date: t("cyber.review.dateLabel"),
                        amount: t("cyber.review.amountLabel"),
                        next: t("cyber.urgentStrip"),
                      });
                      if (typeof navigator.share === "function") {
                        await navigator.share({ title: t("cyber.title"), text }).catch(() => {});
                      } else {
                        await copyText(text);
                      }
                    }}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#F8FAFC] px-4 py-2 text-[14px] font-semibold text-[#0F172A] ring-1 ring-slate-900/10"
                  >
                    <Share2 className="h-4 w-4" />
                    {t("cyber.track.shareBtn")}
                  </button>
                  <p className="mt-1 text-[12px] text-[#64748B]">{t("cyber.track.shareNote")}</p>
                </div>
                <button
                  type="button"
                  onClick={resetAll}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 py-2 text-[14px] font-semibold text-[#475569] hover:bg-slate-100"
                >
                  <RotateCcw className="h-4 w-4" />
                  {t("cyber.track.startOver")}
                </button>
              </section>
            </div>
          )}

          {/* Desktop nav buttons */}
          {!(step === 0 && !draft) && (
            <div className="hidden justify-between gap-3 sm:flex">
              <button
                type="button"
                disabled={step === 0}
                onClick={() => setStep((s) => Math.max(0, s - 1) as CyberStepIndex)}
                className="inline-flex min-h-[44px] items-center rounded-full bg-white px-5 py-2 text-[14px] font-semibold text-[#0F172A] ring-1 ring-slate-900/10 disabled:opacity-40"
              >
                {t("cyber.back")}
              </button>
              {step < 4 && (
                <button
                  type="button"
                  disabled={!draft}
                  onClick={() => setStep((s) => Math.min(4, s + 1) as CyberStepIndex)}
                  className="inline-flex min-h-[44px] items-center rounded-full bg-[#1F3A8A] px-5 py-2 text-[14px] font-semibold text-white disabled:opacity-40"
                >
                  {t("cyber.next")}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Right column: Live Details Card */}
        <div className="min-w-0">
          <LiveDetailsCard
            draft={draft}
            labels={{
              title: t("cyber.liveCard.title"),
              progress: t("cyber.liveCard.progress"),
              heard: t("cyber.liveCard.heard"),
              missing: t("cyber.liveCard.missing"),
              check: t("cyber.liveCard.check"),
              tapToEdit: t("cyber.liveCard.tapToEdit"),
              save: t("cyber.liveCard.save"),
              emptyValue: t("cyber.emptyValue"),
              fraudTypeLabel: draft ? t(`cyber.fraudTypes.${draft.fraudType}`) : "",
              rows: {
                fraudType: t("cyber.liveCard.rows.fraudType"),
                amount: t("cyber.liveCard.rows.amount"),
                dateTime: t("cyber.liveCard.rows.dateTime"),
                bankApp: t("cyber.liveCard.rows.bankApp"),
                utr: t("cyber.liveCard.rows.utr"),
                scammerUpi: t("cyber.liveCard.rows.scammerUpi"),
                scammerContact: t("cyber.liveCard.rows.scammerContact"),
              },
            }}
            onEditField={(f, v) => {
              const feedback = applyFieldEdit(f, v);
              onShowToast(feedback);
            }}
          />
        </div>
      </div>

      {/* Mobile sticky bottom bar */}
      {!(step === 0 && !draft) && (
        <div className="sticky bottom-0 z-20 -mx-2 flex items-center justify-between gap-2 border-t border-slate-200 bg-white/95 px-3 py-2.5 backdrop-blur sm:hidden">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1) as CyberStepIndex)}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full bg-white text-[14px] font-semibold text-[#0F172A] ring-1 ring-slate-900/10 disabled:opacity-40"
          >
            {t("cyber.back")}
          </button>
          <button
            type="button"
            onClick={() => void say(readStepText(step))}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1 rounded-full bg-[#F8FAFC] text-[14px] font-semibold text-[#0F172A] ring-1 ring-slate-900/10"
          >
            <Volume2 className="h-4 w-4" />
            {t("cyber.repeat")}
          </button>
          <button
            type="button"
            disabled={!draft || step >= 4}
            onClick={() => setStep((s) => Math.min(4, s + 1) as CyberStepIndex)}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full bg-[#1F3A8A] text-[14px] font-semibold text-white disabled:opacity-40"
          >
            {t("cyber.next")}
          </button>
        </div>
      )}

      <footer className="flex items-start gap-2 border-t border-slate-200 pt-4 text-[13px] text-[#475569]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1F3A8A]" aria-hidden="true" />
        <span>{t("cyber.subtitle")}</span>
      </footer>
    </div>
  );
}
