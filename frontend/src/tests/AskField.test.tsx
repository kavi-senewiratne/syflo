/**
 * AskField: the send button is the chat composer's (arrow in the accent
 * circle, dimmed while empty, ring while busy) in both looks — ADR-0020,
 * user 2026-12-17.
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AskField } from '../components/MindMap/AskField';

const voice = { isListening: false, isTranscribing: false, stopListening: vi.fn() };
vi.mock('../hooks/useVoiceInput', () => ({
  useVoiceInput: () => ({ isListening: voice.isListening, isTranscribing: voice.isTranscribing, volume: 0, supported: true, startListening: vi.fn(), stopListening: voice.stopListening }),
}));

describe('AskField send button', () => {
  for (const look of ['field', 'chat'] as const) {
    it(`${look}: accent circle with the arrow, locked while empty, sends on click`, () => {
      const onSend = vi.fn();
      render(<AskField placeholder="Antwort" onSend={onSend} look={look} />);
      const send = screen.getByTestId('ask-field-send');
      expect(send).toHaveClass('bg-blue-600', 'rounded-full');
      expect(send.querySelector('svg.lucide-arrow-up')).not.toBeNull();
      expect(send.querySelector('svg.lucide-send-horizontal')).toBeNull();
      expect(send).toBeDisabled();
      fireEvent.change(screen.getByTestId('ask-field-input'), { target: { value: 'eine Antwort' } });
      expect(send).toBeEnabled();
      fireEvent.click(send);
      expect(onSend).toHaveBeenCalledWith('eine Antwort');
    });
  }

  it('busy: the ring replaces the arrow and the button stays at full strength', () => {
    render(<AskField placeholder="Antwort" onSend={vi.fn()} busy />);
    const send = screen.getByTestId('ask-field-send');
    expect(send).toHaveAttribute('aria-busy', 'true');
    expect(send.querySelector('svg.animate-spin')).not.toBeNull();
    expect(send).toHaveClass('disabled:opacity-100');
  });

  it('single line: the row is not marked multiline (jsdom has no layout, the last decision holds)', () => {
    render(<AskField placeholder="Antwort" onSend={vi.fn()} />);
    expect(screen.getByTestId('ask-field').querySelector('[data-look]')).not.toHaveAttribute('data-multiline');
  });
});

// Send while dictating (user, 2026-12-17): the click ends the dictation, the
// button turns the ring while the transcript is made, then the text goes out.

describe('AskField send while dictating', () => {
  it('open while recording; click stops, waits with the ring, then sends the transcript', () => {
    const onSend = vi.fn();
    voice.isListening = true; voice.isTranscribing = false;
    const { rerender } = render(<AskField placeholder="Antwort" onSend={onSend} />);
    const send = screen.getByTestId('ask-field-send');
    expect(send).toBeEnabled();
    fireEvent.click(send);
    expect(voice.stopListening).toHaveBeenCalledTimes(1);
    // Whisper at work: locked, ring on the send button, the microphone still.
    voice.isListening = false; voice.isTranscribing = true;
    rerender(<AskField placeholder="Antwort" onSend={onSend} />);
    expect(send).toBeDisabled();
    expect(send).toHaveAttribute('aria-busy', 'true');
    expect(send.querySelector('svg.animate-spin')).not.toBeNull();
    expect(screen.getByTestId('ask-field-mic').querySelector('svg.animate-spin')).toBeNull();
    expect(onSend).not.toHaveBeenCalled();
    // Transcript in the field, transcription over: sent without a second click.
    fireEvent.change(screen.getByTestId('ask-field-input'), { target: { value: 'diktierte Antwort' } });
    voice.isTranscribing = false;
    rerender(<AskField placeholder="Antwort" onSend={onSend} />);
    expect(onSend).toHaveBeenCalledWith('diktierte Antwort');
    expect(send).not.toHaveAttribute('aria-busy');
  });

  it('Enter while recording queues the same way', () => {
    const onSend = vi.fn();
    voice.isListening = true; voice.isTranscribing = false; voice.stopListening.mockClear();
    render(<AskField placeholder="Antwort" onSend={onSend} />);
    fireEvent.keyDown(screen.getByTestId('ask-field-input'), { key: 'Enter' });
    expect(voice.stopListening).toHaveBeenCalledTimes(1);
    expect(onSend).not.toHaveBeenCalled();
    voice.isListening = false;
  });
});
