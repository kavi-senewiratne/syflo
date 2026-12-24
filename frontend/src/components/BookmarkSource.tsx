/**
 * components/BookmarkSource.tsx
 *
 * The bookmark symbol at the right end of a column head (ADR-0022,
 * mockup-resume §00, variant A): a 16 px Lucide Bookmark, gray at rest,
 * filled in the accent while the tree has a bookmark. Dragged, it leaves a
 * dashed empty slot behind and travels under the pointer at −8°; the spot it
 * would land on shows the drop line. A plain click on the filled symbol
 * jumps to the bookmark.
 *
 * Ghost and drop line are portaled to <body>: the heads sit in columns
 * with overflow-hidden, and the line may lie in the OTHER column.
 */

import { createPortal } from 'react-dom';
import { Bookmark } from 'lucide-react';
import { useBookmarkDrag } from '../bookmark/useBookmarkDrag';
import type { DropSpot } from '../bookmark/dropZones';
import { useStrings } from '../strings';

interface Props {
  active: boolean;
  onDrop: (spot: DropSpot) => void;
  onJump?: () => void;
  focusItem: string;
  testId?: string;
}

export function BookmarkSource({ active, onDrop, onJump, focusItem, testId = 'bookmark-source' }: Props) {
  const S = useStrings().bookmark;
  const { drag, handlers } = useBookmarkDrag({ onDrop, onClick: active ? onJump : undefined });
  const dragging = drag !== null;

  return (
    <>
      <button
        type="button"
        {...handlers}
        data-focus-item={focusItem}
        data-testid={testId}
        data-active={active ? 'true' : undefined}
        data-dragging={dragging ? 'true' : undefined}
        data-tip={dragging ? undefined : active ? S.jumpTip : S.dragTip} data-tip-below="" data-tip-end=""
        aria-label={active ? S.jumpTip : S.dragTip}
        className={`flex h-8 w-8 shrink-0 touch-none items-center justify-center rounded-lg transition-colors ${
          dragging
            ? 'border border-dashed border-gray-300'
            : active
              ? 'text-blue-600 hover:bg-blue-50'
              : 'text-gray-400 hover:bg-gray-100 hover:text-gray-700'
        }`}
        style={{ cursor: dragging ? 'grabbing' : 'grab' }}
      >
        {!dragging && <Bookmark size={16} className={active ? 'fill-current' : undefined} />}
      </button>
      {drag && createPortal(
        <>
          <div
            aria-hidden="true"
            data-testid="bookmark-ghost"
            className="pointer-events-none fixed z-[200] text-blue-600"
            style={{ left: drag.x + 6, top: drag.y + 4, rotate: '-8deg' }}
          >
            <Bookmark size={18} className="fill-current drop-shadow-sm" />
          </div>
          {drag.spot && (
            <div
              aria-hidden="true"
              data-testid="bookmark-drop-line"
              data-kind={drag.spot.kind}
              // The accent via the variable, not the utility: the themes restyle
              // `.bg-blue-600` into their button skins (Mushroom turns a 2 px line
              // into a navy-bordered gold block, user report 2026-12-11).
              className="pointer-events-none fixed z-[190] h-0.5"
              style={{ left: drag.spot.line.left, top: drag.spot.line.top - 1, width: drag.spot.line.width, background: 'var(--color-blue-600)' }}
            >
              <span className="absolute -left-1 -top-1 h-2.5 w-2.5" style={{ borderRadius: 9999, background: 'var(--color-blue-600)' }} />
            </div>
          )}
        </>,
        document.body,
      )}
    </>
  );
}
