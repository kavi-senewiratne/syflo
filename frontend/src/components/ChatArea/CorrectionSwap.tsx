/**
 * CorrectionSwap.tsx
 *
 * The typed question becomes the corrected one (ADR-0019) with the theme's
 * gesture — see correctionSwap.ts for the table and index.css ("Motion
 * vocabulary", `.syflo-corr-*`) for the keyframes. Two layers share one grid
 * cell: the typed text (old) and the corrected text (new); the container's
 * height glides from one to the other, the layers only change opacity,
 * translate and filter. Matrix is the exception: it never shows the old
 * layer, the changed words start as typed and decode letter by letter.
 * Mushroom and Hyrule mark the changed words too (word wash after the pop,
 * rune glow, 2026-12-06/08): each changed word is a span with its stagger
 * index `--i` (Mushroom lights them all at once, like Simply Blue).
 * A question with a formula keeps MathText and skips the word cue — the
 * tokens are plain text, and a `$x$` that renders only after the swap
 * would flicker.
 *
 * `useCorrectionSwap` decides whether a bubble plays at all: only once per
 * message (a chat re-opened later renders the corrected text plainly), never
 * under prefers-reduced-motion, and only when the stream pinned the typed
 * wording on the persisted message (`correctionFrom`).
 *
 * `CorrectionTail` is the row under the bubble while the swap plays: the busy
 * ring and the card share ONE grid cell, and the cell's height glides from
 * the ring's row to the card's (2026-12-08). Before, the card mounted at full
 * height (invisible) the moment the swap started, and the ring's row was
 * unmounted 280 ms later: in a long chat the view sits at the bottom, so the
 * question jumped 79 px up (the column re-anchors the new question) and
 * 28 px back down — measured in Simply Blue, "diese Schiebung ist nicht
 * glatt". Now nothing under the bubble changes size in a step; the row only
 * grows, and growth below the fold never moves the view.
 */

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { MathText } from '../MathText';
import { prefersReducedMotion } from '../../jumpThread';
import type { Message } from '../../types';
import {
  DECODE_STEP_MS,
  SWAP_CARD_DELAY_MS,
  WORD_CUE_MAX_STAGGER,
  currentTheme,
  decodeFrame,
  decodeFrames,
  diffWords,
  hasWordCue,
  swapDurationMs,
  swapVariantForTheme,
  type SwapVariant,
} from './correctionSwap';

// Messages whose swap already played in this session: a remount (chat
// switch and back, list re-key) must not replay it.
const played = new Set<string>();

/** Test hook: forget every played swap. */
export function resetPlayedSwaps(): void {
  played.clear();
}

export type SwapPhase = 'busy' | 'card' | 'done';

export interface CorrectionSwapState {
  variant: SwapVariant;
  from: string;
  // 'busy': the ring is still fading; 'card': the card glides in; 'done'
  // after the gesture, when the plain bubble renders again.
  phase: SwapPhase;
  // The gesture has started (second frame after mount): the bubble's host
  // class switches to its "go" state.
  go: boolean;
  setGo: () => void;
  finish: () => void;
}

export function useCorrectionSwap(message: Message): CorrectionSwapState | null {
  const [state, setState] = useState<{ variant: SwapVariant; from: string; phase: SwapPhase; go: boolean } | null>(() => {
    const from = message.correctionFrom;
    if (message.role !== 'user' || !from || played.has(message.id) || prefersReducedMotion()) return null;
    played.add(message.id);
    return { variant: swapVariantForTheme(currentTheme()), from, phase: 'busy', go: false };
  });

  useEffect(() => {
    if (!state || state.phase === 'done') return;
    const toCard = window.setTimeout(() => setState(s => (s && s.phase === 'busy' ? { ...s, phase: 'card' } : s)), SWAP_CARD_DELAY_MS);
    // Upper bound; the decode reports its own end through `finish`.
    const toDone = window.setTimeout(
      () => setState(s => (s ? { ...s, phase: 'done' } : s)),
      swapDurationMs(state.variant, state.from, message.content),
    );
    return () => {
      window.clearTimeout(toCard);
      window.clearTimeout(toDone);
    };
    // Re-arm only when the swap starts; phase changes keep the timers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.variant, state?.from]);

  if (!state || state.phase === 'done') return null;
  return {
    ...state,
    setGo: () => setState(s => (s && !s.go ? { ...s, go: true } : s)),
    finish: () => setState(s => (s ? { ...s, phase: 'done' } : s)),
  };
}

interface Props {
  from: string;
  to: string;
  variant: SwapVariant;
  onGo: () => void;
  onDone: () => void;
}

export function CorrectionSwap({ from, to, variant, onGo, onDone }: Props) {
  const swapRef = useRef<HTMLDivElement>(null);
  const oldRef = useRef<HTMLParagraphElement>(null);
  const newRef = useRef<HTMLParagraphElement>(null);
  const [go, setGo] = useState(false);
  const tokens = hasWordCue(variant) && (variant === 'decode' || !/\$/.test(to)) ? diffWords(from, to) : null;
  let cueIndex = -1;

  // Height: start at the typed text's height, glide to the corrected one on
  // the next frame (the transition needs a painted start value).
  useLayoutEffect(() => {
    const swap = swapRef.current;
    const oldEl = oldRef.current;
    const newEl = newRef.current;
    if (!swap || !oldEl || !newEl) return;
    swap.style.height = `${(variant === 'decode' ? newEl : oldEl).offsetHeight}px`;
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        swap.style.height = `${newEl.offsetHeight}px`;
        setGo(true);
        onGo();
      });
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
    // Mount-only: the pair (from, to) never changes while a swap plays.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Matrix: the changed words flicker through glyphs and settle from the
  // left, one letter a frame; the swap is done when the last word settled.
  useEffect(() => {
    if (!go || variant !== 'decode' || !newRef.current) return;
    const spans = Array.from(newRef.current.querySelectorAll<HTMLElement>('[data-diff]'));
    if (spans.length === 0) {
      onDone();
      return;
    }
    let frame = 0;
    const total = Math.max(...spans.map(s => decodeFrames((s.dataset.diff ?? '').length)));
    const timer = window.setInterval(() => {
      frame++;
      for (const s of spans) {
        const final = s.dataset.diff ?? '';
        s.textContent = decodeFrame(final, frame);
        if (frame >= decodeFrames(final.length)) s.classList.remove('syflo-corr-glyphs');
      }
      if (frame >= total) {
        window.clearInterval(timer);
        onDone();
      }
    }, DECODE_STEP_MS);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [go]);

  return (
    <div
      ref={swapRef}
      className={`syflo-corr-swap syflo-corr-${variant}${go ? ' is-go' : ''}`}
      data-testid="correction-swap"
      data-variant={variant}
    >
      <p ref={oldRef} className="syflo-corr-old whitespace-pre-wrap break-words" aria-hidden>
        <MathText text={from} />
      </p>
      <p ref={newRef} className="syflo-corr-new whitespace-pre-wrap break-words">
        {tokens
          ? tokens.map((t, i) => (
              <span key={i}>
                {i > 0 ? ' ' : ''}
                {t.same ? (
                  t.word
                ) : variant === 'decode' ? (
                  // Starts as the final word; the decode effect overwrites the
                  // text from frame 1, so no typed word is ever laid out here
                  // (a different width would reflow the line).
                  <span data-diff={t.word} className="syflo-corr-glyphs">
                    {decodeFrame(t.word, 0)}
                  </span>
                ) : (
                  <span
                    data-diff={t.word}
                    className="syflo-corr-word"
                    style={{ '--i': Math.min(++cueIndex, WORD_CUE_MAX_STAGGER) } as React.CSSProperties}
                  >
                    {t.word}
                  </span>
                )}
              </span>
            ))
          : <MathText text={to} />}
      </p>
    </div>
  );
}

interface TailProps {
  // 'card' phase: the ring has faded, the cell grows to the card.
  grow: boolean;
  busy: ReactNode;
  card: ReactNode;
}

/**
 * The ring's row and the card in one grid cell under the bubble; the cell's
 * height is set explicitly (the ring's row on mount, the card's once `grow`)
 * so the CSS transition can glide between the two. Without a card (nothing to
 * learn) the cell closes to 0 and pulls in the column gap, so the unmount
 * afterwards changes nothing.
 */
export function CorrectionTail({ grow, busy, card }: TailProps) {
  const ref = useRef<HTMLDivElement>(null);
  const hasCard = card !== null && card !== undefined && card !== false;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const target = grow ? (hasCard ? el.lastElementChild : null) : el.firstElementChild;
    el.style.height = `${(target as HTMLElement | null)?.offsetHeight ?? 0}px`;
  }, [grow, hasCard]);
  return (
    <div
      ref={ref}
      className={`syflo-corr-tail w-full${grow && !hasCard ? ' is-empty' : ''}`}
      data-testid="correction-tail"
      data-grow={grow ? 'true' : undefined}
    >
      {busy}
      {card}
    </div>
  );
}
