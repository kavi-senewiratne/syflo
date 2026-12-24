/**
 * correctionSwap.ts
 *
 * The moment the corrected question replaces the typed one (ADR-0019, the
 * `started` event): the bubble's text swaps with the THEME's own gesture
 * (design/mockup-correction-transition.html §02, decided 2026-12-05):
 *
 *   Simply Blue  → glow    a crossfade; then each changed word carries a light
 *                          tint that fades over one beat
 *   Ink Blue     → settle  the old text lifts and blurs, the new one settles
 *   Mushroom     → hop     squash & stretch: duck, spring 14 px up, land squashed;
 *                          then each changed word carries the same light tint
 *                          as Simply Blue (2026-12-08)
 *   Hyrule       → sheen   a light glint sweeps the bubble, the text swaps under it;
 *                          then each changed word glows gold and settles
 *   Matrix       → decode  the changed words run through code glyphs and settle
 *
 * This module holds the pure parts — which gesture a theme gets, the word
 * diff the decode needs, one decode frame — and the transient `correctionFrom`
 * field the stream handler pins on the persisted question. The CSS lives in
 * index.css ("Motion vocabulary"); the component in MessageBubble.tsx.
 *
 * 2026-12-06: the 6-px hop and the plain crossfade went unnoticed in a real
 * chat ("mehr cartoony", "man merkt den Übergang nicht so viel"); the user
 * chose mockup §03 M1 (squash & stretch) for Mushroom and §04 S3 (pulse)
 * for Simply Blue. `fade` stays as the fallback for an unknown theme.
 * The pulse (brightness + ring) was not seen in the bubble either ("keine
 * Markierung in der Blase"); the user went to §04 S1: the changed words
 * glow (`glow`) — the text itself marks the swap, as in Matrix.
 * Later that day: "like Simply Blue and Matrix, the TEXT should end the
 * swap" — mockup §05 MT1 (coin pop) and HT2 (rune glow) add a staggered cue
 * on the changed words to hop and sheen (`WORD_CUE`, `swapDurationMs`);
 * the coin pop then gave way to MT3 (wiggle in gold, "ich glaube, das ist besser").
 * 2026-12-08: neither the wiggle nor the four §06 ideas convinced; the user
 * settled it: "the pop so it looks like Mario, but in the bubble the same
 * transition as Simply Blue" — hop keeps squash & stretch and takes the glow's
 * word wash (all changed words at once, from the landing).
 */

import type { ThemeId } from '../../theme';
import type { Message } from '../../types';

export type SwapVariant = 'fade' | 'glow' | 'settle' | 'hop' | 'sheen' | 'decode';

export function swapVariantForTheme(theme: string | undefined): SwapVariant {
  switch (theme as ThemeId | undefined) {
    case 'mushroom-kingdom': return 'hop';
    case 'hyrule': return 'sheen';
    case 'matrix': return 'decode';
    case 'ink-blue': return 'settle';
    case 'professional': return 'glow';
    default: return 'fade';
  }
}

/** The theme the document currently wears; `professional` outside a browser. */
export function currentTheme(): string {
  return (typeof document !== 'undefined' && document.documentElement.dataset.theme) || 'professional';
}

/**
 * How long the whole swap takes, after which the plain bubble renders again.
 * The text itself settles within ~300 ms in every variant; hop and sheen
 * carry their bubble gesture a little longer. Decode ends on its own clock
 * (see `decodeFrames`), these are upper bounds the cleanup timer uses.
 */
export const SWAP_MS: Record<SwapVariant, number> = {
  fade: 320,
  glow: 320,
  settle: 360,
  hop: 660,
  sheen: 740,
  decode: 1200,
};

/**
 * The word cue after the bubble gesture (glow, hop, sheen): the changed words run
 * one after another, `--i` apart (glow and hop light them all at once); late words share the last slot so a long
 * correction never drags on (WORD_CUE_MAX_STAGGER).
 */
export const WORD_CUE: Partial<Record<SwapVariant, { delayMs: number; stepMs: number; durationMs: number }>> = {
  glow: { delayMs: 200, stepMs: 0, durationMs: 1350 },
  hop: { delayMs: 300, stepMs: 0, durationMs: 1350 },
  sheen: { delayMs: 420, stepMs: 90, durationMs: 1100 },
};
export const WORD_CUE_MAX_STAGGER = 12;

/** Whether a variant marks the changed words (needs the word diff). */
export function hasWordCue(variant: SwapVariant): boolean {
  return variant === 'decode' || Boolean(WORD_CUE[variant]);
}

/** Upper bound for the whole swap: the gesture plus the last word's cue. */
export function swapDurationMs(variant: SwapVariant, from: string, to: string): number {
  const cue = WORD_CUE[variant];
  if (!cue) return SWAP_MS[variant];
  const changed = diffWords(from, to).filter(t => !t.same).length;
  if (changed === 0) return SWAP_MS[variant];
  const last = Math.min(changed - 1, WORD_CUE_MAX_STAGGER);
  return Math.max(SWAP_MS[variant], cue.delayMs + last * cue.stepMs + cue.durationMs + 40);
}

/** The busy ring fades for this long, then the card glides in. */
export const SWAP_CARD_DELAY_MS = 280;

export interface DiffToken {
  word: string;
  same: boolean;
}

/**
 * Word-level diff: the words of `to` marked as kept or changed against `from`
 * (longest common subsequence). Only what the decode needs — the words the
 * correction touched — nothing about deletions.
 */
export function diffWords(from: string, to: string): DiffToken[] {
  const A = from.split(' ');
  const B = to.split(' ');
  const dp: number[][] = Array.from({ length: A.length + 1 }, () => new Array<number>(B.length + 1).fill(0));
  for (let i = A.length - 1; i >= 0; i--) {
    for (let j = B.length - 1; j >= 0; j--) {
      dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out: DiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < A.length && j < B.length) {
    if (A[i] === B[j]) {
      out.push({ word: B[j], same: true });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      i++;
    } else {
      out.push({ word: B[j], same: false });
      j++;
    }
  }
  while (j < B.length) out.push({ word: B[j++], same: false });
  return out;
}

// ASCII only: one cell per glyph in Matrix's mono face, so a line never
// reflows while it decodes (half-width katakana did, in the mockup).
export const DECODE_GLYPHS = '0123456789ABCDEFXYZ<>/\\|=+*#%&;:';
export const DECODE_STEP_MS = 45;
// Frames a word flickers before its first letter settles.
export const DECODE_LEAD = 4;

/**
 * One frame of the decode: the first `frame - lead` letters are final, the
 * rest are random glyphs (spaces stay spaces). `random` is injectable so a
 * test can pin the glyphs.
 */
export function decodeFrame(final: string, frame: number, random: () => number = Math.random): string {
  const settled = Math.max(0, frame - DECODE_LEAD);
  if (settled >= final.length) return final;
  const tail = [...final.slice(settled)]
    .map(c => (c === ' ' ? ' ' : DECODE_GLYPHS[Math.floor(random() * DECODE_GLYPHS.length)]))
    .join('');
  return final.slice(0, settled) + tail;
}

/** Frames until a word of `length` letters is fully settled. */
export function decodeFrames(length: number): number {
  return length + DECODE_LEAD;
}

/**
 * The persisted question as the stream hands it over, with the typed wording
 * pinned on it when the correction changed the text — the bubble plays the
 * swap from that. Nothing is pinned when the text is unchanged (no card, no
 * swap) or when the message was not on screen before.
 */
export function withCorrectionFrom(previous: Message | undefined, persisted: Message): Message {
  if (!previous || !persisted.correction) return persisted;
  if (previous.content === persisted.content) return persisted;
  return { ...persisted, correctionFrom: previous.content };
}
