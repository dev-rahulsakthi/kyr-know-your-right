"use client";

import React, { useState } from "react";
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
import AddHearingToCalendarButton from "@/components/AddHearingToCalendarButton";
import PrintableChecklistButton from "@/components/PrintableChecklistButton";

interface CaseStatusPanelProps {
  languageCode: LanguageCode;
  sarvamConfigured: boolean;
  ecourtsConfigured: boolean;
  loadedCase: CaseRecord | null;
  onCaseLoaded: (c: CaseRecord) => void;
  onSpeakText: (text: string) => Promise<void>;
  onAskAboutCase: () => void;
}

const CNR_REGEX = /^[A-Z]{4}[0-9]{12}$/;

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
  ecourtsConfigured,
  loadedCase,
  onCaseLoaded,
  onSpeakText,
  onAskAboutCase,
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
    return `${c.case_type} · ${c.court}. ${t("caseStatus.statusLabel")}: ${formatStatusLabel(
      c.status
    )}. ${t("caseStatus.stageLabel")}: ${c.stage}.`;
  };

  const lookupCnr = async (value: string) => {
    if (!ecourtsConfigured) {
      setError(t("errors.CONFIG_MISSING"));
      return;
    }

    if (!consentChecked) {
      setError(t("errors.CONSENT_REQUIRED"));
      return;
    }

    const cleaned = value.trim().toUpperCase();
    if (!cleaned || !CNR_REGEX.test(cleaned)) {
      setError(t("caseStatus.invalidCnrError"));
      return;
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
        setError(t("errors.CASE_LOAD_FAILED"));
        return;
      }

      onCaseLoaded(data.case);
      void fetchHearingPrep(data.case);
      await onSpeakText(buildSummaryText(data.case));
    } catch {
      setError(t("errors.UPSTREAM_NETWORK"));
    } finally {
      setLoading(false);
    }
  };

  const transcribeAndLookup = async (blob: Blob) => {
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
      const normalized = data.transcript.replace(/\s+/g, "").toUpperCase();
      setCnrInput(normalized);
      await lookupCnr(normalized);
    } catch {
      setError(t("caseStatus.invalidCnrError"));
    }
  };

  const handleVoiceCnr = async () => {
    if (listeningCnr && recorderStop) {
      await recorderStop();
      return;
    }

    setError(null);
    setListeningCnr(true);

    if (sarvamConfigured) {
      try {
        const handle = await startWavRecording(async (blob) => {
          setListeningCnr(false);
          setRecorderStop(null);
          await transcribeAndLookup(blob);
        });
        setRecorderStop(() => async () => {
          const blob = await handle.stop();
          setListeningCnr(false);
          setRecorderStop(null);
          await transcribeAndLookup(blob);
        });
      } catch {
        setListeningCnr(false);
        setError(t("settings.micError"));
      }
    } else if (isWebSpeechSupported()) {
      const handle = startBrowserSpeechRecognition(
        languageCode,
        (transcript) => {
          setListeningCnr(false);
          setRecorderStop(null);
          const normalized = transcript.replace(/\s+/g, "").toUpperCase();
          if (normalized) {
            setCnrInput(normalized);
            void lookupCnr(normalized);
          } else {
            setError(t("caseStatus.invalidCnrError"));
          }
        },
        (msg) => {
          setListeningCnr(false);
          setRecorderStop(null);
          setError(msg || t("settings.micError"));
        }
      );
      setRecorderStop(() => async () => {
        handle.stop();
        setListeningCnr(false);
        setRecorderStop(null);
      });
    } else {
      setListeningCnr(false);
      setError(t("settings.micError"));
    }
  };

  if (!ecourtsConfigured) {
    return (
      <div className="space-y-4">
        <div className="rounded-[12px] border border-[#E7E4DD] bg-white p-6">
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
      <section className="rounded-[12px] border border-[#E7E4DD] bg-white p-6">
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
                className="min-h-[48px] flex-1 rounded-[8px] border border-[#E7E4DD] bg-[#FBFAF7] px-3 text-[16px] font-medium uppercase tabular-nums text-[#1B1A17] placeholder:normal-case placeholder:text-[#6B6860] focus:border-[#1F3A8A] focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] focus-visible:ring-offset-2"
              />
              <button
                type="button"
                onClick={() => void handleVoiceCnr()}
                aria-label={
                  listeningCnr ? t("chat.stopRecording") : t("chat.startVoice")
                }
                className={`flex min-h-[48px] min-w-[48px] items-center justify-center rounded-full border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] focus-visible:ring-offset-2 ${
                  listeningCnr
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
              className="mt-0.5 h-4 w-4 rounded-[4px] border-[#E7E4DD] accent-[#1F3A8A]"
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
            className="mt-4 flex items-start justify-between gap-3 rounded-[8px] border border-[#B42318]/30 bg-[#FDECEA] p-3 text-[14px] font-medium text-[#B42318]"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void lookupCnr(cnrInput)}
              className="flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-[8px] border border-[#B42318] bg-white px-3 text-[14px] font-semibold text-[#B42318] hover:bg-[#FDECEA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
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
        <section className="space-y-4 rounded-[12px] border border-[#E7E4DD] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E4DD] pb-4">
            <div>
              <div className="flex items-center gap-3">
                <h3 className="text-[18px] font-semibold tabular-nums text-[#1B1A17]">
                  {loadedCase.cnr}
                </h3>
                <span
                  className={`rounded-full px-3 py-0.5 text-[14px] font-semibold ${
                    loadedCase.is_disposed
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
            <AddHearingToCalendarButton
              courtName={loadedCase.court}
              hearingDate={loadedCase.raw_next_hearing_date || loadedCase.next_hearing}
              stage={loadedCase.stage}
              cnr={loadedCase.cnr}
              isDisposed={loadedCase.is_disposed}
            />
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
