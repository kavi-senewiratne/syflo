/**
 * tests/ReaskQuestion.test.tsx
 *
 * "Ask differently" (design/mockup-ask-again.html, decided 2026-11-20):
 * the quiet pill under the chat's last question (§01 B), the bubble that
 * turns into a field (§02 A), and the honest line about the highlights the
 * replacement takes away (§03 C).
 */

import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { MessageBubble } from '../components/ChatArea/MessageBubble';
import type { Message } from '../types';

const question: Message = {
  id: 'q1',
  chat_id: 'c1',
  role: 'user',
  content: 'Wie verhält sich der Filter bei Modellfehlern?',
  created_at: '2026-11-20T00:00:02.000Z',
};

function reaskProps(overrides: Partial<NonNullable<Parameters<typeof MessageBubble>[0]['reask']>> = {}) {
  return {
    editing: false,
    onStart: vi.fn(),
    onCancel: vi.fn(),
    onSubmit: vi.fn(),
    highlightsLost: 0,
    ...overrides,
  };
}

describe('MessageBubble – ask differently', () => {
  it('shows the pill under the question only when ChatArea says it can be re-asked', () => {
    const { unmount } = render(<MessageBubble message={question} onWordRightClick={vi.fn()} />);
    expect(screen.queryByTestId('reask-button')).not.toBeInTheDocument();
    unmount();

    const reask = reaskProps();
    render(<MessageBubble message={question} onWordRightClick={vi.fn()} reask={reask} />);
    const pill = screen.getByTestId('reask-button');
    expect(pill).toHaveTextContent('Ask differently');
    // The row keeps its place in the layout; the pill only fades in.
    expect(pill.className).toContain('opacity-0');
    expect(pill.className).toContain('group-hover:opacity-100');
    fireEvent.click(pill);
    expect(reask.onStart).toHaveBeenCalledTimes(1);
  });

  it('turns the bubble into an EMPTY field with the old wording quoted above it; Enter submits the new wording', () => {
    const reask = reaskProps({ editing: true });
    render(<MessageBubble message={question} onWordRightClick={vi.fn()} reask={reask} />);
    expect(screen.queryByTestId('reask-button')).not.toBeInTheDocument();
    const input = screen.getByTestId('reask-input') as HTMLTextAreaElement;
    // §05 C (2026-12-04): dictation must land on a clean line, so nothing
    // is prefilled; the old question stays readable as a quote in the card.
    expect(input.value).toBe('');
    expect(input).toHaveFocus();
    expect(screen.getByTestId('reask-previous')).toHaveTextContent(question.content);
    expect(screen.getByTestId('reask-submit')).toBeDisabled();

    fireEvent.change(input, { target: { value: '  Wie verhält sich der Filter, wenn das Modell falsch ist?  ' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(reask.onSubmit).toHaveBeenCalledWith('Wie verhält sich der Filter, wenn das Modell falsch ist?');
  });

  it('Shift+Enter keeps editing, Escape and the X cancel, an empty draft cannot be sent', () => {
    const reask = reaskProps({ editing: true });
    render(<MessageBubble message={question} onWordRightClick={vi.fn()} reask={reask} />);
    const input = screen.getByTestId('reask-input') as HTMLTextAreaElement;

    fireEvent.keyDown(input, { key: 'Enter', shiftKey: true });
    expect(reask.onSubmit).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: '   ' } });
    expect(screen.getByTestId('reask-submit')).toBeDisabled();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(reask.onSubmit).not.toHaveBeenCalled();

    fireEvent.keyDown(input, { key: 'Escape' });
    expect(reask.onCancel).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId('reask-cancel'));
    expect(reask.onCancel).toHaveBeenCalledTimes(2);
  });

  it('names the highlights the replacement takes away — one line, only when there are any', () => {
    const { unmount } = render(
      <MessageBubble message={question} onWordRightClick={vi.fn()} reask={reaskProps({ editing: true })} />,
    );
    expect(screen.queryByTestId('reask-highlights-lost')).not.toBeInTheDocument();
    unmount();

    render(
      <MessageBubble message={question} onWordRightClick={vi.fn()} reask={reaskProps({ editing: true, highlightsLost: 2 })} />,
    );
    expect(screen.getByTestId('reask-highlights-lost')).toHaveTextContent('2 highlights will be lost');
  });

  it('the submit pill wears the card-action recipe, like "Try again" on the error row', () => {
    render(<MessageBubble message={question} onWordRightClick={vi.fn()} reask={reaskProps({ editing: true })} />);
    const submit = screen.getByTestId('reask-submit');
    expect(submit.className).toContain('bg-blue-50');
    expect(submit.className).toContain('text-blue-700');
    expect(submit).toHaveTextContent('Ask again');
  });
});
