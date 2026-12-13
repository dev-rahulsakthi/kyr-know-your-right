"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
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
  MicOff,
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
  Shield,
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
  MIN_WAV_BYTES,
  type MediaRecorderVadHandle,
  startMediaRecorderVadCapture,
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
import { deriveVoiceUiState, type HandsFreeSendResult } from "@/lib/hands-free-machine";
import { createVoiceTurn, transcribeVoiceTurn, type VoiceTurn } from "@/lib/voice-turn";
import {
  FILLER_PHRASES,
  filterVoiceCaptureTranscript,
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
  isHeadsetOrHeadphoneLabel,
  pickBestMicrophone,
} from "@/lib/mic-select";
import { AUDIO_UI_COPY } from "@/lib/i18n/audio-copy";
import CaseDetailsCard, {
  CaseDetailsCardSkeleton,
} from "@/components/CaseDetailsCard";
import CaseStatusPanel from "@/components/CaseStatusPanel";
import CapturedDrawer from "@/features/cyber/CapturedDrawer";
import CyberChatCards from "@/features/cyber/CyberChatCards";
import { classifyChatIntent } from "@/features/cyber/intent-router";
import { LawyerChatCards } from "@/features/lawyers/LawyerChatCards";
import FindLawyerPanel from "@/features/lawyers/FindLawyerPanel";
import LawyerProfileView from "@/features/lawyers/LawyerProfileView";
import {
  applyLawyerAnswer,
  applyVoiceTranscriptToForm,
  buildDeepLinkFallbackResult,
  buildFirstMeetingSummary,
  createEmptyLawyerForm,
  createInitialLawyerSession,
  extractLawyerDraftFromText,
  formatLawyerConfirmationLine,
  getLawyerQuestionConfig,
  type LawyerChatBotReply,
  type LawyerFlowDraft,
  type LawyerFlowSession,
  type LawyerFormState,
} from "@/features/lawyers/lawyer-flow";
import { LAWYER_UI_COPY } from "@/lib/i18n/lawyer-copy";
import type { LawyerSearchResponse } from "@/lib/lawyers";
import {
  commitCyberAnswerInState,
  getCyberCapturedList,
  getCyberChatProgress,
  handleCyberChatTurn,
  initialCyberChatState,
  type CyberChatState,
} from "@/features/cyber/chat-cyber-flow";
import ErrorBoundary from "@/components/ErrorBoundary";
import HelpPanel from "@/components/HelpPanel";
import { useLanguage } from "@/components/LanguageProvider";
import PrivacyPanel from "@/components/PrivacyPanel";
import { usePwaInstall } from "@/components/PwaShell";
import { useVisualViewport } from "@/lib/use-visual-viewport";
import RecordsPanel from "@/components/RecordsPanel";
import SettingsPanel from "@/components/SettingsPanel";
import {
  createVertexLiveSession,
  type VertexLiveSessionHandle,
  type VertexLiveStatus,
} from "@/lib/vertex-live-client";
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
import { inferTopicFromQuestion } from "@/lib/topic-infer";
import PrintableChecklistButton from "@/components/PrintableChecklistButton";

type AppTab = "voice" | "case" | "records" | "lawyer" | "help" | "privacy" | "settings";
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

export interface KyrWorkspaceProps {
  initialTab?: AppTab;
  initialLawyerSlug?: string;
  initialLawyerName?: string;
}

export default function KyrWorkspace({
  initialTab,
  initialLawyerSlug,
  initialLawyerName,
}: KyrWorkspaceProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const { languageCode, uiLanguage, setLanguage: setLanguageCode, t } =
    useLanguage();
  const { promptInstall } = usePwaInstall();
  const [activeTab, setActiveTabState] = useState<AppTab>(
    initialLawyerSlug ? "lawyer" : initialTab ?? "voice"
  );
  const [selectedLawyerSlug, setSelectedLawyerSlug] = useState<string | null>(
    initialLawyerSlug ?? null
  );
  const [selectedLawyerName, setSelectedLawyerName] = useState<string>(
    initialLawyerName ?? ""
  );
  const setActiveTab = (next: AppTab) => {
    activeTabRef.current = next;
    setSelectedLawyerSlug(null);
    setActiveTabState(next);
    if (
      typeof window !== "undefined" &&
      window.location.pathname.startsWith("/find-a-lawyer")
    ) {
      router.push(next === "voice" ? "/" : `/?tab=${next}`);
    }
  };
  const activeTabRef = useRef<AppTab>(initialLawyerSlug ? "lawyer" : initialTab ?? "voice");
  const caseVoiceHandlerRef = useRef<ScreenVoiceHandler | null>(null);
  const lawyerVoiceHandlerRef = useRef<ScreenVoiceHandler | null>(null);
  const [lawyerPrefill, setLawyerPrefill] = useState<Partial<LawyerFormState> | null>(null);
  const [lawyerAutoListenSignal, setLawyerAutoListenSignal] = useState(0);
  const [lawyerClearSignal, setLawyerClearSignal] = useState(0);
  const [cyberChat, setCyberChat] = useState<CyberChatState>(initialCyberChatState);
  const [cyberDrawerOpen, setCyberDrawerOpen] = useState(false);
  const [lawyerSession, setLawyerSession] = useState<LawyerFlowSession | null>(null);
  const [lawyerOfferDismissed, setLawyerOfferDismissed] = useState(false);
  const [activeTopic, setActiveTopic] = useState<TopicId>("general");
  // Topic guessed from a question asked on the general screen; it may be re-guessed
  // by the next question. A topic the user picked is never overridden.
  const autoTopicRef = useRef<TopicId | null>(null);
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
  const activeChatIdRef = useRef<string | null>(null);
  activeChatIdRef.current = activeChatId;
  const chatViewGenerationRef = useRef(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFailedQuestion, setLastFailedQuestion] = useState<string | null>(
    null
  );
  const [voiceFallbackNote, setVoiceFallbackNote] = useState<string | null>(
    null
  );
  const lastVoiceRetryRef = useRef<{
    text: string;
    lang: LanguageCode;
  } | null>(null);
  const [forceBrowserVoice, setForceBrowserVoice] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [recordsClearSignal, setRecordsClearSignal] = useState(0);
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
  const [isOnline, setIsOnline] = useState(true);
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
    vertexLiveConfigured: false,
    vertexLiveWsUrl: null,
  });
  const [healthLoaded, setHealthLoaded] = useState(false);
  const [vertexLiveActive, setVertexLiveActive] = useState(false);
  const [vertexLiveStatus, setVertexLiveStatus] =
    useState<VertexLiveStatus>("closed");
  const [vertexLiveMuted, setVertexLiveMuted] = useState(false);
  const [vertexLiveVolume, setVertexLiveVolume] = useState(0);
  const [vertexLiveSpeechDetected, setVertexLiveSpeechDetected] = useState(false);
  const [vertexLiveHanging, setVertexLiveHanging] = useState(false);
  const [vertexLiveRetry, setVertexLiveRetry] = useState(false);
  const [vertexLiveUserText, setVertexLiveUserText] = useState("");
  const [vertexLiveAssistantText, setVertexLiveAssistantText] = useState("");
  const [vertexLiveFallbackNotice, setVertexLiveFallbackNotice] = useState<
    string | null
  >(null);
  const vertexLiveSessionRef = useRef<VertexLiveSessionHandle | null>(null);
  const vertexLiveOpeningRef = useRef(false);
  const vertexLiveGenerationRef = useRef(0);
  const vertexLiveDraftRef = useRef("");
  const [savedVoiceDraft, setSavedVoiceDraft] = useState("");
  const [voiceDraftChoiceOpen, setVoiceDraftChoiceOpen] = useState(false);

  const wavRecorderRef = useRef<MediaRecorderVadHandle | null>(null);
  const manualRequestRef = useRef<AbortController | null>(null);
  const [manualRms, setManualRms] = useState(0);
  const [manualHanging, setManualHanging] = useState(false);
  const [manualCaptureNotice, setManualCaptureNotice] = useState<"retry" | "repeat">();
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

  useEffect(() => () => {
    manualRequestRef.current?.abort();
    manualRequestRef.current = null;
    void wavRecorderRef.current?.abort();
    wavRecorderRef.current = null;
    browserSpeechRef.current?.abort();
    browserSpeechRef.current = null;
  }, []);

  const sttConfigured = health.sttConfigured ?? Boolean(health.vertexLiveConfigured);
  const useVertexHandsFree = Boolean(
    health.vertexLiveConfigured &&
      !vertexLiveFallbackNotice
  );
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
    if (initialLawyerSlug) {
      setSelectedLawyerSlug(initialLawyerSlug);
      setSelectedLawyerName(initialLawyerName ?? "");
      setActiveTabState("lawyer");
      return;
    }
    const tabParam = searchParams.get("tab") as string | null;
    if (tabParam === "cyber") {
      setActiveTabState("voice");
    } else if (
      tabParam === "voice" ||
      tabParam === "case" ||
      tabParam === "records" ||
      tabParam === "lawyer" ||
      tabParam === "help" ||
      tabParam === "privacy" ||
      tabParam === "settings"
    ) {
      activeTabRef.current = tabParam;
      setActiveTabState(tabParam);
    }
  }, [initialLawyerName, initialLawyerSlug, searchParams]);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then((data: HealthStatus) => setHealth(data))
      .catch(() => {
        // keep safe defaults
      })
      .finally(() => {
        setHealthLoaded(true);
      });
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, voiceState, vertexLiveUserText, vertexLiveAssistantText]);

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
    if (!picovoiceKey?.trim()) {
      const tier = selectWakeEngineTier({
        capabilities: caps,
        picovoiceKey,
        hasKeywordFile: false,
      });
      setWakeEngineTier(tier);
      return;
    }

    void checkPorcupineFilesAvailable().then((hasKeywordFile) => {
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
        const label = nextCand?.label || "System default";
        showToast(`Using: ${label}`);
        if (typeof window !== "undefined" && window.location.search.includes("debug=1")) {
          console.info("[audio-debug] devicechange -> restart", {
            prevId,
            nextId,
            label,
          });
        }
        await handsFree.restartForDeviceChange(`Using: ${label}`);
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
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const onDeviceChange = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        void refreshAudioDevices(true);
      }, 250);
    };
    navigator.mediaDevices.addEventListener("devicechange", onDeviceChange);
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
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
    resetChatVoice();
    setActiveTab("voice");
    // A new chat from an auto-guessed topic starts back on the general screen.
    const nextTopic = autoTopicRef.current === topic ? "general" : topic;
    autoTopicRef.current = null;
    setActiveTopic(nextTopic);
    setMessages([]);
    activeChatIdRef.current = null;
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
    setAttachedFile(null);
    setVoiceState("idle");
    setCyberChat(initialCyberChatState());
    setCyberDrawerOpen(false);
    setLawyerSession(null);
    setLawyerOfferDismissed(false);
    setDrawerOpen(false);
  };

  const startLawyerFlow = (
    seedText?: string,
    seedDraft?: LawyerFlowDraft,
    autoListen = false
  ) => {
    stopSpeaking();
    setDrawerOpen(false);
    setCyberDrawerOpen(false);

    const baseForm = createEmptyLawyerForm();
    if (seedDraft?.problem) baseForm.problem = seedDraft.problem;
    if (seedDraft?.stateCode) baseForm.stateCode = seedDraft.stateCode;
    if (seedDraft?.stateName) baseForm.stateName = seedDraft.stateName;
    if (seedDraft?.location) baseForm.city = seedDraft.location;
    if (seedDraft?.courtLevel) baseForm.courtLevel = seedDraft.courtLevel;

    const contextText = [
      seedText || "",
      cyberChat.active ? "cyber fraud" : "",
      ...messages.slice(-4).map((m) => m.text),
    ]
      .filter(Boolean)
      .join(" ");

    const extracted = contextText.trim()
      ? applyVoiceTranscriptToForm(contextText, baseForm).nextForm
      : baseForm;

    setLawyerPrefill({ ...extracted });
    setSelectedLawyerSlug(null);
    setActiveTab("lawyer");
    if (autoListen) {
      setLawyerAutoListenSignal((n) => n + 1);
    }
  };

  const loadSessionChat = (chat: SessionChat) => {
    resetChatVoice();
    setActiveTab("voice");
    autoTopicRef.current = null;
    setActiveTopic(chat.topic);
    setMessages(chat.messages);
    setLoadedCase(chat.loadedCase);
    setHiddenCaseContext(chat.hiddenCaseContext ?? null);
    setCaseCardExpanded(false);
    setChatLanguage(chat.chatLanguage ?? null);
    setSwitchChipDismissed(Boolean(chat.switchChipDismissed));
    activeChatIdRef.current = chat.id;
    setActiveChatId(chat.id);
    setTextInput("");
    setAttachedFile(null);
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
    setCyberChat(initialCyberChatState());
    setCyberDrawerOpen(false);
    setLawyerSession(null);
    setLawyerOfferDismissed(false);
    void fetch("/api/lawyers/search", { method: "DELETE" }).catch(() => {});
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
    setCyberChat(initialCyberChatState());
    setCyberDrawerOpen(false);
    setLawyerSession(null);
    setLawyerOfferDismissed(false);
    void fetch("/api/lawyers/search", { method: "DELETE" }).catch(() => {});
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
      if (e.key === "Escape") {
        if (vertexLiveActive) {
          endLiveVoice();
        }
        if (
          voiceState === "speaking" ||
          handsFree.snapshot.state === "SPEAKING"
        ) {
          handleStopSpeaking();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  useEffect(() => {
    return () => {
      vertexLiveGenerationRef.current++;
      vertexLiveSessionRef.current?.stop();
      vertexLiveSessionRef.current = null;
    };
  }, []);

  const prevLangRef = useRef(languageCode);

  useEffect(() => {
    const langChanged = prevLangRef.current !== languageCode;
    prevLangRef.current = languageCode;
    if (vertexLiveActive && (activeTab !== "voice" || langChanged)) {
      handleCloseVertexLive();
    }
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
    const chatViewGeneration = chatViewGenerationRef.current;
    setBlockedReplyText(null);
    setSpeechStoppedAnnouncement("");
    setSpeakingMessageId(messageId ?? null);
    setVoiceState("speaking");
    const targetLang = overrideLanguage ?? languageCode;
    const useServerTts =
      Boolean(health.vertexLiveConfigured) &&
      !forceBrowserVoice;
    const result = await speakText(
      text,
      targetLang,
      useServerTts,
      voiceGenderRef.current,
      speechRateRef.current,
      () => {
        if (showDebugOverlay && answerReadyAt !== undefined) {
          const ms = Math.round(performance.now() - answerReadyAt);
          setDebugTimings((prev) => ({ ...prev, answerToFirstAudioMs: ms }));
        }
      },
      messageId
    );
    if (chatViewGeneration !== chatViewGenerationRef.current) return;
    if (result.playbackBlocked) {
      setBlockedReplyText(text);
    } else if (result.noDeviceVoice) {
      setVoiceFallbackNote(translate(targetLang, "toasts.noDeviceVoice"));
    } else if (
      result.usedFallback &&
      health.vertexLiveConfigured
    ) {
      lastVoiceRetryRef.current = { text, lang: targetLang };
      if (result.permanentFallback) {
        setForceBrowserVoice(true);
      }
      setVoiceFallbackNote(t("errors.TTS_FALLBACK"));
    } else if (!result.usedFallback) {
      lastVoiceRetryRef.current = null;
      setForceBrowserVoice(false);
      setVoiceFallbackNote(null);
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
    const chatViewGeneration = chatViewGenerationRef.current;
    const chatIsCurrent = () => chatViewGenerationRef.current === chatViewGeneration;

    const turnLanguage = getEffectiveTurnLanguage(
      options?.replyLanguage,
      chatLanguage,
      languageCode
    );
    const canInferTopic =
      !options?.topicOverride &&
      !options?.caseExplain &&
      (activeTopic === "general" || autoTopicRef.current === activeTopic);
    const inferredTopic = canInferTopic ? inferTopicFromQuestion(trimmed) : null;
    if (inferredTopic && inferredTopic !== activeTopic) {
      autoTopicRef.current = inferredTopic;
      setActiveTopic(inferredTopic);
    }
    const effectiveTopic = options?.topicOverride ?? inferredTopic ?? activeTopic;
    const effectiveCase =
      options?.caseContextOverride !== undefined
        ? options.caseContextOverride
        : loadedCase;
    const effectiveHiddenCtx =
      options?.hiddenCaseContext !== undefined
        ? options.hiddenCaseContext
        : hiddenCaseContext;

    const displayQuestion =
      options?.displayLabel ||
      trimmed ||
      `Explain this document: ${pendingAttachment!.name}`;

    setErrorMsg(null);
    setServiceDownNotice(null);
    setLastFailedQuestion(null);
    if (vertexLiveActive) {
      handleCloseVertexLive();
    }
    stopSpeaking();

    const chatId = options?.chatIdOverride || activeChatId || `chat-${Date.now()}`;
    if (options?.chatIdOverride || !activeChatId) {
      activeChatIdRef.current = chatId;
      setActiveChatId(chatId);
    }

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

    if (!pendingAttachment && !options?.caseExplain && effectiveTopic !== "records") {
      const intentRes = classifyChatIntent(trimmed);
      if (!lawyerSession?.active && intentRes.intent === "LAWYER_SEARCH") {
        startLawyerFlow(trimmed, undefined, Boolean(options?.fromHandsFree));
        return { ok: true, reply: LAWYER_UI_COPY.screenTitle, replyLanguage: languageCode };
      }

      if (lawyerSession?.active || intentRes.intent === "LAWYER_SEARCH") {
        let activeLawSession = lawyerSession;
        let flowOutcome: ReturnType<typeof applyLawyerAnswer> | null = null;

        if (!activeLawSession?.active) {
          const seedDraft = extractLawyerDraftFromText(
            trimmed,
            cyberChat.active ? { problem: "Criminal / cyber fraud" } : {}
          );
          activeLawSession = createInitialLawyerSession(seedDraft);
          if (activeLawSession.stage === "free_aid") {
            flowOutcome = { nextSession: activeLawSession, action: "free_aid" };
          } else if (activeLawSession.stage === "confirming") {
            flowOutcome = {
              nextSession: activeLawSession,
              action: "confirm",
              confirmText: formatLawyerConfirmationLine(activeLawSession.draft),
            };
          } else {
            flowOutcome = {
              nextSession: activeLawSession,
              action: "ask",
              question: getLawyerQuestionConfig(activeLawSession.currentQuestionId || "problem"),
            };
          }
        } else {
          flowOutcome = applyLawyerAnswer(activeLawSession, trimmed);
        }

        if (flowOutcome.action === "search") {
          setLawyerSession({ ...flowOutcome.nextSession, active: false });
          setVoiceState("thinking");
          let searchResult: LawyerSearchResponse;
          try {
            const lawRes = await fetch("/api/lawyers/search", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(flowOutcome.nextSession.draft),
            });
            searchResult = (await lawRes.json()) as LawyerSearchResponse;
          } catch {
            searchResult = buildDeepLinkFallbackResult(
              flowOutcome.nextSession.draft,
              "upstream",
              "Could not reach the lawyer search route. Using direct directory link mode."
            );
          }
          if (!chatIsCurrent()) return { ok: false };
          setVoiceState("idle");
          const resultSummaryText =
            searchResult.lawyers.length > 0
              ? `Found ${searchResult.lawyers.length} advocate profiles from eCourtsIndia court records. Please review the disclaimer and free legal aid options below.`
              : `Here is your eCourtsIndia directory link along with free legal aid options and a checklist for choosing a lawyer.`;
          const botMsg: ChatMessage = {
            id: `${Date.now()}-law-res`,
            role: "assistant",
            kind: "lawyer-card",
            text: resultSummaryText,
            lawyerCard: {
              kind: "results",
              draft: flowOutcome.nextSession.draft,
              searchResult,
              meetingSummary: buildFirstMeetingSummary(flowOutcome.nextSession.draft),
            },
            replyLanguage: languageCode,
            timestamp: Date.now(),
          };
          const nextList = [...withUser, botMsg];
          setMessages(nextList);
          syncSessionChat(chatId, effectiveTopic, nextList, effectiveCase, effectiveHiddenCtx);
          if (!options?.fromHandsFree && settings.voiceReplies) {
            await handleSpeak(resultSummaryText, languageCode, botMsg.id);
          }
          return { ok: true, reply: resultSummaryText, replyLanguage: languageCode };
        }

        const isFreeAid = flowOutcome.action === "free_aid";
        setLawyerSession(
          isFreeAid ? { ...flowOutcome.nextSession, active: false } : flowOutcome.nextSession
        );
        const botText = isFreeAid
          ? LAWYER_UI_COPY.freeHelpSubtitle
          : flowOutcome.action === "confirm"
          ? flowOutcome.confirmText || formatLawyerConfirmationLine(flowOutcome.nextSession.draft)
          : flowOutcome.question?.prompt || "";
        const botCard: LawyerChatBotReply = isFreeAid
          ? {
              kind: "free_aid",
              draft: flowOutcome.nextSession.draft,
              meetingSummary: buildFirstMeetingSummary(flowOutcome.nextSession.draft),
            }
          : flowOutcome.action === "confirm"
          ? {
              kind: "confirm",
              draft: flowOutcome.nextSession.draft,
              chips: ["Yes, search", "Change details"],
            }
          : {
              kind: "question",
              draft: flowOutcome.nextSession.draft,
              chips: flowOutcome.question?.chips || [],
              allowSkip: true,
            };

        const botMsg: ChatMessage = {
          id: `${Date.now()}-law`,
          role: "assistant",
          kind: "lawyer-card",
          text: botText,
          lawyerCard: botCard,
          replyLanguage: languageCode,
          timestamp: Date.now(),
        };
        const nextList = [...withUser, botMsg];
        setMessages(nextList);
        syncSessionChat(chatId, effectiveTopic, nextList, effectiveCase, effectiveHiddenCtx);
        if (!options?.fromHandsFree && settings.voiceReplies && botText.trim()) {
          await handleSpeak(botText, languageCode, botMsg.id);
        }
        return { ok: true, reply: botText, replyLanguage: languageCode };
      }

      const cyberRes = handleCyberChatTurn(cyberChat, trimmed, languageCode);
      if (cyberRes.credentialWarning) {
        showToast(t("cyber.credentialWarning"));
      }
      if (cyberRes.action === "handled") {
        setCyberChat(cyberRes.nextState);
        const botMsgs: ChatMessage[] = cyberRes.replies.map((rep, i) => ({
          id: `${Date.now()}-cy-${i}`,
          role: "assistant",
          kind: "cyber-card",
          text: rep.text,
          cyberCard: rep,
          replyLanguage: languageCode,
          timestamp: Date.now() + i,
        }));
        const nextList = [...withUser, ...botMsgs];
        setMessages(nextList);
        syncSessionChat(chatId, effectiveTopic, nextList, effectiveCase, effectiveHiddenCtx);
        const speakLine = cyberRes.replies.map((r) => r.text).join(" ");
        if (!options?.fromHandsFree && settings.voiceReplies && speakLine.trim()) {
          await handleSpeak(speakLine, languageCode, botMsgs[botMsgs.length - 1]?.id);
        }
        return { ok: true, reply: speakLine, replyLanguage: languageCode };
      }
      if (cyberRes.action === "switch_topic") {
        setCyberChat(cyberRes.nextState);
      }
    }
    setVoiceState("thinking");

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
      });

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

      if (!chatIsCurrent()) return { ok: false };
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
        if (chatIsCurrent()) latestAssistantRef.current?.focus({ preventScroll: true });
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
          if (!chatIsCurrent()) return { ok: false };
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
      if (!chatIsCurrent()) return { ok: false };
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

  const submitVoiceTranscript = async (
    transcript: string,
    options: {
      fromHandsFree?: boolean;
      followUp?: boolean;
      detectedLanguage?: LanguageCode | null;
      languageProbability?: number | null;
      sttDoneAt?: number;
    } = {}
  ): Promise<HandsFreeSendResult> => {
    const tab = activeTabRef.current;
    const screenHandler = options.fromHandsFree
      ? tab === "case" ? caseVoiceHandlerRef.current
        : tab === "lawyer" ? lawyerVoiceHandlerRef.current : null
      : null;
    const filtered = filterVoiceCaptureTranscript(transcript, {
      followUp: options.followUp,
      allowShort: !options.fromHandsFree || Boolean(screenHandler),
    });
    if (!filtered.accepted) return { ok: false, filterRejected: true };

    const question = filtered.cleaned;
    const replyLanguage = resolveReplyLanguage(
      question, options.detectedLanguage, options.languageProbability
    ).language;
    if (options.fromHandsFree && (tab === "case" || tab === "lawyer")) {
      if (hasEmergencySignal(question)) {
        screenHandler?.cancel();
        setActiveTab("voice");
      } else if (screenHandler) {
        return await screenHandler.onTranscript(question, replyLanguage);
      }
    }

    const nextChatLang = computeNextChatLanguage(replyLanguage, languageCode);
    if (nextChatLang !== chatLanguage) setSwitchChipDismissed(false);
    setChatLanguage(nextChatLang);
    const result = await askQuestion(question, undefined, { ...options, replyLanguage });
    return { ...result, submitted: true };
  };

  const transcribeWithTiming = async (wavBlob: Blob, turn: VoiceTurn, signal: AbortSignal) => {
    const sttStartAt = performance.now();
    const result = await transcribeVoiceTurn(wavBlob, turn, signal);
    const sttDoneAt = performance.now();
    if (signal.aborted || !result) return null;
    if (showDebugOverlay) {
      setDebugTimings({
        stopToSttMs: Math.round(sttDoneAt - sttStartAt),
        sttToAnswerMs: null,
        answerToFirstAudioMs: null,
      });
    }
    return { ...result, sttDoneAt };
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

  const activeMicCand = selectedMicId
    ? scoredCandidates.find((c) => c.deviceId === selectedMicId)
    : scoredCandidates.find((c) => c.isSystemDefault);
  const isHeadsetActive = isHeadsetOrHeadphoneLabel(activeMicCand?.label || "");

  const handsFree = useHandsFree({
    languageCode,
    deviceId: selectedMicId,
    isHeadsetActive,
    onNearZeroSilence: () => {
      const msg = isHeadsetActive
        ? AUDIO_UI_COPY.headsetNoMicWarning
        : AUDIO_UI_COPY.noInputWarning;
      setDeviceNotice(msg);
      showToast(msg);
    },
    wakeEngineTier: wakeEngineTier ?? "speech-recognition",
    picovoiceAccessKey: process.env.NEXT_PUBLIC_PICOVOICE_ACCESS_KEY,
    sendAudio: async (wavBlob, turn, signal, followUp) => {
      const result = await transcribeWithTiming(wavBlob, turn, signal);
      if (signal.aborted) return { ok: false };
      if (!result) return { ok: false, needsBrowser: true };
      return await submitVoiceTranscript(result.transcript, {
        ...result, fromHandsFree: true, followUp,
      });
    },
    sendTextQuestion: (transcript, followUp) =>
      submitVoiceTranscript(transcript, { fromHandsFree: true, followUp }),
    speakReply: (reply, replyLanguage) => handleSpeak(reply, replyLanguage),
    onWakeDing: playWakeDing,
    onWakePrompt: async () => {
      if (activeTabRef.current === "case") {
        return caseVoiceHandlerRef.current?.onWake() ?? null;
      }
      if (activeTabRef.current === "lawyer") {
        return lawyerVoiceHandlerRef.current?.onWake() ?? null;
      }
      return null;
    },
  });

  useEffect(() => {
    activeTabRef.current = activeTab;
    caseVoiceHandlerRef.current?.cancel();
    lawyerVoiceHandlerRef.current?.cancel();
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
    if (
      !settingsLoaded ||
      !healthLoaded ||
      wakeEngineTier === null ||
      startupCheckedRef.current
    ) {
      return;
    }
    startupCheckedRef.current = true;

    if (health.vertexLiveConfigured) {
      return;
    }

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
  }, [settingsLoaded, healthLoaded, wakeEngineTier, isSecureContextOk]);

  useEffect(() => {
    if (!awaitingFirstGesture || health.vertexLiveConfigured) return;

    const onFirstGesture = () => {
      unlockAudioPlayback();
      setAwaitingFirstGesture(false);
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
    if (useVertexHandsFree) {
      if (handsFree.snapshot.enabled) {
        void handsFree.turnOff();
      }
      if (vertexLiveActive) {
        endLiveVoice();
      } else {
        if (activeTab !== "voice") {
          setActiveTab("voice");
        }
        void handleOpenVertexLive();
      }
      return;
    }
    if (handsFree.snapshot.enabled) {
      if (vertexLiveActive) {
        if (vertexLiveSessionRef.current) {
          vertexLiveSessionRef.current.stop();
          vertexLiveSessionRef.current = null;
        }
        vertexLiveOpeningRef.current = false;
        manualModeActiveRef.current = false;
        resetVertexLiveUi();
      }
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

    if (sttConfigured) {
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
        handle.stop();
      };
      return;
    }

    cleanup();
  };

  const resetVertexLiveUi = () => {
    setVertexLiveActive(false);
    setVertexLiveStatus("closed");
    setVertexLiveMuted(false);
    setVertexLiveVolume(0);
    setVertexLiveSpeechDetected(false);
    setVertexLiveHanging(false);
    setVertexLiveRetry(false);
    vertexLiveDraftRef.current = "";
    setVertexLiveUserText("");
    setVertexLiveAssistantText("");
  };

  const handleCloseVertexLive = () => {
    vertexLiveGenerationRef.current++;
    vertexLiveOpeningRef.current = false;
    if (vertexLiveSessionRef.current) {
      const s = vertexLiveSessionRef.current;
      vertexLiveSessionRef.current = null;
      s.stop();
    }
    resetVertexLiveUi();
    if (manualModeActiveRef.current) {
      manualModeActiveRef.current = false;
      handsFree.resumeAfterManualMic();
    }
  };

  const resetChatVoice = () => {
    chatViewGenerationRef.current++;
    stopSpeaking();
    manualRequestRef.current?.abort();
    manualRequestRef.current = null;
    void wavRecorderRef.current?.abort();
    wavRecorderRef.current = null;
    browserSpeechRef.current?.abort();
    browserSpeechRef.current = null;
    handleCloseVertexLive();
    void handsFree.cancelActiveTurnToWaiting();
    setVoiceState("idle");
    setSpeakingMessageId(null);
    setManualCaptureNotice(undefined);
    setManualHanging(false);
    setManualRms(0);
    setVertexLiveFallbackNotice(null);
    setSavedVoiceDraft("");
    setVoiceDraftChoiceOpen(false);
  };

  const endLiveVoice = () => {
    const draft = vertexLiveDraftRef.current || savedVoiceDraft;
    handleCloseVertexLive();
    if (draft) {
      setTextInput((previous) => [previous.trim(), draft].filter(Boolean).join("\n"));
    }
    setVertexLiveFallbackNotice(null);
    setSavedVoiceDraft("");
    setVoiceDraftChoiceOpen(false);
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const submitComposer = () => {
    if (!textInput.trim() && !attachedFile) return;
    const draft = vertexLiveDraftRef.current || savedVoiceDraft;
    if (draft) {
      handleCloseVertexLive();
      setSavedVoiceDraft(draft);
      setVoiceDraftChoiceOpen(true);
      return;
    }
    if (vertexLiveActive && (vertexLiveSpeechDetected || vertexLiveStatus === "waiting")) {
      setVoiceDraftChoiceOpen(true);
      return;
    }
    void askQuestion(textInput);
  };

  const handleComposerKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  };

  const discardDraftAndSend = () => {
    setSavedVoiceDraft("");
    setVoiceDraftChoiceOpen(false);
    setVertexLiveFallbackNotice(null);
    void askQuestion(textInput);
  };

  const handleToggleVertexLiveMute = () => {
    const nextMuted = !vertexLiveMuted;
    setVertexLiveMuted(nextMuted);
    vertexLiveSessionRef.current?.setMuted(nextMuted);
  };

  const handleVertexLiveTurnComplete = ({
    userText,
    assistantText,
  }: {
    userText: string;
    assistantText: string;
  }) => {
    const cleanUser = userText.trim();
    const cleanAssistant = assistantText.trim();
    vertexLiveDraftRef.current = "";
    setSavedVoiceDraft("");
    setVoiceDraftChoiceOpen(false);
    setVertexLiveUserText("");
    setVertexLiveAssistantText("");
    if (!cleanUser && !cleanAssistant) return;

    const chatId = activeChatIdRef.current || `chat-${Date.now()}`;
    if (!activeChatIdRef.current) {
      activeChatIdRef.current = chatId;
      setActiveChatId(chatId);
    }

    const now = Date.now();
    setMessages((prev) => {
      const next = [...prev];
      const last = next[next.length - 1];
      if (cleanUser) {
        if (last && last.role === "user" && last.kind !== "case-card") {
          const mergedText = `${last.text.trim()} ${cleanUser}`.trim();
          next[next.length - 1] = {
            ...last,
            text: mergedText,
            emergency: Boolean(last.emergency || hasEmergencySignal(mergedText)),
          };
        } else {
          next.push({
            id: `${now}-u`,
            role: "user",
            text: cleanUser,
            emergency: hasEmergencySignal(cleanUser),
            timestamp: now,
          });
        }
      }
      if (cleanAssistant) {
        next.push({
          id: `${now + 1}-a`,
          role: "assistant",
          text: cleanAssistant,
          provider: "gemini",
          emergency: hasEmergencySignal(`${cleanUser} ${cleanAssistant}`),
          replyLanguage: languageCode,
          timestamp: now + 1,
        });
      }
      syncSessionChat(
        chatId,
        activeTopic,
        next,
        loadedCase,
        hiddenCaseContext
      );
      return next;
    });
  };

  const vertexLiveTurnCompleteRef = useRef(handleVertexLiveTurnComplete);
  vertexLiveTurnCompleteRef.current = handleVertexLiveTurnComplete;

  const handleVertexLiveFallback = () => {
    handleCloseVertexLive();
    setVertexLiveFallbackNotice(t("liveVoice.fallbackNotice"));
  };

  const handleOpenVertexLive = async () => {
    if (vertexLiveOpeningRef.current || vertexLiveSessionRef.current) {
      return;
    }
    const generation = ++vertexLiveGenerationRef.current;
    const sessionIsCurrent = () => generation === vertexLiveGenerationRef.current;
    vertexLiveOpeningRef.current = true;
    unlockAudioPlayback();
    setErrorMsg(null);
    setVertexLiveFallbackNotice(null);
    setManualCaptureNotice(undefined);

    if (!isSecureContextOk) {
      vertexLiveOpeningRef.current = false;
      setErrorMsg("Microphone needs a secure connection (HTTPS)");
      return;
    }

    setVertexLiveActive(true);
    setVertexLiveStatus("connecting");
    if (handsFree.snapshot.enabled) {
      manualModeActiveRef.current = true;
      await handsFree.cancelActiveTurnToWaiting();
      if (!sessionIsCurrent()) return;
      await handsFree.pauseForManualMic();
      if (!sessionIsCurrent()) return;
    }

    if (voiceState === "speaking" || handsFree.snapshot.state === "SPEAKING") {
      handleStopSpeaking();
    } else {
      stopSpeaking();
    }

    const recentHistory = messages
      .filter((m) => m.kind !== "case-card" && m.text.trim().length > 0)
      .slice(-8)
      .map((m) => ({ role: m.role, text: m.text }));

    const handle = createVertexLiveSession({
      languageCode,
      voiceGender: settings.voiceGender,
      topic: activeTopic,
      history: recentHistory,
      deviceId: selectedMicId,
      wsUrl: health.vertexLiveWsUrl,
      onStatusChange: (nextStatus) => {
        if (!sessionIsCurrent()) return;
        setVertexLiveStatus(nextStatus);
        if (nextStatus === "closed") {
          if (vertexLiveDraftRef.current) setSavedVoiceDraft(vertexLiveDraftRef.current);
          setVoiceDraftChoiceOpen(false);
          vertexLiveOpeningRef.current = false;
          vertexLiveSessionRef.current = null;
          resetVertexLiveUi();
          if (manualModeActiveRef.current) {
            manualModeActiveRef.current = false;
            handsFree.resumeAfterManualMic();
          }
        }
      },
      onVolume: (rms) => {
        if (!sessionIsCurrent()) return;
        setVertexLiveVolume(Math.min(1, rms * 6));
      },
      onSpeechActivity: ({ detected, hanging }) => {
        if (!sessionIsCurrent()) return;
        setVertexLiveSpeechDetected(detected);
        setVertexLiveHanging(hanging);
        if (detected) setVertexLiveRetry(false);
      },
      onRetry: () => {
        if (!sessionIsCurrent()) return;
        if (vertexLiveDraftRef.current) setSavedVoiceDraft(vertexLiveDraftRef.current);
        vertexLiveDraftRef.current = "";
        setVertexLiveUserText("");
        setVertexLiveAssistantText("");
        setVertexLiveRetry(true);
      },
      onTranscriptUpdate: ({ userText, assistantText }) => {
        if (!sessionIsCurrent()) return;
        vertexLiveDraftRef.current = userText;
        setVertexLiveUserText(userText);
        setVertexLiveAssistantText(assistantText);
      },
      onTurnComplete: ({ userText, assistantText }) => {
        if (sessionIsCurrent()) vertexLiveTurnCompleteRef.current({ userText, assistantText });
      },
      onFallback: () => {
        if (sessionIsCurrent()) handleVertexLiveFallback();
      },
      onError: () => {
        if (sessionIsCurrent()) setErrorMsg(t("liveVoice.micError"));
      },
    });

    if (!sessionIsCurrent()) return;
    vertexLiveSessionRef.current = handle;
    vertexLiveOpeningRef.current = false;
  };

  useEffect(() => {
    if (
      handsFree.snapshot.state === "WAKE_HEARD" &&
      health.vertexLiveConfigured &&
      activeTab === "voice" &&
      !vertexLiveActive &&
      !vertexLiveFallbackNotice
    ) {
      void handleOpenVertexLive();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    handsFree.snapshot.state,
    health.vertexLiveConfigured,
    activeTab,
    vertexLiveActive,
    vertexLiveFallbackNotice,
  ]);

  const handleMicToggle = async (mode: "default" | "record" = "default") => {
    unlockAudioPlayback();

    if (!isSecureContextOk) {
      setErrorMsg(t("chat.voiceRetry"));
      return;
    }

    if (vertexLiveActive) {
      endLiveVoice();
      return;
    }

    if (
      !manualRequestRef.current &&
      (handsFree.snapshot.state === "RECORDING" || handsFree.snapshot.state === "FOLLOW_UP")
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

    if (voiceState === "listening" || manualRequestRef.current) {
      browserSpeechRef.current?.stop();
      await wavRecorderRef.current?.stop();
      return;
    }

    if (voiceState === "thinking" || handsFree.snapshot.state === "SENDING") return;

    setErrorMsg(null);
    setManualCaptureNotice(undefined);
    if (
      mode !== "record" &&
      activeTab === "voice" &&
      health.vertexLiveConfigured &&
      !vertexLiveFallbackNotice
    ) {
      await handleOpenVertexLive();
      return;
    }

    const request = new AbortController();
    manualRequestRef.current = request;
    const turn = createVoiceTurn("manual");
    const isCurrent = () => manualRequestRef.current === request && !request.signal.aborted;
    const finishManualTurn = () => {
      manualRequestRef.current = null;
      browserSpeechRef.current = null;
      setVoiceState("idle");
      if (manualModeActiveRef.current) {
        manualModeActiveRef.current = false;
        handsFree.resumeAfterManualMic();
      }
    };
    const retry = (reason: string) => {
      if (!isCurrent()) return;
      turn.log("drop", { reason });
      setManualCaptureNotice("retry");
      finishManualTurn();
    };

    const submit = async (transcript: string, result?: Awaited<ReturnType<typeof transcribeWithTiming>>) => {
      if (!isCurrent()) return;
      setManualCaptureNotice(undefined);
      setVoiceState("thinking");
      try {
        const sent = await submitVoiceTranscript(transcript, result ?? undefined);
        if (!sent.submitted) retry(sent.filterRejected ? "filtered" : "submission-failed");
      } catch {
        retry("submission-failed");
      } finally {
        if (isCurrent()) finishManualTurn();
      }
    };

    const startBrowser = (repeat: boolean) => {
      if (!isCurrent()) return;
      setManualCaptureNotice(repeat ? "repeat" : undefined);
      setVoiceState("listening");
      browserSpeechRef.current = startBrowserSpeechRecognition(
        languageCode,
        (transcript) => {
          if (!isCurrent()) return;
          browserSpeechRef.current = null;
          void submit(transcript);
        },
        retry,
        { log: turn.log, onHangover: (value) => isCurrent() && setManualHanging(value) }
      );
    };

    if (handsFree.snapshot.enabled) {
      manualModeActiveRef.current = true;
      await handsFree.pauseForManualMic();
      if (!isCurrent()) return;
    }
    stopSpeaking();
    setSecondsElapsed(0);
    setVoiceState("listening");

    if (healthLoaded && !sttConfigured) {
      startBrowser(false);
      return;
    }

    turn.log("captureStart", { provider: "wav" });
    try {
      const recorder = await startMediaRecorderVadCapture({
        deviceId: selectedMicIdRef.current,
        onDeviceFallback: () => showToast(t("chat.voiceDeviceFallback")),
        onTick: (sec) => isCurrent() && setSecondsElapsed(sec),
        onVolume: (rms) => isCurrent() && setManualRms(rms),
        onHangover: (value) => isCurrent() && setManualHanging(value),
        onSpeechOnset: () => turn.log("speechOnset", { provider: "wav" }),
        onComplete: async (capture) => {
          const reason = capture.reason === "manual-stop" ? "manual" : capture.reason;
          turn.log("endpoint", { reason, audioDurationMs: capture.audioDurationMs });
          if (!isCurrent()) {
            turn.log("drop", { reason: "cancelled" });
            return;
          }
          wavRecorderRef.current = null;
          if (capture.wavBlob.size < MIN_WAV_BYTES) {
            retry(reason === "no-speech" ? "no-speech" : "empty-audio");
            return;
          }
          setVoiceState("thinking");
          const result = await transcribeWithTiming(capture.wavBlob, turn, request.signal);
          if (!isCurrent()) return;
          if (result) await submit(result.transcript, result);
          else startBrowser(true);
        },
      });
      if (!isCurrent()) {
        await recorder.abort();
        return;
      }
      wavRecorderRef.current = recorder;
      void refreshAudioDevices(false);
    } catch {
      if (isWebSpeechSupported()) startBrowser(false);
      else retry("microphone");
    }
  };

  const executeClearData = () => {
    setRecordsClearSignal((n) => n + 1);
    setLawyerClearSignal((n) => n + 1);
    setLawyerPrefill(null);
    void fetch("/api/lawyers/search", { method: "DELETE" }).catch(() => {});
    void handsFree.turnOff();
    resetChatVoice();
    setMessages([]);
    setSessionChats([]);
    setCyberChat(initialCyberChatState());
    setCyberDrawerOpen(false);
    setLawyerSession(null);
    setLawyerOfferDismissed(false);
    void fetch("/api/lawyers/search", { method: "DELETE" }).catch(() => {});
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
  const effectiveHandsFreeOn = useVertexHandsFree
    ? vertexLiveActive
    : handsFree.snapshot.enabled;
  const baseVoiceUiState = deriveVoiceUiState(
    voiceState,
    handsFree.snapshot.state
  );
  const voiceUiState = vertexLiveActive
    ? vertexLiveStatus === "speaking"
      ? "speaking"
      : vertexLiveStatus === "connecting" || vertexLiveStatus === "waiting"
      ? "thinking"
      : "listening"
    : baseVoiceUiState;
  const vertexLiveStatusLabel =
    vertexLiveStatus === "connecting"
      ? t("liveVoice.connecting")
      : vertexLiveStatus === "waiting"
      ? t("liveVoice.waiting")
      : vertexLiveStatus === "speaking"
      ? t("liveVoice.speaking")
      : vertexLiveStatus === "muted" || vertexLiveMuted
      ? t("liveVoice.muted")
      : vertexLiveRetry
      ? t("chat.voiceRetry")
      : vertexLiveHanging
      ? t("chat.stillListening")
      : t("liveVoice.listening");
  const isHandsFreeRecording =
    handsFree.snapshot.state === "RECORDING" ||
    handsFree.snapshot.state === "FOLLOW_UP";
  const activeSecondsElapsed = isHandsFreeRecording
    ? handsFree.snapshot.secondsElapsed
    : secondsElapsed;

  const voiceStatusLabel = () => {
    if (vertexLiveActive) {
      return vertexLiveStatusLabel;
    }
    switch (voiceUiState) {
      case "listening":
        if (manualRequestRef.current ? manualHanging : handsFree.snapshot.hanging) {
          return t("chat.stillListening");
        }
        if (manualCaptureNotice === "repeat" || handsFree.snapshot.captureNotice === "repeat") {
          return t("chat.voiceRepeat");
        }
        return t("chat.listeningStatus");
      case "thinking":
        return t("chat.thinking");
      case "speaking":
        return t("chat.speakingHint");
      default:
        return "";
    }
  };

  const renderCaptureStatus = () => {
    const retry = manualCaptureNotice === "retry" || handsFree.snapshot.captureNotice === "retry";
    const isHandsFree = !manualRequestRef.current && handsFree.snapshot.enabled;
    if (retry && voiceUiState === "idle") {
      return (
        <p
          data-testid={isHandsFree ? "hands-free-status-pill" : undefined}
          role="status"
          className="mb-2 rounded-xl bg-[#FFFBEB] px-4 py-2 text-sm text-[#92400E]"
        >
          {t("chat.voiceRetry")}
        </p>
      );
    }
    if (vertexLiveActive || voiceUiState !== "listening" ||
      (!manualRequestRef.current && !isHandsFreeRecording)) return null;

    const level = manualRequestRef.current ? manualRms : handsFree.snapshot.debug.volumeLevel;
    const browserCapture = manualRequestRef.current
      ? Boolean(browserSpeechRef.current) : handsFree.snapshot.browserCapture;
    const countdown = getCountdownState(activeSecondsElapsed, true, MAX_RECORDING_SECONDS);
    return (
      <div
        data-testid={isHandsFree ? "hands-free-status-pill" : undefined}
        className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#E8EDF9] px-3 py-2 text-sm text-[#1F3A8A]"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span role="status">{voiceStatusLabel()}</span>
          {!browserCapture && (
            <meter
              className="h-2 w-16"
              aria-label={t("chat.voiceLevel")}
              min={0}
              max={1}
              value={Math.min(1, level * 12)}
            />
          )}
          {countdown.showCountdown && (
            <span>{t("chat.tenSecondsLeft")} ({countdown.secondsLeft}s)</span>
          )}
        </div>
        <button
          type="button"
          onClick={() => void handleMicToggle()}
          className="min-h-9 rounded-full bg-white px-3 font-semibold ring-1 ring-[#1F3A8A]/20"
        >
          {t("chat.sendVoice")}
        </button>
      </div>
    );
  };

  const renderVertexLiveCaptureStatus = () => {
    if (!vertexLiveActive) return null;
    const connecting = vertexLiveStatus === "connecting";
    const canSend = vertexLiveSpeechDetected &&
      (vertexLiveStatus === "listening" || vertexLiveStatus === "muted");
    const actionClass = "min-h-10 rounded-full bg-white px-3 font-semibold ring-1 ring-[#1F3A8A]/20 disabled:opacity-50 sm:min-h-9";

    return (
      <section
        aria-label={t("liveVoice.buttonLabel")}
        className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#E8EDF9] px-3 py-2 text-sm text-[#1F3A8A]"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span role="status" className="font-medium">{vertexLiveStatusLabel}</span>
          {!connecting && !vertexLiveMuted && (
            <meter className="h-2 w-16" aria-label={t("chat.voiceLevel")} min={0} max={1} value={vertexLiveVolume} />
          )}
          {vertexLiveMuted && (vertexLiveStatus === "waiting" || vertexLiveStatus === "speaking") && (
            <span>{t("liveVoice.muted")}</span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={connecting}
            onClick={handleToggleVertexLiveMute}
            className={actionClass}
          >
            {vertexLiveMuted ? t("liveVoice.unmute") : t("liveVoice.mute")}
          </button>
          <button
            type="button"
            disabled={!canSend}
            onClick={() => vertexLiveSessionRef.current?.sendAudioTurn()}
            className={actionClass}
          >
            {t("chat.sendVoice")}
          </button>
          <button type="button" onClick={endLiveVoice} className={actionClass}>
            {t("liveVoice.endSession")}
          </button>
        </div>
      </section>
    );
  };

  const renderVoiceRecovery = () => {
    const draft = vertexLiveUserText || savedVoiceDraft;
    const showDraftChoice = voiceDraftChoiceOpen;
    if (!showDraftChoice && (!vertexLiveFallbackNotice || voiceUiState !== "idle")) return null;

    const actionClass = "min-h-10 rounded-full bg-white px-3 text-sm font-semibold text-[#1F3A8A] ring-1 ring-amber-900/15 hover:bg-amber-100 sm:min-h-9";
    return (
      <div className="mb-2 space-y-2 rounded-xl bg-[#FFFBEB] px-3 py-2 text-sm text-[#92400E]">
        <p role="status">
          {showDraftChoice
            ? t(draft ? "liveVoice.unsentDraft" : "liveVoice.draftProcessing")
            : vertexLiveFallbackNotice}
        </p>
        {showDraftChoice && draft && <p className="line-clamp-3 whitespace-pre-wrap">{draft}</p>}
        <div className="flex flex-wrap gap-2">
          {showDraftChoice ? (
            <>
              <button
                type="button"
                disabled={!draft}
                onClick={endLiveVoice}
                className={`${actionClass} disabled:opacity-50`}
              >
                {t("liveVoice.useDraft")}
              </button>
              <button type="button" onClick={discardDraftAndSend} className={actionClass}>
                {t("liveVoice.discardDraft")}
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => void handleOpenVertexLive()} className={actionClass}>
                {t("liveVoice.retryLive")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setVertexLiveFallbackNotice(null);
                  void handleMicToggle("record");
                }}
                className={actionClass}
              >
                {t("liveVoice.recordQuestion")}
              </button>
              <button type="button" onClick={endLiveVoice} className={actionClass}>
                {t("liveVoice.typeInstead")}
              </button>
            </>
          )}
        </div>
      </div>
    );
  };

  const renderWaveformBars = (heights: number[], keyPrefix: string) => {
    const isActive =
      voiceUiState === "listening" || voiceUiState === "speaking";
    const useLiveVol =
      voiceUiState === "listening" &&
      (Boolean(manualRequestRef.current) || isHandsFreeRecording || (vertexLiveActive && !vertexLiveMuted)) &&
      !prefersReducedMotion;
    const liveGain = vertexLiveActive
      ? Math.min(1, 0.25 + vertexLiveVolume * 1.1)
      : Math.min(1, 0.28 + (manualRequestRef.current ? manualRms : handsFree.snapshot.debug.volumeLevel) * 12);

    return (
      <div className="hidden items-center gap-1 min-[360px]:flex sm:gap-1.5" aria-hidden="true">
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

  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsOnline(navigator.onLine);
    const handleOnline = () => {
      setIsOnline(true);
      if (handsFree.snapshot.state === "PAUSED" && handsFree.snapshot.pauseReason === "network") {
        void handsFree.resume();
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const renderHandsFreeStatusContent = (defaultIdleText: string) => {
    const hf = handsFree.snapshot;
    if (voiceUiState !== "idle") {
      return <span>{voiceStatusLabel()}</span>;
    }
    if (!isOnline) {
      return <span className="font-semibold text-[#92400E]">{AUDIO_UI_COPY.statusOffline}</span>;
    }
    if (awaitingFirstGesture && settings.handsFreeDefault) {
      return (
        <button
          type="button"
          onClick={enableHandsFree}
          className="font-semibold text-[#1F3A8A] underline-offset-2 hover:underline"
        >
          {AUDIO_UI_COPY.statusTapToTurnOn}
        </button>
      );
    }
    const lowerStatus = (hf.statusMessage || "").toLowerCase();
    if (
      hf.pauseReason === "mic-blocked" ||
      lowerStatus.includes("microphone permission") ||
      lowerStatus.includes("microphone is blocked") ||
      lowerStatus.includes("mic blocked")
    ) {
      return (
        <>
          <span className="font-semibold text-[#B42318]">{AUDIO_UI_COPY.statusMicBlocked}</span>
          <button
            type="button"
            onClick={() => void handsFree.resume()}
            className="rounded-full bg-[#1F3A8A] px-2.5 py-0.5 text-[12px] font-semibold text-white hover:bg-[#172D6B]"
          >
            {AUDIO_UI_COPY.retryLabel}
          </button>
        </>
      );
    }
    if (hf.state === "PAUSED") {
      return (
        <>
          <span>{hf.statusMessage || "Hands-free paused"}</span>
          {hf.permissionHint && (
            <span className="text-[12px] text-[#1F3A8A] underline">
              {hf.permissionHint}
            </span>
          )}
          <button
            type="button"
            onClick={() => void handsFree.resume()}
            className="rounded-full bg-[#1F3A8A] px-2.5 py-0.5 text-[12px] font-semibold text-white hover:bg-[#172D6B]"
          >
            {hf.pauseReason === "network" ? AUDIO_UI_COPY.retryLabel : "Resume"}
          </button>
        </>
      );
    }
    if (hf.enabled && hf.state === "WAITING_FOR_WAKE") {
      if (hf.debug.wakeReady) {
        return <span className="font-semibold">{ui.sayWakePhrase}</span>;
      }
      return <span className="font-semibold text-[#475569]">{AUDIO_UI_COPY.statusStarting}</span>;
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
            <span className="text-[12px] text-[#1F3A8A] underline">
              {hf.permissionHint}
            </span>
          )}
        </>
      );
    }
    return <span className="font-semibold">{defaultIdleText}</span>;
  };

  const pageTitle =
    activeTab === "case"
      ? ui.caseStatus
      : activeTab === "records"
      ? ui.checkMyRecords
      : activeTab === "lawyer"
      ? t("nav.findLawyer")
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
      "flex max-lg:min-h-[44px] lg:h-[36px] w-full items-center gap-2 rounded-[8px] px-3 text-left text-[15px] whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]";
    const rowActive =
      "border-l-[3px] border-l-[#1F3A8A] bg-[#E8EDF9] pl-[9px] font-semibold text-[#1F3A8A]";
    const rowIdle =
      "font-medium text-[#0F172A] hover:bg-[#E7E4DD]/50 active:bg-[#E7E4DD]";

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
                className="flex h-[36px] w-[36px] items-center justify-center rounded-[8px] text-[#475569] transition-colors duration-150 hover:bg-[#E7E4DD]/50 hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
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
              className={`flex h-[36px] w-[36px] items-center justify-center rounded-[8px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] ${
                activeKey === "new_chat"
                  ? "bg-[#E8EDF9] text-[#1F3A8A]"
                  : "text-[#0F172A] hover:bg-[#E7E4DD]/50"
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
              className={`flex h-[36px] w-[36px] items-center justify-center rounded-[8px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] ${
                activeKey === "case_status"
                  ? "bg-[#E8EDF9] text-[#1F3A8A]"
                  : "text-[#475569] hover:bg-[#E7E4DD]/50 hover:text-[#0F172A]"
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
              className={`flex h-[36px] w-[36px] items-center justify-center rounded-[8px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] ${
                activeKey === "records"
                  ? "bg-[#E8EDF9] text-[#1F3A8A]"
                  : "text-[#475569] hover:bg-[#E7E4DD]/50 hover:text-[#0F172A]"
              }`}
            >
              <SearchCheck className="h-5 w-5" strokeWidth={1.75} />
            </button>

            <button
              type="button"
              aria-label={t("nav.findLawyer")}
              title={t("nav.findLawyer")}
              aria-current={activeKey === "lawyer" ? "page" : undefined}
              onClick={() => startLawyerFlow()}
              className={`flex h-[36px] w-[36px] items-center justify-center rounded-[8px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] ${
                activeKey === "lawyer"
                  ? "bg-[#E8EDF9] text-[#1F3A8A]"
                  : "text-[#475569] hover:bg-[#E7E4DD]/50 hover:text-[#0F172A]"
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
              className={`flex h-[36px] w-[36px] items-center justify-center rounded-[8px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] ${
                activeKey === "help"
                  ? "bg-[#E8EDF9] text-[#1F3A8A]"
                  : "text-[#475569] hover:bg-[#E7E4DD]/50 hover:text-[#0F172A]"
              }`}
            >
              <HelpCircle className="h-5 w-5" strokeWidth={1.75} />
            </button>
          </div>

          <div className="flex w-full flex-col items-center gap-1 border-t border-[#E7E4DD] p-2">
            <button
              type="button"
              aria-current={activeKey === "settings" ? "page" : undefined}
              onClick={() => setActiveTab("settings")}
              aria-label={ui.settings}
              title={ui.settings}
              className={`flex h-[36px] w-[36px] items-center justify-center rounded-[8px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] ${
                activeKey === "settings"
                  ? "bg-[#E8EDF9] text-[#1F3A8A]"
                  : "text-[#475569] hover:bg-[#E7E4DD]/50 hover:text-[#0F172A]"
              }`}
            >
              <Settings className="h-5 w-5" strokeWidth={1.75} />
            </button>

            <button
              type="button"
              onClick={() => {
                setSidebarExpanded(true);
                setConfirmClear(true);
              }}
              aria-label={ui.clearData}
              title={ui.clearData}
              className="flex h-[36px] w-[36px] items-center justify-center rounded-[8px] text-[#475569] transition-colors duration-150 hover:bg-[#E7E4DD]/50 hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
            >
              <Trash2 className="h-5 w-5" strokeWidth={1.75} />
            </button>

            <button
              type="button"
              aria-current={activeKey === "privacy" ? "page" : undefined}
              onClick={() => setActiveTab("privacy")}
              aria-label={ui.privacyAbout}
              title={ui.privacyAbout}
              className={`flex h-[36px] w-[36px] items-center justify-center rounded-[8px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] ${
                activeKey === "privacy"
                  ? "bg-[#E8EDF9] text-[#1F3A8A]"
                  : "text-[#475569] hover:bg-[#E7E4DD]/50 hover:text-[#0F172A]"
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
            className="flex min-h-[44px] flex-1 cursor-pointer items-center gap-2.5 rounded-[8px] px-2 text-left transition-colors duration-150 hover:bg-[#E7E4DD]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
          >
            <img
              src="/kyr-logo.png"
              alt={t("nav.appName")}
              width={34}
              height={34}
              style={{ width: 34, height: 34 }}
              className="shrink-0 rounded-[8px] bg-white object-contain p-0.5 ring-1 ring-slate-900/10"
            />
            <span className="text-[18px] font-bold tracking-tight text-[#0F172A]">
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
              className="flex h-11 w-11 items-center justify-center rounded-[8px] text-[#475569] transition-colors duration-150 hover:bg-[#E7E4DD]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
            >
              <X className="h-5 w-5" strokeWidth={1.75} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSidebarExpanded(false)}
              aria-label={t("nav.collapseSidebar")}
              title={t("nav.collapseSidebar")}
              className="flex h-[36px] w-[36px] items-center justify-center rounded-[8px] text-[#475569] transition-colors duration-150 hover:bg-[#E7E4DD]/50 hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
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
              <Plus className="h-5 w-5 shrink-0 text-[#1F3A8A]" strokeWidth={1.75} />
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
              aria-current={activeKey === "lawyer" ? "page" : undefined}
              onClick={() => startLawyerFlow()}
              className={`${rowBase} ${
                activeKey === "lawyer" ? rowActive : rowIdle
              }`}
            >
              <Scale className="h-5 w-5 shrink-0" strokeWidth={1.75} />
              <span className="truncate">{t("nav.findLawyer")}</span>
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
            <div className="mt-6">
              <p className="px-3 text-[13px] font-medium text-[#6B6860]">
                {ui.recent}
              </p>
              {sessionChats.length === 0 ? (
                <p className="mt-1 px-3 text-[13px] text-[#6B6860]">
                  {ui.recentEmpty}
                </p>
              ) : (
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
        <div className="mt-auto shrink-0 space-y-0.5 border-t border-[#E7E4DD] p-2">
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

          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className={`${rowBase} ${rowIdle}`}
            >
              <Trash2
                className="h-5 w-5 shrink-0 text-[#475569]"
                strokeWidth={1.75}
              />
              <span className="truncate">{ui.clearData}</span>
            </button>
          ) : (
            <div className="rounded-[8px] border border-[#E7E4DD] bg-white p-2">
              <p className="text-[13px] font-medium text-[#0F172A]">
                {ui.clearConfirm}
              </p>
              <div className="mt-1.5 flex gap-2">
                <button
                  type="button"
                  onClick={executeClearData}
                  className="min-h-[44px] flex-1 rounded-[8px] bg-[#B42318] py-1 text-[13px] font-semibold text-white hover:bg-[#911B12] lg:min-h-[34px]"
                >
                  {ui.clear}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="min-h-[44px] flex-1 rounded-[8px] border border-[#E7E4DD] bg-[#FAFAF9] py-1 text-[13px] font-medium text-[#0F172A] hover:bg-[#E7E4DD]/50 lg:min-h-[34px]"
                >
                  {ui.cancel}
                </button>
              </div>
            </div>
          )}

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
        <div className="w-full pt-2">
          {renderCaptureStatus()}
          {renderVoiceRecovery()}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitComposer();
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
            className={`rounded-2xl border bg-white px-3 py-2.5 shadow-[0_4px_24px_rgb(15,23,42,0.06)] transition-shadow duration-150 focus-within:border-[#1F3A8A]/40 focus-within:shadow-[0_8px_30px_rgb(31,58,138,0.1)] ${
              isDraggingFile ? "border-[#1F3A8A] ring-2 ring-[#1F3A8A]/20" : "border-slate-200/80"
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
              <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-[#F3F1EB] px-3 py-2 text-[13px] text-[#0F172A]">
                <div className="flex min-w-0 items-center gap-2">
                  <FileText
                    className="h-5 w-5 shrink-0 text-[#1F3A8A]"
                    strokeWidth={1.75}
                  />
                  <span className="truncate font-medium">
                    {attachedFile.name}
                  </span>
                  <span className="shrink-0 text-[#6B6860] tabular-nums">
                    ({Math.max(1, Math.round(attachedFile.size / 1024))} KB)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setAttachedFile(null)}
                  aria-label={t("chat.removeAttachment")}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#475569] hover:bg-white hover:text-[#0F172A] sm:h-7 sm:w-7"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap sm:gap-2.5">
              <label htmlFor="kyr-composer" className="sr-only">
                {ui.orTypeQuestion}
              </label>
              <textarea
                ref={textareaRef}
                id="kyr-composer"
                rows={1}
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                onKeyDown={handleComposerKeyDown}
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
                className={`order-1 min-h-[44px] w-full min-w-0 resize-none bg-transparent px-1 py-2 text-[16px] text-[#0F172A] placeholder:text-[#64748B] focus:outline-none sm:order-3 sm:min-h-[36px] sm:w-auto sm:flex-1 sm:px-0 sm:py-1.5 sm:text-[15px] ${
                  isIndic ? "indic-reading" : ""
                }`}
              />

              <button
                type="button"
                disabled={voiceState === "thinking"}
                onClick={() => fileInputRef.current?.click()}
                aria-label={t("chat.attachFile")}
                title={t("chat.attachFile")}
                className="order-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F8FAFC] text-[#475569] transition-colors duration-150 hover:bg-[#E8EDF9] hover:text-[#1F3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] disabled:opacity-50 sm:order-1 sm:h-10 sm:w-10"
              >
                <Paperclip className="h-5 w-5" strokeWidth={1.75} />
              </button>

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
                className="order-4 ml-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#1F3A8A] text-white shadow-xs transition-colors duration-150 hover:bg-[#172D6B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] disabled:bg-[#E8EDF9] disabled:text-[#1F3A8A]/60 disabled:shadow-none sm:order-4 sm:ml-0 sm:h-10 sm:w-10"
              >
                <Send className="h-4 w-4" strokeWidth={2} />
              </motion.button>
            </div>
          </form>

          <p
            lang={languageCode}
            className={`mt-2.5 text-center text-[12px] text-[#64748B] ${
              isIndic ? "tracking-normal" : ""
            }`}
          >
            {ui.disclaimerPrefix}{" "}
            <a
              href="tel:15100"
              className="-my-2 inline-flex min-h-[44px] items-center font-semibold tabular-nums text-[#1F3A8A] underline hover:text-[#172D6B] md:my-0 md:inline md:min-h-0"
            >
              {ui.freeLegalAid}
            </a>
            .
          </p>
        </div>
      );
    }

    return (
      <div className="sticky bottom-0 z-10 bg-[#FAFAF9]/95 pt-2 pb-[max(12px,env(safe-area-inset-bottom))] backdrop-blur-xs">
      {!vertexLiveActive &&
        !useVertexHandsFree &&
        voiceUiState !== "listening" &&
        handsFree.snapshot.captureNotice !== "retry" &&
        (handsFree.snapshot.enabled ||
          Boolean(handsFree.snapshot.statusMessage)) && (
        <div
          data-testid="hands-free-status-pill"
          aria-live="polite"
          className="mb-2 flex justify-center"
        >
          {(() => {
            const hf = handsFree.snapshot;
            const isWakeHeard = hf.state === "WAKE_HEARD";
            const isThinking = hf.state === "SENDING";
            const isSpeaking =
              voiceUiState === "speaking" || hf.state === "SPEAKING";
            const pillStyle = isWakeHeard
              ? "bg-[#DCFCE7] text-[#166534] ring-[#16A34A]/40"
              : hf.state === "PAUSED"
              ? "bg-[#FFFBEB] text-[#92400E] ring-amber-900/20"
              : "bg-white text-[#0F172A] ring-slate-300";

            return (
              <div
                className={`inline-flex flex-wrap items-center gap-2 rounded-full px-3.5 py-1.5 text-[13px] font-medium shadow-2xs ring-1 ${pillStyle}`}
              >
                {isWakeHeard ? (
                  <Check className="h-3.5 w-3.5 shrink-0 text-[#16A34A]" aria-hidden="true" />
                ) : isThinking ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#1F3A8A]" aria-hidden="true" />
                ) : isSpeaking ? (
                  <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#1F3A8A]" aria-hidden="true" />
                ) : hf.state === "PAUSED" ? (
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#92400E]" aria-hidden="true" />
                ) : (
                  <Mic className="h-3.5 w-3.5 shrink-0 text-[#64748B]" aria-hidden="true" />
                )}
                {isWakeHeard ? (
                  <span>{t("chat.wakeHeard")}</span>
                ) : isThinking ? (
                  <span>{t("chat.thinking")}</span>
                ) : isSpeaking ? (
                  <span>{t("chat.speakingHint")}</span>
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
          submitComposer();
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
        className={`rounded-3xl bg-white p-3 shadow-[0_8px_30px_rgb(0,0,0,0.06)] transition-shadow duration-150 focus-within:shadow-[0_12px_36px_rgb(31,58,138,0.1)] focus-within:ring-[#1F3A8A]/25 sm:p-4 ${
          isDraggingFile
            ? "ring-2 ring-[#1F3A8A]"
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
          <div className="mb-3 flex items-center justify-between gap-2 rounded-2xl bg-[#F3F1EB] px-3.5 py-2.5 text-[13px] text-[#0F172A]">
            <div className="flex min-w-0 items-center gap-2.5">
              <FileText
                className="h-5 w-5 shrink-0 text-[#1F3A8A]"
                strokeWidth={1.75}
              />
              <span className="truncate font-medium">{attachedFile.name}</span>
              <span className="shrink-0 text-[#6B6860] tabular-nums">
                ({Math.max(1, Math.round(attachedFile.size / 1024))} KB)
              </span>
            </div>
            <button
              type="button"
              onClick={() => setAttachedFile(null)}
              aria-label={t("chat.removeAttachment")}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#475569] hover:bg-white hover:text-[#0F172A] sm:h-7 sm:w-7"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        )}
        <span aria-live="polite" className="sr-only">
          {speechStoppedAnnouncement}
        </span>

        {renderVoiceRecovery()}

        {serviceDownNotice && (
          <div
            role="status"
            aria-live="polite"
            data-testid="service-down-notice"
            className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#FFFBEB] px-3.5 py-2 text-[13px] font-medium text-[#92400E] ring-1 ring-amber-900/15"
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
                className="min-h-[44px] rounded-full bg-white px-3 py-1 text-[12px] font-semibold text-[#92400E] ring-1 ring-amber-900/20 hover:bg-[#FEF3C7] sm:min-h-0"
              >
                {t("errors.TRY_AGAIN")}
              </button>
            )}
          </div>
        )}

        {renderCaptureStatus()}

        {renderVertexLiveCaptureStatus()}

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
          onKeyDown={handleComposerKeyDown}
          placeholder={sticky ? ui.inputPlaceholder : ui.orTypeQuestion}
          className={`max-h-[132px] w-full resize-none overflow-y-auto bg-transparent text-[16px] text-[#0F172A] placeholder:text-[#64748B] focus:outline-none ${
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
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#FAFAF9] text-[#475569] ring-1 ring-slate-900/10 transition-colors duration-150 hover:bg-[#E8EDF9] hover:text-[#1F3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] disabled:opacity-50"
            >
              <Paperclip className="h-5 w-5" strokeWidth={1.75} />
            </button>
          </div>

          <div className="flex shrink-0 flex-nowrap items-center gap-2">
            {sticky && !vertexLiveActive && (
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
                    className="absolute inset-0 rounded-full bg-[#B42318]/25"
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
                      ? "Listening, tap to stop"
                      : voiceUiState === "speaking"
                      ? t("chat.stopSpeaking")
                      : "Tap to speak"
                  }
                  className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full shadow-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] focus-visible:ring-offset-2 disabled:opacity-50 ${
                    voiceUiState === "listening" || voiceUiState === "speaking"
                      ? "bg-[#B42318] text-white hover:bg-[#911B12]"
                      : voiceUiState === "thinking"
                      ? "bg-[#E2E8F0] text-[#0F172A]"
                      : "bg-[#1F3A8A] text-white hover:bg-[#172D6B]"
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
                            ? "bg-[#16A34A]"
                            : voiceUiState === "listening" ||
                              handsFree.snapshot.state === "RECORDING"
                            ? "bg-[#B42318]"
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
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#1F3A8A] text-white shadow-sm transition-colors duration-150 hover:bg-[#172D6B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] focus-visible:ring-offset-2 disabled:bg-[#E8EDF9] disabled:text-[#1F3A8A]/50 disabled:shadow-none"
            >
              <Send className="h-4 w-4" strokeWidth={2} />
            </motion.button>
          </div>
        </div>
      </form>

      <p
        lang={languageCode}
        className={`mt-2.5 text-center text-[13px] text-[#475569] max-md:text-[12px] ${
          isIndic ? "tracking-normal" : ""
        }`}
      >
        {ui.disclaimerPrefix}{" "}
        <a
          href="tel:15100"
          className="-my-2 inline-flex min-h-[44px] items-center font-semibold tabular-nums text-[#1F3A8A] underline hover:text-[#172D6B] md:my-0 md:inline md:min-h-0"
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
      <div className="kyr-shell-height flex bg-[#FAFAF9] text-[#0F172A]">
        {/* Flush Full-Height Sticky Desktop Sidebar */}
        <aside
          className={`sticky top-0 hidden h-[100dvh] shrink-0 border-r border-[#E7E4DD] bg-[#F3F1EB] transition-[width] duration-150 lg:block ${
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
              className="kyr-safe-top kyr-safe-bottom fixed inset-y-0 left-0 z-50 h-[100dvh] w-[85vw] max-w-[320px] border-r border-[#E7E4DD] bg-[#F3F1EB] md:w-[280px] md:max-w-[280px]"
            >
              {renderSidebarContent(true, false)}
            </aside>
          </div>
        )}

        {/* Main Content (single document scroller) */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Bar */}
          <header className="kyr-safe-top kyr-landscape-compact-header sticky top-0 z-20 flex min-h-12 shrink-0 items-center justify-between gap-1 bg-[#FAFAF9]/95 px-2 py-1 backdrop-blur-xs sm:gap-2 sm:px-4">
            <div className="flex min-w-0 flex-1 items-center gap-0.5 sm:gap-2">
              <button
                ref={menuButtonRef}
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label={t("nav.openMenu")}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[8px] text-[#0F172A] transition-colors duration-150 hover:bg-[#E7E4DD]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] lg:hidden"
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
                      className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-full bg-[#E8EDF9] px-3 text-[12px] font-semibold text-[#1F3A8A] transition-colors hover:bg-[#DCE4F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] md:h-8 md:min-h-0"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {(
                          RECORDS_PAGE_COPY[languageCode] ??
                          RECORDS_PAGE_COPY["en-IN"]
                        ).backToResults}
                      </span>
                    </button>
                    <span className="min-w-0 truncate text-[14px] font-semibold text-[#0F172A]">
                      {messages.some((m) => m.role === "user")
                        ? (
                            RECORDS_PAGE_COPY[languageCode] ??
                            RECORDS_PAGE_COPY["en-IN"]
                          ).caseExplanationTitle
                        : "Case details"}
                    </span>
                  </div>
                ) : (
                  <div className="relative flex min-w-0 max-w-full flex-1 items-center">
                    <span id="topbar-language-label" className="sr-only">
                      {t("nav.selectLanguage")}
                    </span>
                    <Select
                      id="topbar-language-select"
                      ariaLabel={t("nav.selectLanguage")}
                      ariaLabelledBy="topbar-language-label"
                      value={languageCode}
                      lang={languageCode}
                      icon={<Globe className="h-3.5 w-3.5 text-[#1F3A8A]" strokeWidth={1.75} />}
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
                      triggerClassName={`min-h-[44px] md:min-h-[36px] max-w-full min-w-0 rounded-full border border-slate-200 bg-[#F8FAFC] py-1 px-3 text-[13px] font-medium text-[#0F172A] hover:bg-[#E8EDF9] hover:text-[#1F3A8A] ${
                        isIndic ? "tracking-normal" : ""
                      }`}
                    />
                  </div>
                )
              ) : (
                <span className="min-w-0 truncate text-[14px] font-medium text-[#475569]">
                  {pageTitle}
                </span>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1 py-0.5 sm:gap-2">
              {activeTab !== "help" && (
                <button
                  type="button"
                  onClick={() => setActiveTab("help")}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-full bg-[#FDECEA] px-2.5 text-[12px] font-semibold text-[#B42318] ring-1 ring-red-900/15 transition-colors hover:bg-[#FADBD8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] sm:gap-1.5 sm:px-3 sm:text-[13px] md:h-8 md:min-h-0 md:text-[12px]"
                >
                  <Phone className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span className="truncate whitespace-nowrap max-[400px]:max-w-[115px]">{t("help.callForHelpBtn")}</span>
                </button>
              )}

                {/* Phone-only More menu button */}
                <button
                  type="button"
                  onClick={() => setMoreMenuOpen((v) => !v)}
                  aria-expanded={moreMenuOpen}
                  aria-label={t("nav.settings")}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-[#475569] ring-1 ring-slate-900/10 hover:bg-[#F3F1EB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] md:hidden"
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
                        className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] ${
                          hideCaseNames
                            ? "bg-[#1F3A8A] text-white"
                            : "bg-white text-[#475569] ring-1 ring-slate-900/10 hover:bg-[#F3F1EB] hover:text-[#0F172A]"
                        }`}
                      >
                        {hideCaseNames ? (
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {hideCaseNames ? "Names hidden" : "Hide names"}
                        </span>
                      </button>
                    )}
                  {(useVertexHandsFree ||
                    (wakeEngineTier !== null && wakeEngineTier !== "none")) && (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={effectiveHandsFreeOn}
                      onClick={handleHandsFreeToggle}
                      title={ui.handsFreeTooltip}
                      className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] ${
                        effectiveHandsFreeOn
                          ? "bg-[#E8EDF9] text-[#1F3A8A] ring-1 ring-[#1F3A8A]/25"
                          : "bg-white text-[#475569] ring-1 ring-slate-900/10 hover:bg-[#F3F1EB] hover:text-[#0F172A]"
                      }`}
                    >
                      {effectiveHandsFreeOn && (
                        <span
                          className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-[#B42318]"
                          aria-hidden="true"
                        />
                      )}
                      <Mic className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                      <span className="whitespace-nowrap">
                        {effectiveHandsFreeOn
                          ? t("chat.handsFreeOn")
                          : t("chat.handsFreeOff")}
                      </span>
                    </button>
                  )}

                  {!useVertexHandsFree && wakeEngineTier === "none" && (
                    <span className="hidden text-[12px] text-[#475569] md:inline">
                      {t("chat.handsFreeUnavailableBar")}
                    </span>
                  )}

                  <button
                    type="button"
                    aria-pressed={autoSpeak}
                    onClick={() => setAutoSpeak((prev) => !prev)}
                    title={t("chat.voiceRepliesOn")}
                    className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] ${
                      autoSpeak
                        ? "bg-[#E8EDF9] text-[#1F3A8A] ring-1 ring-[#1F3A8A]/25"
                        : "bg-white text-[#475569] ring-1 ring-slate-900/10 hover:bg-[#F3F1EB] hover:text-[#0F172A]"
                    }`}
                  >
                    {autoSpeak ? (
                      <Volume2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    ) : (
                      <VolumeX className="h-3.5 w-3.5" strokeWidth={1.75} />
                    )}
                    <span>
                      {autoSpeak
                        ? t("chat.voiceRepliesOn")
                        : t("chat.voiceRepliesOff")}
                    </span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    void promptInstall().then((opened) => {
                      if (!opened) {
                        showToast(t("chat.pwaInstallHint"));
                      }
                    });
                  }}
                  title={t("chat.pwaInstallApp")}
                  aria-label={t("chat.pwaInstallApp")}
                  className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-[#1F3A8A] ring-1 ring-slate-900/10 transition-colors duration-150 hover:bg-[#E8EDF9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] md:inline-flex"
                >
                  <Download className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </button>

                {activeTab === "voice" && (messages.length > 0 || vertexLiveActive) && (
                  <button
                    type="button"
                    onClick={() => startNewChat(activeTopic)}
                    aria-label={t("nav.newChat")}
                    title={t("nav.newChat")}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[8px] text-[#0F172A] transition-colors duration-150 hover:bg-[#E7E4DD]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] md:hidden"
                  >
                    <Plus className="h-5 w-5" strokeWidth={1.75} />
                  </button>
                )}
              </div>
          </header>

          {/* Workspace */}
          <div className="flex min-w-0 flex-1 flex-col px-4 sm:px-6">
            <main
              className={`mx-auto flex w-full min-w-0 flex-1 flex-col ${
                activeTab === "voice" ? "max-w-[720px]" : "max-w-[1040px]"
              }`}
            >
              {activeTab !== "voice" && renderCaptureStatus()}
              {activeTab === "voice" && (
                <>
                  {messages.length === 0 && !vertexLiveActive ? (
                    <div className="flex flex-1 flex-col justify-between pb-6 pt-2">
                      <div className="space-y-4">
                        {cyberChat.active && (
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2 rounded-2xl bg-white px-4 py-2.5 shadow-2xs ring-1 ring-slate-900/[0.06]">
                              {(() => {
                                const prog = getCyberChatProgress(cyberChat);
                                return (
                                  <span className="text-[14px] font-bold text-[#1F3A8A]">
                                    {t("cyber.guided.capturedProgress", {
                                      answered: String(prog.answered),
                                      total: String(prog.total),
                                    })}
                                  </span>
                                );
                              })()}
                              <button
                                type="button"
                                onClick={() => setCyberDrawerOpen((v) => !v)}
                                className="min-h-[44px] rounded-full bg-[#E8EDF9] px-3.5 text-[14px] font-semibold text-[#1F3A8A]"
                              >
                                {t("cyber.guided.capturedTitle")}
                              </button>
                            </div>
                            {cyberDrawerOpen && (
                              <CapturedDrawer
                                answeredCount={getCyberChatProgress(cyberChat).answered}
                                totalCount={getCyberChatProgress(cyberChat).total}
                                items={getCyberCapturedList(cyberChat)}
                                labels={{
                                  title: t("cyber.guided.capturedTitle"),
                                  progress: t("cyber.guided.capturedProgress", {
                                    answered: String(getCyberChatProgress(cyberChat).answered),
                                    total: String(getCyberChatProgress(cyberChat).total),
                                  }),
                                  empty: t("cyber.guided.capturedEmpty"),
                                  save: t("cyber.guided.saveBtn"),
                                }}
                                onEditItem={(field, val) => {
                                  const existing = cyberChat.answers[field];
                                  const res = commitCyberAnswerInState(
                                    cyberChat,
                                    field,
                                    existing?.label ?? field,
                                    val,
                                    "answered"
                                  );
                                  setCyberChat(res.nextState);
                                  showToast(`${existing?.label ?? field}: ${val}`);
                                }}
                              />
                            )}
                          </div>
                        )}

                        {cyberChat.pausedForTopicSwitch && (
                          <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#1F3A8A]/20 bg-[#E8EDF9]/60 px-4 py-2.5">
                            <span className="text-[14px] font-medium text-[#0F172A]">
                              {t("cyber.pauseBtn")}
                            </span>
                            <button
                              type="button"
                              onClick={() => void askQuestion("Continue fraud details")}
                              className="min-h-[44px] rounded-full bg-[#1F3A8A] px-4 text-[14px] font-semibold text-white"
                            >
                              {t("cyber.flowActions.resume")}
                            </button>
                          </div>
                        )}

                        {loadedCase && (
                          <div className="flex items-center justify-between gap-2 rounded-2xl bg-white px-4 py-3 text-[14px] shadow-[0_2px_12px_rgb(0,0,0,0.03)] ring-1 ring-slate-900/[0.05]">
                            <div className="min-w-0">
                              <span className="font-semibold tabular-nums text-[#1F3A8A]">
                                {loadedCase.cnr}
                              </span>{" "}
                              <span className="text-[#475569]">
                                — {loadedCase.stage}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setLoadedCase(null)}
                              aria-label={t("chat.removeLoadedCase")}
                              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[#475569] hover:bg-slate-100 md:h-8 md:w-8"
                            >
                              <X className="h-5 w-5" strokeWidth={1.75} />
                            </button>
                          </div>
                        )}

                        {voiceFallbackNote && (
                          <div
                            role="status"
                            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#FFFBEB] px-4 py-3 text-[14px] font-medium text-[#92400E] ring-1 ring-amber-900/10"
                          >
                            <span>{voiceFallbackNote}</span>
                            {lastVoiceRetryRef.current && (
                              <button
                                type="button"
                                onClick={() => {
                                  const retry = lastVoiceRetryRef.current;
                                  setForceBrowserVoice(false);
                                  setVoiceFallbackNote(null);
                                  if (retry) {
                                    void handleSpeak(retry.text, retry.lang);
                                  }
                                }}
                                className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-white px-3 text-[13px] font-semibold text-[#1F3A8A] ring-1 ring-amber-900/15 hover:bg-amber-100"
                              >
                                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                                {t("chat.retry")}
                              </button>
                            )}
                          </div>
                        )}

                        {errorMsg && (
                          <div
                            role="alert"
                            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#FDECEA] p-4 text-[14px] font-medium text-[#B42318] ring-1 ring-red-900/10"
                          >
                            <span className="min-w-0 flex-1">{errorMsg}</span>
                            {lastFailedQuestion && (
                              <button
                                type="button"
                                onClick={() =>
                                  void askQuestion(lastFailedQuestion)
                                }
                                className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 text-[13px] font-semibold text-[#B42318] shadow-xs ring-1 ring-red-900/15 hover:bg-red-50 md:min-h-[36px]"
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
                          className="max-w-full px-1 text-[24px] font-semibold leading-[1.35] tracking-normal text-[#0F172A] md:text-[30px]"
                        >
                          {ui.heroTitle}
                        </h1>
                        <p
                          lang={languageCode}
                          className={`mt-1.5 max-w-full px-1 text-[14px] text-[#6B6860] ${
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
                                className="absolute inset-0 rounded-full bg-[#B42318]/25"
                              />
                            )}
                            {voiceUiState === "idle" && (
                              <span
                                aria-hidden="true"
                                className="kyr-calm-idle absolute inset-0 rounded-full bg-[#1F3A8A]/25"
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
                                  ? "Listening, tap to stop"
                                  : voiceUiState === "speaking"
                                  ? "Stop speaking"
                                  : ui.tapToSpeak
                              }
                              style={{
                                boxShadow:
                                  voiceUiState === "listening"
                                    ? "0 0 0 12px #FEE2E2, 0 12px 30px rgba(180,35,24,0.28)"
                                    : voiceUiState === "thinking"
                                    ? "0 0 0 12px #F1F5F9, 0 12px 30px rgba(15,23,42,0.12)"
                                    : "0 0 0 12px #E8EDF9, 0 12px 30px rgba(31,58,138,0.28)",
                              }}
                              className={`kyr-orb-size relative flex items-center justify-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1F3A8A] disabled:opacity-80 ${
                                voiceUiState === "listening"
                                  ? "bg-[#B42318] text-white hover:bg-[#911B12]"
                                  : voiceUiState === "thinking"
                                  ? "bg-[#E2E8F0] text-[#0F172A]"
                                  : "bg-[#1F3A8A] text-white hover:bg-[#172D6B]"
                              }`}
                            >
                              {voiceUiState === "listening" ? (
                                <Square
                                  className="h-7 w-7 fill-current sm:h-8 sm:w-8"
                                  strokeWidth={1.75}
                                />
                              ) : voiceUiState === "thinking" ? (
                                <Loader2
                                  className="h-8 w-8 animate-spin sm:h-9 sm:w-9"
                                  strokeWidth={1.75}
                                />
                              ) : voiceUiState === "speaking" ? (
                                <Volume2
                                  className="h-8 w-8 animate-pulse sm:h-9 sm:w-9"
                                  strokeWidth={1.75}
                                />
                              ) : (
                                <Mic className="h-8 w-8 sm:h-9 sm:w-9" strokeWidth={1.75} />
                              )}
                            </motion.button>
                          </div>

                          {renderWaveformBars(
                            [12, 22, 34, 48, 34, 22, 12],
                            "wr"
                          )}
                        </div>

                        {/* Status Pill */}
                        <div className="kyr-landscape-compact-gap mt-6 flex max-w-full flex-wrap items-center justify-center gap-2">
                          <div
                            aria-live="polite"
                            lang={languageCode}
                            className={`inline-flex max-w-full flex-wrap items-center justify-center gap-2 rounded-full bg-white px-4 py-1.5 text-[13px] font-medium text-[#0F172A] shadow-2xs ring-1 ring-slate-900/[0.06] ${
                              isIndic ? "tracking-normal" : ""
                            }`}
                          >
                            <span
                              className={`h-2 w-2 rounded-full ${
                                voiceUiState === "listening"
                                  ? "animate-pulse bg-[#B42318]"
                                  : voiceUiState === "thinking"
                                  ? "animate-pulse bg-[#1F3A8A]"
                                  : voiceUiState === "speaking"
                                  ? "animate-pulse bg-[#1F3A8A]"
                                  : handsFree.snapshot.enabled &&
                                    handsFree.snapshot.state ===
                                      "WAITING_FOR_WAKE" &&
                                    Boolean(handsFree.snapshot.debug.wakeReady)
                                  ? "animate-pulse bg-[#16A34A]"
                                  : "bg-[#2563EB]"
                              }`}
                            />
                            {renderHandsFreeStatusContent(ui.tapToSpeak)}
                            <span aria-live="polite" className="sr-only">
                              {voiceUiState === "listening"
                                ? t("chat.micStateListening")
                                : t("chat.micStateStopped")}
                            </span>
                          </div>

                        </div>

                        {!useVertexHandsFree && wakeEngineTier === "none" && (
                          <p className="mt-2 text-center text-[12px] text-[#475569] md:hidden">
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
                            className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#1F3A8A] px-4 py-2 text-[13px] font-semibold text-white shadow-sm hover:bg-[#172D6B]"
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
                                <p className="mt-1.5 flex flex-wrap items-center justify-center gap-2 text-[12px] text-[#92400E]">
                                  <span>{deviceNotice}</span>
                                  <button
                                    type="button"
                                    onClick={() => setActiveTab("settings")}
                                    className="font-semibold text-[#1F3A8A] underline"
                                  >
                                    {AUDIO_UI_COPY.openSettingsLabel}
                                  </button>
                                </p>
                              )}

                              {advancedMicOpen && (
                                <div className="mt-3 rounded-2xl bg-white p-3.5 text-left shadow-2xs ring-1 ring-slate-900/[0.06]">
                                  <div className="flex flex-wrap items-center gap-2">
                                      <label
                                        id="handsfree-mic-label"
                                        htmlFor="handsfree-mic-select"
                                        className="text-[12px] font-semibold text-[#475569]"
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
                                        triggerClassName="min-h-[44px] min-w-0 flex-1 rounded-full bg-[#FAFAF9] px-3 py-1.5 text-[12px] font-medium text-[#0F172A] ring-1 ring-slate-900/10 md:min-h-0"
                                      />
                                    <button
                                      type="button"
                                      onClick={() => void handleRunMicTest()}
                                      disabled={micTestRunning}
                                      className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-[#E8EDF9] px-3 text-[12px] font-semibold text-[#1F3A8A] hover:bg-[#DCE4F7] disabled:opacity-60 md:h-8 md:min-h-0"
                                    >
                                      {micTestRunning
                                        ? "Testing (5s)..."
                                        : "Test microphone"}
                                    </button>
                                  </div>

                                  {(micTestRunning || micTestMessage) && (
                                    <div className="mt-2.5 flex items-center gap-3">
                                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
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
                                        <span className="text-[12px] font-medium text-[#0F172A]">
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

                      </motion.div>

                      {renderComposerAndNotice(false)}
                    </div>
                  ) : (
                    /* Active Conversation */
                    <div className="flex flex-1 flex-col justify-between gap-4 pt-2">
                      <div className="space-y-6 pb-24">
                        {cyberChat.active && (
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2 rounded-2xl bg-white px-4 py-2.5 shadow-2xs ring-1 ring-slate-900/[0.06]">
                              {(() => {
                                const prog = getCyberChatProgress(cyberChat);
                                return (
                                  <span className="text-[14px] font-bold text-[#1F3A8A]">
                                    {t("cyber.guided.capturedProgress", {
                                      answered: String(prog.answered),
                                      total: String(prog.total),
                                    })}
                                  </span>
                                );
                              })()}
                              <button
                                type="button"
                                onClick={() => setCyberDrawerOpen((v) => !v)}
                                className="min-h-[44px] rounded-full bg-[#E8EDF9] px-3.5 text-[14px] font-semibold text-[#1F3A8A]"
                              >
                                {t("cyber.guided.capturedTitle")}
                              </button>
                            </div>
                            {cyberDrawerOpen && (
                              <CapturedDrawer
                                answeredCount={getCyberChatProgress(cyberChat).answered}
                                totalCount={getCyberChatProgress(cyberChat).total}
                                items={getCyberCapturedList(cyberChat)}
                                labels={{
                                  title: t("cyber.guided.capturedTitle"),
                                  progress: t("cyber.guided.capturedProgress", {
                                    answered: String(getCyberChatProgress(cyberChat).answered),
                                    total: String(getCyberChatProgress(cyberChat).total),
                                  }),
                                  empty: t("cyber.guided.capturedEmpty"),
                                  save: t("cyber.guided.saveBtn"),
                                }}
                                onEditItem={(field, val) => {
                                  const existing = cyberChat.answers[field];
                                  const res = commitCyberAnswerInState(
                                    cyberChat,
                                    field,
                                    existing?.label ?? field,
                                    val,
                                    "answered"
                                  );
                                  setCyberChat(res.nextState);
                                  showToast(`${existing?.label ?? field}: ${val}`);
                                }}
                              />
                            )}
                          </div>
                        )}

                        {cyberChat.pausedForTopicSwitch && (
                          <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#1F3A8A]/20 bg-[#E8EDF9]/60 px-4 py-2.5">
                            <span className="text-[14px] font-medium text-[#0F172A]">
                              {t("cyber.pauseBtn")}
                            </span>
                            <button
                              type="button"
                              onClick={() => void askQuestion("Continue fraud details")}
                              className="min-h-[44px] rounded-full bg-[#1F3A8A] px-4 text-[14px] font-semibold text-white"
                            >
                              {t("cyber.flowActions.resume")}
                            </button>
                          </div>
                        )}

                        {loadedCase && (
                          <div className="flex items-center justify-between gap-2 rounded-2xl bg-white px-4 py-3 text-[14px] shadow-[0_2px_12px_rgb(0,0,0,0.03)] ring-1 ring-slate-900/[0.05]">
                            <div className="min-w-0">
                              <span className="font-semibold tabular-nums text-[#1F3A8A]">
                                {loadedCase.cnr}
                              </span>{" "}
                              <span className="text-[#475569]">
                                — {loadedCase.stage}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setLoadedCase(null)}
                              aria-label={t("chat.removeLoadedCase")}
                              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[#475569] hover:bg-slate-100 md:h-8 md:w-8"
                            >
                              <X className="h-5 w-5" strokeWidth={1.75} />
                            </button>
                          </div>
                        )}

                        {voiceFallbackNote && (
                          <div
                            role="status"
                            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#FFFBEB] px-4 py-3 text-[14px] font-medium text-[#92400E] ring-1 ring-amber-900/10"
                          >
                            <span>{voiceFallbackNote}</span>
                            {lastVoiceRetryRef.current && (
                              <button
                                type="button"
                                onClick={() => {
                                  const retry = lastVoiceRetryRef.current;
                                  setForceBrowserVoice(false);
                                  setVoiceFallbackNote(null);
                                  if (retry) {
                                    void handleSpeak(retry.text, retry.lang);
                                  }
                                }}
                                className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-white px-3 text-[13px] font-semibold text-[#1F3A8A] ring-1 ring-amber-900/15 hover:bg-amber-100"
                              >
                                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                                {t("chat.retry")}
                              </button>
                            )}
                          </div>
                        )}

                        {errorMsg && (
                          <div
                            role="alert"
                            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#FDECEA] p-4 text-[14px] font-medium text-[#B42318] ring-1 ring-red-900/10"
                          >
                            <span className="min-w-0 flex-1">{errorMsg}</span>
                            {lastFailedQuestion && (
                              <button
                                type="button"
                                onClick={() =>
                                  void askQuestion(lastFailedQuestion)
                                }
                                className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 text-[13px] font-semibold text-[#B42318] shadow-xs ring-1 ring-red-900/15 hover:bg-red-50 md:min-h-[36px]"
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
                            if (msg.kind === "lawyer-card" && msg.lawyerCard) {
                              return (
                                <div key={msg.id} className="flex justify-start">
                                  <div className="w-full max-w-[92%] rounded-2xl bg-white p-4 shadow-[0_2px_12px_rgb(0,0,0,0.04)] ring-1 ring-slate-900/[0.06] sm:max-w-[85%]">
                                    <p className="text-sm leading-relaxed text-[var(--ink)]">{msg.text}</p>
                                    <LawyerChatCards
                                      reply={msg.lawyerCard}
                                      onQuickReply={(txt) => void askQuestion(txt)}
                                    />
                                  </div>
                                </div>
                              );
                            }

                            if (msg.kind === "cyber-card" && msg.cyberCard) {
                              const isLatestCyber = msgIndex === messages.length - 1;
                              return (
                                <div key={msg.id} className="flex justify-start">
                                  <div className="w-full max-w-[92%] rounded-2xl bg-white p-4 shadow-[0_2px_12px_rgb(0,0,0,0.04)] ring-1 ring-slate-900/[0.06] sm:max-w-[85%]">
                                    <CyberChatCards
                                      reply={msg.cyberCard}
                                      isLatest={isLatestCyber}
                                      onSelectChip={(chip) => void askQuestion(chip)}
                                      onEditCaptured={(field, val) => {
                                        const existing = cyberChat.answers[field];
                                        const res = commitCyberAnswerInState(
                                          cyberChat,
                                          field,
                                          existing?.label ?? field,
                                          val,
                                          "answered"
                                        );
                                        setCyberChat(res.nextState);
                                        showToast(`${existing?.label ?? field}: ${val}`);
                                      }}
                                      onSpeakText={(txt) => handleSpeak(txt, languageCode, msg.id)}
                                      onCopyText={(txt) => {
                                        void navigator.clipboard?.writeText(txt);
                                        showToast(t("cyber.copied"));
                                      }}
                                    />
                                    {isLatestCyber &&
                                      msg.cyberCard.kind === "summary_checklist" &&
                                      !lawyerOfferDismissed && (
                                        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-3 text-xs">
                                          <span className="font-medium text-[var(--ink)]">
                                            {LAWYER_UI_COPY.offerPrompt}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              startLawyerFlow(undefined, {
                                                problem: "Criminal / cyber fraud",
                                              })
                                            }
                                            className="rounded-full bg-[var(--accent)] px-3 py-1 font-medium text-white hover:opacity-95"
                                          >
                                            {LAWYER_UI_COPY.offerYes}
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setLawyerOfferDismissed(true)}
                                            className="rounded-full border border-[var(--border)] bg-white px-3 py-1 text-[var(--muted)] hover:text-[var(--ink)]"
                                          >
                                            {LAWYER_UI_COPY.offerNo}
                                          </button>
                                        </div>
                                      )}
                                  </div>
                                </div>
                              );
                            }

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
                                        className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#1F3A8A] px-5 text-[14px] font-semibold text-white shadow-sm hover:bg-[#172D6B] disabled:opacity-50"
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
                                              className="inline-flex min-h-[44px] items-center rounded-full bg-white px-3.5 py-1.5 text-left text-[13px] font-medium text-[#0F172A] ring-1 ring-slate-900/10 transition-colors hover:bg-[#E8EDF9] hover:text-[#1F3A8A] disabled:opacity-50 md:min-h-[36px]"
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
                                    <div className="w-full max-w-[95%] rounded-2xl border border-[#E7E4DD] bg-[#FAF9F6] p-3.5 shadow-[0_2px_12px_rgb(0,0,0,0.04)] sm:max-w-[85%]">
                                      {attachedFile && (
                                        <div className="mb-2.5 flex flex-wrap gap-2">
                                          <div className="relative flex items-center gap-2 rounded-xl border border-[#E7E4DD] bg-white p-1.5 pr-7 shadow-2xs">
                                            {attachedFile.mimeType.startsWith(
                                              "image/"
                                            ) ? (
                                              <img
                                                src={`data:${attachedFile.mimeType};base64,${attachedFile.dataBase64}`}
                                                alt={attachedFile.name}
                                                className="h-10 w-10 rounded-lg object-cover"
                                              />
                                            ) : (
                                              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#E8EDF9] text-[#1F3A8A]">
                                                <Paperclip
                                                  className="h-4 w-4"
                                                  aria-hidden="true"
                                                />
                                              </div>
                                            )}
                                            <div className="min-w-0 max-w-[180px]">
                                              <p className="truncate text-[12px] font-medium text-[#0F172A]">
                                                {attachedFile.name}
                                              </p>
                                              <p className="text-[11px] text-[#6B6860]">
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
                                              className="absolute top-1.5 right-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full text-[#6B6860] transition-colors hover:bg-[#F3F1EB] hover:text-[#0F172A]"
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
                                        className={`w-full resize-none bg-transparent text-[15px] leading-relaxed text-[#0F172A] focus:outline-none ${
                                          isIndic ? "indic-reading" : ""
                                        }`}
                                      />
                                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E4DD]/70 pt-2.5">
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
                                            className={`flex h-11 w-11 items-center justify-center rounded-lg transition-colors sm:h-8 sm:w-8 ${
                                              editingListening
                                                ? "animate-pulse bg-[#FEE2E2] text-[#B91C1C]"
                                                : "text-[#475569] hover:bg-[#E7E4DD]/60 hover:text-[#0F172A]"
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
                                            className="flex h-11 w-11 items-center justify-center rounded-lg text-[#475569] transition-colors hover:bg-[#E7E4DD]/60 hover:text-[#0F172A] sm:h-8 sm:w-8"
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
                                            className="min-h-[44px] rounded-lg border border-[#E7E4DD] bg-white px-3 py-1.5 text-[13px] font-medium text-[#0F172A] transition-colors hover:bg-[#F3F1EB] sm:min-h-0"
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
                                            className="min-h-[44px] rounded-lg bg-[#1F3A8A] px-3.5 py-1.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#172D6B] disabled:bg-slate-200 disabled:text-slate-400 sm:min-h-0"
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
                                      className={`kyr-break-anywhere w-full rounded-2xl bg-[#E8EDF9] px-4 py-3 text-[16px] text-[#0F172A] shadow-2xs ${
                                        isIndic ? "indic-reading" : ""
                                      }`}
                                    >
                                      {msg.attachment && (
                                        <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-1 text-[12px] font-medium text-[#1F3A8A]">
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
                                        className="flex h-11 w-11 items-center justify-center rounded-lg text-[#64748B] transition-colors hover:bg-[#E7E4DD]/60 hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] md:h-7 md:w-7"
                                      >
                                        {copiedId === msg.id ? (
                                          <Check
                                            className="h-3.5 w-3.5 text-[#1F3A8A]"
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
                                        className="flex h-11 w-11 items-center justify-center rounded-lg text-[#64748B] transition-colors hover:bg-[#E7E4DD]/60 hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] disabled:opacity-30 md:h-7 md:w-7"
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
                                    className="rounded-2xl bg-[#FDECEA] p-4 text-[14px] font-semibold text-[#B42318] ring-1 ring-red-900/15"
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
                                              className="mr-2 mt-1.5 inline-flex min-h-[44px] items-center rounded-full bg-white px-3 text-[13px] font-bold text-[#B42318] ring-1 ring-red-900/15 hover:bg-red-50"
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
                                          <p className="text-[13px] font-medium text-[#7F1D1D]">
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
                                  className={`kyr-break-anywhere space-y-4 text-[17px] text-[#0F172A] focus:outline-none ${
                                    isIndic ? "indic-reading" : ""
                                  }`}
                                >
                                  <div className="flex flex-wrap items-center gap-2">
                                    {msg.isFallback && (
                                      <span className="inline-block rounded-full bg-[#FFFBEB] px-3 py-0.5 text-[13px] font-semibold text-[#92400E] ring-1 ring-amber-900/10">
                                        {t("chat.generalInfoFallback")}
                                      </span>
                                    )}
                                    {msg.replyLanguage && (
                                      <span className="inline-block rounded-full bg-[#E8EDF9] px-3 py-0.5 text-[12px] font-semibold text-[#1F3A8A]">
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
                                        <p className="text-[14px] text-[#475569]">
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
                                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-white px-3.5 text-[13px] font-semibold text-[#1F3A8A] ring-1 ring-slate-900/10 hover:bg-[#E8EDF9] disabled:opacity-50 md:min-h-[36px]"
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
                                        <h2 className="text-[18px] font-semibold text-[#0F172A]">
                                          {t("chat.yourRightsHeading")}
                                        </h2>
                                        <div className="mt-1 space-y-1.5">
                                          {renderFormattedText(rights)}
                                        </div>
                                      </div>

                                      <div>
                                        <h2 className="text-[18px] font-semibold text-[#0F172A]">
                                          {t("chat.whatYouCanDoHeading")}
                                        </h2>
                                        <div className="mt-1 space-y-1.5">
                                          {renderFormattedText(steps)}
                                        </div>
                                      </div>

                                      <div>
                                        <h2 className="text-[18px] font-semibold text-[#0F172A]">
                                          {t("chat.whereToGetHelpHeading")}
                                        </h2>
                                        <p className="mt-1 text-[14px] text-[#475569]">
                                          {t("chat.whereToGetHelpBody")}{" "}
                                          <a
                                            href={
                                              TOPIC_ACTION_GUIDES[activeTopic]
                                                .portalUrl
                                            }
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex min-h-[44px] items-center gap-1 -my-2 font-semibold text-[#1F3A8A] underline md:my-0 md:min-h-0"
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
                                        <p className="mt-1 text-[13px] text-[#6B6860]">
                                          <span className="font-medium text-[#475569]">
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
                                    <p className="text-[13px] font-semibold text-[#475569]">
                                      {t("chat.helpfulContactsHeading")}
                                    </p>
                                    <div className="mt-2 flex flex-wrap gap-2">
                                      {currentTopic.contacts.map((c) => (
                                        <a
                                          key={c.number}
                                          href={`tel:${c.number}`}
                                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#FAFAF9] px-3.5 text-[13px] font-semibold text-[#0F172A] tabular-nums ring-1 ring-slate-900/[0.08] transition-colors duration-150 hover:bg-[#E8EDF9] hover:text-[#1F3A8A] md:min-h-[36px]"
                                        >
                                          <span>{c.name}:</span>
                                          <span className="text-[#1F3A8A]">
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
                                    <p className="text-[12px] text-[#475569]">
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
                                          className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-3 text-[13px] font-semibold shadow-2xs ring-1 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] md:min-h-[40px] ${
                                            isSpeakingThis
                                              ? "bg-[#B42318] text-white ring-red-900/15 hover:bg-[#911B12]"
                                              : "bg-white text-[#475569] ring-slate-900/[0.08] hover:bg-[#E8EDF9] hover:text-[#1F3A8A]"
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
                                      className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#475569] shadow-2xs ring-1 ring-slate-900/[0.08] transition-colors duration-150 hover:bg-[#E8EDF9] hover:text-[#1F3A8A] md:h-10 md:w-10"
                                    >
                                      {copiedId === msg.id ? (
                                        <Check
                                          className="h-5 w-5 text-[#1F3A8A]"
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
                                        className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#475569] shadow-2xs ring-1 ring-slate-900/[0.08] transition-colors duration-150 hover:bg-[#E8EDF9] hover:text-[#1F3A8A] md:h-10 md:w-10"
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
                                  !lawyerOfferDismissed &&
                                  !msg.caseExplain &&
                                  activeTopic !== "records" && (
                                    <div className="mt-2 inline-flex max-w-full flex-wrap items-center gap-2 rounded-2xl border border-[var(--border)] bg-white px-3.5 py-2 text-xs shadow-2xs">
                                      <span className="font-medium text-[var(--ink)]">
                                        {LAWYER_UI_COPY.offerPrompt}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          startLawyerFlow(
                                            messages
                                              .slice(-2)
                                              .map((m) => m.text)
                                              .join(" ")
                                          )
                                        }
                                        className="rounded-full bg-[var(--accent)] px-3 py-1 font-medium text-white hover:opacity-95"
                                      >
                                        {LAWYER_UI_COPY.offerYes}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setLawyerOfferDismissed(true)}
                                        className="rounded-full border border-[var(--border)] bg-white px-3 py-1 text-[var(--muted)] hover:text-[var(--ink)]"
                                      >
                                        {LAWYER_UI_COPY.offerNo}
                                      </button>
                                    </div>
                                  )}

                                {msgIndex === messages.length - 1 &&
                                  chatLanguage &&
                                  chatLanguage !== languageCode &&
                                  !switchChipDismissed && (
                                    <div
                                      aria-live="polite"
                                      className="mt-2 inline-flex max-w-full flex-wrap items-center gap-2 rounded-2xl bg-[#E8EDF9] px-3.5 py-2 text-[13px] font-medium text-[#0F172A] ring-1 ring-[#1F3A8A]/20 sm:rounded-full sm:py-1.5"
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
                                        className="min-h-[44px] rounded-full bg-[#1F3A8A] px-3 py-1 text-[12px] font-semibold text-white transition-colors hover:bg-[#172D6B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] md:min-h-0"
                                      >
                                        {t("chat.switchBtn")}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setSwitchChipDismissed(true)}
                                        aria-label={t("chat.dismissSwitch")}
                                        title={t("chat.dismissSwitch")}
                                        className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#475569] transition-colors hover:bg-white hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] md:h-6 md:w-6"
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
                                            className="inline-flex min-h-[44px] items-center rounded-full bg-white px-3.5 py-1.5 text-left text-[13px] font-medium text-[#0F172A] ring-1 ring-slate-900/10 transition-colors hover:bg-[#E8EDF9] hover:text-[#1F3A8A] md:min-h-[36px]"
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
                                className="h-2 w-2 animate-pulse rounded-full bg-[#1F3A8A]"
                                style={{ animationDelay: "0ms" }}
                              />
                              <span
                                className="h-2 w-2 animate-pulse rounded-full bg-[#1F3A8A]"
                                style={{ animationDelay: "200ms" }}
                              />
                              <span
                                className="h-2 w-2 animate-pulse rounded-full bg-[#1F3A8A]"
                                style={{ animationDelay: "400ms" }}
                              />
                            </div>
                          )}

                          {vertexLiveActive &&
                            (vertexLiveUserText || vertexLiveAssistantText) && (
                              <div className="space-y-4">
                                {vertexLiveUserText && (
                                  <div className="flex w-full justify-end">
                                    <div className="ml-auto flex max-w-[85%] flex-col items-end gap-1 md:max-w-[70%]">
                                      <div
                                        lang={languageCode}
                                        className={`kyr-break-anywhere flex w-full items-start gap-2 rounded-2xl bg-[#E8EDF9] px-4 py-3 text-[16px] text-[#0F172A] shadow-2xs ${
                                          isIndic ? "indic-reading" : ""
                                        }`}
                                      >
                                        <span
                                          aria-hidden="true"
                                          className="mt-2 h-2 w-2 shrink-0 animate-pulse rounded-full bg-[#1F3A8A]"
                                        />
                                        <span>{vertexLiveUserText}</span>
                                      </div>
                                    </div>
                                  </div>
                                )}
                                {vertexLiveAssistantText && (
                                  <div className="flex w-full justify-start">
                                    <div className="max-w-[90%] rounded-2xl rounded-bl-xs bg-white px-4 py-3 text-[15px] text-[#0F172A] shadow-xs ring-1 ring-slate-900/[0.06] sm:max-w-[82%]">
                                      {vertexLiveAssistantText}
                                    </div>
                                  </div>
                                )}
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
                <div className="space-y-4 py-4">
                  <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E7E4DD] bg-white/80 px-4 py-5 text-center shadow-2xs">
                    <div className="flex items-center justify-center gap-5 sm:gap-6">
                      {renderWaveformBars([12, 22, 34, 48, 34, 22, 12], "cwl")}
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
                            className="absolute inset-0 rounded-full bg-[#B42318]/25"
                          />
                        )}
                        {voiceUiState === "idle" && (
                          <span
                            aria-hidden="true"
                            className="kyr-calm-idle absolute inset-0 rounded-full bg-[#1F3A8A]/25"
                          />
                        )}
                        <motion.button
                          whileHover={{ scale: 1.04 }}
                          whileTap={{ scale: 0.96 }}
                          type="button"
                          onClick={() => caseVoiceHandlerRef.current?.onTapOrb?.()}
                          disabled={voiceUiState === "thinking"}
                          aria-label={
                            voiceUiState === "listening"
                              ? "Listening, tap to stop"
                              : voiceUiState === "speaking"
                              ? "Stop speaking"
                              : ui.tapToSpeak
                          }
                          style={{
                            boxShadow:
                              voiceUiState === "listening"
                                ? "0 0 0 12px #FEE2E2, 0 12px 30px rgba(180,35,24,0.28)"
                                : voiceUiState === "thinking"
                                ? "0 0 0 12px #F1F5F9, 0 12px 30px rgba(15,23,42,0.12)"
                                : "0 0 0 12px #E8EDF9, 0 12px 30px rgba(31,58,138,0.28)",
                          }}
                          className={`kyr-orb-size relative flex items-center justify-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1F3A8A] disabled:opacity-80 ${
                            voiceUiState === "listening"
                              ? "bg-[#B42318] text-white hover:bg-[#911B12]"
                              : voiceUiState === "thinking"
                              ? "bg-[#E2E8F0] text-[#0F172A]"
                              : "bg-[#1F3A8A] text-white hover:bg-[#172D6B]"
                          }`}
                        >
                          {voiceUiState === "listening" ? (
                            <Square className="h-7 w-7 fill-current sm:h-8 sm:w-8" strokeWidth={1.75} />
                          ) : voiceUiState === "thinking" ? (
                            <Loader2 className="h-8 w-8 animate-spin sm:h-9 sm:w-9" strokeWidth={1.75} />
                          ) : voiceUiState === "speaking" ? (
                            <Volume2 className="h-8 w-8 animate-pulse sm:h-9 sm:w-9" strokeWidth={1.75} />
                          ) : (
                            <Mic className="h-8 w-8 sm:h-9 sm:w-9" strokeWidth={1.75} />
                          )}
                        </motion.button>
                      </div>
                      {renderWaveformBars([12, 22, 34, 48, 34, 22, 12], "cwr")}
                    </div>
                    <div
                      aria-live="polite"
                      lang={languageCode}
                      className="mt-5 inline-flex flex-wrap items-center justify-center gap-2 rounded-full bg-white px-4 py-1.5 text-[13px] font-medium text-[#0F172A] shadow-2xs ring-1 ring-slate-900/[0.06]"
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          voiceUiState !== "idle"
                            ? "animate-pulse bg-[#1F3A8A]"
                            : handsFree.snapshot.enabled &&
                              handsFree.snapshot.state === "WAITING_FOR_WAKE" &&
                              Boolean(handsFree.snapshot.debug.wakeReady)
                            ? "animate-pulse bg-[#16A34A]"
                            : "bg-[#2563EB]"
                        }`}
                      />
                      {renderHandsFreeStatusContent(ui.tapToSpeak)}
                    </div>
                  </div>
                  <CaseStatusPanel
                    languageCode={languageCode}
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

              {activeTab === "lawyer" && (
                <div className="space-y-4 py-4">
                  {selectedLawyerSlug ? (
                    <LawyerProfileView
                      slug={selectedLawyerSlug}
                      queryName={selectedLawyerName}
                      onBack={() => {
                        setSelectedLawyerSlug(null);
                        router.push("/?tab=lawyer");
                      }}
                    />
                  ) : (
                    <>
                      <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E7E4DD] bg-white/80 px-4 py-5 text-center shadow-2xs">
                    <div className="flex items-center justify-center gap-5 sm:gap-6">
                      {renderWaveformBars([12, 22, 34, 48, 34, 22, 12], "lwl")}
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
                            className="absolute inset-0 rounded-full bg-[#B42318]/25"
                          />
                        )}
                        {voiceUiState === "idle" && (
                          <span
                            aria-hidden="true"
                            className="kyr-calm-idle absolute inset-0 rounded-full bg-[#1F3A8A]/25"
                          />
                        )}
                        <motion.button
                          whileHover={{ scale: 1.04 }}
                          whileTap={{ scale: 0.96 }}
                          type="button"
                          onClick={() => {
                            if (
                              handsFree.snapshot.state === "RECORDING" ||
                              handsFree.snapshot.state === "FOLLOW_UP"
                            ) {
                              void handsFree.stopRecording();
                              return;
                            }
                            if (voiceUiState === "speaking") {
                              handleStopSpeaking();
                              return;
                            }
                            lawyerVoiceHandlerRef.current?.onTapOrb?.();
                          }}
                          disabled={voiceUiState === "thinking"}
                          aria-label={
                            voiceUiState === "listening"
                              ? "Listening, tap to stop"
                              : voiceUiState === "speaking"
                              ? "Stop speaking"
                              : ui.tapToSpeak
                          }
                          style={{
                            boxShadow:
                              voiceUiState === "listening"
                                ? "0 0 0 12px #FEE2E2, 0 12px 30px rgba(180,35,24,0.28)"
                                : voiceUiState === "thinking"
                                ? "0 0 0 12px #F1F5F9, 0 12px 30px rgba(15,23,42,0.12)"
                                : "0 0 0 12px #E8EDF9, 0 12px 30px rgba(31,58,138,0.28)",
                          }}
                          className={`kyr-orb-size relative flex items-center justify-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1F3A8A] disabled:opacity-80 ${
                            voiceUiState === "listening"
                              ? "bg-[#B42318] text-white hover:bg-[#911B12]"
                              : voiceUiState === "thinking"
                              ? "bg-[#E2E8F0] text-[#0F172A]"
                              : "bg-[#1F3A8A] text-white hover:bg-[#172D6B]"
                          }`}
                        >
                          {voiceUiState === "listening" ? (
                            <Square className="h-7 w-7 fill-current sm:h-8 sm:w-8" strokeWidth={1.75} />
                          ) : voiceUiState === "thinking" ? (
                            <Loader2 className="h-8 w-8 animate-spin sm:h-9 sm:w-9" strokeWidth={1.75} />
                          ) : voiceUiState === "speaking" ? (
                            <Volume2 className="h-8 w-8 animate-pulse sm:h-9 sm:w-9" strokeWidth={1.75} />
                          ) : (
                            <Mic className="h-8 w-8 sm:h-9 sm:w-9" strokeWidth={1.75} />
                          )}
                        </motion.button>
                      </div>
                      {renderWaveformBars([12, 22, 34, 48, 34, 22, 12], "lwr")}
                    </div>
                    <div
                      aria-live="polite"
                      lang={languageCode}
                      className="mt-5 inline-flex flex-wrap items-center justify-center gap-2 rounded-full bg-white px-4 py-1.5 text-[13px] font-medium text-[#0F172A] shadow-2xs ring-1 ring-slate-900/[0.06]"
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          voiceUiState !== "idle"
                            ? "animate-pulse bg-[#1F3A8A]"
                            : handsFree.snapshot.enabled &&
                              handsFree.snapshot.state === "WAITING_FOR_WAKE" &&
                              Boolean(handsFree.snapshot.debug.wakeReady)
                            ? "animate-pulse bg-[#16A34A]"
                            : "bg-[#2563EB]"
                        }`}
                      />
                      {renderHandsFreeStatusContent(ui.tapToSpeak)}
                    </div>
                    <p className="mt-2 text-[13px] text-[#6B6860]">{LAWYER_UI_COPY.voiceExample}</p>
                  </div>

                  <FindLawyerPanel
                    languageCode={languageCode}
                    sttConfigured={sttConfigured}
                    onSpeakText={async (txt, lang) => {
                      if (settings.voiceReplies) {
                        await handleSpeak(txt, lang || languageCode);
                      }
                    }}
                    onVoiceStateChange={setVoiceState}
                    voiceHandlerRef={lawyerVoiceHandlerRef}
                    pauseHandsFree={handsFree.pauseForManualMic}
                    resumeHandsFree={handsFree.resumeAfterManualMic}
                    prefill={lawyerPrefill}
                    autoListenSignal={lawyerAutoListenSignal}
                    clearSignal={lawyerClearSignal}
                  />
                    </>
                  )}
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
                    vertexLiveConfigured={useVertexHandsFree}
                    handsFreeActive={effectiveHandsFreeOn}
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
                      const useServerTts =
                        Boolean(health.vertexLiveConfigured) &&
                        !forceBrowserVoice;
                      return await playSampleVoice(
                        languageCode,
                        useServerTts,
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
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8EDF9] text-[#1F3A8A]">
                  <Mic className="h-5 w-5" strokeWidth={1.75} />
                </span>
                <h2
                  id="hands-free-consent-title"
                  className="text-[18px] font-bold text-[#0F172A]"
                >
                  {t("dialogs.handsFreeConsentTitle")}
                </h2>
              </div>
              <p
                lang={languageCode}
                className="mt-3 text-[14px] leading-relaxed text-[#475569]"
              >
                {t("dialogs.handsFreeConsentBody")}
              </p>
              <div className="mt-5 flex flex-wrap justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowHandsFreeConsent(false);
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#FAFAF9] px-4 text-[14px] font-semibold text-[#475569] ring-1 ring-slate-900/10 hover:bg-[#F3F1EB] hover:text-[#0F172A]"
                >
                  {t("nav.cancel")}
                </button>
                <button
                  type="button"
                  onClick={enableHandsFree}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#1F3A8A] px-5 text-[14px] font-semibold text-white hover:bg-[#172D6B]"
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
              className="fixed top-16 left-4 z-40 max-w-[calc(100vw-2rem)] rounded-xl bg-slate-900/90 px-3 py-2 font-mono text-[11px] leading-snug text-slate-100 shadow-lg ring-1 ring-white/10 sm:max-w-[320px] lg:left-[276px]"
            >
              <div>state: {handsFree.snapshot.debug.state} (ready: {String(Boolean(handsFree.snapshot.debug.wakeReady))})</div>
              <div>lang: {languageCode} | restarts: {handsFree.snapshot.debug.restartCount ?? 0}</div>
              <div>engine: {handsFree.snapshot.debug.wakeEngine}</div>
              <div>event: {handsFree.snapshot.debug.lastEvent}</div>
              <div>vol: {handsFree.snapshot.debug.volumeLevel.toFixed(3)}</div>
              {handsFree.snapshot.debug.lastTranscript && (
                <div className="truncate">
                  heard: {handsFree.snapshot.debug.lastTranscript}
                  {handsFree.snapshot.debug.lastConfidence !== null &&
                  handsFree.snapshot.debug.lastConfidence !== undefined
                    ? ` (${handsFree.snapshot.debug.lastConfidence})`
                    : ""}
                </div>
              )}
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
                <div className="mt-1 border-t border-white/10 pt-1 text-[10px] text-slate-300">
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
              <div className="mt-1 border-t border-white/10 pt-1 text-[10px] text-emerald-300">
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
            aria-label={t("nav.settings")}
            onClick={() => setMoreMenuOpen(false)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setMoreMenuOpen(false);
            }}
          >
            <div
              className="kyr-safe-bottom max-h-[85dvh] w-full max-w-sm space-y-2 overflow-y-auto rounded-2xl bg-white p-4 shadow-xl ring-1 ring-slate-900/10"
              onClick={(e) => e.stopPropagation()}
            >
              {(useVertexHandsFree ||
                (wakeEngineTier !== null && wakeEngineTier !== "none")) && (
                <button
                  type="button"
                  onClick={() => {
                    handleHandsFreeToggle();
                    setMoreMenuOpen(false);
                  }}
                  className="flex min-h-[44px] w-full items-center justify-between rounded-xl bg-[#FAFAF9] px-4 text-[14px] font-medium text-[#0F172A]"
                >
                  <span>{t("chat.handsFreeShort")}</span>
                  <span className="font-semibold text-[#1F3A8A]">
                    {effectiveHandsFreeOn ? "On" : "Off"}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setAutoSpeak((prev) => !prev);
                  setMoreMenuOpen(false);
                }}
                className="flex min-h-[44px] w-full items-center justify-between rounded-xl bg-[#FAFAF9] px-4 text-[14px] font-medium text-[#0F172A]"
              >
                <span>{t("settings.spokenReplies")}</span>
                <span className="font-semibold text-[#1F3A8A]">
                  {autoSpeak ? "On" : "Off"}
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
                    className="flex min-h-[44px] w-full items-center justify-between rounded-xl bg-[#FAFAF9] px-4 text-[14px] font-medium text-[#0F172A]"
                  >
                    <span>{t("records.hideNames")}</span>
                    <span className="font-semibold text-[#1F3A8A]">
                      {hideCaseNames ? "On" : "Off"}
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
                className="flex min-h-[44px] w-full items-center justify-between rounded-xl bg-[#FAFAF9] px-4 text-[14px] font-medium text-[#1F3A8A]"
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
            <div className="rounded-2xl bg-[#0F172A] px-4 py-2.5 text-[14px] font-medium text-white shadow-lg">
              {toastMsg}
            </div>
          )}
        </div>
      </div>
    </MotionConfig>
  );
}
