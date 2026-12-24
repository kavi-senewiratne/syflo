import { describe, it, expect } from 'vitest';
import { branchSourceJump } from '../chat/branchSource';
import type { Highlight, MessageHighlight } from '../types';

const pdfHighlight = (id: string, chatId: string | null): Highlight => ({
  id,
  paperId: 'paper-1',
  color: 'pink',
  text: 'we scale the dot products',
  pageNumber: 4,
  rects: [],
  chatId,
  createdAt: '2026-08-01T00:00:00.000Z',
  updatedAt: '2026-08-01T00:00:00.000Z',
});

const chatHighlight = (id: string, childChatId: string | null): MessageHighlight => ({
  id,
  messageId: 'm1',
  chatId: 'root',
  childChatId,
  startOffset: 0,
  endOffset: 11,
  text: 'eight heads',
  color: 'yellow',
  createdAt: '2026-08-01T00:00:00.000Z',
  updatedAt: '2026-08-01T00:00:00.000Z',
});

describe('branchSourceJump', () => {
  it('points at the PDF highlight a branch was opened from', () => {
    const jump = branchSourceJump('branch', {
      pdfHighlights: [pdfHighlight('h1', 'other'), pdfHighlight('h2', 'branch')],
      parentHighlights: [],
    });
    expect(jump).toEqual({ kind: 'pdf', highlightId: 'h2' });
  });

  it('points at the chat-text highlight when there is no PDF one', () => {
    const jump = branchSourceJump('branch', {
      pdfHighlights: [],
      parentHighlights: [chatHighlight('mh1', 'branch')],
    });
    expect(jump).toEqual({
      kind: 'chat',
      chatId: 'root',
      messageId: 'm1',
      startOffset: 0,
      endOffset: 11,
      color: 'yellow',
      highlightId: 'mh1',
    });
  });

  it('prefers the PDF highlight when a branch has both', () => {
    const jump = branchSourceJump('branch', {
      pdfHighlights: [pdfHighlight('h2', 'branch')],
      parentHighlights: [chatHighlight('mh1', 'branch')],
    });
    expect(jump).toMatchObject({ kind: 'pdf' });
  });

  it('returns null for a branch opened without a highlight', () => {
    // "Open as new chat" without a colour has no source to jump to — the
    // click then only switches chats, as before (mockup-mindmap-lens-final
    // §03).
    expect(branchSourceJump('branch', { pdfHighlights: [], parentHighlights: [] })).toBeNull();
  });
});

describe('branchSourceJump with a remembered door (2026-11-22)', () => {
  it('follows the chat mark the user entered through although the PDF would rank first', () => {
    const jump = branchSourceJump(
      'branch',
      { pdfHighlights: [pdfHighlight('h2', 'branch')], parentHighlights: [chatHighlight('mh1', 'branch')] },
      { kind: 'chat', highlightId: 'mh1' },
    );
    expect(jump).toMatchObject({ kind: 'chat', highlightId: 'mh1' });
  });

  it('falls back to the rank when the remembered mark is gone or belongs elsewhere', () => {
    const sources = { pdfHighlights: [pdfHighlight('h2', 'branch')], parentHighlights: [chatHighlight('mh1', 'other')] };
    expect(branchSourceJump('branch', sources, { kind: 'chat', highlightId: 'gone' })).toEqual({ kind: 'pdf', highlightId: 'h2' });
    expect(branchSourceJump('branch', sources, { kind: 'chat', highlightId: 'mh1' })).toEqual({ kind: 'pdf', highlightId: 'h2' });
  });
});

describe('branchSourceJump with a branch-word link as the door', () => {
  it('leads back to the message the link sat in', () => {
    const jump = branchSourceJump(
      'branch',
      { pdfHighlights: [pdfHighlight('h2', 'branch')], parentHighlights: [] },
      { kind: 'word', chatId: 'root', messageId: 'm7' },
    );
    expect(jump).toEqual({ kind: 'message', chatId: 'root', messageId: 'm7' });
  });
});
