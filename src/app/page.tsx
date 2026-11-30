"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  ArrowUp,
  Briefcase,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  FileSearch,
  FileText,
  Headphones,
  HelpCircle,
  Home,
  Info,
  Loader2,
  Menu,
  MessageSquare,
  Mic,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Scale,
  Send,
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
  startWavRecording,
} from "@/lib/audio-recorder";
import {
  BrowserSpeechHandle,
  isWebSpeechSupported,
  speakText,
  startBrowserSpeechRecognition,
  stopSpeaking,
} from "@/lib/speech-client";
import {
  hasEmergencySignal,
  sanitizeForWhatsAppShare,
} from "@/lib/safety";
import CaseStatusPanel from "@/components/CaseStatusPanel";
import HelpPanel from "@/components/HelpPanel";
import PrivacyPanel from "@/components/PrivacyPanel";

type AppTab = "voice" | "case" | "help" | "privacy";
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
  general: {
    portalLabel: "NALSA Free Legal Aid",
    portalUrl: "https://nalsa.gov.in",
    documents: "ID proof, written notices/messages, dates, and any court CNR number.",
  },
};

function formatAnswerSections(text: string): {
  rights: string;
  steps: string;
} {
  const cleaned = text.replace(/^\[DEMO MODE\]\s*/i, "").trim();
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

  const [activeTab, setActiveTab] = useState<AppTab>("voice");
  const [activeTopic, setActiveTopic] = useState<TopicId>("general");
  const [languageCode, setLanguageCode] = useState<LanguageCode>("hi-IN");
  const [sidebarExpanded, setSidebarExpanded] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [voiceState, setVoiceState] = useState<VoiceState>("idle");
  const [secondsElapsed, setSecondsElapsed] = useState(0);
  const [textInput, setTextInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadedCase, setLoadedCase] = useState<CaseRecord | null>(null);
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
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [attachedFile, setAttachedFile] = useState<{
    name: string;
    mimeType: string;
    size: number;
    dataBase64: string;
  } | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthStatus>({
    sarvamConfigured: false,
    groqConfigured: false,
    geminiConfigured: false,
    anthropicConfigured: false,
    ecourtsConfigured: false,
    demoMode: true,
    activeLlm: "demo",
  });

  const wavRecorderRef = useRef<RecorderHandle | null>(null);
  const browserSpeechRef = useRef<BrowserSpeechHandle | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const currentTopic =
    TOPICS.find((t) => t.id === activeTopic) || TOPICS[TOPICS.length - 1];
  const currentChips = TOPIC_CHIPS_BY_LANG[activeTopic][languageCode];
  const ui = UI_STRINGS[languageCode];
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
    const langParam = searchParams.get("lang") as LanguageCode | null;
    if (langParam && LANGUAGES.some((l) => l.code === langParam)) {
      setLanguageCode(langParam);
    }
    const tabParam = searchParams.get("tab") as AppTab | null;
    if (
      tabParam === "voice" ||
      tabParam === "case" ||
      tabParam === "help" ||
      tabParam === "privacy"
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
    caseRec: CaseRecord | null
  ) => {
    const firstUser = nextMessages.find((m) => m.role === "user");
    const title = firstUser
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
    setErrorMsg(null);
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
    setActiveChatId(chat.id);
    setErrorMsg(null);
    setLastFailedQuestion(null);
    setDrawerOpen(false);
  };

  const handleSpeak = async (text: string) => {
    setVoiceState("speaking");
    const useSarvam = health.sarvamConfigured && !forceBrowserVoice;
    const result = await speakText(text, languageCode, useSarvam);
    if (result.noDeviceVoice) {
      setVoiceFallbackNote(
        "No matching device voice for this language; showing the text reply."
      );
    } else if (result.usedFallback && health.sarvamConfigured) {
      setForceBrowserVoice(true);
      setVoiceFallbackNote(
        "Sarvam voice is unavailable; switched to browser speech."
      );
    }
    setVoiceState("idle");
  };

  const askQuestion = async (
    questionText: string,
    baseMessages?: ChatMessage[]
  ) => {
    const trimmed = questionText.trim();
    const pendingAttachment = baseMessages ? null : attachedFile;
    if (!trimmed && !pendingAttachment) return;

    const displayQuestion =
      trimmed || `Explain this document: ${pendingAttachment!.name}`;

    setErrorMsg(null);
    setLastFailedQuestion(null);
    stopSpeaking();

    const chatId = activeChatId || `chat-${Date.now()}`;
    if (!activeChatId) setActiveChatId(chatId);

    const priorMessages = baseMessages ?? messages;
    const emergencyDetected = hasEmergencySignal(displayQuestion);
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

    const withUser = [...priorMessages, userMsg];
    setMessages(withUser);
    syncSessionChat(chatId, activeTopic, withUser, loadedCase);
    setVoiceState("thinking");

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          languageCode,
          topic: activeTopic,
          history: priorMessages.map((m) => ({ role: m.role, text: m.text })),
          caseContext: loadedCase,
          attachment: pendingAttachment,
        }),
      });

      const data = (await res.json()) as {
        reply?: string;
        isDemo?: boolean;
        usedLawFallback?: boolean;
        emergency?: boolean;
        sources?: AnswerSource[];
        error?: string;
      };

      if (!res.ok || !data.reply) {
        setErrorMsg(
          data.error ||
            "The AI service is busy right now. Try again in a moment."
        );
        setLastFailedQuestion(displayQuestion);
        setTextInput(trimmed);
        setVoiceState("idle");
        return;
      }

      setTextInput("");

      const assistantMsg: ChatMessage = {
        id: `${Date.now()}-a`,
        role: "assistant",
        text: data.reply,
        isDemo: data.isDemo,
        usedLawFallback: data.usedLawFallback,
        emergency: Boolean(data.emergency || emergencyDetected),
        sources: Array.isArray(data.sources) ? data.sources : [],
        timestamp: Date.now(),
      };

      const withAssistant = [...withUser, assistantMsg];
      setMessages(withAssistant);
      syncSessionChat(chatId, activeTopic, withAssistant, loadedCase);
      if (autoSpeak) {
        await handleSpeak(data.reply);
      } else {
        setVoiceState("idle");
      }
    } catch {
      setErrorMsg("Network error. Check your connection and try again.");
      setLastFailedQuestion(displayQuestion);
      setVoiceState("idle");
    }
  };

  const processSarvamAudio = async (wavBlob: Blob) => {
    if (wavBlob.size < 100) {
      setVoiceState("idle");
      setErrorMsg("No audio captured. Tap the microphone and speak again.");
      return;
    }

    setVoiceState("thinking");
    try {
      const formData = new FormData();
      formData.append("file", wavBlob, "recording.wav");
      formData.append("language_code", languageCode);

      const res = await fetch("/api/stt", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as {
        transcript?: string;
        fallback?: boolean;
        error?: string;
      };

      if (!res.ok) {
        setVoiceState("idle");
        if (data.fallback) {
          setForceBrowserVoice(true);
          setVoiceFallbackNote(
            "Sarvam speech recognition is unavailable; switched to browser speech. Tap to speak again."
          );
        } else {
          setErrorMsg(
            data.error || "Could not transcribe audio. Try speaking again."
          );
        }
        return;
      }

      const transcript = (data.transcript || "").trim();
      if (!transcript) {
        setVoiceState("idle");
        setErrorMsg("No speech detected. Tap the microphone or type below.");
        return;
      }

      await askQuestion(transcript);
    } catch {
      setVoiceState("idle");
      setErrorMsg("Could not send audio for transcription. Try again.");
    }
  };

  const handleMicToggle = async () => {
    setErrorMsg(null);

    if (voiceState === "speaking") {
      stopSpeaking();
      setVoiceState("idle");
      return;
    }

    if (voiceState === "listening") {
      if (wavRecorderRef.current) {
        const handle = wavRecorderRef.current;
        wavRecorderRef.current = null;
        const blob = await handle.stop();
        await processSarvamAudio(blob);
      } else if (browserSpeechRef.current) {
        browserSpeechRef.current.stop();
        browserSpeechRef.current = null;
        setVoiceState("idle");
      }
      return;
    }

    if (voiceState === "thinking") return;

    stopSpeaking();
    setSecondsElapsed(0);
    setVoiceState("listening");

    if (health.sarvamConfigured && !forceBrowserVoice) {
      try {
        const handle = await startWavRecording(
          (autoStoppedBlob) => {
            wavRecorderRef.current = null;
            void processSarvamAudio(autoStoppedBlob);
          },
          (sec) => setSecondsElapsed(sec)
        );
        wavRecorderRef.current = handle;
      } catch {
        setVoiceState("idle");
        setErrorMsg(
          "Microphone permission was denied. Allow access in browser settings or type your question below."
        );
      }
    } else if (isWebSpeechSupported()) {
      const handle = startBrowserSpeechRecognition(
        languageCode,
        (transcript) => {
          browserSpeechRef.current = null;
          if (!transcript) {
            setVoiceState("idle");
            setErrorMsg("No speech detected. Try speaking again or type below.");
            return;
          }
          void askQuestion(transcript);
        },
        (msg) => {
          browserSpeechRef.current = null;
          setVoiceState("idle");
          setErrorMsg(msg);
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
    setTextInput("");
    setErrorMsg(null);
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

  const voiceStatusLabel = () => {
    switch (voiceState) {
      case "listening":
        return health.sarvamConfigured && !forceBrowserVoice
          ? `Listening, tap to stop (${secondsElapsed}s / ${MAX_RECORDING_SECONDS}s)`
          : "Listening, tap to stop";
      case "thinking":
        return "Thinking";
      case "speaking":
        return "Speaking";
      default:
        return "";
    }
  };

  const pageTitle =
    activeTab === "case"
      ? ui.caseStatus
      : activeTab === "help"
      ? ui.help
      : activeTab === "privacy"
      ? ui.privacyAbout
      : ui.topics[activeTopic];

  // Single active row key across the entire sidebar
  const activeKey =
    activeTab === "case"
      ? "case_status"
      : activeTab === "help"
      ? "help"
      : activeTab === "privacy"
      ? "privacy"
      : activeChatId
      ? `recent:${activeChatId}`
      : "new_chat";

  const renderSidebarContent = (isDrawer: boolean, collapsedRail: boolean) => {
    const rowBase =
      "flex h-[36px] w-full items-center gap-2 rounded-[8px] px-3 text-left text-[15px] whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]";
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
                aria-label="Expand sidebar"
                title="Expand sidebar"
                className="flex h-[36px] w-[36px] items-center justify-center rounded-[8px] text-[#475569] transition-colors duration-150 hover:bg-[#E7E4DD]/50 hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
              >
                <ChevronRight className="h-5 w-5" strokeWidth={1.75} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => startNewChat(activeTopic)}
              aria-label={ui.newChat}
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
        <div className="flex h-[52px] shrink-0 items-center justify-between px-3">
          <div className="flex items-center gap-2.5">
            <img
              src="/kyr-logo.png"
              alt="KYR logo"
              style={{ width: 34, height: 34 }}
              className="shrink-0 rounded-[8px] bg-white object-contain p-0.5 ring-1 ring-slate-900/10"
            />
            <span className="text-[18px] font-bold tracking-tight text-[#0F172A]">
              KYR
            </span>
          </div>
          {isDrawer ? (
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                menuButtonRef.current?.focus();
              }}
              aria-label="Close menu"
              className="flex h-[36px] w-[36px] items-center justify-center rounded-[8px] text-[#475569] transition-colors duration-150 hover:bg-[#E7E4DD]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
            >
              <X className="h-5 w-5" strokeWidth={1.75} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSidebarExpanded(false)}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="flex h-[36px] w-[36px] items-center justify-center rounded-[8px] text-[#475569] transition-colors duration-150 hover:bg-[#E7E4DD]/50 hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
            >
              <ChevronLeft className="h-5 w-5" strokeWidth={1.75} />
            </button>
          )}
        </div>

        {/* 2. Primary Nav + 3. Scroll Region */}
        <nav aria-label="Main" className="flex min-h-0 flex-1 flex-col">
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
              <span>{ui.clearData}</span>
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
                  className="flex-1 rounded-[8px] bg-[#B42318] py-1 text-[13px] font-semibold text-white hover:bg-[#911B12]"
                >
                  {ui.clear}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="flex-1 rounded-[8px] border border-[#E7E4DD] bg-[#FAFAF9] py-1 text-[13px] font-medium text-[#0F172A] hover:bg-[#E7E4DD]/50"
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
        </div>
      </div>
    );
  };

  const renderComposerAndNotice = (sticky: boolean) => {
    if (!sticky) {
      return (
        <div className="w-full pt-2">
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
                  aria-label="Remove attached file"
                  className="rounded-full p-1 text-[#475569] hover:bg-white hover:text-[#0F172A]"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={voiceState === "thinking"}
                onClick={() => fileInputRef.current?.click()}
                aria-label="Upload notice, PDF, or photo"
                title="Upload notice, PDF, or photo"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F8FAFC] text-[#475569] transition-colors duration-150 hover:bg-[#E8EDF9] hover:text-[#1F3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] disabled:opacity-50"
              >
                <Paperclip className="h-5 w-5" strokeWidth={1.75} />
              </button>

              <div className="relative inline-flex shrink-0 items-center">
                <label htmlFor="composer-language-select" className="sr-only">
                  Language
                </label>
                <select
                  id="composer-language-select"
                  value={languageCode}
                  onChange={(e) =>
                    setLanguageCode(e.target.value as LanguageCode)
                  }
                  className="h-9 appearance-none rounded-full border border-slate-200 bg-[#F8FAFC] py-1 pr-7 pl-3 text-[13px] font-medium text-[#0F172A] transition-colors duration-150 hover:bg-[#E8EDF9] hover:text-[#1F3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
                >
                  {LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.nativeLabel}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-[#475569]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </div>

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
                className={`min-w-0 flex-1 bg-transparent py-1.5 text-[15px] text-[#0F172A] placeholder:text-[#64748B] focus:outline-none ${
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
                aria-label="Ask"
                title="Enter to send"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1F3A8A] text-white shadow-xs transition-colors duration-150 hover:bg-[#172D6B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] disabled:bg-[#E8EDF9] disabled:text-[#1F3A8A]/60 disabled:shadow-none"
              >
                <Send className="h-4 w-4" strokeWidth={2} />
              </motion.button>
            </div>
          </form>

          <p
            lang={languageCode}
            className={`mt-2.5 line-clamp-2 text-center text-[12px] text-[#64748B] ${
              isIndic ? "tracking-normal" : ""
            }`}
          >
            {ui.disclaimerPrefix}{" "}
            <a
              href="tel:15100"
              className="font-semibold tabular-nums text-[#1F3A8A] underline hover:text-[#172D6B]"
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
        className={`rounded-3xl bg-white p-4 shadow-[0_8px_30px_rgb(0,0,0,0.06)] transition-shadow duration-150 focus-within:shadow-[0_12px_36px_rgb(31,58,138,0.1)] focus-within:ring-[#1F3A8A]/25 ${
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
              aria-label="Remove attached file"
              className="rounded-full p-1 text-[#475569] hover:bg-white hover:text-[#0F172A]"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        )}
        {voiceState !== "idle" && (
          <div
            aria-live="polite"
            className="mb-3 flex items-center gap-3 rounded-2xl bg-[#E8EDF9] px-3.5 py-2 text-[14px] font-semibold text-[#1F3A8A]"
          >
            {voiceState === "listening" && (
              <div className="flex h-5 items-center gap-1" aria-hidden="true">
                <span
                  className="kyr-wave-bar h-4 w-1 rounded-full bg-[#1F3A8A]"
                  style={{ animationDelay: "0ms" }}
                />
                <span
                  className="kyr-wave-bar h-5 w-1 rounded-full bg-[#1F3A8A]"
                  style={{ animationDelay: "150ms" }}
                />
                <span
                  className="kyr-wave-bar h-3 w-1 rounded-full bg-[#1F3A8A]"
                  style={{ animationDelay: "300ms" }}
                />
                <span
                  className="kyr-wave-bar h-4 w-1 rounded-full bg-[#1F3A8A]"
                  style={{ animationDelay: "450ms" }}
                />
              </div>
            )}
            {voiceState === "thinking" && (
              <Loader2 className="h-5 w-5 animate-spin" strokeWidth={1.75} />
            )}
            {voiceState === "speaking" && (
              <Volume2 className="h-5 w-5" strokeWidth={1.75} />
            )}
            <span>{voiceStatusLabel()}</span>
          </div>
        )}

        <label htmlFor="kyr-composer" className="sr-only">
          Type or tap the mic to speak
        </label>
        <textarea
          ref={textareaRef}
          id="kyr-composer"
          rows={sticky ? 2 : 1}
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
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void askQuestion(textInput);
            }
          }}
          placeholder={sticky ? ui.inputPlaceholder : ui.orTypeQuestion}
          className={`max-h-[224px] w-full resize-none overflow-y-auto bg-transparent text-[16px] text-[#0F172A] placeholder:text-[#64748B] focus:outline-none ${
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
              aria-label="Upload notice, PDF, or photo"
              title="Upload notice, PDF, or photo"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#FAFAF9] text-[#475569] ring-1 ring-slate-900/10 transition-colors duration-150 hover:bg-[#E8EDF9] hover:text-[#1F3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] disabled:opacity-50"
            >
              <Paperclip className="h-5 w-5" strokeWidth={1.75} />
            </button>

            <div className="relative inline-flex items-center">
              <label htmlFor="composer-language-select" className="sr-only">
                Language
              </label>
              <select
                id="composer-language-select"
                value={languageCode}
                onChange={(e) => setLanguageCode(e.target.value as LanguageCode)}
                className="min-h-[36px] appearance-none rounded-full bg-[#FAFAF9] py-1 pr-7 pl-3.5 text-[14px] font-medium text-[#0F172A] ring-1 ring-slate-900/10 transition-colors duration-150 hover:bg-[#E8EDF9] hover:text-[#1F3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.nativeLabel}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-2 h-4 w-4 text-[#475569]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </div>
          </div>

          <div className="flex shrink-0 flex-nowrap items-center gap-2">
            {sticky && (
              <div className="relative flex items-center justify-center">
                {voiceState === "listening" && (
                  <motion.span
                    aria-hidden="true"
                    initial={{ scale: 1, opacity: 0.6 }}
                    animate={{ scale: 1.45, opacity: 0 }}
                    transition={{
                      repeat: Infinity,
                      duration: 1.2,
                      ease: "easeOut",
                    }}
                    className="absolute inset-0 rounded-full bg-[#1F3A8A]/30"
                  />
                )}
                <motion.button
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.95 }}
                  type="button"
                  onClick={() => void handleMicToggle()}
                  disabled={voiceState === "thinking"}
                  aria-label={
                    voiceState === "listening"
                      ? "Listening, tap to stop"
                      : voiceState === "speaking"
                      ? "Stop speaking"
                      : "Start speaking"
                  }
                  title={
                    voiceState === "listening"
                      ? "Listening, tap to stop"
                      : "Tap to speak"
                  }
                  className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white shadow-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] focus-visible:ring-offset-2 disabled:opacity-50 ${
                    voiceState === "listening"
                      ? "bg-[#B42318] hover:bg-[#911B12]"
                      : "bg-[#1F3A8A] hover:bg-[#172D6B]"
                  }`}
                >
                  {voiceState === "listening" ? (
                    <Square className="h-4 w-4 fill-current" strokeWidth={1.75} />
                  ) : voiceState === "thinking" ? (
                    <Loader2 className="h-5 w-5 animate-spin" strokeWidth={1.75} />
                  ) : voiceState === "speaking" ? (
                    <VolumeX className="h-5 w-5" strokeWidth={1.75} />
                  ) : (
                    <Mic className="h-5 w-5" strokeWidth={1.75} />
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
              aria-label="Ask"
              title="Enter to send, Shift+Enter for new line"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#1F3A8A] text-white shadow-sm transition-colors duration-150 hover:bg-[#172D6B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] focus-visible:ring-offset-2 disabled:bg-[#E8EDF9] disabled:text-[#1F3A8A]/50 disabled:shadow-none"
            >
              <Send className="h-4 w-4" strokeWidth={2} />
            </motion.button>
          </div>
        </div>
      </form>

      <p
        lang={languageCode}
        className={`mt-2.5 line-clamp-2 text-center text-[13px] text-[#475569] ${
          isIndic ? "tracking-normal" : ""
        }`}
      >
        {ui.disclaimerPrefix}{" "}
        <a
          href="tel:15100"
          className="font-semibold tabular-nums text-[#1F3A8A] underline hover:text-[#172D6B]"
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
      <div className="flex h-dvh overflow-x-hidden bg-[#FAFAF9] text-[#0F172A]">
        {/* Flush Full-Height Desktop Sidebar */}
        <aside
          className={`hidden h-dvh shrink-0 border-r border-[#E7E4DD] bg-[#F3F1EB] transition-[width] duration-150 lg:block ${
            sidebarExpanded ? "w-[260px]" : "w-[56px]"
          }`}
        >
          {renderSidebarContent(false, !sidebarExpanded)}
        </aside>

        {/* Mobile/Tablet Overlay Drawer */}
        {drawerOpen && (
          <div className="fixed inset-0 z-40 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-950/30"
              onClick={() => {
                setDrawerOpen(false);
                menuButtonRef.current?.focus();
              }}
            />
            <aside className="relative z-50 h-dvh w-[85vw] max-w-[280px] border-r border-[#E7E4DD] bg-[#F3F1EB]">
              {renderSidebarContent(true, false)}
            </aside>
          </div>
        )}

        {/* Main Content */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Top Bar (topic name on left, no top-right language selector) */}
          <header className="flex h-12 shrink-0 items-center justify-between gap-3 px-4">
            <div className="flex min-w-0 items-center gap-2">
              <button
                ref={menuButtonRef}
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open menu"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] text-[#0F172A] transition-colors duration-150 hover:bg-[#E7E4DD]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] lg:hidden"
              >
                <Menu className="h-5 w-5" strokeWidth={1.75} />
              </button>

              {activeTab === "voice" ? (
                <div className="relative inline-flex items-center">
                  <label htmlFor="topbar-topic-select" className="sr-only">
                    Select legal topic
                  </label>
                  <select
                    id="topbar-topic-select"
                    value={activeTopic}
                    onChange={(e) => setActiveTopic(e.target.value as TopicId)}
                    lang={languageCode}
                    className={`appearance-none rounded-lg bg-transparent py-1 pr-6 pl-1.5 text-[14px] font-medium text-[#0F172A] transition-colors hover:bg-[#F3F1EB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] ${
                      isIndic ? "tracking-normal" : ""
                    }`}
                  >
                    {TOPICS.map((t) => (
                      <option key={t.id} value={t.id}>
                        {ui.topics[t.id]}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute right-1 h-4 w-4 text-[#475569]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </div>
              ) : (
                <span className="truncate text-[14px] font-medium text-[#475569]">
                  {pageTitle}
                </span>
              )}
            </div>

            {activeTab === "voice" && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-pressed={autoSpeak}
                  onClick={() => setAutoSpeak((prev) => !prev)}
                  title="Automatically read replies aloud"
                  className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] ${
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
                  <span className="hidden sm:inline">
                    {autoSpeak ? "Voice replies: On" : "Voice replies: Off"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => startNewChat(activeTopic)}
                  aria-label="New chat"
                  title="New chat"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] text-[#0F172A] transition-colors duration-150 hover:bg-[#E7E4DD]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] md:hidden"
                >
                  <Plus className="h-5 w-5" strokeWidth={1.75} />
                </button>
              </div>
            )}
          </header>

          {/* Scrollable Workspace */}
          <div className="flex flex-1 flex-col overflow-y-auto px-4">
            <main className="mx-auto flex w-full max-w-[720px] flex-1 flex-col">
              {activeTab === "voice" && (
                <>
                  {messages.length === 0 ? (
                    <div className="flex flex-1 flex-col justify-between pb-6 pt-2">
                      <div className="space-y-4">
                        {loadedCase && (
                          <div className="flex items-center justify-between gap-2 rounded-2xl bg-white px-4 py-3 text-[14px] shadow-[0_2px_12px_rgb(0,0,0,0.03)] ring-1 ring-slate-900/[0.05]">
                            <div>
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
                              aria-label="Remove loaded case"
                              className="rounded-lg p-1 text-[#475569] hover:bg-slate-100"
                            >
                              <X className="h-5 w-5" strokeWidth={1.75} />
                            </button>
                          </div>
                        )}

                        {voiceFallbackNote && (
                          <div
                            role="status"
                            className="rounded-2xl bg-[#FFFBEB] px-4 py-3 text-[14px] font-medium text-[#92400E] ring-1 ring-amber-900/10"
                          >
                            {voiceFallbackNote}
                          </div>
                        )}

                        {errorMsg && (
                          <div
                            role="alert"
                            className="flex items-center justify-between gap-3 rounded-2xl bg-[#FDECEA] p-4 text-[14px] font-medium text-[#B42318] ring-1 ring-red-900/10"
                          >
                            <span>{errorMsg}</span>
                            {lastFailedQuestion && (
                              <button
                                type="button"
                                onClick={() =>
                                  void askQuestion(lastFailedQuestion)
                                }
                                className="flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 text-[13px] font-semibold text-[#B42318] shadow-xs ring-1 ring-red-900/15 hover:bg-red-50"
                              >
                                <RefreshCw
                                  className="h-4 w-4"
                                  strokeWidth={1.75}
                                />
                                <span>Retry</span>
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
                        className="my-auto flex flex-col items-center py-4 text-center"
                      >
                        <h1
                          lang={languageCode}
                          className="text-[26px] font-semibold leading-[1.35] tracking-normal text-[#0F172A] md:text-[30px]"
                        >
                          {ui.heroTitle}
                        </h1>
                        <p
                          lang={languageCode}
                          className={`mt-1.5 text-[14px] text-[#6B6860] ${
                            isIndic ? "tracking-normal" : ""
                          }`}
                        >
                          {ui.heroSubtitle}
                        </p>

                        {/* Central Mic + Symmetrical Waveform Bars */}
                        <div className="mt-7 flex items-center justify-center gap-6 sm:gap-8">
                          <div
                            className="hidden items-center gap-1.5 sm:flex"
                            aria-hidden="true"
                          >
                            {[12, 18, 28, 16, 36, 46, 26, 18, 32, 20, 14].map(
                              (h, i) => (
                                <span
                                  key={`wl-${i}`}
                                  style={{
                                    width: 4,
                                    height: `${h}px`,
                                    animationDelay: `${i * 90}ms`,
                                    backgroundColor:
                                      voiceState === "listening" ||
                                      voiceState === "speaking"
                                        ? "#1F3A8A"
                                        : "#B9C9F0",
                                  }}
                                  className={`rounded-full transition-colors duration-200 ${
                                    voiceState === "listening" ||
                                    voiceState === "speaking"
                                      ? "kyr-wave-bar"
                                      : ""
                                  }`}
                                />
                              )
                            )}
                          </div>

                          <div className="relative flex items-center justify-center">
                            {voiceState === "listening" && (
                              <motion.span
                                aria-hidden="true"
                                initial={{ scale: 1, opacity: 0.55 }}
                                animate={{ scale: 1.45, opacity: 0 }}
                                transition={{
                                  repeat: Infinity,
                                  duration: 1.25,
                                  ease: "easeOut",
                                }}
                                className="absolute inset-0 rounded-full bg-[#1F3A8A]/25"
                              />
                            )}
                            <motion.button
                              whileHover={{ scale: 1.04 }}
                              whileTap={{ scale: 0.96 }}
                              type="button"
                              onClick={() => void handleMicToggle()}
                              disabled={voiceState === "thinking"}
                              aria-label={
                                voiceState === "listening"
                                  ? "Listening, tap to stop"
                                  : voiceState === "speaking"
                                  ? "Stop speaking"
                                  : ui.tapToSpeak
                              }
                              style={{
                                width: 96,
                                height: 96,
                                boxShadow:
                                  voiceState === "listening"
                                    ? "0 0 0 12px #FEE2E2, 0 12px 30px rgba(180,35,24,0.28)"
                                    : "0 0 0 12px #E8EDF9, 0 12px 30px rgba(31,58,138,0.28)",
                              }}
                              className={`relative flex items-center justify-center rounded-full text-white transition-colors duration-150 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1F3A8A] disabled:opacity-60 ${
                                voiceState === "listening"
                                  ? "bg-[#B42318] hover:bg-[#911B12]"
                                  : "bg-[#1F3A8A] hover:bg-[#172D6B]"
                              }`}
                            >
                              {voiceState === "listening" ? (
                                <Square
                                  className="h-8 w-8 fill-current"
                                  strokeWidth={1.75}
                                />
                              ) : voiceState === "thinking" ? (
                                <Loader2
                                  className="h-9 w-9 animate-spin"
                                  strokeWidth={1.75}
                                />
                              ) : voiceState === "speaking" ? (
                                <VolumeX className="h-9 w-9" strokeWidth={1.75} />
                              ) : (
                                <Mic className="h-9 w-9" strokeWidth={1.75} />
                              )}
                            </motion.button>
                          </div>

                          <div
                            className="hidden items-center gap-1.5 sm:flex"
                            aria-hidden="true"
                          >
                            {[14, 20, 32, 18, 26, 46, 36, 16, 28, 18, 12].map(
                              (h, i) => (
                                <span
                                  key={`wr-${i}`}
                                  style={{
                                    width: 4,
                                    height: `${h}px`,
                                    animationDelay: `${i * 90}ms`,
                                    backgroundColor:
                                      voiceState === "listening" ||
                                      voiceState === "speaking"
                                        ? "#1F3A8A"
                                        : "#B9C9F0",
                                  }}
                                  className={`rounded-full transition-colors duration-200 ${
                                    voiceState === "listening" ||
                                    voiceState === "speaking"
                                      ? "kyr-wave-bar"
                                      : ""
                                  }`}
                                />
                              )
                            )}
                          </div>
                        </div>

                        {/* Status Pill */}
                        <div
                          lang={languageCode}
                          className={`mt-6 inline-flex items-center gap-2 rounded-full bg-white px-4 py-1.5 text-[13px] font-medium text-[#0F172A] shadow-2xs ring-1 ring-slate-900/[0.06] ${
                            isIndic ? "tracking-normal" : ""
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${
                              voiceState === "listening"
                                ? "animate-pulse bg-[#B42318]"
                                : voiceState === "thinking"
                                ? "animate-pulse bg-[#1F3A8A]"
                                : "bg-[#2563EB]"
                            }`}
                          />
                          {voiceState === "idle" ? (
                            <span className="font-semibold">
                              {ui.tapToSpeak}
                            </span>
                          ) : (
                            <span>{voiceStatusLabel()}</span>
                          )}
                        </div>

                        {/* 3 Feature / Trust Pills */}
                        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                          <button
                            type="button"
                            aria-pressed={autoSpeak}
                            onClick={() => setAutoSpeak((prev) => !prev)}
                            lang={languageCode}
                            className={`inline-flex min-h-[36px] items-center gap-2 rounded-full px-4 py-1.5 text-[13px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] ${
                              isIndic ? "tracking-normal" : ""
                            } ${
                              autoSpeak
                                ? "bg-[#E8EDF9] text-[#1F3A8A] ring-1 ring-[#1F3A8A]/25"
                                : "bg-white text-[#0F172A] shadow-2xs ring-1 ring-slate-900/[0.06] hover:bg-[#F3F1EB]"
                            }`}
                          >
                            <Headphones
                              className="h-4 w-4 text-[#1F3A8A]"
                              strokeWidth={1.75}
                            />
                            <span>{ui.featureVoice}</span>
                          </button>

                          <span
                            lang={languageCode}
                            className={`inline-flex min-h-[36px] items-center gap-2 rounded-full bg-white px-4 py-1.5 text-[13px] font-medium text-[#0F172A] shadow-2xs ring-1 ring-slate-900/[0.06] ${
                              isIndic ? "tracking-normal" : ""
                            }`}
                          >
                            <Zap
                              className="h-4 w-4 text-[#1F3A8A]"
                              strokeWidth={1.75}
                            />
                            <span>{ui.featureFast}</span>
                          </span>

                          <span
                            lang={languageCode}
                            className={`inline-flex min-h-[36px] items-center gap-2 rounded-full bg-white px-4 py-1.5 text-[13px] font-medium text-[#0F172A] shadow-2xs ring-1 ring-slate-900/[0.06] ${
                              isIndic ? "tracking-normal" : ""
                            }`}
                          >
                            <ShieldCheck
                              className="h-4 w-4 text-[#1F3A8A]"
                              strokeWidth={1.75}
                            />
                            <span>{ui.featureReliable}</span>
                          </span>
                        </div>
                      </motion.div>

                      {renderComposerAndNotice(false)}
                    </div>
                  ) : (
                    /* Active Conversation */
                    <div className="flex flex-1 flex-col justify-between gap-4 pt-2">
                      <div className="space-y-6">
                        {loadedCase && (
                          <div className="flex items-center justify-between gap-2 rounded-2xl bg-white px-4 py-3 text-[14px] shadow-[0_2px_12px_rgb(0,0,0,0.03)] ring-1 ring-slate-900/[0.05]">
                            <div>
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
                              aria-label="Remove loaded case"
                              className="rounded-lg p-1 text-[#475569] hover:bg-slate-100"
                            >
                              <X className="h-5 w-5" strokeWidth={1.75} />
                            </button>
                          </div>
                        )}

                        {voiceFallbackNote && (
                          <div
                            role="status"
                            className="rounded-2xl bg-[#FFFBEB] px-4 py-3 text-[14px] font-medium text-[#92400E] ring-1 ring-amber-900/10"
                          >
                            {voiceFallbackNote}
                          </div>
                        )}

                        {errorMsg && (
                          <div
                            role="alert"
                            className="flex items-center justify-between gap-3 rounded-2xl bg-[#FDECEA] p-4 text-[14px] font-medium text-[#B42318] ring-1 ring-red-900/10"
                          >
                            <span>{errorMsg}</span>
                            {lastFailedQuestion && (
                              <button
                                type="button"
                                onClick={() =>
                                  void askQuestion(lastFailedQuestion)
                                }
                                className="flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 text-[13px] font-semibold text-[#B42318] shadow-xs ring-1 ring-red-900/15 hover:bg-red-50"
                              >
                                <RefreshCw
                                  className="h-4 w-4"
                                  strokeWidth={1.75}
                                />
                                <span>Retry</span>
                              </button>
                            )}
                          </div>
                        )}

                        <section
                          aria-live="polite"
                          aria-label="Conversation"
                          className="space-y-6"
                        >
                          {messages.map((msg, msgIndex) => {
                            if (msg.role === "user") {
                              const isEditing = editingMessageId === msg.id;

                              if (isEditing) {
                                const submitEdit = () => {
                                  const nextText = editingText.trim();
                                  if (!nextText || voiceState === "thinking") {
                                    return;
                                  }
                                  const prior = messages.slice(0, msgIndex);
                                  setEditingMessageId(null);
                                  setEditingText("");
                                  void askQuestion(nextText, prior);
                                };

                                return (
                                  <div
                                    key={msg.id}
                                    className="flex justify-end"
                                  >
                                    <div className="w-full max-w-[85%] rounded-2xl bg-white p-3 shadow-[0_4px_16px_rgb(0,0,0,0.06)] ring-1 ring-[#1F3A8A]/25">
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
                                            setEditingMessageId(null);
                                            setEditingText("");
                                          }
                                        }}
                                        aria-label="Edit message"
                                        className={`w-full resize-none bg-transparent text-[16px] text-[#0F172A] focus:outline-none ${
                                          isIndic ? "indic-reading" : ""
                                        }`}
                                      />
                                      <div className="mt-2 flex items-center justify-end gap-2">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingMessageId(null);
                                            setEditingText("");
                                          }}
                                          className="rounded-full px-3 py-1.5 text-[13px] font-medium text-[#475569] transition-colors hover:bg-[#F3F1EB] hover:text-[#0F172A]"
                                        >
                                          {ui.cancel}
                                        </button>
                                        <button
                                          type="button"
                                          disabled={
                                            !editingText.trim() ||
                                            voiceState === "thinking"
                                          }
                                          onClick={submitEdit}
                                          className="rounded-full bg-[#1F3A8A] px-3.5 py-1.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#172D6B] disabled:bg-slate-200 disabled:text-slate-400"
                                        >
                                          Save
                                        </button>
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
                                  <div className="group ml-auto flex max-w-[85%] flex-col items-end gap-1">
                                    <div
                                      lang={languageCode}
                                      className={`w-full rounded-2xl bg-[#E8EDF9] px-4 py-3 text-[16px] text-[#0F172A] shadow-2xs ${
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
                                        aria-label="Copy message"
                                        title="Copy"
                                        className="flex h-7 w-7 items-center justify-center rounded-lg text-[#64748B] transition-colors hover:bg-[#E7E4DD]/60 hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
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
                                        aria-label="Edit message"
                                        title="Edit"
                                        className="flex h-7 w-7 items-center justify-center rounded-lg text-[#64748B] transition-colors hover:bg-[#E7E4DD]/60 hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] disabled:opacity-30"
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

                            const { rights, steps } = formatAnswerSections(
                              msg.text
                            );

                            return (
                              <React.Fragment key={msg.id}>
                                {msg.emergency && (
                                  <div
                                    role="alert"
                                    className="rounded-2xl bg-[#FDECEA] p-4 text-[14px] font-semibold text-[#B42318] ring-1 ring-red-900/15"
                                  >
                                    <div className="flex items-start gap-2.5">
                                      <ShieldAlert
                                        className="mt-0.5 h-5 w-5 shrink-0"
                                        strokeWidth={1.75}
                                      />
                                      <p className="tabular-nums">
                                        If you are in danger call{" "}
                                        <a href="tel:112" className="underline">
                                          112
                                        </a>
                                        . Women helpline{" "}
                                        <a href="tel:181" className="underline">
                                          181
                                        </a>
                                        . Child helpline{" "}
                                        <a href="tel:1098" className="underline">
                                          1098
                                        </a>
                                        . Free legal aid{" "}
                                        <a
                                          href="tel:15100"
                                          className="underline"
                                        >
                                          NALSA 15100
                                        </a>
                                        .
                                      </p>
                                    </div>
                                  </div>
                                )}

                                <motion.article
                                  initial={{ opacity: 0, y: 6 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  transition={{ duration: 0.18 }}
                                  lang={languageCode}
                                  className={`space-y-4 text-[17px] text-[#0F172A] ${
                                    isIndic ? "indic-reading" : ""
                                  }`}
                                >
                                  {msg.isDemo && (
                                    <span className="inline-block rounded-full bg-[#FFFBEB] px-3 py-0.5 text-[13px] font-semibold text-[#92400E] ring-1 ring-amber-900/10">
                                      Demo mode
                                    </span>
                                  )}

                                  <div>
                                    <h2 className="text-[18px] font-semibold text-[#0F172A]">
                                      Your rights
                                    </h2>
                                    <p className="mt-1 whitespace-pre-line">
                                      {renderFormattedText(rights)}
                                    </p>
                                  </div>

                                  <div>
                                    <h2 className="text-[18px] font-semibold text-[#0F172A]">
                                      What you can do
                                    </h2>
                                    <p className="mt-1 whitespace-pre-line">
                                      {renderFormattedText(steps)}
                                    </p>
                                  </div>

                                  <div>
                                    <h2 className="text-[18px] font-semibold text-[#0F172A]">
                                      Where to get help
                                    </h2>
                                    <p className="mt-1 text-[14px] text-[#475569]">
                                      Call free legal aid at{" "}
                                      <a
                                        href="tel:15100"
                                        className="font-semibold tabular-nums text-[#1F3A8A] underline"
                                      >
                                        NALSA 15100
                                      </a>{" "}
                                      or consult a lawyer for advice on your
                                      situation.{" "}
                                      <a
                                        href={
                                          TOPIC_ACTION_GUIDES[activeTopic]
                                            .portalUrl
                                        }
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 font-semibold text-[#1F3A8A] underline"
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
                                        Keep ready:
                                      </span>{" "}
                                      {
                                        TOPIC_ACTION_GUIDES[activeTopic]
                                          .documents
                                      }
                                    </p>
                                  </div>

                                  {/* Helpful contacts */}
                                  <div className="rounded-2xl bg-white p-4 shadow-[0_2px_12px_rgb(0,0,0,0.03)] ring-1 ring-slate-900/[0.05]">
                                    <p className="text-[13px] font-semibold text-[#475569]">
                                      Helpful contacts
                                    </p>
                                    <div className="mt-2 flex flex-wrap gap-2">
                                      {currentTopic.contacts.map((c) => (
                                        <a
                                          key={c.number}
                                          href={`tel:${c.number}`}
                                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#FAFAF9] px-3.5 text-[13px] font-semibold text-[#0F172A] tabular-nums ring-1 ring-slate-900/[0.08] transition-colors duration-150 hover:bg-[#E8EDF9] hover:text-[#1F3A8A]"
                                        >
                                          <span>{c.name}:</span>
                                          <span className="text-[#1F3A8A]">
                                            {c.number}
                                          </span>
                                        </a>
                                      ))}
                                    </div>
                                  </div>

                                  {/* Collapsed Sources */}
                                  <details className="rounded-2xl bg-white px-4 py-2.5 text-[14px] text-[#475569] shadow-[0_2px_12px_rgb(0,0,0,0.03)] ring-1 ring-slate-900/[0.05]">
                                    <summary className="cursor-pointer font-semibold text-[#0F172A] focus-visible:outline-none">
                                      Sources
                                    </summary>
                                    <ul className="mt-2 space-y-1">
                                      {msg.sources && msg.sources.length > 0 ? (
                                        msg.sources.map((src, idx) => (
                                          <li key={idx}>
                                            {src.url ? (
                                              <a
                                                href={src.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="font-medium text-[#1F3A8A] underline"
                                              >
                                                {src.label}
                                              </a>
                                            ) : (
                                              <span>{src.label}</span>
                                            )}
                                          </li>
                                        ))
                                      ) : (
                                        <li>
                                          {msg.usedLawFallback
                                            ? "Local fallback legal summaries"
                                            : "KYR legal knowledge base"}
                                        </li>
                                      )}
                                    </ul>
                                  </details>

                                  {/* Action Buttons */}
                                  <div className="flex items-center gap-2 pt-1">
                                    <button
                                      type="button"
                                      onClick={() => void handleSpeak(msg.text)}
                                      aria-label="Listen"
                                      title="Listen"
                                      className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#475569] shadow-2xs ring-1 ring-slate-900/[0.08] transition-colors duration-150 hover:bg-[#E8EDF9] hover:text-[#1F3A8A]"
                                    >
                                      <Volume2
                                        className="h-5 w-5"
                                        strokeWidth={1.75}
                                      />
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleCopy(msg.id, msg.text)
                                      }
                                      aria-label="Copy"
                                      title="Copy"
                                      className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#475569] shadow-2xs ring-1 ring-slate-900/[0.08] transition-colors duration-150 hover:bg-[#E8EDF9] hover:text-[#1F3A8A]"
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
                                      aria-label="Share on WhatsApp"
                                      title="Share on WhatsApp"
                                      className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#475569] shadow-2xs ring-1 ring-slate-900/[0.08] transition-colors duration-150 hover:bg-[#E8EDF9] hover:text-[#1F3A8A]"
                                    >
                                      <Share2
                                        className="h-5 w-5"
                                        strokeWidth={1.75}
                                      />
                                    </a>
                                  </div>
                                </motion.article>
                              </React.Fragment>
                            );
                          })}

                          {voiceState === "thinking" && (
                            <div
                              aria-label="Thinking"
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

                          <div ref={chatEndRef} />
                        </section>
                      </div>

                      {renderComposerAndNotice(true)}
                    </div>
                  )}
                </>
              )}

              {activeTab === "case" && (
                <div className="py-4">
                  <CaseStatusPanel
                    languageCode={languageCode}
                    sarvamConfigured={health.sarvamConfigured}
                    ecourtsConfigured={health.ecourtsConfigured}
                    loadedCase={loadedCase}
                    onCaseLoaded={(c) => setLoadedCase(c)}
                    onSpeakText={handleSpeak}
                    onAskAboutCase={() => setActiveTab("voice")}
                  />
                </div>
              )}

              {activeTab === "help" && (
                <div className="py-4">
                  <HelpPanel
                    onCopyNumber={(num) => showToast(`Copied ${num}`)}
                  />
                </div>
              )}

              {activeTab === "privacy" && (
                <div className="py-4">
                  <PrivacyPanel onClearSession={executeClearData} />
                </div>
              )}
            </main>
          </div>
        </div>

        {/* Toast */}
        <div
          aria-live="polite"
          className="pointer-events-none fixed right-4 bottom-4 z-50"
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

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-dvh items-center justify-center bg-[#FAFAF9] text-[#475569]">
          Loading KYR...
        </div>
      }
    >
      <KyrWorkspace />
    </Suspense>
  );
}
