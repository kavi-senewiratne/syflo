/**
 * NoteField.test.tsx
 *
 * The one note field (design/mockup-notes.html §01, 2026-11-20):
 * - Enter saves the trimmed text, Shift+Enter breaks the line
 * - leaving the field saves too — a note must not die with the popup
 * - the same text is never saved twice (Enter, then the blur that follows)
 * - an emptied text is saved as '' (the owner deletes the note)
 * - Escape with an unsaved change reverts; with no change it asks the owner
 * - the check (mockup §01c B3, 2026-11-21) shows only with unsaved non-empty
 *   text, saves on click, spins while the owner's promise is pending
 */

import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { NoteField } from '../components/NoteField';

describe('NoteField', () => {
  it('saves the trimmed text on Enter and keeps Shift+Enter as a line break', async () => {
    const onSave = vi.fn();
    render(<NoteField value="" onSave={onSave} />);
    const input = screen.getByTestId('note-field-input');
    await userEvent.type(input, 'first line');
    await userEvent.keyboard('{Shift>}{Enter}{/Shift}');
    await userEvent.type(input, 'second ');
    expect(onSave).not.toHaveBeenCalled();
    await userEvent.keyboard('{Enter}');
    expect(onSave).toHaveBeenCalledWith('first line\nsecond');
  });

  it('saves when the field loses focus, but not the same text twice', async () => {
    const onSave = vi.fn();
    render(<NoteField value="" onSave={onSave} />);
    const input = screen.getByTestId('note-field-input');
    await userEvent.type(input, 'keep me');
    await userEvent.keyboard('{Enter}');
    fireEvent.blur(input);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith('keep me');
  });

  it('does not save an unchanged value on blur', () => {
    const onSave = vi.fn();
    render(<NoteField value="as before" onSave={onSave} />);
    fireEvent.blur(screen.getByTestId('note-field-input'));
    expect(onSave).not.toHaveBeenCalled();
  });

  it('saves an emptied text as "" so the owner can delete the note', async () => {
    const onSave = vi.fn();
    render(<NoteField value="old note" onSave={onSave} />);
    const input = screen.getByTestId('note-field-input');
    await userEvent.clear(input);
    await userEvent.keyboard('{Enter}');
    expect(onSave).toHaveBeenCalledWith('');
  });

  it('Escape reverts an unsaved change; Escape on an unchanged text calls onEscape', async () => {
    const onSave = vi.fn();
    const onEscape = vi.fn();
    render(<NoteField value="saved" onSave={onSave} onEscape={onEscape} />);
    const input = screen.getByTestId('note-field-input') as HTMLTextAreaElement;
    await userEvent.type(input, ' plus');
    await userEvent.keyboard('{Escape}');
    expect(input.value).toBe('saved');
    expect(onEscape).not.toHaveBeenCalled();
    await userEvent.keyboard('{Escape}');
    expect(onEscape).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  });

  it('shows the check only while there is unsaved, non-empty text', async () => {
    const onSave = vi.fn();
    render(<NoteField value="" onSave={onSave} />);
    const check = screen.getByTestId('note-field-save');
    expect(check.dataset.visible).toBe('false');
    expect(check.getAttribute('aria-hidden')).toBe('true');
    const input = screen.getByTestId('note-field-input');
    await userEvent.type(input, 'new');
    expect(check.dataset.visible).toBe('true');
    expect(check.getAttribute('aria-hidden')).toBe('false');
    await userEvent.clear(input);
    expect(check.dataset.visible).toBe('false');
  });

  it('shows no check for an emptied saved note (Enter or blur still delete it)', async () => {
    render(<NoteField value="old" onSave={() => {}} />);
    await userEvent.clear(screen.getByTestId('note-field-input'));
    expect(screen.getByTestId('note-field-save').dataset.visible).toBe('false');
  });

  it('saves on click: ring while pending, one beat of "Saved", then hidden; onSaved after the beat', async () => {
    let resolve: () => void = () => {};
    const onSave = vi.fn(() => new Promise<void>((r) => { resolve = r; }));
    const onSaved = vi.fn();
    render(<NoteField value="" onSave={onSave} onSaved={onSaved} />);
    await userEvent.type(screen.getByTestId('note-field-input'), 'typed');
    const check = screen.getByTestId('note-field-save');
    expect(check.dataset.state).toBe('dirty');
    await userEvent.click(check);
    expect(onSave).toHaveBeenCalledWith('typed');
    expect(check.getAttribute('aria-busy')).toBe('true');
    expect(check.dataset.state).toBe('saving');
    resolve();
    await vi.waitFor(() => expect(check.dataset.state).toBe('saved'));
    expect(check.dataset.visible).toBe('true');
    expect(check.getAttribute('aria-label')).toBe('Saved');
    // The receipt takes the caret with it.
    expect(document.activeElement).not.toBe(screen.getByTestId('note-field-input'));
    expect(onSaved).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(check.dataset.visible).toBe('false'), { timeout: 1500 });
    expect(onSaved).toHaveBeenCalledWith('typed');
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('shows the receipt for a synchronous owner too, and none for a deletion', async () => {
    const onSave = vi.fn();
    const onSaved = vi.fn();
    render(<NoteField value="old" onSave={onSave} onSaved={onSaved} />);
    const input = screen.getByTestId('note-field-input');
    await userEvent.type(input, '!');
    await userEvent.keyboard('{Enter}');
    const check = screen.getByTestId('note-field-save');
    await vi.waitFor(() => expect(check.dataset.state).toBe('saved'));
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalledWith('old!'), { timeout: 1500 });
    await userEvent.clear(input);
    await userEvent.keyboard('{Enter}');
    expect(onSave).toHaveBeenLastCalledWith('');
    expect(check.dataset.visible).toBe('false');
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it('shows no microphone where dictation is unsupported (jsdom has no mediaDevices)', () => {
    render(<NoteField value="" onSave={() => {}} />);
    expect(screen.queryByTestId('note-field-mic')).toBeNull();
  });
});
