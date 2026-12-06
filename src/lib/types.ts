export type LanguageCode = "hi-IN" | "mr-IN" | "ta-IN" | "bn-IN" | "en-IN";

export interface LanguageOption {
  code: LanguageCode;
  label: string;
  nativeLabel: string;
  placeholder: string;
  demoQuestion: string;
}

export const LANGUAGES: LanguageOption[] = [
  {
    code: "hi-IN",
    label: "Hindi",
    nativeLabel: "हिन्दी",
    placeholder: "अपना सवाल लिखें या माइक दबाएं...",
    demoQuestion: "मुझे 3 महीने से वेतन नहीं मिला है, मेरे क्या अधिकार हैं?",
  },
  {
    code: "mr-IN",
    label: "Marathi",
    nativeLabel: "मराठी",
    placeholder: "तुमचा प्रश्न लिहा किंवा माइक दाबा...",
    demoQuestion: "मला ३ महिन्यांपासून पगार मिळालेला नाही, माझे हक्क काय आहेत?",
  },
  {
    code: "ta-IN",
    label: "Tamil",
    nativeLabel: "தமிழ்",
    placeholder: "உங்கள் கேள்வியை எழுதுங்கள் அல்லது மைக்கை அழுத்துங்கள்...",
    demoQuestion: "எனக்கு 3 மாதங்களாக சம்பளம் கிடைக்கவில்லை, என் உரிமைகள் என்ன?",
  },
  {
    code: "bn-IN",
    label: "Bengali",
    nativeLabel: "বাংলা",
    placeholder: "আপনার প্রশ্ন লিখুন বা মাইক চাপুন...",
    demoQuestion: "আমি ৩ মাস ধরে বেতন পাইনি, আমার অধিকার কী?",
  },
  {
    code: "en-IN",
    label: "English",
    nativeLabel: "English",
    placeholder: "Type your question or tap the mic...",
    demoQuestion: "I have not received my wages for 3 months. What are my rights?",
  },
];

export interface CaseProvision {
  actKey: string;
  sectionNumber: string;
  actName?: string;
}

export interface CaseHearingEntry {
  date: string;
  purpose: string;
  business?: string;
}

export interface CaseOrderEntry {
  date: string;
  description: string;
  kind: "Interim" | "Judgment";
}

export interface CaseProvisionDetail {
  act: string;
  number: string;
  text: string;
  note: string;
}

export interface CaseFirDetails {
  policeStation?: string;
  firNumber?: string;
  year?: string;
}

export interface CaseOtherSections {
  interlocutoryApplications: string[];
  notices: string[];
  processes: string[];
  taggedMatters: string[];
  linkCases: string[];
  earlierCourtDetails: string[];
  filedDocuments: string[];
  caveatDetails: string[];
}

export interface CaseRecord {
  cnr: string;
  court: string;
  case_type: string;
  case_type_raw?: string;
  category?: string;
  status: string;
  stage: string;
  next_hearing: string;
  is_disposed: boolean;
  last_hearing: string;
  filing_number?: string;
  filing_date?: string;
  registration_number?: string;
  registration_date?: string;
  first_hearing_date?: string;
  raw_next_hearing_date?: string;
  raw_decision_date?: string;
  petitioners: string[];
  respondents: string[];
  petitioner_advocates?: string[];
  respondent_advocates?: string[];
  judges?: string[];
  fir_details?: CaseFirDetails | null;
  acts_and_sections: string;
  provisions: CaseProvision[];
  provision_details?: CaseProvisionDetail[];
  last_order: string;
  orders?: CaseOrderEntry[];
  recent_hearings: CaseHearingEntry[];
  other_sections?: CaseOtherSections;
  date_modified?: string;
}

export interface AnswerSource {
  label: string;
  url?: string;
}

export type TopicId =
  | "consumer"
  | "labour"
  | "women_family"
  | "police_fir"
  | "property"
  | "records"
  | "general";

export interface SessionChat {
  id: string;
  title: string;
  topic: TopicId;
  messages: ChatMessage[];
  loadedCase: CaseRecord | null;
  hiddenCaseContext?: Record<string, unknown> | null;
  chatLanguage?: LanguageCode | null;
  switchChipDismissed?: boolean;
}

export interface ChatAttachmentMeta {
  name: string;
  mimeType: string;
  size: number;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  kind?: "text" | "case-card";
  text: string;
  caseCard?: CaseRecord;
  caseExplain?: boolean;
  attachment?: ChatAttachmentMeta;
  provider?: "groq" | "gemini" | "claude" | "demo";
  isDemo?: boolean;
  usedLawFallback?: boolean;
  usedLocalLaw?: {
    title: string;
    lastVerified: string;
    reviewStatus: string;
  } | null;
  emergency?: boolean;
  selfHarm?: boolean;
  replyLanguage?: LanguageCode;
  sources?: AnswerSource[];
  timestamp: number;
}

export interface HealthStatus {
  sarvamConfigured: boolean;
  groqConfigured: boolean;
  geminiConfigured: boolean;
  anthropicConfigured: boolean;
  ecourtsConfigured: boolean;
  demoMode: boolean;
  activeLlm: "groq" | "gemini" | "claude" | "demo";
  countersEnabled?: boolean;
}
