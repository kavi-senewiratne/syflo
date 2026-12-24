/**
 * MessageBubble.correctionSwap.test.tsx
 *
 * The corrected question replacing the typed one plays the THEME's gesture
 * once (design/mockup-correction-transition.html §02, decided 2026-12-05):
 * two layers in the bubble, the host class on the bubble, the ring fading
 * for one beat, the card gliding in after it — and then the plain bubble.
 * Matrix decodes the changed words letter by letter instead; glow, hop and
 * sheen mark the changed words with a cue of their own (§05).
 */

import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MessageBubble } from '../components/ChatArea/MessageBubble';
import { resetPlayedSwaps } from '../components/ChatArea/CorrectionSwap';
import { DECODE_STEP_MS, SWAP_CARD_DELAY_MS, decodeFrames, swapDurationMs } from '../components/ChatArea/correctionSwap';
import type { Message } from '../types';

const TYPED = 'Was heisst Teilmenge in eigene Worte?';
const FIXED = 'Was heißt Teilmenge in eigenen Worten?';

function question(extra: Partial<Message> = {}): Message {
  return {
    id: 'u1',
    chat_id: 'c1',
    role: 'user',
    content: FIXED,
    created_at: new Date().toISOString(),
    correction: { original: TYPED, note: 'Dativ nach „in“.', words: [] },
    correctionFrom: TYPED,
    ...extra,
  };
}

function bubble() {
  // While the swap plays the corrected text may be split into word spans;
  // afterwards it is one plain paragraph again.
  const el = screen.queryByTestId('correction-swap') ?? screen.getByText(FIXED, { selector: 'p' });
  return el.closest('.select-text') as HTMLElement;
}

describe('MessageBubble – the question swap per theme', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetPlayedSwaps();
    // jsdom paints nothing: run animation frames on the fake clock.
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => window.setTimeout(() => cb(0), 16));
    vi.stubGlobal('cancelAnimationFrame', (id: number) => window.clearTimeout(id));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    delete document.documentElement.dataset.theme;
  });

  it.each([
    ['professional', 'glow'],
    ['ink-blue', 'settle'],
    ['mushroom-kingdom', 'hop'],
    ['hyrule', 'sheen'],
  ])('%s plays the %s gesture, then settles on the plain bubble', (theme, variant) => {
    document.documentElement.dataset.theme = theme;
    render(<MessageBubble message={question()} onWordRightClick={vi.fn()} />);

    const swap = screen.getByTestId('correction-swap');
    expect(swap).toHaveAttribute('data-variant', variant);
    expect(swap.className).not.toContain('is-go');
    // Both layers: the typed text (hidden from readers) and the corrected one.
    expect(swap.querySelector('.syflo-corr-old')).toHaveTextContent(TYPED);
    expect(swap.querySelector('.syflo-corr-new')).toHaveTextContent(FIXED);
    expect(bubble().className).toContain(`syflo-corr-host-${variant}`);

    // Second frame: go.
    act(() => { vi.advanceTimersByTime(40); });
    expect(screen.getByTestId('correction-swap').className).toContain('is-go');
    expect(bubble().className).toContain('is-go');

    // The ring fades for one beat, then the row grows into the card: ring and
    // card share one cell (CorrectionTail) until the swap is done, so the row
    // under the bubble never changes size in a step (2026-12-08).
    const tail = screen.getByTestId('correction-tail');
    expect(tail).not.toHaveAttribute('data-grow');
    expect(tail.contains(screen.getByTestId('correction-busy-row'))).toBe(true);
    expect(tail.contains(screen.getByTestId('correction-card'))).toBe(true);
    expect(screen.getByTestId('correction-busy-row').className).toContain('syflo-corr-busy-gone');
    expect(screen.getByTestId('correction-busy')).not.toHaveAttribute('aria-busy');
    const card = screen.getByTestId('correction-card');
    expect(card.className).toContain('syflo-content-in');
    expect(card.style.animationDelay).toBe(`${SWAP_CARD_DELAY_MS}ms`);
    act(() => { vi.advanceTimersByTime(SWAP_CARD_DELAY_MS); });
    expect(screen.getByTestId('correction-tail')).toHaveAttribute('data-grow', 'true');
    expect(screen.getByTestId('correction-tail').className).not.toContain('is-empty');
    expect(screen.getByTestId('correction-busy-row')).toBeInTheDocument();

    // After the gesture: the plain bubble, corrected text only, no host class.
    act(() => { vi.advanceTimersByTime(swapDurationMs(variant as 'fade', TYPED, FIXED)); });
    expect(screen.queryByTestId('correction-swap')).not.toBeInTheDocument();
    expect(screen.getByText(FIXED)).toBeInTheDocument();
    expect(screen.queryByText(TYPED)).not.toBeInTheDocument();
    expect(bubble().className).not.toContain('syflo-corr-host');
    expect(screen.getByTestId('correction-card').className).not.toContain('syflo-content-in');
    expect(screen.queryByTestId('correction-tail')).not.toBeInTheDocument();
    expect(screen.queryByTestId('correction-busy-row')).not.toBeInTheDocument();
  });

  it('without a card the row under the bubble closes (is-empty) instead of vanishing in a step', () => {
    document.documentElement.dataset.theme = 'professional';
    render(<MessageBubble message={question({ correction: { original: TYPED, note: '', words: [] } })} onWordRightClick={vi.fn()} />);
    act(() => { vi.advanceTimersByTime(40); });
    expect(screen.queryByTestId('correction-card')).not.toBeInTheDocument();
    expect(screen.getByTestId('correction-tail').className).not.toContain('is-empty');
    act(() => { vi.advanceTimersByTime(SWAP_CARD_DELAY_MS); });
    expect(screen.getByTestId('correction-tail').className).toContain('is-empty');
    act(() => { vi.advanceTimersByTime(swapDurationMs('glow', TYPED, FIXED)); });
    expect(screen.queryByTestId('correction-tail')).not.toBeInTheDocument();
  });

  it.each([['professional', 'glow'], ['mushroom-kingdom', 'hop'], ['hyrule', 'sheen']])(
    '%s marks the changed words for the %s word cue, staggered by --i; a formula keeps MathText',
    (theme, variant) => {
      document.documentElement.dataset.theme = theme;
      const { unmount } = render(<MessageBubble message={question()} onWordRightClick={vi.fn()} />);
      const words = Array.from(screen.getByTestId('correction-swap').querySelectorAll<HTMLElement>('.syflo-corr-word'));
      expect(words.map(w => w.textContent)).toEqual(['heißt', 'eigenen', 'Worten?']);
      expect(words.map(w => w.style.getPropertyValue('--i'))).toEqual(['0', '1', '2']);
      expect(screen.getByTestId('correction-swap').className).toContain(`syflo-corr-${variant}`);
      unmount();

      render(<MessageBubble message={question({ id: 'u-math', content: `${FIXED} $x$`, correctionFrom: `${TYPED} $x$` })} onWordRightClick={vi.fn()} />);
      expect(screen.getByTestId('correction-swap').querySelectorAll('.syflo-corr-word')).toHaveLength(0);
    },
  );

  it('matrix decodes only the changed words and ends when the last one settled', () => {
    document.documentElement.dataset.theme = 'matrix';
    render(<MessageBubble message={question()} onWordRightClick={vi.fn()} />);

    const swap = screen.getByTestId('correction-swap');
    expect(swap).toHaveAttribute('data-variant', 'decode');
    const changed = Array.from(swap.querySelectorAll<HTMLElement>('[data-diff]')).map(s => s.dataset.diff);
    expect(changed).toEqual(['heißt', 'eigenen', 'Worten?']);

    act(() => { vi.advanceTimersByTime(40); }); // go
    const longest = Math.max(...changed.map(w => decodeFrames(w!.length)));
    act(() => { vi.advanceTimersByTime(DECODE_STEP_MS * 2); });
    // Mid-decode: still glyphs, still the swap.
    expect(screen.getByTestId('correction-swap')).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(DECODE_STEP_MS * longest); });
    // The decode finished on its own clock, well before the upper bound.
    expect(screen.queryByTestId('correction-swap')).not.toBeInTheDocument();
    expect(screen.getByText(FIXED)).toBeInTheDocument();
  });

  it('plays once per message: a remount renders the corrected text plainly', () => {
    document.documentElement.dataset.theme = 'professional';
    const { unmount } = render(<MessageBubble message={question()} onWordRightClick={vi.fn()} />);
    expect(screen.getByTestId('correction-swap')).toBeInTheDocument();
    unmount();
    render(<MessageBubble message={question()} onWordRightClick={vi.fn()} />);
    expect(screen.queryByTestId('correction-swap')).not.toBeInTheDocument();
    expect(screen.getByText(FIXED)).toBeInTheDocument();
  });

  it('never swaps without a pinned typed wording, and never under reduced motion', () => {
    document.documentElement.dataset.theme = 'mushroom-kingdom';
    const { unmount } = render(<MessageBubble message={question({ correctionFrom: undefined })} onWordRightClick={vi.fn()} />);
    expect(screen.queryByTestId('correction-swap')).not.toBeInTheDocument();
    expect(screen.queryByTestId('correction-busy-row')).not.toBeInTheDocument();
    unmount();

    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener: () => {}, removeEventListener: () => {} }));
    render(<MessageBubble message={question({ id: 'u2' })} onWordRightClick={vi.fn()} />);
    expect(screen.queryByTestId('correction-swap')).not.toBeInTheDocument();
    expect(screen.getByText(FIXED)).toBeInTheDocument();
  });

  it('swaps only the question part, the quote above it stays', () => {
    document.documentElement.dataset.theme = 'professional';
    render(
      <MessageBubble
        message={question({ content: `> Zitat\n\n${FIXED}`, correctionFrom: `> Zitat\n\n${TYPED}` })}
        onWordRightClick={vi.fn()}
      />,
    );
    expect(screen.getByTestId('user-message-quote')).toHaveTextContent('Zitat');
    const swap = screen.getByTestId('correction-swap');
    expect(swap.querySelector('.syflo-corr-old')).toHaveTextContent(TYPED);
    expect(swap.querySelector('.syflo-corr-old')).not.toHaveTextContent('Zitat');
    expect(swap.querySelector('.syflo-corr-new')).toHaveTextContent(FIXED);
  });
});
