import { detectCyberFraudIntent } from "../../lib/cyber/extract";

export type ChatIntent =
  | "CYBER_FRAUD"
  | "LAWYER_SEARCH"
  | "CASE_STATUS"
  | "CHECK_RECORDS"
  | "HELP"
  | "GENERAL"
  | "AMBIGUOUS";

export interface IntentClassification {
  intent: ChatIntent;
  confidence: number;
  reason: string;
}

const CNR_PATTERN = /\b[A-Z]{4}\d{12}\b/i;

const LAWYER_SEARCH_PATTERNS = [
  /\b(find\s+(?:me\s+)?(?:a|an)?\s*(?:lawyer|advocate|vakil)|(?:need|want|looking\s+for|hire|search(?:\s+for)?)\s+(?:a|an)?\s*(?:lawyer|advocate|vakil)|(?:lawyer|advocate)\s+(?:in|near|for)\b)/i,
  /(वकील\s*(चाहिए|खोजें|ढूंढ)|अधिवक्ता)/,
  /(வழக்கறிஞர்\s*(தேவை|தேடு))/,
  /(আইনজীবী\s*(দরকার|খুঁজুন)|উকিল\s*(দরকার|খুঁজুন))/,
];

const CASE_STATUS_PATTERNS = [
  /\b(case\s*status|next\s*hearing|hearing\s*date|next\s*date|cnr\b|court\s*case|check\s*my\s*case)\b/i,
  /(केस\s*स्टेटस|अगली\s*तारीख|सुनवाई|सीएनआर)/,
  /(வழக்கு\s*நிலை|அடுத்த\s*விசாரணை|சிஎன்ஆர்)/,
  /(মামলার\s*অবস্থা|পরবর্তী\s*শুনানি|সিএনআর)/,
];

const CHECK_RECORDS_PATTERNS = [
  /\b(check\s*my\s*records|search\s*my\s*name|cases\s*in\s*my\s*name|party\s*search|court\s*records)\b/i,
  /(मेरे\s*रिकॉर्ड|नाम\s*से\s*खोजें|मेरे\s*नाम\s*के\s*मामले)/,
];

const HELP_PATTERNS = [
  /\b(helpline|emergency\s*number|legal\s*aid|nalsa|15100|1098|181|call\s*for\s*help)\b/i,
  /(हेल्पलाइन|कानूनी\s*मदद|नालसा)/,
];

const EXTRA_CYBER_PATTERNS = [
  /\b(scam|scammed|fraud|cheated|phishing|sextortion|blackmail|hacked|sim\s*swap|loan\s*app|kyc\b|fake\s*bank|pretending\s+to\s+be\s+(my\s+)?bank|fake\s*link|upi\s*fraud|utr|otp\s*shar|collect\s*request|qr\s*code|anydesk|teamviewer|apk|crypto\s*scam|task\s*scam|telegram\s*scam|digital\s*arrest|money\s*debited|unauthorized\s*transaction|unauthorised\s*transaction)\b/i,
  /(someone\s+called.*took\s+money|called.*took\s+my\s+money)/i,
  /(धोखाधड़ी|फ्रॉड|स्कैम|ठगी|ब्लैकमेल|हैक|ओटीपी|यूपीआई|फर्जी\s*लिंक|नकली\s*लिंक|बैंक\s*कॉल)/,
  /(फसवणूक|फ्रॉड|हॅक|बनावट\s*लिंक)/,
  /(மோசடி|ஏமாற்ற|ஹேக்|போலி\s*இணைப்பு)/,
  /(প্রতারণা|জালিয়াতি|হ্যাক|ভুয়া\s*লিঙ্ক)/,
];

/**
 * Plain-language loss stories with no "fraud"/"scam" word. Skipped for questions
 * about the law itself ("punishment for sharing an OTP"), which belong in chat.
 */
const LOSS_STORY_PATTERNS = [
  // "shared an OTP", "gave him my OTP", "told the OTP" — OTP handed over in any word order.
  /\b(?:shar(?:e|ed|ing)|gave|give|giving|told|tell|sent|send)\b[^.?!]{0,25}\bo\.?t\.?p\b/i,
  // "tricked me … stole ₹25,000 from my UPI": deceit or theft plus a digital-money word.
  /^(?=[\s\S]*\b(?:tricked|duped|conned|fooled|stole|stolen|stealing|looted|siphoned)\b)(?=[\s\S]*(?:\b(?:otp|upi|bank|account|card|wallet|paytm|phonepe|gpay|google\s*pay|online|link|app)\b|₹|\brs\.?\s?\d))/i,
];

const LAW_QUESTION_WORDS =
  /\b(?:punishment|penalty|section|sections|what is the law|which law|ipc|bns|it act)\b|सजा|धारा|कलम|தண்டனை|பிரிவு|শাস্তি|ধারা/i;

const AMBIGUOUS_FRAUD_HINTS = [
  /\b(weird\s*call|suspicious\s*call|someone\s*called|lost\s*money|money\s*gone|account\s*problem|received\s*a\s*link|unknown\s*message)\b/i,
];

/**
 * Deterministic, on-device intent classifier (works in private mode too).
 */
export function classifyChatIntent(rawText: string): IntentClassification {
  const text = rawText.trim();
  if (!text) return { intent: "GENERAL", confidence: 0, reason: "empty" };

  if (LAWYER_SEARCH_PATTERNS.some((re) => re.test(text))) {
    return { intent: "LAWYER_SEARCH", confidence: 0.94, reason: "lawyer_search_keyword" };
  }

  if (CNR_PATTERN.test(text) || CASE_STATUS_PATTERNS.some((re) => re.test(text))) {
    return { intent: "CASE_STATUS", confidence: 0.92, reason: "case_status_keyword_or_cnr" };
  }

  if (CHECK_RECORDS_PATTERNS.some((re) => re.test(text))) {
    return { intent: "CHECK_RECORDS", confidence: 0.9, reason: "records_keyword" };
  }

  const cyberBase = detectCyberFraudIntent(text);
  const cyberExtra =
    EXTRA_CYBER_PATTERNS.some((re) => re.test(text)) ||
    (!LAW_QUESTION_WORDS.test(text) && LOSS_STORY_PATTERNS.some((re) => re.test(text)));
  if (cyberBase || cyberExtra) {
    return { intent: "CYBER_FRAUD", confidence: 0.9, reason: "cyber_fraud_signal" };
  }

  if (HELP_PATTERNS.some((re) => re.test(text))) {
    return { intent: "HELP", confidence: 0.85, reason: "helpline_keyword" };
  }

  if (AMBIGUOUS_FRAUD_HINTS.some((re) => re.test(text))) {
    return { intent: "AMBIGUOUS", confidence: 0.45, reason: "ambiguous_call_or_money" };
  }

  return { intent: "GENERAL", confidence: 0.75, reason: "general_legal_query" };
}
