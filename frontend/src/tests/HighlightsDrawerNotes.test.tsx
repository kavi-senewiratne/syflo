/**
 * HighlightsDrawerNotes.test.tsx
 *
 * Notes in the highlights drawer (design/mockup-notes.html §02, 2026-11-20):
 * - a mark with a note shows the note under its quote
 * - the "With note" chip appears only when a note exists, and narrows the
 *   list to the marks that carry one — on top of the color chips
 */

import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { api } from '../api';
import { HighlightsDrawer } from '../components/HighlightsDrawer';
import { _resetTreeHighlightsCacheForTests } from '../hooks/useTreeHighlights';
import { _resetLabelsCacheForTests } from '../hooks/useLabels';
import type { TreeHighlight } from '../types';

vi.mock('../api', () => ({
  api: {
    listTreeHighlights: vi.fn(),
    getHighlightLabels: vi.fn(),
  },
}));

const items: TreeHighlight[] = [
  {
    kind: 'pdf', id: 'h-1', color: 'yellow', text: 'CB-MCTS', paperId: 'paper-1',
    pageNumber: 3, rects: [{ left: 10, top: 20, width: 100, height: 14 }],
    chatId: null, createdAt: '2026-07-16T10:00:00.000Z', updatedAt: '2026-07-16T10:00:00.000Z',
    note: 'Compare with my baseline.',
  },
  {
    kind: 'pdf', id: 'h-2', color: 'yellow', text: 'page five insight', paperId: 'paper-1',
    pageNumber: 5, rects: [{ left: 10, top: 20, width: 100, height: 14 }],
    chatId: null, createdAt: '2026-07-17T10:00:00.000Z', updatedAt: '2026-07-17T10:00:00.000Z',
    note: null,
  },
  {
    kind: 'chat', id: 'mh-1', color: 'orange', text: 'annealed', chatId: 'branch-1',
    chatTitle: 'entropy bonus', childChatId: null, messageId: 'msg-1', startOffset: 22, endOffset: 30,
    createdAt: '2026-07-19T10:00:00.000Z', updatedAt: '2026-07-19T10:00:00.000Z',
  },
];

const noop = () => {};

function renderDrawer(list: TreeHighlight[]) {
  vi.mocked(api.listTreeHighlights).mockResolvedValue(list);
  return render(
    <HighlightsDrawer
      chatId="root"
      onClose={noop}
      onJump={noop}
      onItemContextMenu={noop}
    />,
  );
}

beforeEach(() => {
  _resetTreeHighlightsCacheForTests();
  _resetLabelsCacheForTests();
  vi.mocked(api.getHighlightLabels).mockResolvedValue({ yellow: null, green: null, blue: null, pink: null, orange: null });
});

describe('HighlightsDrawer — notes', () => {
  it('shows the note under the quote of the mark that has one', async () => {
    renderDrawer(items);
    await waitFor(() => expect(screen.getByTestId('drawer-note-h-1')).toBeInTheDocument());
    expect(screen.getByTestId('drawer-note-h-1')).toHaveTextContent('Compare with my baseline.');
    expect(screen.queryByTestId('drawer-note-h-2')).toBeNull();
    expect(screen.queryByTestId('drawer-note-mh-1')).toBeNull();
  });

  it('the "With note" chip counts the noted marks and narrows the list to them', async () => {
    renderDrawer(items);
    const chip = await screen.findByTestId('drawer-filter-note');
    expect(chip).toHaveTextContent('With note');
    expect(chip).toHaveTextContent('1');
    expect(chip).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(chip);
    expect(chip).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('CB-MCTS')).toBeInTheDocument();
    expect(screen.queryByText('page five insight')).toBeNull();
    expect(screen.queryByText('annealed')).toBeNull();
    fireEvent.click(chip);
    expect(screen.getByText('annealed')).toBeInTheDocument();
  });

  it('no chip while no mark carries a note', async () => {
    renderDrawer(items.map((i) => ({ ...i, note: null })));
    await screen.findByText('CB-MCTS');
    expect(screen.queryByTestId('drawer-filter-note')).toBeNull();
  });
});
