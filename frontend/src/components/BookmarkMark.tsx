/**
 * components/BookmarkMark.tsx
 *
 * The bookmark on a source page (ADR-0022, mockup-resume §02/§03/§06): a
 * filled Bookmark symbol in the left margin at the dropped height and the
 * owner's card beside it: at once after the drop (with the note field inside
 * the card, 2026-12-14), after the arrival film on the next open, and on a
 * click on the symbol, which folds the card open and shut (mockup §11,
 * 2026-12-15). Folded, only the symbol stays.
 *
 * One component for two surfaces: inside a PDF page wrapper (top as a
 * fraction of the page height, so zoom moves nothing) and over the HTML
 * frame (top/left/width in pixels, re-reported by the bridge on scroll).
 * `hangUp`: near the foot, the card hangs upward instead of being cut.
 */

import { Bookmark } from 'lucide-react';
import { useStrings } from '../strings';

interface Props {
  /** CSS top of the line: a percentage string (PDF) or pixels (HTML). */
  top: string | number;
  left?: number;
  width?: number;
  hangUp: boolean;
  flash: boolean;
  card?: React.ReactNode;
  /** A click on the symbol folds the card open and shut (mockup §11, 2026-12-15). */
  onToggle?: () => void;
  /** pdf-bookmark / html-bookmark — the sub ids follow (`-mark`, `-card-slot`). */
  testId?: string;
}

export function BookmarkMark({ top, left, width, hangUp, flash, card, onToggle, testId = 'pdf-bookmark' }: Props) {
  const S = useStrings().bookmark;
  return (
    <div
      // The theme's UI font, named explicitly: on a pdf.js page the wrapper sits
      // under the page's own font rules and would otherwise render serif.
      className="pointer-events-none absolute z-20 [font-family:var(--syflo-font-ui)]"
      style={{ top, left: left ?? 0, right: width === undefined ? 0 : undefined, width }}
      data-testid={testId}
      data-top={typeof top === 'number' ? Math.round(top) : top}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-label={S.jumpTip}
        aria-expanded={Boolean(card)}
        data-testid={`${testId}-mark`}
        data-flash={flash ? 'true' : undefined}
        style={flash ? ({ '--flash-color': 'var(--color-blue-600, #2563EB)' } as React.CSSProperties) : undefined}
        className={`pointer-events-auto absolute left-2 top-0 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-blue-600 transition-colors hover:bg-blue-50 ${flash ? 'syflo-hl-flash' : ''}`}
      >
        <Bookmark size={18} className="fill-current" />
      </button>
      {card && (
        <div
          // Capped to the pane and scrollable: a card taller than the view
          // (a long verdict) must not run past the bottom (user, 2026-12-11).
          className="pointer-events-auto absolute left-10 w-[338px] max-h-[min(70vh,560px)] overflow-y-auto pr-2 pb-2"
          style={hangUp ? { bottom: 14 } : { top: 14 }}
          data-testid={`${testId}-card-slot`}
        >
          {card}
        </div>
      )}
    </div>
  );
}
