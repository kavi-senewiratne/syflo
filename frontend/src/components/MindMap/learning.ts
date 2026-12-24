/**
 * components/MindMap/learning.ts
 *
 * Pure helpers of the learning map (ADR-0020): which way a cross link bends,
 * how the review round walks the tree, and how a due date reads. Kept free
 * of React so the layout tests can pin them down.
 */

import type { Chat, MapLink, ReviewRow } from '../../types';

/** Depth of every chat in the given trees, root = 0. */
export function depthMap(chats: Chat[]): Record<string, number> {
  const depth: Record<string, number> = {};
  const walk = (chat: Chat, d: number) => {
    depth[chat.id] = d;
    (chat.children || []).forEach((child) => walk(child, d + 1));
  };
  chats.forEach((root) => walk(root, 0));
  return depth;
}

/** Parent of every chat, null for a root. */
export function parentMap(chats: Chat[]): Record<string, string | null> {
  const parent: Record<string, string | null> = {};
  const walk = (chat: Chat, p: string | null) => {
    parent[chat.id] = p;
    (chat.children || []).forEach((child) => walk(child, chat.id));
  };
  chats.forEach((root) => walk(root, null));
  return parent;
}

/**
 * Row neighbours arc OVER their row (the lane above is card-free), distant
 * pairs arc UNDER the lower one — mockup §05, "Layout". Same depth = top.
 */
export function linkSide(depth: Record<string, number>, a: string, b: string): 'top' | 'bottom' {
  return depth[a] === depth[b] ? 'top' : 'bottom';
}

/** True for a pair the map must never propose or draw: self, or parent–child. */
export function isTreePair(parent: Record<string, string | null>, a: string, b: string): boolean {
  return a === b || parent[a] === b || parent[b] === a;
}

/** Every chat id of the trees in tree order (pre-order, roots excluded). */
export function branchOrder(chats: Chat[]): string[] {
  const order: string[] = [];
  const walk = (chat: Chat, isRoot: boolean) => {
    if (!isRoot) order.push(chat.id);
    (chat.children || []).forEach((child) => walk(child, false));
  };
  chats.forEach((root) => walk(root, true));
  return order;
}

/**
 * The branches a round walks, in tree order: the server's candidate list
 * (due ones, or never-reviewed ones while nothing is due) sorted by the
 * tree, so a round reads top-down and left-to-right like the map.
 */
export function roundOrder(chats: Chat[], candidates: string[]): string[] {
  const wanted = new Set(candidates);
  return branchOrder(chats).filter((id) => wanted.has(id));
}

/** Whole days from `now` to the due date, negative when overdue. */
export function daysUntil(dueAt: string, now: Date = new Date()): number {
  const ms = new Date(dueAt).getTime() - now.getTime();
  return Math.ceil(ms / 86_400_000);
}

/** Which review marker a card wears: due today, or in n days, or none. */
export function dueMarker(
  reviews: ReviewRow[],
  chatId: string,
  now: Date = new Date(),
): { kind: 'today' } | { kind: 'in'; days: number } | null {
  const row = reviews.find((r) => r.chat_id === chatId);
  if (!row) return null;
  const days = daysUntil(row.due_at, now);
  return days <= 0 ? { kind: 'today' } : { kind: 'in', days };
}

/** Confirmed links only — the rejected ones exist to stop re-proposals. */
export function confirmedLinks(links: MapLink[]): MapLink[] {
  return links.filter((l) => l.state === 'confirmed');
}

/** Short day label in the App language: "22 Nov" / "22. Nov." */
export function shortDate(iso: string, language: 'en' | 'de'): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(language === 'de' ? 'de-DE' : 'en-GB', { day: 'numeric', month: 'short' });
}

/** The user's questions across the tree — what the coach hint counts. */
export function countQuestions(chats: Chat[]): number {
  let n = 0;
  const walk = (chat: Chat) => {
    // message_count counts both roles; a chat is question + answer pairs.
    n += Math.ceil((chat.message_count ?? 0) / 2);
    (chat.children || []).forEach(walk);
  };
  chats.forEach(walk);
  return n;
}

// How far a cross link rises above (or sinks below) the cards, and where its
// label sits, measured from the card edge. Tuned in the running app
// (2026-12-05): the lane above a row holds the parent's trunk 58 px over the
// card and the one-line edge labels right above it, so the pill sits at 40 px
// — between the two. Below a row the children's trunk runs 26 px under the
// card and the next row's labels start at ~58 px, so the pill sits at 44 px.
export const LINK_ARC = {
  top: { lift: 54, labelAt: 40 },
  bottom: { lift: 58, labelAt: 44 },
} as const;

/**
 * Two arcs on the same side of the row share the trunk line, and their label
 * pills landed on top of each other (found by Playwright 2026-12-05: the X of
 * the lower pill could not be clicked). Each further arc on a side takes the
 * next lane, one pill height (26 px) plus a hair further out. ROW_GAP (84)
 * holds two lanes above a row: lane 1 ends at 82 px, just under the band
 * above (measured 2026-12-05: 2 px below the root card at 60 % zoom).
 */
export const LINK_LANE = 28;

/** Lane per link: the n-th link on a side rides n lanes further out. */
export function assignLanes<T extends { side: 'top' | 'bottom' }>(links: T[]): (T & { lane: number })[] {
  const count = { top: 0, bottom: 0 };
  return links.map((l) => ({ ...l, lane: count[l.side]++ }));
}

export interface Box { x: number; y: number; w: number; h: number }

/** The bezier of a cross-link arc and where its label sits. */
export function linkGeometry(a: Box, b: Box, side: 'top' | 'bottom', lane = 0, base = LINK_ARC[side]) {
  const arc = { lift: base.lift + lane * LINK_LANE, labelAt: base.labelAt + lane * LINK_LANE };
  const up = side === 'top';
  const ax = a.x + a.w / 2;
  const bx = b.x + b.w / 2;
  const ay = up ? a.y : a.y + a.h;
  const by = up ? b.y : b.y + b.h;
  const edge = up ? Math.min(ay, by) : Math.max(ay, by);
  const cy = up ? edge - arc.lift : edge + arc.lift;
  const path = `M ${ax},${ay} C ${ax},${cy} ${bx},${cy} ${bx},${by}`;
  const labelX = (ax + bx) / 2;
  const labelY = up ? edge - arc.labelAt : edge + arc.labelAt;
  return { path, labelX, labelY };
}
