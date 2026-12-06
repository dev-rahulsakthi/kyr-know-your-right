export interface DropdownOption {
  value: string;
  label: string;
  group?: string;
  disabled?: boolean;
  hint?: string;
}

export interface RankedOptionMatch<T extends DropdownOption = DropdownOption> {
  option: T;
  rank: 0 | 1 | 2 | 3;
  matchStart: number;
  matchEnd: number;
}

/**
 * Normalizes text for case-insensitive, Latin-diacritic-insensitive,
 * and Indic-friendly (NFC + zero-width joiner stripped) search.
 */
export function normalizeSearchText(input: string): string {
  return (input || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .replace(/[\u200c\u200d\ufeff]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

function findRawHighlightRange(
  rawLabel: string,
  normQuery: string
): { start: number; end: number } {
  if (!normQuery) return { start: -1, end: -1 };
  const rawLower = rawLabel.toLowerCase();
  const idx = rawLower.indexOf(normQuery);
  if (idx >= 0) {
    return { start: idx, end: idx + normQuery.length };
  }
  // Fallback when diacritics or ZWJ shifted character offsets
  const normLabel = normalizeSearchText(rawLabel);
  const normIdx = normLabel.indexOf(normQuery);
  if (normIdx < 0) return { start: -1, end: -1 };
  return {
    start: Math.min(normIdx, rawLabel.length),
    end: Math.min(normIdx + normQuery.length, rawLabel.length),
  };
}

/**
 * Filters and ranks options in strict order:
 * 0 = exact match, 1 = starts-with, 2 = word-starts-with, 3 = contains.
 * Empty/whitespace query returns all options in original order.
 */
export function filterAndRankOptions<T extends DropdownOption>(
  options: readonly T[],
  rawQuery: string
): RankedOptionMatch<T>[] {
  const query = normalizeSearchText(rawQuery);
  if (!query) {
    return options.map((option) => ({
      option,
      rank: 0,
      matchStart: -1,
      matchEnd: -1,
    }));
  }

  const buckets: [
    RankedOptionMatch<T>[],
    RankedOptionMatch<T>[],
    RankedOptionMatch<T>[],
    RankedOptionMatch<T>[]
  ] = [[], [], [], []];

  for (const option of options) {
    const normLabel = normalizeSearchText(option.label);
    let rank: 0 | 1 | 2 | 3 | null = null;

    if (normLabel === query) {
      rank = 0;
    } else if (normLabel.startsWith(query)) {
      rank = 1;
    } else {
      const words = normLabel.split(/[\s\-/(),.]+/);
      if (words.some((w) => w.startsWith(query))) {
        rank = 2;
      } else if (normLabel.includes(query)) {
        rank = 3;
      }
    }

    if (rank !== null) {
      const { start, end } = findRawHighlightRange(option.label, query);
      buckets[rank].push({
        option,
        rank,
        matchStart: start,
        matchEnd: end,
      });
    }
  }

  return [...buckets[0], ...buckets[1], ...buckets[2], ...buckets[3]];
}
