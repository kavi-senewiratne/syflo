/**
 * NoteLine.tsx
 *
 * A free `/note` in the transcript (design/mockup-notes.html §01b, decided
 * 2026-11-20): a quiet line between the bubbles — note icon, the word
 * "Note", the text — in the weight of a branch trace, never of a message.
 * Click opens the text in the one NoteField of the app; Enter, the check or
 * leaving the field saves, an emptied text deletes the note. The field
 * closes after the check's saved receipt (onSaved), not on the save itself.
 */

import { useState } from 'react';
import { StickyNote } from 'lucide-react';
import { NoteField } from '../NoteField';
import { NoteContextMenu } from '../NoteContextMenu';
import { useStrings } from '../../strings';
import type { Note } from '../../types';
import type { useVoiceInput } from '../../hooks/useVoiceInput';

interface Props {
  notes: Note[];
  onUpdate: (id: string, text: string) => void | Promise<void>;
  onDelete?: (id: string) => void | Promise<void>;
  voiceRecorderFactory?: Parameters<typeof useVoiceInput>[0]['recorderFactory'];
}

export function NoteLine({ notes, onUpdate, onDelete, voiceRecorderFactory }: Props) {
  const S = useStrings().chatArea;
  const [editingId, setEditingId] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  if (notes.length === 0) return null;
  return (
    <div className="flex flex-col gap-1.5" data-testid="note-line-group">
      {notes.map((note) =>
        editingId === note.id ? (
          <div key={note.id} data-testid={`note-line-${note.id}`} data-editing="true">
            <NoteField
              value={note.text}
              autoFocus
              onSave={(text) => {
                // A deletion takes the line away; a saved text stays open for
                // the receipt and closes through onSaved.
                if (text === '') setEditingId(null);
                return onUpdate(note.id, text);
              }}
              onSaved={() => setEditingId(null)}
              onEscape={() => setEditingId(null)}
              voiceRecorderFactory={voiceRecorderFactory}
              testId={`note-field-${note.id}`}
            />
          </div>
        ) : (
          <button
            key={note.id}
            type="button"
            data-testid={`note-line-${note.id}`}
            data-tip={S.noteLineEdit}
            onClick={() => setEditingId(note.id)}
            onContextMenu={onDelete ? (e) => { e.preventDefault(); setMenu({ id: note.id, x: e.clientX, y: e.clientY }); } : undefined}
            data-menu-open={menu?.id === note.id ? 'true' : undefined}
            // Left rule instead of a bubble: a note is the reader's margin,
            // not a turn in the conversation.
            className={`group flex w-full items-start gap-2 border-l-2 py-0.5 pl-3 text-left text-[12.5px] leading-snug transition-colors hover:border-blue-300 hover:text-gray-700 ${menu?.id === note.id ? 'border-blue-300 text-gray-700' : 'border-gray-200 text-gray-500'}`}
          >
            <StickyNote size={12} className={`mt-0.5 shrink-0 group-hover:text-blue-600 ${menu?.id === note.id ? 'text-blue-600' : 'text-gray-400'}`} />
            <span className="min-w-0 whitespace-pre-wrap">
              <span className="font-semibold text-gray-700">{S.noteLineLabel}</span>
              {' · '}
              {note.text}
            </span>
          </button>
        ),
      )}
      {menu && onDelete && (
        <NoteContextMenu
          x={menu.x}
          y={menu.y}
          onDelete={() => { void onDelete(menu.id); }}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}
