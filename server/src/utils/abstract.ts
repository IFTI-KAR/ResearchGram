/** OpenAlex returns abstracts as { word: [positions...] }. */
export type InvertedIndex = Record<string, number[]>;

const MAX_POSITION = 50_000; // guard against malicious/garbage sparse arrays

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
};

/** Strip markup (incl. JATS tags), decode common entities and collapse whitespace. */
export function cleanText(input: string): string {
  return input
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/g, (m) => ENTITIES[m] ?? m)
    .replace(/\s+/g, ' ')
    .trim();
}

/** Remove a leading "Abstract" label that some publishers include in the text. */
export function stripAbstractLabel(text: string): string {
  const stripped = text.replace(/^abstract\b[\s:.\-–—]*/i, '');
  return stripped.length > 0 ? stripped : text;
}

export function cleanAbstract(text: string): string {
  return stripAbstractLabel(cleanText(text));
}

/**
 * Rebuild plain text from an OpenAlex `abstract_inverted_index`.
 * Missing / empty / malformed input yields an empty string.
 */
export function reconstructAbstract(index: InvertedIndex | null | undefined): string {
  if (!index || typeof index !== 'object') return '';
  const slots: (string | undefined)[] = [];
  for (const [word, positions] of Object.entries(index)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      if (Number.isInteger(pos) && pos >= 0 && pos < MAX_POSITION) slots[pos] = word;
    }
  }
  // `filter` skips holes in sparse arrays, so gaps never produce "undefined"
  const words = slots.filter((w): w is string => typeof w === 'string');
  return cleanAbstract(words.join(' '));
}
