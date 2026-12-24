/**
 * components/NoteField.tsx
 *
 * The one note field of the app (design/mockup-notes.html §01, decided
 * 2026-11-20): the standard dialog field — gray-200 border, rounded-xl,
 * focus ring, NO shadow (only the composer carries one) — with the
 * dictation microphone inside on the right. While recording, the same
 * VoiceWaveform as above the composer appears above the field, the field
 * glows in the accent and the microphone fills; after stopping, the button
 * shows a ring until Whisper's text has landed.
 *
 * Saving: Enter saves (Shift+Enter breaks the line), and so does leaving
 * the field — a note typed in the popup must not die with the popup. A
 * check button next to the microphone makes the save visible (user request
 * 2026-11-21, mockup §01c B3): it slides in only while there is unsaved,
 * non-empty text, wears the microphone's gray — the two icon buttons of one
 * field share one anatomy — and shows a ring while the save is in flight.
 * An emptied text shows no check: Enter or leaving still deletes the note.
 * After the save lands the field answers for one beat (450 ms, the app's
 * flash beat): the caret leaves the field (a saved note is done, not being
 * typed — user report 2026-11-21: "das Tippsymbol sollte verschwinden") and
 * the check pops once in the pressed wash, labelled "Saved" — then it slides
 * out. The field itself does not glow (user decision 2026-11-21: "das Feld
 * sollte nicht glühen"). Without that beat a quick save looked like nothing
 * happened. `onSaved` fires after the beat, so an owner that closes the
 * field (the note line) closes it after the receipt, not before.
 * An empty text means "delete the note" (the parent decides).
 * Used by the selection popup and by the note line in the transcript.
 */

import { useEffect, useRef, useState } from 'react';
import { Check, Loader2, Mic, MicOff } from 'lucide-react';
import { useVoiceInput } from '../hooks/useVoiceInput';
import { VoiceWaveform } from './ChatArea/VoiceWaveform';
import { useStrings } from '../strings';
import { fitTextareaWithFonts } from './fitTextarea';

/** One flash beat (docs/STYLE.md §7): how long the saved receipt stays. */
const RECEIPT_MS = 450;

interface Props {
  value: string;
  onSave: (text: string) => void | Promise<void>;
  placeholder?: string;
  autoFocus?: boolean;
  // Escape with an unchanged text: let the owner close (the popup's own
  // Escape handling); with a changed text it just reverts to `value`.
  onEscape?: () => void;
  /** After a save has landed and its receipt was shown. */
  onSaved?: (text: string) => void;
  voiceRecorderFactory?: Parameters<typeof useVoiceInput>[0]['recorderFactory'];
  testId?: string;
}

export function NoteField({
  value,
  onSave,
  placeholder,
  autoFocus = false,
  onEscape,
  onSaved,
  voiceRecorderFactory,
  testId = 'note-field',
}: Props) {
  const S = useStrings().noteField;
  const [draft, setDraft] = useState(value);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  // The text last handed to the owner. Enter saves, and the blur that
  // follows (the popup closing, a chat switch) must not save it again.
  const [savedText, setSavedText] = useState(value);
  // A new value from the owner (another note, a reload) replaces the draft —
  // during render, the React way to derive state from a prop change.
  const [seenValue, setSeenValue] = useState(value);
  // True while the owner's onSave promise is pending — the check shows a ring.
  const [isSaving, setIsSaving] = useState(false);
  // True for one beat after a save landed — the check shows the receipt.
  const [justSaved, setJustSaved] = useState(false);
  const receiptTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (receiptTimer.current) clearTimeout(receiptTimer.current); }, []);
  // The receipt takes the caret with it. Done here, after React has stored
  // the saved text: a blur inside commit() would re-run commit with the
  // stale savedText and save the same text twice.
  useEffect(() => {
    if (justSaved) textareaRef.current?.blur();
  }, [justSaved]);
  if (value !== seenValue) {
    setSeenValue(value);
    setDraft(value);
    setSavedText(value);
  }

  // Dictation lands at the caret like in the composer — appended, with a
  // space when the draft does not already end in one.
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

  // Grow with the text, like the composer: one line at rest, more when it
  // wraps. Measured, never guessed.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    fitTextareaWithFonts(el);
  }, [draft]);

  const commit = () => {
    const text = draft.trim();
    if (text === savedText.trim()) return;
    setSavedText(text);
    // An emptied note is a deletion: the owner takes the field away, no
    // receipt to show.
    if (text === '') {
      void onSave(text);
      return;
    }
    setIsSaving(true);
    void Promise.resolve(onSave(text)).finally(() => {
      setIsSaving(false);
      setJustSaved(true);
      if (receiptTimer.current) clearTimeout(receiptTimer.current);
      receiptTimer.current = setTimeout(() => {
        setJustSaved(false);
        onSaved?.(text);
      }, RECEIPT_MS);
    });
  };

  // The check is an action only while it can do something: unsaved text that
  // is not empty (an emptied note is deleted by Enter or blur, as before).
  // It stays through the ring and the receipt so the save has a place to show.
  const dirty = draft.trim() !== '' && draft.trim() !== savedText.trim();
  const showCheck = dirty || isSaving || justSaved;

  return (
    <div data-testid={testId}>
      {isListening && (
        <div className="mb-2" data-testid="note-waveform-row">
          <VoiceWaveform volume={volume} height={28} />
        </div>
      )}
      <div
        // Border and ring move together on one 200 ms clock, so the focus
        // ring fades when the receipt takes the caret away.
        className={`flex items-end gap-2 bg-white border pl-3 pr-3 py-2 rounded-xl transition-[color,background-color,border-color,box-shadow] duration-200 ${
          isListening
            ? 'border-blue-300 ring-2 ring-blue-100'
            : 'border-gray-200 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/15'
        }`}
      >
        <textarea
          ref={textareaRef}
          value={draft}
          rows={1}
          autoFocus={autoFocus}
          readOnly={isListening || isTranscribing}
          placeholder={isListening ? '' : isTranscribing ? S.transcribing : placeholder ?? S.placeholder}
          aria-label={S.ariaLabel}
          // The field owns Escape (revert, or hand it to the owner). Without
          // this the keyboard navigation's capture listener blurred the field
          // on Escape, and the blur SAVED the emptied draft — the note was
          // deleted instead of restored (found in the running app 2026-11-21).
          data-owns-escape="true"
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              commit();
              return;
            }
            if (e.key === 'Escape') {
              if (draft !== value) {
                e.stopPropagation();
                setDraft(value);
                return;
              }
              onEscape?.();
            }
          }}
          className="flex-1 min-w-0 resize-none bg-transparent py-1 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none"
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
            // shadow-none on purpose: the themes hang a hard offset shadow on
            // every filled accent surface, and inside a field that shadow
            // ran over the field's own edge (user screenshot 2026-11-20).
            className={`shrink-0 w-8 h-8 flex items-center justify-center rounded-full shadow-none transition-colors ${
              isListening
                ? 'text-white bg-blue-500 hover:bg-blue-600'
                : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
            }`}
            data-testid={`${testId}-mic`}
          >
            {isTranscribing
              ? <Loader2 size={16} strokeWidth={1.9} className="animate-spin" />
              : isListening
                ? <MicOff size={16} strokeWidth={1.9} />
                : <Mic size={16} strokeWidth={1.9} />}
          </button>
        )}
        {/* Right of the microphone (mockup §01c). Always in the DOM so width and opacity can slide (the button
            transition list in index.css carries width, margin, opacity);
            hidden it takes no space, no focus and no click. No overflow-hidden:
            it would clip the data-tip bubble (user report 2026-11-21). */}
        <button
          type="button"
          // Keep the caret in the textarea: a blur here would save first and
          // pull the button away from under the pointer before the click.
          onMouseDown={(e) => e.preventDefault()}
          onClick={commit}
          aria-label={isSaving ? S.saving : justSaved ? S.saved : S.save}
          data-tip={showCheck ? (isSaving ? S.saving : justSaved ? S.saved : S.save) : undefined}
          aria-hidden={!showCheck}
          aria-busy={isSaving || undefined}
          tabIndex={showCheck ? 0 : -1}
          disabled={isSaving || justSaved}
          // The receipt wears the pressed look (wash + ink), no color — icon
          // buttons show state without color (TASTE 2026-11-20).
          className={`shrink-0 h-8 flex items-center justify-center rounded-full transition-colors ${
            justSaved
              ? 'bg-gray-100 text-gray-900 disabled:text-gray-900 syflo-receipt-pop'
              : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100 disabled:text-gray-600 disabled:hover:bg-transparent'
          } ${showCheck ? 'w-8 opacity-100' : 'w-0 -ml-2 opacity-0 pointer-events-none'}`}
          data-testid={`${testId}-save`}
          data-visible={showCheck ? 'true' : 'false'}
          data-state={isSaving ? 'saving' : justSaved ? 'saved' : dirty ? 'dirty' : 'clean'}
        >
          {isSaving
            ? <Loader2 size={16} strokeWidth={1.9} className="animate-spin" />
            : <Check size={16} strokeWidth={1.9} />}
        </button>
      </div>
    </div>
  );
}
