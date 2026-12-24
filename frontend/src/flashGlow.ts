/**
 * The jump glow, in ONE place for every surface.
 *
 * Until now each surface glowed with the means it happened to have:
 *   - PDF: the marks are real elements, so a group of rects carries a
 *     `drop-shadow` around their shared silhouette — the whole passage lights
 *     up as one shape.
 *   - Chat: the mark is not an element at all (it is painted on a Range via
 *     `::highlight()`, which allows neither `box-shadow` nor `outline`), so
 *     the glow was a per-glyph `text-shadow` plus a 3 px underline.
 *   - Transcript / chapters: real spans, but styled after the chat.
 * The result was two different signals. On a light bubble the chat's lift goes
 * almost white, the glyph shadow disappears under it, and what is left moving
 * is the hard underline — "im Chat glüht einfach nur der Unterstrich auf"
 * (user report 2026-08-16), while the same jump into the PDF lights the whole
 * marked passage.
 *
 * This module gives the PDF's signal to everything: measure the target's
 * client rects, draw them into one group, and let that group's `drop-shadow`
 * run around the silhouette. The rects themselves stay invisible — they are
 * only the shape the halo is cut from (see `.syflo-hl-flash-group` in
 * index.css for why white + multiply, and black + screen in the dark theme).
 *
 * Two details are load-bearing:
 *   1. `position: absolute` on <body>, NOT `position: fixed`. A fixed element
 *      creates a stacking context, and a stacking context ISOLATES blending:
 *      the white rects would then have nothing to multiply with and would
 *      paint as white boxes over the text. Absolute + `z-index: auto` keeps
 *      the group blending against the page. The document never scrolls
 *      (html/body are `overflow: hidden`), so viewport rects can be used
 *      as-is.
 *   2. The rects are re-measured every frame. A jump usually ends with a
 *      smooth scroll still settling, and the chat re-renders while the glow
 *      runs — a snapshot would leave the halo behind on empty ground.
 */
import type { HighlightColor } from './types';

/** 3 × 0.45 s — the shared beat of every flash (index.css). */
export const FLASH_GLOW_MS = 1350;

/**
 * Saturated twin of each pastel: the halo's color. Same values the PDF has
 * used since 2026-07-21 (HIGHLIGHT_GLOW_HEX in PdfView) — a jump into a chat
 * and a jump into the page must glow in the same tone.
 */
export const FLASH_GLOW_HEX: Record<HighlightColor, string> = {
  yellow: '#CA8A04',
  green: '#16A34A',
  blue: '#2563EB',
  pink: '#DB2777',
  orange: '#EA580C',
};

/** Anything that can report its own boxes: a Range or an Element. */
export type GlowTarget = { getClientRects(): DOMRectList };

type Box = { left: number; top: number; width: number; height: number };

/**
 * The scroller a node lives in — the glow is clipped to it so a halo never
 * paints over the column next door while the list is still moving.
 */
export function scrollParentOf(node: Node | null): Element | null {
  let el: Element | null = node instanceof Element ? node : (node?.parentElement ?? null);
  while (el && el !== document.body) {
    const style = getComputedStyle(el);
    if (/(auto|scroll)/.test(`${style.overflowY} ${style.overflowX}`)) return el;
    el = el.parentElement;
  }
  return null;
}

/**
 * The boxes of a Range, measured on its TEXT only.
 *
 * `Range.getClientRects()` adds the border box of every element the range
 * fully contains. A marked passage that spans a whole paragraph or list item
 * therefore reports that block's FULL-WIDTH box, and the halo lit empty
 * ground to the right of the text ("Teile, die aufglühen, die nicht Teil
 * vom markierten Text sind" — user report 2026-11-21, a chat answer whose
 * mark ran across formulas and the paragraph between them). The resting
 * mark underneath is painted by `::highlight()` on glyphs only, so the halo
 * measures the same thing: one sub-range per text node, clamped to the
 * range's ends.
 */
export function textRectsOfRange(range: Range): DOMRect[] {
  const out: DOMRect[] = [];
  const root = range.commonAncestorContainer;
  const nodes: Text[] = [];
  if (root.nodeType === Node.TEXT_NODE) {
    nodes.push(root as Text);
  } else {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node) {
      if (range.intersectsNode(node)) nodes.push(node as Text);
      node = walker.nextNode();
    }
  }
  for (const node of nodes) {
    const sub = document.createRange();
    sub.selectNodeContents(node);
    if (node === range.startContainer) sub.setStart(node, range.startOffset);
    if (node === range.endContainer) sub.setEnd(node, range.endOffset);
    // jsdom kennt getClientRects auf einem Range nicht — dort bleibt der
    // Halo leer, statt den Aufruf zu sprengen.
    if (sub.collapsed || typeof sub.getClientRects !== 'function') continue;
    out.push(...Array.from(sub.getClientRects()));
  }
  return out;
}

/**
 * The boxes of an Element, measured on what its mark PAINTS.
 *
 * A display formula's `.katex` keeps a 0.3em buffer above and below its ink,
 * and the resting mark clips its background to the content box so the buffer
 * stays unpainted (index.css, `background-clip: content-box`). The halo used
 * the border box, so the formula glowed with a dark band above and below the
 * wash — "Stellen, die schwarz sind und sie glühen auf" (user report
 * 2026-11-21, display formulas in Matrix). When the element clips its
 * background to the content box, so does the halo: padding and border come
 * off every fragment's top and bottom, and off the first fragment's left and
 * the last fragment's right.
 */
export function paintedRectsOfElement(el: Element): DOMRect[] {
  const rects = Array.from(el.getClientRects());
  if (rects.length === 0) return rects;
  const style = getComputedStyle(el);
  if (style.backgroundClip !== 'content-box') return rects;
  const px = (v: string) => parseFloat(v) || 0;
  return paintedRectsWith(el, {
    top: px(style.paddingTop) + px(style.borderTopWidth),
    bottom: px(style.paddingBottom) + px(style.borderBottomWidth),
    left: px(style.paddingLeft) + px(style.borderLeftWidth),
    right: px(style.paddingRight) + px(style.borderRightWidth),
  });
}

function paintedRectsWith(
  el: Element,
  pad: { top: number; bottom: number; left: number; right: number },
): DOMRect[] {
  const rects = Array.from(el.getClientRects());
  return rects.map((r, i) => {
    const l = r.left + (i === 0 ? pad.left : 0);
    const w = r.width - (i === 0 ? pad.left : 0) - (i === rects.length - 1 ? pad.right : 0);
    return new DOMRect(l, r.top + pad.top, w, r.height - pad.top - pad.bottom);
  });
}

const CLIPPING_OVERFLOW = /(auto|scroll|hidden|clip)/;

/** The overflow-clipping ancestors of a node, nearest first (stops at <body>). */
export function clipAncestorsOf(node: Node | null): Element[] {
  const out: Element[] = [];
  let el: Element | null = node instanceof Element ? node : (node?.parentElement ?? null);
  while (el && el !== document.body) {
    const style = getComputedStyle(el);
    if (CLIPPING_OVERFLOW.test(`${style.overflowX} ${style.overflowY}`)) out.push(el);
    el = el.parentElement;
  }
  return out;
}

type Box4 = { left: number; top: number; right: number; bottom: number };

/** The client box of a clipping element: a scrollbar takes the edge of the border box. */
export function clientBoxOf(el: Element): Box4 {
  const frame = el.getBoundingClientRect();
  const left = frame.left + el.clientLeft;
  const top = frame.top + el.clientTop;
  return { left, top, right: left + (el.clientWidth || frame.width), bottom: top + (el.clientHeight || frame.height) };
}

/** A rect cut down to the given clip boxes; null when nothing is left. */
export function clipRect(rect: DOMRect, clips: Box4[]): DOMRect | null {
  let { left, top } = rect;
  let right = rect.left + rect.width;
  let bottom = rect.top + rect.height;
  for (const c of clips) {
    left = Math.max(left, c.left);
    top = Math.max(top, c.top);
    right = Math.min(right, c.right);
    bottom = Math.min(bottom, c.bottom);
    if (right <= left || bottom <= top) return null;
  }
  return new DOMRect(left, top, right - left, bottom - top);
}

/**
 * A box cut down to what its overflow ancestors let through. A display
 * formula wider than the column scrolls inside its `.katex-display` wrapper;
 * its own box keeps the full width, and the halo would run on past the
 * column edge, where nothing of the formula is painted.
 */
export function clipToOverflowAncestors(rect: DOMRect, node: Node | null): DOMRect | null {
  return clipRect(rect, clipAncestorsOf(node).map(clientBoxOf));
}

/**
 * Per-target facts that do not change while the glow runs, resolved once:
 * the clipping ancestors and (for an element) whether its mark paints the
 * content box. Reading them every frame cost ~55 ms a frame on a KaTeX-heavy
 * answer (measured 2026-11-22: 80 getBoundingClientRect calls per frame),
 * which starved the ::highlight lift painted on the main thread while the
 * halo's compositor animation ran on — the fill pulsed ~150 ms behind the
 * halo and snapped off at the end ("sehr komisch").
 */
type TargetMeta = { clips: Element[]; pad: { top: number; bottom: number; left: number; right: number } | null };

function metaOf(target: GlowTarget, cache: Map<GlowTarget, TargetMeta>): TargetMeta {
  let meta = cache.get(target);
  if (meta) return meta;
  if (typeof Range !== 'undefined' && target instanceof Range) {
    meta = { clips: clipAncestorsOf(target.commonAncestorContainer), pad: null };
  } else if (typeof Element !== 'undefined' && target instanceof Element) {
    const style = getComputedStyle(target);
    const px = (v: string) => parseFloat(v) || 0;
    meta = {
      clips: clipAncestorsOf(target.parentElement),
      pad:
        style.backgroundClip === 'content-box'
          ? {
              top: px(style.paddingTop) + px(style.borderTopWidth),
              bottom: px(style.paddingBottom) + px(style.borderBottomWidth),
              left: px(style.paddingLeft) + px(style.borderLeftWidth),
              right: px(style.paddingRight) + px(style.borderRightWidth),
            }
          : null,
    };
  } else {
    meta = { clips: [], pad: null };
  }
  cache.set(target, meta);
  return meta;
}

function rectsOf(
  target: GlowTarget,
  cache: Map<GlowTarget, TargetMeta>,
  clipBoxes: Map<Element, Box4>,
): DOMRect[] {
  const meta = metaOf(target, cache);
  let rects: DOMRect[];
  if (typeof Range !== 'undefined' && target instanceof Range) {
    rects = textRectsOfRange(target);
  } else if (typeof Element !== 'undefined' && target instanceof Element) {
    rects = meta.pad ? paintedRectsWith(target, meta.pad) : Array.from(target.getClientRects());
  } else if (typeof target.getClientRects === 'function') {
    rects = Array.from(target.getClientRects());
  } else {
    return [];
  }
  const clips = meta.clips.map((el) => {
    let box = clipBoxes.get(el);
    if (!box) {
      box = clientBoxOf(el);
      clipBoxes.set(el, box);
    }
    return box;
  });
  const out: DOMRect[] = [];
  for (const rect of rects) {
    const clipped = clipRect(rect, clips);
    if (clipped) out.push(clipped);
  }
  return out;
}

export function showFlashGlow(opts: {
  /** Re-read every frame, so a rebuilt DOM or a moving list stays covered. */
  targets: () => GlowTarget[];
  color: HighlightColor;
  /** Clipping frame, usually the scroller. Omitted = the whole viewport. */
  clip?: Element | null;
  /**
   * A value that changes whenever the targets may have moved for a reason
   * the clip's scrollTop cannot show — a scroll inside an iframe, reported
   * from the page (HtmlPane). While it keeps changing the boxes are
   * re-measured every frame, as during a settling scroll.
   */
  motionKey?: () => number;
  durationMs?: number;
  /**
   * Also paint the lift (the surface brightening) on the same rectangles,
   * as a second, blended group — for surfaces whose mark cannot animate
   * itself (the chat's ::highlight). See `.syflo-hl-flash-lift` in index.css.
   */
  lift?: boolean;
  /**
   * The surface under the boxes is white paper in EVERY theme (an HTML page
   * in its frame, like the PDF sheet): pin the fill/blend pair and the lift
   * to their light values, so the dark-theme overrides of the tokens (Matrix:
   * black × screen, lift in the marker tone) do not turn the halo into a
   * black box over the page. PdfView pins the same pair inline.
   */
  paper?: boolean;
}): () => void {
  if (typeof document === 'undefined' || typeof requestAnimationFrame !== 'function') {
    return () => {};
  }

  const layer = document.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
  layer.setAttribute('data-syflo-flash-glow', opts.color);
  layer.style.cssText = 'position:absolute;overflow:hidden;pointer-events:none;';
  if (opts.paper) {
    layer.style.setProperty('--syflo-flash-fill', '#ffffff');
    layer.style.setProperty('--syflo-flash-blend', 'multiply');
    layer.style.setProperty('--syflo-flash-lift-blend', 'overlay');
    for (const c of Object.keys(FLASH_GLOW_HEX)) {
      layer.style.setProperty(`--syflo-flash-lift-${c}`, 'rgb(255 255 255 / 0.55)');
    }
  }

  const group = document.createElement('div');
  group.className = 'syflo-hl-flash-group';
  group.style.cssText = 'position:absolute;inset:0;';
  group.style.setProperty('--flash-color', FLASH_GLOW_HEX[opts.color]);
  layer.appendChild(group);
  let lift: HTMLElement | null = null;
  if (opts.lift) {
    lift = document.createElement('div');
    lift.className = 'syflo-hl-flash-lift';
    lift.setAttribute('data-color', opts.color);
    lift.style.cssText = 'position:absolute;inset:0;';
    layer.appendChild(lift);
  }
  document.body.appendChild(layer);

  let raf = 0;
  const meta = new Map<GlowTarget, TargetMeta>();
  let frameNo = 0;
  let lastMotion = '';
  const draw = () => {
    frameNo += 1;
    // Re-measure every frame only while the jump is still settling: the first
    // frames and whenever the scroller moved. Afterwards every 6th frame is
    // enough — the boxes do not move, and each measurement forces layout of
    // the whole answer (see TargetMeta).
    const motion = `${opts.clip?.scrollTop ?? 0}|${opts.motionKey?.() ?? 0}`;
    const settled = frameNo > 20 && motion === lastMotion;
    lastMotion = motion;
    if (settled && frameNo % 6 !== 0) {
      raf = requestAnimationFrame(draw);
      return;
    }
    const clipBoxes = new Map<Element, Box4>();
    const frame: Box = opts.clip
      ? opts.clip.getBoundingClientRect()
      : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
    layer.style.left = `${frame.left}px`;
    layer.style.top = `${frame.top}px`;
    layer.style.width = `${frame.width}px`;
    layer.style.height = `${frame.height}px`;

    const boxes: Box[] = [];
    for (const target of opts.targets()) {
      for (const rect of rectsOf(target, meta, clipBoxes)) {
        // Collapsed rects (an empty line fragment, a zero-width Range end)
        // would add a dot of halo where there is no text.
        if (rect.width > 0.5 && rect.height > 0.5) boxes.push(rect);
      }
    }
    for (const g of lift ? [group, lift] : [group]) {
      while (g.childElementCount > boxes.length) g.lastElementChild!.remove();
      while (g.childElementCount < boxes.length) {
        const rect = document.createElement('div');
        rect.style.cssText = 'position:absolute;border-radius:2px;';
        g.appendChild(rect);
      }
      boxes.forEach((box, i) => {
        const el = g.children[i] as HTMLElement;
        el.style.left = `${box.left - frame.left}px`;
        el.style.top = `${box.top - frame.top}px`;
        el.style.width = `${box.width}px`;
        el.style.height = `${box.height}px`;
      });
    }

    raf = requestAnimationFrame(draw);
  };
  draw();

  let done = false;
  const stop = () => {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    window.clearTimeout(timer);
    layer.remove();
  };
  const timer = window.setTimeout(stop, opts.durationMs ?? FLASH_GLOW_MS);
  return stop;
}
