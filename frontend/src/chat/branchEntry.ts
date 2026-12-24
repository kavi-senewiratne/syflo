/**
 * chat/branchEntry.ts
 *
 * Which door the user came through into a branch (user report 2026-11-22:
 * "control barrier functions" is marked in the paper AND in the root chat,
 * the branch was born from the paper, the user arrived through the chat mark,
 * and "Branch from" jumped back into the paper).
 *
 * A branch may have several anchors — the PDF highlight it was born from and
 * a chat-text mark with the same passage. The back link no longer picks by a
 * fixed rank (PDF first); it follows the anchor the user last entered through.
 * The entry is remembered per branch in localStorage, so it survives a reload;
 * tree and mind-map clicks leave it untouched (they are not a door, the last
 * one used stays), and before any door was used the birth anchor decides.
 */

import type { Chat, NoteHighlightKind } from '../types';

export type BranchEntry =
  | { kind: NoteHighlightKind; highlightId: string }
  // A branch-word link in a parent message (markdown/branchLinks.ts): no mark
  // of its own, the message it sits in is the way back.
  | { kind: 'word'; chatId: string; messageId: string };

const STORAGE_KEY = 'syflo.branchEntry';

export function loadBranchEntries(): Map<string, BranchEntry> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Map();
    const parsed = JSON.parse(raw) as Record<string, BranchEntry>;
    return new Map(Object.entries(parsed));
  } catch {
    return new Map();
  }
}

export function saveBranchEntries(entries: Map<string, BranchEntry>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    /* private window, blocked storage — the session keeps its map */
  }
}

/**
 * The same passage in two surfaces rarely matches byte for byte: the chat
 * says "Control Barrier Functions (CBF)", the paper "control barrier
 * functions". Case, surrounding quotes/punctuation, whitespace runs and a
 * trailing parenthesised abbreviation are not differences in passage.
 */
export function normalizePassage(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s*\([^()]*\)\s*$/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s"'„“”‚‘’«»([]+|[\s"'„“”‚‘’«»)\].,;:!?]+$/g, '')
    .trim();
}

/** The child branch already opened from this passage, if any. */
export function findChildByPassage(children: Chat[] | undefined, text: string): Chat | null {
  const wanted = normalizePassage(text);
  if (!wanted || !children) return null;
  return (
    children.find((c) => {
      const word = c.parent_word ?? '';
      return normalizePassage(word) === wanted
        || (c.parent_word_display ? normalizePassage(c.parent_word_display) === wanted : false);
    }) ?? null
  );
}
