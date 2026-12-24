/**
 * chat/branchSource.ts
 *
 * Where the source of a branch lives — the one passage it was opened from.
 * Two callers share this decision (2026-08-02):
 *   - the "Branched from" quote in the branch header
 *   - a click on a mind-map node (user request 2026-08-02: a node click must
 *     also jump to the spot in the PDF / in the parent chat, not just switch
 *     chats)
 *
 * Both anchor kinds point at their branch from the opposite side: a PDF
 * highlight via `chatId`, a chat-text highlight via `childChatId`. When a
 * branch has both, the door the user last came through wins (`entry`,
 * chat/branchEntry.ts, 2026-11-22); without a remembered door the PDF wins —
 * with a source attached, the PDF is what the user is looking at.
 */

import type { Highlight, HighlightColor, MessageHighlight } from '../types';
import type { BranchEntry } from './branchEntry';

export type BranchSourceJump =
  | { kind: 'pdf'; highlightId: string }
  | {
      kind: 'chat';
      chatId: string;
      messageId: string;
      startOffset: number;
      endOffset: number;
      color: HighlightColor;
      highlightId: string;
    }
  // A branch-word link was the door: back to its message, no mark to flash.
  | { kind: 'message'; chatId: string; messageId: string };

interface Sources {
  /** PDF highlights of the tree (as loaded for the PDF pane). */
  pdfHighlights: Highlight[];
  /** Chat-text highlights of the branch's PARENT chat. */
  parentHighlights: MessageHighlight[];
}

const chatJump = (h: MessageHighlight): BranchSourceJump => ({
  kind: 'chat',
  chatId: h.chatId,
  messageId: h.messageId,
  startOffset: h.startOffset,
  endOffset: h.endOffset,
  color: h.color,
  highlightId: h.id,
});

export function branchSourceJump(
  branchChatId: string,
  { pdfHighlights, parentHighlights }: Sources,
  entry: BranchEntry | null = null,
): BranchSourceJump | null {
  // The remembered door first — but only while its mark still exists and
  // still belongs to this branch (a deleted mark falls back to the rank).
  if (entry?.kind === 'pdf') {
    const h = pdfHighlights.find((x) => x.id === entry.highlightId && x.chatId === branchChatId);
    if (h) return { kind: 'pdf', highlightId: h.id };
  } else if (entry?.kind === 'chat') {
    const h = parentHighlights.find((x) => x.id === entry.highlightId && x.childChatId === branchChatId);
    if (h) return chatJump(h);
  } else if (entry?.kind === 'word') {
    return { kind: 'message', chatId: entry.chatId, messageId: entry.messageId };
  }

  const pdf = pdfHighlights.find((h) => h.chatId === branchChatId);
  if (pdf) return { kind: 'pdf', highlightId: pdf.id };

  const chat = parentHighlights.find((h) => h.childChatId === branchChatId);
  if (chat) return chatJump(chat);
  return null;
}
