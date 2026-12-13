import { extractHeuristicDraft } from "../../lib/cyber/extract";
import {
  detectSensitiveCredential,
  formatUtrGrouped,
  maskAccountLast4,
  normalizeSpokenAmount,
  normalizeSpokenUpi,
  validatePhone10,
  validateUtr,
} from "../../lib/spoken-numbers";
import type { LanguageCode } from "../../lib/types";
import type { CyberCaseDraft, FraudType } from "./types";

export type CyberCategoryId =
  | "fake_bank_call"
  | "upi_scam"
  | "fake_link_app"
  | "otp_sim_swap"
  | "investment_crypto"
  | "loan_harassment"
  | "job_task_scam"
  | "shopping_delivery"
  | "social_sextortion"
  | "other";

export type QuestionInputMode =
  | "amount"
  | "date"
  | "utr"
  | "contact"
  | "bank"
  | "choice"
  | "text";

export type AnswerStatus = "answered" | "skipped" | "not_sure";

export interface QuestionConfig {
  id: string;
  field: string;
  label: string;
  prompt: string;
  whyWeAsk: string;
  quickChips: string[];
  inputMode: QuestionInputMode;
}

export interface CategoryMeta {
  id: CyberCategoryId;
  label: string;
  shortDesc: string;
  icon:
    | "phone"
    | "qr"
    | "link"
    | "shield"
    | "trending"
    | "alert"
    | "briefcase"
    | "package"
    | "user"
    | "help";
  defaultFraudType: FraudType;
  mapsFrom: FraudType[];
}

export interface CapturedAnswer {
  field: string;
  label: string;
  value: string;
  status: AnswerStatus;
}

export interface GuidancePlan {
  steps: string[];
  whatToCarry: string[];
  whatToSay: string;
}

export const CYBER_VOICE_LANGUAGES: Array<{
  code: string;
  i18nCode: LanguageCode;
  label: string;
  nativeLabel: string;
}> = [
  { code: "en-IN", i18nCode: "en-IN", label: "English", nativeLabel: "English" },
  { code: "hi-IN", i18nCode: "hi-IN", label: "Hindi", nativeLabel: "हिन्दी" },
  { code: "kn-IN", i18nCode: "en-IN", label: "Kannada", nativeLabel: "ಕನ್ನಡ" },
  { code: "ta-IN", i18nCode: "ta-IN", label: "Tamil", nativeLabel: "தமிழ்" },
  { code: "te-IN", i18nCode: "en-IN", label: "Telugu", nativeLabel: "తెలుగు" },
  { code: "mr-IN", i18nCode: "mr-IN", label: "Marathi", nativeLabel: "मराठी" },
  { code: "bn-IN", i18nCode: "bn-IN", label: "Bengali", nativeLabel: "বাংলা" },
];

export const CYBER_CATEGORIES: CategoryMeta[] = [
  {
    id: "fake_bank_call",
    label: "Fake bank / KYC / customer-care call",
    shortDesc: "Someone called claiming KYC update, card block, or helpline",
    icon: "phone",
    defaultFraudType: "fake_bank_or_kyc_call",
    mapsFrom: ["fake_bank_or_kyc_call", "fake_customer_care", "utility_bill_scam"],
  },
  {
    id: "upi_scam",
    label: "UPI / payment scam",
    shortDesc: "Wrong collect request, QR code scan, or fake payment",
    icon: "qr",
    defaultFraudType: "upi_payment_fraud",
    mapsFrom: ["upi_payment_fraud", "qr_code_scam"],
  },
  {
    id: "fake_link_app",
    label: "Fake link / phishing SMS / fake app",
    shortDesc: "Clicked a link, installed an APK, or shared screen",
    icon: "link",
    defaultFraudType: "phishing_link_or_sms",
    mapsFrom: ["phishing_link_or_sms", "remote_access_app_fraud"],
  },
  {
    id: "otp_sim_swap",
    label: "OTP shared / account hacked / SIM swap",
    shortDesc: "Shared an OTP, card fraud, or sudden loss of mobile signal",
    icon: "shield",
    defaultFraudType: "otp_fraud",
    mapsFrom: ["otp_fraud", "sim_swap", "card_fraud"],
  },
  {
    id: "investment_crypto",
    label: "Investment, trading, or crypto scam",
    shortDesc: "Fake stock/crypto group promising high returns",
    icon: "trending",
    defaultFraudType: "investment_or_trading_scam",
    mapsFrom: ["investment_or_trading_scam", "crypto_scam"],
  },
  {
    id: "loan_harassment",
    label: "Loan app harassment or blackmail",
    shortDesc: "Instant loan app threatening contacts or demanding extra money",
    icon: "alert",
    defaultFraudType: "loan_app_harassment",
    mapsFrom: ["loan_app_harassment"],
  },
  {
    id: "job_task_scam",
    label: "Job or task / part-time work scam",
    shortDesc: "Telegram/WhatsApp task, review, or fake job fee",
    icon: "briefcase",
    defaultFraudType: "job_or_task_scam",
    mapsFrom: ["job_or_task_scam"],
  },
  {
    id: "shopping_delivery",
    label: "Online shopping / delivery scam",
    shortDesc: "Fake order, refund scam, or courier/customs call",
    icon: "package",
    defaultFraudType: "online_shopping_or_refund_fraud",
    mapsFrom: ["online_shopping_or_refund_fraud", "courier_or_digital_arrest_scam"],
  },
  {
    id: "social_sextortion",
    label: "Social media hacking or sextortion",
    shortDesc: "Hacked account, impersonation, or video/photo blackmail",
    icon: "user",
    defaultFraudType: "sextortion_or_blackmail",
    mapsFrom: [
      "sextortion_or_blackmail",
      "social_media_impersonation_or_hacked_account",
      "romance_or_matrimonial_scam",
    ],
  },
  {
    id: "other",
    label: "Other / not sure",
    shortDesc: "Something else happened online or by phone",
    icon: "help",
    defaultFraudType: "other",
    mapsFrom: ["other", "lottery_or_prize_scam"],
  },
];

const Q_AMOUNT: QuestionConfig = {
  id: "amount",
  field: "amount",
  label: "Amount lost",
  prompt: "How much money was lost in total?",
  whyWeAsk: "Helps 1930 and your bank know how much to freeze.",
  quickChips: ["₹5,000", "₹10,000", "₹25,000", "₹50,000+", "No money lost"],
  inputMode: "amount",
};

const Q_WHEN: QuestionConfig = {
  id: "incidentDate",
  field: "incidentDate",
  label: "When it happened",
  prompt: "When did this happen (today, yesterday, or a date and time)?",
  whyWeAsk: "Reporting within the first few hours or 3 working days helps protect your money.",
  quickChips: ["Today (last few hours)", "Yesterday", "2–3 days ago", "Earlier this month"],
  inputMode: "date",
};

const Q_BANK_APP: QuestionConfig = {
  id: "fromBankOrApp",
  field: "fromBankOrApp",
  label: "Bank or payment app",
  prompt: "Which bank or payment app was the money sent from?",
  whyWeAsk: "Needed so we can prepare your bank dispute and portal details.",
  quickChips: ["SBI", "HDFC", "ICICI", "PhonePe", "Google Pay", "Paytm"],
  inputMode: "bank",
};

const Q_UTR: QuestionConfig = {
  id: "utr",
  field: "utr",
  label: "UTR / Transaction ID",
  prompt: "Do you have the 12-digit UTR or transaction reference number?",
  whyWeAsk: "Check your bank SMS or UPI receipt — banks use this number to trace and freeze funds.",
  quickChips: ["I don't have it right now"],
  inputMode: "utr",
};

const Q_CALLER_CONTACT: QuestionConfig = {
  id: "suspectContact",
  field: "suspectContact",
  label: "Scammer's phone or UPI ID",
  prompt: "What phone number, UPI ID, or website did they use?",
  whyWeAsk: "Helps cyber police block the scammer's number or account.",
  quickChips: ["I don't remember"],
  inputMode: "contact",
};

const Q_CALLER_ACTION: QuestionConfig = {
  id: "callerAction",
  field: "callerAction",
  label: "What they asked you to do",
  prompt: "What did the caller ask you to do?",
  whyWeAsk: "Shows whether your card, SIM, or phone apps also need securing.",
  quickChips: ["Share OTP", "Install an app (AnyDesk)", "Click a link", "Approve a UPI request"],
  inputMode: "choice",
};

const Q_LINK_OR_APP: QuestionConfig = {
  id: "suspectUrlOrApp",
  field: "suspectContact",
  label: "Link or app name",
  prompt: "Do you have the link, SMS sender, or app name they asked you to open?",
  whyWeAsk: "Helps warn you if a harmful app should be uninstalled after taking screenshots.",
  quickChips: ["APK file on WhatsApp", "Fake bank link", "Screen-sharing app", "I deleted it"],
  inputMode: "contact",
};

const Q_PLATFORM: QuestionConfig = {
  id: "platform",
  field: "platform",
  label: "Platform or app",
  prompt: "Which app or website did this happen on?",
  whyWeAsk: "You will need to report the account on that platform and save screenshots.",
  quickChips: ["WhatsApp", "Instagram", "Facebook", "Telegram", "Website / browser"],
  inputMode: "choice",
};

export const CYBER_QUESTION_TREE: Record<CyberCategoryId, QuestionConfig[]> = {
  fake_bank_call: [Q_AMOUNT, Q_WHEN, Q_BANK_APP, Q_CALLER_ACTION, Q_UTR, Q_CALLER_CONTACT],
  upi_scam: [Q_AMOUNT, Q_WHEN, Q_BANK_APP, Q_UTR, Q_CALLER_CONTACT],
  fake_link_app: [Q_AMOUNT, Q_WHEN, Q_LINK_OR_APP, Q_BANK_APP, Q_UTR],
  otp_sim_swap: [
    Q_AMOUNT,
    Q_WHEN,
    Q_BANK_APP,
    {
      id: "simStatus",
      field: "callerAction",
      label: "What happened to your phone/account",
      prompt: "Did you lose mobile network signal or share an OTP?",
      whyWeAsk: "If your SIM stopped working, call your telecom provider immediately to block it.",
      quickChips: ["Shared OTP", "Lost mobile signal (SIM swap)", "Card used without me"],
      inputMode: "choice",
    },
    Q_UTR,
  ],
  investment_crypto: [Q_AMOUNT, Q_WHEN, Q_PLATFORM, Q_BANK_APP, Q_UTR, Q_CALLER_CONTACT],
  loan_harassment: [
    {
      id: "loanSafety",
      field: "areYouSafe",
      label: "Your safety",
      prompt: "Are you safe right now? Do not pay extra threats — save screenshots of messages.",
      whyWeAsk: "Harassment and contact-list threats are reportable even if no extra money was paid.",
      quickChips: ["Yes, I am safe", "They are threatening my contacts"],
      inputMode: "choice",
    },
    {
      id: "loanAppName",
      field: "suspectContact",
      label: "Loan app name or phone",
      prompt: "What is the name of the loan app or the WhatsApp number messaging you?",
      whyWeAsk: "Helps identify the app in your cybercrime.gov.in complaint.",
      quickChips: ["I don't remember the name"],
      inputMode: "contact",
    },
    Q_WHEN,
    {
      ...Q_AMOUNT,
      prompt: "How much money did you pay or lose (if any)?",
    },
  ],
  job_task_scam: [Q_AMOUNT, Q_WHEN, Q_PLATFORM, Q_BANK_APP, Q_UTR, Q_CALLER_CONTACT],
  shopping_delivery: [Q_AMOUNT, Q_WHEN, Q_PLATFORM, Q_BANK_APP, Q_UTR, Q_CALLER_CONTACT],
  social_sextortion: [
    {
      id: "sextortionSafe",
      field: "areYouSafe",
      label: "Your safety",
      prompt: "Are you safe right now? Please do not pay any money — paying usually leads to more demands.",
      whyWeAsk: "Your safety comes first. You do not need to share private photos or pay.",
      quickChips: ["Yes, I am safe", "I am under pressure / threatened"],
      inputMode: "choice",
    },
    Q_PLATFORM,
    {
      id: "sextortionHandle",
      field: "suspectContact",
      label: "Username, profile link, or phone",
      prompt: "What username, profile link, or phone number did they use?",
      whyWeAsk: "Needed so police and the platform can trace the account.",
      quickChips: ["I blocked them / don't have it"],
      inputMode: "contact",
    },
    Q_WHEN,
    {
      ...Q_AMOUNT,
      prompt: "Did you send any money? (Tap Skip if you did not pay)",
    },
  ],
  other: [Q_AMOUNT, Q_WHEN, Q_BANK_APP, Q_UTR, Q_CALLER_CONTACT],
};

export const GUIDANCE_PLANS: Record<CyberCategoryId, GuidancePlan> = {
  fake_bank_call: {
    steps: [
      "Call 1930 immediately to report the fraud and request a transaction freeze.",
      "Submit your complaint on cybercrime.gov.in using the copied details below.",
      "Call or visit your bank's fraud desk with the UTR to block the beneficiary and file a dispute.",
      "Change your netbanking/UPI PIN and remove any unknown apps if installed.",
      "Save screenshots of the call log, bank SMS, and transaction receipt.",
    ],
    whatToCarry: [
      "12-digit UTR / reference number",
      "Bank SMS / statement showing the debit",
      "Caller's phone number and call log screenshot",
      "Your Aadhaar/PAN copy (for bank branch or police station only)",
    ],
    whatToSay:
      "I received a fake bank/KYC call and lost money without my consent. Here is my UTR and the caller's number. Please freeze the transaction and register my complaint.",
  },
  upi_scam: {
    steps: [
      "Call 1930 immediately with the 12-digit UTR number.",
      "Report on cybercrime.gov.in under 'Online Financial Fraud'.",
      "Inform your bank and UPI app (PhonePe / GPay / Paytm) to raise a chargeback/dispute.",
      "Block the scammer's UPI ID and phone number inside the payment app.",
      "Keep screenshots of the UPI receipt, QR code, or collect request.",
    ],
    whatToCarry: [
      "UPI transaction receipt showing the 12-digit UTR",
      "Scammer's UPI ID",
      "Screenshots of chat/QR code",
    ],
    whatToSay:
      "I was tricked into approving a UPI payment/QR request. Please freeze the beneficiary UPI account using this UTR.",
  },
  fake_link_app: {
    steps: [
      "Disconnect the phone from Wi-Fi/mobile data if a suspicious APK or screen-share app was installed.",
      "Call 1930 and inform your bank to freeze outgoing transactions.",
      "Take screenshots of the SMS, link, and app icon, then uninstall the suspicious app.",
      "Change banking, UPI, and email passwords from another trusted device.",
      "Submit your complaint on cybercrime.gov.in with the link and UTR.",
    ],
    whatToCarry: [
      "Screenshot of the phishing SMS or link",
      "Name of the APK / remote access app",
      "Bank statement / UTR number",
    ],
    whatToSay:
      "I clicked a phishing link / installed an unknown app and money was debited from my account. Please freeze my account and trace the transaction.",
  },
  otp_sim_swap: {
    steps: [
      "If your SIM lost signal, call your mobile operator from another phone immediately to block the SIM.",
      "Call 1930 and your bank's 24x7 helpline to freeze your bank account and cards.",
      "Report on cybercrime.gov.in and note the acknowledgement number.",
      "Change your email and banking passwords from a safe device.",
      "Visit your local police station / cyber cell if an FIR is needed.",
    ],
    whatToCarry: [
      "Phone number and telecom SIM details",
      "Bank alert SMS / statement",
      "Government ID proof for bank/police",
    ],
    whatToSay:
      "My account/SIM was compromised and unauthorised transactions happened. Please block my SIM/card and freeze the funds.",
  },
  investment_crypto: {
    steps: [
      "Stop sending any more money — do not pay 'tax' or 'withdrawal fees' demanded by the group.",
      "Call 1930 immediately if you transferred money recently.",
      "Save screenshots of the Telegram/WhatsApp group, app dashboard, and bank receipts.",
      "Report on cybercrime.gov.in with all bank/UPI transfers and suspect handles.",
      "Inform your bank in writing with the list of UTR numbers.",
    ],
    whatToCarry: [
      "All UTR / bank transfer receipts",
      "Screenshots of the trading app/website and group admins",
      "Chat history with the scammers",
    ],
    whatToSay:
      "I was cheated in a fake online investment/trading scheme. Here are the UTR numbers and the group details.",
  },
  loan_harassment: {
    steps: [
      "Do not pay extortion demands; paying often leads to repeated threats.",
      "Take screenshots of threatening messages, call logs, and the app's permissions.",
      "Revoke the app's Contacts/Storage/Camera permissions and uninstall it after saving proof.",
      "Report on cybercrime.gov.in and inform your close contacts not to respond to fake messages.",
      "Call 112 if there is an immediate physical threat.",
    ],
    whatToCarry: [
      "Name of the loan app",
      "Screenshots of abusive messages and caller numbers",
      "Any UPI receipts if you paid",
    ],
    whatToSay:
      "An unauthorised loan app is harassing and blackmailing me using my contacts. Please take action against these numbers.",
  },
  job_task_scam: {
    steps: [
      "Stop sending any more deposits for 'tasks' or 'VIP levels'.",
      "Call 1930 immediately with your recent UTR numbers.",
      "Save screenshots of the Telegram/WhatsApp chat, task portal, and payment proofs.",
      "Report on cybercrime.gov.in and notify your bank.",
    ],
    whatToCarry: [
      "Payment receipts / UTR numbers",
      "Telegram/WhatsApp handle and group link",
      "Screenshots of the job offer",
    ],
    whatToSay:
      "I was cheated by a fake part-time task/job offer and lost money through UPI/bank transfers.",
  },
  shopping_delivery: {
    steps: [
      "Call 1930 if you lost money recently.",
      "Report on cybercrime.gov.in with the seller's phone, UPI ID, or website.",
      "Inform your bank/card provider to dispute the transaction.",
      "Save screenshots of the product listing, order ID, and chat.",
    ],
    whatToCarry: [
      "Order/tracking screenshot and seller contact",
      "Payment receipt / UTR",
    ],
    whatToSay:
      "I paid for an online order / courier fee that turned out to be a scam. Please trace the payment.",
  },
  social_sextortion: {
    steps: [
      "Do NOT pay any money and do NOT delete the chats — keep all messages as evidence.",
      "Call 112 if there is an immediate threat, or 1098 if anyone involved is under 18.",
      "Take screenshots of the profile URL, username, chat, and any payment made.",
      "Report on cybercrime.gov.in (you can file anonymously for women/child-related content) and report the profile inside the app.",
      "Set your social media accounts to private and enable two-factor authentication.",
    ],
    whatToCarry: [
      "Suspect's username, profile URL, and phone number",
      "Screenshots of threats (do not delete)",
      "Payment receipt only if money was sent",
    ],
    whatToSay:
      "Someone is blackmailing/extorting me online using my photos or account. Here are their profile details and screenshots.",
  },
  other: {
    steps: [
      "Call 1930 if money was lost.",
      "Submit your complaint on cybercrime.gov.in.",
      "Inform your bank with the UTR or transaction reference number.",
      "Save screenshots of chats, SMS, call logs, and receipts.",
    ],
    whatToCarry: [
      "Transaction reference / UTR (if money lost)",
      "Screenshots of messages and caller numbers",
    ],
    whatToSay:
      "I would like to report an online/phone fraud. Here are the details and screenshots I have.",
  },
};

export function mapFraudTypeToCategory(fraudType: FraudType): CyberCategoryId {
  const found = CYBER_CATEGORIES.find((c) => c.mapsFrom.includes(fraudType));
  return found ? found.id : "other";
}

export function getCategoryMeta(id: CyberCategoryId): CategoryMeta {
  return CYBER_CATEGORIES.find((c) => c.id === id) ?? CYBER_CATEGORIES[CYBER_CATEGORIES.length - 1];
}

export function classifyCategoryFromText(
  text: string,
  lang: LanguageCode = "en-IN"
): CyberCategoryId {
  const draft = extractHeuristicDraft(text, { today: new Date(), languageCode: lang });
  return mapFraudTypeToCategory(draft.fraudType);
}

export function formatAnswerForField(
  inputMode: QuestionInputMode,
  rawText: string
): { value: string; valid: boolean; hint?: string } {
  const trimmed = rawText.trim();
  if (!trimmed) return { value: "", valid: false };
  if (inputMode === "amount") {
    if (/no money|nothing|zero|0\s*lost/i.test(trimmed)) {
      return { value: "No money lost", valid: true };
    }
    const amt = normalizeSpokenAmount(trimmed);
    if (amt !== null && amt > 0) {
      return { value: `₹${amt.toLocaleString("en-IN")}`, valid: true };
    }
    return { value: trimmed, valid: true };
  }
  if (inputMode === "utr") {
    const check = validateUtr(trimmed);
    if (check.ok) {
      return { value: formatUtrGrouped(check.value), valid: true };
    }
    return { value: trimmed, valid: true };
  }
  if (inputMode === "contact") {
    const upi = normalizeSpokenUpi(trimmed);
    if (upi && upi.includes("@")) {
      return { value: upi, valid: true };
    }
    const phone = validatePhone10(trimmed);
    if (phone.ok) {
      return { value: phone.value, valid: true };
    }
    return { value: trimmed, valid: true };
  }
  return { value: trimmed, valid: true };
}

export function validateQuestionAnswer(
  inputMode: QuestionInputMode,
  rawText: string
): { valid: boolean; formatted: string; followUpPrompt?: string } {
  const trimmed = rawText.trim();
  if (!trimmed) return { valid: false, formatted: "" };

  if (inputMode === "utr") {
    const digits = trimmed.replace(/\D/g, "");
    const check = validateUtr(trimmed);
    if (check.ok) {
      return { valid: true, formatted: formatUtrGrouped(check.value) };
    }
    if (digits.length > 0 && digits.length !== 12) {
      return {
        valid: false,
        formatted: trimmed,
        followUpPrompt:
          "A UTR number is usually 12 digits (check your bank SMS). Could you share the 12 digits, or tap Skip?",
      };
    }
    return { valid: true, formatted: trimmed };
  }

  if (inputMode === "contact") {
    const upi = normalizeSpokenUpi(trimmed);
    if (upi && upi.includes("@")) {
      return { valid: true, formatted: upi };
    }
    const phone = validatePhone10(trimmed);
    if (phone.ok) {
      return { valid: true, formatted: phone.value };
    }
    const digitsOnly = trimmed.replace(/[\s+-]/g, "");
    if (/^\d+$/.test(digitsOnly) && digitsOnly.length !== 10) {
      return {
        valid: false,
        formatted: trimmed,
        followUpPrompt:
          "A mobile number in India has 10 digits. Could you share the 10-digit number or UPI ID, or tap Skip?",
      };
    }
    if (/\bat\b/i.test(trimmed) && !trimmed.includes("@")) {
      return {
        valid: false,
        formatted: trimmed,
        followUpPrompt:
          "A UPI ID looks like name@bank (for example rahul@oksbi). Could you share the full ID, or tap Skip?",
      };
    }
    return { valid: true, formatted: trimmed };
  }

  const fmt = formatAnswerForField(inputMode, trimmed);
  return { valid: fmt.valid, formatted: fmt.value };
}

/**
 * Reads what the person already said they did ("tricked me into sharing an
 * OTP"), so the callerAction question is not asked again. Values match the
 * quick chips of the question each category asks.
 */
function detectCallerAction(text: string, category: CyberCategoryId): string | null {
  const sharedOtp =
    /\b(shar(?:e|ed|ing)|gave|give|giving|told|tell|sent|send|entered|typed|read out)\b[^.]{0,40}\botp\b/i.test(text) ||
    /\botp\b[^.]{0,20}\b(shared|given|told|sent)\b/i.test(text) ||
    /(ओटीपी|otp)\s*(बताया|बता\s*दिया|दे\s*दिया|शेयर)/i.test(text);
  const simSwap = /\b(sim\s*swap|sim\s+(?:stopped|blocked|deactivated)|lost\s+(?:mobile\s+)?(?:network|signal))\b/i.test(text);
  const remoteApp = /\b(anydesk|teamviewer|quick\s*support|screen[-\s]?shar(?:e|ing))\b/i.test(text);
  const upiRequest = /\b(approv(?:e|ed)|accept(?:ed)?)\b[^.]{0,30}\b(upi\s+)?(collect\s+)?request\b/i.test(text);
  const clickedLink = /\b(click(?:ed)?|open(?:ed)?|tapp?ed)\b[^.]{0,20}\blink\b/i.test(text);

  if (category === "otp_sim_swap") {
    if (simSwap) return "Lost mobile signal (SIM swap)";
    if (sharedOtp) return "Shared OTP";
    return null;
  }
  if (category === "fake_bank_call") {
    if (sharedOtp) return "Share OTP";
    if (remoteApp) return "Install an app (AnyDesk)";
    if (upiRequest) return "Approve a UPI request";
    if (clickedLink) return "Click a link";
  }
  return null;
}

export function extractFieldsFromText(
  rawText: string,
  lang: LanguageCode = "en-IN",
  today: Date = new Date()
): {
  category: CyberCategoryId;
  draft: CyberCaseDraft;
  answers: Record<string, CapturedAnswer>;
  credentialDetected: boolean;
  sanitizedText: string;
} {
  const cred = detectSensitiveCredential(rawText);
  const clean = cred.sanitized.trim();
  const draft = extractHeuristicDraft(clean, { today, languageCode: lang });
  const category = mapFraudTypeToCategory(draft.fraudType);
  const answers: Record<string, CapturedAnswer> = {};

  if (draft.totalAmountInr !== null && draft.totalAmountInr > 0) {
    answers.amount = {
      field: "amount",
      label: "Amount lost",
      value: `₹${draft.totalAmountInr.toLocaleString("en-IN")}`,
      status: "answered",
    };
  }
  if (draft.incidentDate) {
    // Only auto-mark date answered if the text explicitly mentioned a date/time word
    if (
      /\b(today|yesterday|days?\s+ago|(?:minutes?|mins?|hours?|hrs?)\s+ago|last\s+night|this\s+morning|few\s+hours|just\s+now|\d{1,2}[/-]\d{1,2})\b/i.test(
        clean
      ) ||
      /(आज|कल|परसों|अभी|இன்று|நேற்று|आज|काल|আজ|গতকাল|मिनट पहले|घंटे पहले|मिनिटांपूर्वी|तासांपूर्वी|நிமிடங்களுக்கு முன்|மணி நேரத்திற்கு முன்|মিনিট আগে|ঘণ্টা আগে)/.test(clean)
    ) {
      answers.incidentDate = {
        field: "incidentDate",
        label: "When it happened",
        value: [draft.incidentDate, draft.incidentTime].filter(Boolean).join(" "),
        status: "answered",
      };
    }
  }
  const primaryTx = draft.transactions[0];
  if (primaryTx?.fromBankOrApp) {
    const last4 = primaryTx.fromAccountLast4 ? ` (${maskAccountLast4(primaryTx.fromAccountLast4)})` : "";
    answers.fromBankOrApp = {
      field: "fromBankOrApp",
      label: "Bank or payment app",
      value: `${primaryTx.fromBankOrApp}${last4}`,
      status: "answered",
    };
  }
  const utr = draft.transactions.find((t) => t.utr)?.utr;
  if (utr) {
    answers.utr = {
      field: "utr",
      label: "UTR / Transaction ID",
      value: formatUtrGrouped(utr),
      status: "answered",
    };
  }
  const callerAction = detectCallerAction(clean, category);
  if (callerAction) {
    answers.callerAction = {
      field: "callerAction",
      label:
        category === "otp_sim_swap" ? "What happened to your phone/account" : "What they asked you to do",
      value: callerAction,
      status: "answered",
    };
  }
  const suspectParts = [
    ...draft.suspect.phones,
    ...draft.suspect.upiIds,
    ...draft.suspect.websites,
    ...draft.suspect.appNames,
  ].filter(Boolean);
  if (suspectParts.length > 0) {
    answers.suspectContact = {
      field: "suspectContact",
      label: "Scammer's phone, UPI, or link",
      value: suspectParts.join(", "),
      status: "answered",
    };
  }

  return {
    category,
    draft,
    answers,
    credentialDetected: cred.detected,
    sanitizedText: clean,
  };
}

export function getNextQuestion(
  category: CyberCategoryId,
  answers: Record<string, CapturedAnswer>
): QuestionConfig | null {
  const list = CYBER_QUESTION_TREE[category] ?? CYBER_QUESTION_TREE.other;
  for (const q of list) {
    if (!answers[q.field]) return q;
  }
  return null;
}

export function getProgressCounts(
  category: CyberCategoryId,
  answers: Record<string, CapturedAnswer>
): { answered: number; total: number } {
  const list = CYBER_QUESTION_TREE[category] ?? CYBER_QUESTION_TREE.other;
  let answered = 0;
  for (const q of list) {
    if (answers[q.field]) answered++;
  }
  return { answered, total: list.length };
}

export function isRecentLossText(text: string): boolean {
  return /(just\s+now|last\s+few\s+hours|few\s+hours\s+ago|today|an\s+hour\s+ago|minutes\s+ago|अभी|कुछ\s+घंटे|आज|இப்போது|சில\s+மணி|এখনই|কয়েক\s+ঘণ্টা)/i.test(
    text
  );
}
