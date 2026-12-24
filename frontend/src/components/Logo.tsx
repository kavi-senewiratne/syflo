/**
 * Logo.tsx
 *
 * Theme-aware Syflo logo for the sidebar header. Every theme shares the same
 * core idea — the "branch mark", one stream forking into two nodes, Syflo's
 * branching chat trees as a sign — but renders it in its own material:
 * sticker ink (Ink Blue), pixels (Mushroom Kingdom), engraving (Hyrule),
 * phosphor terminal (Matrix), flat (Basic, theme id "professional").
 *
 * Design source of truth: design/mockup-logo-themes.html (the sidebar-header
 * cells). Colors and fonts here are the fixed brand constants of each theme's
 * logo — intentionally hardcoded, not the semantic UI tokens.
 */
import { useId, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import type { ThemeId } from '../theme';

// The theme lives as a `data-theme` attribute on <html> (see theme.ts), so a
// MutationObserver is the change signal — no prop drilling from SettingsModal.
function subscribeToTheme(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  return () => observer.disconnect();
}

function readTheme(): ThemeId {
  return (document.documentElement.dataset.theme as ThemeId | undefined) ?? 'professional';
}

// Matrix glitch mark — the same branch mark as the app/dock icon
// (design/mockup-logo-icons-round6.html, Matrix section): dark and light
// ghost copies offset sideways, the phosphor-green mark on top split into
// three horizontal bands with the middle band shifted (the "glitch"), plus
// a soft green glow. Replaces the old ">_" terminal prefix in the wordmark
// (user decision 2026-07-26) — the SYFLO text stays.
function MatrixMark({ size = 20 }: { size?: number }) {
  // <use>/<clipPath> need document-unique ids; the logo renders twice
  // (sidebar + empty state). React 19's useId emits non-alphanumeric
  // characters that are shaky inside url(#…), so strip them.
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const markId = `mx-mark-${uid}`;
  const topId = `mx-top-${uid}`;
  const bandId = `mx-band-${uid}`;
  const bottomId = `mx-bottom-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        <g id={markId}>
          <path d="M8 24 H 22 C 28 24, 29 15, 36 13" strokeWidth="4.5" strokeLinecap="round" fill="none" />
          <path d="M22 24 C 28 24, 29 33, 36 35" strokeWidth="4.5" strokeLinecap="round" fill="none" />
          <circle cx="7" cy="24" r="3.6" />
          <circle cx="39" cy="12.5" r="5.5" />
          <circle cx="39" cy="35.5" r="5.5" />
        </g>
        <clipPath id={topId}><rect x="-6" y="-4" width="60" height="23" /></clipPath>
        <clipPath id={bandId}><rect x="-6" y="19" width="60" height="7.5" /></clipPath>
        <clipPath id={bottomId}><rect x="-6" y="26.5" width="60" height="26" /></clipPath>
      </defs>
      <use href={`#${markId}`} stroke="#0F7A3C" fill="#0F7A3C" transform="translate(-2.6, 0)" opacity="0.75" />
      <use href={`#${markId}`} stroke="#8CF5B0" fill="#8CF5B0" transform="translate(2.6, 0.6)" opacity="0.35" />
      <g style={{ filter: 'drop-shadow(0 0 4px rgba(43,231,107,0.5))' }}>
        <use href={`#${markId}`} stroke="#2BE76B" fill="#2BE76B" clipPath={`url(#${topId})`} />
        <use href={`#${markId}`} stroke="#2BE76B" fill="#2BE76B" clipPath={`url(#${bandId})`} transform="translate(4.2, 0)" />
        <use href={`#${markId}`} stroke="#2BE76B" fill="#2BE76B" clipPath={`url(#${bottomId})`} transform="translate(-1.4, 0)" />
      </g>
    </svg>
  );
}


// Simply Blue (theme id "professional"): bare mark + wordmark in the theme's
// own UI face.
//
// Bare mark, no tile (user choice 2026-08-22, design/mockup-logo-simply-blue-
// round9.html §03/S5 + round11.html/R2). Two-tone without a second hue: the
// nodes are RINGS — white hole, blue wall — while trunk and origin node stay
// solid. Geometry R2: nodes at (41.77|11.35) and (41.77|36.65) so the branch
// cap ends exactly on the hole's edge.
//
// Wordmark (round 15/16, user choices 2026-08-25/28): the SAME face as the
// rest of the theme, mixed case, 600/15 px, "flo" in the mark's own blue,
// ink gray-800 — the exact ink of the empty-state headline it sits above.
//
// VERTICAL ALIGNMENT — round 17 (user decision 2026-12-09): the word's INK
// CENTRE sits on the mark's trunk line, i.e. the midpoint between the two
// ring nodes. Rounds 13–16 anchored the mark on the cap band with a constant
// offset measured on macOS (SF Pro). That constant was wrong everywhere else:
// `system-ui` resolves to Noto Sans on Linux and Segoe UI on Windows, each
// with its own cap height, ascent and descender, so the mark drifted off the
// text by platform. The offset is therefore MEASURED at mount from the font
// the browser actually used (canvas TextMetrics on the computed font), and
// the ink band is the real one — ascender of "S/f/l" to descender of "y" —
// not the line box, whose centre the flex row would otherwise use.
export function measureInkCentreOffset(
  word: HTMLElement,
  mark: HTMLElement,
  scale: number,
): number | null {
  const ctx = document.createElement('canvas').getContext?.('2d');
  if (!ctx || typeof ctx.measureText !== 'function') return null;
  const cs = getComputedStyle(word);
  ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const m = ctx.measureText(word.textContent ?? '');
  if (!Number.isFinite(m.actualBoundingBoxAscent)) return null;
  // Where the baseline sits on screen: a zero-size inline probe aligned to it.
  const probe = document.createElement('span');
  probe.style.fontSize = '0';
  probe.style.verticalAlign = 'baseline';
  word.appendChild(probe);
  const baseline = probe.getBoundingClientRect().top;
  probe.remove();
  const inkCentre = baseline - (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2 * scale;
  const r = mark.getBoundingClientRect();
  const markCentre = r.top + r.height / 2 - parseFloat(mark.style.top || '0') * scale;
  return (inkCentre - markCentre) / scale;
}

function BasicLogo({ scale = 1 }: { scale?: number }) {
  const wordRef = useRef<HTMLSpanElement>(null);
  const markRef = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    const word = wordRef.current;
    const mark = markRef.current;
    if (!word || !mark) return;
    let cancelled = false;
    const apply = () => {
      if (cancelled) return;
      const offset = measureInkCentreOffset(word, mark as unknown as HTMLElement, scale);
      if (offset !== null) mark.style.top = `${offset.toFixed(2)}px`;
    };
    apply();
    // A web font that arrives later changes the metrics; the system face
    // used here is ready at once, but keep the logo honest if that changes.
    document.fonts?.ready.then(apply);
    return () => { cancelled = true; };
  }, [scale]);
  return (
    <>
      <svg
        ref={markRef}
        width="20.83"
        height="20"
        viewBox="0 0 50 48"
        fill="none"
        aria-hidden="true"
        style={{ position: 'relative', display: 'block' }}
      >
        <path d="M11 24 H 22 C 28 24, 29 15, 36 13" stroke="#2563EB" strokeWidth="5" strokeLinecap="round" />
        <path d="M22 24 C 28 24, 29 33, 36 35" stroke="#2563EB" strokeWidth="5" strokeLinecap="round" />
        <circle cx="8" cy="24" r="4" fill="#2563EB" />
        <circle cx="41.77" cy="11.35" r="5.5" fill="#FFFFFF" stroke="#2563EB" strokeWidth="4" />
        <circle cx="41.77" cy="36.65" r="5.5" fill="#FFFFFF" stroke="#2563EB" strokeWidth="4" />
      </svg>
      <span
        ref={wordRef}
        style={{
          fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif",
          fontWeight: 600,
          fontSize: 15,
          letterSpacing: '-0.02em',
          color: '#1E2939',
        }}
      >
        Sy<span style={{ color: '#2563EB' }}>flo</span>
      </span>
    </>
  );
}

const VARIANTS: Record<ThemeId, React.ReactNode> = {
  // Rendered by <Logo/> itself so the scale reaches the measurement.
  professional: null,

  'ink-blue': (
    <>
      <svg width="20" height="20" viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <circle cx="7" cy="24" r="5" fill="#3B82F6" stroke="#1C2B4A" strokeWidth="3" />
        <path d="M11 24 H 22 C 28 24, 29 15, 36 13" stroke="#1C2B4A" strokeWidth="4" strokeLinecap="round" />
        <path d="M22 24 C 28 24, 29 33, 36 35" stroke="#1C2B4A" strokeWidth="4" strokeLinecap="round" />
        <circle cx="39" cy="12.5" r="5.5" fill="#34D399" stroke="#1C2B4A" strokeWidth="3" />
        <circle cx="39" cy="35.5" r="5.5" fill="#3B82F6" stroke="#1C2B4A" strokeWidth="3" />
      </svg>
      <span
        style={{
          fontFamily: "'Space Grotesk', 'DM Sans', sans-serif",
          fontWeight: 700,
          fontSize: 17,
          letterSpacing: '-0.02em',
          color: '#14263F',
        }}
      >
        Sy<span style={{ color: '#3B82F6' }}>flo</span>
      </span>
    </>
  ),

  'mushroom-kingdom': (
    <>
      {/* The branch mark, not the mushroom (user choice 2026-08-25,
          design/mockup-logo-round15.html §05, variant A). The dock icon has
          carried this pixel branch all along — a trunk, two steps, two nodes —
          and only the sidebar head still showed a mushroom, so the app said
          two different things about what Syflo is.

          Colors since 2026-09-10 (design/mockup-logo-mushroom-colors.html,
          §03 variant H3): accent-red trunk, both nodes in question-block
          gold — the dock icon's own pair, just two inks. This replaces the
          navy trunk + gold/red nodes of round 15/§05; the user wanted the
          near-black out of the mark (the wordmark's "Sy" keeps the text ink,
          that one was not in question). crispEdges so the sprite stays sharp
          at any scale. */}
      <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
        <g shapeRendering="crispEdges">
          <g fill="#D8433B">
            <rect x="4" y="20" width="16" height="8" />
            <rect x="16" y="12" width="10" height="8" />
            <rect x="16" y="28" width="10" height="8" />
          </g>
          <rect x="26" y="4" width="14" height="14" fill="#EFB43A" />
          <rect x="26" y="30" width="14" height="14" fill="#EFB43A" />
        </g>
      </svg>
      {/* Wortmarke in der Pixel-Display-Schrift des Themes (wie die
          MODELS-/Sektions-Labels), nicht mehr Baloo 2 — Farben unverändert
          (Nutzerkorrektur 2026-07-22). */}
      <span
        style={{
          fontFamily: "'Press Start 2P', monospace",
          fontSize: 12,
          lineHeight: 1,
          color: '#23234A',
        }}
      >
        Sy<span style={{ color: '#D8433B' }}>flo</span>
      </span>
    </>
  ),

  hyrule: (
    <>
      <svg width="23" height="16" viewBox="0 0 86 60" fill="none" aria-hidden="true">
        <path d="M6 30 H 34 C 44 30, 46 16, 58 13" stroke="#2AA198" strokeWidth="5" strokeLinecap="round" />
        <path d="M34 30 C 44 30, 46 44, 58 47" stroke="#2AA198" strokeWidth="5" strokeLinecap="round" />
        <rect x="58" y="4" width="15" height="15" transform="rotate(45 65.5 11.5)" fill="#B8963A" />
        <rect x="58" y="38" width="15" height="15" transform="rotate(45 65.5 45.5)" fill="#B8963A" />
      </svg>
      <span
        style={{
          fontFamily: "'Marcellus', serif",
          fontSize: 15,
          letterSpacing: '0.18em',
          textTransform: 'uppercase',
          color: '#33372A',
        }}
      >
        Syflo
      </span>
    </>
  ),

  matrix: (
    <>
      <MatrixMark size={20} />
      <span
        style={{
          fontFamily: "'Share Tech Mono', 'IBM Plex Mono', monospace",
          fontSize: 13,
          letterSpacing: '0.1em',
          textTransform: 'uppercase',
          color: '#2BE76B',
          textShadow: '0 0 8px rgba(43, 231, 107, 0.35)',
        }}
      >
        SYFLO
      </span>
    </>
  ),
};

interface LogoProps {
  className?: string;
  // Vergrößert das Logo rein visuell (transform) — die Varianten behalten
  // ihre für die Sidebar abgestimmten Pixelmaße. Für den Empty-State (~1.6).
  scale?: number;
  // The mark alone, without the wordmark — for the collapsed rail (user
  // request 2026-11-20: "nur das Symbol"). Every variant is [mark, word],
  // so a rule in index.css hides the last child instead of each theme
  // growing a second variant.
  markOnly?: boolean;
}

export function Logo({ className, scale = 1, markOnly = false }: LogoProps) {
  const theme = useSyncExternalStore(subscribeToTheme, readTheme);
  return (
    <span
      className={[className, markOnly ? 'syflo-logo-mark-only' : null].filter(Boolean).join(' ') || undefined}
      role="img"
      aria-label="Syflo"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: markOnly ? 0 : 9,
        lineHeight: 1,
        ...(scale !== 1
          ? { transform: `scale(${scale})`, transformOrigin: 'center' }
          : null),
      }}
    >
      {theme === 'professional' ? <BasicLogo scale={scale} /> : VARIANTS[theme]}
    </span>
  );
}
