/**
 * MessageBubble.correction.test.tsx
 *
 * Question correction (ADR-0019, design/mockup-german-correction.html
 * §01 B2): the bubble shows `content` (already the corrected wording); the
 * card under it carries ONLY the learning part — one note and the new
 * words as chips — and does not exist when there is nothing to learn.
 * While the correction runs (§02 A) a ring sits in the row under the bubble.
 */

import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { MessageBubble } from '../components/ChatArea/MessageBubble';
import type { Message } from '../types';

function question(extra: Partial<Message> = {}): Message {
  return {
    id: 'u1',
    chat_id: 'c1',
    role: 'user',
    content: 'Was heißt Teilmenge in eigenen Worten?',
    created_at: new Date().toISOString(),
    ...extra,
  };
}

describe('MessageBubble – question correction card', () => {
  it('shows the corrected wording in the bubble and note + words in the card', () => {
    render(
      <MessageBubble
        message={question({
          correction: {
            original: 'Was heisst Teilmenge in eigene Worte?',
            note: '„Menge“ ist hier das richtige Wort.',
            words: [
              { word: 'die Teilmenge', plural: 'die Teilmengen', meaning: 'subset' },
              { word: 'schnell', plural: null, meaning: null },
            ],
          },
        })}
        onWordRightClick={vi.fn()}
      />,
    );
    // The bubble: corrected text only, never the typed original (B2).
    expect(screen.getByText('Was heißt Teilmenge in eigenen Worten?')).toBeInTheDocument();
    expect(screen.queryByText('Was heisst Teilmenge in eigene Worte?')).not.toBeInTheDocument();

    const card = screen.getByTestId('correction-card');
    // A wash of the accent, no border — not a frame in a frame.
    expect(card.className).toContain('bg-blue-100/40');
    expect(card.className).not.toMatch(/\bborder\b/);
    expect(screen.getByTestId('correction-note')).toHaveTextContent('„Menge“ ist hier das richtige Wort.');

    const chips = screen.getAllByTestId('correction-word');
    expect(chips).toHaveLength(2);
    expect(chips[0].textContent).toBe('die Teilmenge, die Teilmengen · subset');
    // No plural, no meaning: the word alone, no dangling separators.
    expect(chips[1]).toHaveTextContent(/^schnell$/);
  });

  it('renders a card with words only, no note line', () => {
    render(
      <MessageBubble
        message={question({
          correction: { original: 'x', note: null, words: [{ word: 'die Menge', plural: 'die Mengen', meaning: 'set' }] },
        })}
        onWordRightClick={vi.fn()}
      />,
    );
    expect(screen.getByTestId('correction-card')).toBeInTheDocument();
    expect(screen.queryByTestId('correction-note')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('correction-word')).toHaveLength(1);
  });

  it('shows no card when there is nothing to learn, and none without a correction', () => {
    const { rerender } = render(
      <MessageBubble
        message={question({ correction: { original: 'x', note: null, words: [] } })}
        onWordRightClick={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('correction-card')).not.toBeInTheDocument();

    rerender(<MessageBubble message={question({ correction: null })} onWordRightClick={vi.fn()} />);
    expect(screen.queryByTestId('correction-card')).not.toBeInTheDocument();

    rerender(<MessageBubble message={question()} onWordRightClick={vi.fn()} />);
    expect(screen.queryByTestId('correction-card')).not.toBeInTheDocument();
  });

  it('shows the busy ring under the bubble while the correction runs, and nothing afterwards', () => {
    const { rerender } = render(
      <MessageBubble message={question({ correcting: true })} onWordRightClick={vi.fn()} />,
    );
    const busy = screen.getByTestId('correction-busy');
    expect(busy).toHaveAttribute('aria-busy', 'true');
    expect(busy.querySelector('.animate-spin')).not.toBeNull();

    rerender(<MessageBubble message={question()} onWordRightClick={vi.fn()} />);
    expect(screen.queryByTestId('correction-busy')).not.toBeInTheDocument();
  });

  it('never puts the card under an answer', () => {
    render(
      <MessageBubble
        message={{
          id: 'a1', chat_id: 'c1', role: 'assistant', content: 'Antwort', created_at: new Date().toISOString(),
          correction: { original: 'x', note: 'n', words: [] },
        }}
        onWordRightClick={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('correction-card')).not.toBeInTheDocument();
  });
});
