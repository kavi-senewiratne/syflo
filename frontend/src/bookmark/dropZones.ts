/**
 * bookmark/dropZones.ts
 *
 * Where a dragged bookmark may land (ADR-0022). Every surface that can hold
 * the bookmark — the chat transcript, the PDF pages, the HTML page, the
 * video transcript — registers ONE resolver: given the pointer, it answers
 * the nearest landing spot inside itself (or null when the pointer is not
 * over it). The drag asks all zones on every move, so the symbol from the
 * chat head may be dropped on the PDF and vice versa; the drop line is drawn
 * at the spot the zone names, in page coordinates.
 *
 * A module-level registry instead of React context: the drag source and
 * the zones sit in different columns under different parents, and a
 * context would have to be threaded through App for each of them.
 */

import type { BookmarkAnchor, BookmarkKind } from '../types';

export interface DropSpot {
  kind: BookmarkKind;
  anchor: BookmarkAnchor;
  /** The line to draw, page coordinates. */
  line: { left: number; top: number; width: number };
  /** Same spot, same key — the line does not re-animate while hovering. */
  key: string;
}

export type DropResolver = (point: { x: number; y: number }) => DropSpot | null;

const zones = new Set<DropResolver>();

export function registerDropZone(resolver: DropResolver): () => void {
  zones.add(resolver);
  return () => { zones.delete(resolver); };
}

export function resolveDropSpot(point: { x: number; y: number }): DropSpot | null {
  for (const resolve of zones) {
    const spot = resolve(point);
    if (spot) return spot;
  }
  return null;
}

/**
 * The gap nearest to `y` between stacked blocks (message rows, transcript
 * blocks): before the first block (index -1) or after block i. Returns the
 * index of the block the spot comes AFTER, and the y of the gap's middle.
 * Shared by the chat and the video transcript, so both snap the same way.
 */
export function nearestGap(rects: DOMRect[], y: number): { after: number; y: number } | null {
  if (rects.length === 0) return null;
  const gaps: { after: number; y: number }[] = [{ after: -1, y: rects[0].top }];
  for (let i = 0; i < rects.length; i++) {
    const next = rects[i + 1];
    gaps.push({ after: i, y: next ? (rects[i].bottom + next.top) / 2 : rects[i].bottom });
  }
  let best = gaps[0];
  for (const g of gaps) if (Math.abs(g.y - y) < Math.abs(best.y - y)) best = g;
  return best;
}
