/**
 * components/ChatArea/ReaskEditor.tsx
 *
 * "Ask differently" — the question bubble turned into a field
 * (design/mockup-ask-again.html §02 A, decided 2026-11-20; §05 C, decided
 * 2026-12-04). The bubble becomes a white card with the accent border and
 * ring; the OLD question sits inside at the top as a quiet quote (gray wash,
 * no border — never a frame inside a frame) and the field under it starts
 * EMPTY, so dictation lands on a clean line instead of behind the old
 * wording. The dictation microphone sits on the field's right, the "Ask
 * again" pill and the X close directly under the card. While recording the
 * same VoiceWaveform as above the composer appears above the card.
 *
 * Enter sends (Shift+Enter breaks the line), Escape and the X cancel — the
 * silent gestures are never explained in the UI. When the old pair carries
 * highlights, ONE honest line above the pill says how many go with it.
 */

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Loader2, Mic, MicOff, RotateCcw, X } from 'lucide-react';
import { useVoiceInput } from '../../hooks/useVoiceInput';
import { VoiceWaveform } from './VoiceWaveform';
import { CARD_ACTION_BTN_DISABLEABLE } from './cardActionButton';
import { useStrings } from '../../strings';

interface Props {
  /** The old wording, shown as a quote above the empty field. */
  previous: string;
  onSubmit: (content: string) => void;
  onCancel: () => void;
  highlightsLost: number;
  voiceRecorderFactory?: Parameters<typeof useVoiceInput>[0]['recorderFactory'];
}

export function ReaskEditor({ previous, onSubmit, onCancel, highlightsLost, voiceRecorderFactory }: Props) {
  const STR = useStrings();
  const S = STR.messageBubble;
  const V = STR.noteField;
  const [draft, setDraft] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Dictation lands at the end of the draft like in the composer.
  const { isListening, isTranscribing, volume, supported, startListening, stopListening } = useVoiceInput({
    onTranscript: (text) => {
      setDraft((d) => {
        const sep = d && !/\s$/.test(d) ? ' ' : '';
        return d + sep + text;
      });
      textareaRef.current?.focus();
    },
    recorderFactory: voiceRecorderFactory,
  });

  // Grow with the text; measured, never guessed. Measured again when the
  // bubble's width settles or the theme font lands: on first paint the
  // field read three lines where the final font wrapped four, and the
  // fourth line was cut off (Playwright, Simply Blue + Matrix, 2026-11-20).
  const grow = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  };
  useLayoutEffect(grow, [draft]);
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(grow) : null;
    ro?.observe(el);
    void document.fonts?.ready.then(grow);
    return () => ro?.disconnect();
  }, []);
  useEffect(() => { textareaRef.current?.focus(); }, []);

  const submit = () => {
    const text = draft.trim();
    if (!text || isListening || isTranscribing) return;
    onSubmit(text);
  };

  return (
    <div className="flex w-full flex-col items-end gap-2" style={{ maxWidth: 'min(42rem, 100%)' }} data-testid="reask-editor">
      {isListening && (
        <div className="w-full" data-testid="reask-waveform-row">
          <VoiceWaveform volume={volume} height={28} />
        </div>
      )}
      <div
        className="flex w-full flex-col gap-2 bg-white text-gray-900 border border-blue-300 ring-2 ring-blue-100"
        style={{ borderRadius: '1.25rem', padding: '0.6rem 0.75rem 0.75rem 1.125rem', lineHeight: 1.65, fontSize: '15px' }}
      >
        <div
          // No `select-text`: `.bg-gray-100.select-text` is the themes' user-bubble
          // skin (red bubble + offset shadow in Mushroom Kingdom) and would make
          // the quote a bubble inside the card. The text stays selectable anyway.
          className="rounded-lg bg-gray-100 px-3 py-1.5 text-[13px] leading-snug text-gray-600 whitespace-pre-wrap break-words"
          data-testid="reask-previous"
        >
          {previous}
        </div>
        <div className="flex items-end gap-2">
          <textarea
            ref={textareaRef}
            value={draft}
            rows={1}
            readOnly={isListening || isTranscribing}
            aria-label={S.reaskAriaLabel}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submit();
                return;
              }
              if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                onCancel();
              }
            }}
            className="flex-1 min-w-0 resize-none bg-transparent focus:outline-none"
            style={{ maxHeight: '14rem' }}
            data-testid="reask-input"
          />
          {supported && (
            <button
              type="button"
              onClick={() => (isListening ? stopListening() : startListening())}
              aria-label={isTranscribing ? V.transcribing : isListening ? V.stopRecording : V.startRecording}
              data-tip={isTranscribing ? V.transcribing : isListening ? V.stopRecording : V.startRecording}
              aria-pressed={isListening}
              aria-busy={isTranscribing || undefined}
              disabled={isTranscribing}
              // shadow-none: inside the bubble the themes' hard offset shadow
              // would run over the bubble's own edge (same as the note field).
              className={`shrink-0 -mr-1 -mb-1 w-8 h-8 flex items-center justify-center rounded-full shadow-none transition-colors ${
                isListening
                  ? 'text-white bg-blue-500 hover:bg-blue-600'
                  : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
              }`}
              data-testid="reask-mic"
            >
              {isTranscribing
                ? <Loader2 size={16} strokeWidth={1.9} className="animate-spin" />
                : isListening
                  ? <MicOff size={16} strokeWidth={1.9} />
                  : <Mic size={16} strokeWidth={1.9} />}
            </button>
          )}
        </div>
      </div>
      {highlightsLost > 0 && (
        <p className="text-[11px] text-gray-400" data-testid="reask-highlights-lost">
          {S.reaskHighlightsLost(highlightsLost)}
        </p>
      )}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={submit}
          disabled={!draft.trim() || isListening || isTranscribing}
          className={CARD_ACTION_BTN_DISABLEABLE}
          data-testid="reask-submit"
        >
          <RotateCcw size={11} className="shrink-0" />
          {S.reaskSubmit}
        </button>
        <button
          type="button"
          onClick={onCancel}
          aria-label={S.reaskCancel}
          data-tip={S.reaskCancel}
          className="p-1 rounded-md text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
          data-testid="reask-cancel"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
