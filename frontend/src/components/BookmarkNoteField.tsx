/**
 * components/BookmarkNoteField.tsx
 *
 * The note of a bookmark, typed where the bookmark is (ADR-0022,
 * mockup-resume §03/§04): one line of text, the microphone and the check
 * inline — and NO frame of its own. The line's pill and the margin
 * popover ARE the field (user correction 2026-12-11: "Brauchen wir einen
 * inneren Kreis wirklich fürs Eingabefeld?"), so this component draws only
 * the input and its two icon buttons; the owner draws the surface.
 *
 * Saving as in NoteField: Enter and leaving the field save, Escape reverts
 * and closes, the check shows only while there is unsaved text and spins
 * while the save is in flight. The bookmark card draws its own "Save" pill
 * instead of the check (`showSave={false}`, mockup-resume §11, 2026-12-15)
 * and commits through the handle.
 */

import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Check, Loader2, Mic, MicOff } from 'lucide-react';
import { useVoiceInput } from '../hooks/useVoiceInput';
import { useStrings } from '../strings';
import { VoiceWaveform } from './ChatArea/VoiceWaveform';
import { fitTextareaWithFonts } from './fitTextarea';

interface Props {
  value: string;
  onSave: (text: string) => void | Promise<void>;
  /** After a save landed, or Escape: the owner closes the field. */
  onClose: () => void;
  placeholder: string;
  autoFocus?: boolean;
  voiceRecorderFactory?: Parameters<typeof useVoiceInput>[0]['recorderFactory'];
  testId?: string;
  /** Multi-line (the PDF popover) or one line (the chat pill). */
  multiline?: boolean;
  /** False when the owner draws the confirmation itself (the bookmark card's
      "Save" pill, mockup-resume §11 1a, 2026-12-15): no check in the field. */
  showSave?: boolean;
  /** The owner's handle: `commit()` saves and closes, as Enter does. */
  ref?: React.Ref<BookmarkNoteFieldHandle>;
}

export interface BookmarkNoteFieldHandle {
  commit: () => Promise<void>;
}

export function BookmarkNoteField({ value, onSave, onClose, placeholder, autoFocus = true, voiceRecorderFactory, testId = 'bookmark-note-field', multiline = false, showSave = true, ref }: Props) {
  const S = useStrings().noteField;
  const [draft, setDraft] = useState(value);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement & HTMLInputElement>(null);
  const savedRef = useRef(value);
  const closedRef = useRef(false);

  const { isListening, isTranscribing, volume, supported, startListening, stopListening } = useVoiceInput({
    onTranscript: (text) => {
      setDraft((d) => d + (d && !/\s$/.test(d) ? ' ' : '') + text);
      inputRef.current?.focus();
    },
    recorderFactory: voiceRecorderFactory,
  });

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    if (!multiline) return;
    const el = inputRef.current;
    if (!el) return;
    fitTextareaWithFonts(el);
  }, [draft, multiline]);

  const close = () => {
    if (closedRef.current) return;
    closedRef.current = true;
    onClose();
  };

  // Saving while dictating works like sending from the composer (2026-11-20:
  // speak, press Enter, done — no second click on the microphone): the
  // recording stops, and the save runs once the transcript is in the field.
  const pendingCommitRef = useRef(false);
  const commit = async () => {
    if (isListening) { pendingCommitRef.current = true; stopListening(); return; }
    if (isTranscribing) { pendingCommitRef.current = true; return; }
    const text = draft.trim();
    if (text === savedRef.current.trim()) { close(); return; }
    savedRef.current = text;
    setSaving(true);
    // The field closes either way: a failed save must not leave a stuck
    // editor behind (user report 2026-12-11, the field was still open on
    // return and hid the card).
    try { await onSave(text); } catch (err) { console.error('bookmark note not saved', err); } finally { setSaving(false); }
    close();
  };

  useImperativeHandle(ref, () => ({ commit }), [commit]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fires when the transcript landed: `draft` already carries it, because
  // onTranscript and setIsTranscribing(false) share one React batch.
  useEffect(() => {
    if (!isTranscribing && pendingCommitRef.current) {
      pendingCommitRef.current = false;
      void commit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTranscribing]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !(multiline && e.shiftKey)) { e.preventDefault(); void commit(); }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setDraft(value); close(); }
  };

  const dirty = draft.trim() !== savedRef.current.trim();
  // The same microphone as NoteField: 32 px round, filled while listening,
  // shadow-none against the themes' offset shadow inside a field.
  const iconBtn = 'flex h-8 w-8 shrink-0 items-center justify-center rounded-full shadow-none transition-colors';
  const Field = multiline ? 'textarea' : 'input';

  return (
    <>
      {/* Dictation looks the same in every field of the app (NoteField,
          AskField, composer; user 2026-12-15 "Das Design sollte Standard
          sein. Überall."): the wave above the line while listening, the
          field read-only, the microphone filled, the spinner while the
          transcript lands. */}
      {isListening && (
        <div className="w-full" data-testid={`${testId}-waveform-row`}>
          <VoiceWaveform volume={volume} height={28} />
        </div>
      )}
      <Field
        ref={inputRef as never}
        value={draft}
        rows={multiline ? 1 : undefined}
        readOnly={isListening || isTranscribing}
        onChange={(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft(e.target.value)}
        onKeyDown={onKeyDown}
        // Leaving the field saves — unless the leave is a click on this
        // field's own buttons, which take over.
        onBlur={(e: React.FocusEvent) => {
          const next = e.relatedTarget as HTMLElement | null;
          if (next && next.closest(`[data-testid="${testId}"]`)) return;
          void commit();
        }}
        placeholder={isListening ? '' : isTranscribing ? S.transcribing : placeholder}
        aria-label={S.ariaLabel}
        data-testid={`${testId}-input`}
        className={`min-w-0 flex-1 resize-none bg-transparent text-inherit placeholder:text-gray-400 focus:outline-none ${multiline ? 'text-[13px] leading-snug' : 'h-8 text-[13px] leading-none'}`}
      />
      {supported && (
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => (isListening ? stopListening() : startListening())}
          aria-label={isTranscribing ? S.transcribing : isListening ? S.stopRecording : S.startRecording}
          data-tip={isTranscribing ? S.transcribing : isListening ? S.stopRecording : S.startRecording}
          aria-pressed={isListening}
          aria-busy={isTranscribing || undefined}
          disabled={isTranscribing}
          data-testid={`${testId}-mic`}
          className={`${iconBtn} ${isListening ? 'text-white bg-blue-500 hover:bg-blue-600' : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'}`}
        >
          {isTranscribing
            ? <Loader2 size={16} strokeWidth={1.9} className="animate-spin" />
            : isListening
              ? <MicOff size={16} strokeWidth={1.9} />
              : <Mic size={16} strokeWidth={1.9} />}
        </button>
      )}
      {showSave && (dirty || saving) && (
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => void commit()}
          aria-label={saving ? S.saving : S.save}
          aria-busy={saving || undefined}
          data-testid={`${testId}-save`}
          className={`${iconBtn} text-blue-600 hover:text-blue-700 hover:bg-gray-100`}
        >
          {saving ? <Loader2 size={16} strokeWidth={1.9} className="animate-spin" /> : <Check size={16} strokeWidth={1.9} />}
        </button>
      )}
    </>
  );
}
