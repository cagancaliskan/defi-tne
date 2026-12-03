/* The one sentence counter (Wave 2 closing gate, 25 Sep 2026; moved here at W7-L1, 26 Sep 2026, so
   two test files share it without one importing the other's suite).

   A sentence ends at `.`, `!`, `?` or `…` followed by a space, or at a line break; a
   `{placeholder}` counts as one word, and so does a rich-text tag (`<cap></cap>` renders one
   number). Used by w2-sentence-length.test.ts (the Wave 2 scopes) and customer-sentences.test.ts
   (every customer namespace). */

export function sentences(value: string): string[] {
  return value
    .replace(/<(\w+)>[^<]*<\/\1>/g, ' W ')
    .replace(/\{[^{}]*\}/g, ' W ')
    .split(/(?<=[.!?…])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

export const wordCount = (sentence: string): number => sentence.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length
