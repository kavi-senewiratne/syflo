/**
 * components/ChatArea/BookmarkLine.tsx
 *
 * The bookmark in the transcript (ADR-0022, mockup-resume §11, 2026-12-15):
 * the branch line's anatomy — hairline, pill, hairline — with the Bookmark
 * symbol ALONE. The note lives in the card, not on the line (user,
 * 2026-12-15: "zugeklappt sehen wir nur das Symbol und keinen Text"); the
 * pill is the button that folds the card open and shut. No time chip
 * anywhere (user decision 2026-12-11). The flash is the branch line's
 * (3 × 0.45 s, accent token, so every theme recolors it).
 */

import { Bookmark } from 'lucide-react';
import { useStrings } from '../../strings';

interface Props {
  /** The card is open: the pill reads as pressed. */
  open?: boolean;
  onToggle?: () => void;
  flash?: boolean;
}

export function BookmarkLine({ open = false, onToggle, flash = false }: Props) {
  const S = useStrings().bookmark;

  return (
    <div className="flex h-6 items-center gap-2" data-testid="bookmark-line">
      <span className="h-px flex-1 bg-gray-200" />
      <button
        type="button"
        onClick={onToggle}
        aria-label={S.jumpTip}
        aria-expanded={open}
        data-testid="bookmark-pill"
        data-flash={flash ? 'true' : undefined}
        style={flash ? ({ '--flash-color': 'var(--color-blue-600, #2563EB)' } as React.CSSProperties) : undefined}
        className={`flex h-6 shrink-0 items-center rounded-full bg-gray-100 px-2.5 text-gray-500 transition-colors hover:bg-gray-200 ${flash ? 'syflo-hl-flash' : ''}`}
      >
        <Bookmark size={13} className="shrink-0 fill-current text-blue-600" />
      </button>
      <span className="h-px flex-1 bg-gray-200" />
    </div>
  );
}
