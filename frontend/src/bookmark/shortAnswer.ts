/**
 * bookmark/shortAnswer.ts
 *
 * "Show answer" on the bookmark card shows an EXCERPT of the answer back
 * then, not the whole thing (user, 2026-12-11: a full answer with headings
 * ran past the card's bottom and could not be scrolled). Markdown headings
 * and list markers are dropped (the card renders inline markdown only), the
 * text is cut at the last sentence end before the limit, else at a word.
 */

export const SHORT_ANSWER_CHARS = 360;
const MIN_SENTENCE_CUT = 180;

export function shortAnswer(text: string, max: number = SHORT_ANSWER_CHARS): string {
  const plain = text
    // Heading LINES go entirely: "### 1. Safety vs. stability" is a label,
    // not a sentence of the answer.
    .replace(/^\s{0,3}#{1,6}\s+.*$/gm, '')
    .replace(/^\s*(?:[-*+]|\d+[.)])\s+/gm, '')
    .replace(/\s+/g, ' ')
    // A heading that reached us already flattened ("Methoden: ### 1. …",
    // the backend clips whitespace) is no line any more: its marker goes,
    // so the cut below can never end in a bare "###…" (user, 2026-12-17).
    .replace(/(^|\s)#{1,6}(?=\s|$)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  if (plain.length <= max) return plain;
  const head = plain.slice(0, max);
  const sentenceEnd = Math.max(head.lastIndexOf('. '), head.lastIndexOf('! '), head.lastIndexOf('? '));
  if (sentenceEnd >= MIN_SENTENCE_CUT) return head.slice(0, sentenceEnd + 1);
  const word = head.lastIndexOf(' ');
  return `${head.slice(0, word > 0 ? word : max).trimEnd()}…`;
}
