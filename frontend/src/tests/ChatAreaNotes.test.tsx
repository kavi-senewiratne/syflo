/**
 * ChatAreaNotes.test.tsx
 *
 * `/note` and the note lines (design/mockup-notes.html §01b, 2026-11-20):
 * - the slash menu offers /note once the owner can take notes
 * - "/note text" hands the text and the LAST message's id to the owner, and
 *   nothing is sent to the chat; a bare "/note" does nothing
 * - a note line is drawn after its anchor message; one without a surviving
 *   anchor opens the transcript
 * - a click on a line opens the field; Enter hands the new text back
 */

import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { ChatArea } from '../components/ChatArea';
import type { ChatDetail, Note } from '../types';

const chat: ChatDetail = {
  id: 'c1',
  title: 'Notes chat',
  parent_id: null,
  parent_word: null,
  created_at: '2026-11-20T10:00:00.000Z',
  messages: [
    { id: 'm1', chat_id: 'c1', role: 'user', content: 'First question', created_at: '2026-11-20T10:00:00.000Z' },
    { id: 'm2', chat_id: 'c1', role: 'assistant', content: 'First answer', created_at: '2026-11-20T10:00:01.000Z' },
    { id: 'm3', chat_id: 'c1', role: 'user', content: 'Second question', created_at: '2026-11-20T10:00:02.000Z' },
    { id: 'm4', chat_id: 'c1', role: 'assistant', content: 'Second answer', created_at: '2026-11-20T10:00:03.000Z' },
  ],
  children: [],
};

const notes: Note[] = [
  { id: 'n-anchored', chatId: 'c1', highlightKind: null, highlightId: null, anchorMessageId: 'm2', text: 'After the first answer.', createdAt: '2026-11-20T10:00:05.000Z', updatedAt: '2026-11-20T10:00:05.000Z' },
  { id: 'n-orphan', chatId: 'c1', highlightKind: null, highlightId: null, anchorMessageId: 'gone', text: 'Anchor is gone.', createdAt: '2026-11-20T10:00:06.000Z', updatedAt: '2026-11-20T10:00:06.000Z' },
];

const base = {
  loading: false,
  streaming: false,
  onSendMessage: vi.fn().mockResolvedValue(undefined),
  onWordRightClick: vi.fn(),
  onSelectChat: vi.fn(),
};

describe('ChatArea — /note', () => {
  it('offers /note in the slash menu and hands the text plus the last message to the owner', async () => {
    const onAddNote = vi.fn();
    render(<ChatArea chat={chat} {...base} onAddNote={onAddNote} onUpdateNote={vi.fn()} />);
    const textarea = screen.getByPlaceholderText(/Ask anything/i);
    fireEvent.change(textarea, { target: { value: '/no' } });
    expect(screen.getByTestId('slash-item-note')).toHaveTextContent('/note');

    fireEvent.change(textarea, { target: { value: '/note Check the robust variant.' } });
    fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: false });
    await waitFor(() => expect(onAddNote).toHaveBeenCalledWith('Check the robust variant.', 'm4'));
    expect(base.onSendMessage).not.toHaveBeenCalled();
    expect(textarea).toHaveValue('');
  });

  it('a bare /note does nothing', async () => {
    const onAddNote = vi.fn();
    render(<ChatArea chat={chat} {...base} onAddNote={onAddNote} onUpdateNote={vi.fn()} />);
    const textarea = screen.getByPlaceholderText(/Ask anything/i);
    fireEvent.change(textarea, { target: { value: '/note' } });
    fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: false });
    await new Promise((r) => setTimeout(r, 30));
    expect(onAddNote).not.toHaveBeenCalled();
    expect(base.onSendMessage).not.toHaveBeenCalled();
  });

  it('draws the note line after its anchor message, and an orphan line above the first message', () => {
    render(<ChatArea chat={chat} {...base} notes={notes} onAddNote={vi.fn()} onUpdateNote={vi.fn()} />);
    const anchored = screen.getByTestId('note-line-n-anchored');
    const orphan = screen.getByTestId('note-line-n-orphan');
    const m2 = screen.getByTestId('message-row-m2');
    const m1 = screen.getByTestId('message-row-m1');
    expect(anchored).toHaveTextContent('Note · After the first answer.');
    // DOM order: orphan line, m1, m2, anchored line
    expect(orphan.compareDocumentPosition(m1) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(m2.compareDocumentPosition(anchored) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('a click on a line opens the field; Enter hands the new text to the owner', async () => {
    const onUpdateNote = vi.fn();
    render(<ChatArea chat={chat} {...base} notes={notes} onAddNote={vi.fn()} onUpdateNote={onUpdateNote} />);
    fireEvent.click(screen.getByTestId('note-line-n-anchored'));
    const input = screen.getByTestId('note-field-n-anchored-input');
    await userEvent.clear(input);
    await userEvent.type(input, 'Edited line');
    await userEvent.keyboard('{Enter}');
    expect(onUpdateNote).toHaveBeenCalledWith('n-anchored', 'Edited line');
  });

  it('right-click on a line opens the one-row menu; "Delete note" hands the id to the owner', () => {
    const onDeleteNote = vi.fn();
    render(<ChatArea chat={chat} {...base} notes={notes} onAddNote={vi.fn()} onUpdateNote={vi.fn()} onDeleteNote={onDeleteNote} />);
    fireEvent.contextMenu(screen.getByTestId('note-line-n-anchored'), { clientX: 30, clientY: 40 });
    expect(screen.getByTestId('note-line-n-anchored')).toHaveAttribute('data-menu-open', 'true');
    expect(screen.getByTestId('note-menu').querySelectorAll('[role="menuitem"]')).toHaveLength(1);
    fireEvent.click(screen.getByTestId('note-menu-delete'));
    expect(onDeleteNote).toHaveBeenCalledWith('n-anchored');
    expect(screen.queryByTestId('note-menu')).toBeNull();
    // The line stays a line: no field opened.
    expect(screen.queryByTestId('note-field-n-anchored-input')).toBeNull();
  });

  it('shows no /note without an owner that takes notes', () => {
    render(<ChatArea chat={chat} {...base} />);
    const textarea = screen.getByPlaceholderText(/Ask anything/i);
    fireEvent.change(textarea, { target: { value: '/no' } });
    expect(screen.queryByTestId('slash-item-note')).toBeNull();
  });
});
