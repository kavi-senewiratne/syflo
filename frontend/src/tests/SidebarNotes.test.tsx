/**
 * SidebarNotes.test.tsx
 *
 * The notes view in the sidebar (design/mockup-notes.html §03, 2026-11-20):
 * - a note button in the head (and on the rail) toggles the view
 * - in notes mode the sidebar lists the trees that carry notes with a count,
 *   and a click names the tree to the owner
 * - the chat list is back as soon as the view is left
 */

import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { Sidebar } from '../components/Sidebar';
import type { Chat } from '../types';
import type { NoteGroup } from '../components/NotesPage/groupNotes';

const chats: Chat[] = [
  { id: 'root-a', title: 'Safe RL', parent_id: null, parent_word: null, created_at: new Date().toISOString(), children: [] },
];

const groups: NoteGroup[] = [
  { rootChatId: 'root-a', title: 'Safe RL', kind: 'pdf', items: [{ id: 'n1' } as never, { id: 'n2' } as never] },
  { rootChatId: 'root-b', title: 'Diffusion Policies', kind: 'video', items: [{ id: 'n3' } as never] },
];

const props = {
  chats,
  activeChatId: null,
  onSelect: vi.fn(),
  onNewChat: vi.fn(),
  onDelete: vi.fn(),
  onRename: vi.fn(),
  onTogglePin: vi.fn(),
  categories: [],
  onCreateCategory: vi.fn(),
  onRenameCategory: vi.fn(),
  onDeleteCategory: vi.fn(),
  onToggleCategoryCollapsed: vi.fn(),
  onMoveChatToCategory: vi.fn(),
  onToggleView: vi.fn(),
  onOpenSettings: vi.fn(),
  onOpenFeedback: vi.fn(),
  collapsed: false,
  onToggleCollapsed: vi.fn(),
};

describe('Sidebar — notes view', () => {
  it('the head button toggles the view and is pressed while notes are shown', () => {
    const onToggleNotes = vi.fn();
    const { rerender } = render(<Sidebar {...props} viewMode="chat" onToggleNotes={onToggleNotes} noteGroups={groups} />);
    const button = screen.getByTestId('sidebar-notes-toggle');
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(button).toHaveAttribute('aria-label', 'Show all notes');
    fireEvent.click(button);
    expect(onToggleNotes).toHaveBeenCalledTimes(1);
    rerender(<Sidebar {...props} viewMode="notes" onToggleNotes={onToggleNotes} noteGroups={groups} />);
    expect(screen.getByTestId('sidebar-notes-toggle')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('sidebar-notes-toggle')).toHaveAttribute('aria-label', 'Back to chat');
  });

  it('lists the trees with their counts in notes mode and names the clicked one', () => {
    const onSelectNoteGroup = vi.fn();
    render(
      <Sidebar
        {...props}
        viewMode="notes"
        onToggleNotes={vi.fn()}
        noteGroups={groups}
        activeNoteGroupId="root-b"
        onSelectNoteGroup={onSelectNoteGroup}
      />,
    );
    expect(screen.getByTestId('sidebar-note-groups')).toHaveTextContent('Notes · 3');
    expect(screen.getByTestId('sidebar-note-group-root-a')).toHaveTextContent('Safe RL');
    expect(screen.getByTestId('sidebar-note-group-root-a')).toHaveTextContent('2');
    expect(screen.getByTestId('sidebar-note-group-root-b')).toHaveAttribute('aria-pressed', 'true');
    // The chat list is not there — one column, one job.
    expect(screen.queryByText('Safe RL', { selector: 'span.truncate' })).not.toBeNull();
    fireEvent.click(screen.getByTestId('sidebar-note-group-root-a'));
    expect(onSelectNoteGroup).toHaveBeenCalledWith('root-a');
  });

  it('offers the way back to the chat list, like the expanded tree does', () => {
    const onToggleNotes = vi.fn();
    render(<Sidebar {...props} viewMode="notes" onToggleNotes={onToggleNotes} noteGroups={groups} />);
    const back = screen.getByTestId('sidebar-notes-all-chats');
    expect(back).toHaveTextContent('All chats');
    fireEvent.click(back);
    expect(onToggleNotes).toHaveBeenCalledTimes(1);
  });

  it('says so when no note exists yet', () => {
    render(<Sidebar {...props} viewMode="notes" onToggleNotes={vi.fn()} noteGroups={[]} />);
    expect(screen.getByText(/No notes yet/)).toBeInTheDocument();
  });

  it('the rail carries the same button', () => {
    const onToggleNotes = vi.fn();
    render(<Sidebar {...props} viewMode="chat" collapsed onToggleNotes={onToggleNotes} noteGroups={groups} />);
    fireEvent.click(screen.getByLabelText('Show all notes'));
    expect(onToggleNotes).toHaveBeenCalledTimes(1);
  });
});
