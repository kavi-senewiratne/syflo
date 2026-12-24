/**
 * Der Faden vom Zitat zur Quelle (jumpThread.ts).
 *
 * Nutzer-Report 2026-11-20: Das Aufglühen im Paper verpuffte, weil der Blick
 * noch auf dem Link im Chat lag. Mockup-jump-transition C: erst zieht sich
 * eine Linie vom Zitat zur Stelle, DANN glüht sie — der Glow startet erst mit
 * `onArrive`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { THREAD_DOT_MS, THREAD_DRAW_MS, THREAD_FADE_MS, drawJumpThread } from '../jumpThread';

const box = (left: number, top: number, width: number, height: number) =>
  ({ left, top, width, height, right: left + width, bottom: top + height }) as DOMRect;

const rects = (...list: DOMRect[]) => ({ getClientRects: () => list as unknown as DOMRectList });

const source = (rect: DOMRect) => {
  const el = document.createElement('span');
  el.getBoundingClientRect = () => rect;
  document.body.appendChild(el);
  return el;
};

const thread = () => document.querySelector('[data-syflo-jump-thread]') as SVGSVGElement | null;

let reduced = false;
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: reduced && q.includes('reduced-motion') }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  reduced = false;
  document.body.innerHTML = '';
});

describe('jump thread', () => {
  it('zeichnet Linie + Punkt vom Zitat (rechts) zur Stelle (links) im Akzent-Token', () => {
    const onArrive = vi.fn();
    // Chat-Link bei x 800, Markierung im PDF bei x 100–300.
    drawJumpThread({ from: source(box(800, 20, 120, 18)), to: () => [rects(box(100, 300, 200, 15))], onArrive });

    const svg = thread()!;
    expect(svg.classList.contains('syflo-jump-thread')).toBe(true);
    const path = svg.querySelector('path')!;
    // Start an der linken Kante des Links, Ende an der rechten Kante der Stelle.
    expect(path.getAttribute('d')).toMatch(/^M 800 29 C /);
    expect(path.getAttribute('d')).toMatch(/, 302 307\.5$/);
    const dot = svg.querySelector('circle')!;
    expect(dot.getAttribute('cx')).toBe('302');
    // jsdom kennt kein animate(): dort steht die Linie sofort; die Dash-Länge
    // ist gesetzt, damit die Web Animation im Browser etwas einzuziehen hat.
    expect(path.style.strokeDasharray).toBe('1000');
    // Die Farbe kommt NICHT aus dem Modul: kein stroke-Attribut, nur die Klasse
    // (index.css: var(--color-blue-600), also der Akzent des Themes).
    expect(path.getAttribute('stroke')).toBeNull();
    expect(onArrive).not.toHaveBeenCalled();
  });

  it('ruft onArrive erst nach Linie + Punkt und räumt nach dem Verblassen auf', () => {
    const onArrive = vi.fn();
    drawJumpThread({ from: source(box(800, 20, 120, 18)), to: () => [rects(box(100, 300, 200, 15))], onArrive });

    vi.advanceTimersByTime(THREAD_DRAW_MS - 1);
    expect(thread()!.classList.contains('is-landed')).toBe(false);
    vi.advanceTimersByTime(1);
    expect(thread()!.classList.contains('is-landed')).toBe(true);
    expect(onArrive).not.toHaveBeenCalled();

    vi.advanceTimersByTime(THREAD_DOT_MS);
    expect(onArrive).toHaveBeenCalledTimes(1);
    expect(thread()!.classList.contains('is-fading')).toBe(true);

    vi.advanceTimersByTime(THREAD_FADE_MS);
    expect(thread()).toBeNull();
  });

  it('Abbruch entfernt die Linie, ohne onArrive zu rufen', () => {
    const onArrive = vi.fn();
    const cancel = drawJumpThread({ from: source(box(800, 20, 120, 18)), to: () => [rects(box(100, 300, 200, 15))], onArrive });
    vi.advanceTimersByTime(100);
    cancel();
    expect(thread()).toBeNull();
    vi.advanceTimersByTime(2000);
    expect(onArrive).not.toHaveBeenCalled();
  });

  it('ohne Ziel-Rechtecke gibt es keine Linie — der Glow startet sofort', () => {
    const onArrive = vi.fn();
    drawJumpThread({ from: source(box(800, 20, 120, 18)), to: () => [], onArrive });
    expect(thread()).toBeNull();
    expect(onArrive).toHaveBeenCalledTimes(1);
  });

  it('bei prefers-reduced-motion entfällt die Linie, der Glow bleibt', () => {
    reduced = true;
    const onArrive = vi.fn();
    drawJumpThread({ from: source(box(800, 20, 120, 18)), to: () => [rects(box(100, 300, 200, 15))], onArrive });
    expect(thread()).toBeNull();
    expect(onArrive).toHaveBeenCalledTimes(1);
  });

  it('eine Stelle RECHTS vom Zitat wird an ihrer linken Kante getroffen', () => {
    drawJumpThread({ from: source(box(100, 20, 120, 18)), to: () => [rects(box(600, 300, 200, 15))], onArrive: () => {} });
    const path = thread()!.querySelector('path')!;
    expect(path.getAttribute('d')).toMatch(/^M 220 29 C /);
    expect(path.getAttribute('d')).toMatch(/, 598 307\.5$/);
  });
});
