import type { TopicId } from "./types";

/**
 * Guesses the topic of a question typed or spoken on the general screen, so the
 * answer shows the right helplines, portal link and documents list (for example
 * 1915 and the consumer helpline for a defective product, SAMADHAN for unpaid
 * salary). Returns null when nothing clear matches; the caller keeps "general".
 * Pure and on-device: no network call.
 */
const TOPIC_PATTERNS: Array<{ topic: TopicId; re: RegExp }> = [
  {
    topic: "labour",
    re: /\b(?:salary|salaries|wages?|unpaid pay|employer|employee|terminated|termination|fired|sacked|dismissed|retrench\w*|laid off|layoff|resign\w*|gratuity|provident fund|epf|pf amount|notice pay|overtime|labour|labor)\b|वेतन|तनख्वाह|तनखा|मजदूरी|नौकरी से निकाल|पगार|मालक|சம்பளம்|ஊதியம்|வேலையிலிருந்து நீக்க|বেতন|মজুরি|চাকরি থেকে/i,
  },
  {
    topic: "consumer",
    re: /\b(?:defective|faulty|refund|replacement|warranty|guarantee|seller|shopkeeper|online (?:order|purchase|shopping)|ordered|delivery|e-?commerce|consumer|overcharged|mrp|product)\b|उपभोक्ता|रिफंड|खराब (?:सामान|फोन|प्रोडक्ट)|ग्राहक|நுகர்வோர்|பணத்தைத் திருப்பி|ক্রেতা|ভোক্তা|ফেরত/i,
  },
  {
    topic: "women_family",
    re: /\b(?:domestic violence|husband|in-laws|dowry|divorce|maintenance|alimony|custody of (?:my )?child|harass\w* (?:by|at) (?:my )?(?:husband|home))\b|दहेज|पति|तलाक|घरेलू हिंसा|கணவர்|வரதட்சணை|விவாகரத்து|স্বামী|পণ|বিবাহবিচ্ছেদ/i,
  },
  {
    topic: "property",
    re: /\b(?:landlord|tenant|rent|evict\w*|lease|property|land|plot|sale deed|mutation|encroach\w*)\b|मकान मालिक|किराय|जमीन|संपत्ति|வீட்டு உரிமையாளர்|வாடகை|நிலம்|বাড়িওয়ালা|ভাড়া|জমি/i,
  },
  {
    topic: "police_fir",
    re: /\b(?:fir|police station|arrest\w*|zero fir|complaint to (?:the )?police|bail)\b|एफआईआर|पुलिस|गिरफ्तार|காவல்|கைது|থানা|পুলিশ|গ্রেফতার/i,
  },
];

export function inferTopicFromQuestion(text: string): TopicId | null {
  const t = text.trim();
  if (t.length < 8) return null;
  let best: { topic: TopicId; hits: number } | null = null;
  for (const { topic, re } of TOPIC_PATTERNS) {
    const global = new RegExp(re.source, "gi");
    const hits = t.match(global)?.length ?? 0;
    if (hits > 0 && (!best || hits > best.hits)) best = { topic, hits };
  }
  return best?.topic ?? null;
}
