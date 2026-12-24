/**
 * The thread that leads the eye from a quote to its source before the glow.
 *
 * A jump from the chat into the PDF used to be: scroll, settle, glow. The
 * glow is 1.35 s of light in the LEFT column while the reader's eyes are
 * still on the link they just clicked in the RIGHT column — "sonst merkt man
 * nicht, dass der markierte Text im Paper liegt" (user report 2026-11-20).
 * design/mockup-jump-transition.html compared four hand-offs; C won: a thin
 * accent line draws itself from the quote to the mark (0.45 s), lands with a
 * dot, and fades out while the glow takes over. The glow itself is unchanged
 * and starts only when the line has arrived (`onArrive`).
 *
 * Drawn once, after the scroll has settled — the caller guarantees that, so a
 * single measurement is enough (unlike flashGlow.ts, which re-measures every
 * frame because it runs while lists still move). The SVG lives on <body>
 * like the glow layer; the document never scrolls (html/body are
 * `overflow: hidden`), so viewport coordinates can be used as-is.
 *
 * Color comes from the theme's accent token (`--color-blue-600`, see
 * `.syflo-jump-thread` in index.css) — phosphor green in Matrix, red in
 * Mushroom Kingdom — NOT from the highlight's own color: the line is a
 * pointer of the UI, not part of the mark (user decision 2026-11-20).
 */
import type { GlowTarget } from './flashGlow';

/** Draw 0.7 s, dot 0.15 s, fade 0.3 s — mirrored by the transitions in index.css
 * (0.45 s read as "the whole line just appears", user report 2026-11-20). */
export const THREAD_DRAW_MS = 700;
export const THREAD_DOT_MS = 150;
export const THREAD_FADE_MS = 300;

const SVG_NS = 'http://www.w3.org/2000/svg';

type Box = { left: number; top: number; width: number; height: number };

function union(targets: GlowTarget[]): Box | null {
  let box: Box | null = null;
  for (const target of targets) {
    if (typeof target.getClientRects !== 'function') continue;
    for (const rect of Array.from(target.getClientRects())) {
      if (rect.width <= 0.5 || rect.height <= 0.5) continue;
      if (!box) {
        box = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
        continue;
      }
      const right = Math.max(box.left + box.width, rect.left + rect.width);
      const bottom = Math.max(box.top + box.height, rect.top + rect.height);
      box.left = Math.min(box.left, rect.left);
      box.top = Math.min(box.top, rect.top);
      box.width = right - box.left;
      box.height = bottom - box.top;
    }
  }
  return box;
}

export function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Draws the thread from `from` (the clicked quote) to `to` (the mark's
 * rects) and calls `onArrive` once the line has landed — that is the moment
 * the glow may start. Returns a cancel function; cancelling removes the line
 * without calling `onArrive`.
 *
 * With reduced motion, or without a measurable target, there is no line and
 * `onArrive` runs at once: the glow must never be lost to a missing hand-off.
 */
export function drawJumpThread(opts: {
  from: Element;
  to: () => GlowTarget[];
  onArrive: () => void;
}): () => void {
  if (typeof document === 'undefined' || prefersReducedMotion()) {
    opts.onArrive();
    return () => {};
  }
  const target = union(opts.to());
  const source = opts.from.getBoundingClientRect();
  if (!target || source.width <= 0 || source.height <= 0) {
    opts.onArrive();
    return () => {};
  }

  // The line leaves the quote at its near edge and lands on the mark's near
  // edge: a PDF left of the chat is hit on its right end, anything to the
  // right on its left end. The bend scales with the distance, so a narrow
  // chat pane gets a gentle curve and a wide one a visible swing.
  const toTheLeft = target.left + target.width <= source.left;
  const x1 = toTheLeft ? source.left : source.left + source.width;
  const y1 = source.top + source.height / 2;
  const x2 = toTheLeft ? target.left + target.width + 2 : target.left - 2;
  const y2 = target.top + target.height / 2;
  const bend = Math.min(160, Math.max(40, Math.abs(x1 - x2) / 3));
  const c1x = toTheLeft ? x1 - bend : x1 + bend;
  const c2x = toTheLeft ? x2 + bend : x2 - bend;

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'syflo-jump-thread');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('data-syflo-jump-thread', '');
  svg.setAttribute('width', String(window.innerWidth));
  svg.setAttribute('height', String(window.innerHeight));

  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', `M ${x1} ${y1} C ${c1x} ${y1}, ${c2x} ${y2}, ${x2} ${y2}`);
  const dot = document.createElementNS(SVG_NS, 'circle');
  dot.setAttribute('cx', String(x2));
  dot.setAttribute('cy', String(y2));
  dot.setAttribute('r', '5');
  svg.appendChild(path);
  svg.appendChild(dot);
  document.body.appendChild(svg);

  // Dash the whole path away and reel it in with the Web Animations API.
  // A CSS transition (inline offset = length, then 0 on the next frame) never
  // ran in the real app — the line stood complete after 150 ms, measured
  // 2026-11-20 — so the draw is an explicit animation with px keyframes,
  // which does not depend on a style flush. jsdom has neither getTotalLength
  // nor animate: there the line is simply drawn, the timers below still run.
  const length = typeof path.getTotalLength === 'function' ? Math.ceil(path.getTotalLength()) : 1000;
  path.style.strokeDasharray = `${length}`;
  path.style.strokeDashoffset = `${length}px`;
  if (typeof path.animate === 'function') {
    path.animate([{ strokeDashoffset: `${length}px` }, { strokeDashoffset: '0px' }], {
      duration: THREAD_DRAW_MS,
      easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
      fill: 'forwards',
    });
  } else {
    path.style.strokeDashoffset = '0px';
  }

  const timers: number[] = [];
  let done = false;
  const cancel = () => {
    if (done) return;
    done = true;
    for (const t of timers) window.clearTimeout(t);
    svg.remove();
  };
  timers.push(
    window.setTimeout(() => {
      svg.classList.add('is-landed');
      timers.push(
        window.setTimeout(() => {
          if (done) return;
          opts.onArrive();
          svg.classList.add('is-fading');
          timers.push(window.setTimeout(cancel, THREAD_FADE_MS));
        }, THREAD_DOT_MS),
      );
    }, THREAD_DRAW_MS),
  );
  return cancel;
}
