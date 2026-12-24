/**
 * components/ProgressEdgeBar.tsx
 *
 * The progress edge (design/mockup-pdf-outline.html §09, decision C6,
 * 2026-11-20): one slim row under a column header that names where the
 * reader is, with a 5 px edge beneath it that is split into one segment per
 * top-level item and filled up to the reading position. The row opens the
 * list of items as a menu; a segment of the edge jumps straight to its item.
 *
 * Shared by the PDF pane (sections of the paper) and the chat column
 * (questions of the chat) — one component, so both edges look and behave the
 * same. Hidden entirely when there is nothing to list: an action that does
 * not apply is hidden, never disabled (docs/STYLE.md).
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { overflowTip, clearOverflowTip } from '../overflowTip';

export interface EdgeItem {
  key: string;
  label: ReactNode;
  // Plain text of the label, for the segment's accessible name and tip.
  text: string;
  // 1 = top level; deeper items indent in the menu and share their parent's segment.
  level: number;
}

export interface EdgeSegmentView {
  // Index of the item that starts this segment.
  index: number;
  weight: number;
}

interface Props {
  items: EdgeItem[];
  activeIndex: number;
  // The parent of the active item (shown before it in the row), if any.
  parentIndex?: number;
  segments: EdgeSegmentView[];
  activeSegment: number;
  // 0..1 — how much of the active segment is already read.
  segmentFraction: number;
  // "3 / 8": position of the active segment among the segments.
  counter: string;
  // Accessible name of the list (e.g. "Outline", "Questions in this chat").
  menuLabel: string;
  onJump: (index: number) => void;
  // Prefix for data-testid / data-focus-item: "pdf-outline", "chat-questions".
  id: string;
}

export function ProgressEdgeBar({
  items,
  activeIndex,
  parentIndex,
  segments,
  activeSegment,
  segmentFraction,
  counter,
  menuLabel,
  onJump,
  id,
}: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const activeItemRef = useRef<HTMLButtonElement>(null);

  // Escape and a click outside close the menu — the mousedown listener is
  // attached on the next tick so the opening click cannot close it again.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    const t = window.setTimeout(() => document.addEventListener('mousedown', onDown), 0);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(t);
      document.removeEventListener('mousedown', onDown);
    };
  }, [open]);

  useEffect(() => {
    if (open) activeItemRef.current?.scrollIntoView({ block: 'nearest' });
  }, [open]);

  if (items.length === 0) return null;

  const active = activeIndex >= 0 ? items[activeIndex] : undefined;
  const parent = parentIndex !== undefined && parentIndex >= 0 ? items[parentIndex] : undefined;
  const totalWeight = segments.reduce((sum, s) => sum + s.weight, 0) || 1;
  const topLevel = Math.min(...items.map((i) => i.level));
  const jump = (index: number) => {
    setOpen(false);
    onJump(index);
  };

  return (
    <div ref={rootRef} className="relative z-20 shrink-0" data-testid={`${id}-edge`}>
      <button
        type="button"
        data-testid={`${id}-bar`}
        data-focus-item={id}
        aria-haspopup="menu"
        aria-expanded={open}
        // The row shows the active item on one line; a cut label gets the
        // app's Kurzinfo bubble on hover with the full text (user request
        // 2026-11-21, same recipe as the sidebar rows). Opening the menu drops
        // the bubble — the menu shows the full text itself.
        {...overflowTip(active?.text, { wide: true })}
        onClick={(e) => {
          clearOverflowTip(e.currentTarget);
          setOpen((o) => !o);
        }}
        className={`flex w-full items-center gap-1.5 px-4 py-1 text-left text-[11.5px] text-gray-500 transition-colors hover:bg-gray-50 ${
          open ? 'bg-gray-50' : 'bg-white'
        }`}
      >
        {parent && (
          <>
            <span className="min-w-0 truncate">{parent.label}</span>
            <ChevronRight size={12} className="shrink-0 text-gray-400" aria-hidden="true" />
          </>
        )}
        <span data-overflow-label="" className="min-w-0 truncate font-medium text-gray-700" data-testid={`${id}-current`}>
          {active?.label}
        </span>
        <span className="ml-auto shrink-0 tabular-nums text-gray-400" data-testid={`${id}-counter`}>
          {counter}
        </span>
        <ChevronDown size={12} className="shrink-0 text-gray-400" aria-hidden="true" />
      </button>

      {/* The edge: one segment per top-level item, a 2 px gap between them;
          read segments and the read part of the active one carry the accent. */}
      <div className="relative flex h-[5px] w-full gap-[2px] bg-white" data-testid={`${id}-track`}>
        {segments.map((seg, k) => {
          const fill = k < activeSegment ? 1 : k === activeSegment ? segmentFraction : 0;
          const item = items[seg.index];
          return (
            <button
              key={item?.key ?? seg.index}
              type="button"
              aria-label={item?.text}
              data-tip={item?.text}
              data-tip-below=""
              data-testid={`${id}-segment-${k}`}
              onClick={() => jump(seg.index)}
              style={{ flexBasis: `${(seg.weight / totalWeight) * 100}%` }}
              className="relative h-full min-w-[3px] overflow-hidden bg-gray-200"
            >
              {fill > 0 && (
                // syflo-edge-fill: the fill is a 5 px edge, not a button —
                // index.css strips the themes' accent-button skin (border,
                // inset line, offset shadow) that every bg-blue-600 gets.
                <span
                  className="syflo-edge-fill absolute inset-y-0 left-0 bg-blue-600"
                  style={{ width: `${fill * 100}%` }}
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>

      {open && (
        <div
          role="menu"
          aria-label={menuLabel}
          data-testid={`${id}-menu`}
          // Never wider than the column it hangs under: the chat column is often
          // narrower than 24rem, and a menu that runs past its edge is cut off
          // (seen 2026-11-20 in the running app).
          className="absolute left-4 top-full z-40 mt-1 max-h-[60vh] w-max min-w-[14rem] max-w-[min(24rem,calc(100%-2rem))] overflow-y-auto rounded-xl border border-gray-100 bg-white py-1 shadow-2xl"
        >
          {items.map((item, i) => {
            const isActive = i === activeIndex;
            return (
              <button
                key={item.key}
                ref={isActive ? activeItemRef : undefined}
                type="button"
                role="menuitem"
                aria-current={isActive ? 'true' : undefined}
                data-focus-item={`${id}-item-${i}`}
                data-testid={`${id}-item-${i}`}
                // A cut row shows the whole question in the Kurzinfo bubble
                // (user request 2026-11-22) — fixed-placed, so the menu's
                // scroll box does not clip it.
                data-overflow-label=""
                {...overflowTip(item.text, { wide: true })}
                onClick={() => jump(i)}
                style={{ paddingLeft: `${0.75 + Math.max(0, Math.min(item.level - topLevel, 2)) * 0.75}rem` }}
                className={`block w-full truncate py-1.5 pr-3 text-left text-[12.5px] transition-colors ${
                  isActive ? 'bg-blue-50 font-semibold text-blue-700' : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
