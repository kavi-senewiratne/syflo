/**
 * chat/noteLines.ts
 *
 * Where a free `/note` line goes in the transcript (design/mockup-notes.html
 * §01b, 2026-11-20). Same idea as chat/branchTrace.ts: a note has no
 * passage, so it is drawn at the point in TIME it was written — right after
 * `anchorMessageId`, the last message that existed back then. A note whose
 * anchor is gone (empty chat, deleted message) opens the transcript.
 */

import type { Note } from '../types';

export interface NoteLineGroups {
  leading: Note[];
  byMessageId: Map<string, Note[]>;
}

export function groupNoteLines(notes: Note[] | undefined, messageIds: Iterable<string>): NoteLineGroups {
  const known = new Set(messageIds);
  const leading: Note[] = [];
  const byMessageId = new Map<string, Note[]>();
  const sorted = [...(notes ?? [])]
    .filter((n) => n.highlightId === null)
    .sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
  for (const note of sorted) {
    const anchor = note.anchorMessageId;
    if (anchor && known.has(anchor)) {
      const list = byMessageId.get(anchor);
      if (list) list.push(note);
      else byMessageId.set(anchor, [note]);
    } else {
      leading.push(note);
    }
  }
  return { leading, byMessageId };
}
