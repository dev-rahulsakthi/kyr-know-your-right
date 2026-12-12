/**
 * Spoken-number normaliser, numeral converter, and sensitive-credential redactor
 * across English, Hindi, Marathi, Tamil, and Bengali.
 */

const DIGIT_WORDS: Record<string, string> = {
  zero: "0",
  oh: "0",
  one: "1",
  two: "2",
  three: "3",
  four: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  nine: "9",
  शून्य: "0",
  सिफर: "0",
  shunya: "0",
  sifar: "0",
  एक: "1",
  ek: "1",
  दो: "2",
  दोन: "2",
  do: "2",
  don: "2",
  तीन: "3",
  teen: "3",
  चार: "4",
  char: "4",
  chaar: "4",
  पाँच: "5",
  पांच: "5",
  पाच: "5",
  paanch: "5",
  panch: "5",
  paach: "5",
  छह: "6",
  "छः": "6",
  सहा: "6",
  chhah: "6",
  chhe: "6",
  saha: "6",
  सात: "7",
  saat: "7",
  sat: "7",
  आठ: "8",
  aath: "8",
  ath: "8",
  नौ: "9",
  नऊ: "9",
  nau: "9",
  noo: "9",
  பூஜ்ஜியம்: "0",
  சுழியம்: "0",
  poojyam: "0",
  suzhiyam: "0",
  ஒன்று: "1",
  ஒண்ணு: "1",
  onru: "1",
  onnu: "1",
  இரண்டு: "2",
  ரெண்டு: "2",
  irandu: "2",
  rendu: "2",
  மூன்று: "3",
  மூணு: "3",
  moondru: "3",
  moonu: "3",
  நான்கு: "4",
  நாலு: "4",
  naanku: "4",
  naalu: "4",
  ஐந்து: "5",
  அஞ்சு: "5",
  aindhu: "5",
  anju: "5",
  ஆறு: "6",
  aaru: "6",
  ஏழு: "7",
  ezhu: "7",
  elu: "7",
  எட்டு: "8",
  ettu: "8",
  ஒன்பது: "9",
  onbadhu: "9",
  onpathu: "9",
  শূন্য: "0",
  shunno: "0",
  এক: "1",
  দুই: "2",
  dui: "2",
  তিন: "3",
  tin: "3",
  চার: "4",
  পাঁচ: "5",
  ছয়: "6",
  chhoy: "6",
  সাত: "7",
  আট: "8",
  aat: "8",
  নয়: "9",
  noy: "9",
};

const TENS_AND_TEENS: Record<string, number> = {
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
  दस: 10,
  das: 10,
  पंद्रह: 15,
  pandrah: 15,
  बीस: 20,
  bees: 20,
  पच्चीस: 25,
  पचीस: 25,
  pachchis: 25,
  pachis: 25,
  तीस: 30,
  tees: 30,
  चालीस: 40,
  chalis: 40,
  पचास: 50,
  pachas: 50,
  साठ: 60,
  saath: 60,
  सत्तर: 70,
  sattar: 70,
  अस्सी: 80,
  assi: 80,
  नब्बे: 90,
  nabbe: 90,
  பத்து: 10,
  இருபது: 20,
  முப்பது: 30,
  நாற்பது: 40,
  ஐம்பது: 50,
  দশ: 10,
  বিশ: 20,
  পঁচিশ: 25,
  পঞ্চাশ: 50,
};

const SCALE_WORDS: Record<string, number> = {
  hundred: 100,
  sau: 100,
  सौ: 100,
  நூறு: 100,
  শো: 100,
  thousand: 1000,
  k: 1000,
  hazar: 1000,
  hazaar: 1000,
  हज़ार: 1000,
  हजार: 1000,
  ஆயிரம்: 1000,
  হাজার: 1000,
  lakh: 100_000,
  lac: 100_000,
  lakhs: 100_000,
  लाख: 100_000,
  லட்சம்: 100_000,
  লাখ: 100_000,
  লক্ষ: 100_000,
  crore: 10_000_000,
  crores: 10_000_000,
  करोड़: 10_000_000,
  கோடி: 10_000_000,
  কোটি: 10_000_000,
};

const REPEAT_WORDS: Record<string, number> = {
  double: 2,
  डबल: 2,
  டபுள்: 2,
  ডাবল: 2,
  triple: 3,
  ट्रिपल: 3,
  டிரிபிள்: 3,
  ট্রিপল: 3,
};

/** Converts Devanagari (०-९), Tamil (௦-௯), and Bengali (০-৯) numerals to ASCII 0-9. */
export function convertIndicNumerals(text: string): string {
  return text.replace(/[\u0966-\u096F\u0BE6-\u0BEF\u09E6-\u09EF]/g, (ch) => {
    const code = ch.charCodeAt(0);
    if (code >= 0x0966 && code <= 0x096f) return String(code - 0x0966);
    if (code >= 0x0be6 && code <= 0x0bef) return String(code - 0x0be6);
    return String(code - 0x09e6);
  });
}

function tokenToDigit(tok: string): string | null {
  const clean = convertIndicNumerals(tok)
    .toLowerCase()
    .normalize("NFC")
    .replace(/[.,!?।]/g, "");
  if (/^\d$/.test(clean)) return clean;
  return DIGIT_WORDS[clean] ?? null;
}

/** Expands spoken digit runs (including "double five", "triple zero") into digits. */
export function expandSpokenDigitsInText(text: string): string {
  const normalized = convertIndicNumerals(text);
  const tokens = normalized.split(/(\s+)/);
  const out: string[] = [];
  let i = 0;

  while (i < tokens.length) {
    const tok = tokens[i];
    if (/^\s+$/.test(tok)) {
      out.push(tok);
      i++;
      continue;
    }
    const clean = tok.toLowerCase().normalize("NFC").replace(/[.,!?।]/g, "");
    const repeat = REPEAT_WORDS[clean];
    if (repeat && i + 2 < tokens.length && /^\s+$/.test(tokens[i + 1])) {
      const nextDigit = tokenToDigit(tokens[i + 2]);
      if (nextDigit !== null) {
        out.push(nextDigit.repeat(repeat));
        i += 3;
        continue;
      }
    }
    const d = DIGIT_WORDS[clean];
    if (d !== undefined) {
      const prevTok = i >= 2 ? tokens[i - 2] : "";
      const nextTok = i + 2 < tokens.length ? tokens[i + 2] : "";
      const prevIsDigit =
        Boolean(prevTok) &&
        (/^\d+$/.test(prevTok.replace(/[.,!?।]/g, "")) || tokenToDigit(prevTok) !== null);
      const nextIsDigit =
        Boolean(nextTok) &&
        (/^\d+$/.test(nextTok.replace(/[.,!?।]/g, "")) ||
          tokenToDigit(nextTok) !== null ||
          REPEAT_WORDS[nextTok.toLowerCase().normalize("NFC")] !== undefined);
      if (prevIsDigit || nextIsDigit) {
        out.push(d);
        i++;
        continue;
      }
    }
    out.push(tok);
    i++;
  }

  return out
    .join("")
    .replace(/\b(\d)(?:\s+(?=\d\b))+/g, (match) => match.replace(/\s+/g, ""));
}

export function normalizeSpokenDigits(text: string): string {
  return expandSpokenDigitsInText(text).replace(/\D/g, "");
}

export function normalizeSpokenAmount(text: string): number | null {
  const clean = convertIndicNumerals(text)
    .toLowerCase()
    .normalize("NFC")
    .replace(/₹|rs\.?|inr|rupees?|रुपये|रुपए|ரூபாய்|টাকা/gi, " ")
    .replace(/,/g, "")
    .trim();
  if (!clean) return null;

  const words = clean.split(/\s+/);
  let total = 0;
  let current = 0;
  let seenNumber = false;

  for (const rawWord of words) {
    const w = rawWord.replace(/[.,!?।]+$/g, "");
    if (!w) continue;
    if (/^\d+(?:\.\d{1,2})?$/.test(w)) {
      current += parseFloat(w);
      seenNumber = true;
      continue;
    }
    if (DIGIT_WORDS[w] !== undefined) {
      current += parseInt(DIGIT_WORDS[w], 10);
      seenNumber = true;
      continue;
    }
    if (TENS_AND_TEENS[w] !== undefined) {
      current += TENS_AND_TEENS[w];
      seenNumber = true;
      continue;
    }
    if (SCALE_WORDS[w] !== undefined) {
      const scale = SCALE_WORDS[w];
      if (scale === 100) current = (current || 1) * 100;
      else {
        total += (current || 1) * scale;
        current = 0;
      }
      seenNumber = true;
    }
  }

  if (!seenNumber) return null;
  const result = Math.round((total + current) * 100) / 100;
  return result > 0 ? result : null;
}

export function normalizeSpokenUpi(text: string): string {
  const expanded = expandSpokenDigitsInText(text.trim().toLowerCase());
  const withSymbols = expanded
    .replace(/\s+(?:at the rate of|at the rate|attherate|@)\s+/g, "@")
    .replace(/\s+at\s+(?=[a-z0-9])/g, "@")
    .replace(/\s+dot\s+/g, ".")
    .replace(/\s+underscore\s+/g, "_")
    .replace(/\s+(?:dash|hyphen)\s+/g, "-");

  const match = withSymbols.match(
    /([a-z0-9][a-z0-9._\-\s]{0,63})\s*@\s*([a-z0-9\s]{2,25})/i
  );
  if (!match) return "";
  const local = match[1].replace(/\s+/g, "");
  const handle = match[2].replace(/\s+/g, "").replace(/[.,!?]+$/, "");
  return local && handle ? `${local}@${handle}` : "";
}

export function normalizeSpokenPhone(text: string): string {
  let digits = normalizeSpokenDigits(text);
  if (digits.startsWith("91") && digits.length === 12) digits = digits.slice(2);
  else if (digits.startsWith("0") && digits.length === 11) digits = digits.slice(1);
  return digits;
}

export function validatePhone10(raw: string): { ok: boolean; value: string } {
  const digits = normalizeSpokenPhone(raw);
  return { ok: /^[6-9]\d{9}$/.test(digits), value: digits };
}

export function validateUtr(raw: string): { ok: boolean; value: string } {
  const digits = normalizeSpokenDigits(raw);
  if (digits.length === 12) return { ok: true, value: digits };
  const alnum = convertIndicNumerals(raw).replace(/[^a-zA-Z0-9]/g, "");
  if (/^[A-Za-z0-9]{16}$/.test(alnum) && /\d/.test(alnum)) {
    return { ok: true, value: alnum };
  }
  return { ok: false, value: digits || alnum };
}

export function normalizeSpokenText(text: string): string {
  if (!text.trim()) return text;
  let out = expandSpokenDigitsInText(text);

  out = out.replace(
    /\b([a-z][a-z0-9._-]{1,25}(?:\s+\d{1,6})?|\d{2,10})\s+(?:at the rate(?: of)?|at)\s+(ok[a-z]{2,15}|ybl|ibl|axl|paytm|sbi|hdfcbank|icici|upi|apl|fbl|indus|kotak|pnb|boi|barodampay)\b/gi,
    (_m, local: string, handle: string) =>
      `${local.replace(/\s+/g, "").toLowerCase()}@${handle.toLowerCase()}`
  );

  const scalePattern =
    /\b((?:\d+(?:\.\d{1,2})?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|twenty\s+five|thirty|forty|fifty|sixty|seventy|eighty|ninety|ek|do|teen|char|paanch|pach|pachchis|pachis|pachas|sau|பத்து|இருபது|ஐம்பது|দশ|বিশ|পঁচিশ|পঞ্চাশ|पच्चीस|पचास|बीस)\s+(?:thousand|hazar|hazaar|lakh|lac|lakhs|crore|crores|हज़ार|हजार|लाख|करोड़|ஆயிரம்|லட்சம்|கோடி|হাজার|লাখ|লক্ষ|কোটি))\b/gi;

  out = out.replace(scalePattern, (phrase) => {
    const val = normalizeSpokenAmount(phrase);
    return val !== null ? `₹${val}` : phrase;
  });

  return out;
}

export function maskAccountLast4(account: string): string {
  const digits = convertIndicNumerals(account).replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length <= 4) return `XXXX${digits}`;
  return `XXXX${digits.slice(-4)}`;
}

export function formatUtrGrouped(utr: string): string {
  const clean = convertIndicNumerals(utr).replace(/\s+/g, "");
  if (!/^\d{8,16}$/.test(clean)) return clean;
  return clean.replace(/(\d{4})(?=\d)/g, "$1 ").trim();
}

export function formatDigitsForReadback(value: string): string {
  const clean = convertIndicNumerals(value).replace(/\s+/g, "");
  if (/^\d{6,16}$/.test(clean)) {
    return clean.replace(/(\d{4})(?=\d)/g, "$1, ").trim();
  }
  return value;
}

/** Luhn check for 13–19 digit payment card numbers. */
export function isLuhnValidCard(digits: string): boolean {
  const clean = digits.replace(/\D/g, "");
  if (clean.length < 13 || clean.length > 19) return false;
  let sum = 0;
  let alt = false;
  for (let i = clean.length - 1; i >= 0; i--) {
    let n = Number(clean[i]);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

export interface SensitiveCheckResult {
  detected: boolean;
  kind: "otp" | "pin" | "password" | "card" | "cvv" | "pan" | "aadhaar" | null;
  sanitized: string;
}

/**
 * Redacts OTP, PIN, password, CVV, Luhn-valid card numbers (13–19 digits),
 * PAN numbers, and 12-digit numbers ONLY when preceded by "aadhaar" (or translations)
 * so 12-digit UTR numbers are never mistakenly stripped.
 */
export function detectSensitiveCredential(text: string): SensitiveCheckResult {
  let detected = false;
  let kind: SensitiveCheckResult["kind"] = null;
  let sanitized = convertIndicNumerals(text);

  const otpRe = /\b(?:otp|one[- ]time[- ]password)\b[^0-9\n]{0,20}(\d{4,8})\b/gi;
  if (otpRe.test(sanitized)) {
    detected = true;
    kind = "otp";
    sanitized = sanitized.replace(otpRe, "[REDACTED_OTP]");
  }

  const pinRe = /\b(?:atm\s*pin|upi\s*pin|mpin|pin\s*(?:is|was|number|code)?)\b[^0-9\n]{0,15}(\d{4,6})\b/gi;
  if (pinRe.test(sanitized)) {
    detected = true;
    kind = kind ?? "pin";
    sanitized = sanitized.replace(pinRe, "[REDACTED_PIN]");
  }

  const cvvRe = /\b(?:cvv|cvc)\b[^0-9\n]{0,10}(\d{3,4})\b/gi;
  if (cvvRe.test(sanitized)) {
    detected = true;
    kind = kind ?? "cvv";
    sanitized = sanitized.replace(cvvRe, "[REDACTED_CVV]");
  }

  const passRe = /\b(?:password|passcode)\s*(?:is|was|:|=)?\s*([^\s,.;]+)/gi;
  if (passRe.test(sanitized)) {
    detected = true;
    kind = kind ?? "password";
    sanitized = sanitized.replace(passRe, "[REDACTED_PASSWORD]");
  }

  const panRe = /\b[A-Z]{5}\d{4}[A-Z]\b/g;
  if (panRe.test(sanitized)) {
    detected = true;
    kind = kind ?? "pan";
    sanitized = sanitized.replace(panRe, "[REDACTED_PAN]");
  }

  const aadhaarRe =
    /(?:aadha?ar|आधार|আধার|ஆதார்)\s*(?:no\.?|number|card|:|#|-|is)?\s*(\d{4}[\s-]?\d{4}[\s-]?\d{4})/gi;
  if (aadhaarRe.test(sanitized)) {
    detected = true;
    kind = kind ?? "aadhaar";
    sanitized = sanitized.replace(aadhaarRe, "[REDACTED_AADHAAR]");
  }

  // Luhn-valid 13-19 digit card numbers
  sanitized = sanitized.replace(/\b(?:\d[ -]?){13,19}\b/g, (match) => {
    const digits = match.replace(/\D/g, "");
    if (digits.length >= 13 && digits.length <= 19 && isLuhnValidCard(digits)) {
      detected = true;
      kind = kind ?? "card";
      return "[REDACTED_CARD]";
    }
    return match;
  });

  const indicOtpPinRe =
    /(?:ओटीपी|पिन|पासवर्ड|ஓடிபி|பின்|கடவுச்சொல்|ওটিপি|পিন|পাসওয়ার্ড)[^\d\n]{0,15}(\d{4,8})/gi;
  if (indicOtpPinRe.test(sanitized)) {
    detected = true;
    kind = kind ?? "otp";
    sanitized = sanitized.replace(indicOtpPinRe, "[REDACTED_OTP]");
  }

  return { detected, kind, sanitized };
}
