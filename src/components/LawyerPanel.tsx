"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, ExternalLink, Loader2, Mic, Phone, Scale, Square, Volume2 } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { startWavRecording, type RecorderHandle } from "@/lib/audio-recorder";
import { startBrowserSpeechRecognition, stopSpeaking, type BrowserSpeechHandle } from "@/lib/speech-client";
import {
  LAWYER_CASE_TYPES,
  LAWYER_STEP_COUNT,
  LEGAL_AID_URL,
  MAX_PLACE_CHARS,
  MAX_SITUATION_CHARS,
  NALSA_HELPLINE,
  TELE_LAW_HELPLINE,
  classifyCaseType,
  detectCustody,
  extractPlaceHint,
  legalAidEligibility,
  nextEligibilityQuestion,
  parseLawyerCommand,
  parseYesNo,
  type AdvocateCount,
  type DistrictMatch,
  type EligibilityAnswer,
  type EligibilityAnswers,
  type EligibilityQuestion,
  type LawyerCaseType,
  type LawyerStepIndex,
} from "@/lib/lawyer-finder";
import type { LanguageCode } from "@/lib/types";
import type { ScreenVoiceHandler } from "@/lib/voice-guided";

const STEP_KEYS = ["situation", "legalAid", "yourCase", "similar", "next"] as const;
const MAX_CLIP_SECONDS = 28;
const card = "card";
const primaryBtn = "btn btn-primary";
const secondaryBtn = "btn btn-secondary";
const emergencyBtn = "btn btn-emergency";
const quietBtn = "btn btn-quiet";

interface LawyerPanelProps {
  languageCode: LanguageCode;
  sarvamConfigured: boolean;
  clearSignal: number;
  onShowToast: (msg: string) => void;
  onSpeakText?: (text: string) => void | Promise<void>;
  onOpenRecords: () => void;
  pauseHandsFree?: () => Promise<void>;
  resumeHandsFree?: () => void;
  voiceRepliesEnabled: boolean;
  /** "I need a lawyer…" spoken or typed in chat, handed over to this screen. */
  prefill?: { id: number; text: string } | null;
  voiceHandlerRef?: React.MutableRefObject<ScreenVoiceHandler | null>;
}

type LoadState = "idle" | "loading" | "done" | "error";

interface DistrictState {
  status: LoadState | "notFound" | "unavailable";
  query: string;
  matches: DistrictMatch[];
  selected: DistrictMatch | null;
  complexes: string[];
}

interface CaseInfo {
  cnr: string;
  court: string;
  caseType: string;
  status: string;
  isDisposed: boolean;
  nextHearing: string;
  petitionerAdvocates: string[];
  respondentAdvocates: string[];
}

interface AdvocatesState {
  status: LoadState | "unavailable";
  advocates: AdvocateCount[];
  casesScanned: number;
  topCourt: string;
  sinceYear: number;
  forKey: string;
}

const DISTRICT_IDLE: DistrictState = { status: "idle", query: "", matches: [], selected: null, complexes: [] };
const ADVOCATES_IDLE: AdvocatesState = {
  status: "idle",
  advocates: [],
  casesScanned: 0,
  topCourt: "",
  sinceYear: 0,
  forKey: "",
};

async function postLawyer<T>(body: Record<string, unknown>): Promise<{ ok: boolean; status: number; data: T }> {
  const res = await fetch("/api/lawyer", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T;
  return { ok: res.ok, status: res.status, data };
}

export default function LawyerPanel({
  languageCode,
  sarvamConfigured,
  clearSignal,
  onShowToast,
  onSpeakText,
  onOpenRecords,
  pauseHandsFree,
  resumeHandsFree,
  voiceRepliesEnabled,
  prefill,
  voiceHandlerRef,
}: LawyerPanelProps) {
  const { t } = useLanguage();
  const [step, setStep] = useState<LawyerStepIndex>(0);
  const [situation, setSituation] = useState("");
  const [place, setPlace] = useState("");
  const [caseType, setCaseType] = useState<LawyerCaseType | null>(null);
  const [custody, setCustody] = useState(false);
  const [needSomething, setNeedSomething] = useState(false);
  const [district, setDistrict] = useState<DistrictState>(DISTRICT_IDLE);
  const [answers, setAnswers] = useState<EligibilityAnswers>({});
  const [cnr, setCnr] = useState("");
  const [caseInfo, setCaseInfo] = useState<CaseInfo | null>(null);
  const [caseState, setCaseState] = useState<{ status: LoadState; error: string }>({ status: "idle", error: "" });
  const [advocates, setAdvocates] = useState<AdvocatesState>(ADVOCATES_IDLE);
  const [recording, setRecording] = useState(false);
  const [micError, setMicError] = useState(false);
  const [lastHeard, setLastHeard] = useState("");

  const recorderRef = useRef<RecorderHandle | null>(null);
  const browserSpeechRef = useRef<BrowserSpeechHandle | null>(null);
  const clipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Speak each new step when the person is using their voice. */
  const voiceModeRef = useRef(false);
  const stepHeadingRef = useRef<HTMLHeadingElement | null>(null);

  const eligibility = legalAidEligibility(answers);
  const pendingQuestion = nextEligibilityQuestion(answers);

  // ---- speech out ----
  const say = useCallback(
    async (text: string) => {
      if (!onSpeakText || !text.trim()) return;
      try {
        await onSpeakText(text);
      } catch {
        // best effort: the text is always on screen
      }
    },
    [onSpeakText]
  );

  const dlsaLine = district.complexes[0]
    ? t("lawyer.legalAid.dlsaAt", { court: district.complexes[0] })
    : t("lawyer.legalAid.dlsaGeneric");

  const stepSpeech = (s: LawyerStepIndex): string => {
    switch (s) {
      case 0:
        return `${t("lawyer.situation.title")} ${t("lawyer.situation.hint")}`;
      case 1:
        if (pendingQuestion) return `${t(`lawyer.legalAid.questions.${pendingQuestion}`)} ${t("lawyer.voice.askAnswer")}`;
        return [
          eligibility !== "pending" ? t(`lawyer.legalAid.results.${eligibility}`) : "",
          t("lawyer.legalAid.callLine"),
          dlsaLine,
          t("lawyer.legalAid.teleLaw"),
        ].join(" ");
      case 2:
        if (caseInfo) {
          const own = [...caseInfo.petitionerAdvocates, ...caseInfo.respondentAdvocates];
          return `${t("lawyer.yourCase.title")}: ${own.length ? own.join(", ") : t("lawyer.yourCase.none")}.`;
        }
        return `${t("lawyer.yourCase.title")}. ${t("lawyer.yourCase.intro")}`;
      case 3:
        if (advocates.status === "done" && advocates.advocates.length) {
          const names = advocates.advocates
            .map((a) => `${a.name}, ${t("lawyer.similar.line", { count: a.cases })}`)
            .join(". ");
          return `${names}. ${t("lawyer.similar.disclaimer")}`;
        }
        return `${t("lawyer.similar.title")}. ${t("lawyer.similar.disclaimer")}`;
      default:
        return [
          t("lawyer.nextStep.items.say"),
          t("lawyer.nextStep.items.documents"),
          t("lawyer.nextStep.items.askLawyer"),
        ].join(" ");
    }
  };

  const goTo = (s: number, opts: { speak?: boolean } = {}) => {
    const next = Math.max(0, Math.min(LAWYER_STEP_COUNT - 1, s)) as LawyerStepIndex;
    setStep(next);
    requestAnimationFrame(() => stepHeadingRef.current?.focus());
    if ((opts.speak ?? voiceModeRef.current) && voiceRepliesEnabled) void say(stepSpeech(next));
  };

  // ---- district ----
  const lookUpPlace = useCallback(async (raw: string) => {
    const query = raw.trim().slice(0, MAX_PLACE_CHARS);
    if (!query) {
      setDistrict(DISTRICT_IDLE);
      return;
    }
    setDistrict({ ...DISTRICT_IDLE, status: "loading", query });
    try {
      const res = await postLawyer<{
        available?: boolean;
        matches?: DistrictMatch[];
        complexes?: string[];
      }>({ action: "place", place: query });
      if (!res.ok) return setDistrict({ ...DISTRICT_IDLE, status: "error", query });
      if (res.data.available === false) return setDistrict({ ...DISTRICT_IDLE, status: "unavailable", query });
      const matches = res.data.matches ?? [];
      if (!matches.length) return setDistrict({ ...DISTRICT_IDLE, status: "notFound", query });
      setDistrict({ status: "done", query, matches, selected: matches[0], complexes: res.data.complexes ?? [] });
    } catch {
      setDistrict({ ...DISTRICT_IDLE, status: "error", query });
    }
  }, []);

  const chooseDistrict = async (match: DistrictMatch) => {
    setDistrict((d) => ({ ...d, selected: match, complexes: [] }));
    try {
      const res = await postLawyer<{ complexes?: string[] }>({
        action: "courts",
        stateCode: match.stateCode,
        districtCode: match.districtCode,
        label: match.label,
      });
      if (res.ok) setDistrict((d) => (d.selected === match ? { ...d, complexes: res.data.complexes ?? [] } : d));
    } catch {
      // the DLSA line falls back to "at your district court"
    }
  };

  // ---- step 1 → 2 ----
  const submitSituation = (text = situation, placeOverride?: string) => {
    const chosen = caseType ?? (text.trim() ? classifyCaseType(text) : null);
    if (!chosen) {
      setNeedSomething(true);
      return;
    }
    setNeedSomething(false);
    setCaseType(chosen);
    const held = custody || detectCustody(text);
    setCustody(held);
    if (held) setAnswers((a) => ({ ...a, specialCategory: a.specialCategory ?? "yes" }));
    const where = (placeOverride ?? place).trim() || extractPlaceHint(text);
    if (where) {
      setPlace(where);
      if (where !== district.query) void lookUpPlace(where);
    }
    goTo(1);
  };

  const answer = (q: EligibilityQuestion, value: EligibilityAnswer) => {
    setAnswers((a) => ({ ...a, [q]: value }));
  };

  // ---- step 3 ----
  const lookUpCase = async () => {
    const value = cnr.replace(/[\s-]/g, "").toUpperCase();
    if (!value) return;
    setCaseState({ status: "loading", error: "" });
    setCaseInfo(null);
    try {
      const res = await postLawyer<{ case?: CaseInfo; error?: string }>({ action: "case", cnr: value });
      if (!res.ok || !res.data.case) {
        setCaseState({ status: "error", error: res.data.error || t("lawyer.yourCase.error") });
        return;
      }
      setCaseInfo(res.data.case);
      setCaseState({ status: "done", error: "" });
    } catch {
      setCaseState({ status: "error", error: t("lawyer.yourCase.error") });
    }
  };

  // ---- step 4 ----
  const advocatesKey = `${caseType}|${district.selected?.stateCode}|${district.selected?.districtCode}`;
  const findAdvocates = async () => {
    const d = district.selected;
    if (!d || !caseType || caseType === "other") return;
    setAdvocates({ ...ADVOCATES_IDLE, status: "loading", forKey: advocatesKey });
    try {
      const res = await postLawyer<{
        available?: boolean;
        advocates?: AdvocateCount[];
        casesScanned?: number;
        topCourt?: string;
        sinceYear?: number;
      }>({ action: "advocates", caseType, stateCode: d.stateCode, districtCode: d.districtCode });
      if (res.data.available === false) return setAdvocates({ ...ADVOCATES_IDLE, status: "unavailable" });
      if (!res.ok) return setAdvocates({ ...ADVOCATES_IDLE, status: "error" });
      const result: AdvocatesState = {
        status: "done",
        advocates: res.data.advocates ?? [],
        casesScanned: res.data.casesScanned ?? 0,
        topCourt: res.data.topCourt ?? "",
        sinceYear: res.data.sinceYear ?? new Date().getFullYear(),
        forKey: advocatesKey,
      };
      setAdvocates(result);
      if (voiceModeRef.current && voiceRepliesEnabled && result.advocates.length) {
        void say(
          `${result.advocates
            .map((a) => `${a.name}, ${t("lawyer.similar.line", { count: a.cases })}`)
            .join(". ")}. ${t("lawyer.similar.disclaimer")}`
        );
      }
    } catch {
      setAdvocates({ ...ADVOCATES_IDLE, status: "error" });
    }
  };

  // ---- voice in (the situation box) ----
  const stopRecording = () => {
    if (clipTimerRef.current) clearTimeout(clipTimerRef.current);
    clipTimerRef.current = null;
    browserSpeechRef.current?.stop();
    browserSpeechRef.current = null;
    const handle = recorderRef.current;
    recorderRef.current = null;
    setRecording(false);
    return handle;
  };

  const appendDictation = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    voiceModeRef.current = true;
    setSituation((prev) => (prev ? `${prev.trimEnd()} ${clean}` : clean).slice(0, MAX_SITUATION_CHARS));
  };

  const transcribe = async (blob: Blob) => {
    try {
      const form = new FormData();
      form.append("file", blob, "lawyer.wav");
      form.append("language_code", languageCode);
      const res = await fetch("/api/stt", { method: "POST", body: form });
      const data = (await res.json()) as { transcript?: string };
      if (res.ok && data.transcript) appendDictation(data.transcript);
      else setMicError(true);
    } catch {
      setMicError(true);
    } finally {
      resumeHandsFree?.();
    }
  };

  const toggleMic = async () => {
    if (recording) {
      const handle = stopRecording();
      if (handle) await transcribe(await handle.stop());
      else resumeHandsFree?.();
      return;
    }
    setMicError(false);
    stopSpeaking();
    await pauseHandsFree?.();
    if (sarvamConfigured) {
      try {
        const handle = await startWavRecording(async (blob) => {
          stopRecording();
          await transcribe(blob);
        });
        recorderRef.current = handle;
        setRecording(true);
        clipTimerRef.current = setTimeout(() => {
          if (recorderRef.current === handle) void toggleMic();
        }, MAX_CLIP_SECONDS * 1000);
      } catch {
        setMicError(true);
        resumeHandsFree?.();
      }
      return;
    }
    setRecording(true);
    browserSpeechRef.current = startBrowserSpeechRecognition(
      languageCode,
      (transcript) => {
        stopRecording();
        appendDictation(transcript);
        resumeHandsFree?.();
      },
      () => {
        stopRecording();
        setMicError(true);
        resumeHandsFree?.();
      }
    );
  };

  // ---- hands-free ("Hey Kural, next") ----
  const callNumber = (number: string) => {
    window.location.href = `tel:${number}`;
  };

  const handleVoice = (transcript: string): string | null => {
    voiceModeRef.current = true;
    setLastHeard(transcript);
    const cmd = parseLawyerCommand(transcript);
    if (cmd) {
      switch (cmd.type) {
        case "next":
          if (step === 0) {
            submitSituation();
            return stepSpeech(1);
          }
          goTo(step + 1, { speak: false });
          return stepSpeech(Math.min(LAWYER_STEP_COUNT - 1, step + 1) as LawyerStepIndex);
        case "back":
          goTo(step - 1, { speak: false });
          return stepSpeech(Math.max(0, step - 1) as LawyerStepIndex);
        case "read":
          return stepSpeech(step);
        case "help":
          return t("lawyer.voice.help");
        case "call":
          callNumber(cmd.number);
          return t("lawyer.call", { number: cmd.number });
        case "stop":
          stopSpeaking();
          return null;
      }
    }
    if (step === 1 && pendingQuestion) {
      const value = parseYesNo(transcript);
      if (!value) return t("lawyer.voice.askAnswer");
      const nextAnswers = { ...answers, [pendingQuestion]: value };
      setAnswers(nextAnswers);
      const nextQ = nextEligibilityQuestion(nextAnswers);
      if (nextQ) return t(`lawyer.legalAid.questions.${nextQ}`);
      const result = legalAidEligibility(nextAnswers);
      return [
        result !== "pending" ? t(`lawyer.legalAid.results.${result}`) : "",
        t("lawyer.legalAid.callLine"),
        dlsaLine,
      ].join(" ");
    }
    if (step === 0 && transcript.trim().split(/\s+/).length > 3) {
      const text = transcript.trim().slice(0, MAX_SITUATION_CHARS);
      setSituation(text);
      submitSituation(text);
      return stepSpeech(1);
    }
    return null;
  };

  useEffect(() => {
    if (!voiceHandlerRef) return;
    voiceHandlerRef.current = {
      onWake: () => null,
      onTranscript: async (transcript) => {
        const reply = handleVoice(transcript);
        return reply ? { ok: true, reply, continueFollowUp: false } : { ok: false };
      },
      cancel: () => {
        stopRecording();
        stopSpeaking();
      },
    };
    return () => {
      voiceHandlerRef.current = null;
    };
  });

  // ---- hand-off from chat ----
  const lastPrefillId = useRef<number | null>(null);
  useEffect(() => {
    if (!prefill || prefill.id === lastPrefillId.current) return;
    lastPrefillId.current = prefill.id;
    const text = prefill.text.slice(0, MAX_SITUATION_CHARS);
    setSituation(text);
    setCaseType(null);
    setAnswers({});
    setCaseInfo(null);
    setAdvocates(ADVOCATES_IDLE);
    const type = classifyCaseType(text);
    setCaseType(type);
    const held = detectCustody(text);
    setCustody(held);
    setAnswers(held ? { specialCategory: "yes" } : {});
    const where = extractPlaceHint(text);
    setPlace(where);
    if (where) void lookUpPlace(where);
    setStep(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill]);

  // ---- "Clear my data" ----
  const startOver = () => {
    stopRecording();
    setStep(0);
    setSituation("");
    setPlace("");
    setCaseType(null);
    setCustody(false);
    setNeedSomething(false);
    setDistrict(DISTRICT_IDLE);
    setAnswers({});
    setCnr("");
    setCaseInfo(null);
    setCaseState({ status: "idle", error: "" });
    setAdvocates(ADVOCATES_IDLE);
    setLastHeard("");
    voiceModeRef.current = false;
  };
  const firstClear = useRef(clearSignal);
  useEffect(() => {
    if (clearSignal !== firstClear.current) startOver();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clearSignal]);

  // ---- pieces ----
  const callButton = (number: string, className = emergencyBtn) => (
    <a href={`tel:${number}`} className={`${className} inline-flex items-center justify-center gap-2`}>
      <Phone className="h-4 w-4" aria-hidden="true" />
      {t("lawyer.call", { number })}
    </a>
  );

  const custodyBanner = custody ? (
    <div role="alert" className="rounded-2xl border border-danger/25 bg-danger-soft p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <div className="flex gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger" aria-hidden="true" />
          <div>
            <p className="text-body font-bold text-danger-strong">{t("lawyer.custody.title")}</p>
            <p className="mt-1 text-body-sm text-danger-strong">{t("lawyer.custody.body")}</p>
          </div>
        </div>
        <div className="shrink-0 [&>a]:w-full sm:[&>a]:w-auto">{callButton(NALSA_HELPLINE)}</div>
      </div>
    </div>
  ) : null;

  const districtStatus = (() => {
    switch (district.status) {
      case "loading":
        return (
          <p className="mt-2 flex items-center gap-2 text-body-sm text-muted" role="status">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            {t("lawyer.place.finding")}
          </p>
        );
      case "notFound":
        return <p className="mt-2 text-body-sm text-warning-strong">{t("lawyer.place.notFound", { place: district.query })}</p>;
      case "unavailable":
        return <p className="mt-2 text-body-sm text-muted">{t("lawyer.place.unavailable")}</p>;
      case "error":
        return <p className="mt-2 text-body-sm text-warning-strong">{t("lawyer.place.error")}</p>;
      case "done":
        return district.matches.length > 1 ? (
          <fieldset className="mt-3">
            <legend className="text-body-sm font-semibold text-ink">{t("lawyer.place.choose")}</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {district.matches.map((m) => (
                <button
                  key={`${m.stateCode}-${m.districtCode}`}
                  type="button"
                  aria-pressed={district.selected === m}
                  onClick={() => void chooseDistrict(m)}
                  className={`min-h-[44px] rounded-full px-4 text-body-sm ring-1 ${
                    district.selected === m ? "bg-primary text-white ring-primary" : "bg-white text-ink ring-line-strong"
                  }`}
                >
                  {m.label} ({m.stateCode})
                </button>
              ))}
            </div>
          </fieldset>
        ) : (
          <p className="mt-2 flex items-center gap-1 text-body-sm text-success">
            <Check className="h-4 w-4" aria-hidden="true" />
            {district.selected?.label} ({district.selected?.stateCode})
          </p>
        );
      default:
        return null;
    }
  })();

  const stepper = (
    <div>
      <div className="sm:hidden" aria-hidden="true">
        <p className="text-body-sm font-semibold text-ink">
          {t("lawyer.stepProgress", { current: step + 1, total: LAWYER_STEP_COUNT })}
          <span className="text-muted"> · {t(`lawyer.steps.${STEP_KEYS[step]}`)}</span>
        </p>
        <div className="mt-2 flex gap-1">
          {STEP_KEYS.map((key, i) => (
            <span key={key} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-primary" : "bg-line"}`} />
          ))}
        </div>
      </div>
      <ol className="sr-only sm:not-sr-only sm:flex sm:flex-wrap sm:gap-2" aria-label={t("lawyer.stepsLabel")}>
        {STEP_KEYS.map((key, i) => {
          const active = i === step;
          const enabled = i === 0 || Boolean(caseType);
          return (
            <li key={key}>
              <button
                type="button"
                disabled={!enabled}
                aria-current={active ? "step" : undefined}
                onClick={() => goTo(i, { speak: false })}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-body-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-40 ${
                  active ? "bg-primary text-white" : "bg-white text-ink ring-1 ring-line-strong hover:bg-sunken"
                }`}
              >
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full text-caption font-bold ${
                    active ? "bg-white/20" : "bg-sunken"
                  }`}
                >
                  {i + 1}
                </span>
                {t(`lawyer.steps.${key}`)}
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );

  const heading = (key: string) => (
    <h3 ref={stepHeadingRef} tabIndex={-1} className="text-body-lg font-bold text-ink focus:outline-none">
      {t(key)}
    </h3>
  );

  const readButton = onSpeakText ? (
    <button type="button" className={`${quietBtn} -mr-3 shrink-0 text-primary`} onClick={() => void say(stepSpeech(step))}>
      <Volume2 className="h-4 w-4" aria-hidden="true" />
      {t("lawyer.readAloud")}
    </button>
  ) : null;

  // ---- steps ----
  const situationStep = (
    <section className={card}>
      {heading("lawyer.situation.title")}
      <p className="mt-1 text-body-sm text-muted">{t("lawyer.situation.hint")}</p>
      <label htmlFor="lawyer-situation" className="sr-only">
        {t("lawyer.situation.title")}
      </label>
      <textarea
        id="lawyer-situation"
        className="field mt-3 min-h-[120px] w-full"
        value={situation}
        maxLength={MAX_SITUATION_CHARS}
        placeholder={t("lawyer.situation.placeholder")}
        onChange={(e) => setSituation(e.target.value)}
      />
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <button type="button" className={recording ? emergencyBtn : secondaryBtn} onClick={() => void toggleMic()}>
          {recording ? <Square className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
          {recording ? t("lawyer.situation.stop") : t("lawyer.situation.speak")}
        </button>
        {recording && (
          <span className="text-body-sm text-muted" role="status">
            {t("lawyer.situation.listening")}
          </span>
        )}
        {micError && <span className="text-body-sm text-warning-strong">{t("lawyer.situation.micError")}</span>}
      </div>

      <label htmlFor="lawyer-place" className="mt-5 block text-body-sm font-semibold text-ink">
        {t("lawyer.situation.placeLabel")}
      </label>
      <input
        id="lawyer-place"
        className="field mt-1 w-full sm:max-w-sm"
        value={place}
        maxLength={MAX_PLACE_CHARS}
        placeholder={t("lawyer.situation.placePlaceholder")}
        onChange={(e) => setPlace(e.target.value)}
        onBlur={() => {
          if (place.trim() && place.trim() !== district.query) void lookUpPlace(place);
        }}
      />
      {/* Space kept for the status line, so buttons below don't move when it appears. */}
      <div className="min-h-[2rem]">{districtStatus}</div>

      <fieldset className="mt-3">
        <legend className="text-body-sm font-semibold text-ink">{t("lawyer.situation.caseTypeLabel")}</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {LAWYER_CASE_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              aria-pressed={caseType === type}
              onClick={() => {
                setCaseType(caseType === type ? null : type);
                setNeedSomething(false);
              }}
              className={`min-h-[44px] rounded-full px-4 text-body-sm ring-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                caseType === type ? "bg-primary text-white ring-primary" : "bg-white text-ink ring-line-strong hover:bg-sunken"
              }`}
            >
              {t(`lawyer.caseTypes.${type}`)}
            </button>
          ))}
        </div>
      </fieldset>
      {needSomething && (
        <p className="mt-3 text-body-sm text-warning-strong" role="alert">
          {t("lawyer.situation.needSomething")}
        </p>
      )}
      <div className="mt-5 flex justify-end">
        <button type="button" className={primaryBtn} onClick={() => submitSituation()}>
          {t("lawyer.situation.continue")}
        </button>
      </div>
    </section>
  );

  const legalAidStep = (
    <section className={card}>
      <div className="flex items-start justify-between gap-3">
        {heading("lawyer.legalAid.title")}
        {readButton}
      </div>
      <p className="mt-1 text-body-sm text-muted">{t("lawyer.legalAid.intro")}</p>
      {pendingQuestion ? (
        <div className="mt-4 rounded-xl bg-sunken p-4">
          <p className="text-body font-semibold text-ink" id="lawyer-question">
            {t(`lawyer.legalAid.questions.${pendingQuestion}`)}
          </p>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-labelledby="lawyer-question">
            {(["yes", "no", "unsure"] as const).map((v) => (
              <button
                key={v}
                type="button"
                className={v === "yes" ? primaryBtn : secondaryBtn}
                onClick={() => answer(pendingQuestion, v)}
              >
                {t(`lawyer.legalAid.${v}`)}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="mt-4">
          <p
            className={`rounded-xl p-4 text-body font-bold ${
              eligibility === "eligible" ? "bg-success-soft text-success" : "bg-sunken text-ink"
            }`}
            role="status"
          >
            {eligibility !== "pending" && t(`lawyer.legalAid.results.${eligibility}`)}
          </p>
          <h4 className="mt-4 text-body font-bold text-ink">{t("lawyer.legalAid.howTo")}</h4>
          <ul className="mt-2 space-y-2 text-body-sm text-ink">
            <li>{t("lawyer.legalAid.callLine")}</li>
            <li>{dlsaLine}</li>
            <li>{t("lawyer.legalAid.teleLaw")}</li>
            <li>{t("lawyer.legalAid.carry")}</li>
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            {callButton(NALSA_HELPLINE)}
            {callButton(TELE_LAW_HELPLINE, secondaryBtn)}
            <a href={LEGAL_AID_URL} target="_blank" rel="noopener noreferrer" className={`${quietBtn} text-primary`}>
              {t("lawyer.legalAid.online")}
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
          <button type="button" className={`${quietBtn} -ml-3 mt-3 text-muted`} onClick={() => setAnswers({})}>
            {t("lawyer.legalAid.changeAnswers")}
          </button>
        </div>
      )}
    </section>
  );

  const advocateList = (label: string, names: string[]) => (
    <div>
      <p className="text-caption font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 text-body text-ink">{names.length ? names.join(", ") : t("lawyer.yourCase.none")}</p>
    </div>
  );

  const yourCaseStep = (
    <section className={card}>
      <div className="flex items-start justify-between gap-3">
        {heading("lawyer.yourCase.title")}
        {readButton}
      </div>
      <p className="mt-1 text-body-sm text-muted">{t("lawyer.yourCase.intro")}</p>
      <p className="mt-1 text-body-sm text-muted">{t("lawyer.yourCase.ownOnly")}</p>
      <form
        className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          void lookUpCase();
        }}
      >
        <div className="flex-1">
          <label htmlFor="lawyer-cnr" className="block text-body-sm font-semibold text-ink">
            {t("lawyer.yourCase.cnrLabel")}
          </label>
          <input
            id="lawyer-cnr"
            className="field mt-1 w-full font-mono uppercase"
            value={cnr}
            maxLength={24}
            autoComplete="off"
            placeholder={t("lawyer.yourCase.cnrPlaceholder")}
            onChange={(e) => setCnr(e.target.value)}
          />
        </div>
        <button type="submit" className={primaryBtn} disabled={!cnr.trim() || caseState.status === "loading"}>
          {caseState.status === "loading" && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {t("lawyer.yourCase.lookUp")}
        </button>
      </form>
      {caseState.status === "loading" && (
        <p className="mt-2 text-body-sm text-muted" role="status">
          {t("lawyer.yourCase.lookingUp")}
        </p>
      )}
      {caseState.status === "error" && (
        <p className="mt-2 text-body-sm text-warning-strong" role="alert">
          {caseState.error}
        </p>
      )}
      {caseInfo && (
        <div className="mt-4 space-y-3 rounded-xl bg-sunken p-4" aria-live="polite">
          <p className="text-body-sm text-muted">
            {t("lawyer.yourCase.court")}: <span className="font-semibold text-ink">{caseInfo.court}</span>
          </p>
          {caseInfo.status && (
            <p className="text-body-sm text-muted">
              {t("lawyer.yourCase.status")}: <span className="font-semibold text-ink">{caseInfo.status}</span>
            </p>
          )}
          {caseInfo.nextHearing && !caseInfo.isDisposed && (
            <p className="text-body-sm text-muted">
              {t("lawyer.yourCase.nextHearing")}: <span className="font-semibold text-ink">{caseInfo.nextHearing}</span>
            </p>
          )}
          {advocateList(t("lawyer.yourCase.petitionerSide"), caseInfo.petitionerAdvocates)}
          {advocateList(t("lawyer.yourCase.respondentSide"), caseInfo.respondentAdvocates)}
          {(!caseInfo.petitionerAdvocates.length || !caseInfo.respondentAdvocates.length) && (
            <p className="text-body-sm text-ink">{t("lawyer.yourCase.noAdvocateHelp")}</p>
          )}
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1">
        <button type="button" className={`${quietBtn} -ml-3 text-primary`} onClick={onOpenRecords}>
          {t("lawyer.yourCase.findCnr")}
        </button>
        <button type="button" className={`${quietBtn} text-muted`} onClick={() => goTo(3)}>
          {t("lawyer.yourCase.noCase")}
        </button>
      </div>
    </section>
  );

  const advocatesFresh = advocates.forKey === advocatesKey;
  const similarStep = (
    <section className={card}>
      <div className="flex items-start justify-between gap-3">
        {heading("lawyer.similar.title")}
        {readButton}
      </div>
      {!caseType || caseType === "other" ? (
        <p className="mt-2 text-body-sm text-muted">{t("lawyer.similar.pickType")}</p>
      ) : !district.selected ? (
        <p className="mt-2 text-body-sm text-muted">{t("lawyer.similar.needPlace")}</p>
      ) : (
        <>
          <p className="mt-1 text-body-sm text-muted">
            {t("lawyer.similar.intro", { caseType: t(`lawyer.caseTypes.${caseType}`) })}
          </p>
          {(!advocatesFresh || advocates.status === "idle") && (
            <button type="button" className={`${primaryBtn} mt-3`} onClick={() => void findAdvocates()}>
              <Scale className="h-4 w-4" aria-hidden="true" />
              {t("lawyer.similar.show")}
            </button>
          )}
          {advocatesFresh && advocates.status === "loading" && (
            <p className="mt-3 flex items-center gap-2 text-body-sm text-muted" role="status">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              {t("lawyer.similar.finding")}
            </p>
          )}
          {advocatesFresh && advocates.status === "error" && (
            <p className="mt-3 text-body-sm text-warning-strong" role="alert">
              {t("lawyer.similar.error")}
            </p>
          )}
          {advocates.status === "unavailable" && (
            <p className="mt-3 text-body-sm text-muted">{t("lawyer.place.unavailable")}</p>
          )}
          {advocatesFresh && advocates.status === "done" && (
            <div className="mt-4" aria-live="polite">
              {advocates.advocates.length ? (
                <>
                  <ul className="divide-y divide-line rounded-xl ring-1 ring-line">
                    {advocates.advocates.map((a) => (
                      <li key={a.name} className="flex flex-col gap-0.5 p-3 sm:flex-row sm:items-center sm:justify-between">
                        <span className="text-body font-semibold text-ink">{a.name}</span>
                        <span className="text-body-sm text-muted">{t("lawyer.similar.line", { count: a.cases })}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-caption text-muted">
                    {t("lawyer.similar.basis", {
                      count: advocates.casesScanned,
                      year: advocates.sinceYear,
                      court: advocates.topCourt || district.selected.label,
                    })}
                  </p>
                </>
              ) : (
                <p className="text-body-sm text-ink">{t("lawyer.similar.none")}</p>
              )}
            </div>
          )}
        </>
      )}
      <p className="mt-4 rounded-xl bg-warning-soft p-3 text-body-sm text-warning-strong">{t("lawyer.similar.disclaimer")}</p>
    </section>
  );

  const nextStep = (
    <section className={card}>
      <div className="flex items-start justify-between gap-3">
        {heading("lawyer.nextStep.title")}
        {readButton}
      </div>
      <ul className="mt-3 space-y-3">
        {(["say", "documents", "askLawyer", ...(caseInfo?.nextHearing ? ["hearing"] : [])] as const).map((key) => (
          <li key={key} className="flex gap-3 text-body text-ink">
            <Check className="mt-1 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span>{t(`lawyer.nextStep.items.${key}`)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        {callButton(NALSA_HELPLINE)}
        {callButton(TELE_LAW_HELPLINE, secondaryBtn)}
      </div>
      <button type="button" className={`${quietBtn} -ml-3 mt-3 text-muted`} onClick={startOver}>
        {t("lawyer.nextStep.startOver")}
      </button>
    </section>
  );

  const steps = [situationStep, legalAidStep, yourCaseStep, similarStep, nextStep];

  return (
    <div className="mx-auto max-w-3xl space-y-4" data-testid="lawyer-panel">
      <header>
        <h2 className="text-title-lg font-bold tracking-tight text-ink">{t("lawyer.title")}</h2>
        <p className="mt-1 text-body text-muted">{t("lawyer.subtitle")}</p>
        <p className="mt-1 text-caption text-muted">{t("lawyer.notAdvice")}</p>
      </header>
      {custodyBanner}
      {stepper}
      {lastHeard && (
        <p className="text-caption text-muted" aria-live="polite">
          {t("lawyer.voice.heard", { text: lastHeard })}
        </p>
      )}
      {steps[step]}
      {step > 0 && (
        <div className="flex flex-wrap justify-between gap-3">
          <button type="button" className={secondaryBtn} onClick={() => goTo(step - 1, { speak: false })}>
            {t("lawyer.back")}
          </button>
          {step < LAWYER_STEP_COUNT - 1 && (
            <button type="button" className={primaryBtn} onClick={() => goTo(step + 1, { speak: false })}>
              {t("lawyer.next")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
