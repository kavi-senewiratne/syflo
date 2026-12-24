/**
 * Sprung-Flash im Chat (highlightAnchors.ts, paintFlashChatRange).
 *
 * Seit 2026-11-22 kommt der ganze Flash aus den Overlay-Gruppen in
 * flashGlow.ts: Halo um die Silhouette und Aufhellung der Fläche in der
 * Farbe der Markierung. Kein ::highlight-Flash-Stil mehr — der lief über
 * eine Custom Property auf der Nachrichten-Zeile und kostete auf
 * formelreichen Antworten 59 ms pro Frame.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const registry = () => (CSS as unknown as { highlights: Map<string, unknown> }).highlights;

beforeAll(() => {
  if (!('highlights' in CSS)) (CSS as unknown as { highlights: Map<string, unknown> }).highlights = new Map();
  if (!('Highlight' in globalThis)) (globalThis as unknown as { Highlight: unknown }).Highlight = class { priority = 0; };
});

const { paintFlashChatRange, clearFlashChatRange } = await import('../chat/highlightAnchors');

const mkRoot = () => {
  const root = document.createElement('div');
  root.textContent = 'Hello world!';
  document.body.appendChild(root);
  return root;
};
const layer = () => document.querySelector('[data-syflo-flash-glow]');
const lift = () => layer()?.querySelector('.syflo-hl-flash-lift') ?? null;

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
  registry().clear();
});

describe('chat flash = halo + lift overlay in the mark colour', () => {
  it('legt Halo und Lift in der Farbe der Markierung an, keinen ::highlight-Stil', () => {
    paintFlashChatRange('m1', mkRoot(), { startOffset: 4, endOffset: 10, color: 'green' });
    expect(Array.from(registry().keys()).filter((k) => k.includes('flash'))).toEqual([]);
    expect(layer()!.getAttribute('data-syflo-flash-glow')).toBe('green');
    expect(lift()!.getAttribute('data-color')).toBe('green');
    clearFlashChatRange('m1');
  });

  it('wechselt die Farbe, wenn ein anderer Sprung eine andere Markierung trifft', () => {
    const root = mkRoot();
    paintFlashChatRange('m1', root, { startOffset: 0, endOffset: 3, color: 'green' });
    paintFlashChatRange('m1', root, { startOffset: 0, endOffset: 3, color: 'pink' });
    expect(document.querySelectorAll('[data-syflo-flash-glow]').length).toBe(1);
    expect(lift()!.getAttribute('data-color')).toBe('pink');
    clearFlashChatRange('m1');
  });

  it('startet den Flash einmal pro Sprung, nicht pro Commit', () => {
    const root = mkRoot();
    paintFlashChatRange('m1', root, { startOffset: 0, endOffset: 3, color: 'green' });
    const first = layer();
    paintFlashChatRange('m1', root, { startOffset: 0, endOffset: 3, color: 'green' });
    expect(layer()).toBe(first);
    clearFlashChatRange('m1');
  });

  it('räumt auf, wenn der Flash endet oder der Besitzer wechselt', () => {
    const root = mkRoot();
    paintFlashChatRange('m1', root, { startOffset: 0, endOffset: 3, color: 'yellow' });
    expect(layer()).not.toBeNull();
    paintFlashChatRange('m2', mkRoot(), null); // eine fremde Bubble räumt nichts weg
    expect(layer()).not.toBeNull();
    paintFlashChatRange('m1', root, null);
    expect(layer()).toBeNull();
  });
});
