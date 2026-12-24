/**
 * tests/outline.test.ts
 *
 * Pure logic of the progress edge (pdf/outline.ts): current section by
 * scroll position, segments per top-level section, reading position on the
 * edge, parent lookup.
 */

import { describe, it, expect } from 'vitest';
import { currentSectionIndex, edgePosition, edgeSegments, parentOf } from '../pdf/outline';
import type { PdfOutlineEntry } from '../pdf/pdfDocument';

const entries: PdfOutlineEntry[] = [
  { title: '1 Introduction', level: 1, pageNumber: 1, top: 100 },
  { title: '2 Method', level: 1, pageNumber: 2, top: 0 },
  { title: '2.1 Model', level: 2, pageNumber: 2, top: 300 },
  { title: '2.2 Training', level: 2, pageNumber: 3, top: 50 },
  { title: '3 Results', level: 1, pageNumber: 4, top: 0 },
];
// Scroll offsets of the headings (page 800 px high, 1 px = 1 pt).
const offsets = [100, 800, 1100, 1650, 2400];

describe('currentSectionIndex', () => {
  it('is -1 without headings and 0 before the first one', () => {
    expect(currentSectionIndex([], 0, 600)).toBe(-1);
    expect(currentSectionIndex(offsets, 0, 600)).toBe(0);
  });

  it('is the last heading above the reference line (top third of the view)', () => {
    // refLine = 1000 + 180 = 1180 → 2.1 Model (1100) is the last one above it.
    expect(currentSectionIndex(offsets, 1000, 600)).toBe(2);
    // refLine = 1050 + 180 = 1230 → still 2.1; 2.2 starts at 1650.
    expect(currentSectionIndex(offsets, 1050, 600)).toBe(2);
    expect(currentSectionIndex(offsets, 1500, 600)).toBe(3);
  });

  it('clamps to the last heading at the very bottom', () => {
    expect(currentSectionIndex(offsets, 1500, 600, true)).toBe(4);
  });
});

describe('edgeSegments', () => {
  it('makes one segment per top-level heading, weighted by scroll distance', () => {
    const segs = edgeSegments(entries, offsets, 3200);
    expect(segs).toEqual([
      { index: 0, weight: 700 },
      { index: 1, weight: 1600 },
      { index: 4, weight: 800 },
    ]);
  });

  it('treats the shallowest level present as the top level', () => {
    const deep = entries.map((e) => ({ ...e, level: e.level + 1 }));
    expect(edgeSegments(deep, offsets, 3200).map((s) => s.index)).toEqual([0, 1, 4]);
  });

  it('is empty without headings', () => {
    expect(edgeSegments([], [], 1000)).toEqual([]);
  });
});

describe('edgePosition', () => {
  const segs = edgeSegments(entries, offsets, 3200);

  it('finds the segment of a subsection and the fraction read of it', () => {
    // Active 2.2 Training (index 3) lies in the "2 Method" segment [800, 2400).
    // refLine = 1500 + 180 = 1680 → (1680 - 800) / 1600 = 0.55.
    const pos = edgePosition(segs, offsets, 3, 1500, 600, 3200);
    expect(pos.segment).toBe(1);
    expect(pos.fraction).toBeCloseTo(0.55, 5);
  });

  it('is nothing without an active section', () => {
    expect(edgePosition(segs, offsets, -1, 0, 600, 3200)).toEqual({ segment: -1, fraction: 0 });
  });

  it('never leaves 0..1', () => {
    expect(edgePosition(segs, offsets, 4, 3200, 600, 3200).fraction).toBe(1);
    // Reference line above the first heading (only possible while the view
    // is still being laid out): clamped to 0, never negative.
    expect(edgePosition(segs, offsets, 0, -1000, 600, 3200).fraction).toBe(0);
  });
});

describe('parentOf', () => {
  it('returns the nearest shallower heading above, or null at the top level', () => {
    expect(parentOf(entries, 3)?.title).toBe('2 Method');
    expect(parentOf(entries, 1)).toBeNull();
    expect(parentOf(entries, -1)).toBeNull();
  });
});
