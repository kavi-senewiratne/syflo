/**
 * components/DeleteHighlightDialog.tsx
 *
 * The question before a mark is deleted from the selection popup
 * (design/mockup-highlight-popup-full.html §02, decided 2026-11-20). It only
 * appears when the deletion takes something with it — a note — or leaves
 * something behind — a linked chat; a bare mark deletes without a question,
 * because re-selecting and picking the color again is faster than a modal.
 * Anatomy: components/DeleteDialog.tsx (shared with "Delete chat?" and
 * "Delete note?").
 */

import { DeleteDialog } from './DeleteDialog';
import { useStrings } from '../strings';

interface Props {
  text: string;
  hasNote: boolean;
  hasLinkedChat: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function DeleteHighlightDialog({ text, hasNote, hasLinkedChat, onCancel, onConfirm }: Props) {
  const S = useStrings().deleteHighlightDialog;
  const lines = [hasNote ? S.removedWithNote : S.removed];
  if (hasLinkedChat) lines.push(S.chatStays);
  return (
    <DeleteDialog
      title={S.title}
      text={text}
      lines={lines}
      cancelLabel={S.cancel}
      deleteLabel={S.delete}
      testId="delete-highlight-dialog"
      confirmTestId="confirm-delete-highlight"
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}
