/**
 * overflowTip.ts
 *
 * The untruncated text of a cut label, in the app's own Kurzinfo bubble.
 *
 * The rows used to carry the native `title` attribute, but Chromium only pops
 * that up after about a second of stillness and in the running app it often
 * never appeared at all — the same finding that created `data-tip` for icon
 * buttons (index.css, user report 2026-08-11; asked for on the rows
 * 2026-09-12). So every cut label joins the data-tip design instead
 * (asked for "everywhere the whole text is not readable", 2026-11-22).
 *
 * Armed per hover, not statically: whether a label overflows depends on the
 * column's width at this moment, and a bubble that repeats a fully visible
 * title is noise (the Kurzinfo doctrine). On mouseenter (and keyboard focus)
 * the row's labels — the children marked `data-overflow-label`, or the row
 * itself when it carries the mark — are measured, and only a genuinely cut
 * label arms the bubble: `truncate` and `syflo-math-fade` overflow sideways,
 * `line-clamp-*` downwards. A label may name its own text in the attribute
 * (`data-overflow-label="…"`); an empty mark uses the row's `tip`, or the
 * label's own text with `overflowTipFromText`. A row that carries a standing
 * Kurzinfo of its own keeps it in `data-tip-idle` and gets it back whenever
 * nothing is cut.
 *
 * Shown in ONE floating element under <body>, not in the row's ::after: a
 * bubble inside the row is clipped by the nearest scroll container, and the
 * first place this was asked for was a menu (progress-edge question list,
 * 2026-11-22). A `position: fixed` ::after did not escape either — menus and
 * chat bubbles keep a `transform` after their entrance animation, which makes
 * them the containing block of anything fixed inside (the note-menu trap,
 * 2026-11-21), and the menu's overflow box clipped the bubble again
 * (measured 2026-11-22). The floating element wears the same look as the
 * ::after bubble (`.syflo-tip-card`, index.css) and sits under the label —
 * above it when the window ends there. The row still carries `data-tip` and
 * `data-tip-fixed` as state (the ::after is suppressed for those).
 *
 * Shown after a short dwell, not the instant the pointer crosses the row:
 * a whole question popping up the moment the mouse passes a cut label on its
 * way somewhere else is a startle, not an answer (user report 2026-12-09,
 * asked for "one second or one and a half"). The icon `data-tip` keeps its
 * instant CSS hover — a symbol's name is a word, not a wall of text.
 *
 * Imperative on purpose, like data-tip itself ("CSS-only … no wrapper
 * component, no state"): the render helpers in the sidebar are plain
 * functions, not components, and may not call hooks.
 */

import type { FocusEvent, MouseEvent } from 'react';

const TIP_ATTRS = ['data-tip', 'data-tip-below', 'data-tip-start', 'data-tip-wrap', 'data-tip-fixed'];
const TIP_VARS = ['--tip-x', '--tip-y', '--tip-max-w'];

/** Gap between label and bubble, and the margin kept to the window edge. */
const GAP = 6;
const EDGE = 4;
/** Width cap of a bubble that carries a title (matches the CSS 14rem cap). */
const NARROW_MAX = 224;
/** Below this width the bubble is shoved left instead of squeezed. */
const MIN_USEFUL = 160;

/** The one armed bubble: hovering a new row drops the previous one. */
let armed: { row: HTMLElement; off: () => void } | null = null;

/** Dwell before the bubble appears (user decision 2026-12-09: 1 s). */
export const OVERFLOW_TIP_DELAY_MS = 1000;
/** The one pending dwell: leaving the row (or hovering another) cancels it. */
let pending: { row: HTMLElement; timer: ReturnType<typeof setTimeout> } | null = null;

function cancelPending(row?: HTMLElement) {
  if (pending && (!row || pending.row === row)) {
    clearTimeout(pending.timer);
    pending = null;
  }
}

/** Starts the dwell; the row is measured when it ends, not now — the column
 *  may have changed width in the meantime. */
function armAfterDelay(row: HTMLElement, tip: Tip, opts: OverflowTipOptions) {
  cancelPending();
  pending = {
    row,
    timer: setTimeout(() => {
      pending = null;
      arm(row, tip, opts);
    }, OVERFLOW_TIP_DELAY_MS),
  };
}

export interface OverflowTipOptions {
  /** A column-wide row (progress edge, menu) whose text is a whole question:
   *  the bubble may use the row's width instead of the 14rem title cap. */
  wide?: boolean;
}

/**
 * Spread onto a row whose label may be cut: `{...overflowTip(fullTitle)}`.
 * Pass undefined (e.g. while the row is being renamed) to keep it silent.
 */
export function overflowTip(tip: string | undefined, opts: OverflowTipOptions = {}) {
  return handlers(tip, opts);
}

/**
 * The same, for labels that render plain text: the bubble repeats the cut
 * label's own `textContent`, so nothing has to be computed twice. Not for
 * MathText labels — KaTeX renders every formula twice (MathML + HTML), so
 * their text content is not what the eye reads; pass `plainMathText(…)` to
 * `overflowTip` for those.
 */
export function overflowTipFromText(opts: OverflowTipOptions = {}) {
  return handlers(LABEL_TEXT, opts);
}

const LABEL_TEXT = Symbol('label-text');
type Tip = string | typeof LABEL_TEXT | undefined;

function handlers(tip: Tip, opts: OverflowTipOptions) {
  return {
    onMouseEnter: (e: MouseEvent<HTMLElement>) => armAfterDelay(e.currentTarget, tip, opts),
    onMouseLeave: (e: MouseEvent<HTMLElement>) => clearOverflowTip(e.currentTarget),
    // Keyboard parity: the row arms the bubble when it gains focus itself
    // (not when a child input does).
    onFocus: (e: FocusEvent<HTMLElement>) => {
      // Keyboard only, like the focus ring: a mouse click already hovers.
      if (e.target === e.currentTarget && e.currentTarget.matches(':focus-visible')) armAfterDelay(e.currentTarget, tip, opts);
    },
    onBlur: (e: FocusEvent<HTMLElement>) => {
      if (e.target === e.currentTarget) clearOverflowTip(e.currentTarget);
    },
  };
}

function isCut(el: Element): boolean {
  // The +1 forgives sub-pixel rounding between the two measures.
  return el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
}

/** Measures the row's labels and arms the bubble for the first cut one. */
export function armOverflowTip(row: HTMLElement, tip: string | undefined, opts: OverflowTipOptions = {}) {
  arm(row, tip, opts);
}

function arm(row: HTMLElement, tip: Tip, opts: OverflowTipOptions) {
  const labels = row.hasAttribute('data-overflow-label')
    ? [row]
    : Array.from(row.querySelectorAll<HTMLElement>('[data-overflow-label]'));
  const label = labels.find(isCut);
  const own = tip === LABEL_TEXT ? label?.textContent?.trim() : tip;
  const text = label ? label.getAttribute('data-overflow-label') || own : undefined;
  if (!label || !text) {
    clearOverflowTip(row);
    return;
  }
  if (armed && armed.row !== row) clearOverflowTip(armed.row);
  row.setAttribute('data-tip', text);
  row.setAttribute('data-tip-wrap', opts.wide ? 'wide' : '');
  row.setAttribute('data-tip-fixed', '');
  show(row, label, text, !!opts.wide);
  // A fixed bubble does not follow its row through a scroll: drop it, the
  // next hover arms it again at the right place.
  const off = () => clearOverflowTip(row);
  window.addEventListener('scroll', off, { capture: true, once: true });
  armed = { row, off };
}

/** Drops an armed bubble again — e.g. when the row opens a menu that shows
 *  the full text anyway, so bubble and menu would stack. */
export function clearOverflowTip(row: HTMLElement) {
  cancelPending(row);
  for (const a of TIP_ATTRS) row.removeAttribute(a);
  for (const v of TIP_VARS) row.style.removeProperty(v);
  // A row with a standing Kurzinfo of its own (`data-tip-idle`, e.g. "Open
  // note" on a note card) gets that one back while nothing is cut.
  const idle = row.getAttribute('data-tip-idle');
  if (idle) row.setAttribute('data-tip', idle);
  if (armed?.row === row) {
    window.removeEventListener('scroll', armed.off, { capture: true });
    armed = null;
    hide();
  }
}

/** The one floating bubble, created on first use. */
let floating: HTMLDivElement | null = null;

function bubbleEl(): HTMLDivElement {
  if (!floating || !floating.isConnected) {
    floating = document.createElement('div');
    floating.className = 'syflo-tip-card syflo-tip-floating';
    floating.setAttribute('role', 'tooltip');
    floating.setAttribute('data-testid', 'overflow-tip');
    document.body.appendChild(floating);
  }
  return floating;
}

function hide() {
  if (floating) {
    floating.removeAttribute('data-on');
    floating.textContent = '';
  }
}

function show(row: HTMLElement, label: HTMLElement, text: string, wide: boolean) {
  const rowR = row.getBoundingClientRect();
  const labR = label.getBoundingClientRect();
  // No layout (jsdom): nothing to place.
  if (rowR.width === 0 && rowR.height === 0) return;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  // Start at the label's text, cap at the row's width (wide) or the title
  // cap — and never past the window's right edge.
  let x = labR.left;
  const desired = wide ? Math.max(MIN_USEFUL, rowR.right - labR.left) : NARROW_MAX;
  let maxW = Math.min(desired, vw - EDGE - x);
  if (maxW < MIN_USEFUL) {
    x = Math.max(EDGE, vw - EDGE - desired);
    maxW = Math.min(desired, vw - EDGE - x);
  }
  const el = bubbleEl();
  el.textContent = text;
  el.style.maxWidth = `${maxW}px`;
  el.style.left = `${x}px`;
  // Laid out as soon as the text is in, so the height can be read before
  // choosing the side.
  const h = el.getBoundingClientRect().height;
  const below = rowR.bottom + GAP;
  const above = rowR.top - GAP - h;
  let y: number;
  if (below + h <= vh - EDGE) y = below;
  else if (above >= EDGE) y = above;
  else y = Math.max(EDGE, Math.min(below, vh - EDGE - h));
  el.style.top = `${y}px`;
  el.setAttribute('data-on', '');
}
