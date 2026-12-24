# 16. The progress edge: sections of a paper, questions of a chat

Status: accepted (2026-11-20). Mockup: `design/mockup-pdf-outline.html`
(local working material, §09 is the approved state); the written UI truth
is this ADR and `docs/STYLE.md`.

## Context

A paper's sections were invisible in Syflo: the reader scrolled 26 pages
with only a page counter for orientation and no way to jump to "Safety
Filters". The PDF toolbar already carries the title, the zoom group and the
page group — a fourth control up there would have cut the title to a few
words (measured at 34rem: "Diffusion Policy: Vis…"). The chat column had
the same need solved differently: an "N questions" button in the header
with a popover.

Variants weighed (mockup §01–§04): a chip in the toolbar like the HTML
source (A), a side rail inside the pane (B), a slim row under the toolbar
(C), a floating pill over the pages (D). C was chosen; of its sub-variants
(§06) the one where the row's bottom edge itself becomes a progress bar
(C6), and of the click-affordance variants (§07) the row with a hover wash.

## Decisions

1. **One slim row under the column header, and its bottom edge is a
   progress bar.** The row names where the reader is (parent › current
   section, a counter "3 / 8", a chevron); the 5 px edge beneath it is
   split into one segment per top-level section, weighted by the scroll
   distance each covers, and filled up to the reading position. Clicking
   the row opens the list as a menu; clicking a segment jumps to its
   section. The header above stays exactly as it was.
2. **The same bar in the PDF pane and in the chat column.** `ProgressEdgeBar`
   is one component: in the PDF pane the items are the paper's sections, in
   the chat column the questions of the chat (one segment per question,
   equal weights). The "N questions" header button is gone; the stepper
   pill at the composer stays.
3. **Sections come from the PDF's own bookmarks** (`getOutline()` of
   pdf.js, flattened with page and y-position via `getDestination` /
   `getPageIndex`). LaTeX with hyperref writes them for every `\section`;
   all four test papers (Safety Filter, Diffusion Policy, DDPM, Attention)
   carry them. A PDF without bookmarks (Adam, 2014) shows no edge at all —
   an action that does not apply is hidden, never disabled. A text-layer
   heuristic for such papers is deliberately not built yet: it would guess,
   and a wrong outline is worse than none.
4. **"Current" is the last heading above the top third of the view**, with
   the bottom clamp of the question navigation (fully scrolled down = last
   section). Measured live from the page wrappers, so zoom and late page
   renders re-measure.
5. **Keyboard and closing follow the app's menus**: `role="menu"`
   (ADR-0011), Escape and a click outside close, the active item is scrolled
   into view when the list opens. The menu never runs past its column
   (`max-w` against the column width — the chat column is narrower than the
   list's natural width).

## Consequences

- PDF pane: `pdf/pdfDocument.ts` gained `getOutline`, the pure logic lives in
  `pdf/outline.ts` (tested without a layout engine), `PdfView` measures and
  jumps.
- Chat: `ChatArea` computes the fraction of the current question read and
  renders the bar under the header; `QuestionNavButton` remains as a
  component but is no longer mounted.
- Known limit: the chat header is taller than the PDF toolbar (two-line
  title), so the two edges do not sit on one line.
