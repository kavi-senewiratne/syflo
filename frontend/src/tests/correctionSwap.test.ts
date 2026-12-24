/**
 * correctionSwap.test.ts — the pure parts of the question swap (ADR-0019,
 * mockup-correction-transition §02): which gesture a theme gets, the word
 * diff the Matrix decode runs on, one decode frame, and the transient
 * `correctionFrom` the stream pins on the persisted question.
 */

import { describe, expect, it } from 'vitest';
import {
  DECODE_LEAD,
  SWAP_MS,
  WORD_CUE,
  WORD_CUE_MAX_STAGGER,
  decodeFrame,
  decodeFrames,
  diffWords,
  swapDurationMs,
  swapVariantForTheme,
  withCorrectionFrom,
} from '../components/ChatArea/correctionSwap';
import type { Message } from '../types';

describe('swapVariantForTheme', () => {
  it('maps every theme to its gesture, unknown and missing to the plain fade', () => {
    expect(swapVariantForTheme('professional')).toBe('glow');
    expect(swapVariantForTheme('ink-blue')).toBe('settle');
    expect(swapVariantForTheme('mushroom-kingdom')).toBe('hop');
    expect(swapVariantForTheme('hyrule')).toBe('sheen');
    expect(swapVariantForTheme('matrix')).toBe('decode');
    expect(swapVariantForTheme(undefined)).toBe('fade');
    expect(swapVariantForTheme('something-else')).toBe('fade');
  });
});

describe('diffWords', () => {
  it('marks the words the correction touched and keeps the rest', () => {
    const tokens = diffWords('erklären kann: Teilmenge heißt, dass', 'erklären soll: Teilmenge bedeutet, dass');
    expect(tokens.map(t => t.word).join(' ')).toBe('erklären soll: Teilmenge bedeutet, dass');
    expect(tokens.filter(t => !t.same).map(t => t.word)).toEqual(['soll:', 'bedeutet,']);
  });

  it('marks nothing when the texts are equal and everything when nothing matches', () => {
    expect(diffWords('a b c', 'a b c').every(t => t.same)).toBe(true);
    expect(diffWords('x y', 'a b').every(t => !t.same)).toBe(true);
  });

  it('keeps inserted words as changed, in order', () => {
    const tokens = diffWords('zu der Hauptmenge', 'es sich um zur Hauptmenge');
    expect(tokens.map(t => `${t.same ? '' : '*'}${t.word}`)).toEqual(['*es', '*sich', '*um', '*zur', 'Hauptmenge']);
  });
});

describe('swapDurationMs', () => {
  it('is the gesture alone without a word cue or without changed words', () => {
    expect(swapDurationMs('settle', 'a b', 'a c')).toBe(SWAP_MS.settle);
    expect(swapDurationMs('hop', 'a b', 'a b')).toBe(SWAP_MS.hop);
  });

  it('waits for the last changed word, with late words sharing one slot', () => {
    const sheen = WORD_CUE.sheen!;
    expect(swapDurationMs('sheen', 'a b c', 'a x y')).toBe(sheen.delayMs + sheen.stepMs + sheen.durationMs + 40);
    const many = Array.from({ length: 40 }, (_, i) => `w${i}`).join(' ');
    expect(swapDurationMs('sheen', 'nothing alike', many)).toBe(sheen.delayMs + WORD_CUE_MAX_STAGGER * sheen.stepMs + sheen.durationMs + 40);
    expect(swapDurationMs('sheen', 'a', 'b')).toBe(sheen.delayMs + sheen.durationMs + 40);
    // glow and hop light every changed word at once: no stagger, however many words
    const glow = WORD_CUE.glow!;
    expect(swapDurationMs('glow', 'nothing alike', many)).toBe(glow.delayMs + glow.durationMs + 40);
    const hop = WORD_CUE.hop!;
    expect(hop.stepMs).toBe(0);
    expect(swapDurationMs('hop', 'nothing alike', many)).toBe(hop.delayMs + hop.durationMs + 40);
    // the pop lands before the wash, so the hop never ends inside its gesture
    expect(swapDurationMs('hop', 'a', 'b')).toBeGreaterThan(SWAP_MS.hop);
  });
});

describe('decodeFrame', () => {
  const zero = () => 0; // always the first glyph

  it('flickers every letter for the lead, then settles from the left', () => {
    expect(decodeFrame('soll:', 0, zero)).toBe('00000');
    expect(decodeFrame('soll:', DECODE_LEAD, zero)).toBe('00000');
    expect(decodeFrame('soll:', DECODE_LEAD + 2, zero)).toBe('so000');
    expect(decodeFrame('soll:', decodeFrames('soll:'.length), zero)).toBe('soll:');
  });

  it('keeps spaces as spaces and never runs past the final text', () => {
    expect(decodeFrame('a b', 0, zero)).toBe('0 0');
    expect(decodeFrame('ab', 99, zero)).toBe('ab');
  });
});

describe('withCorrectionFrom', () => {
  const persisted = (extra: Partial<Message> = {}): Message => ({
    id: 'u1',
    chat_id: 'c1',
    role: 'user',
    content: 'Was heißt Teilmenge?',
    created_at: '2026-12-05T00:00:00.000Z',
    correction: { original: 'Was heisst Teilmenge?', note: null, words: [] },
    ...extra,
  });

  it('pins the typed wording when the correction changed the text', () => {
    const prev = { ...persisted(), id: 'temp', content: 'Was heisst Teilmenge?', correction: undefined };
    expect(withCorrectionFrom(prev, persisted()).correctionFrom).toBe('Was heisst Teilmenge?');
  });

  it('pins nothing when the text is unchanged, uncorrected, or was not on screen', () => {
    const same = { ...persisted(), id: 'temp' };
    expect(withCorrectionFrom(same, persisted()).correctionFrom).toBeUndefined();
    const prev = { ...persisted(), id: 'temp', content: 'anders' };
    expect(withCorrectionFrom(prev, persisted({ correction: null })).correctionFrom).toBeUndefined();
    expect(withCorrectionFrom(undefined, persisted()).correctionFrom).toBeUndefined();
  });
});
