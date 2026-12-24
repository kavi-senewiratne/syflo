/**
 * components/MindMap/MapHeader.tsx
 *
 * The map's header row (design/mockup-learning-map.html §08, variant A, user
 * decision 2026-12-05): four equal chips on the left, nothing on the right.
 *   Marks       — a menu chip; the highlight kinds that used to be a row of
 *                 chips (KindFilterBar) now live in its menu. Multi-select,
 *                 "All" clears. The chip names the chosen lens.
 *   Links       — toggles the cross-link layer (ADR-0020 E).
 *   Test        — starts a review round over the due branches; while a round
 *                 runs the chip carries its progress and the X that ends it.
 *   Coach       — opens the Lern-Coach column on the right.
 * Chip anatomy is the one KindFilterBar established: accent border + bold
 * when on, never a filled surface.
 */

import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Eye, GraduationCap, Link2, ListChecks, Loader2, Sparkles, X } from 'lucide-react';
import { CARD_ACTION_BTN } from '../ChatArea/cardActionButton';
import { HIGHLIGHT_COLORS } from '../../types';
import type { HighlightColor, HighlightLabels } from '../../types';
import { useStrings } from '../../strings';

// Deep tones of the five highlight colours — identity colours, see KIND_BAR.
const DOT: Record<HighlightColor, string> = {
  yellow: '#CA8A04',
  green: '#16A34A',
  blue: '#2563EB',
  pink: '#DB2777',
  orange: '#EA580C',
};

const METER_MAX = 8;

// The count beside a chip's label stays gray in BOTH states (user, 2026-12-15:
// a second, lighter accent next to the bold label read as a leftover — "dieses
// helle Blau ist noch da"; b chosen: gray like the unpressed chips).
export const CHIP = (on: boolean) =>
  `flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-[3px] text-[11px] transition-all ${
    on ? 'border-blue-600 text-blue-700 font-bold' : 'border-gray-200 text-gray-700 font-medium hover:bg-gray-50'
  }`;

interface Props {
  labels: HighlightLabels;
  counts: Record<HighlightColor, number> & { total: number };
  selected: Set<HighlightColor>;
  onToggleKind: (color: HighlightColor) => void;
  onClearKinds: () => void;
  linksOn: boolean;
  linksFixed: number;
  linksFresh: number;
  onToggleLinks: () => void;
  // "Suggest more": one model call that proposes up to three links.
  onPropose: () => void;
  proposing: boolean;
  // True for a beat after a call that found nothing: the pill says so itself.
  noProposals: boolean;
  // Review round: how many branches are due, and the running round if any.
  dueCount: number;
  round: { at: number; total: number } | null;
  canTest: boolean;
  onStartRound: () => void;
  onEndRound: () => void;
  coachOpen: boolean;
  onToggleCoach: () => void;
}

export function MapHeader({
  labels, counts, selected, onToggleKind, onClearKinds,
  linksOn, linksFixed, linksFresh, onToggleLinks, onPropose, proposing, noProposals,
  dueCount, round, canTest, onStartRound, onEndRound,
  coachOpen, onToggleCoach,
}: Props) {
  const S = useStrings().learningMap;
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const filtering = selected.size > 0;
  const kinds = HIGHLIGHT_COLORS.filter((color) => counts[color] > 0);

  // Escape and a click outside close the menu (listener attached on the next
  // tick, so the opening click does not close it again). The mousedown runs in
  // the capture phase: React Flow's pane (d3-zoom) stops propagation of its
  // mousedown, so a bubbling listener never hears a click on the canvas.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false); };
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const id = window.setTimeout(() => {
      document.addEventListener('keydown', onKey);
      document.addEventListener('mousedown', onClick, true);
    }, 0);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick, true);
    };
  }, [menuOpen]);

  // What the marks chip says: "All 16" or the chosen kinds.
  const lens = filtering
    ? [...selected].map((c) => labels[c]).join(', ')
    : `${S.marksAll} ${counts.total}`;

  return (
    <div
      data-testid="mindmap-header"
      className="flex flex-wrap items-center gap-1.5 border-b border-gray-200 bg-white px-3 py-2"
    >
      <div ref={menuRef} className="relative">
        <button
          type="button"
          // The chip row is the map's top row: ↑ from the root node reaches it
          // (ADR-0011).
          data-focus-item="map-marks"
          data-testid="mindmap-marks-chip"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((o) => !o)}
          className={CHIP(filtering || menuOpen)}
        >
          <Eye size={11} />
          {S.marks} <span className="text-gray-400 font-normal">{lens}</span>
          <ChevronDown size={10} className="opacity-60" />
        </button>
        {menuOpen && (
          <div
            role="menu"
            data-testid="mindmap-marks-menu"
            className="absolute left-0 top-full z-40 mt-1 flex min-w-[200px] w-max flex-col rounded-[10px] border border-gray-200 bg-white p-1 shadow-lg"
          >
            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={!filtering}
              onClick={() => { onClearKinds(); setMenuOpen(false); }}
              className={`flex items-center gap-2 rounded-md px-2.5 py-1.5 text-[12.5px] ${!filtering ? 'bg-gray-100 font-semibold' : 'hover:bg-gray-50'}`}
            >
              <Check size={11} className={!filtering ? '' : 'opacity-0'} />
              {S.marksAll}
              <span className="ml-auto font-normal text-gray-400">{counts.total}</span>
            </button>
            <div className="my-1 h-px bg-gray-200" />
            {kinds.map((color) => {
              const on = selected.has(color);
              return (
                <button
                  key={color}
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={on}
                  data-testid={`mindmap-marks-${color}`}
                  onClick={() => onToggleKind(color)}
                  className={`flex items-center gap-2 rounded-md px-2.5 py-1.5 text-[12.5px] ${on ? 'bg-gray-100 font-semibold' : 'hover:bg-gray-50'}`}
                >
                  <span className="h-2 w-2 shrink-0 rounded-[3px]" style={{ background: DOT[color] }} />
                  {labels[color]}
                  <span className="ml-auto font-normal text-gray-400">{counts[color]}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <span className="mx-1 h-4 w-px bg-gray-200" />

      <button
        type="button"
        data-focus-item="map-links"
        data-testid="mindmap-links-chip"
        aria-pressed={linksOn}
        onClick={onToggleLinks}
        className={CHIP(linksOn)}
      >
        <Link2 size={11} />
        {S.links}
        <span className="text-gray-400 font-normal">
          {S.linksState(linksFixed, linksFresh)}
        </span>
      </button>

      {round ? (
        <span
          data-testid="mindmap-test-chip"
          className={`${CHIP(true)} pr-1.5`}
        >
          <ListChecks size={11} />
          {S.test}
          <span className="text-gray-400 font-normal">{S.roundOf(round.at, round.total)}</span>
          {/* The segment meter only while it stays a glance: a round over a
              whole tree (16 and more) would be a ruler across the bar. */}
          {round.total <= METER_MAX && (
            <span className="flex gap-[3px]" aria-hidden>
              {Array.from({ length: round.total }, (_, i) => (
                // The accent via the variable, not `bg-blue-600`: the themes
                // restyle that utility into their button skins (Mushroom gave
                // each 5 px segment a navy border and an offset shadow,
                // user report 2026-12-14).
                <i key={i} className="block h-[5px] w-3.5 rounded-[2px]" style={{ background: i < round.at ? 'var(--color-blue-600)' : 'var(--color-gray-200)' }} data-testid="round-progress-segment" />
              ))}
            </span>
          )}
          <button
            type="button"
            data-testid="mindmap-end-round"
            onClick={onEndRound}
            aria-label={S.endRound}
            data-tip={S.endRound}
            data-tip-below=""
            className="ml-0.5 rounded p-0.5 text-gray-400 hover:text-gray-600"
          >
            <X size={10} />
          </button>
        </span>
      ) : (
        canTest && (
          <button
            type="button"
            data-focus-item="map-test"
            data-testid="mindmap-test-chip"
            onClick={onStartRound}
            className={CHIP(false)}
          >
            <ListChecks size={11} />
            {S.test}
            {dueCount > 0 && (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1.5 text-[10px] font-bold text-white" style={{ background: 'var(--color-blue-600)' }} data-testid="review-count-badge">
                {dueCount}
              </span>
            )}
          </button>
        )
      )}

      <button
        type="button"
        data-focus-item="map-coach"
        data-testid="mindmap-coach-chip"
        aria-pressed={coachOpen}
        onClick={onToggleCoach}
        className={CHIP(coachOpen)}
      >
        <GraduationCap size={11} />
        {S.coach}
      </button>

      {/* With the link layer on, the one model call of E sits at the right
          end as the pill every card action wears (TASTE §3). */}
      {linksOn && (
        <button
          type="button"
          onClick={onPropose}
          aria-busy={proposing || undefined}
          className={`${CARD_ACTION_BTN} ml-auto`}
          data-testid="mindmap-propose-links"
        >
          {proposing ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} />}
          {proposing ? S.proposing : noProposals ? S.noProposals : S.proposeLinks}
        </button>
      )}
    </div>
  );
}
