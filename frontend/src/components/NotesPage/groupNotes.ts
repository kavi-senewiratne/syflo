/**
 * components/NotesPage/groupNotes.ts
 *
 * Grouping of the all-notes list by tree, newest activity first — shared by
 * the page and the sidebar's tree list, so both columns agree on the order.
 * Its own module so the page file exports only the component.
 */

import type { NoteOverviewItem } from '../../types';

export interface NoteGroup {
  rootChatId: string;
  title: string;
  kind: NoteOverviewItem['rootKind'];
  items: NoteOverviewItem[];
}

export function groupNotes(items: NoteOverviewItem[]): NoteGroup[] {
  const map = new Map<string, NoteGroup>();
  for (const item of items) {
    let g = map.get(item.rootChatId);
    if (!g) {
      g = { rootChatId: item.rootChatId, title: item.rootTitle, kind: item.rootKind, items: [] };
      map.set(item.rootChatId, g);
    }
    g.items.push(item);
  }
  return [...map.values()].sort((a, b) => {
    const la = a.items[0]?.updatedAt ?? '';
    const lb = b.items[0]?.updatedAt ?? '';
    return la < lb ? 1 : la > lb ? -1 : 0;
  });
}

