/**
 * DeleteNoteDialog.test.tsx — the question before a note is deleted
 * (user rule 2026-11-22: every delete asks first).
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { DeleteNoteDialog } from '../components/DeleteNoteDialog';

describe('DeleteNoteDialog', () => {
  it('shows the note, says the mark stays, and confirms or cancels', () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(<DeleteNoteDialog text="Check chapter four" hasMark onCancel={onCancel} onConfirm={onConfirm} />);
    expect(screen.getByRole('dialog')).toHaveTextContent('Delete note?');
    expect(screen.getByRole('dialog')).toHaveTextContent('Check chapter four');
    expect(screen.getByRole('dialog')).toHaveTextContent('The highlight stays.');
    fireEvent.click(screen.getByTestId('confirm-delete-note'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('a free note has no mark line', () => {
    render(<DeleteNoteDialog text="Free note" hasMark={false} onCancel={() => {}} onConfirm={() => {}} />);
    expect(screen.getByRole('dialog')).not.toHaveTextContent('highlight stays');
  });
});
