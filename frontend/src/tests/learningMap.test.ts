import { describe, it, expect } from 'vitest';
import {
  branchOrder, daysUntil, depthMap, dueMarker, isTreePair, linkSide, parentMap, roundOrder,
} from '../components/MindMap/learning';
import type { Chat, ReviewRow } from '../types';

const chat = (id: string, parent_id: string | null, children: Chat[] = []): Chat => ({
  id, title: id, parent_id, parent_word: null, created_at: '2026-12-01T00:00:00Z', children,
});

// root → a (→ a1), b
const tree = (): Chat[] => [chat('root', null, [chat('a', 'root', [chat('a1', 'a')]), chat('b', 'root')])];

describe('learning map helpers', () => {
  it('arcs row neighbours over the row and distant pairs under it', () => {
    const depth = depthMap(tree());
    expect(linkSide(depth, 'a', 'b')).toBe('top');
    expect(linkSide(depth, 'a1', 'b')).toBe('bottom');
  });

  it('never pairs a branch with itself or its parent', () => {
    const parent = parentMap(tree());
    expect(isTreePair(parent, 'a', 'a1')).toBe(true);
    expect(isTreePair(parent, 'a1', 'a')).toBe(true);
    expect(isTreePair(parent, 'a', 'a')).toBe(true);
    expect(isTreePair(parent, 'a', 'b')).toBe(false);
  });

  it('walks a round in tree order, roots excluded', () => {
    expect(branchOrder(tree())).toEqual(['a', 'a1', 'b']);
    expect(roundOrder(tree(), ['b', 'a1', 'ghost'])).toEqual(['a1', 'b']);
  });

  it('reads a due date as today or in n days', () => {
    const now = new Date('2026-12-05T10:00:00Z');
    const rows: ReviewRow[] = [
      { chat_id: 'a', due_at: '2026-12-05T00:00:00Z', interval_days: 3, reviewed_at: '', last_verdict: 'right' },
      { chat_id: 'b', due_at: '2026-12-08T10:00:00Z', interval_days: 3, reviewed_at: '', last_verdict: 'partial' },
    ];
    expect(dueMarker(rows, 'a', now)).toEqual({ kind: 'today' });
    expect(dueMarker(rows, 'b', now)).toEqual({ kind: 'in', days: 3 });
    expect(dueMarker(rows, 'zzz', now)).toBeNull();
    expect(daysUntil('2026-12-04T10:00:00Z', now)).toBe(-1);
  });
});

import { linkGeometry, LINK_ARC, LINK_LANE, assignLanes } from '../components/MindMap/learning';

describe('cross-link geometry', () => {
  const a = { x: 0, y: 100, w: 220, h: 80 };
  const b = { x: 300, y: 100, w: 220, h: 80 };
  it('arcs over the row with the pill between the edge labels and the trunk', () => {
    const g = linkGeometry(a, b, 'top');
    expect(g.path).toBe(`M 110,100 C 110,${100 - LINK_ARC.top.lift} 410,${100 - LINK_ARC.top.lift} 410,100`);
    expect(g.labelY).toBe(100 - LINK_ARC.top.labelAt);
    expect(g.labelX).toBe(260);
  });
  it('arcs under the lower card for a distant pair', () => {
    const low = { ...b, y: 300 };
    const g = linkGeometry(a, low, 'bottom');
    expect(g.path.startsWith('M 110,180 C 110,438')).toBe(true);
    expect(g.labelY).toBe(380 + LINK_ARC.bottom.labelAt);
  });
  it('rides one lane further out per extra arc on the same side, so pills never stack', () => {
    const lanes = assignLanes([{ side: 'top' }, { side: 'bottom' }, { side: 'top' }, { side: 'top' }]);
    expect(lanes.map((l) => l.lane)).toEqual([0, 0, 1, 2]);
    const g = linkGeometry(a, b, 'top', 1);
    expect(g.labelY).toBe(100 - LINK_ARC.top.labelAt - LINK_LANE);
    expect(g.path).toContain(`110,${100 - LINK_ARC.top.lift - LINK_LANE}`);
  });
});
