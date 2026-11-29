"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowUp,
  Briefcase,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  FileSearch,
  HelpCircle,
  Home,
  Info,
  Loader2,
  Menu,
  MessageSquare,
  Mic,
  PanelLeftClose,
  PanelLeftOpen,
  Phone,
  Plus,
  RefreshCw,
  Scale,
  Share2,
  ShieldAlert,
  ShoppingBag,
  Siren,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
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
import { renderFormattedText } from "@/lib/format";
import CaseStatusPanel from "@/components/CaseStatusPanel";
import HelpPanel from "@/components/HelpPanel";

type AppTab = "voice" | "case" | "help";
type VoiceState = "idle" | "listening" | "thinking" | "speaking";

interface TopicConfig {
  id: TopicId;
  label: string;
  chips: string[];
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
    chips: [
      "A shop refuses to refund a defective product",
      "I was charged more than the printed price",
      "An online order never arrived",
    ],
    contacts: [
      { name: "National consumer helpline", number: "1915" },
      { name: "NALSA free legal aid", number: "15100" },
    ],
    icon: ShoppingBag,
  },
  {
    id: "labour",
    label: "Labour and wages",
    chips: [
      "I have not been paid for 3 months",
      "My employer fired me without notice",
      "I am not getting minimum wages",
    ],
    contacts: [{ name: "NALSA free legal aid", number: "15100" }],
    icon: Briefcase,
  },
  {
    id: "women_family",
    label: "Women and family",
    chips: [
      "My husband threatens me",
      "I am facing harassment at work",
      "How do I get free legal help?",
    ],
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
    chips: [
      "How do I file an FIR?",
      "The police refused to register my complaint",
      "What is a zero FIR?",
    ],
    contacts: [
      { name: "Emergency and police", number: "112" },
      { name: "NALSA free legal aid", number: "15100" },
    ],
    icon: Siren,
  },
  {
    id: "property",
    label: "Property and land",
    chips: [
      "A neighbour is occupying my land",
      "My landlord is not returning my deposit",
      "How do I check land ownership?",
    ],
    contacts: [{ name: "NALSA free legal aid", number: "15100" }],
    icon: Home,
  },
  {
    id: "general",
    label: "General questions",
    chips: [
      "I have not been paid for 3 months",
      "A shop refuses to refund a defective product",
      "How do I file an FIR?",
      "My husband threatens me",
      "A neighbour is occupying my land",
    ],
    contacts: [
      { name: "NALSA free legal aid", number: "15100" },
      { name: "Emergency and police", number: "112" },
    ],
    icon: MessageSquare,
  },
];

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

function KyrMark() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="32" height="32" rx="8" fill="#1F3A8A" />
      <path
        d="M16 7v18M10 25h12M9 12h14M9 12l-2.5 5.5a3 3 0 0 0 5 0L9 12Zm14 0-2.5 5.5a3 3 0 0 0 5 0L23 12Z"
        stroke="#FFFFFF"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function KyrWorkspace() {
  const searchParams = useSearchParams();

  const [activeTab, setActiveTab] = useState<AppTab>("voice");
  const [activeTopic, setActiveTopic] = useState<TopicId>("general");
  const [languageCode, setLanguageCode] = useState<LanguageCode>("hi-IN");
  const [sidebarExpanded, setSidebarExpanded] = useState(true);
  const [topicsOpen, setTopicsOpen] = useState(true);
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
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const currentTopic =
    TOPICS.find((t) => t.id === activeTopic) || TOPICS[TOPICS.length - 1];
  const isIndic = languageCode !== "en-IN";

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(null), 3000);
  };

  useEffect(() => {
    const langParam = searchParams.get("lang") as LanguageCode | null;
    if (langParam && LANGUAGES.some((l) => l.code === langParam)) {
      setLanguageCode(langParam);
    }
    const tabParam = searchParams.get("tab") as AppTab | null;
    if (tabParam === "voice" || tabParam === "case" || tabParam === "help") {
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

  // Auto-grow textarea between 2 and 8 lines
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const maxPx = 224; // ~8 lines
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

  const askQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed) return;

    setErrorMsg(null);
    setLastFailedQuestion(null);
    stopSpeaking();

    const chatId = activeChatId || `chat-${Date.now()}`;
    if (!activeChatId) setActiveChatId(chatId);

    const emergencyDetected = hasEmergencySignal(trimmed);
    const userMsg: ChatMessage = {
      id: `${Date.now()}-u`,
      role: "user",
      text: trimmed,
      emergency: emergencyDetected,
      timestamp: Date.now(),
    };

    const withUser = [...messages, userMsg];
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
          history: messages.map((m) => ({ role: m.role, text: m.text })),
          caseContext: loadedCase,
        }),
      });

      const data = (await res.json()) as {
        reply?: string;
        provider?: "groq" | "gemini" | "claude" | "demo";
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
        setLastFailedQuestion(trimmed);
        setTextInput(trimmed);
        setVoiceState("idle");
        return;
      }

      setTextInput("");

      const assistantMsg: ChatMessage = {
        id: `${Date.now()}-a`,
        role: "assistant",
        text: data.reply,
        provider: data.provider,
        isDemo: data.isDemo,
        usedLawFallback: data.usedLawFallback,
        emergency: Boolean(data.emergency || emergencyDetected),
        sources: Array.isArray(data.sources) ? data.sources : [],
        timestamp: Date.now(),
      };

      const withAssistant = [...withUser, assistantMsg];
      setMessages(withAssistant);
      syncSessionChat(chatId, activeTopic, withAssistant, loadedCase);
      setVoiceState("idle");
    } catch {
      setErrorMsg("Network error. Check your connection and try again.");
      setLastFailedQuestion(trimmed);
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
      ? "Case status"
      : activeTab === "help"
      ? "Help"
      : currentTopic.label;

  const renderSidebarContent = (isDrawer: boolean, collapsedRail: boolean) => {
    const rowBase =
      "flex h-[36px] w-full items-center gap-[8px] rounded-[8px] px-[12px] text-left text-[15px] whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]";
    const rowActive =
      "border-l-[3px] border-l-[#1F3A8A] bg-[#E8EDF9] pl-[9px] font-semibold text-[#1F3A8A]";
    const rowIdle =
      "font-medium text-[#1B1A17] hover:bg-[#E7E4DD]/60 active:bg-[#E7E4DD]";

    if (collapsedRail && !isDrawer) {
      return (
        <div className="flex h-full flex-col items-center justify-between py-2">
          <div className="flex flex-col items-center gap-1">
            <div className="flex h-[56px] items-center justify-center">
              <button
                type="button"
                onClick={() => setSidebarExpanded(true)}
                aria-label="Expand sidebar"
                title="Expand sidebar"
                className="flex h-[36px] w-[36px] items-center justify-center rounded-[8px] text-[#6B6860] transition-colors duration-150 hover:bg-[#E7E4DD]/60 hover:text-[#1B1A17] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
              >
                <PanelLeftOpen className="h-5 w-5" strokeWidth={1.75} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => startNewChat(activeTopic)}
              aria-label="New chat"
              title="New chat"
              className="flex h-[36px] w-[36px] items-center justify-center rounded-[8px] text-[#1B1A17] transition-colors duration-150 hover:bg-[#E7E4DD]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
            >
              <Plus className="h-5 w-5" strokeWidth={1.75} />
            </button>

            <button
              type="button"
              aria-label="Case status"
              title="Case status"
              aria-current={activeTab === "case" ? "page" : undefined}
              onClick={() => setActiveTab("case")}
              className={`flex h-[36px] w-[36px] items-center justify-center rounded-[8px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] ${
                activeTab === "case"
                  ? "bg-[#E8EDF9] text-[#1F3A8A]"
                  : "text-[#6B6860] hover:bg-[#E7E4DD]/60 hover:text-[#1B1A17]"
              }`}
            >
              <FileSearch className="h-5 w-5" strokeWidth={1.75} />
            </button>

            <button
              type="button"
              aria-label="Help"
              title="Help"
              aria-current={activeTab === "help" ? "page" : undefined}
              onClick={() => setActiveTab("help")}
              className={`flex h-[36px] w-[36px] items-center justify-center rounded-[8px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] ${
                activeTab === "help"
                  ? "bg-[#E8EDF9] text-[#1F3A8A]"
                  : "text-[#6B6860] hover:bg-[#E7E4DD]/60 hover:text-[#1B1A17]"
              }`}
            >
              <HelpCircle className="h-5 w-5" strokeWidth={1.75} />
            </button>

            <div className="mt-2 flex flex-col items-center gap-1">
              {TOPICS.map((topic) => {
                const Icon = topic.icon;
                const active =
                  activeTab === "voice" && activeTopic === topic.id;
                return (
                  <button
                    key={topic.id}
                    type="button"
                    aria-label={topic.label}
                    title={topic.label}
                    aria-current={active ? "page" : undefined}
                    onClick={() => startNewChat(topic.id)}
                    className={`flex h-[36px] w-[36px] items-center justify-center rounded-[8px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] ${
                      active
                        ? "bg-[#E8EDF9] text-[#1F3A8A]"
                        : "text-[#6B6860] hover:bg-[#E7E4DD]/60 hover:text-[#1B1A17]"
                    }`}
                  >
                    <Icon className="h-5 w-5" strokeWidth={1.75} />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex w-full flex-col items-center gap-1 border-t border-[#E7E4DD] p-2">
            <button
              type="button"
              onClick={() => {
                setSidebarExpanded(true);
                setConfirmClear(true);
              }}
              aria-label="Clear my data"
              title="Clear my data"
              className="flex h-[36px] w-[36px] items-center justify-center rounded-[8px] text-[#6B6860] transition-colors duration-150 hover:bg-[#E7E4DD]/60 hover:text-[#1B1A17] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
            >
              <Trash2 className="h-5 w-5" strokeWidth={1.75} />
            </button>

            <a
              href="tel:112"
              aria-label="Emergency 112"
              title="Emergency 112"
              className="flex h-[36px] w-[36px] items-center justify-center rounded-[8px] text-[#B42318] transition-colors duration-150 hover:bg-[#FDECEA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
            >
              <Phone className="h-5 w-5" strokeWidth={1.75} />
            </a>

            <button
              type="button"
              onClick={() => setActiveTab("help")}
              aria-label="Privacy and about"
              title="Privacy and about"
              className="flex h-[36px] w-[36px] items-center justify-center rounded-[8px] text-[#6B6860] transition-colors duration-150 hover:bg-[#E7E4DD]/60 hover:text-[#1B1A17] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
            >
              <Info className="h-5 w-5" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="flex h-full flex-col overflow-hidden">
        {/* 1. Header (shrink-0, 56px) */}
        <div className="flex h-[56px] shrink-0 items-center justify-between px-3">
          <div className="flex items-center gap-2">
            <KyrMark />
            <span className="font-heading text-[18px] font-bold text-[#1B1A17]">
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
              className="flex h-[36px] w-[36px] items-center justify-center rounded-[8px] text-[#6B6860] transition-colors duration-150 hover:bg-[#E7E4DD]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
            >
              <X className="h-5 w-5" strokeWidth={1.75} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSidebarExpanded(false)}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="flex h-[36px] w-[36px] items-center justify-center rounded-[8px] text-[#6B6860] transition-colors duration-150 hover:bg-[#E7E4DD]/60 hover:text-[#1B1A17] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
            >
              <PanelLeftClose className="h-5 w-5" strokeWidth={1.75} />
            </button>
          )}
        </div>

        {/* 2. Primary actions (shrink-0) */}
        <nav aria-label="Main" className="flex min-h-0 flex-1 flex-col">
          <div className="shrink-0 space-y-0.5 px-2">
            <button
              type="button"
              onClick={() => startNewChat(activeTopic)}
              className={`${rowBase} ${rowIdle}`}
            >
              <Plus className="h-5 w-5 shrink-0" strokeWidth={1.75} />
              <span>New chat</span>
            </button>

            <button
              type="button"
              aria-current={activeTab === "case" ? "page" : undefined}
              onClick={() => {
                setActiveTab("case");
                setDrawerOpen(false);
              }}
              className={`${rowBase} ${
                activeTab === "case" ? rowActive : rowIdle
              }`}
            >
              <FileSearch className="h-5 w-5 shrink-0" strokeWidth={1.75} />
              <span>Case status</span>
            </button>

            <button
              type="button"
              aria-current={activeTab === "help" ? "page" : undefined}
              onClick={() => {
                setActiveTab("help");
                setDrawerOpen(false);
              }}
              className={`${rowBase} ${
                activeTab === "help" ? rowActive : rowIdle
              }`}
            >
              <HelpCircle className="h-5 w-5 shrink-0" strokeWidth={1.75} />
              <span>Help</span>
            </button>
          </div>

          {/* 3. Scroll region (flex-1, min-h-0, overflow-y-auto) */}
          <div className="kyr-thin-scroll min-h-0 flex-1 overflow-y-auto px-2 pb-2">
            {/* Collapsible Topics */}
            <div className="mt-4">
              <button
                type="button"
                aria-expanded={topicsOpen}
                onClick={() => setTopicsOpen((prev) => !prev)}
                className="flex h-[28px] w-full items-center justify-between rounded-[8px] px-[12px] text-[13px] font-medium text-[#6B6860] transition-colors duration-150 hover:text-[#1B1A17] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
              >
                <span>Topics</span>
                {topicsOpen ? (
                  <ChevronDown className="h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
                )}
              </button>

              {topicsOpen && (
                <div className="mt-0.5 space-y-0.5">
                  {TOPICS.map((topic) => {
                    const Icon = topic.icon;
                    const active =
                      activeTab === "voice" && activeTopic === topic.id;
                    return (
                      <button
                        key={topic.id}
                        type="button"
                        aria-current={active ? "page" : undefined}
                        onClick={() => startNewChat(topic.id)}
                        className={`${rowBase} ${active ? rowActive : rowIdle}`}
                      >
                        <Icon className="h-5 w-5 shrink-0" strokeWidth={1.75} />
                        <span>{topic.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Recent */}
            <div className="mt-4">
              <p className="px-[12px] text-[13px] font-medium text-[#6B6860]">
                Recent
              </p>
              {sessionChats.length === 0 ? (
                <p className="mt-1 px-[12px] text-[13px] text-[#6B6860]">
                  Your chats from this session appear here.
                </p>
              ) : (
                <div className="mt-0.5 space-y-0.5">
                  {sessionChats.map((chat) => {
                    const active =
                      activeTab === "voice" && activeChatId === chat.id;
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

        {/* 4. Footer (shrink-0, border-top 1px, padding 8px) */}
        <div className="shrink-0 space-y-0.5 border-t border-[#E7E4DD] p-2">
          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className={`${rowBase} ${rowIdle}`}
            >
              <Trash2 className="h-5 w-5 shrink-0" strokeWidth={1.75} />
              <span>Clear my data</span>
            </button>
          ) : (
            <div className="rounded-[8px] border border-[#E7E4DD] bg-white p-2">
              <p className="text-[13px] font-medium text-[#1B1A17]">
                Clear this session?
              </p>
              <div className="mt-1.5 flex gap-2">
                <button
                  type="button"
                  onClick={executeClearData}
                  className="flex-1 rounded-[8px] bg-[#B42318] py-1 text-[13px] font-semibold text-white transition-colors duration-150 hover:bg-[#911B12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="flex-1 rounded-[8px] border border-[#E7E4DD] bg-[#FBFAF7] py-1 text-[13px] font-medium text-[#1B1A17] hover:bg-[#E7E4DD]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <a
            href="tel:112"
            className={`${rowBase} font-semibold text-[#B42318] tabular-nums hover:bg-[#FDECEA]`}
          >
            <Phone className="h-5 w-5 shrink-0" strokeWidth={1.75} />
            <span>Emergency 112</span>
          </a>

          <button
            type="button"
            onClick={() => {
              setActiveTab("help");
              setDrawerOpen(false);
            }}
            className={`${rowBase} text-[#6B6860] hover:bg-[#E7E4DD]/60 hover:text-[#1B1A17]`}
          >
            <Info className="h-5 w-5 shrink-0" strokeWidth={1.75} />
            <span>Privacy and about</span>
          </button>
        </div>
      </div>
    );
  };

  const renderComposerAndNotice = (sticky: boolean) => (
    <div
      className={
        sticky
          ? "sticky bottom-0 z-10 bg-[#FBFAF7] pt-2 pb-[max(8px,env(safe-area-inset-bottom))]"
          : ""
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void askQuestion(textInput);
        }}
        className="rounded-[20px] border border-[#E7E4DD] bg-white p-3.5 shadow-xs"
      >
        {voiceState !== "idle" && (
          <div
            aria-live="polite"
            className="mb-2.5 flex items-center gap-3 rounded-[8px] bg-[#E8EDF9] px-3 py-2 text-[14px] font-semibold text-[#1F3A8A]"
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
          rows={2}
          value={textInput}
          onChange={(e) => setTextInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void askQuestion(textInput);
            }
          }}
          placeholder="Type or tap the mic to speak"
          className="max-h-[224px] w-full resize-none overflow-y-auto bg-transparent text-[16px] text-[#1B1A17] placeholder:text-[#6B6860] focus:outline-none"
        />

        <div className="mt-2 flex flex-nowrap items-center justify-between gap-2 pt-1">
          {/* Bottom-left language chip */}
          <div className="relative inline-flex items-center">
            <label htmlFor="composer-language-select" className="sr-only">
              Language
            </label>
            <select
              id="composer-language-select"
              value={languageCode}
              onChange={(e) => setLanguageCode(e.target.value as LanguageCode)}
              className="min-h-[36px] appearance-none rounded-full border border-[#E7E4DD] bg-[#FBFAF7] py-1 pr-7 pl-3 text-[14px] font-medium text-[#1B1A17] transition-colors duration-150 hover:border-[#1F3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.nativeLabel}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-2 h-4 w-4 text-[#6B6860]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </div>

          {/* Bottom-right round mic + round arrow-up send button */}
          <div className="flex shrink-0 flex-nowrap items-center gap-2">
            <button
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
              className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full bg-[#1F3A8A] text-white ring-4 ring-[#E8EDF9] transition-colors duration-150 hover:bg-[#172D6B] active:bg-[#132559] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] focus-visible:ring-offset-2 disabled:opacity-50"
            >
              {voiceState === "listening" ? (
                <Square className="h-5 w-5 fill-current" strokeWidth={1.75} />
              ) : voiceState === "thinking" ? (
                <Loader2 className="h-5 w-5 animate-spin" strokeWidth={1.75} />
              ) : voiceState === "speaking" ? (
                <VolumeX className="h-5 w-5" strokeWidth={1.75} />
              ) : (
                <Mic className="h-5 w-5" strokeWidth={1.75} />
              )}
            </button>

            <button
              type="submit"
              disabled={!textInput.trim() || voiceState === "thinking"}
              aria-label="Ask"
              title="Enter to send, Shift+Enter for new line"
              className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full bg-[#1F3A8A] text-white transition-colors duration-150 hover:bg-[#172D6B] active:bg-[#132559] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] focus-visible:ring-offset-2 disabled:bg-[#D6D2C9] disabled:text-[#6B6860]"
            >
              <ArrowUp className="h-5 w-5" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </form>

      {/* Always-visible centered muted disclaimer below composer */}
      <p className="mt-2 line-clamp-2 text-center text-[14px] text-[#6B6860]">
        KYR gives information only, not legal advice. Free legal aid:{" "}
        <a
          href="tel:15100"
          className="font-semibold tabular-nums text-[#1F3A8A] underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
        >
          NALSA 15100
        </a>
        .
      </p>
    </div>
  );

  return (
    <div className="flex h-dvh overflow-x-hidden bg-[#FBFAF7] text-[#1B1A17]">
      {/* Desktop Persistent Sidebar (260px expanded, 56px icon rail collapsed) */}
      <aside
        className={`hidden h-dvh shrink-0 border-r border-[#E7E4DD] bg-[#F3F1EB] transition-[width] duration-150 lg:block ${
          sidebarExpanded ? "w-[260px]" : "w-[56px]"
        }`}
      >
        {renderSidebarContent(false, !sidebarExpanded)}
      </aside>

      {/* Tablet & Mobile Overlay Drawer (<1024px) */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#1B1A17]/35"
            onClick={() => {
              setDrawerOpen(false);
              menuButtonRef.current?.focus();
            }}
          />
          <aside className="relative z-50 h-dvh w-[85vw] max-w-[300px] bg-[#F3F1EB] shadow-md">
            {renderSidebarContent(true, false)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Transparent 48px Top Bar (no border, no yellow strip) */}
        <header className="flex h-[48px] shrink-0 items-center justify-between gap-3 px-4">
          <div className="flex min-w-0 items-center gap-2">
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[8px] text-[#1B1A17] transition-colors duration-150 hover:bg-[#F3F1EB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] lg:hidden"
            >
              <Menu className="h-5 w-5" strokeWidth={1.75} />
            </button>

            <span className="truncate text-[14px] font-medium text-[#6B6860] md:block">
              {pageTitle}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="relative hidden items-center md:inline-flex">
              <label htmlFor="topbar-language-select" className="sr-only">
                Language
              </label>
              <select
                id="topbar-language-select"
                value={languageCode}
                onChange={(e) =>
                  setLanguageCode(e.target.value as LanguageCode)
                }
                className="min-h-[36px] appearance-none rounded-full border border-[#E7E4DD] bg-white py-1 pr-7 pl-3 text-[14px] font-medium text-[#1B1A17] transition-colors duration-150 hover:border-[#1F3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.nativeLabel}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-2 h-4 w-4 text-[#6B6860]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </div>

            {activeTab === "voice" && (
              <button
                type="button"
                onClick={() => startNewChat(activeTopic)}
                aria-label="New chat"
                title="New chat"
                className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[8px] text-[#1B1A17] transition-colors duration-150 hover:bg-[#F3F1EB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] md:hidden"
              >
                <Plus className="h-5 w-5" strokeWidth={1.75} />
              </button>
            )}
          </div>
        </header>

        {/* Scrollable Content Area */}
        <div className="flex flex-1 flex-col overflow-y-auto px-4">
          <main className="mx-auto flex w-full max-w-[720px] flex-1 flex-col">
            {activeTab === "voice" && (
              <>
                {messages.length === 0 ? (
                  /* Vertically centered slightly above middle */
                  <div className="flex flex-1 flex-col justify-center pb-16">
                    <div className="space-y-6">
                      {loadedCase && (
                        <div className="flex items-center justify-between gap-2 rounded-[12px] border border-[#E7E4DD] bg-white px-4 py-2.5 text-[14px]">
                          <div>
                            <span className="font-semibold tabular-nums text-[#1F3A8A]">
                              {loadedCase.cnr}
                            </span>{" "}
                            <span className="text-[#6B6860]">
                              — {loadedCase.stage}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setLoadedCase(null)}
                            aria-label="Remove loaded case"
                            className="rounded-[8px] p-1 text-[#6B6860] hover:bg-[#FBFAF7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
                          >
                            <X className="h-5 w-5" strokeWidth={1.75} />
                          </button>
                        </div>
                      )}

                      {voiceFallbackNote && (
                        <div
                          role="status"
                          className="rounded-[8px] border border-[#E7E4DD] bg-[#FFF4D6] px-4 py-2.5 text-[14px] font-medium text-[#7A5200]"
                        >
                          {voiceFallbackNote}
                        </div>
                      )}

                      {errorMsg && (
                        <div
                          role="alert"
                          className="flex items-center justify-between gap-3 rounded-[8px] border border-[#B42318]/30 bg-[#FDECEA] p-4 text-[14px] font-medium text-[#B42318]"
                        >
                          <span>{errorMsg}</span>
                          {lastFailedQuestion && (
                            <button
                              type="button"
                              onClick={() =>
                                void askQuestion(lastFailedQuestion)
                              }
                              className="flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-[8px] border border-[#B42318] bg-white px-3 text-[14px] font-semibold text-[#B42318] hover:bg-[#FDECEA]"
                            >
                              <RefreshCw
                                className="h-5 w-5"
                                strokeWidth={1.75}
                              />
                              <span>Retry</span>
                            </button>
                          )}
                        </div>
                      )}

                      <div className="flex items-center justify-center gap-3 text-center">
                        <Scale
                          className="h-7 w-7 shrink-0 text-[#1F3A8A]"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <h1
                          lang={languageCode}
                          className="font-heading text-[32px] font-semibold leading-tight text-[#1B1A17] md:text-[38px]"
                        >
                          {GREETINGS[languageCode]}
                        </h1>
                      </div>

                      {renderComposerAndNotice(false)}

                      {/* Single row of rounded suggestion chips */}
                      <div
                        className="flex gap-2 overflow-x-auto pb-1"
                        aria-label="Suggested questions"
                      >
                        {currentTopic.chips.map((chip) => {
                          const TopicIcon = currentTopic.icon;
                          return (
                            <button
                              key={chip}
                              type="button"
                              onClick={() => void askQuestion(chip)}
                              className="inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-full border border-[#E7E4DD] bg-white px-3.5 py-1.5 text-[14px] font-medium text-[#1B1A17] transition-colors duration-150 hover:border-[#1F3A8A] hover:bg-[#E8EDF9] hover:text-[#1F3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
                            >
                              <TopicIcon
                                className="h-4 w-4 shrink-0 text-[#6B6860]"
                                strokeWidth={1.75}
                              />
                              <span>{chip}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ) : (
                  /* Active Conversation */
                  <div className="flex flex-1 flex-col justify-between gap-4 pt-2">
                    <div className="space-y-6">
                      {loadedCase && (
                        <div className="flex items-center justify-between gap-2 rounded-[12px] border border-[#E7E4DD] bg-white px-4 py-2.5 text-[14px]">
                          <div>
                            <span className="font-semibold tabular-nums text-[#1F3A8A]">
                              {loadedCase.cnr}
                            </span>{" "}
                            <span className="text-[#6B6860]">
                              — {loadedCase.stage}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setLoadedCase(null)}
                            aria-label="Remove loaded case"
                            className="rounded-[8px] p-1 text-[#6B6860] hover:bg-[#FBFAF7]"
                          >
                            <X className="h-5 w-5" strokeWidth={1.75} />
                          </button>
                        </div>
                      )}

                      {voiceFallbackNote && (
                        <div
                          role="status"
                          className="rounded-[8px] border border-[#E7E4DD] bg-[#FFF4D6] px-4 py-2.5 text-[14px] font-medium text-[#7A5200]"
                        >
                          {voiceFallbackNote}
                        </div>
                      )}

                      {errorMsg && (
                        <div
                          role="alert"
                          className="flex items-center justify-between gap-3 rounded-[8px] border border-[#B42318]/30 bg-[#FDECEA] p-4 text-[14px] font-medium text-[#B42318]"
                        >
                          <span>{errorMsg}</span>
                          {lastFailedQuestion && (
                            <button
                              type="button"
                              onClick={() =>
                                void askQuestion(lastFailedQuestion)
                              }
                              className="flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-[8px] border border-[#B42318] bg-white px-3 text-[14px] font-semibold text-[#B42318] hover:bg-[#FDECEA]"
                            >
                              <RefreshCw
                                className="h-5 w-5"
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
                        {messages.map((msg) => {
                          if (msg.role === "user") {
                            return (
                              <div key={msg.id} className="flex justify-end">
                                <div
                                  lang={languageCode}
                                  className={`max-w-[85%] rounded-[12px] bg-[#F0EEE8] px-4 py-3 text-[17px] text-[#1B1A17] ${
                                    isIndic ? "indic-reading" : ""
                                  }`}
                                >
                                  {renderFormattedText(msg.text)}
                                </div>
                              </div>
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
                                  className="rounded-[12px] border border-[#B42318]/40 bg-[#FDECEA] p-4 text-[14px] font-semibold text-[#B42318]"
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
                                      <a href="tel:15100" className="underline">
                                        NALSA 15100
                                      </a>
                                      .
                                    </p>
                                  </div>
                                </div>
                              )}

                              <article
                                lang={languageCode}
                                className={`space-y-4 text-[17px] text-[#1B1A17] ${
                                  isIndic ? "indic-reading" : ""
                                }`}
                              >
                                {msg.isDemo && (
                                  <span className="inline-block rounded-full bg-[#FFF4D6] px-3 py-0.5 text-[14px] font-semibold text-[#7A5200]">
                                    Demo mode
                                  </span>
                                )}

                                <div>
                                  <h2 className="text-[18px] font-semibold text-[#1B1A17]">
                                    Your rights
                                  </h2>
                                  <p className="mt-1 whitespace-pre-line">
                                    {renderFormattedText(rights)}
                                  </p>
                                </div>

                                <div>
                                  <h2 className="text-[18px] font-semibold text-[#1B1A17]">
                                    What you can do
                                  </h2>
                                  <p className="mt-1 whitespace-pre-line">
                                    {renderFormattedText(steps)}
                                  </p>
                                </div>

                                <div>
                                  <h2 className="text-[18px] font-semibold text-[#1B1A17]">
                                    Where to get help
                                  </h2>
                                  <p className="mt-1 text-[14px] text-[#6B6860]">
                                    Call free legal aid at{" "}
                                    <a
                                      href="tel:15100"
                                      className="font-semibold tabular-nums text-[#1F3A8A] underline"
                                    >
                                      NALSA 15100
                                    </a>{" "}
                                    or consult a lawyer for advice on your
                                    situation.
                                  </p>
                                </div>

                                {/* Helpful contacts */}
                                <div className="rounded-[12px] border border-[#E7E4DD] bg-white p-4">
                                  <p className="text-[14px] font-semibold text-[#6B6860]">
                                    Helpful contacts
                                  </p>
                                  <div className="mt-2 flex flex-wrap gap-2">
                                    {currentTopic.contacts.map((c) => (
                                      <a
                                        key={c.number}
                                        href={`tel:${c.number}`}
                                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[8px] border border-[#E7E4DD] bg-[#FBFAF7] px-3 text-[14px] font-semibold text-[#1B1A17] tabular-nums transition-colors duration-150 hover:border-[#1F3A8A] hover:text-[#1F3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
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
                                <details className="rounded-[8px] border border-[#E7E4DD] bg-white px-4 py-2.5 text-[14px] text-[#6B6860]">
                                  <summary className="cursor-pointer font-semibold text-[#1B1A17] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]">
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

                                {/* Quiet Icon Action Buttons */}
                                <div className="flex items-center gap-2 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => void handleSpeak(msg.text)}
                                    aria-label="Listen"
                                    title="Listen"
                                    className="inline-flex h-[40px] w-[40px] items-center justify-center rounded-[8px] border border-[#E7E4DD] bg-white text-[#6B6860] transition-colors duration-150 hover:bg-[#FBFAF7] hover:text-[#1B1A17] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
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
                                    className="inline-flex h-[40px] w-[40px] items-center justify-center rounded-[8px] border border-[#E7E4DD] bg-white text-[#6B6860] transition-colors duration-150 hover:bg-[#FBFAF7] hover:text-[#1B1A17] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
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
                                    className="inline-flex h-[40px] w-[40px] items-center justify-center rounded-[8px] border border-[#E7E4DD] bg-white text-[#6B6860] transition-colors duration-150 hover:bg-[#FBFAF7] hover:text-[#1B1A17] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A]"
                                  >
                                    <Share2
                                      className="h-5 w-5"
                                      strokeWidth={1.75}
                                    />
                                  </a>
                                </div>
                              </article>
                            </React.Fragment>
                          );
                        })}

                        {/* Three-dot pulse while waiting */}
                        {voiceState === "thinking" && (
                          <div
                            aria-label="Thinking"
                            className="flex items-center gap-1.5 py-2"
                          >
                            <span
                              className="h-2 w-2 animate-pulse rounded-full bg-[#6B6860]"
                              style={{ animationDelay: "0ms" }}
                            />
                            <span
                              className="h-2 w-2 animate-pulse rounded-full bg-[#6B6860]"
                              style={{ animationDelay: "200ms" }}
                            />
                            <span
                              className="h-2 w-2 animate-pulse rounded-full bg-[#6B6860]"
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
          </main>
        </div>
      </div>

      {/* Toast (auto-dismiss 3s, aria-live polite) */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 bottom-4 z-50"
      >
        {toastMsg && (
          <div className="rounded-[8px] border border-[#E7E4DD] bg-[#1B1A17] px-4 py-2.5 text-[14px] font-medium text-white shadow-sm">
            {toastMsg}
          </div>
        )}
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-dvh items-center justify-center bg-[#FBFAF7] text-[#6B6860]">
          Loading KYR...
        </div>
      }
    >
      <KyrWorkspace />
    </Suspense>
  );
}
