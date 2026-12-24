/**
 * Der gemeinsame Sprung-Halo (flashGlow.ts).
 *
 * Ein Signal für alle Flächen: PDF, Chat, Transcript und Kapitel legen
 * dieselbe Gruppe über die markierte Stelle, damit überall die GANZE Stelle
 * aufglüht statt nur ihres Unterstrichs (Nutzerwunsch 2026-08-16).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FLASH_GLOW_HEX, FLASH_GLOW_MS, clipToOverflowAncestors, paintedRectsOfElement, showFlashGlow, textRectsOfRange } from '../flashGlow';

const box = (left: number, top: number, width: number, height: number) =>
  ({ left, top, width, height }) as DOMRect;

const rects = (...list: DOMRect[]) => ({
  getClientRects: () => list as unknown as DOMRectList,
});

const layer = () => document.querySelector('[data-syflo-flash-glow]') as HTMLElement | null;

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('flash glow', () => {
  it('legt eine Halo-Gruppe in der Farbe der Markierung an', () => {
    const stop = showFlashGlow({ targets: () => [rects(box(10, 20, 50, 16))], color: 'green' });

    const group = layer()!.firstElementChild as HTMLElement;
    expect(group.className).toBe('syflo-hl-flash-group');
    expect(group.style.getPropertyValue('--flash-color')).toBe(FLASH_GLOW_HEX.green);
    stop();
  });

  it('malt den Lift auf dieselben Rechtecke, wenn gewünscht', () => {
    const stop = showFlashGlow({ targets: () => [rects(box(10, 20, 50, 16))], color: 'blue', lift: true });
    const lift = layer()!.querySelector('.syflo-hl-flash-lift') as HTMLElement;
    expect(lift.getAttribute('data-color')).toBe('blue');
    expect(lift.childElementCount).toBe(1);
    expect((lift.children[0] as HTMLElement).style.width).toBe('50px');
    // Ohne `lift` nur der Halo.
    stop();
    const stop2 = showFlashGlow({ targets: () => [rects(box(10, 20, 50, 16))], color: 'blue' });
    expect(layer()!.querySelector('.syflo-hl-flash-lift')).toBeNull();
    stop2();
  });

  it('setzt die Rechtecke relativ zum Clip-Rahmen', () => {
    const clip = document.createElement('div');
    clip.getBoundingClientRect = () => box(100, 50, 400, 300);
    document.body.appendChild(clip);

    const stop = showFlashGlow({
      targets: () => [rects(box(120, 80, 60, 18))],
      color: 'pink',
      clip,
    });

    // Der Rahmen sitzt auf dem Scroller, das Rechteck 20/30 px darin.
    expect(layer()!.style.left).toBe('100px');
    expect(layer()!.style.top).toBe('50px');
    const rect = layer()!.firstElementChild!.children[0] as HTMLElement;
    expect(rect.style.left).toBe('20px');
    expect(rect.style.top).toBe('30px');
    expect(rect.style.width).toBe('60px');
    stop();
  });

  it('lässt zusammengefallene Rechtecke aus', () => {
    // Ein leeres Zeilenstück oder ein Range-Ende ohne Breite ergäbe sonst
    // einen Punkt Halo an einer Stelle ohne Text.
    const stop = showFlashGlow({
      targets: () => [rects(box(0, 0, 40, 16), box(40, 0, 0, 16))],
      color: 'blue',
    });

    expect(layer()!.firstElementChild!.childElementCount).toBe(1);
    stop();
  });

  // Nach 20 ruhigen Frames misst der Halo nur noch jeden 6. Frame. Ein
  // Scroll IM iframe sieht der Clip nicht (scrollTop bleibt 0) — der
  // motionKey meldet ihn, und der Halo misst sofort wieder jeden Frame.
  it('misst sofort neu, wenn sich der motionKey ändert', () => {
    vi.useFakeTimers();
    let version = 0;
    let top = 30;
    const stop = showFlashGlow({
      targets: () => [rects(box(10, top, 60, 18))],
      color: 'blue',
      motionKey: () => version,
    });
    const rect = () => layer()!.firstElementChild!.children[0] as HTMLElement;
    const frame = () => vi.advanceTimersByTime(16);
    for (let i = 0; i < 30; i++) frame();
    expect(rect().style.top).toBe('30px');
    // Ruhig: der nächste Frame misst nicht.
    top = 40;
    frame();
    expect(rect().style.top).toBe('30px');
    // Bewegung gemeldet: der nächste Frame misst.
    version += 1;
    frame();
    expect(rect().style.top).toBe('40px');
    stop();
  });

  it('räumt sich nach dem letzten Puls selbst auf', () => {
    vi.useFakeTimers();
    showFlashGlow({ targets: () => [rects(box(0, 0, 40, 16))], color: 'yellow' });

    expect(layer()).not.toBeNull();
    vi.advanceTimersByTime(FLASH_GLOW_MS + 50);
    expect(layer()).toBeNull();
  });

  describe('Range-Ziele: nur der Text, nie die Block-Kästen', () => {
    // Chromium hängt an Range.getClientRects() die Rahmenkästen aller voll
    // enthaltenen Elemente an — ein ganz markierter Absatz lieferte seinen
    // Kasten in voller Breite, und der Halo glühte rechts neben dem Text
    // auf (Nutzer-Report 2026-11-21). Gemessen wird deshalb pro Textknoten.
    const withRectSpy = (fn: (calls: string[]) => void) => {
      const calls: string[] = [];
      const orig = Range.prototype.getClientRects;
      Range.prototype.getClientRects = function (this: Range) {
        calls.push(this.toString());
        return [box(0, 0, 10, 10)] as unknown as DOMRectList;
      };
      try {
        fn(calls);
      } finally {
        Range.prototype.getClientRects = orig;
      }
    };

    it('misst jeden Textknoten einzeln, auch über Absätze hinweg', () => {
      document.body.innerHTML = '<div id="r"><p>ab</p><p><strong>cd</strong></p><p>ef</p></div>';
      const [a, , e] = Array.from(document.querySelectorAll('p'));
      const range = document.createRange();
      range.setStart(a.firstChild!, 0);
      range.setEnd(e.firstChild!, 2);
      withRectSpy((calls) => {
        expect(textRectsOfRange(range)).toHaveLength(3);
        // Nur Text-Teilstücke — kein Aufruf auf dem Gesamt-Range mit "abcdef".
        expect(calls).toEqual(['ab', 'cd', 'ef']);
      });
    });

    it('schneidet Anfang und Ende auf die Range-Grenzen zu', () => {
      document.body.innerHTML = '<div id="r"><p>abc</p><p>def</p></div>';
      const [a, d] = Array.from(document.querySelectorAll('p'));
      const range = document.createRange();
      range.setStart(a.firstChild!, 1);
      range.setEnd(d.firstChild!, 2);
      withRectSpy((calls) => {
        textRectsOfRange(range);
        expect(calls).toEqual(['bc', 'de']);
      });
    });

    it('lässt leere Teilstücke aus', () => {
      // Ein Range, der genau am Ende eines Knotens beginnt, ergäbe sonst ein
      // zusammengefallenes Teilstück und einen Punkt Halo ohne Text.
      document.body.innerHTML = '<div id="r"><p>ab</p><p>cd</p></div>';
      const [a, c] = Array.from(document.querySelectorAll('p'));
      const range = document.createRange();
      range.setStart(a.firstChild!, 2);
      range.setEnd(c.firstChild!, 2);
      withRectSpy((calls) => {
        expect(calls.length).toBe(0);
        textRectsOfRange(range);
        expect(calls).toEqual(['cd']);
      });
    });

    it('nimmt in showFlashGlow den Text-Pfad für Ranges', () => {
      document.body.innerHTML = '<div id="r"><p>ab</p><p>cd</p></div>';
      const [a, c] = Array.from(document.querySelectorAll('p'));
      const range = document.createRange();
      range.setStart(a.firstChild!, 0);
      range.setEnd(c.firstChild!, 2);
      withRectSpy((calls) => {
        const stop = showFlashGlow({ targets: () => [range], color: 'yellow' });
        expect(calls).toEqual(['ab', 'cd']);
        expect(layer()!.firstElementChild!.childElementCount).toBe(2);
        stop();
      });
    });
  });

  describe('Element-Ziele: nur das, was die Markierung malt', () => {
    // Eine Display-Formel hält 0,3em Puffer über und unter der Tinte; die
    // Markierung clippt ihren Hintergrund auf die Content-Box. Der Halo nahm
    // die Border-Box — ein dunkles Band oben und unten (Nutzer-Report
    // 2026-11-21).
    const elementWith = (clip: string, padding: string) => {
      const el = document.createElement('span');
      el.style.backgroundClip = clip;
      el.style.padding = padding;
      el.getClientRects = () => [box(100, 50, 200, 40)] as unknown as DOMRectList;
      document.body.appendChild(el);
      return el;
    };

    it('zieht bei content-box das Polster ab', () => {
      const el = elementWith('content-box', '5px 3px');
      const [r] = paintedRectsOfElement(el);
      expect([r.left, r.top, r.width, r.height]).toEqual([103, 55, 194, 30]);
    });

    it('lässt die Border-Box stehen, wenn der Hintergrund bis zum Rand malt', () => {
      const el = elementWith('border-box', '5px 3px');
      const [r] = paintedRectsOfElement(el);
      expect([r.left, r.top, r.width, r.height]).toEqual([100, 50, 200, 40]);
    });

    it('nimmt in showFlashGlow den Element-Pfad', () => {
      const el = elementWith('content-box', '5px 0');
      const stop = showFlashGlow({ targets: () => [el], color: 'yellow' });
      const rect = layer()!.firstElementChild!.children[0] as HTMLElement;
      expect(rect.style.top).toBe('55px');
      expect(rect.style.height).toBe('30px');
      stop();
    });
  });

  describe('Overflow-Vorfahren schneiden den Kasten zu', () => {
    // Eine zu breite Display-Formel scrollt in ihrem Wrapper; ihr eigener
    // Kasten behält die volle Breite, der Halo liefe sonst über den
    // Spaltenrand hinaus, wo nichts von der Formel gemalt ist.
    it('schneidet an einem scrollenden Wrapper ab', () => {
      const wrap = document.createElement('div');
      wrap.style.overflowX = 'auto';
      wrap.getBoundingClientRect = () => box(100, 0, 300, 100);
      const inner = document.createElement('span');
      wrap.appendChild(inner);
      document.body.appendChild(wrap);
      const r = clipToOverflowAncestors(box(150, 10, 500, 20), inner)!;
      expect([r.left, r.top, r.width, r.height]).toEqual([150, 10, 250, 20]);
    });

    it('lässt einen Kasten ganz weg, der außerhalb liegt', () => {
      const wrap = document.createElement('div');
      wrap.style.overflowY = 'hidden';
      wrap.getBoundingClientRect = () => box(0, 0, 100, 100);
      const inner = document.createElement('span');
      wrap.appendChild(inner);
      document.body.appendChild(wrap);
      expect(clipToOverflowAncestors(box(10, 200, 20, 20), inner)).toBeNull();
    });

    it('rührt den Kasten ohne Overflow-Vorfahren nicht an', () => {
      const plain = document.createElement('div');
      document.body.appendChild(plain);
      const r = clipToOverflowAncestors(box(5, 6, 7, 8), plain)!;
      expect([r.left, r.top, r.width, r.height]).toEqual([5, 6, 7, 8]);
    });
  });
});
