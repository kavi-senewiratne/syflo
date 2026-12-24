/**
 * bookmark/useBookmarkDrag.ts
 *
 * The drag of the bookmark symbol (ADR-0022, mockup-resume §01–§03): a
 * pointer drag, not HTML5 drag-and-drop — DnD cannot draw the ghost at an
 * angle, hides the cursor's spot under a browser-made image, and delivers
 * no moves over a cross-origin iframe. With pointer capture on the source
 * button, every move reaches the source itself, wherever the pointer is.
 *
 * The hook returns the state the owner draws from: `dragging`, the ghost's
 * point and the spot under the pointer (drop line). A press that never
 * moves past DRAG_THRESHOLD is a click (`onClick`). Escape cancels.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { resolveDropSpot, type DropSpot } from './dropZones';

const DRAG_THRESHOLD = 4;

export interface DragState {
  x: number;
  y: number;
  spot: DropSpot | null;
}

export function useBookmarkDrag({ onDrop, onClick }: { onDrop: (spot: DropSpot) => void; onClick?: () => void }) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const startRef = useRef<{ x: number; y: number; pointerId: number; moved: boolean } | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const cancelledRef = useRef(false);

  const setBoth = (next: DragState | null) => {
    dragRef.current = next;
    setDrag(next);
  };

  const onPointerDown = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    startRef.current = { x: e.clientX, y: e.clientY, pointerId: e.pointerId, moved: false };
    cancelledRef.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
  }, []);

  const onPointerMove = useCallback((e: React.PointerEvent<HTMLElement>) => {
    const start = startRef.current;
    if (!start || start.pointerId !== e.pointerId || cancelledRef.current) return;
    if (!start.moved) {
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < DRAG_THRESHOLD) return;
      start.moved = true;
    }
    const prev = dragRef.current;
    const spot = resolveDropSpot({ x: e.clientX, y: e.clientY });
    // Same spot, same object — the line stays put instead of re-rendering.
    const keep = prev?.spot && spot && prev.spot.key === spot.key ? prev.spot : spot;
    setBoth({ x: e.clientX, y: e.clientY, spot: keep });
  }, []);

  const finish = useCallback((e: React.PointerEvent<HTMLElement>, dropped: boolean) => {
    const start = startRef.current;
    if (!start || start.pointerId !== e.pointerId) return;
    startRef.current = null;
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    const current = dragRef.current;
    setBoth(null);
    if (cancelledRef.current) return;
    if (!start.moved) {
      if (dropped) onClick?.();
      return;
    }
    if (dropped && current?.spot) onDrop(current.spot);
  }, [onDrop, onClick]);

  const onPointerUp = useCallback((e: React.PointerEvent<HTMLElement>) => finish(e, true), [finish]);
  const onPointerCancel = useCallback((e: React.PointerEvent<HTMLElement>) => finish(e, false), [finish]);

  // While the pointer rests, the spot can still change: the HTML page answers
  // a probe a moment later, a list scrolls under the pointer. Re-resolve a
  // few times a second from the last point.
  useEffect(() => {
    if (!drag) return;
    const id = window.setInterval(() => {
      const cur = dragRef.current;
      if (!cur) return;
      const spot = resolveDropSpot({ x: cur.x, y: cur.y });
      if ((spot?.key ?? null) === (cur.spot?.key ?? null)) return;
      setBoth({ ...cur, spot });
    }, 80);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag !== null]);

  // Escape drops nothing: the symbol returns to its slot.
  useEffect(() => {
    if (!drag) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      cancelledRef.current = true;
      setBoth(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [drag]);

  return {
    drag,
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel },
  };
}
