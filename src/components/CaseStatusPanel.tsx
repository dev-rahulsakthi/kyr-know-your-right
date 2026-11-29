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
    const partiesText =
      c.petitioners.length || c.respondents.length
        ? `${c.petitioners.join(", ") || "Petitioner"} versus ${
            c.respondents.join(", ") || "Respondent"
          }.`
        : "";
    return `Case ${c.cnr}. ${c.case_type} at ${c.court}. Status: ${formatStatusLabel(
      c.status
    )}. Stage: ${c.stage}. ${
      c.is_disposed ? c.next_hearing : `Next hearing: ${c.next_hearing}`
    }. ${partiesText} Last order: ${c.last_order}.`;
  };

  const lookupCnr = async (value: string) => {
    if (!ecourtsConfigured) {
      setError(
        "Case lookup is not configured. Add ECOURTS_API_KEY on the server to enable case lookups."
      );
      return;
    }

    if (!consentChecked) {
      setError("Check the consent box before looking up a public court record.");
      return;
    }

    const cleaned = value.trim().toUpperCase();
    if (!cleaned) {
      setError("Enter or speak a 16-character CNR number to continue.");
      return;
    }

    if (!CNR_REGEX.test(cleaned)) {
      setError(
        "The CNR must be 16 characters: 4 letters followed by 12 digits (for example MHPU010045212024). Check the number and try again."
      );
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/case?cnr=${encodeURIComponent(cleaned)}`);
      const data = (await res.json()) as {
        case?: CaseRecord;
        error?: string;
      };
      if (!res.ok || !data.case) {
        setError(
          data.error ||
            "No record matched that CNR. Verify the 16-character number on ecourts.gov.in and try again."
        );
        return;
      }

      onCaseLoaded(data.case);
      void fetchHearingPrep(data.case);
      await onSpeakText(buildSummaryText(data.case));
    } catch {
      setError(
        "Could not reach the case lookup service. Check your connection and try again."
      );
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
        setError(
          data.error ||
            "Could not recognize the spoken CNR. Type the 16-character CNR instead."
        );
        return;
      }
      const normalized = data.transcript.replace(/\s+/g, "").toUpperCase();
      setCnrInput(normalized);
      await lookupCnr(normalized);
    } catch {
      setError("Voice input failed. Type the 16-character CNR instead.");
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
        setError(
          "Microphone access is blocked. Allow microphone permission or type the CNR."
        );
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
            setError("No CNR detected. Type the 16-character CNR.");
          }
        },
        (msg) => {
          setListeningCnr(false);
          setRecorderStop(null);
          setError(msg);
        }
      );
      setRecorderStop(() => async () => {
        handle.stop();
        setListeningCnr(false);
        setRecorderStop(null);
      });
    } else {
      setListeningCnr(false);
      setError("Voice input is unavailable in this browser. Type the CNR.");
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
                Case lookup is not configured
              </h2>
              <p className="mt-1 text-[16px] text-[#6B6860]">
                Set ECOURTS_API_KEY on the server to look up public court
                records by CNR.
              </p>
            </div>
          </div>
        </div>
        <p className="text-[14px] text-[#6B6860]">
          Case data from eCourtsIndia, a non-government provider of public court
          records. Verify on ecourts.gov.in.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-[12px] border border-[#E7E4DD] bg-white p-6">
        <h2 className="font-heading text-[24px] font-semibold leading-snug text-[#1B1A17]">
          Look up a court case
        </h2>
        <p className="mt-1 text-[14px] text-[#6B6860]">
          16 characters, for example 4 letters followed by 12 digits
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
              CNR number
            </label>
            <div className="flex gap-2">
              <input
                id="cnr-input"
                type="text"
                value={cnrInput}
                onChange={(e) => setCnrInput(e.target.value)}
                placeholder="MHPU010045212024"
                maxLength={16}
                className="min-h-[48px] flex-1 rounded-[8px] border border-[#E7E4DD] bg-[#FBFAF7] px-3 text-[16px] font-medium uppercase tabular-nums text-[#1B1A17] placeholder:normal-case placeholder:text-[#6B6860] focus:border-[#1F3A8A] focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] focus-visible:ring-offset-2"
              />
              <button
                type="button"
                onClick={() => void handleVoiceCnr()}
                aria-label={
                  listeningCnr ? "Stop speaking CNR" : "Speak CNR number"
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
            <span>I agree to look up this public court record.</span>
          </label>

          <button
            type="submit"
            disabled={loading || !consentChecked}
            className="min-h-[48px] w-full rounded-[8px] bg-[#1F3A8A] px-4 text-[16px] font-semibold text-white transition-colors duration-150 hover:bg-[#172D6B] active:bg-[#132559] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] focus-visible:ring-offset-2 disabled:opacity-45"
          >
            {loading ? "Looking up case..." : "Look up case"}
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
              <span>Retry</span>
            </button>
          </div>
        )}

        <p className="mt-4 text-[14px] text-[#6B6860]">
          Case data from eCourtsIndia, a non-government provider of public court
          records. Verify on ecourts.gov.in.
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
              <span>Listen</span>
            </button>
          </div>

          <dl className="divide-y divide-[#E7E4DD] text-[16px]">
            <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
              <dt className="text-[14px] font-semibold text-[#6B6860]">
                Court
              </dt>
              <dd className="sm:col-span-2 text-[#1B1A17]">
                {loadedCase.court}
              </dd>
            </div>
            <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
              <dt className="text-[14px] font-semibold text-[#6B6860]">
                Case type
              </dt>
              <dd className="sm:col-span-2 text-[#1B1A17]">
                {loadedCase.case_type}
              </dd>
            </div>
            <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
              <dt className="text-[14px] font-semibold text-[#6B6860]">
                Stage
              </dt>
              <dd className="sm:col-span-2 font-semibold text-[#1B1A17]">
                {loadedCase.stage}
              </dd>
            </div>
            <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
              <dt className="text-[14px] font-semibold text-[#6B6860]">
                {loadedCase.is_disposed ? "Disposed on" : "Next hearing"}
              </dt>
              <dd className="sm:col-span-2 font-semibold tabular-nums text-[#1F3A8A]">
                {loadedCase.next_hearing}
              </dd>
            </div>
            <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
              <dt className="text-[14px] font-semibold text-[#6B6860]">
                Parties
              </dt>
              <dd className="sm:col-span-2 space-y-1 text-[14px] text-[#1B1A17]">
                <div>
                  <span className="font-semibold">Petitioners:</span>{" "}
                  {loadedCase.petitioners.join(", ") || "Not listed"}
                </div>
                <div>
                  <span className="font-semibold">Respondents:</span>{" "}
                  {loadedCase.respondents.join(", ") || "Not listed"}
                </div>
              </dd>
            </div>
            <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
              <dt className="text-[14px] font-semibold text-[#6B6860]">
                Sections cited
              </dt>
              <dd className="sm:col-span-2 text-[14px] text-[#1B1A17]">
                {loadedCase.acts_and_sections}
              </dd>
            </div>
            <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
              <dt className="text-[14px] font-semibold text-[#6B6860]">
                Last order
              </dt>
              <dd className="sm:col-span-2 text-[14px] text-[#1B1A17]">
                {loadedCase.last_order}
              </dd>
            </div>
          </dl>

          <div className="rounded-[8px] border border-[#E7E4DD] bg-[#FBFAF7] p-4">
            <h4 className="text-[16px] font-semibold text-[#1B1A17]">
              What to expect at this stage
            </h4>
            <p className="mt-1 text-[14px] text-[#1B1A17] whitespace-pre-line">
              {loadingPrep
                ? "Preparing stage summary..."
                : renderFormattedText(
                    hearingPrep ||
                      `Current stage: ${loadedCase.stage}. Select "Ask about this case" below for more details.`
                  )}
            </p>
          </div>

          {loadedCase.recent_hearings.length > 0 && (
            <div className="pt-2">
              <h4 className="text-[16px] font-semibold text-[#1B1A17]">
                Recent hearing history
              </h4>
              <ol className="mt-3 space-y-3 border-l-2 border-[#E7E4DD] pl-4">
                {loadedCase.recent_hearings.map((h, idx) => (
                  <li key={idx} className="relative">
                    <span
                      className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-[#1F3A8A]"
                      aria-hidden="true"
                    />
                    <div className="text-[14px] font-semibold tabular-nums text-[#6B6860]">
                      {h.date || "Date not listed"}
                    </div>
                    <div className="text-[14px] font-medium text-[#1B1A17]">
                      {h.purpose || "Hearing recorded"}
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

          <button
            type="button"
            onClick={onAskAboutCase}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[8px] bg-[#1F3A8A] px-4 text-[16px] font-semibold text-white transition-colors duration-150 hover:bg-[#172D6B] active:bg-[#132559] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] focus-visible:ring-offset-2"
          >
            <MessageSquare className="h-5 w-5" strokeWidth={1.75} />
            <span>Ask about this case</span>
          </button>
        </section>
      )}
    </div>
  );
}
