/**
 * components/DeleteNoteDialog.tsx
 *
 * The question before a note is deleted from its right-click menu
 * (design/mockup-note-delete.html; user rule 2026-11-22: every delete asks
 * first). The note's own words sit in the quote card; a note on a mark
 * says that the mark stays. Anatomy: components/DeleteDialog.tsx.
 */

import { DeleteDialog } from './DeleteDialog';
import { useStrings } from '../strings';

interface Props {
  text: string;
  hasMark: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function DeleteNoteDialog({ text, hasMark, onCancel, onConfirm }: Props) {
  const S = useStrings().deleteNoteDialog;
  const lines = [S.removed];
  if (hasMark) lines.push(S.markStays);
  return (
    <DeleteDialog
      title={S.title}
      text={text}
      lines={lines}
      cancelLabel={S.cancel}
      deleteLabel={S.delete}
      testId="delete-note-dialog"
      confirmTestId="confirm-delete-note"
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}
