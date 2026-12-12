"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  ArrowUp,
  Briefcase,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSearch,
  FileText,
  Globe,
  Headphones,
  HelpCircle,
  Home,
  Info,
  Loader2,
  Menu,
  MessageSquare,
  Mic,
  MoreVertical,
  Paperclip,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Scale,
  SearchCheck,
  Send,
  Settings,
  Share2,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Siren,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import {
  AnswerSource,
  CaseRecord,
  ChatMessage,
  HealthStatus,
  LANGUAGES,
  LanguageCode,
  SessionChat,
  TopicId,
} from "@/lib/types";
import { TOPIC_CHIPS_BY_LANG } from "@/lib/topic-chips";
import { UI_STRINGS } from "@/lib/i18n";
import { renderFormattedText } from "@/lib/format";
import {
  MAX_RECORDING_SECONDS,
  RecorderHandle,
  runMicrophoneTest,
  startWavRecording,
} from "@/lib/audio-recorder";
import { getCountdownState } from "@/lib/voice-countdown";
import {
  BrowserSpeechHandle,
  isWebSpeechSupported,
  playSampleVoice,
  speakText,
  startBrowserSpeechRecognition,
  startWaitingCue,
  stopSpeaking,
  unlockAudioPlayback,
} from "@/lib/speech-client";
import {
  VoiceGender,
  resolveHandsFreeStartupAction,
  DEFAULT_SETTINGS,
  useKyrSettings,
} from "@/lib/settings";
import { getCapabilities } from "@/lib/capabilities";
import {
  WakeEngineTier,
  checkPorcupineFilesAvailable,
  selectWakeEngineTier,
} from "@/lib/wake-engine";
import { useHandsFree } from "@/hooks/useHandsFree";
import type { ScreenVoiceHandler } from "@/lib/voice-guided";
import Select from "@/components/ui/Select";
import { deriveVoiceUiState } from "@/lib/hands-free-machine";
import {
  FILLER_PHRASES,
  filterHandsFreeTranscript,
  normalizeTranscript,
} from "@/lib/wake-word";
import {
  hasEmergencySignal,
  hasSelfHarmSignal,
  sanitizeForWhatsAppShare,
} from "@/lib/safety";
import {
  AudioInputDeviceInfo,
  isBluetoothDeviceLabel,
  listAudioInputDevices,
} from "@/lib/mic-devices";
import {
  ScoredMicrophoneCandidate,
  getScoredMicrophoneCandidates,
  pickBestMicrophone,
} from "@/lib/mic-select";
import CaseDetailsCard, {
  CaseDetailsCardSkeleton,
} from "@/components/CaseDetailsCard";
import CaseStatusPanel from "@/components/CaseStatusPanel";
import ErrorBoundary from "@/components/ErrorBoundary";
import HelpPanel from "@/components/HelpPanel";
import { useLanguage } from "@/components/LanguageProvider";
import PrivacyPanel from "@/components/PrivacyPanel";
import { usePwaInstall } from "@/components/PwaShell";
import { useVisualViewport } from "@/lib/use-visual-viewport";
import RecordsPanel from "@/components/RecordsPanel";
import CyberFraudPanel from "@/components/CyberFraudPanel";
import LawyerPanel from "@/components/LawyerPanel";
import { detectLawyerIntent } from "@/lib/lawyer-finder";
import { detectCyberFraudIntent } from "@/lib/cyber-fraud";
import SettingsPanel from "@/components/SettingsPanel";
import { getCatalog, translate } from "@/lib/i18n/index";
import {
  computeNextChatLanguage,
  getEffectiveTurnLanguage,
  resolveReplyLanguage,
} from "@/lib/voice-language";
import { RECORDS_PAGE_COPY } from "@/lib/records-i18n";
import {
  buildCaseExplainPayloadJson,
  sanitizeCaseForAi,
} from "@/lib/records-format";
import type { RecordMatchCard } from "@/lib/records-search";
import { PUBLIC_DEMO_URL } from "@/lib/brand";
import { EMERGENCY_HELPLINES } from "@/lib/helplines";
import PrintableChecklistButton from "@/components/PrintableChecklistButton";

type AppTab =
  | "voice"
  | "case"
  | "records"
  | "cyber"
  | "lawyer"
  | "help"
  | "privacy"
  | "settings";
type VoiceState = "idle" | "listening" | "thinking" | "speaking";

interface TopicConfig {
  id: TopicId;
  label: string;
  contacts: Array<{ name: string; number: string }>;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

const GREETINGS: Record<LanguageCode, string> = {
  "en-IN": "Namaste. What legal problem can I help you understand?",
  "hi-IN": "नमस्ते। आज मैं आपकी किस कानूनी समस्या में मदद कर सकता हूँ?",
  "mr-IN": "नमस्कार. आज मी तुम्हाला कोणती कायदेशीर समस्या समजावून सांगू?",
  "ta-IN": "வணக்கம். எந்த சட்டப் பிரச்சனையைப் புரிந்துகொள்ள நான் உதவலாம்?",
  "bn-IN": "নমস্কার। কোন আইনি সমস্যা বুঝতে আমি আপনাকে সাহায্য করতে পারি?",
};

const TOPICS: TopicConfig[] = [
  {
    id: "consumer",
    label: "Consumer rights",
    contacts: [
      { name: "National consumer helpline", number: "1915" },
      { name: "NALSA free legal aid", number: "15100" },
    ],
    icon: ShoppingBag,
  },
  {
    id: "labour",
    label: "Labour and wages",
    contacts: [{ name: "NALSA free legal aid", number: "15100" }],
    icon: Briefcase,
  },
  {
    id: "women_family",
    label: "Women and family",
    contacts: [
      { name: "Emergency and police", number: "112" },
      { name: "Women helpline", number: "181" },
      { name: "Child helpline", number: "1098" },
      { name: "NALSA free legal aid", number: "15100" },
    ],
    icon: ShieldAlert,
  },
  {
    id: "police_fir",
    label: "Police and FIR",
    contacts: [
      { name: "Emergency and police", number: "112" },
      { name: "NALSA free legal aid", number: "15100" },
    ],
    icon: Siren,
  },
  {
    id: "property",
    label: "Property and land",
    contacts: [{ name: "NALSA free legal aid", number: "15100" }],
    icon: Home,
  },
  {
    id: "records",
    label: "Check my records",
    contacts: [
      { name: "NALSA free legal aid", number: "15100" },
      { name: "Emergency and police", number: "112" },
    ],
    icon: SearchCheck,
  },
  {
    id: "general",
    label: "General questions",
    contacts: [
      { name: "NALSA free legal aid", number: "15100" },
      { name: "Emergency and police", number: "112" },
    ],
    icon: MessageSquare,
  },
];

interface TopicActionGuide {
  portalLabel: string;
  portalUrl: string;
  documents: string;
}

const TOPIC_ACTION_GUIDES: Record<TopicId, TopicActionGuide> = {
  consumer: {
    portalLabel: "National Consumer Helpline",
    portalUrl: "https://consumerhelpline.gov.in",
    documents: "Bills/invoices, payment proof, warranty card, and chat screenshots.",
  },
  labour: {
    portalLabel: "SAMADHAN Labour Portal",
    portalUrl: "https://samadhan.labour.gov.in",
    documents: "Offer letter, salary slips, bank statements, and attendance/messages.",
  },
  women_family: {
    portalLabel: "National Commission for Women",
    portalUrl: "https://ncw.nic.in",
    documents: "ID proof, medical/injury records, marriage proof, and complaint copies.",
  },
  police_fir: {
    portalLabel: "Cybercrime / Citizen Portal",
    portalUrl: "https://cybercrime.gov.in",
    documents: "ID proof, incident dates/times, transaction IDs, and FIR/NCR copy.",
  },
  property: {
    portalLabel: "eCourts Services",
    portalUrl: "https://services.ecourts.gov.in",
    documents: "Sale deed/lease, 7/12 or mutation extract, tax receipts, and notices.",
  },
  records: {
    portalLabel: "eCourts Services",
    portalUrl: "https://services.ecourts.gov.in",
    documents: "Exact name spellings, districts lived/worked, and any CNR or FIR number.",
  },
  general: {
    portalLabel: "NALSA Free Legal Aid",
    portalUrl: "https://nalsa.gov.in",
    documents: "ID proof, written notices/messages, dates, and any court CNR number.",
  },
};

function isGreetingOrUnclear(userText?: string): boolean {
  if (!userText) return false;
  const norm = normalizeTranscript(userText);
  if (!norm) return true;
  const greetings = new Set([
    ...FILLER_PHRASES.map((f) => normalizeTranscript(f)),
    "namaste",
    "vanakkam",
    "nomoshkar",
    "good morning",
    "good afternoon",
    "good evening",
    "hey",
    "hey there",
  ]);
  const words = norm.split(" ").filter(Boolean);
  return greetings.has(norm) || words.every((w) => greetings.has(w));
}

function formatAnswerSections(text: string): {
  rights: string;
  steps: string;
} {
  const cleaned = text.trim();
  const paragraphs = cleaned
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (paragraphs.length >= 2) {
    const mid = Math.ceil(paragraphs.length / 2);
    return {
      rights: paragraphs.slice(0, mid).join("\n\n"),
      steps: paragraphs.slice(mid).join("\n\n"),
    };
  }

  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length >= 3) {
    const mid = Math.ceil(lines.length / 2);
    return {
      rights: lines.slice(0, mid).join("\n"),
      steps: lines.slice(mid).join("\n"),
    };
  }

  const sentences = cleaned.split(/(?<=[.!?।])\s+/);
  if (sentences.length <= 2) {
    return {
      rights: cleaned,
      steps:
        "Keep copies of bills, messages, or notices ready, and verify your next step with an official office or legal aid.",
    };
  }
  const mid = Math.ceil(sentences.length / 2);
  return {
    rights: sentences.slice(0, mid).join(" "),
    steps: sentences.slice(mid).join(" "),
  };
}

function KyrWorkspace() {
  const searchParams = useSearchParams();

  const { languageCode, uiLanguage, setLanguage: setLanguageCode, t } =
    useLanguage();
  const { promptInstall } = usePwaInstall();
  const [activeTab, setActiveTab] = useState<AppTab>("voice");
  const activeTabRef = useRef<AppTab>("voice");
  const caseVoiceHandlerRef = useRef<ScreenVoiceHandler | null>(null);
  const cyberVoiceHandlerRef = useRef<ScreenVoiceHandler | null>(null);
  const lawyerVoiceHandlerRef = useRef<ScreenVoiceHandler | null>(null);
  /** The screen that owns hands-free speech right now (case status, cyber help or find a lawyer). */
  const screenVoiceHandler = (): ScreenVoiceHandler | null => {
    if (activeTabRef.current === "case") return caseVoiceHandlerRef.current;
    if (activeTabRef.current === "cyber") return cyberVoiceHandlerRef.current;
    if (activeTabRef.current === "lawyer") return lawyerVoiceHandlerRef.current;
    return null;
  };
  const [activeTopic, setActiveTopic] = useState<TopicId>("general");
  const [sidebarExpanded, setSidebarExpanded] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [voiceState, setVoiceState] = useState<VoiceState>("idle");
  const [secondsElapsed, setSecondsElapsed] = useState(0);
  const [textInput, setTextInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadedCase, setLoadedCase] = useState<CaseRecord | null>(null);
  const [hiddenCaseContext, setHiddenCaseContext] = useState<Record<
    string,
    unknown
  > | null>(null);
  const [caseDetailCache, setCaseDetailCache] = useState<
    Record<string, { record: CaseRecord; fetchedAt: number }>
  >({});
  const [caseDetailCount, setCaseDetailCount] = useState(0);
  const [caseCardLoadingId, setCaseCardLoadingId] = useState<string | null>(
    null
  );
  const [caseCardExpanded, setCaseCardExpanded] = useState(false);
  const [chatLanguage, setChatLanguage] = useState<LanguageCode | null>(null);
  const [switchChipDismissed, setSwitchChipDismissed] = useState(false);
  const [disableCaseCopySummary, setDisableCaseCopySummary] = useState(false);
  const [hideCaseNames, setHideCaseNames] = useState(false);
  const recordsScrollYRef = useRef<number>(0);
  const latestAssistantRef = useRef<HTMLElement | null>(null);
  const [sessionChats, setSessionChats] = useState<SessionChat[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFailedQuestion, setLastFailedQuestion] = useState<string | null>(
    null
  );
  const [voiceFallbackNote, setVoiceFallbackNote] = useState<string | null>(
    null
  );
  const [forceBrowserVoice, setForceBrowserVoice] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [recordsClearSignal, setRecordsClearSignal] = useState(0);
  /** A fraud report from chat, handed to the Cyber fraud help screen. */
  const [cyberPrefill, setCyberPrefill] = useState<{ id: number; text: string } | null>(
    null
  );
  /** "I need a lawyer…" from chat, handed to the Find a lawyer screen. */
  const [lawyerPrefill, setLawyerPrefill] = useState<{ id: number; text: string } | null>(
    null
  );
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [editingListening, setEditingListening] = useState(false);
  const editingStopRef = useRef<(() => Promise<void>) | null>(null);
  const [attachedFile, setAttachedFile] = useState<{
    name: string;
    mimeType: string;
    size: number;
    dataBase64: string;
  } | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const {
    settings,
    loaded: settingsLoaded,
    updateSettings,
    resetSettings,
  } = useKyrSettings();
  const voiceGenderRef = useRef<VoiceGender>(settings.voiceGender);
  voiceGenderRef.current = settings.voiceGender;
  const speechRateRef = useRef<number>(settings.speechRate);
  speechRateRef.current = settings.speechRate;
  const autoSpeak = settings.voiceReplies;
  const setAutoSpeak = (
    updater: boolean | ((prev: boolean) => boolean)
  ) => {
    const next =
      typeof updater === "function" ? updater(settings.voiceReplies) : updater;
    if (!next) {
      handleStopSpeaking();
    }
    updateSettings({ voiceReplies: next });
  };
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(
    null
  );
  const [speechStoppedAnnouncement, setSpeechStoppedAnnouncement] =
    useState("");
  const [serviceDownNotice, setServiceDownNotice] = useState<{
    message: string;
    retryQuestion?: string;
  } | null>(null);
  const [awaitingFirstGesture, setAwaitingFirstGesture] = useState(false);
  const [speechRecognitionSupported, setSpeechRecognitionSupported] = useState<
    boolean | null
  >(null);
  const [wakeEngineTier, setWakeEngineTier] = useState<WakeEngineTier | null>(
    null
  );
  const [blockedReplyText, setBlockedReplyText] = useState<string | null>(null);
  const [isSecureContextOk, setIsSecureContextOk] = useState(true);
  const [handsFreeConsentAccepted, setHandsFreeConsentAccepted] =
    useState(false);
  const [showHandsFreeConsent, setShowHandsFreeConsent] = useState(false);
  const [showDebugOverlay, setShowDebugOverlay] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const { overflowCount } = useVisualViewport(showDebugOverlay);
  const drawerTouchStartXRef = useRef<number | null>(null);
  const [debugTimings, setDebugTimings] = useState<{
    stopToSttMs: number | null;
    sttToAnswerMs: number | null;
    answerToFirstAudioMs: number | null;
  }>({ stopToSttMs: null, sttToAnswerMs: null, answerToFirstAudioMs: null });
  const [audioDevices, setAudioDevices] = useState<AudioInputDeviceInfo[]>([]);
  const [scoredCandidates, setScoredCandidates] = useState<
    ScoredMicrophoneCandidate[]
  >([]);
  const [selectedMicId, setSelectedMicId] = useState<string | null>(null);
  const [manualMicOverrideId, setManualMicOverrideId] = useState<string | null>(
    null
  );
  const [advancedMicOpen, setAdvancedMicOpen] = useState(false);
  const [defaultNoticeDismissed, setDefaultNoticeDismissed] = useState(false);
  const [micTestRunning, setMicTestRunning] = useState(false);
  const [micTestVolume, setMicTestVolume] = useState(0);
  const [micTestMessage, setMicTestMessage] = useState<string | null>(null);
  const [deviceNotice, setDeviceNotice] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthStatus>({
    sarvamConfigured: false,
    groqConfigured: false,
    geminiConfigured: false,
    anthropicConfigured: false,
    ecourtsConfigured: false,
    aiAvailable: false,
    activeLlm: "none",
  });

  const wavRecorderRef = useRef<RecorderHandle | null>(null);
  const browserSpeechRef = useRef<BrowserSpeechHandle | null>(null);
  const manualModeActiveRef = useRef(false);
  const selectedMicIdRef = useRef<string | null>(null);
  const manualOverrideRef = useRef<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const startupCheckedRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const sttConfigured = health.sttConfigured ?? health.sarvamConfigured;
  const currentTopic =
    TOPICS.find((tItem) => tItem.id === activeTopic) ||
    TOPICS[TOPICS.length - 1];
  const currentChips = getCatalog(uiLanguage).topicChips[activeTopic];
  const ui = UI_STRINGS[languageCode] ?? UI_STRINGS["en-IN"];
  const isIndic = languageCode !== "en-IN";

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(null), 3000);
  };

  const handleFileSelected = (file: File | null) => {
    if (!file) return;
    let mimeType = file.type;
    if (!mimeType) {
      const lowerName = file.name.toLowerCase();
      if (lowerName.endsWith(".pdf")) mimeType = "application/pdf";
      else if (lowerName.endsWith(".txt")) mimeType = "text/plain";
      else if (lowerName.endsWith(".png")) mimeType = "image/png";
      else if (lowerName.endsWith(".jpg") || lowerName.endsWith(".jpeg"))
        mimeType = "image/jpeg";
      else if (lowerName.endsWith(".webp")) mimeType = "image/webp";
    }
    const allowed = new Set([
      "image/png",
      "image/jpeg",
      "image/webp",
      "application/pdf",
      "text/plain",
    ]);
    if (!allowed.has(mimeType)) {
      setErrorMsg(
        "Unsupported file type. Please upload a PNG, JPG, WebP image, PDF, or TXT file."
      );
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg("File is too large. Please keep uploaded files under 5 MB.");
      return;
    }
    setErrorMsg(null);
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = result.indexOf(",");
      const dataBase64 = commaIdx >= 0 ? result.slice(commaIdx + 1) : "";
      if (!dataBase64) {
        setErrorMsg("Could not read the selected file. Please try another.");
        return;
      }
      setAttachedFile({
        name: file.name || `pasted-file-${Date.now()}`,
        mimeType,
        size: file.size,
        dataBase64,
      });
    };
    reader.onerror = () => {
      setErrorMsg("Could not read the selected file. Please try another.");
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    const tabParam = searchParams.get("tab") as AppTab | null;
    if (
      tabParam === "voice" ||
      tabParam === "case" ||
      tabParam === "cyber" ||
      tabParam === "lawyer" ||
      tabParam === "help" ||
      tabParam === "privacy" ||
      tabParam === "settings"
    ) {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then((data: HealthStatus) => setHealth(data))
      .catch(() => {
        // keep safe defaults
      });
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, voiceState]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const maxPx = 224;
    el.style.height = `${Math.min(el.scrollHeight, maxPx)}px`;
  }, [textInput]);

  useEffect(() => {
    const caps = getCapabilities();
    setIsSecureContextOk(caps.isSecureContext);
    setSpeechRecognitionSupported(caps.speechRecognition);
    setShowDebugOverlay(searchParams.get("debug") === "1");

    const picovoiceKey = process.env.NEXT_PUBLIC_PICOVOICE_ACCESS_KEY;
    // Only look for the Picovoice files when there is a key to use them with;
    // without one the probe just produced two 404s on every page load.
    const filesCheck = picovoiceKey?.trim()
      ? checkPorcupineFilesAvailable()
      : Promise.resolve(false);
    void filesCheck.then((hasKeywordFile) => {
      const tier = selectWakeEngineTier({
        capabilities: caps,
        picovoiceKey,
        hasKeywordFile,
      });
      setWakeEngineTier(tier);
    });
  }, [searchParams]);

  const refreshAudioDevices = async (triggerRestart = false) => {
    try {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.enumerateDevices !== "function"
      ) {
        return;
      }
      const raw = await navigator.mediaDevices.enumerateDevices();
      const devices = await listAudioInputDevices();
      const scored = getScoredMicrophoneCandidates(raw);
      setAudioDevices(devices);
      setScoredCandidates(scored);

      const prevId = selectedMicIdRef.current;
      let nextId: string | null = null;
      let fellBackFromOverride = false;

      if (manualOverrideRef.current) {
        const stillExists = scored.some(
          (c) => c.deviceId === manualOverrideRef.current
        );
        if (stillExists) {
          nextId = manualOverrideRef.current;
        } else {
          manualOverrideRef.current = null;
          setManualMicOverrideId(null);
          fellBackFromOverride = true;
          nextId = pickBestMicrophone(raw);
        }
      } else {
        nextId = pickBestMicrophone(raw);
      }

      selectedMicIdRef.current = nextId;
      setSelectedMicId(nextId);

      if (fellBackFromOverride) {
        setDeviceNotice(
          "Selected microphone disconnected; switched to automatic."
        );
      }

      if (triggerRestart && prevId !== nextId && handsFree.snapshot.enabled) {
        const nextCand = scored.find((c) => c.deviceId === nextId);
        const label = nextCand?.label || "Default microphone";
        await handsFree.restartForDeviceChange(`Microphone changed: ${label}`);
      } else if (triggerRestart && handsFree.snapshot.enabled) {
        await handsFree.restartForDeviceChange();
      }
    } catch {
      // ignore enumerateDevices errors
    }
  };

  useEffect(() => {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.addEventListener !== "function"
    ) {
      return;
    }
    const onDeviceChange = () => {
      void refreshAudioDevices(true);
    };
    navigator.mediaDevices.addEventListener("devicechange", onDeviceChange);
    return () => {
      navigator.mediaDevices.removeEventListener(
        "devicechange",
        onDeviceChange
      );
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDrawerOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  const syncSessionChat = (
    chatId: string,
    topic: TopicId,
    nextMessages: ChatMessage[],
    caseRec: CaseRecord | null,
    hiddenCtx?: Record<string, unknown> | null
  ) => {
    const firstUser = nextMessages.find((m) => m.role === "user");
    const hasCaseCard = nextMessages.some((m) => m.kind === "case-card");
    const title =
      topic === "records"
        ? caseRec || hasCaseCard
          ? firstUser
            ? "Case explanation"
            : "Case details"
          : "Records search"
        : firstUser
        ? firstUser.text.slice(0, 38) + (firstUser.text.length > 38 ? "..." : "")
        : "New chat";

    setSessionChats((prev) => {
      const existingIndex = prev.findIndex((c) => c.id === chatId);
      const updated: SessionChat = {
        id: chatId,
        title,
        topic,
        messages: nextMessages,
        loadedCase: caseRec,
        hiddenCaseContext:
          hiddenCtx !== undefined
            ? hiddenCtx
            : existingIndex >= 0
            ? prev[existingIndex].hiddenCaseContext
            : null,
        chatLanguage:
          existingIndex >= 0 ? prev[existingIndex].chatLanguage : chatLanguage,
        switchChipDismissed:
          existingIndex >= 0
            ? prev[existingIndex].switchChipDismissed
            : switchChipDismissed,
      };
      if (existingIndex >= 0) {
        const copy = [...prev];
        copy[existingIndex] = updated;
        return copy;
      }
      return [updated, ...prev].slice(0, 10);
    });
  };

  const startNewChat = (topic: TopicId = activeTopic) => {
    stopSpeaking();
    setActiveTab("voice");
    setActiveTopic(topic);
    setMessages([]);
    setActiveChatId(null);
    setLoadedCase(null);
    setHiddenCaseContext(null);
    setCaseCardLoadingId(null);
    setCaseCardExpanded(false);
    setChatLanguage(null);
    setSwitchChipDismissed(false);
    setErrorMsg(null);
    setServiceDownNotice(null);
    setLastFailedQuestion(null);
    setTextInput("");
    setVoiceState("idle");
    setDrawerOpen(false);
  };

  const loadSessionChat = (chat: SessionChat) => {
    stopSpeaking();
    setActiveTab("voice");
    setActiveTopic(chat.topic);
    setMessages(chat.messages);
    setLoadedCase(chat.loadedCase);
    setHiddenCaseContext(chat.hiddenCaseContext ?? null);
    setCaseCardExpanded(false);
    setChatLanguage(chat.chatLanguage ?? null);
    setSwitchChipDismissed(Boolean(chat.switchChipDismissed));
    setActiveChatId(chat.id);
    setErrorMsg(null);
    setServiceDownNotice(null);
    setLastFailedQuestion(null);
    setDrawerOpen(false);
  };

  const handleBackToResults = () => {
    stopSpeaking();
    setActiveTab("records");
    if (typeof window !== "undefined") {
      requestAnimationFrame(() => {
        window.scrollTo(0, recordsScrollYRef.current);
      });
    }
  };

  const openCaseChatFromRecords = (
    card: RecordMatchCard,
    mode: "details" | "explain" = "details",
    opts?: { disableCopySummary?: boolean; forceHideNames?: boolean }
  ): { ok: boolean; error?: string } => {
    const recordsCopy =
      RECORDS_PAGE_COPY[languageCode] ?? RECORDS_PAGE_COPY["en-IN"];
    const cached = caseDetailCache[card.cnr];
    const isFresh = Boolean(
      cached && Date.now() - cached.fetchedAt < 10 * 60 * 1000
    );

    if (!isFresh && caseDetailCount >= 5) {
      return { ok: false, error: recordsCopy.detailCapReached };
    }

    recordsScrollYRef.current =
      typeof window !== "undefined" ? window.scrollY : 0;

    stopSpeaking();
    const chatId = `chat-${Date.now()}`;
    const cardMsgId = `${Date.now()}-card`;
    setActiveTab("voice");
    setActiveTopic("records");
    setActiveChatId(chatId);
    setCaseCardExpanded(false);
    setChatLanguage(null);
    setSwitchChipDismissed(false);
    setDisableCaseCopySummary(Boolean(opts?.disableCopySummary));
    if (opts?.forceHideNames) {
      setHideCaseNames(true);
    }
    setErrorMsg(null);
    setServiceDownNotice(null);
    setLastFailedQuestion(null);
    setTextInput("");
    setVoiceState("idle");
    setDrawerOpen(false);

    if (isFresh && cached) {
      const sanitized = sanitizeCaseForAi(cached.record);
      const hiddenJson = buildCaseExplainPayloadJson(
        cached.record
      ) as unknown as Record<string, unknown>;
      const cardMsg: ChatMessage = {
        id: cardMsgId,
        role: "assistant",
        kind: "case-card",
        text: "",
        caseCard: cached.record,
        timestamp: Date.now(),
      };
      setLoadedCase(sanitized);
      setHiddenCaseContext(hiddenJson);
      setCaseCardLoadingId(null);
      setMessages([cardMsg]);
      syncSessionChat(chatId, "records", [cardMsg], sanitized, hiddenJson);
      if (mode === "explain") {
        void askQuestion("Explain this case", [cardMsg], {
          caseContextOverride: sanitized,
          topicOverride: "records",
          caseExplain: true,
          hiddenCaseContext: hiddenJson,
          displayLabel: "Explain this case",
          chatIdOverride: chatId,
        });
      }
      return { ok: true };
    }

    const loadingCardMsg: ChatMessage = {
      id: cardMsgId,
      role: "assistant",
      kind: "case-card",
      text: "",
      timestamp: Date.now(),
    };
    setLoadedCase(null);
    setHiddenCaseContext(null);
    setCaseCardLoadingId(cardMsgId);
    setMessages([loadingCardMsg]);
    syncSessionChat(chatId, "records", [loadingCardMsg], null, null);

    void (async () => {
      try {
        const res = await fetch(
          `/api/case?cnr=${encodeURIComponent(card.cnr)}&includeProvisions=1`
        );
        const data = (await res.json()) as {
          case?: CaseRecord;
          error?: string;
        };
        if (!res.ok || !data.case) {
          setCaseCardLoadingId(null);
          setErrorMsg(data.error || "Could not load full case details.");
          return;
        }
        const fetchedRecord = data.case;
        setCaseDetailCache((prev) => ({
          ...prev,
          [card.cnr]: { record: fetchedRecord, fetchedAt: Date.now() },
        }));
        setCaseDetailCount((c) => c + 1);

        const sanitized = sanitizeCaseForAi(fetchedRecord);
        const hiddenJson = buildCaseExplainPayloadJson(
          fetchedRecord
        ) as unknown as Record<string, unknown>;
        const updatedCardMsg: ChatMessage = {
          ...loadingCardMsg,
          caseCard: fetchedRecord,
        };
        setCaseCardLoadingId(null);
        setLoadedCase(sanitized);
        setHiddenCaseContext(hiddenJson);
        setMessages([updatedCardMsg]);
        syncSessionChat(
          chatId,
          "records",
          [updatedCardMsg],
          sanitized,
          hiddenJson
        );
        if (mode === "explain") {
          await askQuestion("Explain this case", [updatedCardMsg], {
            caseContextOverride: sanitized,
            topicOverride: "records",
            caseExplain: true,
            hiddenCaseContext: hiddenJson,
            displayLabel: "Explain this case",
            chatIdOverride: chatId,
          });
        }
      } catch {
        setCaseCardLoadingId(null);
        setErrorMsg("Could not load full case details. Please try again.");
      }
    })();

    return { ok: true };
  };

  const handleExplainLoadedCaseInChat = () => {
    if (!loadedCase) {
      setActiveTab("voice");
      return;
    }
    const chatId = `chat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const cardMsgId = `case-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const sanitized = sanitizeCaseForAi(loadedCase);
    const hiddenJson = buildCaseExplainPayloadJson(
      loadedCase
    ) as unknown as Record<string, unknown>;
    const cardMsg: ChatMessage = {
      id: cardMsgId,
      role: "assistant",
      kind: "case-card",
      text: "",
      caseCard: loadedCase,
      timestamp: Date.now(),
    };
    setActiveChatId(chatId);
    setActiveTopic("records");
    setActiveTab("voice");
    setLoadedCase(sanitized);
    setHiddenCaseContext(hiddenJson);
    setCaseCardLoadingId(null);
    setMessages([cardMsg]);
    setErrorMsg(null);
    setServiceDownNotice(null);
    setLastFailedQuestion(null);
    setTextInput("");
    setVoiceState("idle");
    setDrawerOpen(false);
    syncSessionChat(chatId, "records", [cardMsg], sanitized, hiddenJson);
    void askQuestion("Explain this case", [cardMsg], {
      caseContextOverride: sanitized,
      topicOverride: "records",
      caseExplain: true,
      hiddenCaseContext: hiddenJson,
      displayLabel: "Explain this case",
      chatIdOverride: chatId,
    });
  };

  const handleStopSpeaking = () => {
    stopSpeaking();
    setVoiceState("idle");
    setSpeakingMessageId(null);
    setSpeechStoppedAnnouncement(t("chat.stoppedAnnouncement"));
    if (handsFree.snapshot.state === "SPEAKING") {
      handsFree.cancelSpeakingToWaiting();
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === "Escape" &&
        (voiceState === "speaking" || handsFree.snapshot.state === "SPEAKING")
      ) {
        handleStopSpeaking();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  useEffect(() => {
    if (voiceState === "speaking" || handsFree.snapshot.state === "SPEAKING") {
      handleStopSpeaking();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, languageCode]);

  const handleSpeak = async (
    text: string,
    overrideLanguage?: LanguageCode,
    messageId?: string,
    answerReadyAt?: number
  ) => {
    setBlockedReplyText(null);
    setSpeechStoppedAnnouncement("");
    setSpeakingMessageId(messageId ?? null);
    setVoiceState("speaking");
    const targetLang = overrideLanguage ?? languageCode;
    const useSarvam = health.sarvamConfigured && !forceBrowserVoice;
    const result = await speakText(
      text,
      targetLang,
      useSarvam,
      voiceGenderRef.current,
      speechRateRef.current,
      () => {
        if (showDebugOverlay && answerReadyAt !== undefined) {
          const ms = Math.round(performance.now() - answerReadyAt);
          setDebugTimings((prev) => ({ ...prev, answerToFirstAudioMs: ms }));
        }
      }
    );
    if (result.playbackBlocked) {
      setBlockedReplyText(text);
    } else if (result.noDeviceVoice) {
      setVoiceFallbackNote(translate(targetLang, "toasts.noDeviceVoice"));
    } else if (result.permanentFallback && health.sarvamConfigured) {
      setForceBrowserVoice(true);
      setVoiceFallbackNote(t("errors.TTS_FALLBACK"));
    }
    setSpeakingMessageId(null);
    setVoiceState("idle");
  };

  const askQuestion = async (
    questionText: string,
    baseMessages?: ChatMessage[],
    options?: {
      fromHandsFree?: boolean;
      caseContextOverride?: CaseRecord | null;
      topicOverride?: TopicId;
      caseExplain?: boolean;
      hiddenCaseContext?: Record<string, unknown> | null;
      displayLabel?: string;
      chatIdOverride?: string;
      replyLanguage?: LanguageCode;
      sttDoneAt?: number;
      includeAttachment?: boolean;
    }
  ): Promise<{ ok: boolean; reply?: string; replyLanguage?: LanguageCode }> => {
    const trimmed = questionText.trim();
    const pendingAttachment =
      baseMessages && !options?.includeAttachment ? null : attachedFile;
    if (!trimmed && !pendingAttachment) return { ok: false };

    const turnLanguage = getEffectiveTurnLanguage(
      options?.replyLanguage,
      chatLanguage,
      languageCode
    );
    const effectiveTopic = options?.topicOverride ?? activeTopic;
    const effectiveCase =
      options?.caseContextOverride !== undefined
        ? options.caseContextOverride
        : loadedCase;
    const effectiveHiddenCtx =
      options?.hiddenCaseContext !== undefined
        ? options.hiddenCaseContext
        : hiddenCaseContext;

    // "I was cheated online, money went from my account" → the guided cyber flow.
    if (
      trimmed &&
      !pendingAttachment &&
      !options?.caseExplain &&
      !effectiveCase &&
      !effectiveHiddenCtx &&
      effectiveTopic !== "records" &&
      detectCyberFraudIntent(trimmed)
    ) {
      stopSpeaking();
      setActiveTab("cyber");
      setDrawerOpen(false);
      setCyberPrefill({ id: Date.now(), text: trimmed });
      showToast(t("cyber.voice.routingToast"));
      return { ok: true };
    }

    // "I need a lawyer", "मुझे वकील चाहिए", "free legal aid" → Find a lawyer.
    if (
      trimmed &&
      !pendingAttachment &&
      !options?.caseExplain &&
      !effectiveCase &&
      !effectiveHiddenCtx &&
      effectiveTopic !== "records" &&
      detectLawyerIntent(trimmed)
    ) {
      stopSpeaking();
      setActiveTab("lawyer");
      setDrawerOpen(false);
      setLawyerPrefill({ id: Date.now(), text: trimmed });
      showToast(t("lawyer.voice.routingToast"));
      return { ok: true };
    }

    const displayQuestion =
      options?.displayLabel ||
      trimmed ||
      `Explain this document: ${pendingAttachment!.name}`;

    setErrorMsg(null);
    setServiceDownNotice(null);
    setLastFailedQuestion(null);
    stopSpeaking();

    const chatId = options?.chatIdOverride || activeChatId || `chat-${Date.now()}`;
    if (options?.chatIdOverride || !activeChatId) setActiveChatId(chatId);

    const priorMessages = baseMessages ?? messages;
    let attachmentText = "";
    if (
      pendingAttachment?.mimeType === "text/plain" &&
      pendingAttachment.dataBase64
    ) {
      try {
        attachmentText = atob(pendingAttachment.dataBase64);
      } catch {
        attachmentText = "";
      }
    }
    const combinedSafetyText = `${trimmed} ${displayQuestion} ${attachmentText}`;
    const emergencyDetected = hasEmergencySignal(combinedSafetyText);
    const selfHarmDetected = hasSelfHarmSignal(combinedSafetyText);
    const userMsg: ChatMessage = {
      id: `${Date.now()}-u`,
      role: "user",
      text: displayQuestion,
      attachment: pendingAttachment
        ? {
            name: pendingAttachment.name,
            mimeType: pendingAttachment.mimeType,
            size: pendingAttachment.size,
          }
        : undefined,
      emergency: emergencyDetected,
      timestamp: Date.now(),
    };

    if (pendingAttachment) {
      setAttachedFile(null);
    }
    setTextInput("");

    const withUser = [...priorMessages, userMsg];
    setMessages(withUser);
    syncSessionChat(
      chatId,
      effectiveTopic,
      withUser,
      effectiveCase,
      effectiveHiddenCtx
    );
    setVoiceState("thinking");

    // A spoken question that takes a while hears "one moment, looking that up".
    const spokenTurn = Boolean(options?.fromHandsFree || options?.sttDoneAt !== undefined);
    const cancelWaitingCue = spokenTurn
      ? startWaitingCue(turnLanguage, translate(turnLanguage, "chat.waitingCue"))
      : () => {};

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          languageCode: turnLanguage,
          topic: effectiveTopic,
          history: priorMessages
            .filter((m) => m.kind !== "case-card")
            .map((m) => ({ role: m.role, text: m.text })),
          caseContext: effectiveCase,
          caseExplain: options?.caseExplain,
          hiddenCaseContext: effectiveHiddenCtx,
          attachment: pendingAttachment,
        }),
      }).finally(cancelWaitingCue);

      const data = (await res.json()) as {
        reply?: string;
        isFallback?: boolean;
        usedLawFallback?: boolean;
        usedLocalLaw?: {
          title: string;
          lastVerified: string;
          reviewStatus: string;
        } | null;
        emergency?: boolean;
        sources?: AnswerSource[];
        error?: string;
      };

      if (!res.ok || !data.reply) {
        if (res.status >= 500) {
          setServiceDownNotice({
            message: t("errors.SERVICE_DOWN_NOTICE"),
            retryQuestion: displayQuestion,
          });
        } else {
          setErrorMsg(data.error || t("errors.CHAT_BUSY"));
        }
        setLastFailedQuestion(displayQuestion);
        setVoiceState("idle");
        if (manualModeActiveRef.current) {
          manualModeActiveRef.current = false;
          handsFree.resumeAfterManualMic();
        }
        return { ok: false };
      }

      const answerReadyAt = performance.now();
      if (showDebugOverlay && options?.sttDoneAt !== undefined) {
        const sttToAnswerMs = Math.round(answerReadyAt - options.sttDoneAt);
        setDebugTimings((prev) => ({ ...prev, sttToAnswerMs }));
      }

      const assistantMsg: ChatMessage = {
        id: `${Date.now()}-a`,
        role: "assistant",
        text: data.reply,
        caseExplain: Boolean(options?.caseExplain),
        isFallback: data.isFallback,
        usedLawFallback: data.usedLawFallback,
        usedLocalLaw: data.usedLocalLaw ?? null,
        emergency: Boolean(data.emergency || emergencyDetected),
        selfHarm: selfHarmDetected,
        replyLanguage:
          turnLanguage !== languageCode || Boolean(options?.replyLanguage)
            ? turnLanguage
            : undefined,
        sources: Array.isArray(data.sources) ? data.sources : [],
        timestamp: Date.now(),
      };

      const withAssistant = [...withUser, assistantMsg];
      setMessages(withAssistant);
      requestAnimationFrame(() => {
        latestAssistantRef.current?.focus({ preventScroll: true });
      });
      syncSessionChat(
        chatId,
        effectiveTopic,
        withAssistant,
        effectiveCase,
        effectiveHiddenCtx
      );
      if (!options?.fromHandsFree) {
        if (autoSpeak) {
          await handleSpeak(
            data.reply,
            turnLanguage,
            assistantMsg.id,
            answerReadyAt
          );
        } else {
          setVoiceState("idle");
        }
        if (manualModeActiveRef.current) {
          manualModeActiveRef.current = false;
          handsFree.resumeAfterManualMic();
        }
      } else {
        setVoiceState("idle");
      }
      return { ok: true, reply: data.reply, replyLanguage: turnLanguage };
    } catch {
      setErrorMsg(t("errors.CHAT_NETWORK"));
      setServiceDownNotice({
        message: t("errors.SERVICE_DOWN_NOTICE"),
        retryQuestion: displayQuestion,
      });
      setLastFailedQuestion(displayQuestion);
      setVoiceState("idle");
      if (manualModeActiveRef.current) {
        manualModeActiveRef.current = false;
        handsFree.resumeAfterManualMic();
      }
      return { ok: false };
    }
  };

  const processSarvamAudio = async (
    wavBlob: Blob,
    fromHandsFree = false,
    autoStoppedAtLimit = false
  ): Promise<{
    ok: boolean;
    reply?: string;
    replyLanguage?: LanguageCode;
    filterRejected?: boolean;
  }> => {
    const sttStartAt = performance.now();
    if (autoStoppedAtLimit) {
      setVoiceFallbackNote(t("chat.recordingLimitReached"));
    }
    const resumeManualIfNeeded = () => {
      if (!fromHandsFree && manualModeActiveRef.current) {
        manualModeActiveRef.current = false;
        handsFree.resumeAfterManualMic();
      }
    };

    if (wavBlob.size < 2000) {
      setVoiceState("idle");
      if (!fromHandsFree) {
        setErrorMsg("No audio captured. Tap the microphone and speak again.");
      }
      resumeManualIfNeeded();
      return { ok: false };
    }

    setVoiceState("thinking");
    try {
      const formData = new FormData();
      formData.append("file", wavBlob, "recording.wav");
      formData.append("language_code", "unknown");

      const res = await fetch("/api/stt", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as {
        transcript?: string;
        detectedLanguage?: LanguageCode | null;
        languageProbability?: number | null;
        fallback?: boolean;
        error?: string;
      };

      if (!res.ok) {
        setVoiceState("idle");
        if (data.fallback) {
          setForceBrowserVoice(true);
          setVoiceFallbackNote(t("errors.STT_UNAVAILABLE"));
        } else if (!fromHandsFree) {
          setErrorMsg(data.error || t("errors.STT_UNAVAILABLE"));
        }
        if (res.status >= 500) {
          setServiceDownNotice({ message: t("errors.STT_UNAVAILABLE") });
        }
        resumeManualIfNeeded();
        return { ok: false };
      }

      const transcript = (data.transcript || "").trim();
      const sttDoneAt = performance.now();
      if (showDebugOverlay) {
        const stopToSttMs = Math.round(sttDoneAt - sttStartAt);
        setDebugTimings({
          stopToSttMs,
          sttToAnswerMs: null,
          answerToFirstAudioMs: null,
        });
      }
      if (!transcript) {
        setVoiceState("idle");
        if (!fromHandsFree) {
          setErrorMsg("No speech detected. Tap the microphone or type below.");
        }
        resumeManualIfNeeded();
        return { ok: false };
      }

      const replyLanguage = resolveReplyLanguage(
        transcript,
        data.detectedLanguage,
        data.languageProbability
      ).language;

      if (fromHandsFree && screenVoiceHandler()) {
        if (hasEmergencySignal(transcript)) {
          screenVoiceHandler()?.cancel();
          setActiveTab("voice");
          return await askQuestion(transcript, undefined, {
            fromHandsFree: true,
            replyLanguage,
            sttDoneAt,
          });
        }
        const handler = screenVoiceHandler();
        if (handler) {
          return await handler.onTranscript(transcript, replyLanguage);
        }
      }

      const nextChatLang = computeNextChatLanguage(replyLanguage, languageCode);
      if (nextChatLang !== chatLanguage) {
        setSwitchChipDismissed(false);
      }
      setChatLanguage(nextChatLang);

      if (fromHandsFree) {
        const filtered = filterHandsFreeTranscript(transcript);
        if (!filtered.accepted) {
          setVoiceState("idle");
          return { ok: false, filterRejected: true };
        }
        const cleanedReplyLang = resolveReplyLanguage(
          filtered.cleaned,
          data.detectedLanguage,
          data.languageProbability
        ).language;
        const cleanedChatLang = computeNextChatLanguage(
          cleanedReplyLang,
          languageCode
        );
        if (cleanedChatLang !== chatLanguage) {
          setSwitchChipDismissed(false);
        }
        setChatLanguage(cleanedChatLang);
        return await askQuestion(filtered.cleaned, undefined, {
          fromHandsFree: true,
          replyLanguage: cleanedReplyLang,
          sttDoneAt,
        });
      }

      return await askQuestion(transcript, undefined, {
        fromHandsFree,
        replyLanguage,
        sttDoneAt,
      });
    } catch {
      setVoiceState("idle");
      if (!fromHandsFree) {
        setErrorMsg("Could not send audio for transcription. Try again.");
      }
      resumeManualIfNeeded();
      return { ok: false };
    }
  };

  const shouldReduceMotion = useReducedMotion();

  const playWakeDing = () => {
    if (!settings.voiceReplies || shouldReduceMotion || typeof window === "undefined") {
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = 880;
      gain.gain.value = 0.08;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.09);
      setTimeout(() => {
        void ctx.close().catch(() => {});
      }, 200);
    } catch {
      // ignore Web Audio errors
    }
  };

  const handsFree = useHandsFree({
    languageCode,
    deviceId: selectedMicId,
    wakeEngineTier: wakeEngineTier ?? "speech-recognition",
    picovoiceAccessKey: process.env.NEXT_PUBLIC_PICOVOICE_ACCESS_KEY,
    sendAudio: (wavBlob) => processSarvamAudio(wavBlob, true),
    sendTextQuestion: async (transcript) => {
      if (screenVoiceHandler()) {
        const replyLanguage = resolveReplyLanguage(
          transcript,
          null,
          null
        ).language;
        if (hasEmergencySignal(transcript)) {
          screenVoiceHandler()?.cancel();
          setActiveTab("voice");
          return await askQuestion(transcript, undefined, {
            fromHandsFree: true,
            replyLanguage,
          });
        }
        const handler = screenVoiceHandler();
        if (handler) {
          return await handler.onTranscript(transcript, replyLanguage);
        }
      }

      const filtered = filterHandsFreeTranscript(transcript);
      if (!filtered.accepted) {
        return { ok: false, filterRejected: true };
      }
      const replyLanguage = resolveReplyLanguage(
        filtered.cleaned,
        null,
        null
      ).language;
      const nextChatLang = computeNextChatLanguage(replyLanguage, languageCode);
      if (nextChatLang !== chatLanguage) {
        setSwitchChipDismissed(false);
      }
      setChatLanguage(nextChatLang);
      return await askQuestion(filtered.cleaned, undefined, {
        fromHandsFree: true,
        replyLanguage,
      });
    },
    speakReply: (reply, replyLanguage) => handleSpeak(reply, replyLanguage),
    onWakeDing: playWakeDing,
    onWakePrompt: async () => {
      return screenVoiceHandler()?.onWake() ?? null;
    },
  });

  useEffect(() => {
    activeTabRef.current = activeTab;
    caseVoiceHandlerRef.current?.cancel();
    cyberVoiceHandlerRef.current?.cancel();
    stopSpeaking();
    void handsFree.cancelActiveTurnToWaiting();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  const enableHandsFree = () => {
    setHandsFreeConsentAccepted(true);
    updateSettings({ handsFreeConsentGiven: true, handsFreeDefault: true });
    setShowHandsFreeConsent(false);
    setAwaitingFirstGesture(false);
    setErrorMsg(null);
    setDeviceNotice(null);
    handsFree.turnOn();
    void refreshAudioDevices(false);
  };

  useEffect(() => {
    if (!settingsLoaded || wakeEngineTier === null || startupCheckedRef.current) {
      return;
    }
    startupCheckedRef.current = true;

    const runStartup = async () => {
      let micPermission: "granted" | "denied" | "prompt" | "unknown" =
        "unknown";
      try {
        if (
          typeof navigator !== "undefined" &&
          navigator.permissions &&
          typeof navigator.permissions.query === "function"
        ) {
          const status = await navigator.permissions.query({
            name: "microphone" as PermissionName,
          });
          micPermission = status.state;
        }
      } catch {
        // ignore if permissions.query is unsupported
      }

      const action = resolveHandsFreeStartupAction({
        supported: wakeEngineTier !== "none" && isSecureContextOk,
        handsFreeDefault: settings.handsFreeDefault,
        handsFreeConsentGiven: settings.handsFreeConsentGiven,
        micPermission,
      });

      if (
        action === "auto-arm" ||
        (settings.handsFreeDefault &&
          wakeEngineTier !== "none" &&
          isSecureContextOk &&
          micPermission === "granted")
      ) {
        enableHandsFree();
      } else if (
        action === "wait-for-gesture" ||
        action === "wait-for-gesture-with-consent"
      ) {
        setAwaitingFirstGesture(true);
      }
    };

    void runStartup();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsLoaded, wakeEngineTier, isSecureContextOk]);

  useEffect(() => {
    if (!awaitingFirstGesture) return;

    const onFirstGesture = (e: Event) => {
      unlockAudioPlayback();
      setAwaitingFirstGesture(false);
      // A tap on a Hands-free switch toggles it itself. Arming here as well
      // made that same tap's click turn hands-free straight back off.
      const target = e.target as Element | null;
      if (target?.closest?.("[data-kyr-hf-toggle]")) return;
      if (settings.handsFreeDefault) {
        enableHandsFree();
      }
    };

    window.addEventListener("pointerdown", onFirstGesture, { once: true });
    window.addEventListener("keydown", onFirstGesture, { once: true });
    return () => {
      window.removeEventListener("pointerdown", onFirstGesture);
      window.removeEventListener("keydown", onFirstGesture);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [awaitingFirstGesture, settings.handsFreeDefault]);

  const handleSelectMic = (nextId: string) => {
    setDeviceNotice(null);
    setMicTestMessage(null);
    if (!nextId) {
      manualOverrideRef.current = null;
      setManualMicOverrideId(null);
      void refreshAudioDevices(true);
      return;
    }
    manualOverrideRef.current = nextId;
    setManualMicOverrideId(nextId);
    selectedMicIdRef.current = nextId;
    setSelectedMicId(nextId);
    if (handsFree.snapshot.enabled) {
      const chosen = scoredCandidates.find((c) => c.deviceId === nextId);
      void handsFree.restartForDeviceChange(
        chosen ? `Microphone changed: ${chosen.label}` : undefined
      );
    }
  };

  const handleRunMicTest = async () => {
    if (micTestRunning) return;
    setMicTestRunning(true);
    setMicTestMessage(null);
    setMicTestVolume(0);
    try {
      if (handsFree.snapshot.enabled) {
        await handsFree.pauseForManualMic();
      }
      const res = await runMicrophoneTest(
        selectedMicId,
        (rms) => setMicTestVolume(rms),
        5000
      );
      setMicTestMessage(res.message);
      await refreshAudioDevices();
    } catch {
      setMicTestMessage("Could not access microphone");
    } finally {
      setMicTestRunning(false);
      setMicTestVolume(0);
      if (handsFree.snapshot.enabled) {
        handsFree.resumeAfterManualMic();
      }
    }
  };

  const handleHandsFreeToggle = () => {
    unlockAudioPlayback();
    setAwaitingFirstGesture(false);
    if (!isSecureContextOk) {
      setErrorMsg("Microphone needs a secure connection (HTTPS)");
      return;
    }
    if (handsFree.snapshot.enabled) {
      void handsFree.turnOff();
      return;
    }
    if (!settings.handsFreeConsentGiven && !handsFreeConsentAccepted) {
      setShowHandsFreeConsent(true);
      return;
    }
    enableHandsFree();
  };

  const stopEditVoice = async () => {
    const stopFn = editingStopRef.current;
    editingStopRef.current = null;
    if (stopFn) {
      await stopFn();
    } else {
      setEditingListening(false);
    }
  };

  const handleEditVoiceToggle = async () => {
    if (editingListening) {
      await stopEditVoice();
      return;
    }

    unlockAudioPlayback();
    setErrorMsg(null);
    if (!isSecureContextOk) {
      setErrorMsg("Microphone needs a secure connection (HTTPS)");
      return;
    }

    setEditingListening(true);
    let pausedHandsFree = false;
    if (handsFree.snapshot.enabled) {
      pausedHandsFree = true;
      await handsFree.pauseForManualMic();
    }

    const cleanup = () => {
      setEditingListening(false);
      editingStopRef.current = null;
      if (pausedHandsFree) {
        pausedHandsFree = false;
        handsFree.resumeAfterManualMic();
      }
    };

    const transcribeBlob = async (blob: Blob) => {
      try {
        const formData = new FormData();
        formData.append("file", blob, "edit.wav");
        formData.append("language_code", languageCode);
        const res = await fetch("/api/stt", { method: "POST", body: formData });
        const data = (await res.json()) as { transcript?: string };
        const text = (data.transcript || "").trim();
        if (res.ok && text) {
          setEditingText(text);
        }
      } catch {
        // keep existing edit text if transcription fails
      } finally {
        cleanup();
      }
    };

    if (sttConfigured && !forceBrowserVoice) {
      try {
        const handle = await startWavRecording(async (blob) => {
          editingStopRef.current = null;
          await transcribeBlob(blob);
        });
        editingStopRef.current = async () => {
          const blob = await handle.stop();
          await transcribeBlob(blob);
        };
      } catch {
        cleanup();
      }
      return;
    }

    if (isWebSpeechSupported()) {
      const handle = startBrowserSpeechRecognition(
        languageCode,
        (transcript) => {
          const text = (transcript || "").trim();
          if (text) {
            setEditingText(text);
          }
          cleanup();
        },
        () => cleanup()
      );
      editingStopRef.current = async () => {
        handle?.stop();
        cleanup();
      };
      return;
    }

    cleanup();
  };

  const handleMicToggle = async () => {
    unlockAudioPlayback();
    setErrorMsg(null);

    if (!isSecureContextOk) {
      setErrorMsg("Microphone needs a secure connection (HTTPS)");
      return;
    }

    if (
      handsFree.snapshot.state === "RECORDING" ||
      handsFree.snapshot.state === "FOLLOW_UP"
    ) {
      await handsFree.stopRecording();
      return;
    }

    if (voiceState === "speaking" || handsFree.snapshot.state === "SPEAKING") {
      handleStopSpeaking();
      if (manualModeActiveRef.current) {
        manualModeActiveRef.current = false;
        handsFree.resumeAfterManualMic();
      }
      return;
    }

    if (voiceState === "listening") {
      if (wavRecorderRef.current) {
        const handle = wavRecorderRef.current;
        wavRecorderRef.current = null;
        const blob = await handle.stop();
        await processSarvamAudio(blob, false);
      } else if (browserSpeechRef.current) {
        browserSpeechRef.current.stop();
        browserSpeechRef.current = null;
        setVoiceState("idle");
        if (manualModeActiveRef.current) {
          manualModeActiveRef.current = false;
          handsFree.resumeAfterManualMic();
        }
      }
      return;
    }

    if (voiceState === "thinking") return;

    if (handsFree.snapshot.enabled) {
      manualModeActiveRef.current = true;
      await handsFree.pauseForManualMic();
    }
    stopSpeaking();
    setSecondsElapsed(0);
    setVoiceState("listening");

    if (sttConfigured && !forceBrowserVoice) {
      try {
        const handle = await startWavRecording(
          (autoStoppedBlob) => {
            wavRecorderRef.current = null;
            void processSarvamAudio(autoStoppedBlob, false, true);
          },
          (sec) => setSecondsElapsed(sec),
          undefined,
          selectedMicIdRef.current,
          (fallbackMsg) => showToast(fallbackMsg)
        );
        wavRecorderRef.current = handle;
        void refreshAudioDevices(false);
      } catch {
        setVoiceState("idle");
        setErrorMsg(
          "Microphone permission was denied. Allow access in browser settings or type your question below."
        );
        if (manualModeActiveRef.current) {
          manualModeActiveRef.current = false;
          handsFree.resumeAfterManualMic();
        }
      }
    } else if (isWebSpeechSupported()) {
      const handle = startBrowserSpeechRecognition(
        languageCode,
        (transcript) => {
          browserSpeechRef.current = null;
          if (!transcript) {
            setVoiceState("idle");
            setErrorMsg("No speech detected. Try speaking again or type below.");
            if (manualModeActiveRef.current) {
              manualModeActiveRef.current = false;
              handsFree.resumeAfterManualMic();
            }
            return;
          }
          void askQuestion(transcript);
        },
        (msg) => {
          browserSpeechRef.current = null;
          setVoiceState("idle");
          setErrorMsg(msg);
          if (manualModeActiveRef.current) {
            manualModeActiveRef.current = false;
            handsFree.resumeAfterManualMic();
          }
        }
      );
      browserSpeechRef.current = handle;
    } else {
      setVoiceState("idle");
      setErrorMsg(
        "Voice recognition is not supported in this browser. Type your question below."
      );
    }
  };

  const executeClearData = () => {
    setRecordsClearSignal((n) => n + 1);
    void handsFree.turnOff();
    stopSpeaking();
    if (wavRecorderRef.current) {
      void wavRecorderRef.current.stop();
      wavRecorderRef.current = null;
    }
    if (browserSpeechRef.current) {
      browserSpeechRef.current.stop();
      browserSpeechRef.current = null;
    }
    setMessages([]);
    setSessionChats([]);
    setActiveChatId(null);
    setLoadedCase(null);
    setHiddenCaseContext(null);
    setCaseDetailCache({});
    setCaseDetailCount(0);
    setCaseCardLoadingId(null);
    setCaseCardExpanded(false);
    setChatLanguage(null);
    setSwitchChipDismissed(false);
    setDisableCaseCopySummary(false);
    setHideCaseNames(false);
    setTextInput("");
    setErrorMsg(null);
    setServiceDownNotice(null);
    setLastFailedQuestion(null);
    setVoiceState("idle");
    setConfirmClear(false);
    setDrawerOpen(false);
    showToast("Session data cleared");
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      showToast("Copied");
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const prefersReducedMotion = useReducedMotion();
  const voiceUiState = deriveVoiceUiState(voiceState, handsFree.snapshot.state);
  const isHandsFreeRecording =
    handsFree.snapshot.state === "RECORDING" ||
    handsFree.snapshot.state === "FOLLOW_UP";
  const activeSecondsElapsed = isHandsFreeRecording
    ? handsFree.snapshot.secondsElapsed
    : secondsElapsed;

  const voiceStatusLabel = () => {
    switch (voiceUiState) {
      case "listening":
        return (sttConfigured && !forceBrowserVoice) ||
          isHandsFreeRecording
          ? MAX_RECORDING_SECONDS > 0
            ? t("chat.statusListeningTimed", {
                seconds: activeSecondsElapsed,
                max: MAX_RECORDING_SECONDS,
              })
            : t("chat.statusListening", { seconds: activeSecondsElapsed })
          : t("chat.stopListening");
      case "thinking":
        return t("chat.thinking");
      case "speaking":
        return t("chat.speakingHint");
      default:
        return "";
    }
  };

  const renderWaveformBars = (heights: number[], keyPrefix: string) => {
    const isActive =
      voiceUiState === "listening" || voiceUiState === "speaking";
    const useLiveVol =
      voiceUiState === "listening" &&
      isHandsFreeRecording &&
      !prefersReducedMotion;
    const liveGain = Math.min(
      1,
      0.28 + handsFree.snapshot.debug.volumeLevel * 12
    );

    return (
      <div
        className={`hidden items-center gap-1 min-[360px]:flex sm:gap-1.5 ${
          isActive ? "visible" : "invisible"
        }`}
        aria-hidden="true"
      >
        {heights.map((h, i) => {
          const barVariation = 0.85 + ((i % 3) * 0.1);
          const dynamicHeight = useLiveVol
            ? Math.max(8, Math.round(h * liveGain * barVariation))
            : h;
          return (
            <span
              key={`${keyPrefix}-${i}`}
              style={{
                width: 4,
                height: `${dynamicHeight}px`,
                animationDelay: `${i * 90}ms`,
                backgroundColor:
                  voiceUiState === "listening"
                    ? "#B42318"
                    : voiceUiState === "speaking"
                    ? "#1F3A8A"
                    : "#B9C9F0",
              }}
              className={`rounded-full transition-[height,background-color] duration-75 ${
                i === 0 || i === heights.length - 1 ? "hidden md:inline-block" : ""
              } ${
                isActive && !useLiveVol
                  ? "kyr-wave-bar"
                  : !isActive
                  ? "kyr-wave-idle"
                  : ""
              }`}
            />
          );
        })}
      </div>
    );
  };

  const renderHandsFreeStatusContent = (defaultIdleText: string) => {
    const hf = handsFree.snapshot;
    if (voiceUiState !== "idle") {
      return <span>{voiceStatusLabel()}</span>;
    }
    const lowerStatus = (hf.statusMessage || "").toLowerCase();
    if (
      hf.pauseReason === "mic-blocked" ||
      lowerStatus.includes("microphone permission") ||
      lowerStatus.includes("microphone is blocked")
    ) {
      return <span className="font-semibold">{defaultIdleText}</span>;
    }
    if (hf.state === "PAUSED") {
      return (
        <>
          <span>{hf.statusMessage || "Hands-free paused"}</span>
          {hf.permissionHint && (
            <span className="text-caption text-primary underline">
              {hf.permissionHint}
            </span>
          )}
          <button
            type="button"
            onClick={() => void handsFree.resume()}
            className="rounded-full bg-primary px-2.5 py-0.5 text-caption font-semibold text-white hover:bg-primary-hover"
          >
            {hf.pauseReason === "network" ? t("chat.retry") : t("chat.resume")}
          </button>
        </>
      );
    }
    if (hf.statusMessage) {
      const localizedMsg =
        hf.statusMessage === "Waiting for 'Hey Kural'" ||
        hf.statusMessage === "Say 'Hey Kural' to start"
          ? ui.sayWakePhrase
          : hf.statusMessage === "Heard 'Hey Kural'"
          ? ui.heardWakePhrase
          : hf.statusMessage ===
            "I did not hear a question. Say 'Hey Kural' and ask again." ||
            hf.statusMessage ===
              "I did not hear anything. Say Hey Kural to try again."
          ? ui.didNotHearWake
          : hf.statusMessage;
      return (
        <>
          <span>{localizedMsg}</span>
          {hf.permissionHint && (
            <span className="text-caption text-primary underline">
              {hf.permissionHint}
            </span>
          )}
        </>
      );
    }
    if (hf.enabled && hf.state === "WAITING_FOR_WAKE") {
      return <span className="font-semibold">{ui.sayWakePhrase}</span>;
    }
    if (awaitingFirstGesture && settings.handsFreeDefault) {
      return <span className="font-semibold">{ui.tapAnywhereToStart}</span>;
    }
    return <span className="font-semibold">{defaultIdleText}</span>;
  };

  const pageTitle =
    activeTab === "case"
      ? ui.caseStatus
      : activeTab === "records"
      ? ui.checkMyRecords
      : activeTab === "cyber"
      ? t("cyber.navLabel")
      : activeTab === "lawyer"
      ? t("lawyer.navLabel")
      : activeTab === "help"
      ? ui.help
      : activeTab === "privacy"
      ? ui.privacyAbout
      : activeTab === "settings"
      ? ui.settings
      : ui.topics[activeTopic];

  // Single active row key across the entire sidebar
  const activeKey =
    activeTab === "case"
      ? "case_status"
      : activeTab === "records"
      ? "records"
      : activeTab === "cyber"
      ? "cyber"
      : activeTab === "lawyer"
      ? "lawyer"
      : activeTab === "help"
      ? "help"
      : activeTab === "privacy"
      ? "privacy"
      : activeTab === "settings"
      ? "settings"
      : activeChatId
      ? `recent:${activeChatId}`
      : "new_chat";

  const renderSidebarContent = (isDrawer: boolean, collapsedRail: boolean) => {
    const rowBase =
      "flex max-lg:min-h-[44px] lg:min-h-[44px] w-full items-center gap-2 rounded-lg px-3 text-left text-body-sm whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";
    const rowActive =
      "border-l-[3px] border-l-primary bg-primary-soft pl-[9px] font-semibold text-primary";
    const rowIdle =
      "font-medium text-ink hover:bg-line/50 active:bg-line";

    if (collapsedRail && !isDrawer) {
      return (
        <div className="flex h-full flex-col items-center justify-between py-2">
          <div className="flex flex-col items-center gap-1">
            <div className="flex h-[48px] items-center justify-center">
              <button
                type="button"
                onClick={() => setSidebarExpanded(true)}
                aria-label={t("nav.expandSidebar")}
                title={t("nav.expandSidebar")}
                className="flex h-11 w-11 items-center justify-center rounded-lg text-muted transition-colors duration-150 hover:bg-line/50 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <ChevronRight className="h-5 w-5" strokeWidth={1.75} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => startNewChat(activeTopic)}
              aria-label={`KYR — ${ui.newChat}`}
              title={ui.newChat}
              aria-current={activeKey === "new_chat" ? "page" : undefined}
              className={`flex h-11 w-11 items-center justify-center rounded-lg transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                activeKey === "new_chat"
                  ? "bg-primary-soft text-primary"
                  : "text-ink hover:bg-line/50"
              }`}
            >
              <Plus className="h-5 w-5" strokeWidth={1.75} />
            </button>

            <button
              type="button"
              aria-label={ui.caseStatus}
              title={ui.caseStatus}
              aria-current={activeKey === "case_status" ? "page" : undefined}
              onClick={() => setActiveTab("case")}
              className={`flex h-11 w-11 items-center justify-center rounded-lg transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                activeKey === "case_status"
                  ? "bg-primary-soft text-primary"
                  : "text-muted hover:bg-line/50 hover:text-ink"
              }`}
            >
              <FileSearch className="h-5 w-5" strokeWidth={1.75} />
            </button>

            <button
              type="button"
              aria-label={ui.checkMyRecords}
              title={ui.checkMyRecords}
              aria-current={activeKey === "records" ? "page" : undefined}
              onClick={() => setActiveTab("records")}
              className={`flex h-11 w-11 items-center justify-center rounded-lg transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                activeKey === "records"
                  ? "bg-primary-soft text-primary"
                  : "text-muted hover:bg-line/50 hover:text-ink"
              }`}
            >
              <SearchCheck className="h-5 w-5" strokeWidth={1.75} />
            </button>

            <button
              type="button"
              aria-label={t("cyber.navLabel")}
              title={t("cyber.navLabel")}
              aria-current={activeKey === "cyber" ? "page" : undefined}
              onClick={() => setActiveTab("cyber")}
              className={`flex h-11 w-11 items-center justify-center rounded-lg transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                activeKey === "cyber"
                  ? "bg-primary-soft text-primary"
                  : "text-muted hover:bg-line/50 hover:text-ink"
              }`}
            >
              <ShieldAlert className="h-5 w-5" strokeWidth={1.75} />
            </button>

            <button
              type="button"
              aria-label={t("lawyer.navLabel")}
              title={t("lawyer.navLabel")}
              aria-current={activeKey === "lawyer" ? "page" : undefined}
              onClick={() => setActiveTab("lawyer")}
              className={`flex h-11 w-11 items-center justify-center rounded-lg transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                activeKey === "lawyer"
                  ? "bg-primary-soft text-primary"
                  : "text-muted hover:bg-line/50 hover:text-ink"
              }`}
            >
              <Scale className="h-5 w-5" strokeWidth={1.75} />
            </button>

            <button
              type="button"
              aria-label={ui.help}
              title={ui.help}
              aria-current={activeKey === "help" ? "page" : undefined}
              onClick={() => setActiveTab("help")}
              className={`flex h-11 w-11 items-center justify-center rounded-lg transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                activeKey === "help"
                  ? "bg-primary-soft text-primary"
                  : "text-muted hover:bg-line/50 hover:text-ink"
              }`}
            >
              <HelpCircle className="h-5 w-5" strokeWidth={1.75} />
            </button>
          </div>

          <div className="flex w-full flex-col items-center gap-1 border-t border-line p-2">
            <button
              type="button"
              aria-current={activeKey === "settings" ? "page" : undefined}
              onClick={() => setActiveTab("settings")}
              aria-label={ui.settings}
              title={ui.settings}
              className={`flex h-11 w-11 items-center justify-center rounded-lg transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                activeKey === "settings"
                  ? "bg-primary-soft text-primary"
                  : "text-muted hover:bg-line/50 hover:text-ink"
              }`}
            >
              <Settings className="h-5 w-5" strokeWidth={1.75} />
            </button>


            <button
              type="button"
              aria-current={activeKey === "privacy" ? "page" : undefined}
              onClick={() => setActiveTab("privacy")}
              aria-label={ui.privacyAbout}
              title={ui.privacyAbout}
              className={`flex h-11 w-11 items-center justify-center rounded-lg transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                activeKey === "privacy"
                  ? "bg-primary-soft text-primary"
                  : "text-muted hover:bg-line/50 hover:text-ink"
              }`}
            >
              <Info className="h-5 w-5" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="flex h-full flex-col overflow-hidden">
        {/* 1. Header (52px) */}
        <div className="flex h-[52px] shrink-0 items-center justify-between gap-1 px-2">
          <button
            type="button"
            onClick={() => {
              startNewChat(activeTopic);
              if (isDrawer) setDrawerOpen(false);
            }}
            aria-label={`KYR — ${ui.newChat}`}
            className="flex min-h-[44px] flex-1 cursor-pointer items-center gap-2.5 rounded-lg px-2 text-left transition-colors duration-150 hover:bg-line/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <img
              src="/kyr-logo.png"
              alt=""
              width={34}
              height={34}
              style={{ width: 34, height: 34 }}
              className="shrink-0 rounded-lg bg-white object-contain p-0.5 ring-1 ring-slate-900/10"
            />
            <span className="text-body-lg font-bold tracking-tight text-ink">
              KYR
            </span>
          </button>
          {isDrawer ? (
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                menuButtonRef.current?.focus();
              }}
              aria-label={t("nav.closeMenu")}
              className="flex h-11 w-11 items-center justify-center rounded-lg text-muted transition-colors duration-150 hover:bg-line/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <X className="h-5 w-5" strokeWidth={1.75} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSidebarExpanded(false)}
              aria-label={t("nav.collapseSidebar")}
              title={t("nav.collapseSidebar")}
              className="flex h-11 w-11 items-center justify-center rounded-lg text-muted transition-colors duration-150 hover:bg-line/50 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <ChevronLeft className="h-5 w-5" strokeWidth={1.75} />
            </button>
          )}
        </div>

        {/* 2. Primary Nav + 3. Scroll Region */}
        <nav aria-label={t("nav.appName")} className="flex min-h-0 flex-1 flex-col">
          <div className="shrink-0 space-y-0.5 px-2">
            <button
              type="button"
              aria-current={activeKey === "new_chat" ? "page" : undefined}
              onClick={() => startNewChat(activeTopic)}
              className={`${rowBase} ${
                activeKey === "new_chat" ? rowActive : rowIdle
              }`}
            >
              <Plus className="h-5 w-5 shrink-0 text-primary" strokeWidth={1.75} />
              <span className="truncate">{ui.newChat}</span>
            </button>

            <button
              type="button"
              aria-current={activeKey === "case_status" ? "page" : undefined}
              onClick={() => {
                setActiveTab("case");
                setDrawerOpen(false);
              }}
              className={`${rowBase} ${
                activeKey === "case_status" ? rowActive : rowIdle
              }`}
            >
              <FileSearch className="h-5 w-5 shrink-0" strokeWidth={1.75} />
              <span className="truncate">{ui.caseStatus}</span>
            </button>

            <button
              type="button"
              aria-current={activeKey === "records" ? "page" : undefined}
              onClick={() => {
                setActiveTab("records");
                setDrawerOpen(false);
              }}
              className={`${rowBase} ${
                activeKey === "records" ? rowActive : rowIdle
              }`}
            >
              <SearchCheck className="h-5 w-5 shrink-0" strokeWidth={1.75} />
              <span className="truncate">{ui.checkMyRecords}</span>
            </button>

            <button
              type="button"
              aria-current={activeKey === "cyber" ? "page" : undefined}
              onClick={() => {
                setActiveTab("cyber");
                setDrawerOpen(false);
              }}
              className={`${rowBase} ${
                activeKey === "cyber" ? rowActive : rowIdle
              }`}
            >
              <ShieldAlert className="h-5 w-5 shrink-0" strokeWidth={1.75} />
              <span className="truncate">{t("cyber.navLabel")}</span>
            </button>

            <button
              type="button"
              aria-current={activeKey === "lawyer" ? "page" : undefined}
              onClick={() => {
                setActiveTab("lawyer");
                setDrawerOpen(false);
              }}
              className={`${rowBase} ${
                activeKey === "lawyer" ? rowActive : rowIdle
              }`}
            >
              <Scale className="h-5 w-5 shrink-0" strokeWidth={1.75} />
              <span className="truncate">{t("lawyer.navLabel")}</span>
            </button>

            <button
              type="button"
              aria-current={activeKey === "help" ? "page" : undefined}
              onClick={() => {
                setActiveTab("help");
                setDrawerOpen(false);
              }}
              className={`${rowBase} ${
                activeKey === "help" ? rowActive : rowIdle
              }`}
            >
              <HelpCircle className="h-5 w-5 shrink-0" strokeWidth={1.75} />
              <span className="truncate">{ui.help}</span>
            </button>
          </div>

          {/* Scrollable Recent (6px subtle scrollbar) */}
          <div className="kyr-thin-scroll min-h-0 flex-1 overflow-y-auto px-2 pb-2">
            {/* Recent */}
            <div className={sessionChats.length === 0 ? "hidden" : "mt-6"}>
              <p className="px-3 text-caption font-medium text-subtle">
                {ui.recent}
              </p>
              {sessionChats.length === 0 ? null : (
                <div className="mt-0.5 space-y-0.5">
                  {sessionChats.map((chat) => {
                    const active = activeKey === `recent:${chat.id}`;
                    return (
                      <button
                        key={chat.id}
                        type="button"
                        aria-current={active ? "page" : undefined}
                        onClick={() => loadSessionChat(chat)}
                        className={`${rowBase} ${active ? rowActive : rowIdle}`}
                      >
                        <span className="truncate">{chat.title}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </nav>

        {/* 4. Pinned Footer */}
        <div className="mt-auto shrink-0 space-y-0.5 border-t border-line p-2">
          <button
            type="button"
            aria-current={activeKey === "settings" ? "page" : undefined}
            onClick={() => {
              setActiveTab("settings");
              setDrawerOpen(false);
            }}
            className={`${rowBase} ${
              activeKey === "settings" ? rowActive : rowIdle
            }`}
          >
            <Settings className="h-5 w-5 shrink-0" strokeWidth={1.75} />
            <span className="truncate">{ui.settings}</span>
          </button>


          <button
            type="button"
            aria-current={activeKey === "privacy" ? "page" : undefined}
            onClick={() => {
              setActiveTab("privacy");
              setDrawerOpen(false);
            }}
            className={`${rowBase} ${
              activeKey === "privacy" ? rowActive : rowIdle
            }`}
          >
            <Info className="h-5 w-5 shrink-0" strokeWidth={1.75} />
            <span className="truncate">{ui.privacyAbout}</span>
          </button>

          {PUBLIC_DEMO_URL && (
            <a
              href={PUBLIC_DEMO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={`${rowBase} ${rowIdle}`}
            >
              <ExternalLink className="h-5 w-5 shrink-0" strokeWidth={1.75} />
              <span className="truncate">{t("nav.publicDemoLink")}</span>
            </a>
          )}
        </div>
      </div>
    );
  };

  const renderComposerAndNotice = (sticky: boolean) => {
    if (!sticky) {
      return (
        <div className="mx-auto w-full max-w-[560px] pt-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void askQuestion(textInput);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingFile(true);
            }}
            onDragLeave={() => setIsDraggingFile(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingFile(false);
              const dropped = e.dataTransfer.files?.[0] || null;
              handleFileSelected(dropped);
            }}
            className={`rounded-[28px] border bg-surface p-1.5 transition-shadow duration-150 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 ${
              isDraggingFile ? "border-primary ring-2 ring-primary/20" : "border-line-strong"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf,text/plain"
              className="hidden"
              onChange={(e) => {
                handleFileSelected(e.target.files?.[0] || null);
                e.target.value = "";
              }}
            />

            {attachedFile && (
              <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-sidebar px-3 py-2 text-caption text-ink">
                <div className="flex min-w-0 items-center gap-2">
                  <FileText
                    className="h-5 w-5 shrink-0 text-primary"
                    strokeWidth={1.75}
                  />
                  <span className="truncate font-medium">
                    {attachedFile.name}
                  </span>
                  <span className="shrink-0 text-subtle tabular-nums">
                    ({Math.max(1, Math.round(attachedFile.size / 1024))} KB)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setAttachedFile(null)}
                  aria-label={t("chat.removeAttachment")}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-white hover:text-ink"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={voiceState === "thinking"}
                onClick={() => fileInputRef.current?.click()}
                aria-label={t("chat.attachFile")}
                title={t("chat.attachFile")}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-subtle transition-colors duration-150 hover:bg-primary-soft hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
              >
                <Paperclip className="h-5 w-5" strokeWidth={1.75} />
              </button>


              <label htmlFor="kyr-composer" className="sr-only">
                {ui.orTypeQuestion}
              </label>
              <input
                id="kyr-composer"
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                onPaste={(e) => {
                  const files = e.clipboardData?.files;
                  if (files && files.length > 0) {
                    e.preventDefault();
                    handleFileSelected(files[0]);
                    return;
                  }
                  const items = e.clipboardData?.items;
                  if (items) {
                    for (let i = 0; i < items.length; i++) {
                      if (items[i].kind === "file") {
                        const pasted = items[i].getAsFile();
                        if (pasted) {
                          e.preventDefault();
                          handleFileSelected(pasted);
                          return;
                        }
                      }
                    }
                  }
                }}
                placeholder={ui.orTypeQuestion}
                className={`min-h-[44px] min-w-0 flex-1 bg-transparent px-1 py-1.5 text-body text-ink placeholder:text-subtle focus:outline-none ${
                  isIndic ? "indic-reading" : ""
                }`}
              />


              <motion.button
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.95 }}
                type="submit"
                disabled={
                  (!textInput.trim() && !attachedFile) ||
                  voiceState === "thinking"
                }
                aria-label={t("chat.sendMessage")}
                title={t("chat.sendMessage")}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-white transition-colors duration-150 hover:bg-primary-hover disabled:bg-transparent disabled:text-field"
              >
                <Send className="h-4 w-4" strokeWidth={2} />
              </motion.button>
            </div>
          </form>

          <p
            lang={languageCode}
            className={`mt-2.5 text-center text-caption text-muted ${
              isIndic ? "tracking-normal" : ""
            }`}
          >
            {ui.disclaimerPrefix}{" "}
            <a
              href="tel:15100"
              className="-my-3.5 inline-flex min-h-[44px] items-center font-semibold tabular-nums text-primary underline hover:text-primary-hover"
            >
              {ui.freeLegalAid}
            </a>
            .
          </p>
        </div>
      );
    }

    return (
      <div className="sticky bottom-0 z-10 bg-paper/95 pt-2 pb-[max(12px,env(safe-area-inset-bottom))] backdrop-blur-xs">
      {(handsFree.snapshot.enabled ||
        Boolean(handsFree.snapshot.statusMessage)) && (
        <div
          data-testid="hands-free-status-pill"
          aria-live="polite"
          className="mb-2 flex justify-center"
        >
          {(() => {
            const hf = handsFree.snapshot;
            const isWakeHeard = hf.state === "WAKE_HEARD";
            const isListening =
              voiceUiState === "listening" ||
              hf.state === "RECORDING" ||
              hf.state === "FOLLOW_UP";
            const isThinking = hf.state === "SENDING";
            const isSpeaking =
              voiceUiState === "speaking" || hf.state === "SPEAKING";
            const isRetryError = Boolean(
              hf.statusMessage?.includes("did not hear")
            );
            const pillStyle = isWakeHeard
              ? "bg-success-soft text-success ring-success/40"
              : isListening
              ? "bg-danger-soft text-danger ring-danger/25"
              : isRetryError || hf.state === "PAUSED"
              ? "bg-warning-soft text-warning ring-amber-900/20"
              : "bg-white text-ink ring-line-strong";

            return (
              <div
                className={`inline-flex flex-wrap items-center gap-2 rounded-full px-3.5 py-1.5 text-caption font-medium shadow-2xs ring-1 ${pillStyle}`}
              >
                {isWakeHeard ? (
                  <Check className="h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
                ) : isListening ? (
                  <span
                    className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-danger"
                    aria-hidden="true"
                  />
                ) : isThinking ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-primary" aria-hidden="true" />
                ) : isSpeaking ? (
                  <Volume2 className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                ) : isRetryError || hf.state === "PAUSED" ? (
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
                ) : (
                  <Mic className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
                )}
                {isWakeHeard ? (
                  <span>{t("chat.wakeHeard")}</span>
                ) : isListening ? (
                  <span>{t("chat.listeningStatus")}</span>
                ) : isThinking ? (
                  <span>{t("chat.thinking")}</span>
                ) : isSpeaking ? (
                  <span>{t("chat.speakingHint")}</span>
                ) : isRetryError ? (
                  <span>{t("chat.wakeErrorRetry")}</span>
                ) : (
                  renderHandsFreeStatusContent(t("chat.waitingForWake"))
                )}
              </div>
            );
          })()}
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void askQuestion(textInput);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingFile(true);
        }}
        onDragLeave={() => setIsDraggingFile(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingFile(false);
          const dropped = e.dataTransfer.files?.[0] || null;
          handleFileSelected(dropped);
        }}
        className={`rounded-3xl bg-white p-3 shadow-[0_8px_30px_rgb(0,0,0,0.06)] transition-shadow duration-150 focus-within:shadow-[0_12px_36px_rgb(31,58,138,0.1)] focus-within:ring-primary/25 sm:p-4 ${
          isDraggingFile
            ? "ring-2 ring-primary"
            : "ring-1 ring-slate-900/[0.06]"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,application/pdf,text/plain"
          className="hidden"
          onChange={(e) => {
            handleFileSelected(e.target.files?.[0] || null);
            e.target.value = "";
          }}
        />

        {attachedFile && (
          <div className="mb-3 flex items-center justify-between gap-2 rounded-2xl bg-sidebar px-3.5 py-2.5 text-caption text-ink">
            <div className="flex min-w-0 items-center gap-2.5">
              <FileText
                className="h-5 w-5 shrink-0 text-primary"
                strokeWidth={1.75}
              />
              <span className="truncate font-medium">{attachedFile.name}</span>
              <span className="shrink-0 text-subtle tabular-nums">
                ({Math.max(1, Math.round(attachedFile.size / 1024))} KB)
              </span>
            </div>
            <button
              type="button"
              onClick={() => setAttachedFile(null)}
              aria-label={t("chat.removeAttachment")}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-white hover:text-ink"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        )}
        <span aria-live="polite" className="sr-only">
          {speechStoppedAnnouncement}
        </span>

        {serviceDownNotice && (
          <div
            role="status"
            aria-live="polite"
            data-testid="service-down-notice"
            className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-warning-soft px-3.5 py-2 text-caption font-medium text-warning ring-1 ring-amber-900/15"
          >
            <span>{serviceDownNotice.message}</span>
            {serviceDownNotice.retryQuestion && (
              <button
                type="button"
                onClick={() => {
                  const q = serviceDownNotice.retryQuestion!;
                  setServiceDownNotice(null);
                  void askQuestion(q);
                }}
                className="min-h-[44px] rounded-full bg-white px-3 py-1 text-caption font-semibold text-warning ring-1 ring-amber-900/20 hover:bg-warning-line"
              >
                {t("errors.TRY_AGAIN")}
              </button>
            )}
          </div>
        )}

        {voiceState === "listening" && (
          <div
            aria-live="polite"
            className="sticky bottom-0 z-20 mb-3 flex items-center justify-between gap-3 rounded-2xl bg-primary-soft px-3.5 py-2 text-body-sm font-semibold text-primary"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-5 items-center gap-1" aria-hidden="true">
                <span
                  className="kyr-wave-bar h-4 w-1 rounded-full bg-primary"
                  style={{ animationDelay: "0ms" }}
                />
                <span
                  className="kyr-wave-bar h-5 w-1 rounded-full bg-primary"
                  style={{ animationDelay: "150ms" }}
                />
                <span
                  className="kyr-wave-bar h-3 w-1 rounded-full bg-primary"
                  style={{ animationDelay: "300ms" }}
                />
                <span
                  className="kyr-wave-bar h-4 w-1 rounded-full bg-primary"
                  style={{ animationDelay: "450ms" }}
                />
              </div>
              <span>{voiceStatusLabel()}</span>
            </div>

            {voiceUiState === "listening" &&
              (() => {
                const cd = getCountdownState(
                  activeSecondsElapsed,
                  true,
                  MAX_RECORDING_SECONDS,
                );
                if (!cd.showCountdown) return null;
                return (
                  <div className="flex flex-col items-end gap-1">
                    <span
                      aria-live="polite"
                      className="text-caption font-semibold text-danger"
                    >
                      {t("chat.tenSecondsLeft")} ({cd.secondsLeft}s)
                    </span>
                    <div className="h-1.5 w-24 overflow-hidden rounded-full bg-danger-soft">
                      <div
                        className="h-full bg-danger transition-all"
                        style={{ width: `${cd.progressPct}%` }}
                      />
                    </div>
                  </div>
                );
              })()}
          </div>
        )}

        <label htmlFor="kyr-composer" className="sr-only">
          {t("chat.inputPlaceholder")}
        </label>
        <textarea
          ref={textareaRef}
          id="kyr-composer"
          rows={sticky ? 2 : 1}
          value={textInput}
          onChange={(e) => {
            if (
              voiceState === "speaking" ||
              handsFree.snapshot.state === "SPEAKING"
            ) {
              handleStopSpeaking();
            }
            setTextInput(e.target.value);
          }}
          onPaste={(e) => {
            const files = e.clipboardData?.files;
            if (files && files.length > 0) {
              e.preventDefault();
              handleFileSelected(files[0]);
              return;
            }
            const items = e.clipboardData?.items;
            if (items) {
              for (let i = 0; i < items.length; i++) {
                if (items[i].kind === "file") {
                  const pasted = items[i].getAsFile();
                  if (pasted) {
                    e.preventDefault();
                    handleFileSelected(pasted);
                    return;
                  }
                }
              }
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void askQuestion(textInput);
            }
          }}
          placeholder={sticky ? ui.inputPlaceholder : ui.orTypeQuestion}
          className={`max-h-[132px] w-full resize-none overflow-y-auto bg-transparent text-body text-ink placeholder:text-muted focus:outline-none ${
            isIndic ? "indic-reading" : ""
          }`}
        />

        <div className="mt-2.5 flex flex-nowrap items-center justify-between gap-2 pt-1">
          {/* Attach file + Language Selector (inside composer) */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={voiceState === "thinking"}
              onClick={() => fileInputRef.current?.click()}
              aria-label={t("chat.attachFile")}
              title={t("chat.attachFile")}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-paper text-muted ring-1 ring-slate-900/10 transition-colors duration-150 hover:bg-primary-soft hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
            >
              <Paperclip className="h-5 w-5" strokeWidth={1.75} />
            </button>

            <div className="relative inline-flex items-center">
              <span id="composer-language-label" className="sr-only">
                {t("nav.selectLanguage")}
              </span>
              <Select
                id="composer-language-select"
                ariaLabel={t("nav.selectLanguage")}
                ariaLabelledBy="composer-language-label"
                value={languageCode}
                lang={languageCode}
                compactLabel={languageCode.split("-")[0].toUpperCase()}
                icon={<Globe className="h-3.5 w-3.5 text-primary" strokeWidth={1.75} />}
                chevronClassName="h-3.5 w-3.5"
                options={LANGUAGES.map((lang) => ({
                  value: lang.code,
                  label: lang.nativeLabel,
                  hint: lang.label !== lang.nativeLabel ? lang.label : undefined,
                }))}
                onChange={(val) => {
                  const nextLang = val as LanguageCode;
                  setLanguageCode(nextLang);
                  updateSettings({ uiLanguage: nextLang });
                }}
                triggerClassName="min-h-[44px] rounded-full bg-paper py-1 px-2.5 sm:px-3 text-caption sm:text-body-sm font-medium text-ink ring-1 ring-slate-900/10 hover:bg-primary-soft hover:text-primary"
              />
            </div>
          </div>

          <div className="flex shrink-0 flex-nowrap items-center gap-2">
            {sticky && (
              <div className="relative flex items-center justify-center">
                {voiceUiState === "listening" && (
                  <motion.span
                    aria-hidden="true"
                    initial={{ scale: 1, opacity: 0.6 }}
                    animate={{ scale: 1.45, opacity: 0 }}
                    transition={{
                      repeat: Infinity,
                      duration: 1.2,
                      ease: "easeOut",
                    }}
                    className="absolute inset-0 rounded-full bg-danger/25"
                  />
                )}
                <motion.button
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.95 }}
                  type="button"
                  onClick={() => void handleMicToggle()}
                  disabled={voiceUiState === "thinking"}
                  aria-label={
                    voiceUiState === "listening"
                      ? t("chat.listeningStatus")
                      : voiceUiState === "speaking"
                      ? t("chat.stopSpeaking")
                      : handsFree.snapshot.state === "WAKE_HEARD"
                      ? t("chat.wakeHeard")
                      : handsFree.snapshot.enabled
                      ? t("chat.waitingForWake")
                      : t("chat.startVoice")
                  }
                  title={
                    voiceUiState === "listening"
                      ? t("chat.stopListening")
                      : voiceUiState === "speaking"
                      ? t("chat.stopSpeaking")
                      : ui.tapToSpeak
                  }
                  className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full shadow-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50 ${
                    voiceUiState === "listening" || voiceUiState === "speaking"
                      ? "bg-danger text-white hover:bg-danger-strong"
                      : voiceUiState === "thinking"
                      ? "bg-line text-ink"
                      : "bg-primary text-white hover:bg-primary-hover"
                  }`}
                >
                  {voiceUiState === "listening" || voiceUiState === "speaking" ? (
                    <Square className="h-4 w-4 fill-current" strokeWidth={1.75} />
                  ) : voiceUiState === "thinking" ? (
                    <Loader2 className="h-5 w-5 animate-spin" strokeWidth={1.75} />
                  ) : (
                    <Mic className="h-5 w-5" strokeWidth={1.75} />
                  )}
                  {handsFree.snapshot.enabled &&
                    voiceUiState !== "thinking" &&
                    voiceUiState !== "speaking" && (
                      <span
                        aria-hidden="true"
                        className={`absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-white ${
                          handsFree.snapshot.state === "WAKE_HEARD"
                            ? "bg-success"
                            : voiceUiState === "listening" ||
                              handsFree.snapshot.state === "RECORDING"
                            ? "bg-danger"
                            : "bg-slate-400"
                        }`}
                      />
                    )}
                </motion.button>
              </div>
            )}

            <motion.button
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.95 }}
              type="submit"
              disabled={
                (!textInput.trim() && !attachedFile) ||
                voiceState === "thinking"
              }
              aria-label={t("chat.sendMessage")}
              title={t("chat.sendMessage")}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-white shadow-sm transition-colors duration-150 hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:bg-primary-soft disabled:text-primary/50 disabled:shadow-none"
            >
              <Send className="h-4 w-4" strokeWidth={2} />
            </motion.button>
          </div>
        </div>
      </form>

      <p
        lang={languageCode}
        className={`mt-2.5 text-center text-caption text-muted max-md:text-caption ${
          isIndic ? "tracking-normal" : ""
        }`}
      >
        {ui.disclaimerPrefix}{" "}
        <a
          href="tel:15100"
          className="-my-3.5 inline-flex min-h-[44px] items-center font-semibold tabular-nums text-primary underline hover:text-primary-hover"
        >
          {ui.freeLegalAid}
        </a>
        .
      </p>
    </div>
    );
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="kyr-shell-height flex bg-paper text-ink">
        {/* Flush Full-Height Sticky Desktop Sidebar */}
        <aside
          className={`sticky top-0 hidden h-[100dvh] shrink-0 border-r border-line bg-sidebar transition-[width] duration-150 lg:block ${
            sidebarExpanded ? "w-[260px]" : "w-[56px]"
          }`}
        >
          {renderSidebarContent(false, !sidebarExpanded)}
        </aside>

        {/* Mobile/Tablet Overlay Drawer */}
        {drawerOpen && (
          <div
            className="fixed inset-0 z-40 flex lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label={t("nav.openMenu")}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setDrawerOpen(false);
                menuButtonRef.current?.focus();
              }
            }}
          >
            <div
              className="fixed inset-0 bg-slate-950/30"
              onClick={() => {
                setDrawerOpen(false);
                menuButtonRef.current?.focus();
              }}
            />
            <aside
              onTouchStart={(e) => {
                drawerTouchStartXRef.current = e.touches[0]?.clientX ?? null;
              }}
              onTouchEnd={(e) => {
                const startX = drawerTouchStartXRef.current;
                drawerTouchStartXRef.current = null;
                const endX = e.changedTouches[0]?.clientX;
                if (startX !== null && endX !== undefined && endX - startX < -50) {
                  setDrawerOpen(false);
                  menuButtonRef.current?.focus();
                }
              }}
              className="kyr-safe-top kyr-safe-bottom fixed inset-y-0 left-0 z-50 h-[100dvh] w-[85vw] max-w-[320px] border-r border-line bg-sidebar md:w-[280px] md:max-w-[280px]"
            >
              {renderSidebarContent(true, false)}
            </aside>
          </div>
        )}

        {/* Main Content (single document scroller) */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Bar */}
          <header className="kyr-safe-top kyr-landscape-compact-header sticky top-0 z-20 flex min-h-12 shrink-0 items-center justify-between gap-1 bg-paper/95 px-2 py-1 backdrop-blur-xs sm:gap-2 sm:px-4">
            <div className="flex min-w-0 flex-1 items-center gap-0.5 sm:gap-2">
              <button
                ref={menuButtonRef}
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label={t("nav.openMenu")}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-ink transition-colors duration-150 hover:bg-line/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:hidden"
              >
                <Menu className="h-5 w-5" strokeWidth={1.75} />
              </button>

              {activeTab === "voice" ? (
                activeTopic === "records" &&
                (loadedCase ||
                  messages.some((m) => m.kind === "case-card")) ? (
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <button
                      type="button"
                      onClick={handleBackToResults}
                      className="kyr-tap-44 inline-flex h-11 shrink-0 items-center gap-1 rounded-full bg-primary-soft px-3 text-caption font-semibold text-primary transition-colors hover:bg-primary-soft-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary min-h-[44px]"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {(
                          RECORDS_PAGE_COPY[languageCode] ??
                          RECORDS_PAGE_COPY["en-IN"]
                        ).backToResults}
                      </span>
                    </button>
                    <span className="min-w-0 truncate text-body-sm font-semibold text-ink">
                      {messages.some((m) => m.role === "user")
                        ? (
                            RECORDS_PAGE_COPY[languageCode] ??
                            RECORDS_PAGE_COPY["en-IN"]
                          ).caseExplanationTitle
                        : t("chat.caseDetailsTitle")}
                    </span>
                  </div>
                ) : (
                  messages.length > 0 ? (
                    <h1 className="sr-only">{t("meta.title")}</h1>
                  ) : null
                )
              ) : (
                <h1 className="min-w-0 truncate font-sans text-body-sm font-medium text-muted">
                  {pageTitle}
                </h1>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1 py-0.5 sm:gap-2">
              {activeTab !== "help" && (
                <button
                  type="button"
                  onClick={() => setActiveTab("help")}
                  className="kyr-tap-44 inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-danger-soft px-3.5 text-body-sm font-semibold text-danger ring-1 ring-danger/20 transition-colors hover:bg-danger-soft-hover min-h-[44px] gap-1 px-2.5 sm:gap-1.5 sm:px-3 sm:text-caption md:text-caption"
                >
                  <Phone className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span className="whitespace-nowrap sm:hidden">{t("nav.help")}</span>
                  <span className="hidden whitespace-nowrap sm:inline">{t("help.callForHelpBtn")}</span>
                </button>
              )}

                {/* Phone-only More menu button */}
                <button
                  type="button"
                  onClick={() => setMoreMenuOpen((v) => !v)}
                  aria-expanded={moreMenuOpen}
                  aria-label={t("nav.moreOptions")}
                  aria-haspopup="dialog"
                  className="kyr-tap-44 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-muted ring-1 ring-slate-900/10 hover:bg-sidebar focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary md:hidden"
                >
                  <MoreVertical className="h-4 w-4" strokeWidth={1.75} />
                </button>

                <div className="hidden items-center gap-2 md:flex">
                  {activeTopic === "records" &&
                    (loadedCase ||
                      messages.some((m) => m.kind === "case-card")) && (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={hideCaseNames}
                        onClick={() => setHideCaseNames((v) => !v)}
                        className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-caption font-medium transition-colors duration-150 ${
                          hideCaseNames
                            ? "bg-primary text-white"
                            : "bg-white text-muted ring-1 ring-slate-900/10 hover:bg-sidebar hover:text-ink"
                        }`}
                      >
                        {hideCaseNames ? (
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {hideCaseNames ? t("records.namesHidden") : t("records.hideNames")}
                        </span>
                      </button>
                    )}
                </div>


              </div>
          </header>

          {/* Workspace */}
          <div className="flex min-w-0 flex-1 flex-col px-4 sm:px-6">
            <main
              className={`mx-auto flex w-full min-w-0 flex-1 flex-col ${
                activeTab === "voice" ? "max-w-[720px]" : "max-w-[1040px]"
              }`}
            >
              {activeTab === "voice" && (
                <>
                  {messages.length === 0 ? (
                    <div className="flex flex-1 flex-col justify-between pb-6 pt-2">
                      <div className="space-y-4">
                        {loadedCase && (
                          <div className="flex items-center justify-between gap-2 rounded-2xl bg-white px-4 py-3 text-body-sm shadow-[0_2px_12px_rgb(0,0,0,0.03)] ring-1 ring-slate-900/[0.05]">
                            <div className="min-w-0">
                              <span className="font-semibold tabular-nums text-primary">
                                {loadedCase.cnr}
                              </span>{" "}
                              <span className="text-muted">
                                — {loadedCase.stage}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setLoadedCase(null)}
                              aria-label={t("chat.removeLoadedCase")}
                              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-sunken"
                            >
                              <X className="h-5 w-5" strokeWidth={1.75} />
                            </button>
                          </div>
                        )}

                        {voiceFallbackNote && (
                          <div
                            role="status"
                            className="rounded-2xl bg-warning-soft px-4 py-3 text-body-sm font-medium text-warning ring-1 ring-amber-900/10"
                          >
                            {voiceFallbackNote}
                          </div>
                        )}

                        {errorMsg && (
                          <div
                            role="alert"
                            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-danger-soft p-4 text-body-sm font-medium text-danger ring-1 ring-red-900/10"
                          >
                            <span className="min-w-0 flex-1">{errorMsg}</span>
                            {lastFailedQuestion && (
                              <button
                                type="button"
                                onClick={() =>
                                  void askQuestion(lastFailedQuestion)
                                }
                                className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 text-caption font-semibold text-danger shadow-xs ring-1 ring-red-900/15 hover:bg-danger-soft md:min-h-[44px]"
                              >
                                <RefreshCw
                                  className="h-4 w-4"
                                  strokeWidth={1.75}
                                />
                                <span>{t("chat.retry")}</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Center Voice-First Hero */}
                      <motion.div
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.22 }}
                        className="kyr-landscape-compact-hero my-auto flex flex-col items-center py-4 text-center"
                      >
                        <h1
                          lang={languageCode}
                          className="max-w-full px-1 text-title-lg font-semibold leading-[1.35] tracking-normal text-ink md:text-display"
                        >
                          {ui.heroTitle}
                        </h1>
                        <p
                          lang={languageCode}
                          className={`mt-1.5 max-w-full px-1 text-body-sm text-subtle ${
                            isIndic ? "tracking-normal" : ""
                          }`}
                        >
                          {ui.heroSubtitle}
                        </p>

                        {/* Central Mic + Symmetrical Waveform Bars */}
                        <div className="kyr-landscape-compact-gap mt-6 flex items-center justify-center gap-5 sm:gap-6">
                          {renderWaveformBars(
                            [12, 22, 34, 48, 34, 22, 12],
                            "wl"
                          )}

                          <div className="relative flex items-center justify-center">
                            {voiceUiState === "listening" && (
                              <motion.span
                                aria-hidden="true"
                                initial={{ scale: 1, opacity: 0.55 }}
                                animate={{ scale: 1.45, opacity: 0 }}
                                transition={{
                                  repeat: Infinity,
                                  duration: 1.25,
                                  ease: "easeOut",
                                }}
                                className="absolute inset-0 rounded-full bg-danger/25"
                              />
                            )}
                            {voiceUiState === "idle" && (
                              <span
                                aria-hidden="true"
                                className="kyr-calm-idle absolute inset-0 rounded-full bg-primary/25"
                              />
                            )}
                            <motion.button
                              whileHover={{ scale: 1.04 }}
                              whileTap={{ scale: 0.96 }}
                              type="button"
                              onClick={() => void handleMicToggle()}
                              disabled={voiceUiState === "thinking"}
                              aria-label={
                                voiceUiState === "listening"
                                  ? t("chat.stopListening")
                                  : voiceUiState === "speaking"
                                  ? t("chat.stopSpeaking")
                                  : ui.tapToSpeak
                              }
                              style={{
                                boxShadow:
                                  voiceUiState === "listening"
                                    ? "0 0 0 12px var(--color-danger-soft), 0 12px 30px rgba(180,35,24,0.28)"
                                    : voiceUiState === "thinking"
                                    ? "0 0 0 12px var(--color-sunken), 0 12px 30px rgba(15,23,42,0.12)"
                                    : "0 0 0 12px var(--color-primary-soft), 0 12px 30px rgba(31,58,138,0.28)",
                              }}
                              className={`kyr-orb-size relative flex items-center justify-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary disabled:opacity-80 ${
                                voiceUiState === "listening"
                                  ? "bg-danger text-white hover:bg-danger-strong"
                                  : voiceUiState === "thinking"
                                  ? "bg-line text-ink"
                                  : "bg-primary text-white hover:bg-primary-hover"
                              }`}
                            >
                              {voiceUiState === "listening" ? (
                                <Square
                                  className="h-7 w-7 fill-current"
                                  strokeWidth={1.75}
                                />
                              ) : voiceUiState === "thinking" ? (
                                <Loader2
                                  className="h-8 w-8 animate-spin"
                                  strokeWidth={1.75}
                                />
                              ) : voiceUiState === "speaking" ? (
                                <Volume2
                                  className="h-8 w-8 animate-pulse"
                                  strokeWidth={1.75}
                                />
                              ) : (
                                <Mic className="h-8 w-8" strokeWidth={1.75} />
                              )}
                            </motion.button>
                          </div>

                          {renderWaveformBars(
                            [12, 22, 34, 48, 34, 22, 12],
                            "wr"
                          )}
                        </div>

                        {/* Status Pill */}
                        <div
                          aria-live="polite"
                          lang={languageCode}
                          className={`kyr-landscape-compact-gap mt-6 inline-flex max-w-full flex-wrap items-center justify-center gap-2 text-body-sm font-medium text-muted ${
                            isIndic ? "tracking-normal" : ""
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${
                              voiceUiState === "listening"
                                ? "animate-pulse bg-danger"
                                : voiceUiState === "thinking"
                                ? "animate-pulse bg-primary"
                                : voiceUiState === "speaking"
                                ? "animate-pulse bg-primary"
                                : handsFree.snapshot.enabled &&
                                  handsFree.snapshot.state ===
                                    "WAITING_FOR_WAKE"
                                ? "animate-pulse bg-success"
                                : "bg-primary"
                            }`}
                          />
                          {renderHandsFreeStatusContent(ui.tapToSpeak)}
                          <span aria-live="polite" className="sr-only">
                            {voiceUiState === "listening"
                              ? t("chat.micStateListening")
                              : t("chat.micStateStopped")}
                          </span>
                        </div>

                        {wakeEngineTier === "none" && (
                          <p className="mt-2 text-center text-caption text-muted md:hidden">
                            {t("chat.handsFreeUnavailableBar")}
                          </p>
                        )}

                        {blockedReplyText && (
                          <button
                            type="button"
                            onClick={() => {
                              unlockAudioPlayback();
                              void handleSpeak(blockedReplyText);
                            }}
                            className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-primary px-4 py-2 text-caption font-semibold text-white shadow-sm hover:bg-primary-hover"
                          >
                            <Volume2 className="h-4 w-4" strokeWidth={1.75} />
                            <span>{t("chat.playReply")}</span>
                          </button>
                        )}

                        {handsFree.snapshot.enabled && (() => {
                          const defaultCand =
                            scoredCandidates.find((c) => c.isSystemDefault) ??
                            scoredCandidates[0] ??
                            null;
                          const selectedCand = selectedMicId
                            ? scoredCandidates.find(
                                (c) => c.deviceId === selectedMicId
                              ) ?? defaultCand
                            : defaultCand;
                          const activeLabel =
                            selectedCand?.label ||
                            audioDevices.find((d) => d.isDefault)?.label ||
                            "System default";
                          const differsFromDefault = Boolean(
                            wakeEngineTier === "speech-recognition" &&
                              selectedCand &&
                              !selectedCand.isSystemDefault &&
                              !defaultNoticeDismissed
                          );
                          const isBt = isBluetoothDeviceLabel(activeLabel);

                          return (
                            <div className="mt-3 w-full max-w-[540px] text-center">
                              {deviceNotice && (
                                <p className="mt-1.5 text-caption text-warning">
                                  {deviceNotice}
                                </p>
                              )}

                              {advancedMicOpen && (
                                <div className="mt-3 rounded-2xl bg-white p-3.5 text-left shadow-2xs ring-1 ring-slate-900/[0.06]">
                                  <div className="flex flex-wrap items-center gap-2">
                                      <label
                                        id="handsfree-mic-label"
                                        htmlFor="handsfree-mic-select"
                                        className="text-caption font-semibold text-muted"
                                      >
                                        {t("settings.micLabel")}
                                      </label>
                                      <Select
                                        id="handsfree-mic-select"
                                        ariaLabel={t("settings.micLabel")}
                                        ariaLabelledBy="handsfree-mic-label"
                                        value={manualMicOverrideId || ""}
                                        chevronClassName="h-3.5 w-3.5"
                                        options={[
                                          { value: "", label: t("results.statusAny") },
                                          ...scoredCandidates.map((c) => ({
                                            value: c.deviceId,
                                            label: `${c.label}${c.isSystemDefault ? " (Default)" : ""}`,
                                          })),
                                        ]}
                                        onChange={(val) => handleSelectMic(val)}
                                        triggerClassName="min-h-[44px] min-w-0 flex-1 rounded-full bg-paper px-3 py-1.5 text-caption font-medium text-ink ring-1 ring-slate-900/10"
                                      />
                                    <button
                                      type="button"
                                      onClick={() => void handleRunMicTest()}
                                      disabled={micTestRunning}
                                      className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-primary-soft px-3 text-caption font-semibold text-primary hover:bg-primary-soft-hover disabled:opacity-60"
                                    >
                                      {micTestRunning
                                        ? t("settings.micTesting")
                                        : t("settings.micTestBtn")}
                                    </button>
                                  </div>

                                  {(micTestRunning || micTestMessage) && (
                                    <div className="mt-2.5 flex items-center gap-3">
                                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-sunken">
                                        <div
                                          className="h-full rounded-full bg-primary transition-[width] duration-75"
                                          style={{
                                            width: `${Math.min(
                                              100,
                                              Math.round(micTestVolume * 800)
                                            )}%`,
                                          }}
                                        />
                                      </div>
                                      {micTestMessage && (
                                        <span className="text-caption font-medium text-ink">
                                          {micTestMessage}
                                        </span>
                                      )}
                                    </div>
                                  )}

                                  {isBt && null}
                                </div>
                              )}
                            </div>
                          );
                        })()}

                        {/* Voice language: what KYR listens for */}
                        <div className="mt-6 flex items-center justify-center gap-2">
                          <span
                            id="hero-language-label"
                            lang={languageCode}
                            className="text-caption text-subtle"
                          >
                            {t("chat.speakingIn")}
                          </span>
                          <Select
                            id="composer-language-select"
                            ariaLabel={t("nav.selectLanguage")}
                            ariaLabelledBy="hero-language-label"
                            value={languageCode}
                            lang={languageCode}
                            chevronClassName="h-4 w-4"
                            options={LANGUAGES.map((lang) => ({
                              value: lang.code,
                              label: lang.nativeLabel,
                              hint: lang.label !== lang.nativeLabel ? lang.label : undefined,
                            }))}
                            onChange={(val) => {
                              const nextLang = val as LanguageCode;
                              setLanguageCode(nextLang);
                              updateSettings({ uiLanguage: nextLang });
                            }}
                            triggerClassName="min-h-[44px] rounded-full px-3 text-body-sm font-semibold text-ink hover:bg-sidebar"
                          />
                        </div>

                        {/* Examples: shows what to say, one tap asks it */}
                        <div className="mt-8 w-full max-w-[560px]">
                          <p lang={languageCode} className="text-caption text-subtle">
                            {t("chat.trySaying")}
                          </p>
                          <ul className="mt-2 flex flex-col items-center gap-1">
                            {[
                              getCatalog(uiLanguage).topicChips.labour[0],
                              getCatalog(uiLanguage).topicChips.consumer[1],
                            ]
                              .filter(Boolean)
                              .map((example) => (
                                <li key={example}>
                                  <button
                                    type="button"
                                    lang={languageCode}
                                    onClick={() => void askQuestion(example)}
                                    className="min-h-[44px] rounded-full px-3 text-body text-ink transition-colors duration-150 hover:bg-surface hover:text-primary"
                                  >
                                    “{example}”
                                  </button>
                                </li>
                              ))}
                          </ul>
                        </div>
                      </motion.div>

                      {renderComposerAndNotice(false)}
                    </div>
                  ) : (
                    /* Active Conversation */
                    <div className="flex flex-1 flex-col justify-between gap-4 pt-2">
                      <div className="space-y-6 pb-24">
                        {loadedCase && (
                          <div className="flex items-center justify-between gap-2 rounded-2xl bg-white px-4 py-3 text-body-sm shadow-[0_2px_12px_rgb(0,0,0,0.03)] ring-1 ring-slate-900/[0.05]">
                            <div className="min-w-0">
                              <span className="font-semibold tabular-nums text-primary">
                                {loadedCase.cnr}
                              </span>{" "}
                              <span className="text-muted">
                                — {loadedCase.stage}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setLoadedCase(null)}
                              aria-label={t("chat.removeLoadedCase")}
                              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-sunken"
                            >
                              <X className="h-5 w-5" strokeWidth={1.75} />
                            </button>
                          </div>
                        )}

                        {voiceFallbackNote && (
                          <div
                            role="status"
                            className="rounded-2xl bg-warning-soft px-4 py-3 text-body-sm font-medium text-warning ring-1 ring-amber-900/10"
                          >
                            {voiceFallbackNote}
                          </div>
                        )}

                        {errorMsg && (
                          <div
                            role="alert"
                            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-danger-soft p-4 text-body-sm font-medium text-danger ring-1 ring-red-900/10"
                          >
                            <span className="min-w-0 flex-1">{errorMsg}</span>
                            {lastFailedQuestion && (
                              <button
                                type="button"
                                onClick={() =>
                                  void askQuestion(lastFailedQuestion)
                                }
                                className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 text-caption font-semibold text-danger shadow-xs ring-1 ring-red-900/15 hover:bg-danger-soft md:min-h-[44px]"
                              >
                                <RefreshCw
                                  className="h-4 w-4"
                                  strokeWidth={1.75}
                                />
                                <span>{t("chat.retry")}</span>
                              </button>
                            )}
                          </div>
                        )}

                        <section
                          aria-live="polite"
                          aria-label={t("a11y.conversationLabel")}
                          className="space-y-6"
                        >
                          {messages.map((msg, msgIndex) => {
                            if (msg.kind === "case-card") {
                              const userTurns = messages.filter(
                                (m) => m.role === "user"
                              ).length;
                              const shouldCollapse =
                                userTurns > 1 && !caseCardExpanded;

                              if (
                                caseCardLoadingId === msg.id ||
                                !msg.caseCard
                              ) {
                                return (
                                  <CaseDetailsCardSkeleton key={msg.id} />
                                );
                              }

                              const hasUserMsg = userTurns > 0;
                              const triggerExplainInSameChat = () => {
                                void askQuestion("Explain this case", messages, {
                                  caseContextOverride: loadedCase,
                                  topicOverride: "records",
                                  caseExplain: true,
                                  hiddenCaseContext,
                                  displayLabel: "Explain this case",
                                });
                              };
                              const recordsCopy =
                                RECORDS_PAGE_COPY[languageCode] ??
                                RECORDS_PAGE_COPY["en-IN"];

                              return (
                                <div key={msg.id} className="space-y-4">
                                  <CaseDetailsCard
                                    caseRecord={msg.caseCard}
                                    languageCode={languageCode}
                                    hideNames={hideCaseNames}
                                    disableCopySummary={disableCaseCopySummary}
                                    collapsed={shouldCollapse}
                                    canToggleCollapse={userTurns > 1}
                                    onToggleCollapse={() =>
                                      setCaseCardExpanded((v) => !v)
                                    }
                                    onListenExplanation={() => {
                                      const exp = messages.find(
                                        (m) =>
                                          m.role === "assistant" &&
                                          m.caseExplain
                                      );
                                      if (exp) {
                                        void handleSpeak(exp.text);
                                      } else {
                                        showToast(
                                          "Click Explain this case first to hear an explanation."
                                        );
                                      }
                                    }}
                                    onCaseUpdated={(updated) => {
                                      const sanitized =
                                        sanitizeCaseForAi(updated);
                                      const hiddenJson =
                                        buildCaseExplainPayloadJson(
                                          updated
                                        ) as unknown as Record<string, unknown>;
                                      setCaseDetailCache((prev) => ({
                                        ...prev,
                                        [updated.cnr]: {
                                          record: updated,
                                          fetchedAt: Date.now(),
                                        },
                                      }));
                                      setLoadedCase(sanitized);
                                      setHiddenCaseContext(hiddenJson);
                                      const nextMsgs = messages.map((m) =>
                                        m.id === msg.id
                                          ? { ...m, caseCard: updated }
                                          : m
                                      );
                                      setMessages(nextMsgs);
                                      if (activeChatId) {
                                        syncSessionChat(
                                          activeChatId,
                                          activeTopic,
                                          nextMsgs,
                                          sanitized,
                                          hiddenJson
                                        );
                                      }
                                    }}
                                    onShowToast={showToast}
                                  />

                                  {!hasUserMsg && (
                                    <div className="space-y-3">
                                      <button
                                        type="button"
                                        disabled={voiceState === "thinking"}
                                        onClick={(e) => {
                                          e.currentTarget.blur();
                                          triggerExplainInSameChat();
                                        }}
                                        className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-primary px-5 text-body-sm font-semibold text-white shadow-sm hover:bg-primary-hover disabled:opacity-50"
                                      >
                                        <MessageSquare
                                          className="h-4 w-4"
                                          aria-hidden="true"
                                        />
                                        <span>{recordsCopy.explainCaseBtn}</span>
                                      </button>

                                      <div className="flex flex-wrap gap-2">
                                        {recordsCopy.caseFollowUpChips
                                          .filter(
                                            (chipText) =>
                                              !messages.some(
                                                (m) =>
                                                  m.role === "user" &&
                                                  m.text.trim() ===
                                                    chipText.trim()
                                              )
                                          )
                                          .map((chipText) => (
                                            <button
                                              key={chipText}
                                              type="button"
                                              disabled={
                                                voiceState === "thinking"
                                              }
                                              onClick={(e) => {
                                                e.currentTarget.blur();
                                                void askQuestion(chipText);
                                              }}
                                              className="inline-flex min-h-[44px] items-center rounded-full bg-white px-3.5 py-1.5 text-left text-caption font-medium text-ink ring-1 ring-slate-900/10 transition-colors hover:bg-primary-soft hover:text-primary disabled:opacity-50 md:min-h-[44px]"
                                            >
                                              {chipText}
                                            </button>
                                          ))}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            }

                            if (msg.role === "user") {
                              const isEditing = editingMessageId === msg.id;

                              if (isEditing) {
                                const submitEdit = () => {
                                  const nextText = editingText.trim();
                                  if (
                                    (!nextText && !attachedFile) ||
                                    voiceState === "thinking"
                                  ) {
                                    return;
                                  }
                                  void stopEditVoice();
                                  const prior = messages.slice(0, msgIndex);
                                  setEditingMessageId(null);
                                  setEditingText("");
                                  void askQuestion(nextText, prior, {
                                    includeAttachment: true,
                                  });
                                };

                                return (
                                  <div
                                    key={msg.id}
                                    className="flex justify-end"
                                  >
                                    <div className="w-full max-w-[95%] rounded-2xl border border-line bg-sunken p-3.5 shadow-[0_2px_12px_rgb(0,0,0,0.04)] sm:max-w-[85%]">
                                      {attachedFile && (
                                        <div className="mb-2.5 flex flex-wrap gap-2">
                                          <div className="relative flex items-center gap-2 rounded-xl border border-line bg-white p-1.5 pr-7 shadow-2xs">
                                            {attachedFile.mimeType.startsWith(
                                              "image/"
                                            ) ? (
                                              <img
                                                src={`data:${attachedFile.mimeType};base64,${attachedFile.dataBase64}`}
                                                alt={attachedFile.name}
                                                className="h-10 w-10 rounded-lg object-cover"
                                              />
                                            ) : (
                                              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-soft text-primary">
                                                <Paperclip
                                                  className="h-4 w-4"
                                                  aria-hidden="true"
                                                />
                                              </div>
                                            )}
                                            <div className="min-w-0 max-w-[180px]">
                                              <p className="truncate text-caption font-medium text-ink">
                                                {attachedFile.name}
                                              </p>
                                              <p className="text-caption text-subtle">
                                                {`${Math.max(
                                                  1,
                                                  Math.round(
                                                    attachedFile.size / 1024
                                                  )
                                                )} KB`}
                                              </p>
                                            </div>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setAttachedFile(null)
                                              }
                                              aria-label={t(
                                                "chat.removeAttachment"
                                              )}
                                              title={t("chat.removeAttachment")}
                                              className="absolute top-1.5 right-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full text-subtle transition-colors hover:bg-sidebar hover:text-ink"
                                            >
                                              <X
                                                className="h-3.5 w-3.5"
                                                aria-hidden="true"
                                              />
                                            </button>
                                          </div>
                                        </div>
                                      )}
                                      <textarea
                                        autoFocus
                                        rows={2}
                                        lang={languageCode}
                                        value={editingText}
                                        onChange={(e) =>
                                          setEditingText(e.target.value)
                                        }
                                        onKeyDown={(e) => {
                                          if (
                                            e.key === "Enter" &&
                                            !e.shiftKey
                                          ) {
                                            e.preventDefault();
                                            submitEdit();
                                          } else if (e.key === "Escape") {
                                            void stopEditVoice();
                                            setEditingMessageId(null);
                                            setEditingText("");
                                          }
                                        }}
                                        aria-label={t("chat.edit")}
                                        className={`w-full resize-none bg-transparent text-body-sm leading-relaxed text-ink focus:outline-none ${
                                          isIndic ? "indic-reading" : ""
                                        }`}
                                      />
                                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2.5">
                                        <div className="flex items-center gap-1">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              void handleEditVoiceToggle()
                                            }
                                            aria-label={
                                              editingListening
                                                ? t("chat.stopRecording")
                                                : t("chat.startVoice")
                                            }
                                            title={
                                              editingListening
                                                ? t("chat.stopRecording")
                                                : t("chat.startVoice")
                                            }
                                            className={`flex h-11 w-11 items-center justify-center rounded-lg transition-colors ${
                                              editingListening
                                                ? "animate-pulse bg-danger-soft text-danger"
                                                : "text-muted hover:bg-line/60 hover:text-ink"
                                            }`}
                                          >
                                            {editingListening ? (
                                              <Square
                                                className="h-3.5 w-3.5 fill-current"
                                                aria-hidden="true"
                                              />
                                            ) : (
                                              <Mic
                                                className="h-4 w-4"
                                                aria-hidden="true"
                                              />
                                            )}
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              fileInputRef.current?.click()
                                            }
                                            aria-label={t("chat.attachFile")}
                                            title={t("chat.attachFile")}
                                            className="flex h-11 w-11 items-center justify-center rounded-lg text-muted transition-colors hover:bg-line/60 hover:text-ink"
                                          >
                                            <Paperclip
                                              className="h-4 w-4"
                                              aria-hidden="true"
                                            />
                                          </button>
                                        </div>
                                        <div className="flex items-center gap-2">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              void stopEditVoice();
                                              setEditingMessageId(null);
                                              setEditingText("");
                                            }}
                                            className="min-h-[44px] rounded-lg border border-line bg-white px-3 py-1.5 text-caption font-medium text-ink transition-colors hover:bg-sidebar"
                                          >
                                            {ui.cancel}
                                          </button>
                                          <button
                                            type="button"
                                            disabled={
                                              (!editingText.trim() &&
                                                !attachedFile) ||
                                              voiceState === "thinking"
                                            }
                                            onClick={submitEdit}
                                            className="min-h-[44px] rounded-lg bg-primary px-3.5 py-1.5 text-caption font-semibold text-white transition-colors hover:bg-primary-hover disabled:bg-line disabled:text-slate-400"
                                          >
                                            {t("chat.save")}
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                );
                              }

                              return (
                                <motion.div
                                  key={msg.id}
                                  initial={{ opacity: 0, y: 6 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  transition={{ duration: 0.16 }}
                                  className="flex w-full justify-end"
                                >
                                  <div className="group ml-auto flex max-w-[85%] flex-col items-end gap-1 md:max-w-[70%]">
                                    <div
                                      lang={languageCode}
                                      className={`kyr-break-anywhere w-full rounded-2xl bg-primary-soft px-4 py-3 text-body text-ink shadow-2xs ${
                                        isIndic ? "indic-reading" : ""
                                      }`}
                                    >
                                      {msg.attachment && (
                                        <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-1 text-caption font-medium text-primary">
                                          <FileText
                                            className="h-3.5 w-3.5 shrink-0"
                                            strokeWidth={1.75}
                                          />
                                          <span className="truncate max-w-[220px]">
                                            {msg.attachment.name}
                                          </span>
                                        </div>
                                      )}
                                      <div>{msg.text}</div>
                                    </div>

                                    <div className="flex items-center justify-end gap-1 opacity-80 transition-opacity duration-150 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleCopy(msg.id, msg.text)
                                        }
                                        aria-label={t("a11y.copyMessage")}
                                        title={t("chat.copy")}
                                        className="flex h-11 w-11 items-center justify-center rounded-lg text-muted transition-colors hover:bg-line/60 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                      >
                                        {copiedId === msg.id ? (
                                          <Check
                                            className="h-3.5 w-3.5 text-primary"
                                            strokeWidth={1.75}
                                          />
                                        ) : (
                                          <Copy
                                            className="h-3.5 w-3.5"
                                            strokeWidth={1.75}
                                          />
                                        )}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={voiceState === "thinking"}
                                        onClick={() => {
                                          setEditingMessageId(msg.id);
                                          setEditingText(msg.text);
                                        }}
                                        aria-label={t("chat.edit")}
                                        title={t("chat.edit")}
                                        className="flex h-11 w-11 items-center justify-center rounded-lg text-muted transition-colors hover:bg-line/60 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-30"
                                      >
                                        <Pencil
                                          className="h-3.5 w-3.5"
                                          strokeWidth={1.75}
                                        />
                                      </button>
                                    </div>
                                  </div>
                                </motion.div>
                              );
                            }

                            const prevUserMsg =
                              msgIndex > 0 ? messages[msgIndex - 1] : null;
                            const isSimpleGreeting =
                              prevUserMsg?.role === "user" &&
                              isGreetingOrUnclear(prevUserMsg.text);
                            const cleanedBody = msg.text.trim();
                            const { rights, steps } = formatAnswerSections(
                              msg.text
                            );

                            return (
                              <React.Fragment key={msg.id}>
                                {msg.emergency && (
                                  <div
                                    role="alert"
                                    aria-live="assertive"
                                    className="rounded-2xl bg-danger-soft p-4 text-body-sm font-semibold text-danger ring-1 ring-red-900/15"
                                  >
                                    <div className="flex items-start gap-2.5">
                                      <ShieldAlert
                                        className="mt-0.5 h-5 w-5 shrink-0"
                                        strokeWidth={1.75}
                                      />
                                      <div className="space-y-1">
                                        <p className="tabular-nums">
                                          {translate(
                                            msg.replyLanguage || uiLanguage,
                                            "chat.immediateDangerNow"
                                          )}{" "}
                                          {EMERGENCY_HELPLINES.map((h) => (
                                            <a
                                              key={h.number}
                                              href={`tel:${h.number}`}
                                              className="mr-2 mt-1.5 inline-flex min-h-[44px] items-center rounded-full bg-white px-3 text-caption font-bold text-danger ring-1 ring-red-900/15 hover:bg-danger-soft"
                                            >
                                              {translate(
                                                msg.replyLanguage || uiLanguage,
                                                h.labelKey
                                              )}{" "}
                                              {h.number}
                                            </a>
                                          ))}
                                        </p>
                                        {msg.selfHarm && (
                                          <p className="text-caption font-medium text-danger-strong">
                                            {translate(
                                              msg.replyLanguage || uiLanguage,
                                              "chat.selfHarmSupport"
                                            )}
                                          </p>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                )}

                                <motion.article
                                  ref={
                                    msgIndex === messages.length - 1
                                      ? latestAssistantRef
                                      : undefined
                                  }
                                  tabIndex={-1}
                                  initial={{ opacity: 0, y: 6 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  transition={{ duration: 0.18 }}
                                  lang={msg.replyLanguage || languageCode}
                                  className={`kyr-break-anywhere space-y-4 text-body-lg text-ink focus:outline-none ${
                                    isIndic ? "indic-reading" : ""
                                  }`}
                                >
                                  <div className="flex flex-wrap items-center gap-2">
                                    {msg.isFallback && (
                                      <span className="inline-block rounded-full bg-warning-soft px-3 py-0.5 text-caption font-semibold text-warning ring-1 ring-amber-900/10">
                                        {t("chat.generalInfoFallback")}
                                      </span>
                                    )}
                                    {msg.replyLanguage && (
                                      <span className="inline-block rounded-full bg-primary-soft px-3 py-0.5 text-caption font-semibold text-primary">
                                        {t("chat.replyingIn", {
                                          language: t(
                                            `chat.langNames.${msg.replyLanguage}`
                                          ),
                                        })}
                                      </span>
                                    )}
                                  </div>

                                  {isSimpleGreeting || msg.caseExplain ? (
                                    <div className="space-y-3">
                                      <div className="space-y-2 leading-relaxed">
                                        {renderFormattedText(cleanedBody)}
                                      </div>
                                      {isSimpleGreeting && (
                                        <p className="text-body-sm text-muted">
                                          {t("chat.freeLegalAidLabel")}
                                        </p>
                                      )}
                                      {msg.caseExplain && (
                                        <div className="pt-1">
                                          <button
                                            type="button"
                                            disabled={voiceState === "thinking"}
                                            onClick={() => {
                                              const priorBeforeUser =
                                                messages.slice(
                                                  0,
                                                  Math.max(0, msgIndex - 1)
                                                );
                                              void askQuestion(
                                                "Explain this case",
                                                priorBeforeUser,
                                                {
                                                  caseContextOverride:
                                                    loadedCase,
                                                  topicOverride: "records",
                                                  caseExplain: true,
                                                  hiddenCaseContext,
                                                  displayLabel:
                                                    "Explain this case",
                                                }
                                              );
                                            }}
                                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-white px-3.5 text-caption font-semibold text-primary ring-1 ring-slate-900/10 hover:bg-primary-soft disabled:opacity-50 md:min-h-[44px]"
                                          >
                                            <RefreshCw
                                              className="h-3.5 w-3.5"
                                              aria-hidden="true"
                                            />
                                            <span>
                                              {(
                                                RECORDS_PAGE_COPY[
                                                  languageCode
                                                ] ?? RECORDS_PAGE_COPY["en-IN"]
                                              ).regenerateBtn}
                                            </span>
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  ) : (
                                    <>
                                      <div>
                                        <h2 className="text-body-lg font-semibold text-ink">
                                          {t("chat.yourRightsHeading")}
                                        </h2>
                                        <div className="mt-1 space-y-1.5">
                                          {renderFormattedText(rights)}
                                        </div>
                                      </div>

                                      <div>
                                        <h2 className="text-body-lg font-semibold text-ink">
                                          {t("chat.whatYouCanDoHeading")}
                                        </h2>
                                        <div className="mt-1 space-y-1.5">
                                          {renderFormattedText(steps)}
                                        </div>
                                      </div>

                                      <div>
                                        <h2 className="text-body-lg font-semibold text-ink">
                                          {t("chat.whereToGetHelpHeading")}
                                        </h2>
                                        <p className="mt-1 text-body-sm text-muted">
                                          {t("chat.whereToGetHelpBody")}{" "}
                                          <a
                                            href={
                                              TOPIC_ACTION_GUIDES[activeTopic]
                                                .portalUrl
                                            }
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex min-h-[44px] items-center gap-1 -my-2 font-semibold text-primary underline md:my-0"
                                          >
                                            <span>
                                              {
                                                TOPIC_ACTION_GUIDES[activeTopic]
                                                  .portalLabel
                                              }
                                            </span>
                                            <ExternalLink
                                              className="h-3.5 w-3.5"
                                              strokeWidth={1.75}
                                            />
                                          </a>
                                        </p>
                                        <p className="mt-1 text-caption text-subtle">
                                          <span className="font-medium text-muted">
                                            {t("chat.keepReadyLabel")}
                                          </span>{" "}
                                          {
                                            TOPIC_ACTION_GUIDES[activeTopic]
                                              .documents
                                          }
                                        </p>
                                      </div>
                                    </>
                                  )}

                                  {/* Helpful contacts */}
                                  <div className="rounded-2xl bg-white p-4 shadow-[0_2px_12px_rgb(0,0,0,0.03)] ring-1 ring-slate-900/[0.05]">
                                    <p className="text-caption font-semibold text-muted">
                                      {t("chat.helpfulContactsHeading")}
                                    </p>
                                    <div className="mt-2 flex flex-wrap gap-2">
                                      {currentTopic.contacts.map((c) => (
                                        <a
                                          key={c.number}
                                          href={`tel:${c.number}`}
                                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-paper px-3.5 text-caption font-semibold text-ink tabular-nums ring-1 ring-slate-900/[0.08] transition-colors duration-150 hover:bg-primary-soft hover:text-primary md:min-h-[44px]"
                                        >
                                          <span>{c.name}:</span>
                                          <span className="text-primary">
                                            {c.number}
                                          </span>
                                        </a>
                                      ))}
                                    </div>
                                    <div className="mt-3">
                                      <PrintableChecklistButton
                                        mode="topic"
                                        topic={activeTopic}
                                      />
                                    </div>
                                  </div>

                                  {/* Local Law Source Line (only when a local law file was used) */}
                                  {msg.usedLocalLaw && (
                                    <p className="text-caption text-muted">
                                      {t("chat.localLawSource", {
                                        title: msg.usedLocalLaw.title,
                                        date: msg.usedLocalLaw.lastVerified,
                                      })}
                                    </p>
                                  )}

                                  {/* Action Buttons */}
                                  <div className="flex items-center gap-2 pt-1">
                                    {(() => {
                                      const isSpeakingThis =
                                        voiceState === "speaking" &&
                                        speakingMessageId === msg.id;
                                      return (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            isSpeakingThis
                                              ? handleStopSpeaking()
                                              : void handleSpeak(
                                                  msg.text,
                                                  msg.replyLanguage,
                                                  msg.id
                                                )
                                          }
                                          aria-label={
                                            isSpeakingThis
                                              ? t("chat.stopSpeaking")
                                              : t("chat.listen")
                                          }
                                          title={
                                            isSpeakingThis
                                              ? t("chat.stopSpeaking")
                                              : t("chat.listen")
                                          }
                                          className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-3 text-caption font-semibold shadow-2xs ring-1 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary md:min-h-[40px] ${
                                            isSpeakingThis
                                              ? "bg-danger text-white ring-red-900/15 hover:bg-danger-strong"
                                              : "bg-white text-muted ring-slate-900/[0.08] hover:bg-primary-soft hover:text-primary"
                                          }`}
                                        >
                                          {isSpeakingThis ? (
                                            <>
                                              <Square
                                                className="h-3.5 w-3.5 fill-current"
                                                aria-hidden="true"
                                              />
                                              <span>{t("chat.stop")}</span>
                                            </>
                                          ) : (
                                            <>
                                              <Volume2
                                                className="h-4 w-4"
                                                strokeWidth={1.75}
                                                aria-hidden="true"
                                              />
                                              <span>{t("chat.listen")}</span>
                                            </>
                                          )}
                                        </button>
                                      );
                                    })()}

                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleCopy(msg.id, msg.text)
                                      }
                                      aria-label={t("chat.copy")}
                                      title={t("chat.copy")}
                                      className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white text-muted shadow-2xs ring-1 ring-slate-900/[0.08] transition-colors duration-150 hover:bg-primary-soft hover:text-primary"
                                    >
                                      {copiedId === msg.id ? (
                                        <Check
                                          className="h-5 w-5 text-primary"
                                          strokeWidth={1.75}
                                        />
                                      ) : (
                                        <Copy
                                          className="h-5 w-5"
                                          strokeWidth={1.75}
                                        />
                                      )}
                                    </button>

                                    {!msg.caseExplain && activeTopic !== "records" && (
                                      <a
                                        href={`https://wa.me/?text=${encodeURIComponent(
                                          sanitizeForWhatsAppShare(
                                            msg.text,
                                            loadedCase
                                          )
                                        )}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        onClick={() =>
                                          showToast("Opening WhatsApp share")
                                        }
                                        aria-label={t("chat.shareWhatsApp")}
                                        title={t("chat.shareWhatsApp")}
                                        className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white text-muted shadow-2xs ring-1 ring-slate-900/[0.08] transition-colors duration-150 hover:bg-primary-soft hover:text-primary"
                                      >
                                        <Share2
                                          className="h-5 w-5"
                                          strokeWidth={1.75}
                                        />
                                      </a>
                                    )}
                                  </div>
                                </motion.article>

                                {msgIndex === messages.length - 1 &&
                                  chatLanguage &&
                                  chatLanguage !== languageCode &&
                                  !switchChipDismissed && (
                                    <div
                                      aria-live="polite"
                                      className="mt-2 inline-flex max-w-full flex-wrap items-center gap-2 rounded-2xl bg-primary-soft px-3.5 py-2 text-caption font-medium text-ink ring-1 ring-primary/20 sm:rounded-full sm:py-1.5"
                                    >
                                      <span>
                                        {t("chat.switchAppLangPrompt", {
                                          language: t(
                                            `chat.langNames.${chatLanguage}`
                                          ),
                                        })}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const target = chatLanguage;
                                          setLanguageCode(target);
                                          updateSettings({ uiLanguage: target });
                                          setChatLanguage(null);
                                          setSwitchChipDismissed(false);
                                        }}
                                        className="min-h-[44px] rounded-full bg-primary px-3 py-1 text-caption font-semibold text-white transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                      >
                                        {t("chat.switchBtn")}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setSwitchChipDismissed(true)}
                                        aria-label={t("chat.dismissSwitch")}
                                        title={t("chat.dismissSwitch")}
                                        className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted transition-colors hover:bg-white hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary md:h-6 md:w-6"
                                      >
                                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                                      </button>
                                    </div>
                                  )}

                                {msgIndex === messages.length - 1 &&
                                  activeTopic === "records" &&
                                  messages.some((m) => m.kind === "case-card") &&
                                  voiceState !== "thinking" && (() => {
                                    const remainingChips = (
                                      RECORDS_PAGE_COPY[languageCode] ??
                                      RECORDS_PAGE_COPY["en-IN"]
                                    ).caseFollowUpChips.filter(
                                      (chipText) =>
                                        !messages.some(
                                          (m) =>
                                            m.role === "user" &&
                                            m.text.trim() === chipText.trim()
                                        )
                                    );
                                    if (remainingChips.length === 0) return null;
                                    return (
                                      <div className="flex flex-wrap gap-2 pt-1">
                                        {remainingChips.map((chipText) => (
                                          <button
                                            key={chipText}
                                            type="button"
                                            onClick={(e) => {
                                              e.currentTarget.blur();
                                              void askQuestion(chipText);
                                            }}
                                            className="inline-flex min-h-[44px] items-center rounded-full bg-white px-3.5 py-1.5 text-left text-caption font-medium text-ink ring-1 ring-slate-900/10 transition-colors hover:bg-primary-soft hover:text-primary md:min-h-[44px]"
                                          >
                                            {chipText}
                                          </button>
                                        ))}
                                      </div>
                                    );
                                  })()}
                              </React.Fragment>
                            );
                          })}

                          {voiceState === "thinking" && (
                            <div
                              aria-label={t("chat.thinking")}
                              className="flex items-center gap-1.5 py-2"
                            >
                              <span
                                className="h-2 w-2 animate-pulse rounded-full bg-primary"
                                style={{ animationDelay: "0ms" }}
                              />
                              <span
                                className="h-2 w-2 animate-pulse rounded-full bg-primary"
                                style={{ animationDelay: "200ms" }}
                              />
                              <span
                                className="h-2 w-2 animate-pulse rounded-full bg-primary"
                                style={{ animationDelay: "400ms" }}
                              />
                            </div>
                          )}

                          <div ref={chatEndRef} />
                        </section>
                      </div>

                      {renderComposerAndNotice(true)}
                    </div>
                  )}
                </>
              )}

              {activeTab === "case" && (
                <div className="flex flex-col gap-4 py-4">
                  <CaseStatusPanel
                    languageCode={languageCode}
                    sarvamConfigured={health.sarvamConfigured}
                    sttConfigured={sttConfigured}
                    ecourtsConfigured={health.ecourtsConfigured}
                    loadedCase={loadedCase}
                    onCaseLoaded={(c) => setLoadedCase(c)}
                    onSpeakText={handleSpeak}
                    onAskAboutCase={handleExplainLoadedCaseInChat}
                    voiceHandlerRef={caseVoiceHandlerRef}
                    pauseHandsFree={handsFree.pauseForManualMic}
                    resumeHandsFree={handsFree.resumeAfterManualMic}
                  />
                </div>
              )}

              <div
                className={activeTab === "records" ? "py-4" : "hidden"}
                aria-hidden={activeTab !== "records"}
              >
                <RecordsPanel
                  languageCode={languageCode}
                  voiceRepliesEnabled={settings.voiceReplies}
                  clearSignal={recordsClearSignal}
                  onSpeakText={handleSpeak}
                  onShowToast={showToast}
                  onAskKyrAboutRecords={(safePrompt) => {
                    setActiveTopic("records");
                    startNewChat("records");
                    if (safePrompt) {
                      void askQuestion(safePrompt, [], {
                        topicOverride: "records",
                      });
                    }
                  }}
                  onOpenCaseChat={openCaseChatFromRecords}
                />
              </div>

              <div
                className={activeTab === "cyber" ? "py-4" : "hidden"}
                aria-hidden={activeTab !== "cyber"}
              >
                <CyberFraudPanel
                  languageCode={languageCode}
                  sarvamConfigured={health.sarvamConfigured}
                  clearSignal={recordsClearSignal}
                  onShowToast={showToast}
                  onSpeakText={handleSpeak}
                  onOpenCaseStatus={() => setActiveTab("case")}
                  voiceRepliesEnabled={settings.voiceReplies}
                  prefill={cyberPrefill}
                  voiceHandlerRef={cyberVoiceHandlerRef}
                  pauseHandsFree={handsFree.pauseForManualMic}
                  resumeHandsFree={handsFree.resumeAfterManualMic}
                />
              </div>

              <div
                className={activeTab === "lawyer" ? "py-4" : "hidden"}
                aria-hidden={activeTab !== "lawyer"}
              >
                <LawyerPanel
                  languageCode={languageCode}
                  sarvamConfigured={health.sarvamConfigured}
                  clearSignal={recordsClearSignal}
                  onShowToast={showToast}
                  onSpeakText={handleSpeak}
                  onOpenRecords={() => setActiveTab("records")}
                  voiceRepliesEnabled={settings.voiceReplies}
                  prefill={lawyerPrefill}
                  voiceHandlerRef={lawyerVoiceHandlerRef}
                  pauseHandsFree={handsFree.pauseForManualMic}
                  resumeHandsFree={handsFree.resumeAfterManualMic}
                />
              </div>

              {activeTab === "help" && (
                <div className="py-4">
                  <HelpPanel
                    onCopyNumber={(num) => showToast(`Copied ${num}`)}
                  />
                </div>
              )}

              {activeTab === "privacy" && (
                <div className="py-4">
                  <PrivacyPanel
                    onClearSession={executeClearData}
                    countersEnabled={Boolean(health.countersEnabled)}
                  />
                </div>
              )}

              {activeTab === "settings" && (
                <div className="py-4">
                  <SettingsPanel
                    languageCode={languageCode}
                    ui={ui}
                    settings={settings}
                    wakeEngineTier={wakeEngineTier}
                    handsFreeActive={handsFree.snapshot.enabled}
                    onToggleSpokenReplies={() =>
                      updateSettings({ voiceReplies: !settings.voiceReplies })
                    }
                    onChangeVoiceGender={(voiceGender: VoiceGender) =>
                      updateSettings({ voiceGender })
                    }
                    onChangeSpeechRate={(speechRate: number) =>
                      updateSettings({ speechRate })
                    }
                    onPlaySample={async () => {
                      unlockAudioPlayback();
                      const useSarvam =
                        health.sarvamConfigured && !forceBrowserVoice;
                      return await playSampleVoice(
                        languageCode,
                        useSarvam,
                        settings.voiceGender,
                        settings.speechRate
                      );
                    }}
                    onToggleHandsFree={handleHandsFreeToggle}
                    onResetSettings={() => {
                      setLanguageCode(DEFAULT_SETTINGS.uiLanguage);
                      resetSettings();
                      setHandsFreeConsentAccepted(false);
                      setForceBrowserVoice(false);
                      setSelectedMicId(null);
                      setManualMicOverrideId(null);
                      handsFree.turnOff();
                      showToast("Settings reset to defaults");
                    }}
                    scoredCandidates={scoredCandidates}
                    manualMicOverrideId={manualMicOverrideId}
                    selectedMicId={selectedMicId}
                    onSelectMic={handleSelectMic}
                    micTestRunning={micTestRunning}
                    micTestVolume={micTestVolume}
                    micTestMessage={micTestMessage}
                    onRunMicTest={handleRunMicTest}
                  />
                </div>
              )}
            </main>
          </div>
        </div>

        {/* Hands-free Consent Dialog */}
        {showHandsFreeConsent && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="hands-free-consent-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4"
          >
            <div className="w-full max-w-[440px] rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-900/10">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
                  <Mic className="h-5 w-5" strokeWidth={1.75} />
                </span>
                <h2
                  id="hands-free-consent-title"
                  className="text-body-lg font-bold text-ink"
                >
                  {t("dialogs.handsFreeConsentTitle")}
                </h2>
              </div>
              <p
                lang={languageCode}
                className="mt-3 text-body-sm leading-relaxed text-muted"
              >
                {t("dialogs.handsFreeConsentBody")}
              </p>
              <div className="mt-5 flex flex-wrap justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowHandsFreeConsent(false);
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-paper px-4 text-body-sm font-semibold text-muted ring-1 ring-slate-900/10 hover:bg-sidebar hover:text-ink"
                >
                  {t("nav.cancel")}
                </button>
                <button
                  type="button"
                  onClick={enableHandsFree}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-primary px-5 text-body-sm font-semibold text-white hover:bg-primary-hover"
                >
                  {t("dialogs.allowHandsFree")}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Dev-only Hands-free & Latency Debug Overlay */}
        {showDebugOverlay && (handsFree.snapshot.enabled || debugTimings.stopToSttMs !== null || debugTimings.sttToAnswerMs !== null || debugTimings.answerToFirstAudioMs !== null) && (() => {
          const defaultCand =
            scoredCandidates.find((c) => c.isSystemDefault) ??
            scoredCandidates[0] ??
            null;
          const selectedCand = selectedMicId
            ? scoredCandidates.find((c) => c.deviceId === selectedMicId) ??
              defaultCand
            : defaultCand;
          return (
            <div
              aria-label="Hands-free debug overlay"
              className="fixed top-16 left-4 z-40 max-w-[calc(100vw-2rem)] rounded-xl bg-slate-900/90 px-3 py-2 font-mono text-caption leading-snug text-slate-100 shadow-lg ring-1 ring-white/10 sm:max-w-[320px] lg:left-[276px]"
            >
              <div>state: {handsFree.snapshot.debug.state}</div>
              <div>engine: {handsFree.snapshot.debug.wakeEngine}</div>
              <div>event: {handsFree.snapshot.debug.lastEvent}</div>
              <div>vol: {handsFree.snapshot.debug.volumeLevel.toFixed(3)}</div>
              <div className="truncate">
                mic: {selectedCand?.label || "System default"}
              </div>
              <div className="truncate">
                default: {defaultCand?.label || "System default"}
              </div>
              <div>
                rate:{" "}
                {handsFree.snapshot.debug.sampleRate
                  ? `${handsFree.snapshot.debug.sampleRate} Hz`
                  : "—"}
              </div>
              <div>
                noise:{" "}
                {handsFree.snapshot.debug.noiseFloor !== null
                  ? handsFree.snapshot.debug.noiseFloor.toFixed(4)
                  : "—"}{" "}
                | thresh:{" "}
                {handsFree.snapshot.debug.threshold !== null
                  ? handsFree.snapshot.debug.threshold.toFixed(4)
                  : "—"}
              </div>
              {scoredCandidates.length > 0 && (
                <div className="mt-1 border-t border-white/10 pt-1 text-caption text-slate-300">
                  {scoredCandidates.map((c) => (
                    <div key={c.deviceId} className="truncate">
                      [{c.excluded ? "excl" : c.score}] {c.label}
                      {c.isSystemDefault ? " *" : ""}
                    </div>
                  ))}
                </div>
              )}
              {handsFree.snapshot.debug.lastError && (
                <div className="truncate text-amber-300">
                  err: {handsFree.snapshot.debug.lastError}
                </div>
              )}
              <div className="mt-1 border-t border-white/10 pt-1 text-caption text-emerald-300">
                <div>
                  stop-&gt;STT:{" "}
                  {debugTimings.stopToSttMs !== null
                    ? `${debugTimings.stopToSttMs}ms`
                    : "—"}
                </div>
                <div>
                  STT-&gt;answer:{" "}
                  {debugTimings.sttToAnswerMs !== null
                    ? `${debugTimings.sttToAnswerMs}ms`
                    : "—"}
                </div>
                <div>
                  answer-&gt;firstAudio:{" "}
                  {debugTimings.answerToFirstAudioMs !== null
                    ? `${debugTimings.answerToFirstAudioMs}ms`
                    : "—"}
                </div>
                <div>overflow: {overflowCount}</div>
              </div>
            </div>
          );
        })()}

        {/* Phone-only More Options Sheet */}
        {moreMenuOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/35 p-3 md:hidden"
            role="dialog"
            aria-modal="true"
            aria-labelledby="kyr-more-sheet-title"
            onClick={() => setMoreMenuOpen(false)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setMoreMenuOpen(false);
            }}
          >
            <div
              className="kyr-safe-bottom max-h-[85dvh] w-full max-w-sm space-y-2 overflow-y-auto rounded-2xl bg-white p-4 shadow-xl ring-1 ring-slate-900/10"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-1">
                <h2 id="kyr-more-sheet-title" className="text-title-sm text-ink">
                  {t("nav.moreOptions")}
                </h2>
                <button
                  type="button"
                  autoFocus
                  onClick={() => setMoreMenuOpen(false)}
                  aria-label={t("settings.close")}
                  className="flex h-11 w-11 items-center justify-center rounded-full text-muted hover:bg-sunken"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              {activeTab === "voice" && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    startNewChat(activeTopic);
                  }}
                  className="flex min-h-[48px] w-full items-center justify-between rounded-xl bg-paper px-4 text-body font-medium text-ink"
                >
                  <span>{t("nav.newChat")}</span>
                  <Plus className="h-5 w-5 text-primary" aria-hidden="true" />
                </button>
              )}
              {wakeEngineTier !== null && wakeEngineTier !== "none" && (
                <button
                  type="button"
                  onClick={() => {
                    handleHandsFreeToggle();
                    setMoreMenuOpen(false);
                  }}
                  data-kyr-hf-toggle=""
                  className="flex min-h-[48px] w-full items-center justify-between rounded-xl bg-paper px-4 text-body font-medium text-ink"
                >
                  <span>{t("chat.handsFreeShort")}</span>
                  <span className="font-semibold text-primary">
                    {handsFree.snapshot.enabled ? t("nav.on") : t("nav.off")}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setAutoSpeak((prev) => !prev);
                  setMoreMenuOpen(false);
                }}
                className="flex min-h-[48px] w-full items-center justify-between rounded-xl bg-paper px-4 text-body font-medium text-ink"
              >
                <span>{t("settings.spokenReplies")}</span>
                <span className="font-semibold text-primary">
                  {autoSpeak ? t("nav.on") : t("nav.off")}
                </span>
              </button>
              {activeTopic === "records" &&
                (loadedCase || messages.some((m) => m.kind === "case-card")) && (
                  <button
                    type="button"
                    onClick={() => {
                      setHideCaseNames((v) => !v);
                      setMoreMenuOpen(false);
                    }}
                    className="flex min-h-[48px] w-full items-center justify-between rounded-xl bg-paper px-4 text-body font-medium text-ink"
                  >
                    <span>{t("records.hideNames")}</span>
                    <span className="font-semibold text-primary">
                      {hideCaseNames ? t("nav.on") : t("nav.off")}
                    </span>
                  </button>
                )}
              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  void promptInstall().then((opened) => {
                    if (!opened) showToast(t("chat.pwaInstallHint"));
                  });
                }}
                className="flex min-h-[48px] w-full items-center justify-between rounded-xl bg-paper px-4 text-body font-medium text-primary"
              >
                <span>{t("chat.pwaInstallApp")}</span>
                <Download className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Toast */}
        <div
          aria-live="polite"
          className="kyr-safe-bottom pointer-events-none fixed right-4 bottom-24 z-50 max-w-[calc(100vw-2rem)]"
        >
          {toastMsg && (
            <div className="rounded-2xl bg-ink px-4 py-2.5 text-body-sm font-medium text-white shadow-lg">
              {toastMsg}
            </div>
          )}
        </div>
      </div>
    </MotionConfig>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-dvh items-center justify-center bg-paper text-muted">
          Loading KYR...
        </div>
      }
    >
      <ErrorBoundary>
        <KyrWorkspace />
      </ErrorBoundary>
    </Suspense>
  );
}
