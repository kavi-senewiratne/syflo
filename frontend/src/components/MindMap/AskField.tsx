/**
 * components/MindMap/AskField.tsx
 *
 * The one-line question field of the learning map: the review card's answer
 * and the Lern-Coach's composer (design/mockup-learning-map.html §02, §06).
 * Same anatomy as NoteField — the standard dialog field, microphone inside on
 * the right, waveform above while recording — but Enter SENDS instead of
 * saving, and a send button next to the microphone gives the mouse a way
 * (TASTE: every open field has a mouse route). The send button is the chat
 * composer's: the arrow in the accent circle, dimmed while there is nothing
 * to send, a ring while the owner is busy (user, 2026-12-17: the review
 * card's paper-plane "sieht nicht aus wie das Symbol auf anderen Stellen").
 *
 * Like the composer, the controls sit beside a single line and drop UNDER
 * the text once it wraps (user, 2026-12-17: the microphone and the send
 * button "sind in einem komischen Ort" next to a five-line answer). The
 * decision is measured at the single-row width, never at the current one,
 * so it cannot oscillate; same recipe as autosizeTextarea in ChatArea.
 *
 * Send while dictating = stop the dictation and send as soon as the
 * transcript is in the field (user, 2026-12-17: "diktieren und dann gleich
 * die Schick-Taste klicken"; the composer's recipe of 2026-11-20). Enter and
 * the button both queue; during the transcription the send button turns the
 * ring and the microphone stays still — one ring per piece of work.
 *
 * Two looks: `field` (NoteField's rounded-xl field — the review card) and
 * `chat` (the chat composer's pill — the coach, mockup §09 A, user decision
 * 2026-12-06: "Chat sollte gleich aussehen").
 */

import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowUp, Loader2, Mic, MicOff } from 'lucide-react';
import { useVoiceInput } from '../../hooks/useVoiceInput';
import { VoiceWaveform } from '../ChatArea/VoiceWaveform';
import { useStrings } from '../../strings';
import { fitTextareaWithFonts } from '../fitTextarea';

interface Props {
  placeholder: string;
  onSend: (text: string) => void;
  busy?: boolean;
  autoFocus?: boolean;
  testId?: string;
  look?: 'field' | 'chat';
}

export function AskField({ placeholder, onSend, busy = false, autoFocus = false, testId = 'ask-field', look = 'field' }: Props) {
  const chat = look === 'chat';
  const S = useStrings().noteField;
  const [draft, setDraft] = useState('');
  const [multiline, setMultiline] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  // A send that waits for the transcript (ref for the effect, state for the ring).
  const pendingSendRef = useRef(false);
  const [sendQueued, setSendQueued] = useState(false);
  // Width the controls take beside the text, remembered while they are there.
  const controlsReserveRef = useRef(0);

  const { isListening, isTranscribing, volume, supported, startListening, stopListening } = useVoiceInput({
    onTranscript: (text) => {
      setDraft((d) => d + (d && !/\s$/.test(d) ? ' ' : '') + text);
      textareaRef.current?.focus();
    },
  });

  // Fit the height, then decide where the controls go: beside the text while
  // it fits one line at the single-row width, under it once it wraps.
  const fit = () => {
    const el = textareaRef.current;
    const row = rowRef.current;
    if (!el) return;
    if (!multiline && row) controlsReserveRef.current = Math.max(0, row.clientWidth - el.clientWidth);
    const cs = getComputedStyle(el);
    const oneLine = parseFloat(cs.lineHeight) + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
    let wraps: boolean | null = null;
    if (Number.isFinite(oneLine) && oneLine > 0) {
      const restoreWidth = el.style.width;
      if (multiline && row) {
        const singleRow = row.clientWidth - controlsReserveRef.current;
        // No usable width (hidden tab, jsdom, before first paint): keep the
        // last decision, the next keystroke measures again.
        if (singleRow > 0) el.style.width = `${singleRow}px`; else wraps = false;
      }
      if (wraps === null) {
        el.style.height = 'auto';
        wraps = el.scrollHeight > oneLine + 1;
      }
      el.style.width = restoreWidth;
    }
    fitTextareaWithFonts(el);
    if (wraps !== null) setMultiline(wraps);
  };
  useLayoutEffect(fit, [draft, multiline]);
  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!row || typeof ResizeObserver !== 'function') return;
    const ro = new ResizeObserver(fit);
    ro.observe(row);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [multiline]);

  const send = () => {
    if (busy) return;
    if (isListening || isTranscribing) {
      pendingSendRef.current = true;
      setSendQueued(true);
      if (isListening) stopListening();
      return;
    }
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    onSend(text);
  };
  // The transcript has landed (onTranscript ran in the same batch that
  // dropped isTranscribing): send what the field holds now.
  useLayoutEffect(() => {
    if (!isTranscribing && pendingSendRef.current) {
      pendingSendRef.current = false;
      setSendQueued(false);
      send();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTranscribing]);

  return (
    <div data-testid={testId}>
      {isListening && (
        <div className="mb-2">
          <VoiceWaveform volume={volume} height={28} />
        </div>
      )}
      <div
        ref={rowRef}
        className={chat
          ? `flex items-end gap-2 bg-white border border-gray-300 pl-4 pr-2 py-1.5 shadow-sm transition-[color,background-color,border-color,box-shadow] duration-200 ${
            multiline ? 'flex-wrap rounded-3xl' : 'rounded-full'
          } ${isListening ? 'border-blue-300 ring-2 ring-blue-100' : ''}`
          : `flex items-end gap-1.5 bg-white border pl-3 pr-2 py-1.5 rounded-xl transition-[color,background-color,border-color,box-shadow] duration-200 ${
            multiline ? 'flex-wrap' : ''
          } ${
            isListening
              ? 'border-blue-300 ring-2 ring-blue-100'
              : 'border-gray-200 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/15'
          }`}
        data-look={look}
        data-multiline={multiline ? 'true' : undefined}
      >
        <textarea
          ref={textareaRef}
          value={draft}
          rows={1}
          autoFocus={autoFocus}
          readOnly={isListening || isTranscribing}
          placeholder={isListening ? '' : isTranscribing ? S.transcribing : placeholder}
          aria-label={placeholder}
          data-owns-escape="true"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          className={`flex-1 min-w-0 resize-none bg-transparent text-gray-900 placeholder:text-gray-400 placeholder:whitespace-nowrap placeholder:overflow-hidden focus:outline-none ${
            chat ? 'py-[7px] text-[15px] leading-[1.5]' : 'py-1 text-[13px] leading-[1.5]'
          } ${multiline ? 'order-first basis-full' : ''}`}
          style={{ maxHeight: '7.5rem' }}
          data-testid={`${testId}-input`}
        />
        {supported && (
          <button
            type="button"
            onClick={() => (isListening ? stopListening() : startListening())}
            aria-label={isTranscribing ? S.transcribing : isListening ? S.stopRecording : S.startRecording}
            data-tip={isTranscribing ? S.transcribing : isListening ? S.stopRecording : S.startRecording}
            aria-pressed={isListening}
            aria-busy={isTranscribing || undefined}
            disabled={isTranscribing}
            className={`shrink-0 ${chat ? 'w-9 h-9' : 'w-8 h-8'} ${multiline ? 'ml-auto' : ''} flex items-center justify-center rounded-full shadow-none transition-colors ${
              isListening ? 'text-white bg-blue-500 hover:bg-blue-600' : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
            }`}
            data-testid={`${testId}-mic`}
          >
            {isTranscribing && !sendQueued
              ? <Loader2 size={chat ? 20 : 16} strokeWidth={1.9} className="animate-spin" />
              : isListening ? <MicOff size={chat ? 20 : 16} strokeWidth={1.9} /> : <Mic size={chat ? 20 : 16} strokeWidth={1.9} />}
          </button>
        )}
        <button
          type="button"
          onClick={send}
          // The composer's send button: open while recording (the click ends
          // the dictation and sends), locked while the transcript is being
          // made, while there is nothing to send, or while the owner is busy;
          // a ring at full strength while it works or waits.
          disabled={busy || isTranscribing || (!isListening && !draft.trim())}
          aria-busy={busy || (sendQueued && isTranscribing) || undefined}
          aria-label={S.send}
          data-tip={S.send}
          data-tip-end=""
          className={`shrink-0 ${chat ? 'w-9 h-9' : 'w-8 h-8'} ${multiline && !supported ? 'ml-auto' : ''} flex items-center justify-center rounded-full bg-blue-600 text-white transition-all hover:bg-blue-700 disabled:opacity-30 disabled:cursor-not-allowed ${
            busy || (sendQueued && isTranscribing) ? 'disabled:opacity-100' : ''
          }`}
          data-testid={`${testId}-send`}
        >
          {busy || (sendQueued && isTranscribing)
            ? <Loader2 size={chat ? 20 : 18} strokeWidth={1.9} className="animate-spin" />
            : <ArrowUp size={chat ? 20 : 18} strokeWidth={2.25} />}
        </button>
      </div>
    </div>
  );
}
