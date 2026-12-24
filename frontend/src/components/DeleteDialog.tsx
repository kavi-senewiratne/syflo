/**
 * components/DeleteDialog.tsx
 *
 * The one question before something is deleted — "Delete chat?" in the
 * sidebar set the anatomy (2026-11-20), the mark and the note reuse it:
 * title, the thing in a clamped quote card, one consequence line per thing
 * that applies, Cancel and a red Delete. Escape and a click on the veil
 * cancel. Every delete asks (user rule 2026-11-22: "always ask first").
 */

import { useEffect, useRef, type ReactNode } from 'react';
import { MathText, plainMathText } from './MathText';
import { overflowTip } from '../overflowTip';

interface Props {
  title: string;
  text: string;
  lines: ReactNode[];
  cancelLabel: string;
  deleteLabel: string;
  testId: string;
  confirmTestId: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function DeleteDialog({ title, text, lines, cancelLabel, deleteLabel, testId, confirmTestId, onCancel, onConfirm }: Props) {
  // Registered ONCE. The popup behind this dialog closes on the same Escape
  // and re-renders the app before this listener's turn; a listener re-attached
  // on every render would be the "removed" one by then and skipped by the
  // browser — the press closed the popup and left the dialog standing
  // (Playwright, 2026-11-20). A ref keeps the latest callback instead.
  const cancelRef = useRef(onCancel);
  cancelRef.current = onCancel;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancelRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  const titleId = `${testId}-title`;

  return (
    <div
      data-overlay
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-labelledby={titleId}
        data-testid={testId}
        className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 pt-6 pb-2">
          <h3 id={titleId} className="text-base font-semibold text-gray-900 mb-1.5">
            {title}
          </h3>
          <div className="bg-gray-50 border border-gray-200 rounded-lg px-3 py-2.5 mb-3" {...overflowTip(plainMathText(text), { wide: true })}>
            <p data-overflow-label="" className="text-sm text-gray-700 leading-snug line-clamp-2">
              "<MathText text={text} />"
            </p>
          </div>
          <p className="text-sm text-gray-500 leading-relaxed">
            {lines.map((line, i) => (
              <span key={i}>
                {i > 0 && <br />}
                {line}
              </span>
            ))}
          </p>
        </div>
        <div className="flex gap-2 px-6 pb-5 pt-4 justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-100 transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            data-testid={confirmTestId}
            className="px-4 py-2 rounded-lg text-sm font-medium text-white bg-red-600 hover:bg-red-700 transition-colors"
          >
            {deleteLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
