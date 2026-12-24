/**
 * components/HtmlPane/index.tsx
 *
 * The HTML source in the middle column — the counterpart of PdfView and
 * VideoPane (ADR-0013, design/mockup-html-app.html, variant B chosen for the
 * outline chip and the warning card; the badge is the compact door to the same
 * list).
 *
 * The page runs live in an <iframe> on ITS OWN origin (`src-<id>.localhost`),
 * so quizzes and canvases stay interactive while the page has no access to
 * Syflo's chats or keys. The `sandbox` therefore grants scripts and
 * same-origin (that origin is the page's, not ours) and forms/popups, but
 * never top navigation: a page cannot navigate Syflo away.
 *
 * Everything the reader does INSIDE the page reaches us through the bridge
 * (html/bridge.ts): selections, clicks on a mark, the current section. What we
 * want done in the page — paint marks, scroll, clear the selection — goes out
 * the same way, but only after `ready`: a message sent earlier would be lost.
 *
 * Rects from the bridge are relative to the iframe's viewport. The popup and
 * menus live in page coordinates, so every rect is translated by the iframe's
 * own offset before it leaves this component.
 *
 * Links in the page never navigate the frame (the snapshot is ONE page and
 * most sites refuse to be framed): the bridge blocks them and reports
 * `open-link`, and the address opens in the system browser — the same door
 * every external link in Syflo takes (Electron routes window.open to the OS).
 *
 * The page keeps its own design in all five themes (ADR-0013 decision 10);
 * only the frame around it is themed, through the standard tokens.
 *
 * A jump to a mark (the way back from a quote or a branch) is the PDF's
 * gesture: the thread from the clicked quote leads the eye, then the mark
 * glows. Both are drawn by Syflo OVER the frame (jumpThread.ts, flashGlow.ts)
 * from the boxes the bridge reports once the page stands still
 * (`jump-to-anchor` → `anchor-in-view`); the page itself paints no flash.
 * Before 2026-12-02 the page tinted the quote flat yellow and no thread was
 * drawn — "keine Übergangsanimation, Aufglühen komisch" (user report).
 */

import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import type { Ref } from 'react';
import { ChevronDown, Code, List, Loader2, RefreshCw, TriangleAlert } from 'lucide-react';
import { api } from '../../api';
import { useStrings } from '../../strings';
import { readBridgeMessage, toPageRect } from '../../html/bridge';
import { BookmarkSource } from '../BookmarkSource';
import { BookmarkMark } from '../BookmarkMark';
import { registerDropZone, type DropSpot } from '../../bookmark/dropZones';
import type { Bookmark } from '../../types';
import type { BridgeRect } from '../../html/bridge';
import { showFlashGlow } from '../../flashGlow';
import type { GlowTarget } from '../../flashGlow';
import { drawJumpThread } from '../../jumpThread';
import { resourceLabel } from '../../html/resourceLabel';
import { clearOverflowTip, overflowTipFromText } from '../../overflowTip';
import type { HighlightColor, HtmlAnchor, HtmlEmbed, HtmlHighlight, HtmlSection, HtmlSource } from '../../types';
import { CARD_ACTION_BTN_DISABLEABLE } from '../ChatArea/cardActionButton';

/** `from` = the clicked element the thread starts at; without it the mark only glows. */
export interface JumpOptions {
  from?: Element | null;
}

export interface HtmlPaneHandle {
  /** Scroll the page to a stored mark (the way back from a quote or branch). */
  scrollToHighlight: (id: string, opts?: JumpOptions) => void;
  /** Same for a mark the pane's own list may not hold yet (a drawer row). */
  scrollToAnchor: (anchor: HtmlAnchor, opts?: JumpOptions & { color?: HighlightColor }) => void;
  /** Drop the page's native selection (after the popup's action). */
  clearSelection: () => void;
  /** The bookmark's block: roll it to the center and flash the mark (ADR-0022). */
  scrollToBookmark: () => void;
}

export interface HtmlPaneSelection {
  text: string;
  anchor: HtmlAnchor;
  /** Heading the passage sits under, as far as the bridge has reported it. */
  section: string | null;
  /** Page coordinates: horizontal middle of the passage, just below it. */
  x: number;
  y: number;
}

interface Props {
  source: HtmlSource;
  highlights: HtmlHighlight[];
  onSelection: (selection: HtmlPaneSelection) => void;
  onSelectionCleared?: () => void;
  /** A mousedown anywhere in the page — the parent's click-outside cannot see it. */
  onPointerDown?: () => void;
  /** A click on a stored mark, at page coordinates. */
  onHighlightClick: (highlight: HtmlHighlight, x: number, y: number) => void;
  onRetryFreeze: () => void;
  retryingFreeze?: boolean;
  /** A link out of the page. Default: a new window, which Electron hands to the OS browser. */
  onOpenLink?: (url: string) => void;
  // Bookmark (ADR-0022): same contract as PdfView — the tree's bookmark, the
  // drop from the head symbol, the note, the owner's card, the two ticks.
  // The page-side half (where a block is, where the line is now) comes from
  // the bridge (PROTOCOL.md: probe-bookmark / set-bookmark / jump-to-bookmark).
  bookmark?: Bookmark | null;
  onDropBookmark?: (spot: DropSpot) => void;
  onJumpToBookmark?: () => void;
  bookmarkEditTick?: number;
  bookmarkArriveTick?: number;
  /** Bumped when the card folds (chevron, Save, Escape): only the mark stays. */
  bookmarkCloseTick?: number;
  bookmarkCard?: React.ReactNode;
  ref?: Ref<HtmlPaneHandle>;
}

// The flash of the mark: 3 × 0.45 s, the app-wide rule (index.css).
const FLASH_MS = 1350;
// Reduced motion: no roll, no flash — the card simply stands there.
const prefersReducedMotion = () =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const openOutside = (url: string) => {
  window.open(url, '_blank', 'noopener,noreferrer');
};

// Scripts and same-origin (the page's own origin), forms and popups. NOT
// allow-top-navigation: the page must not be able to navigate Syflo away.
const SANDBOX = 'allow-scripts allow-same-origin allow-forms allow-popups';

type Panel = 'outline' | 'warnings' | null;

export function HtmlPane({
  source,
  highlights,
  onSelection,
  onSelectionCleared,
  onPointerDown,
  onHighlightClick,
  onRetryFreeze,
  retryingFreeze = false,
  onOpenLink = openOutside,
  bookmark,
  onDropBookmark,
  onJumpToBookmark,
  bookmarkEditTick = 0,
  bookmarkArriveTick = 0,
  bookmarkCloseTick = 0,
  bookmarkCard,
  ref,
}: Props) {
  const S = useStrings().htmlPane;
  const frameBoxRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);

  // Fetched every time the pane opens: the token changes with each server
  // start, so a remembered one would silently stop matching.
  const [embed, setEmbed] = useState<HtmlEmbed | null>(null);
  const [embedFailed, setEmbedFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setEmbed(null);
    setEmbedFailed(false);
    void Promise.resolve()
      .then(() => api.getHtmlEmbed(source.id))
      .then((e) => { if (!cancelled) setEmbed(e); })
      .catch(() => { if (!cancelled) setEmbedFailed(true); });
    return () => { cancelled = true; };
  }, [source.id]);

  // The outline of the loaded page. Starts as the uploaded one; the bridge's
  // own list replaces it because its indices are what scroll-to-section means.
  const [bridgeSections, setBridgeSections] = useState<HtmlSection[] | null>(null);
  const sections = bridgeSections ?? source.sections;
  const [current, setCurrent] = useState<{ heading: string; index: number } | null>(null);
  const currentRef = useRef(current);
  useEffect(() => {
    setBridgeSections(null);
    setCurrent(null);
  }, [source.id]);

  const [panel, setPanel] = useState<Panel>(null);

  // ─── app → page ────────────────────────────────────────────────────────
  const readyRef = useRef(false);
  const embedRef = useRef(embed);
  const highlightsRef = useRef(highlights);
  // Mirrors of props/state for the message handlers below; updated in an
  // effect declared BEFORE every effect that reads them.
  useEffect(() => {
    currentRef.current = current;
    embedRef.current = embed;
    highlightsRef.current = highlights;
  });
  // A request that arrives before `ready` waits here; only the latest matters.
  const pendingRef = useRef<Record<string, unknown> | null>(null);

  const post = useCallback((type: string, extra: Record<string, unknown> = {}) => {
    const e = embedRef.current;
    const win = frameRef.current?.contentWindow;
    if (!e || !win) return;
    win.postMessage({ token: e.token, type, ...extra }, e.origin);
  }, []);

  const paintHighlights = useCallback(() => {
    post('set-highlights', {
      highlights: highlightsRef.current.map((h) => ({ id: h.id, color: h.color, anchor: h.anchor })),
    });
  }, [post]);

  useEffect(() => {
    if (readyRef.current) paintHighlights();
  }, [highlights, paintHighlights]);

  const send = useCallback(
    (type: string, extra: Record<string, unknown> = {}) => {
      if (readyRef.current) post(type, extra);
      else if (type === 'jump-to-anchor' || type === 'scroll-to-section' || type === 'jump-to-bookmark') pendingRef.current = { type, ...extra };
    },
    [post],
  );

  // The jump in flight: its answer (`anchor-in-view`) must carry this id —
  // an older answer, arriving after a second click, is ignored. The thread
  // and the glow of the previous jump stop when a new one starts.
  const jumpRef = useRef<{ id: string; color: HighlightColor; from: Element | null } | null>(null);
  const jumpSeqRef = useRef(0);
  const threadCancelRef = useRef<(() => void) | null>(null);
  const glowStopRef = useRef<(() => void) | null>(null);
  // The boxes of the jump that glows (or whose thread is still on its way):
  // the bridge reports them again on every scroll inside the frame
  // (`anchor-rects`), and the glow's target reads them live, so the halo
  // stays on the text while the page moves under it (2026-12-15). `version`
  // counts the updates: the glow re-measures when it changes (flashGlow's
  // settled mode would otherwise only look every 6th frame).
  const glowRectsRef = useRef<{ id: string; rects: BridgeRect[]; version: number } | null>(null);
  const stopJumpEffects = useCallback(() => {
    threadCancelRef.current?.();
    threadCancelRef.current = null;
    glowStopRef.current?.();
    glowStopRef.current = null;
    glowRectsRef.current = null;
  }, []);
  useEffect(() => stopJumpEffects, [stopJumpEffects]);

  // ─── Bookmark (ADR-0022) ───
  const htmlBookmark = bookmark && bookmark.kind === 'html' ? bookmark : null;
  // Keyed on the anchor's CONTENT: a note save replaces the bookmark object
  // (same id, same spot) and must not reset the card (2026-12-14).
  const bmAnchorKey = htmlBookmark ? JSON.stringify(htmlBookmark.anchor) : null;
  const bmAnchor = useMemo(
    () => (bmAnchorKey ? (JSON.parse(bmAnchorKey) as { anchor: HtmlAnchor; side?: 'before' | 'after' }) : null),
    [bmAnchorKey],
  );
  const bmAnchorRef = useRef(bmAnchor);
  bmAnchorRef.current = bmAnchor;
  // The line's place in iframe viewport coords, as the bridge last reported it.
  const [bookmarkRect, setBookmarkRect] = useState<BridgeRect | null>(null);
  const [bookmarkFlash, setBookmarkFlash] = useState(false);
  const [bookmarkStage, setBookmarkStage] = useState<'idle' | 'card'>('idle');
  const bookmarkTimersRef = useRef<number[]>([]);
  const clearBookmarkTimers = () => {
    for (const t of bookmarkTimersRef.current) window.clearTimeout(t);
    bookmarkTimersRef.current = [];
  };
  useEffect(() => () => clearBookmarkTimers(), []);
  // The page keeps the bookmark too: it answers with the line's place and
  // re-reports it on every scroll (set again on every ready — a reload
  // forgets it).
  const sendBookmark = useCallback(() => {
    const a = bmAnchorRef.current;
    post('set-bookmark', { anchor: a ? { anchor: a.anchor, side: a.side ?? 'after' } : null });
  }, [post]);
  useEffect(() => {
    setBookmarkStage('idle');
    setBookmarkFlash(false);
    clearBookmarkTimers();
    if (!bmAnchor) setBookmarkRect(null);
    if (readyRef.current) sendBookmark();
  }, [source.id, htmlBookmark?.id, bmAnchor, sendBookmark]);
  useEffect(() => {
    // A drop opens the card right here — no roll, no flash (2026-12-14).
    if (bookmarkEditTick > 0) setBookmarkStage('card');
  }, [bookmarkEditTick]);
  useEffect(() => {
    if (bookmarkCloseTick > 0) setBookmarkStage('idle');
  }, [bookmarkCloseTick]);
  // The jump in flight; its answer (`bookmark-in-view`) must carry this id.
  const bookmarkJumpRef = useRef<{ id: string; then?: () => void } | null>(null);
  const rollToBookmark = (then?: () => void) => {
    if (!bmAnchorRef.current) return;
    const id = `bm-${++jumpSeqRef.current}`;
    bookmarkJumpRef.current = { id, then };
    send('jump-to-bookmark', { id });
  };
  useEffect(() => {
    if (bookmarkArriveTick === 0 || !bmAnchor) return;
    clearBookmarkTimers();
    setBookmarkStage('idle');
    bookmarkTimersRef.current.push(window.setTimeout(() => rollToBookmark(() => setBookmarkStage('card')), prefersReducedMotion() ? 0 : 350));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookmarkArriveTick]);
  // The drop zone over the frame: every pointer position is sent to the page
  // as a probe; the latest answer (a moment later) is the spot. The probe's
  // point is echoed back, so a stale answer for another point is ignored.
  const probeRef = useRef<{ x: number; y: number; anchor: { anchor: HtmlAnchor; side: 'before' | 'after' } | null; rect: BridgeRect | null } | null>(null);
  const lastProbeSentRef = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    if (!onDropBookmark) return;
    return registerDropZone((point) => {
      const el = frameRef.current;
      if (!el || !readyRef.current) return null;
      const f = el.getBoundingClientRect();
      if (point.x < f.left || point.x > f.right || point.y < f.top || point.y > f.bottom) return null;
      const x = Math.round(point.x - f.left - el.clientLeft);
      const y = Math.round(point.y - f.top - el.clientTop);
      const last = lastProbeSentRef.current;
      if (!last || Math.abs(last.x - x) > 1 || Math.abs(last.y - y) > 1) {
        lastProbeSentRef.current = { x, y };
        post('probe-bookmark', { x, y });
      }
      const p = probeRef.current;
      if (!p || !p.anchor || !p.rect || Math.abs(p.x - x) > 24 || Math.abs(p.y - y) > 24) return null;
      const ox = f.left + el.clientLeft;
      const oy = f.top + el.clientTop;
      return {
        kind: 'html',
        anchor: { anchor: p.anchor.anchor, side: p.anchor.side },
        line: { left: ox + (p.rect.left ?? p.rect.x ?? 0), top: oy + (p.rect.top ?? p.rect.y ?? 0), width: p.rect.width },
        key: `html:${p.anchor.side}:${p.anchor.anchor.exact.slice(0, 40)}`,
      };
    });
  }, [onDropBookmark, post]);

  const jump = useCallback(
    (anchor: HtmlAnchor, color: HighlightColor, from: Element | null | undefined) => {
      stopJumpEffects();
      const id = `jump-${++jumpSeqRef.current}`;
      jumpRef.current = { id, color, from: from ?? null };
      send('jump-to-anchor', { id, anchor });
    },
    [send, stopJumpEffects],
  );

  useImperativeHandle(
    ref,
    () => ({
      scrollToHighlight: (id, opts) => {
        const h = highlightsRef.current.find((x) => x.id === id);
        if (h) jump(h.anchor, h.color, opts?.from);
      },
      scrollToAnchor: (anchor, opts) => jump(anchor, opts?.color ?? 'yellow', opts?.from),
      clearSelection: () => send('clear-selection'),
      scrollToBookmark: () => rollToBookmark(),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [jump, send],
  );

  // The boxes the bridge reported, read in PAGE coordinates on every call:
  // the glow re-measures each frame, so the halo follows the pane if the
  // layout moves while it runs, and reads the latest `anchor-rects` so it
  // follows the page when that scrolls. The frame's border is outside its
  // viewport.
  const targetFromRects = useCallback((id: string, first: BridgeRect[]): GlowTarget => ({
    getClientRects: () => {
      const el = frameRef.current;
      if (!el) return [] as unknown as DOMRectList;
      const f = el.getBoundingClientRect();
      const ox = f.left + el.clientLeft;
      const oy = f.top + el.clientTop;
      const live = glowRectsRef.current;
      const rects = live && live.id === id ? live.rects : first;
      return rects.map((r) => {
        const left = ox + (r.left ?? r.x ?? 0);
        const top = oy + (r.top ?? r.y ?? 0);
        return { left, top, width: r.width, height: r.height, right: left + r.width, bottom: top + r.height, x: left, y: top };
      }) as unknown as DOMRectList;
    },
  }), []);

  // On every (re)load: forget readiness and say hello. The page's first
  // `ready` can arrive before this component listens; `hello` makes it answer
  // again with ready, outline and section (bridge/PROTOCOL.md).
  const handleFrameLoad = useCallback(() => {
    readyRef.current = false;
    post('hello');
  }, [post]);

  // ─── page → app ────────────────────────────────────────────────────────
  const callbacks = useRef({ onSelection, onSelectionCleared, onPointerDown, onHighlightClick, onOpenLink });
  useEffect(() => {
    callbacks.current = { onSelection, onSelectionCleared, onPointerDown, onHighlightClick, onOpenLink };
  });

  useEffect(() => {
    if (!embed) return;
    readyRef.current = false;
    const onMessage = (event: MessageEvent) => {
      const msg = readBridgeMessage(event, {
        origin: embed.origin,
        source: frameRef.current?.contentWindow ?? null,
        token: embed.token,
      });
      if (!msg) return;
      const frame = frameRef.current?.getBoundingClientRect() ?? { left: 0, top: 0 };
      switch (msg.type) {
        case 'ready': {
          readyRef.current = true;
          paintHighlights();
          sendBookmark();
          const pending = pendingRef.current;
          pendingRef.current = null;
          if (pending) {
            const { type, ...rest } = pending as { type: string };
            post(type, rest);
          }
          break;
        }
        case 'outline':
          setBridgeSections(msg.sections);
          break;
        case 'section':
          // -1 = above the first heading: no section to name yet.
          setCurrent(msg.index < 0 ? null : { heading: msg.heading, index: msg.index });
          break;
        case 'selection': {
          const r = toPageRect(msg.rect, frame);
          callbacks.current.onSelection({
            text: msg.text,
            anchor: msg.anchor,
            // The bridge names the section the selection sits in; the section in view
            // is only the fallback for an older bridge.
            section: msg.section !== undefined ? (msg.section || null) : (currentRef.current?.heading ?? null),
            x: r.left + r.width / 2,
            y: r.bottom,
          });
          break;
        }
        case 'selection-cleared':
          callbacks.current.onSelectionCleared?.();
          break;
        case 'pointer-down':
          callbacks.current.onPointerDown?.();
          break;
        case 'highlight-click': {
          const h = highlightsRef.current.find((x) => x.id === msg.id);
          if (!h) break;
          const r = toPageRect(msg.rect, frame);
          callbacks.current.onHighlightClick(h, r.left + r.width / 2, r.bottom);
          break;
        }
        case 'open-link':
          callbacks.current.onOpenLink(msg.url);
          break;
        case 'bookmark-probe':
          probeRef.current = { x: msg.x, y: msg.y, anchor: msg.anchor, rect: msg.rect };
          break;
        case 'bookmark-rect':
          setBookmarkRect(msg.rect);
          break;
        case 'bookmark-not-found': {
          const pendingBm = bookmarkJumpRef.current;
          bookmarkJumpRef.current = null;
          setBookmarkRect(null);
          // Anchor gone: no roll, no flash — the card still comes, at the top.
          pendingBm?.then?.();
          break;
        }
        case 'bookmark-in-view': {
          const pendingBm = bookmarkJumpRef.current;
          if (!pendingBm || pendingBm.id !== msg.id) break;
          bookmarkJumpRef.current = null;
          setBookmarkRect(msg.rect);
          if (prefersReducedMotion()) { pendingBm.then?.(); break; }
          setBookmarkFlash(true);
          bookmarkTimersRef.current.push(window.setTimeout(() => {
            setBookmarkFlash(false);
            pendingBm.then?.();
          }, FLASH_MS));
          break;
        }
        case 'anchor-in-view': {
          const pendingJump = jumpRef.current;
          if (!pendingJump || pendingJump.id !== msg.id) break;
          jumpRef.current = null;
          stopJumpEffects();
          const frameEl = frameRef.current;
          if (!frameEl || msg.rects.length === 0) break;
          glowRectsRef.current = { id: msg.id, rects: msg.rects, version: 0 };
          const target = targetFromRects(msg.id, msg.rects);
          const targets = () => [target];
          const motionKey = () => glowRectsRef.current?.version ?? 0;
          // Halo + lift over the frame, like the chat; white paper in every
          // theme, like the PDF. Clipped to the frame so nothing leaks out.
          const glow = () => {
            glowStopRef.current = showFlashGlow({ targets, motionKey, color: pendingJump.color, clip: frameEl, lift: true, paper: true });
          };
          if (pendingJump.from) {
            threadCancelRef.current = drawJumpThread({
              from: pendingJump.from,
              to: targets,
              onArrive: () => {
                threadCancelRef.current = null;
                glow();
              },
            });
          } else {
            glow();
          }
          break;
        }
        case 'anchor-rects': {
          const live = glowRectsRef.current;
          if (!live || live.id !== msg.id) break;
          glowRectsRef.current = { id: live.id, rects: msg.rects, version: live.version + 1 };
          break;
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [embed, paintHighlights, post, stopJumpEffects, targetFromRects, sendBookmark]);

  // ─── header popovers ───────────────────────────────────────────────────
  useEffect(() => {
    if (!panel) return;
    const close = () => setPanel(null);
    const onDown = (e: MouseEvent) => {
      if (headerRef.current?.contains(e.target as Node)) return;
      close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    // A click inside the iframe never bubbles to this document, but it does
    // pull focus out of it — that is the signal that the reader moved on.
    window.addEventListener('blur', close);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', close);
    };
  }, [panel]);

  const unfrozen = source.unfrozen;
  const chipLabel = current?.heading ?? S.outline;
  const subtitle = useMemo(
    () => S.subtitle(sections.length, unfrozen.length === 0),
    [S, sections.length, unfrozen.length],
  );

  return (
    <div
      data-testid="html-pane"
      // The middle column's source — same keyboard region as PDF and video.
      data-focus-region="source"
      className="syflo-html-pane @container flex min-w-0 flex-1 flex-col overflow-hidden bg-gray-100"
    >
      <div ref={headerRef} className="relative flex shrink-0 items-center gap-3 border-b border-gray-200 bg-white px-5 py-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
          <Code size={16} aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1" {...overflowTipFromText({ wide: true })}>
          <p data-overflow-label="" className="truncate text-[13px] font-semibold leading-snug text-gray-900">
            {source.title}
          </p>
          <p data-overflow-label="" className="truncate text-[11.5px] text-gray-500">{subtitle}</p>
        </div>

        {unfrozen.length > 0 && (
          <button
            type="button"
            data-testid="html-unfrozen-badge"
            data-focus-item="html-unfrozen"
            aria-haspopup="menu"
            aria-expanded={panel === 'warnings'}
            onClick={() => setPanel((p) => (p === 'warnings' ? null : 'warnings'))}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-1.5 py-px text-[10px] font-semibold text-amber-700"
          >
            <TriangleAlert size={10} aria-hidden="true" />
            {S.unfrozenBadge(unfrozen.length)}
          </button>
        )}

        <button
          type="button"
          data-testid="html-outline-chip"
          data-focus-item="html-outline"
          aria-haspopup="menu"
          aria-expanded={panel === 'outline'}
          onClick={(e) => {
            clearOverflowTip(e.currentTarget);
            setPanel((p) => (p === 'outline' ? null : 'outline'));
          }}
          {...overflowTipFromText()}
          className="inline-flex min-w-0 max-w-[45%] shrink items-center gap-1.5 rounded-full bg-gray-100 px-2.5 py-[3px] text-xs text-gray-600 transition-colors hover:bg-gray-200"
        >
          <List size={14} className="shrink-0" aria-hidden="true" />
          <span data-overflow-label="" className="truncate">{chipLabel}</span>
          <ChevronDown size={14} className="shrink-0" aria-hidden="true" />
        </button>
        {/* The bookmark symbol, LAST at the right end (ADR-0022 §00 A). */}
        {onDropBookmark && (
          <BookmarkSource
            active={Boolean(bookmark)}
            onDrop={onDropBookmark}
            onJump={onJumpToBookmark}
            focusItem="html-bookmark"
            testId="html-bookmark-source"
          />
        )}

        {panel === 'outline' && (
          <div
            role="menu"
            aria-label={S.outline}
            className="absolute right-5 top-[52px] z-40 max-h-[60vh] w-max min-w-[14rem] max-w-[24rem] overflow-y-auto rounded-xl border border-gray-100 bg-white py-1 shadow-2xl"
          >
            {sections.length === 0 && (
              <p className="px-3 py-1.5 text-[12.5px] text-gray-400">{S.outlineEmpty}</p>
            )}
            {sections.map((s, i) => (
              <button
                key={`${i}-${s.heading}`}
                type="button"
                role="menuitem"
                data-focus-item={`html-section-${i}`}
                onClick={() => {
                  setPanel(null);
                  setCurrent({ heading: s.heading, index: i });
                  send('scroll-to-section', { index: i });
                }}
                style={{ paddingLeft: `${0.75 + Math.max(0, Math.min(s.level, 3) - 1) * 0.75}rem` }}
                className={`block w-full whitespace-nowrap py-1.5 pr-3 text-left text-[12.5px] transition-colors ${
                  current?.index === i
                    ? 'bg-blue-50 font-semibold text-blue-700'
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                {s.heading}
              </button>
            ))}
          </div>
        )}

        {panel === 'warnings' && (
          <div
            role="menu"
            aria-label={S.unfrozenTitle}
            className="absolute right-5 top-[52px] z-40 w-max min-w-[16rem] max-w-[28rem] rounded-xl border border-gray-100 bg-white p-3 shadow-2xl"
          >
            <p className="mb-1.5 flex items-center gap-1.5 text-[12.5px] italic text-gray-400">
              <TriangleAlert size={13} className="shrink-0" aria-hidden="true" />
              {S.cardTitle(unfrozen.length)}
            </p>
            <ul className="mb-2.5 list-disc space-y-0.5 pl-[18px] text-[12.5px] text-gray-400">
              {unfrozen.map((r) => (
                <li key={`${r.url}-${r.reason}`} className="[overflow-wrap:anywhere]">
                  {S.resourceLine(resourceLabel(r.url), S.reason(r.reason))}
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={onRetryFreeze}
              disabled={retryingFreeze}
              aria-busy={retryingFreeze}
              data-focus-item="html-retry"
              className={CARD_ACTION_BTN_DISABLEABLE}
            >
              {retryingFreeze
                ? <Loader2 size={11} className="animate-spin" aria-hidden="true" />
                : <RefreshCw size={11} aria-hidden="true" />}
              {S.retry}
            </button>
          </div>
        )}
      </div>

      <div ref={frameBoxRef} className="relative min-h-0 flex-1 p-4">
        {/* The bookmark over the frame (ADR-0022): drawn where the page says
            the line is, re-placed on every scroll of the page; hidden while
            the line is outside the frame's window. */}
        {embed && htmlBookmark && bookmarkRect && (() => {
          const frameEl = frameRef.current;
          const boxEl = frameBoxRef.current;
          if (!frameEl || !boxEl) return null;
          const f = frameEl.getBoundingClientRect();
          const b = boxEl.getBoundingClientRect();
          const r = toPageRect(bookmarkRect, { left: 0, top: 0 });
          const top = r.top;
          if (top < 0 || top > frameEl.clientHeight) return null;
          const gutterLeft = Math.max(4, r.left - 42);
          return (
            <div
              className="pointer-events-none absolute z-20 overflow-hidden"
              style={{ left: f.left - b.left + frameEl.clientLeft, top: f.top - b.top + frameEl.clientTop, width: frameEl.clientWidth, height: frameEl.clientHeight }}
              data-testid="html-bookmark-layer"
            >
              <BookmarkMark
                top={top}
                // The mark sits in the gutter LEFT of the block (mockup §02: the
                // margin, never on the text); the hairline still spans the block.
                left={gutterLeft}
                width={Math.max(120, Math.min(r.left + r.width, frameEl.clientWidth) - gutterLeft)}
                hangUp={top > frameEl.clientHeight * 0.62}
                flash={bookmarkFlash}
                card={bookmarkStage === 'card' ? bookmarkCard : undefined}
                onToggle={() => setBookmarkStage((st) => (st === 'card' ? 'idle' : 'card'))}
                testId="html-bookmark"
              />
            </div>
          );
        })()}
        {embed ? (
          <iframe
            ref={frameRef}
            data-testid="html-source-frame"
            title={S.frameTitle(source.title)}
            src={embed.url}
            sandbox={SANDBOX}
            onLoad={handleFrameLoad}
            // Literal white paper (STYLE.md fixed constants): the page assumes a white canvas
            // and `bg-white` would turn dark in Matrix.
            style={{ backgroundColor: '#fff' }}
            className="h-full w-full rounded-xl border border-gray-200 shadow-sm"
          />
        ) : embedFailed ? (
          <p className="text-[13px] text-gray-500">{S.loadFailed}</p>
        ) : (
          <p className="flex items-center gap-2 text-[13px] text-gray-500" aria-busy="true">
            <Loader2 size={14} className="animate-spin" aria-hidden="true" />
            {S.loading}
          </p>
        )}
      </div>
    </div>
  );
}
