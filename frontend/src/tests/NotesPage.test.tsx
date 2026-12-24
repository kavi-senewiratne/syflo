/**
 * NotesPage.test.tsx
 *
 * The all-notes page (design/mockup-notes.html §03, 2026-11-20):
 * - grouped by tree, newest activity first; note first, quote under it
 * - a free `/note` has no quote and says so in its source line
 * - search narrows over note AND quote
 * - a card click hands the note to the owner (the jump)
 * - the sidebar's pick (focusRootId) marks the section
 */

import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { NotesPage } from '../components/NotesPage';
import { groupNotes } from '../components/NotesPage/groupNotes';
import type { NoteOverviewItem } from '../types';

const items: NoteOverviewItem[] = [
  {
    id: 'n-1', chatId: 'root-a', chatTitle: 'Safe RL', anchorMessageId: null,
    highlightKind: 'pdf', highlightId: 'h-1', text: 'Fits my chapter four.',
    createdAt: '2026-11-20T10:00:00.000Z', updatedAt: '2026-11-20T10:00:00.000Z',
    rootChatId: 'root-a', rootTitle: 'Safe RL', rootKind: 'pdf', color: 'pink',
    quote: 'Learning at runtime', location: { pageNumber: 9 },
  },
  {
    id: 'n-2', chatId: 'branch-a', chatTitle: 'Guarantees', anchorMessageId: 'msg-9',
    highlightKind: null, highlightId: null, text: 'Check the robust variant.',
    createdAt: '2026-11-19T10:00:00.000Z', updatedAt: '2026-11-19T10:00:00.000Z',
    rootChatId: 'root-a', rootTitle: 'Safe RL', rootKind: 'pdf', color: null,
    quote: null, location: null,
  },
  {
    id: 'n-3', chatId: 'root-b', chatTitle: 'Diffusion', anchorMessageId: null,
    highlightKind: 'transcript', highlightId: 't-1', text: 'Why 100 steps?',
    createdAt: '2026-11-17T10:00:00.000Z', updatedAt: '2026-11-21T10:00:00.000Z',
    rootChatId: 'root-b', rootTitle: 'Diffusion Policies', rootKind: 'video', color: 'yellow',
    quote: 'We use 100 denoising steps', location: { startSeconds: 760, source: 'transcript' },
  },
];

describe('groupNotes', () => {
  it('groups by tree and puts the tree with the newest note first', () => {
    const groups = groupNotes(items);
    expect(groups.map((g) => g.rootChatId)).toEqual(['root-b', 'root-a']);
    expect(groups[1].items.map((n) => n.id)).toEqual(['n-1', 'n-2']);
  });
});

describe('NotesPage', () => {
  it('shows every note under its tree, the quote under the note, and the source line', () => {
    render(<NotesPage items={items} onJump={() => {}} />);
    expect(screen.getByTestId('notes-page')).toBeInTheDocument();
    expect(screen.getByText('Fits my chapter four.')).toBeInTheDocument();
    expect(screen.getByText(/Learning at runtime/)).toBeInTheDocument();
    expect(screen.getByText('PDF · p. 9')).toBeInTheDocument();
    expect(screen.getByText('Transcript · 12:40')).toBeInTheDocument();
    // The free note: no quote, the source line names the command.
    const free = screen.getByTestId('note-card-n-2');
    expect(free).toHaveTextContent('Check the robust variant.');
    expect(free).toHaveTextContent('Chat · Guarantees · /note');
    expect(free.querySelector('.italic')).toBeNull();
  });

  it('search narrows over the note text and the quote', async () => {
    render(<NotesPage items={items} onJump={() => {}} />);
    await userEvent.type(screen.getByTestId('notes-search'), 'denoising');
    expect(screen.queryByTestId('note-card-n-1')).toBeNull();
    expect(screen.queryByTestId('note-card-n-2')).toBeNull();
    expect(screen.getByTestId('note-card-n-3')).toBeInTheDocument();
    await userEvent.clear(screen.getByTestId('notes-search'));
    await userEvent.type(screen.getByTestId('notes-search'), 'nothing like this');
    expect(screen.getByText('No note matches.')).toBeInTheDocument();
  });

  it('a card click hands the note to the owner', () => {
    const onJump = vi.fn();
    render(<NotesPage items={items} onJump={onJump} />);
    fireEvent.click(screen.getByTestId('note-card-n-1'));
    expect(onJump).toHaveBeenCalledWith(items[0]);
  });

  it('right-click opens the one-row menu; "Delete note" hands the note to the owner', () => {
    const onDelete = vi.fn();
    render(<NotesPage items={items} onJump={() => {}} onDelete={onDelete} />);
    fireEvent.contextMenu(screen.getByTestId('note-card-n-2'), { clientX: 40, clientY: 50 });
    const menu = screen.getByTestId('note-menu');
    expect(menu).toHaveAttribute('role', 'menu');
    expect(menu.querySelectorAll('[role="menuitem"]')).toHaveLength(1);
    expect(screen.getByTestId('note-card-n-2')).toHaveAttribute('data-menu-open', 'true');
    fireEvent.click(screen.getByTestId('note-menu-delete'));
    expect(onDelete).toHaveBeenCalledWith(items[1]);
    expect(screen.queryByTestId('note-menu')).toBeNull();
  });

  it('Escape and an outside click close the menu without deleting', () => {
    const onDelete = vi.fn();
    render(<NotesPage items={items} onJump={() => {}} onDelete={onDelete} />);
    fireEvent.contextMenu(screen.getByTestId('note-card-n-1'));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('note-menu')).toBeNull();
    fireEvent.contextMenu(screen.getByTestId('note-card-n-1'));
    fireEvent.click(screen.getByTestId('note-menu-backdrop'));
    expect(screen.queryByTestId('note-menu')).toBeNull();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('no menu without an owner that deletes', () => {
    render(<NotesPage items={items} onJump={() => {}} />);
    fireEvent.contextMenu(screen.getByTestId('note-card-n-1'));
    expect(screen.queryByTestId('note-menu')).toBeNull();
  });

  it('marks the tree the sidebar picked', () => {
    render(<NotesPage items={items} focusRootId="root-a" focusTick={1} onJump={() => {}} />);
    const section = document.querySelector('[data-note-group="root-a"]');
    expect(section).toHaveAttribute('data-flash', 'true');
    expect(document.querySelector('[data-note-group="root-b"]')).not.toHaveAttribute('data-flash');
  });

  it('empty state when there is nothing to show', () => {
    render(<NotesPage items={[]} onJump={() => {}} />);
    expect(screen.getByText(/No notes yet/)).toBeInTheDocument();
  });
});
