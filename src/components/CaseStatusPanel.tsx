"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  MessageSquare,
  Mic,
  RefreshCw,
  Square,
  Volume2,
} from "lucide-react";
import { CaseRecord, LanguageCode } from "@/lib/types";
import { startWavRecording } from "@/lib/audio-recorder";
import {
  isWebSpeechSupported,
  startBrowserSpeechRecognition,
} from "@/lib/speech-client";
import { renderFormattedText } from "@/lib/format";
import { useLanguage } from "@/components/LanguageProvider";
import { formatHumanDate } from "@/lib/records-format";
import PrintableChecklistButton from "@/components/PrintableChecklistButton";
import {
  formatCnrForSpeech,
  parseSpokenCnr,
  parseVoiceIntent,
  type ScreenVoiceHandler,
} from "@/lib/voice-guided";

interface CaseStatusPanelProps {
  languageCode: LanguageCode;
  sarvamConfigured: boolean;
  sttConfigured?: boolean;
  ecourtsConfigured: boolean;
  loadedCase: CaseRecord | null;
  onCaseLoaded: (c: CaseRecord) => void;
  onSpeakText: (text: string) => Promise<void>;
  onAskAboutCase: () => void;
  voiceHandlerRef?: React.MutableRefObject<ScreenVoiceHandler | null>;
  pauseHandsFree?: () => Promise<void>;
  resumeHandsFree?: () => void;
}

const CNR_REGEX = /^[A-Z]{4}[A-Z0-9]{2}[0-9]{10}$/;

function formatStatusLabel(status: string): string {
  const upper = status.trim().toUpperCase();
  if (upper === "DISPOSED") return "Disposed";
  if (upper === "PENDING") return "Pending";
  if (!status) return "Unknown";
  return status.charAt(0).toUpperCase() + status.slice(1).toLowerCase();
}

export default function CaseStatusPanel({
  languageCode,
  sarvamConfigured,
  sttConfigured,
  ecourtsConfigured,
  loadedCase,
  onCaseLoaded,
  onSpeakText,
  onAskAboutCase,
  voiceHandlerRef,
  pauseHandsFree,
  resumeHandsFree,
}: CaseStatusPanelProps) {
  const { t, uiLanguage } = useLanguage();
  const formatStatusLabel = (status: string): string => {
    const upper = status.trim().toUpperCase();
    if (upper === "DISPOSED") return t("results.statusDecided");
    if (upper === "PENDING") return t("results.statusPending");
    return t("results.statusUnknown");
  };
  const [cnrInput, setCnrInput] = useState(loadedCase?.cnr || "");
  const [consentChecked, setConsentChecked] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hearingPrep, setHearingPrep] = useState<string | null>(null);
  const [loadingPrep, setLoadingPrep] = useState(false);
  const [listeningCnr, setListeningCnr] = useState(false);
  const [recorderStop, setRecorderStop] = useState<(() => Promise<void>) | null>(
    null
  );
  type CaseVoiceStep = "idle" | "awaiting-cnr" | "confirm-cnr" | "confirm-consent";
  const voiceStepRef = useRef<CaseVoiceStep>("idle");
  const cnrInputRef = useRef(cnrInput);
  cnrInputRef.current = cnrInput;
  const consentCheckedRef = useRef(consentChecked);
  consentCheckedRef.current = consentChecked;
  const recorderStopRef = useRef(recorderStop);
  recorderStopRef.current = recorderStop;

  const fetchHearingPrep = async (caseRecord: CaseRecord) => {
    setLoadingPrep(true);
    setHearingPrep(null);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: `What does the stage "${caseRecord.stage}" mean and what should a person expect at this stage?`,
          languageCode,
          caseContext: caseRecord,
        }),
      });
      const data = (await res.json()) as { reply?: string };
      if (res.ok && data.reply) {
        setHearingPrep(data.reply);
      } else {
        setHearingPrep(
          `At the "${caseRecord.stage}" stage, the court generally reviews the current step listed in the last order. Call NALSA 15100 or speak to a lawyer for guidance on your case.`
        );
      }
    } catch {
      setHearingPrep(
        `At the "${caseRecord.stage}" stage, the court generally reviews the current step listed in the last order. Call NALSA 15100 or speak to a lawyer for guidance on your case.`
      );
    } finally {
      setLoadingPrep(false);
    }
  };

  const buildSummaryText = (c: CaseRecord) => {
    const statusText = formatStatusLabel(c.status);
    const nextDate = c.next_hearing
      ? formatHumanDate(c.next_hearing, uiLanguage, { includeRelative: false })
      : "";
    const parts: string[] = [];

    if (nextDate && !c.is_disposed) {
      parts.push(
        t("caseStatus.voiceSummaryWithNext", {
          caseType: c.case_type,
          court: c.court,
          status: statusText,
          stage: c.stage,
          nextHearing: nextDate,
        })
      );
    } else {
      parts.push(
        t("caseStatus.voiceSummaryNoNext", {
          caseType: c.case_type,
          court: c.court,
          status: statusText,
          stage: c.stage,
        })
      );
      if (nextDate && c.is_disposed) {
        parts.push(`${t("caseCard.decidedOn")}: ${nextDate}.`);
      }
    }

    const petitioners =
      c.petitioners.length > 0
        ? c.petitioners.join(", ")
        : t("caseCard.notAvailable");
    const respondents =
      c.respondents.length > 0
        ? c.respondents.join(", ")
        : t("caseCard.notAvailable");
    parts.push(
      `${t("caseStatus.partiesLabel")}: ${t("caseCard.petitionersLabel")} ${petitioners}. ${t("caseCard.respondentsLabel")} ${respondents}.`
    );

    if (c.acts_and_sections) {
      parts.push(`${t("caseStatus.sectionsLabel")}: ${c.acts_and_sections}.`);
    }

    if (c.recent_hearings.length > 0) {
      const latest = c.recent_hearings[0];
      const latestDate = latest.date
        ? formatHumanDate(latest.date, uiLanguage, { includeRelative: false })
        : t("caseCard.notRecorded");
      const latestPurpose = latest.purpose || t("caseCard.notSpecified");
      const latestDetails = latest.business
        ? `${latestDate}, ${latestPurpose}, ${latest.business}`
        : `${latestDate}, ${latestPurpose}`;
      parts.push(`${t("caseStatus.recentHearingsLabel")}: ${latestDetails}.`);
    }

    if (hearingPrep) {
      parts.push(hearingPrep.replace(/[*_`#]/g, ""));
    }

    return parts.join(" ");
  };

  const fetchCaseRecord = async (
    cleaned: string,
    hasConsent: boolean
  ): Promise<{ ok: boolean; record?: CaseRecord; errorMsg?: string }> => {
    if (!ecourtsConfigured) {
      return { ok: false, errorMsg: t("errors.CONFIG_MISSING") };
    }
    if (!hasConsent) {
      return { ok: false, errorMsg: t("errors.CONSENT_REQUIRED") };
    }
    if (!cleaned || !CNR_REGEX.test(cleaned)) {
      return { ok: false, errorMsg: t("caseStatus.invalidCnrError") };
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/case?cnr=${encodeURIComponent(cleaned)}`);
      const data = (await res.json()) as {
        case?: CaseRecord;
        error?: string;
        errorType?: string;
      };
      if (!res.ok || !data.case) {
        return { ok: false, errorMsg: t("errors.CASE_LOAD_FAILED") };
      }
      onCaseLoaded(data.case);
      void fetchHearingPrep(data.case);
      return { ok: true, record: data.case };
    } catch {
      return { ok: false, errorMsg: t("errors.UPSTREAM_NETWORK") };
    } finally {
      setLoading(false);
    }
  };

  const lookupCnr = async (value: string) => {
    const cleaned = value.trim().toUpperCase();
    const res = await fetchCaseRecord(cleaned, consentCheckedRef.current);
    if (!res.ok || !res.record) {
      if (res.errorMsg) setError(res.errorMsg);
      return;
    }
    await onSpeakText(buildSummaryText(res.record));
  };

  const processVoiceTranscript = async (
    transcript: string
  ): Promise<{ ok: boolean; reply: string; continueFollowUp: boolean }> => {
    const intent = parseVoiceIntent(transcript);
    if (intent === "cancel") {
      voiceStepRef.current = "idle";
      return {
        ok: true,
        reply: t("caseStatus.voiceCancelled"),
        continueFollowUp: false,
      };
    }

    const step = voiceStepRef.current;

    if (step === "confirm-cnr") {
      if (intent === "no") {
        voiceStepRef.current = "awaiting-cnr";
        return {
          ok: true,
          reply: t("caseStatus.voiceAskCnr"),
          continueFollowUp: true,
        };
      }
      if (intent === "yes") {
        if (!consentCheckedRef.current) {
          voiceStepRef.current = "confirm-consent";
          return {
            ok: true,
            reply: t("caseStatus.voiceAskConsent"),
            continueFollowUp: true,
          };
        }
        voiceStepRef.current = "idle";
        const res = await fetchCaseRecord(
          cnrInputRef.current.trim().toUpperCase(),
          true
        );
        if (!res.ok || !res.record) {
          const msg = res.errorMsg || t("errors.CASE_LOAD_FAILED");
          setError(msg);
          return { ok: true, reply: msg, continueFollowUp: false };
        }
        return {
          ok: true,
          reply: buildSummaryText(res.record),
          continueFollowUp: false,
        };
      }

      const correction = parseSpokenCnr(transcript);
      if (correction.validFormat) {
        setCnrInput(correction.cnr);
        return {
          ok: true,
          reply: t("caseStatus.voiceConfirmCnr", {
            spokenCnr: formatCnrForSpeech(correction.cnr),
          }),
          continueFollowUp: true,
        };
      }

      return {
        ok: true,
        reply: t("caseStatus.voiceConfirmCnr", {
          spokenCnr: formatCnrForSpeech(cnrInputRef.current),
        }),
        continueFollowUp: true,
      };
    }

    if (step === "confirm-consent") {
      if (intent === "no") {
        voiceStepRef.current = "idle";
        return {
          ok: true,
          reply: t("caseStatus.voiceCancelled"),
          continueFollowUp: false,
        };
      }
      if (intent === "yes") {
        setConsentChecked(true);
        voiceStepRef.current = "idle";
        const res = await fetchCaseRecord(
          cnrInputRef.current.trim().toUpperCase(),
          true
        );
        if (!res.ok || !res.record) {
          const msg = res.errorMsg || t("errors.CASE_LOAD_FAILED");
          setError(msg);
          return { ok: true, reply: msg, continueFollowUp: false };
        }
        return {
          ok: true,
          reply: buildSummaryText(res.record),
          continueFollowUp: false,
        };
      }
      return {
        ok: true,
        reply: t("caseStatus.voiceConsentUnclear"),
        continueFollowUp: true,
      };
    }

    // Default / awaiting-cnr step
    const parsed = parseSpokenCnr(transcript);
    if (parsed.cnr) {
      setCnrInput(parsed.cnr);
    }
    if (parsed.tooLong) {
      voiceStepRef.current = "awaiting-cnr";
      return {
        ok: true,
        reply: t("caseStatus.voiceCnrTooLong"),
        continueFollowUp: true,
      };
    }
    if (!parsed.complete) {
      voiceStepRef.current = "awaiting-cnr";
      return {
        ok: true,
        reply: t("caseStatus.voiceCnrMissing", {
          cnr: formatCnrForSpeech(parsed.cnr) || "—",
          missing: String(parsed.missingCount),
        }),
        continueFollowUp: true,
      };
    }
    if (!parsed.validFormat) {
      voiceStepRef.current = "awaiting-cnr";
      return {
        ok: true,
        reply: t("caseStatus.voiceCnrInvalid"),
        continueFollowUp: true,
      };
    }

    voiceStepRef.current = "confirm-cnr";
    return {
      ok: true,
      reply: t("caseStatus.voiceConfirmCnr", {
        spokenCnr: formatCnrForSpeech(parsed.cnr),
      }),
      continueFollowUp: true,
    };
  };

  useEffect(() => {
    if (!voiceHandlerRef) return;
    voiceHandlerRef.current = {
      onWake: () => {
        voiceStepRef.current = "awaiting-cnr";
        setError(null);
        return t("caseStatus.voiceAskCnr");
      },
      onTranscript: async (transcript, replyLanguage) => {
        const out = await processVoiceTranscript(transcript);
        return {
          ok: out.ok,
          reply: out.reply,
          replyLanguage: replyLanguage ?? languageCode,
          continueFollowUp: out.continueFollowUp,
        };
      },
      onTapOrb: () => {
        void handleVoiceCnr();
      },
      cancel: () => {
        voiceStepRef.current = "idle";
        const stopFn = recorderStopRef.current;
        if (stopFn) {
          void stopFn();
        }
      },
    };
    return () => {
      voiceHandlerRef.current = null;
    };
  });

  const transcribeAndProcess = async (blob: Blob) => {
    try {
      const formData = new FormData();
      formData.append("file", blob, "cnr.wav");
      formData.append("language_code", languageCode);

      const res = await fetch("/api/stt", { method: "POST", body: formData });
      const data = (await res.json()) as { transcript?: string; error?: string };
      if (!res.ok || !data.transcript) {
        setError(t("caseStatus.invalidCnrError"));
        return;
      }
      const out = await processVoiceTranscript(data.transcript);
      await onSpeakText(out.reply);
    } catch {
      setError(t("caseStatus.invalidCnrError"));
    } finally {
      resumeHandsFree?.();
    }
  };

  const handleVoiceCnr = async () => {
    if (listeningCnr && recorderStop) {
      await recorderStop();
      return;
    }

    setError(null);
    setListeningCnr(true);
    voiceStepRef.current = "awaiting-cnr";
    await pauseHandsFree?.();

    const useServerStt = sttConfigured ?? sarvamConfigured;
    if (useServerStt) {
      try {
        const handle = await startWavRecording(async (blob) => {
          setListeningCnr(false);
          setRecorderStop(null);
          await transcribeAndProcess(blob);
        });
        setRecorderStop(() => async () => {
          const blob = await handle.stop();
          setListeningCnr(false);
          setRecorderStop(null);
          await transcribeAndProcess(blob);
        });
      } catch {
        setListeningCnr(false);
        resumeHandsFree?.();
        setError(t("settings.micError"));
      }
    } else if (isWebSpeechSupported()) {
      const handle = startBrowserSpeechRecognition(
        languageCode,
        (transcript) => {
          setListeningCnr(false);
          setRecorderStop(null);
          void processVoiceTranscript(transcript).then(async (out) => {
            await onSpeakText(out.reply);
            resumeHandsFree?.();
          });
        },
        (msg) => {
          setListeningCnr(false);
          setRecorderStop(null);
          resumeHandsFree?.();
          setError(msg || t("settings.micError"));
        }
      );
      setRecorderStop(() => async () => {
        handle.stop();
        setListeningCnr(false);
        setRecorderStop(null);
        resumeHandsFree?.();
      });
    } else {
      setListeningCnr(false);
      resumeHandsFree?.();
      setError(t("settings.micError"));
    }
  };

  if (!ecourtsConfigured) {
    return (
      <div className="space-y-4">
        <div className="rounded-[12px] border border-[#E7E4DD] bg-white p-4 sm:p-6">
          <div className="flex items-start gap-3">
            <AlertCircle
              className="mt-0.5 h-5 w-5 shrink-0 text-[#7A5200]"
              strokeWidth={1.75}
            />
            <div>
              <h2 className="font-heading text-[24px] font-semibold leading-snug text-[#1B1A17]">
                {t("caseStatus.title")}
              </h2>
              <p className="mt-1 text-[16px] text-[#6B6860]">
                {t("errors.CONFIG_MISSING")}
              </p>
            </div>
          </div>
        </div>
        <p className="text-[14px] text-[#6B6860]">{t("records.dataFromNote")}</p>
      </div>
    );
  }

  return (
    <div lang={uiLanguage === "xx" ? "en" : uiLanguage} className="space-y-6">
      <section className="rounded-[12px] border border-[#E7E4DD] bg-white p-4 sm:p-6">
        <h2 className="font-heading text-[24px] font-semibold leading-snug text-[#1B1A17]">
          {t("caseStatus.title")}
        </h2>
        <p className="mt-1 text-[14px] text-[#6B6860]">
          {t("caseStatus.cnrFormatHint")}
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void lookupCnr(cnrInput);
          }}
          className="mt-4 space-y-4"
        >
          <div>
            <label
              htmlFor="cnr-input"
              className="mb-1.5 block text-[14px] font-semibold text-[#1B1A17]"
            >
              {t("caseStatus.cnrLabel")}
            </label>
            <div className="flex gap-2">
              <input
                id="cnr-input"
                type="text"
                value={cnrInput}
                onChange={(e) => setCnrInput(e.target.value)}
                placeholder={t("caseStatus.cnrPlaceholder")}
                maxLength={16}
                className="min-h-[48px] min-w-0 flex-1 rounded-[8px] border border-[#E7E4DD] bg-[#FBFAF7] px-3 text-[16px] font-medium uppercase tabular-nums text-[#1B1A17] placeholder:normal-case placeholder:text-[#6B6860] focus:border-[#1F3A8A] focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] focus-visible:ring-offset-2"
              />
              <button
                type="button"
                onClick={() => void handleVoiceCnr()}
                aria-label={
                  listeningCnr ? t("chat.stopRecording") : t("chat.startVoice")
                }
                className={`flex min-h-[48px] min-w-[48px] items-center justify-center rounded-full border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] focus-visible:ring-offset-2 ${listeningCnr
                    ? "border-[#B42318] bg-[#FDECEA] text-[#B42318]"
                    : "border-[#E7E4DD] bg-[#FBFAF7] text-[#1F3A8A] hover:bg-[#E8EDF9]"
                  }`}
              >
                {listeningCnr ? (
                  <Square className="h-5 w-5" strokeWidth={1.75} />
                ) : (
                  <Mic className="h-5 w-5" strokeWidth={1.75} />
                )}
              </button>
            </div>
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-[8px] border border-[#E7E4DD] bg-[#FBFAF7] p-3 text-[14px] text-[#1B1A17]">
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded-[4px] border-[#E7E4DD] accent-[#1F3A8A]"
            />
            <span>{t("records.consentLabel")}</span>
          </label>

          <button
            type="submit"
            disabled={loading || !consentChecked}
            className="min-h-[48px] w-full rounded-[8px] bg-[#1F3A8A] px-4 text-[16px] font-semibold text-white transition-colors duration-150 hover:bg-[#172D6B] active:bg-[#132559] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] focus-visible:ring-offset-2 disabled:opacity-45"
          >
            {loading ? t("caseStatus.lookingUp") : t("caseStatus.lookupBtn")}
          </button>
        </form>

        {error && (
          <div
            role="alert"
            className="mt-4 flex flex-wrap items-start justify-between gap-3 rounded-[8px] border border-[#B42318]/30 bg-[#FDECEA] p-3 text-[14px] font-medium text-[#B42318]"
          >
            <span className="min-w-0 flex-1">{error}</span>
            <button
              type="button"
              onClick={() => void lookupCnr(cnrInput)}
              className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[8px] border border-[#B42318] bg-white px-3 text-[14px] font-semibold text-[#B42318] hover:bg-[#FDECEA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
            >
              <RefreshCw className="h-5 w-5" strokeWidth={1.75} />
              <span>{t("chat.retry")}</span>
            </button>
          </div>
        )}

        <p className="mt-4 text-[14px] text-[#6B6860]">
          {t("records.dataFromNote")}
        </p>
      </section>

      {loadedCase && (
        <section className="kyr-break-anywhere space-y-4 rounded-[12px] border border-[#E7E4DD] bg-white p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E4DD] pb-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                <h3 className="text-[18px] font-semibold tabular-nums text-[#1B1A17]">
                  {loadedCase.cnr}
                </h3>
                <span
                  className={`rounded-full px-3 py-0.5 text-[14px] font-semibold ${loadedCase.is_disposed
                      ? "border border-[#E7E4DD] bg-[#FBFAF7] text-[#6B6860]"
                      : "bg-[#E8EDF9] text-[#1F3A8A]"
                    }`}
                >
                  {formatStatusLabel(loadedCase.status)}
                </span>
              </div>
              <p className="mt-0.5 text-[14px] text-[#6B6860]">
                {loadedCase.case_type}
              </p>
            </div>

            <button
              type="button"
              onClick={() => void onSpeakText(buildSummaryText(loadedCase))}
              className="flex min-h-[44px] items-center gap-2 rounded-[8px] border border-[#E7E4DD] bg-white px-3 text-[14px] font-semibold text-[#1B1A17] transition-colors duration-150 hover:bg-[#FBFAF7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] focus-visible:ring-offset-2"
            >
              <Volume2 className="h-5 w-5" strokeWidth={1.75} />
              <span>{t("chat.listen")}</span>
            </button>
          </div>

          <dl className="divide-y divide-[#E7E4DD] text-[16px]">
            <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
              <dt className="text-[14px] font-semibold text-[#6B6860]">
                {t("caseStatus.courtLabel")}
              </dt>
              <dd className="sm:col-span-2 text-[#1B1A17]">
                {loadedCase.court}
              </dd>
            </div>
            <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
              <dt className="text-[14px] font-semibold text-[#6B6860]">
                {t("caseStatus.caseTypeLabel")}
              </dt>
              <dd className="sm:col-span-2 text-[#1B1A17]">
                {loadedCase.case_type}
              </dd>
            </div>
            <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
              <dt className="text-[14px] font-semibold text-[#6B6860]">
                {t("caseStatus.stageLabel")}
              </dt>
              <dd className="sm:col-span-2 font-semibold text-[#1B1A17]">
                {loadedCase.stage}
              </dd>
            </div>
            <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
              <dt className="text-[14px] font-semibold text-[#6B6860]">
                {loadedCase.is_disposed
                  ? t("caseCard.decidedOn")
                  : t("caseStatus.nextHearingLabel")}
              </dt>
              <dd className="sm:col-span-2 font-semibold tabular-nums text-[#1F3A8A]">
                {formatHumanDate(loadedCase.next_hearing, uiLanguage)}
              </dd>
            </div>
            <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
              <dt className="text-[14px] font-semibold text-[#6B6860]">
                {t("caseStatus.partiesLabel")}
              </dt>
              <dd className="sm:col-span-2 space-y-1 text-[14px] text-[#1B1A17]">
                <div>
                  <span className="font-semibold">
                    {t("caseCard.petitionersLabel")}
                  </span>{" "}
                  {loadedCase.petitioners.join(", ") || t("caseCard.notAvailable")}
                </div>
                <div>
                  <span className="font-semibold">
                    {t("caseCard.respondentsLabel")}
                  </span>{" "}
                  {loadedCase.respondents.join(", ") || t("caseCard.notAvailable")}
                </div>
              </dd>
            </div>
            <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
              <dt className="text-[14px] font-semibold text-[#6B6860]">
                {t("caseStatus.sectionsLabel")}
              </dt>
              <dd className="sm:col-span-2 text-[14px] text-[#1B1A17]">
                {loadedCase.acts_and_sections}
              </dd>
            </div>
          </dl>

          {hearingPrep && (
            <div className="rounded-[8px] border border-[#E7E4DD] bg-[#FBFAF7] p-4">
              <p className="text-[14px] text-[#1B1A17] whitespace-pre-line">
                {renderFormattedText(hearingPrep)}
              </p>
            </div>
          )}

          {loadedCase.recent_hearings.length > 0 && (
            <div className="pt-2">
              <h4 className="text-[16px] font-semibold text-[#1B1A17]">
                {t("caseStatus.recentHearingsLabel")}
              </h4>
              <ol className="mt-3 space-y-3 border-l-2 border-[#E7E4DD] pl-4">
                {loadedCase.recent_hearings.map((h, idx) => (
                  <li key={idx} className="relative">
                    <span
                      className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-[#1F3A8A]"
                      aria-hidden="true"
                    />
                    <div className="text-[14px] font-semibold tabular-nums text-[#6B6860]">
                      {h.date
                        ? formatHumanDate(h.date, uiLanguage, {
                          includeRelative: false,
                        })
                        : t("caseCard.notRecorded")}
                    </div>
                    <div className="text-[14px] font-medium text-[#1B1A17]">
                      {h.purpose || t("caseCard.notSpecified")}
                    </div>
                    {h.business && (
                      <div className="text-[14px] text-[#6B6860]">
                        {h.business}
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <PrintableChecklistButton mode="stage" stage={loadedCase.stage} />
          </div>

          <button
            type="button"
            onClick={onAskAboutCase}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[8px] bg-[#1F3A8A] px-4 text-[16px] font-semibold text-white transition-colors duration-150 hover:bg-[#172D6B] active:bg-[#132559] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] focus-visible:ring-offset-2"
          >
            <MessageSquare className="h-5 w-5" strokeWidth={1.75} />
            <span>{t("caseStatus.askAboutCaseBtn")}</span>
          </button>
        </section>
      )}
    </div>
  );
}
