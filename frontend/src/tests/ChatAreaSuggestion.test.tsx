import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { ChatArea } from '../components/ChatArea';
import type { ChatDetail, Message } from '../types';

// The one-time suggestion pill over the composer (design/mockup-suggestions.html,
// decisions 2026-12-11): PDF/HTML root → overview, passage branch → meaning,
// gone once the chat has a message, hidden while the field is busy.

const base = {
  streaming: false,
  loading: false,
  onSendMessage: vi.fn().mockResolvedValue(undefined),
  onWordRightClick: vi.fn(),
  onSelectChat: vi.fn(),
};

const chat = (over: Partial<ChatDetail>): ChatDetail => ({
  id: 'c1', title: 'Paper', parent_id: null, parent_word: null,
  created_at: new Date().toISOString(), messages: [], children: [], ...over,
});
const userMsg: Message = { id: 'm1', chat_id: 'c1', role: 'user', content: 'Hi', created_at: new Date().toISOString() };

const pill = () => screen.queryByTestId('composer-suggestion-pill');
const field = () => screen.getByPlaceholderText(/Ask anything/i) as HTMLTextAreaElement;

describe('composer suggestion pill', () => {
  it('offers the overview on an empty PDF root and hides the right-click hint', () => {
    render(<ChatArea chat={chat({ paper_id: 'p1' })} {...base} />);
    expect(pill()).toHaveTextContent('Give me an overview of the content.');
    expect(screen.queryByText(/Right-click any word/)).not.toBeInTheDocument();
  });

  it('offers the overview on an empty HTML root too (source parity)', () => {
    render(<ChatArea chat={chat({ html_source_id: 'h1' })} {...base} />);
    expect(pill()).toHaveTextContent('Give me an overview of the content.');
  });

  it('offers the meaning question on an empty passage branch', () => {
    render(<ChatArea chat={chat({ parent_id: 'root', parent_word: 'reachable tube' })} {...base} />);
    expect(pill()).toHaveTextContent('What does this mean here?');
  });

  it('shows nothing on a video root, a plain chat or a topic branch; the hint stays', () => {
    const { rerender } = render(<ChatArea chat={chat({ video_id: 'v1' })} videoYoutubeId="abc" {...base} />);
    expect(pill()).toBeNull();
    expect(screen.getByText(/Right-click any word/)).toBeInTheDocument();
    rerender(<ChatArea chat={chat({})} {...base} />);
    expect(pill()).toBeNull();
    rerender(<ChatArea chat={chat({ parent_id: 'root', parent_word: null, title: 'Topic' })} {...base} />);
    expect(pill()).toBeNull();
  });

  it('is gone for good once the chat holds a message', () => {
    render(<ChatArea chat={chat({ paper_id: 'p1', messages: [userMsg] })} {...base} />);
    expect(pill()).toBeNull();
  });

  it('fills the field on click, focuses it and steps aside; clearing the field brings it back', () => {
    vi.useFakeTimers();
    render(<ChatArea chat={chat({ paper_id: 'p1' })} {...base} />);
    const send = screen.getByTestId('send-button');
    expect(send).toBeDisabled();
    fireEvent.click(pill()!);
    act(() => { vi.runAllTimers(); });
    expect(field().value).toBe('Give me an overview of the content.');
    expect(document.activeElement).toBe(field());
    expect(field().selectionStart).toBe(field().value.length);
    expect(pill()).toBeNull();
    expect(send).toBeEnabled();
    fireEvent.change(field(), { target: { value: '' } });
    expect(pill()).not.toBeNull();
    vi.useRealTimers();
  });

  it('hides while the user types something else, while an answer streams and on first run', () => {
    const { rerender } = render(<ChatArea chat={chat({ paper_id: 'p1' })} {...base} />);
    fireEvent.change(field(), { target: { value: 'x' } });
    expect(pill()).toBeNull();
    fireEvent.change(field(), { target: { value: '' } });
    expect(pill()).not.toBeNull();
    rerender(<ChatArea chat={chat({ paper_id: 'p1' })} {...base} streaming />);
    expect(pill()).toBeNull();
    rerender(<ChatArea chat={chat({ paper_id: 'p1' })} {...base} firstRun onOpenSetup={() => {}} />);
    expect(pill()).toBeNull();
  });

  it('does not send on the Enter keystroke the focus ring already used to press the pill', () => {
    render(<ChatArea chat={chat({ paper_id: 'p1' })} {...base} />);
    fireEvent.change(field(), { target: { value: 'Give me an overview of the content.' } });
    field().blur();
    const ev = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    ev.preventDefault(); // what useKeyboardNavigation does before activating
    act(() => { window.dispatchEvent(ev); });
    expect(base.onSendMessage).not.toHaveBeenCalled();
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); });
    expect(base.onSendMessage).toHaveBeenCalledTimes(1);
  });

  it('hides while a quote waits in the composer', () => {
    render(<ChatArea chat={chat({ paper_id: 'p1' })} {...base} composerQuote={{ text: 'q', sourceLabel: 'p. 3', color: null, highlightId: null } as never} />);
    expect(pill()).toBeNull();
  });

  it('speaks German when the app does', () => {
    localStorage.setItem('syflo.appLanguage', 'de');
    render(<ChatArea chat={chat({ parent_id: 'root', parent_word: 'x' })} {...base} />);
    expect(pill()).toHaveTextContent('Was bedeutet das hier?');
    localStorage.removeItem('syflo.appLanguage');
  });
});
