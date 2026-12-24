/**
 * pdf/outline.ts
 *
 * Pure logic behind the progress edge under the PDF toolbar
 * (design/mockup-pdf-outline.html §09, decision C6, 2026-11-20): which
 * section the reader is in, and how far along the top-level sections the
 * reading position is. The DOM measuring (offsets of the headings in the
 * scroll container) stays in PdfView; this module only reasons about
 * numbers so it can be tested without a layout engine.
 */

import type { PdfOutlineEntry } from './pdfDocument';

// How far the reference line sits below the top edge of the viewport, in
// CSS px. A heading counts as "current" once it has scrolled up to the top
// third of the view: that is where a reader's eye rests, and it avoids the
// flicker a heading at the exact top edge would cause.
export const SECTION_REF_LINE = 0.3;

/**
 * Index of the current section: the LAST heading whose offset lies above
 * the reference line, 0 before the first heading, -1 without headings. At
 * the very bottom the last heading is current — a short final section never
 * crosses the line otherwise (same clamp as the question navigation).
 */
export function currentSectionIndex(
  offsets: number[],
  scrollTop: number,
  clientHeight: number,
  atBottom = false,
): number {
  if (offsets.length === 0) return -1;
  if (atBottom) return offsets.length - 1;
  const refLine = scrollTop + clientHeight * SECTION_REF_LINE;
  let current = 0;
  for (let i = 0; i < offsets.length; i++) {
    if (offsets[i] <= refLine) current = i;
  }
  return current;
}

export interface EdgeSegment {
  // Index into the entries array of the top-level heading that starts it.
  index: number;
  // Relative length: the scroll distance this section covers.
  weight: number;
}

/**
 * The top-level sections as segments of the edge, weighted by the scroll
 * distance each covers (its start to the next top-level start, the last one
 * to the end of the document). Depth is relative to the shallowest level
 * present, so a PDF whose bookmarks all start at level 2 still gets a
 * segment per section.
 */
export function edgeSegments(
  entries: PdfOutlineEntry[],
  offsets: number[],
  scrollHeight: number,
): EdgeSegment[] {
  if (entries.length === 0) return [];
  const topLevel = Math.min(...entries.map((e) => e.level));
  const starts = entries
    .map((e, i) => (e.level === topLevel ? i : -1))
    .filter((i) => i >= 0);
  return starts.map((index, k) => {
    const start = offsets[index] ?? 0;
    const next = k + 1 < starts.length ? (offsets[starts[k + 1]] ?? scrollHeight) : scrollHeight;
    return { index, weight: Math.max(1, next - start) };
  });
}

/**
 * Where the reader is on the edge: the segment that contains the current
 * section and the fraction of it already scrolled past (0..1).
 */
export function edgePosition(
  segments: EdgeSegment[],
  offsets: number[],
  currentIndex: number,
  scrollTop: number,
  clientHeight: number,
  scrollHeight: number,
): { segment: number; fraction: number } {
  if (segments.length === 0 || currentIndex < 0) return { segment: -1, fraction: 0 };
  let segment = 0;
  for (let k = 0; k < segments.length; k++) {
    if (segments[k].index <= currentIndex) segment = k;
  }
  const start = offsets[segments[segment].index] ?? 0;
  const end =
    segment + 1 < segments.length ? (offsets[segments[segment + 1].index] ?? scrollHeight) : scrollHeight;
  const refLine = scrollTop + clientHeight * SECTION_REF_LINE;
  const fraction = end > start ? (refLine - start) / (end - start) : 1;
  return { segment, fraction: Math.min(1, Math.max(0, fraction)) };
}

/** The top-level heading the given entry belongs to, or null for a top-level entry itself. */
export function parentOf(entries: PdfOutlineEntry[], index: number): PdfOutlineEntry | null {
  if (index < 0 || index >= entries.length) return null;
  const level = entries[index].level;
  for (let i = index - 1; i >= 0; i--) {
    if (entries[i].level < level) return entries[i];
  }
  return null;
}
