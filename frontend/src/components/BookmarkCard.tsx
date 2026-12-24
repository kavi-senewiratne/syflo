/**
 * components/BookmarkCard.tsx
 *
 * The card at the bookmark (ADR-0022, mockup-resume §11, decided
 * 2026-12-15): head "Bookmark" with the chevron that folds the card back
 * to the bare symbol, the note, three short coach lines COUNTED by the
 * backend, and the pills.
 *
 * Two moments, one card. Right after the DROP the note FIELD sits where the
 * note will be and ONE pill, "Save", confirms (Enter does the same, Escape
 * lets go): the card closes and only the symbol stays. On every later open
 * (a click on the symbol, the arrival film on the next day) the note is a
 * read-only line and the pills are "Test knowledge n" and "Done"; only then
 * does the head carry the chevron. The head carries NO check any more: the check read as "close" (user, 2026-12-14),
 * so "Done" is a word on a pill, and the chevron is the fold.
 *
 * "Test knowledge n" leaves the card to the owner: the learning map opens
 * with its round, the card keeps waiting here. Reviews happen ONLY on the
 * map; the card asks no question itself (user, 2026-12-15).
 */

import { useEffect, useRef, useState } from 'react';
import { Bookmark, ChevronDown, Loader2 } from 'lucide-react';
import { useStrings } from '../strings';
import { BookmarkNoteField, type BookmarkNoteFieldHandle } from './BookmarkNoteField';
import { CARD_ACTION_BTN } from './ChatArea/cardActionButton';
import type { BookmarkOverview } from '../types';

interface Props {
  overview: BookmarkOverview | null;
  overviewError?: string | null;
  /** The bookmark's note: the field right after the drop, a line later. */
  note?: string;
  /** True right after the drop: the card holds the note FIELD and "Save". */
  noteEditing?: boolean;
  onSaveNote?: (text: string) => void | Promise<void>;
  /** The chevron, "Save", Enter and Escape: the owner folds the card. */
  onCollapse: () => void;
  voiceRecorderFactory?: React.ComponentProps<typeof BookmarkNoteField>['voiceRecorderFactory'];
  onDone: () => void | Promise<void>;
  onTest: () => void;
  className?: string;
  testId?: string;
}

export function BookmarkCard({ overview, overviewError, note, noteEditing = false, onSaveNote, onCollapse, voiceRecorderFactory, onDone, onTest, className = '', testId = 'bookmark-card' }: Props) {
  const S = useStrings().bookmark;
  const [finishing, setFinishing] = useState(false);
  const aliveRef = useRef(true);
  const fieldRef = useRef<BookmarkNoteFieldHandle>(null);
  useEffect(() => () => { aliveRef.current = false; }, []);

  const finish = async () => {
    setFinishing(true);
    try { await onDone(); } finally { if (aliveRef.current) setFinishing(false); }
  };

  return (
    <div
      className={`syflo-coach-in flex flex-col gap-2.5 rounded-xl border border-gray-200 bg-white p-3.5 text-[13px] text-gray-900 shadow-sm ${className}`}
      data-testid={testId}
      data-editing={noteEditing ? 'true' : undefined}
    >
      <div className="flex items-center gap-1.5">
        <Bookmark size={14} className="shrink-0 fill-current text-blue-600" />
        <span className="font-semibold">{S.cardTitle}</span>
        {/* The fold only once the note is saved: before that, "Save" (or
            Escape) is the one way out (user, 2026-12-15: "Aufklappe sollte
            nicht da sein, bevor ich sie speichere"). */}
        {!noteEditing && (
        <button
          type="button"
          onClick={onCollapse}
          aria-label={S.collapse}
          data-tip={S.collapse} data-tip-below="" data-tip-end=""
          data-testid="bookmark-collapse"
          className="ml-auto flex h-7 w-7 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900"
        >
          <ChevronDown size={15} />
        </button>
        )}
      </div>

      {noteEditing ? (
        <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-gray-50 py-1 pl-2.5 pr-1 text-[13px] text-gray-900 transition-[box-shadow] duration-200 has-[[aria-pressed=true]]:ring-2 has-[[aria-pressed=true]]:ring-blue-100" data-testid="bookmark-card-note-field">
          <BookmarkNoteField
            ref={fieldRef}
            value={note ?? ''}
            onSave={(text) => onSaveNote?.(text)}
            onClose={onCollapse}
            placeholder={S.notePlaceholder}
            voiceRecorderFactory={voiceRecorderFactory}
            showSave={false}
            testId="bookmark-note"
          />
        </div>
      ) : note ? (
        <div className="rounded-lg bg-blue-100/40 px-2.5 py-1.5 text-[12.5px] leading-snug" data-testid="bookmark-card-note">
          {note}
        </div>
      ) : null}
      {overviewError && <div className="text-[12px] text-red-600">{overviewError}</div>}
      {overview ? (
        <div className="flex flex-col gap-1.5 text-[12.5px] leading-snug text-gray-700" data-testid="bookmark-overview">
          {overview.questionsThatDay > 0 && (
            <div>
              <b className="font-semibold text-gray-900">{S.overviewQuestionsLead(overview.questionsThatDay)}</b>
              {S.overviewQuestions(overview.questionsThatDay, overview.title, overview.minutes)}
            </div>
          )}
          {overview.lastQuestion && (
            <div>
              <b className="font-semibold text-gray-900">{S.overviewLastLead}</b>
              {S.overviewLast(overview.lastQuestion.text)}
            </div>
          )}
          {overview.candidateCount > 0 && (
            <div>
              <b className="font-semibold text-gray-900">{S.overviewDueLead(overview.candidateCount)}</b>
              {S.overviewDue(overview.candidateCount, overview.dueCount)}
            </div>
          )}
        </div>
      ) : null}
      {noteEditing ? (
        <div className="flex items-center justify-end">
          <button
            type="button"
            // mousedown would blur the field first and save twice over.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => void fieldRef.current?.commit()}
            className={CARD_ACTION_BTN}
            data-testid="bookmark-save"
          >
            {S.save}
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-1.5">
          {overview && overview.candidateCount > 0 && (
            <button type="button" className={CARD_ACTION_BTN} onClick={onTest} data-testid="bookmark-test">
              {S.test(overview.candidateCount)}
            </button>
          )}
          <button
            type="button"
            onClick={() => void finish()}
            aria-busy={finishing || undefined}
            className={CARD_ACTION_BTN}
            data-testid="bookmark-done"
          >
            {finishing && <Loader2 size={12} className="animate-spin" />}
            {S.done}
          </button>
        </div>
      )}
    </div>
  );
}
