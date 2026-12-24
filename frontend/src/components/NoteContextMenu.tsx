/**
 * components/NoteContextMenu.tsx
 *
 * The right-click menu of a note (design/mockup-note-delete.html, decided
 * 2026-11-21): one row, "Delete note". Everything else a note offers is
 * already the left click (the notes page jumps, the chat line edits), so
 * the menu carries only what the click does not.
 *
 * Anatomy copied from the sidebar's chat menu, nothing new: the same shell
 * classes, an invisible backdrop for outside clicks (more reliable than a
 * window listener, which races the buttons' own handlers), Escape closes.
 * `role="menu"` is the keyboard wiring point (ADR-0011).
 *
 * Hung on `document.body` like the Popover: the transcript's entrance
 * animations leave a `transform` on the line's ancestors, and a `fixed`
 * child of a transformed box is positioned against THAT box, not the
 * viewport — measured 2026-11-21, the menu sat at y = -10 700 px and the
 * backdrop covered only the bubble.
 */

import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Trash2 } from 'lucide-react';
import { useStrings } from '../strings';

interface Props {
  x: number;
  y: number;
  onDelete: () => void;
  onClose: () => void;
}

export function NoteContextMenu({ x, y, onDelete, onClose }: Props) {
  const S = useStrings().noteMenu;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal(
    <>
      <div
        className="fixed inset-0 z-40"
        data-testid="note-menu-backdrop"
        onClick={onClose}
        onContextMenu={(e) => { e.preventDefault(); onClose(); }}
      />
      <div
        role="menu"
        data-testid="note-menu"
        className="fixed z-50 bg-white border border-gray-200 rounded-lg shadow-lg py-1 min-w-[140px]"
        style={{ left: x, top: y }}
      >
        <button
          type="button"
          role="menuitem"
          data-testid="note-menu-delete"
          onClick={() => { onDelete(); onClose(); }}
          className="w-full flex items-center gap-2 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-100 whitespace-nowrap"
        >
          <Trash2 size={13} />
          {S.deleteNote}
        </button>
      </div>
    </>,
    document.body,
  );
}
