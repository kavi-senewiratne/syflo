/**
 * components/NotesPage/index.tsx
 *
 * ONE page with every note of every tree (design/mockup-notes.html §03,
 * decided 2026-11-20). It takes the middle column while the sidebar's note
 * button is active; the sidebar lists the trees and a click there scrolls
 * this page to the tree's section (`focusRootId`), which glows briefly.
 *
 * Cards: the note first (the reader's words, full ink), the quoted passage
 * under it in gray italics (missing on a `/note`), then the source line and
 * the day. Click opens the chat and jumps to the passage — the same landing
 * as a drawer card. Search narrows over note AND quote. Right-click opens
 * the one-row note menu (design/mockup-note-delete.html, 2026-11-21): the
 * card keeps its hover look while the menu is open.
 */

import { useEffect, useMemo, useState } from 'react';
import { Code, FileText, MessageSquare, Search, StickyNote, TvMinimalPlay } from 'lucide-react';
import { MathText, hasMath, plainMathText } from '../MathText';
import { overflowTip } from '../../overflowTip';
import { formatDuration } from '../../video/format';
import { useStrings } from '../../strings';
import type { HighlightColor, NoteOverviewItem } from '../../types';
import { groupNotes } from './groupNotes';
import { NoteContextMenu } from '../NoteContextMenu';

// Left bar per color — literal classes, like the drawer (highlight colors are
// product constants, not theme tokens). Gray for a free note.
const BAR_BG: Record<HighlightColor | 'none', string> = {
  yellow: 'before:bg-[#CA8A04]',
  green: 'before:bg-[#16A34A]',
  blue: 'before:bg-[#2563EB]',
  pink: 'before:bg-[#DB2777]',
  orange: 'before:bg-[#EA580C]',
  none: 'before:bg-gray-300',
};

function formatDay(iso: string, locale: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString(locale, { day: 'numeric', month: 'short' });
}

function KindIcon({ kind, size = 10 }: { kind: NoteOverviewItem['rootKind']; size?: number }) {
  if (kind === 'pdf') return <FileText size={size} className="shrink-0" />;
  if (kind === 'video') return <TvMinimalPlay size={size} className="shrink-0" />;
  if (kind === 'html') return <Code size={size} className="shrink-0" />;
  return <MessageSquare size={size} className="shrink-0" />;
}

interface Props {
  items: NoteOverviewItem[];
  loading?: boolean;
  focusRootId?: string | null;
  // Bumped by the owner on every sidebar click, so the same tree scrolls again.
  focusTick?: number;
  onJump: (item: NoteOverviewItem) => void;
  onDelete?: (item: NoteOverviewItem) => void;
}

export function NotesPage({ items, loading = false, focusRootId = null, focusTick = 0, onJump, onDelete }: Props) {
  const [menu, setMenu] = useState<{ item: NoteOverviewItem; x: number; y: number } | null>(null);
  const S = useStrings().notesPage;
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (n) => n.text.toLowerCase().includes(q) || (n.quote ?? '').toLowerCase().includes(q),
    );
  }, [items, query]);
  const groups = useMemo(() => groupNotes(filtered), [filtered]);

  // The sidebar's click: scroll the section into view and let it glow. The
  // glow is on while the current pick is fresh (its tick not yet expired by
  // the timer); a new pick carries a new tick and starts it again.
  const [expiredTick, setExpiredTick] = useState(-1);
  const flashId = focusRootId && focusTick !== expiredTick ? focusRootId : null;
  useEffect(() => {
    if (!focusRootId) return;
    const el = document.querySelector<HTMLElement>(`[data-note-group="${focusRootId}"]`);
    el?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    const t = window.setTimeout(() => setExpiredTick(focusTick), 1400);
    return () => window.clearTimeout(t);
  }, [focusRootId, focusTick]);

  const sourceLine = (item: NoteOverviewItem): string => {
    const loc = item.location;
    if (item.highlightKind === 'pdf' && loc && 'pageNumber' in loc) return S.pdfSource(loc.pageNumber);
    if (item.highlightKind === 'transcript' && loc && 'startSeconds' in loc) {
      const mark = formatDuration(loc.startSeconds) ?? '';
      return loc.source === 'chapter' ? S.chapterSource(mark) : S.transcriptSource(mark);
    }
    if (item.highlightKind === 'html' && loc && 'section' in loc) return S.htmlSource(loc.section);
    if (item.highlightKind === 'chat') return S.chatSource(item.chatTitle);
    return `${S.chatSource(item.chatTitle)} · ${S.freeNote}`;
  };

  return (
    <div
      data-testid="notes-page"
     
      className="flex h-full w-full flex-col overflow-hidden bg-white"
    >
      <div className="border-b border-gray-100 px-6 pt-4 pb-3">
        <h2 className="mb-3 flex items-center gap-2 text-[13px] font-semibold text-gray-900">
          <StickyNote size={15} className="text-gray-400" />
          {S.title}
          <span className="font-medium text-gray-400">· {items.length}</span>
        </h2>
        {/* Standard dialog field, no microphone (user decision 2026-11-20). */}
        <div className="flex max-w-[28rem] items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-1.5 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/15">
          <Search size={13} className="shrink-0 text-gray-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={S.searchPlaceholder}
            aria-label={S.searchPlaceholder}
            className="min-w-0 flex-1 bg-transparent py-1 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none"
            data-testid="notes-search"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-4">
        {!loading && items.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
            <StickyNote size={22} className="text-gray-300" />
            <p className="max-w-sm text-[13px] leading-relaxed text-gray-400">{S.empty}</p>
          </div>
        )}
        {items.length > 0 && filtered.length === 0 && (
          <p className="mt-8 text-center text-[13px] text-gray-400">{S.noMatches}</p>
        )}
        <div className="max-w-[36rem]">
          {groups.map((group) => (
            <section
              key={group.rootChatId}
              data-note-group={group.rootChatId}
              data-flash={flashId === group.rootChatId ? 'true' : undefined}
              className={`mb-4 rounded-xl ${flashId === group.rootChatId ? 'syflo-hl-flash' : ''}`}
              style={
                flashId === group.rootChatId
                  ? ({ '--flash-color': 'var(--color-blue-600, #2563EB)' } as React.CSSProperties)
                  : undefined
              }
            >
              <h3 className="mb-2 flex items-center gap-1.5 px-1 text-[10.5px] font-semibold uppercase tracking-wider text-gray-500" {...overflowTip(plainMathText(group.title))}>
                <KindIcon kind={group.kind} />
                <span data-overflow-label="" className={`min-w-0 ${hasMath(group.title) ? 'syflo-math-fade' : 'truncate'}`}>
                  <MathText text={group.title} />
                </span>
                <span className="shrink-0 whitespace-nowrap font-medium normal-case tracking-normal text-gray-400">· {group.items.length}</span>
              </h3>
              {group.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  data-focus-item={`note-${item.id}`}
                  data-testid={`note-card-${item.id}`}
                  // "Open note" stands on the card; a cut quote or source line
                  // swaps in its full text while hovered (data-tip-idle).
                  data-tip={S.openNote}
                  data-tip-idle={S.openNote}
                  {...overflowTip(item.quote ? plainMathText(item.quote) : undefined)}
                  onClick={() => onJump(item)}
                  onContextMenu={onDelete ? (e) => { e.preventDefault(); setMenu({ item, x: e.clientX, y: e.clientY }); } : undefined}
                  data-menu-open={menu?.item.id === item.id ? 'true' : undefined}
                  className={`relative mb-2 w-full rounded-lg border bg-white py-2.5 pl-4 pr-3 text-left transition-all hover:-translate-y-px hover:border-gray-200 hover:shadow-sm ${menu?.item.id === item.id ? 'border-gray-200 shadow-sm -translate-y-px' : 'border-gray-100'} before:absolute before:bottom-2.5 before:left-1.5 before:top-2.5 before:w-[3px] before:rounded-sm before:opacity-55 before:content-[''] ${BAR_BG[item.color ?? 'none']}`}
                >
                  <span className="block whitespace-pre-wrap text-[13px] leading-normal text-gray-900">{item.text}</span>
                  {item.quote && (
                    <span data-overflow-label="" className="mt-1 line-clamp-2 block text-xs italic leading-normal text-gray-500">
                      „<MathText text={item.quote} />“
                    </span>
                  )}
                  <span className="mt-1.5 flex min-w-0 items-center gap-1.5 text-[10.5px] font-medium text-gray-400">
                    <span data-overflow-label={plainMathText(sourceLine(item))} className={`min-w-0 ${hasMath(item.chatTitle) ? 'syflo-math-fade' : 'truncate'}`}>
                      <MathText text={sourceLine(item)} />
                    </span>
                    <span className="ml-auto shrink-0 font-normal">{formatDay(item.createdAt, S.dateLocale)}</span>
                  </span>
                </button>
              ))}
            </section>
          ))}
        </div>
      </div>
      {menu && onDelete && (
        <NoteContextMenu
          x={menu.x}
          y={menu.y}
          onDelete={() => onDelete(menu.item)}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}
