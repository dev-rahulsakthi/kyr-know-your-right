"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Briefcase,
  Check,
  ChevronDown,
  Copy,
  FileSearch,
  HelpCircle,
  Home,
  Loader2,
  Menu,
  MessageSquare,
  Mic,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Scale,
  Share2,
  ShieldAlert,
  ShoppingBag,
  Siren,
  Square,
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
import CaseStatusPanel from "@/components/CaseStatusPanel";
import HelpPanel from "@/components/HelpPanel";

type AppTab = "voice" | "case" | "help";
type VoiceState = "idle" | "listening" | "thinking" | "speaking";

interface TopicConfig {
  id: TopicId;
  label: string;
  greeting: string;
  chips: string[];
  contacts: Array<{ name: string; number: string }>;
  icon: React.ComponentType<{ className?: string }>;
}

const TOPICS: TopicConfig[] = [
  {
    id: "consumer",
    label: "Consumer rights",
    greeting: "Tell me what happened with a product or service.",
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
    greeting: "Tell me about your unpaid wages or workplace issue.",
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
    label: "Women and family safety",
    greeting: "You are safe to ask. What support do you need?",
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
    greeting: "Ask about filing an FIR or your rights at a police station.",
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
    greeting: "Describe your property, rent, or land question.",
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
    greeting: "Namaste. What legal problem can I help you understand?",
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

function KyrWorkspace() {
  const searchParams = useSearchParams();

  const [activeTab, setActiveTab] = useState<AppTab>("voice");
  const [activeTopic, setActiveTopic] = useState<TopicId>("general");
  const [languageCode, setLanguageCode] = useState<LanguageCode>("hi-IN");
  const [sidebarOpen, setSidebarOpen] = useState(true);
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
  const [lowLiteracyMode, setLowLiteracyMode] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthStatus>({
    sarvamConfigured: false,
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

  const currentTopic =
    TOPICS.find((t) => t.id === activeTopic) || TOPICS[TOPICS.length - 1];
  const isIndic = languageCode !== "en-IN";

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

  // Esc closes overlay drawer and returns focus to menu button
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
      ? firstUser.text.slice(0, 42) + (firstUser.text.length > 42 ? "..." : "")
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
        isDemo: data.isDemo,
        usedLawFallback: data.usedLawFallback,
        emergency: Boolean(data.emergency || emergencyDetected),
        sources: Array.isArray(data.sources) ? data.sources : [],
        timestamp: Date.now(),
      };

      const withAssistant = [...withUser, assistantMsg];
      setMessages(withAssistant);
      syncSessionChat(chatId, activeTopic, withAssistant, loadedCase);

      if (lowLiteracyMode) {
        await handleSpeak(data.reply);
      } else {
        setVoiceState("idle");
      }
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

  const handleClearData = () => {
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
    setDrawerOpen(false);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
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

  const renderSidebarContent = (isDrawer: boolean) => (
    <div className="flex h-full flex-col justify-between overflow-y-auto p-4 pb-10">
      <div className="space-y-5">
        {/* Top Wordmark & Collapse/Close */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[#1F3A8A] text-white">
              <Scale className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="font-heading text-lg font-bold text-[#1B1A17]">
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
              className="flex h-[44px] w-[44px] items-center justify-center rounded-[8px] text-[#6B6860] hover:bg-[#FBFAF7] focus:outline-none focus:ring-2 focus:ring-[#1F3A8A]"
            >
              <X className="h-5 w-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Collapse sidebar"
              className="flex h-[44px] w-[44px] items-center justify-center rounded-[8px] text-[#6B6860] hover:bg-[#FBFAF7] hover:text-[#1B1A17] focus:outline-none focus:ring-2 focus:ring-[#1F3A8A]"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* New chat button */}
        <button
          type="button"
          onClick={() => startNewChat(activeTopic)}
          className="flex min-h-[44px] w-full items-center gap-2 rounded-[10px] border border-[#E7E4DD] bg-[#FBFAF7] px-3 text-sm font-semibold text-[#1B1A17] transition hover:border-[#1F3A8A] hover:bg-[#E8EDF9] hover:text-[#1F3A8A] focus:outline-none focus:ring-2 focus:ring-[#1F3A8A]"
        >
          <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>New chat</span>
        </button>

        {/* Topics section */}
        <div>
          <p className="mb-1.5 px-2 text-xs font-semibold text-[#6B6860]">
            Topics
          </p>
          <nav className="space-y-0.5" aria-label="Topics">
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
                  className={`flex min-h-[44px] w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-[#1F3A8A] ${
                    active
                      ? "bg-[#E8EDF9] font-semibold text-[#1F3A8A]"
                      : "text-[#1B1A17] hover:bg-[#FBFAF7]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{topic.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Case status and Help */}
        <div className="space-y-0.5 border-t border-[#E7E4DD] pt-3">
          <button
            type="button"
            aria-current={activeTab === "case" ? "page" : undefined}
            onClick={() => {
              setActiveTab("case");
              setDrawerOpen(false);
            }}
            className={`flex min-h-[44px] w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-[#1F3A8A] ${
              activeTab === "case"
                ? "bg-[#E8EDF9] font-semibold text-[#1F3A8A]"
                : "text-[#1B1A17] hover:bg-[#FBFAF7]"
            }`}
          >
            <FileSearch className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Case status</span>
          </button>
          <button
            type="button"
            aria-current={activeTab === "help" ? "page" : undefined}
            onClick={() => {
              setActiveTab("help");
              setDrawerOpen(false);
            }}
            className={`flex min-h-[44px] w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-[#1F3A8A] ${
              activeTab === "help"
                ? "bg-[#E8EDF9] font-semibold text-[#1F3A8A]"
                : "text-[#1B1A17] hover:bg-[#FBFAF7]"
            }`}
          >
            <HelpCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Help</span>
          </button>
        </div>

        {/* This session */}
        {sessionChats.length > 0 && (
          <div className="border-t border-[#E7E4DD] pt-3">
            <p className="mb-1.5 px-2 text-xs font-semibold text-[#6B6860]">
              This session
            </p>
            <div className="space-y-0.5">
              {sessionChats.map((chat) => {
                const active =
                  activeTab === "voice" && activeChatId === chat.id;
                return (
                  <button
                    key={chat.id}
                    type="button"
                    aria-current={active ? "page" : undefined}
                    onClick={() => loadSessionChat(chat)}
                    className={`flex min-h-[40px] w-full items-center rounded-[8px] px-2.5 text-left text-xs transition focus:outline-none focus:ring-2 focus:ring-[#1F3A8A] ${
                      active
                        ? "bg-[#E8EDF9] font-semibold text-[#1F3A8A]"
                        : "text-[#6B6860] hover:bg-[#FBFAF7] hover:text-[#1B1A17]"
                    }`}
                  >
                    <span className="truncate">{chat.title}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="mt-6 space-y-2 border-t border-[#E7E4DD] pt-4">
        <button
          type="button"
          onClick={() => setLowLiteracyMode((prev) => !prev)}
          aria-pressed={lowLiteracyMode}
          className={`flex min-h-[44px] w-full items-center justify-between rounded-[10px] border px-3 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-[#1F3A8A] ${
            lowLiteracyMode
              ? "border-[#1F3A8A] bg-[#1F3A8A] text-white"
              : "border-[#E7E4DD] bg-[#FBFAF7] text-[#1B1A17] hover:bg-[#E8EDF9]"
          }`}
        >
          <span>Easy view</span>
          <span className="text-xs">{lowLiteracyMode ? "On" : "Off"}</span>
        </button>

        <button
          type="button"
          onClick={handleClearData}
          className="flex min-h-[44px] w-full items-center rounded-[10px] border border-[#E7E4DD] bg-white px-3 text-sm font-semibold text-[#1B1A17] transition hover:bg-[#FBFAF7] focus:outline-none focus:ring-2 focus:ring-[#1F3A8A]"
        >
          Clear my data
        </button>

        <a
          href="tel:112"
          className="inline-flex min-h-[40px] items-center px-1 text-xs font-semibold text-[#B42318] hover:underline focus:outline-none focus:ring-2 focus:ring-[#1F3A8A]"
        >
          Emergency 112
        </a>
      </div>
    </div>
  );

  const renderComposer = (sticky: boolean) => (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void askQuestion(textInput);
      }}
      className={`rounded-[16px] border border-[#E7E4DD] bg-white p-3.5 shadow-xs ${
        sticky
          ? "sticky bottom-2 z-10 mb-[env(safe-area-inset-bottom)]"
          : ""
      }`}
    >
      {voiceState !== "idle" && (
        <div
          aria-live="polite"
          className="mb-3 flex items-center gap-3 rounded-[10px] bg-[#E8EDF9] px-3 py-2 text-sm font-semibold text-[#1F3A8A]"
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
            <Loader2 className="h-4 w-4 animate-spin" />
          )}
          {voiceState === "speaking" && <Volume2 className="h-4 w-4" />}
          <span>{voiceStatusLabel()}</span>
        </div>
      )}

      <label htmlFor="kyr-composer" className="sr-only">
        Type or tap the mic to speak
      </label>
      <textarea
        id="kyr-composer"
        rows={messages.length === 0 ? 3 : 2}
        value={textInput}
        onChange={(e) => setTextInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            void askQuestion(textInput);
          }
        }}
        placeholder="Type or tap the mic to speak"
        className="w-full resize-none bg-transparent text-base text-[#1B1A17] placeholder:text-[#6B6860] focus:outline-none"
      />

      <div className="mt-2 flex flex-nowrap items-center justify-between gap-2 pt-1">
        <div className="relative inline-flex min-w-0 items-center">
          <label htmlFor="language-select" className="sr-only">
            Language
          </label>
          <select
            id="language-select"
            value={languageCode}
            onChange={(e) => setLanguageCode(e.target.value as LanguageCode)}
            className="min-h-[44px] appearance-none rounded-full border border-[#E7E4DD] bg-[#FBFAF7] py-1.5 pr-8 pl-3.5 text-sm font-semibold text-[#1B1A17] focus:border-[#1F3A8A] focus:outline-none focus:ring-2 focus:ring-[#1F3A8A]"
          >
            {LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.nativeLabel}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-2.5 h-4 w-4 text-[#6B6860]"
            aria-hidden="true"
          />
        </div>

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
            className={`flex shrink-0 items-center justify-center rounded-full bg-[#1F3A8A] text-white transition hover:bg-[#172D6B] focus:outline-none focus:ring-2 focus:ring-[#1F3A8A] focus:ring-offset-2 disabled:opacity-50 ${
              lowLiteracyMode
                ? "h-[52px] w-[52px]"
                : "h-[48px] w-[48px] md:h-[44px] md:w-[44px]"
            }`}
          >
            {voiceState === "listening" ? (
              <Square className="h-4 w-4 fill-current" />
            ) : voiceState === "thinking" ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : voiceState === "speaking" ? (
              <VolumeX className="h-5 w-5" />
            ) : (
              <Mic className={lowLiteracyMode ? "h-6 w-6" : "h-5 w-5"} />
            )}
          </button>

          <button
            type="submit"
            disabled={!textInput.trim() || voiceState === "thinking"}
            className="min-h-[44px] shrink-0 rounded-[10px] bg-[#1F3A8A] px-4 text-sm font-semibold text-white transition hover:bg-[#172D6B] focus:outline-none focus:ring-2 focus:ring-[#1F3A8A] focus:ring-offset-2 disabled:opacity-45 sm:px-5"
          >
            Ask
          </button>
        </div>
      </div>
    </form>
  );

  return (
    <div
      className={`flex h-dvh overflow-x-hidden bg-[#FBFAF7] text-[#1B1A17] ${
        lowLiteracyMode ? "easy-view" : ""
      }`}
    >
      {/* Desktop Persistent Collapsible Sidebar (>=1024px) */}
      {sidebarOpen && (
        <aside className="hidden w-[260px] shrink-0 border-r border-[#E7E4DD] bg-white lg:block">
          {renderSidebarContent(false)}
        </aside>
      )}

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
          <aside className="relative z-50 w-[85vw] max-w-[300px] bg-white shadow-lg">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Tablet & Mobile Top Bar (<1024px) */}
        <div className="flex items-center justify-between gap-2 border-b border-[#E7E4DD] bg-white px-3 py-2 lg:hidden">
          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open menu"
            className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[10px] border border-[#E7E4DD] text-[#1B1A17] focus:outline-none focus:ring-2 focus:ring-[#1F3A8A]"
          >
            <Menu className="h-5 w-5" />
          </button>

          <span className="truncate text-sm font-semibold text-[#1B1A17]">
            {activeTab === "case"
              ? "Case status"
              : activeTab === "help"
              ? "Help"
              : currentTopic.label}
          </span>

          <button
            type="button"
            onClick={() => startNewChat(activeTopic)}
            aria-label="New chat"
            className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[10px] border border-[#E7E4DD] text-[#1B1A17] hover:bg-[#FBFAF7] focus:outline-none focus:ring-2 focus:ring-[#1F3A8A]"
          >
            <Plus className="h-5 w-5" />
          </button>
        </div>

        {/* Thin Notice Bar */}
        <div
          role="banner"
          className="flex items-center justify-between gap-2 border-b border-[#E7E4DD] bg-[#FFF4D6] px-4 py-1.5 text-xs font-medium text-[#7A5200]"
        >
          {!sidebarOpen ? (
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sidebar"
              className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-[#7A5200] hover:bg-[#FFE9B3] lg:flex"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          ) : (
            <span className="hidden lg:inline" />
          )}
          <span className="mx-auto line-clamp-2 text-center">
            Information only, not legal advice. Free legal aid:{" "}
            <a href="tel:15100" className="font-semibold underline">
              NALSA 15100
            </a>
          </span>
          <span className="hidden lg:inline" />
        </div>

        {/* Slim Topic Bar (Desktop & Tablet when on Voice & Chat) */}
        {activeTab === "voice" && (
          <div className="border-b border-[#E7E4DD] bg-white/80 px-4 py-2">
            <div className="mx-auto flex max-w-[720px] items-center justify-between gap-2 text-sm">
              <span className="font-semibold text-[#1B1A17]">
                {currentTopic.label}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (window.innerWidth < 1024) {
                    setDrawerOpen(true);
                  } else {
                    setSidebarOpen(true);
                  }
                }}
                className="text-xs font-semibold text-[#1F3A8A] hover:underline focus:outline-none focus:ring-2 focus:ring-[#1F3A8A] rounded-[4px] px-1"
              >
                Change topic
              </button>
            </div>
          </div>
        )}

        {/* Scrollable Workspace */}
        <div className="flex-1 overflow-y-auto px-4 py-6">
          <main className="mx-auto w-full max-w-[720px]">
            {activeTab === "voice" && (
              <div className="flex min-h-[calc(100dvh-190px)] flex-col justify-between gap-6">
                <div className="space-y-5">
                  {loadedCase && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#E7E4DD] bg-white px-4 py-2.5 text-sm">
                      <div>
                        <span className="font-mono font-semibold text-[#1F3A8A]">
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
                        className="rounded-[6px] p-1 text-[#6B6860] hover:bg-[#FBFAF7]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  )}

                  {voiceFallbackNote && (
                    <div
                      role="status"
                      className="rounded-[10px] border border-[#E7E4DD] bg-[#FFF4D6] px-4 py-2.5 text-sm font-medium text-[#7A5200]"
                    >
                      {voiceFallbackNote}
                    </div>
                  )}

                  {errorMsg && (
                    <div
                      role="alert"
                      className="flex items-center justify-between gap-3 rounded-[10px] border border-[#B42318]/30 bg-[#FDECEA] p-4 text-sm font-medium text-[#B42318]"
                    >
                      <span>{errorMsg}</span>
                      {lastFailedQuestion && (
                        <button
                          type="button"
                          onClick={() => void askQuestion(lastFailedQuestion)}
                          className="flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-[8px] border border-[#B42318] bg-white px-3 text-xs font-semibold text-[#B42318] hover:bg-[#FDECEA]"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Retry</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Empty State */}
                  {messages.length === 0 && (
                    <div className="space-y-6 pt-2 md:pt-8">
                      <h1 className="font-heading text-center text-[26px] font-semibold leading-tight text-[#1B1A17] md:text-[34px]">
                        {currentTopic.greeting}
                      </h1>

                      {renderComposer(false)}

                      <div
                        className="flex gap-2 overflow-x-auto pb-2 md:flex-wrap md:justify-center"
                        aria-label="Suggested questions"
                      >
                        {currentTopic.chips.map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            onClick={() => void askQuestion(chip)}
                            className="min-h-[44px] shrink-0 rounded-full border border-[#E7E4DD] bg-white px-4 py-2 text-sm font-medium text-[#1B1A17] transition hover:border-[#1F3A8A] hover:bg-[#E8EDF9] hover:text-[#1F3A8A] focus:outline-none focus:ring-2 focus:ring-[#1F3A8A]"
                          >
                            {chip}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Conversation */}
                  {messages.length > 0 && (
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
                                className={`max-w-[85%] rounded-[16px] bg-[#F2F0EB] px-4 py-3 text-[#1B1A17] ${
                                  isIndic ? "indic-reading" : ""
                                }`}
                              >
                                {msg.text}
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
                                className="rounded-[10px] border border-[#B42318]/40 bg-[#FDECEA] p-4 text-sm font-semibold text-[#B42318]"
                              >
                                <div className="flex items-start gap-2.5">
                                  <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
                                  <p>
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
                              className={`space-y-4 text-[#1B1A17] ${
                                isIndic ? "indic-reading" : ""
                              }`}
                            >
                              {msg.isDemo && (
                                <span className="inline-block rounded-full bg-[#FFF4D6] px-2.5 py-0.5 text-xs font-semibold text-[#7A5200]">
                                  Demo mode
                                </span>
                              )}

                              <div>
                                <h2 className="font-heading text-lg font-semibold text-[#1B1A17]">
                                  Your rights
                                </h2>
                                <p className="mt-1 whitespace-pre-line">
                                  {rights}
                                </p>
                              </div>

                              <div>
                                <h2 className="font-heading text-lg font-semibold text-[#1B1A17]">
                                  What you can do
                                </h2>
                                <p className="mt-1 whitespace-pre-line">
                                  {steps}
                                </p>
                              </div>

                              <div>
                                <h2 className="font-heading text-lg font-semibold text-[#1B1A17]">
                                  Where to get help
                                </h2>
                                <p className="mt-1 text-sm text-[#6B6860]">
                                  Call free legal aid at{" "}
                                  <a
                                    href="tel:15100"
                                    className="font-semibold text-[#1F3A8A] underline"
                                  >
                                    NALSA 15100
                                  </a>{" "}
                                  or consult a lawyer for advice on your
                                  situation.
                                </p>
                              </div>

                              {/* Helpful contacts card for the selected topic */}
                              <div className="rounded-[10px] border border-[#E7E4DD] bg-white p-3.5">
                                <p className="text-xs font-semibold text-[#6B6860]">
                                  Helpful contacts
                                </p>
                                <div className="mt-2 flex flex-wrap gap-2">
                                  {currentTopic.contacts.map((c) => (
                                    <a
                                      key={c.number}
                                      href={`tel:${c.number}`}
                                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[8px] border border-[#E7E4DD] bg-[#FBFAF7] px-3 text-xs font-semibold text-[#1B1A17] hover:border-[#1F3A8A] hover:text-[#1F3A8A]"
                                    >
                                      <span>{c.name}:</span>
                                      <span className="font-mono text-[#1F3A8A]">
                                        {c.number}
                                      </span>
                                    </a>
                                  ))}
                                </div>
                              </div>

                              {/* Collapsed Sources */}
                              <details className="rounded-[10px] border border-[#E7E4DD] bg-white px-4 py-2.5 text-sm text-[#6B6860]">
                                <summary className="cursor-pointer font-semibold text-[#1B1A17] focus:outline-none">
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

                              {/* Quiet Action Buttons */}
                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => void handleSpeak(msg.text)}
                                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[10px] border border-[#E7E4DD] bg-white px-3 text-xs font-semibold text-[#6B6860] transition hover:text-[#1B1A17] focus:outline-none focus:ring-2 focus:ring-[#1F3A8A]"
                                >
                                  <Volume2 className="h-4 w-4" />
                                  <span>Listen</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleCopy(msg.id, msg.text)
                                  }
                                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[10px] border border-[#E7E4DD] bg-white px-3 text-xs font-semibold text-[#6B6860] transition hover:text-[#1B1A17] focus:outline-none focus:ring-2 focus:ring-[#1F3A8A]"
                                >
                                  {copiedId === msg.id ? (
                                    <Check className="h-4 w-4 text-[#1F3A8A]" />
                                  ) : (
                                    <Copy className="h-4 w-4" />
                                  )}
                                  <span>
                                    {copiedId === msg.id ? "Copied" : "Copy"}
                                  </span>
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
                                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[10px] border border-[#E7E4DD] bg-white px-3 text-xs font-semibold text-[#6B6860] transition hover:text-[#1B1A17] focus:outline-none focus:ring-2 focus:ring-[#1F3A8A]"
                                >
                                  <Share2 className="h-4 w-4" />
                                  <span>Share on WhatsApp</span>
                                </a>
                              </div>
                            </article>
                          </React.Fragment>
                        );
                      })}
                      <div ref={chatEndRef} />
                    </section>
                  )}
                </div>

                {messages.length > 0 && renderComposer(true)}
              </div>
            )}

            {activeTab === "case" && (
              <CaseStatusPanel
                languageCode={languageCode}
                sarvamConfigured={health.sarvamConfigured}
                ecourtsConfigured={health.ecourtsConfigured}
                loadedCase={loadedCase}
                onCaseLoaded={(c) => setLoadedCase(c)}
                onSpeakText={handleSpeak}
                onAskAboutCase={() => setActiveTab("voice")}
              />
            )}

            {activeTab === "help" && <HelpPanel />}
          </main>
        </div>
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
