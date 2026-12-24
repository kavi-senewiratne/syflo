// The bookmark note field dictates like every other field of the app
// (NoteField, AskField, composer; user 2026-12-15 "Das Design sollte
// Standard sein. Überall."): the wave above the line while listening, the
// field read-only, the microphone filled.
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

const voice = { isListening: false, isTranscribing: false, volume: 0, supported: true, startListening: vi.fn(), stopListening: vi.fn() };
vi.mock('../hooks/useVoiceInput', () => ({ useVoiceInput: () => voice }));

import { BookmarkNoteField } from '../components/BookmarkNoteField';

function renderField() {
  return render(<BookmarkNoteField value="" onSave={async () => {}} onClose={() => {}} placeholder="Notiz" testId="bookmark-note" />);
}

describe('BookmarkNoteField dictation', () => {
  it('idle: no wave, standard 32 px microphone, field writable', () => {
    voice.isListening = false; voice.isTranscribing = false;
    renderField();
    expect(screen.queryByTestId('bookmark-note-waveform-row')).toBeNull();
    const mic = screen.getByTestId('bookmark-note-mic');
    expect(mic.className).toContain('h-8 w-8');
    expect(mic.className).toContain('rounded-full');
    expect(mic.className).not.toContain('bg-blue-500');
    expect(screen.getByTestId('bookmark-note-input')).not.toHaveAttribute('readonly');
  });

  it('listening: wave above the line, filled microphone, read-only field', () => {
    voice.isListening = true; voice.isTranscribing = false; voice.volume = 0.4;
    renderField();
    const row = screen.getByTestId('bookmark-note-waveform-row');
    expect(row.querySelector('[data-testid="voice-waveform"]')).not.toBeNull();
    const input = screen.getByTestId('bookmark-note-input');
    expect(input).toHaveAttribute('readonly');
    expect(input).toHaveAttribute('placeholder', '');
    const mic = screen.getByTestId('bookmark-note-mic');
    expect(mic.className).toContain('bg-blue-500');
    expect(mic).toHaveAttribute('aria-pressed', 'true');
    // The wave row comes BEFORE the field in the DOM: above the line.
    expect(row.compareDocumentPosition(input) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('Enter while listening stops the recording and saves once the transcript landed', () => {
    voice.isListening = true; voice.isTranscribing = false;
    const onSave = vi.fn(async () => {});
    const { rerender } = render(<BookmarkNoteField value="" onSave={onSave} onClose={() => {}} placeholder="Notiz" testId="bookmark-note" />);
    fireEvent.keyDown(screen.getByTestId('bookmark-note-input'), { key: 'Enter' });
    expect(voice.stopListening).toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
    // The hook flips to transcribing, then the transcript lands and the flag falls.
    voice.isListening = false; voice.isTranscribing = true;
    rerender(<BookmarkNoteField value="" onSave={onSave} onClose={() => {}} placeholder="Notiz" testId="bookmark-note" />);
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.change(screen.getByTestId('bookmark-note-input'), { target: { value: 'morgen weiter' } });
    voice.isTranscribing = false;
    rerender(<BookmarkNoteField value="" onSave={onSave} onClose={() => {}} placeholder="Notiz" testId="bookmark-note" />);
    expect(onSave).toHaveBeenCalledWith('morgen weiter');
  });

  it('transcribing: spinner, field read-only with the transcribing placeholder', () => {
    voice.isListening = false; voice.isTranscribing = true;
    renderField();
    expect(screen.queryByTestId('bookmark-note-waveform-row')).toBeNull();
    const mic = screen.getByTestId('bookmark-note-mic');
    expect(mic).toHaveAttribute('aria-busy', 'true');
    expect(mic).toBeDisabled();
    expect(mic.querySelector('.animate-spin')).not.toBeNull();
    expect(screen.getByTestId('bookmark-note-input')).toHaveAttribute('readonly');
  });
});
