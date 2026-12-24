/**
 * DeleteHighlightDialog.test.tsx
 *
 * The question before a mark with a note or a linked chat is deleted
 * (design/mockup-highlight-popup-full.html §02, 2026-11-20): one consequence
 * line per thing that applies, Escape and the veil cancel, the red button
 * confirms.
 */

import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { DeleteHighlightDialog } from '../components/DeleteHighlightDialog';

const base = { text: 'model-based approaches', onCancel: vi.fn(), onConfirm: vi.fn() };

describe('DeleteHighlightDialog', () => {
  it('names only the note when the mark has a note and no chat', () => {
    render(<DeleteHighlightDialog {...base} hasNote hasLinkedChat={false} />);
    const dialog = screen.getByTestId('delete-highlight-dialog');
    expect(dialog).toHaveTextContent('Delete highlight?');
    expect(dialog).toHaveTextContent('"model-based approaches"');
    expect(dialog).toHaveTextContent('Will be permanently removed, along with its note.');
    expect(dialog).not.toHaveTextContent('The linked chat stays.');
  });

  it('names only the chat when the mark has a chat and no note', () => {
    render(<DeleteHighlightDialog {...base} hasNote={false} hasLinkedChat />);
    const dialog = screen.getByTestId('delete-highlight-dialog');
    expect(dialog).toHaveTextContent('Will be permanently removed.');
    expect(dialog).not.toHaveTextContent('along with its note');
    expect(dialog).toHaveTextContent('The linked chat stays.');
  });

  it('names both when both apply, the chat on its own line', () => {
    render(<DeleteHighlightDialog {...base} hasNote hasLinkedChat />);
    const dialog = screen.getByTestId('delete-highlight-dialog');
    expect(dialog).toHaveTextContent('Will be permanently removed, along with its note.');
    expect(dialog).toHaveTextContent('The linked chat stays.');
    expect(dialog.querySelector('br')).not.toBeNull();
  });

  it('confirms with the red button, cancels with Cancel, Escape and the veil', () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    const { container } = render(
      <DeleteHighlightDialog {...base} onCancel={onCancel} onConfirm={onConfirm} hasNote hasLinkedChat={false} />,
    );
    fireEvent.click(screen.getByTestId('confirm-delete-highlight'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(container.querySelector('[data-overlay]')!);
    expect(onCancel).toHaveBeenCalledTimes(3);
  });
});
