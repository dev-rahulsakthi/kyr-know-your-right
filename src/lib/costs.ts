/**
 * Unit prices for cost-per-conversation estimation.
 * All prices start as null until filled in by hand from provider pricing pages.
 */
export interface CostUnitPrices {
  sarvamSttPerMinute: number | null;
  sarvamTtsPer10kChars: number | null;
  aiInputPer1MTokens: {
    groq: number | null;
    gemini: number | null;
    anthropic: number | null;
  };
  aiOutputPer1MTokens: {
    groq: number | null;
    gemini: number | null;
    anthropic: number | null;
  };
  ecourtsCaseDetailPerCall: number | null;
  ecourtsSearchPerPage: number | null;
  ecourtsSectionPerCall: number | null;
}

export const COST_UNIT_PRICES: CostUnitPrices = {
  // FILL BY HAND from the provider pricing page on <date>
  sarvamSttPerMinute: null,
  // FILL BY HAND from the provider pricing page on <date>
  sarvamTtsPer10kChars: null,
  aiInputPer1MTokens: {
    // FILL BY HAND from the provider pricing page on <date>
    groq: null,
    // FILL BY HAND from the provider pricing page on <date>
    gemini: null,
    // FILL BY HAND from the provider pricing page on <date>
    anthropic: null,
  },
  aiOutputPer1MTokens: {
    // FILL BY HAND from the provider pricing page on <date>
    groq: null,
    // FILL BY HAND from the provider pricing page on <date>
    gemini: null,
    // FILL BY HAND from the provider pricing page on <date>
    anthropic: null,
  },
  // FILL BY HAND from the provider pricing page on <date>
  ecourtsCaseDetailPerCall: null,
  // FILL BY HAND from the provider pricing page on <date>
  ecourtsSearchPerPage: null,
  // FILL BY HAND from the provider pricing page on <date>
  ecourtsSectionPerCall: null,
};

/**
 * Assumptions grounded in server-enforced limits:
 * - MAX_SECTIONS_PER_QUESTION = 3 (src/lib/ecourts.ts / records-detail.ts)
 * - MAX_SEARCH_PAGES = 5 (500 results / 100 per page in src/lib/records-search.ts)
 * - Audio capped at 29 seconds (src/lib/audio-recorder.ts)
 */
export const COST_ASSUMPTIONS = {
  voiceQuestionSeconds: 12,
  replyChars: 650,
  inputTokensPerQuestion: 1200,
  outputTokensPerReply: 300,
  sectionsPerQuestionCap: 3,
  typicalSearchPages: 2,
} as const;
