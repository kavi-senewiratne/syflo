# 17. A click on a mark opens the selection popup

Status: accepted (2026-11-20). Mockup: `design/mockup-highlight-popup-full.html`
(local working material; variant B and §02 are the approved state); the
written UI truth is this ADR and `docs/STYLE.md`.

## Context

A fresh selection opened the full popup — definition, color row, note field,
"Ask in chat", "Open as new chat" — but a click on an EXISTING mark opened a
small menu with only the colors, the note and "Delete highlight". The reader
who came back to a mark to read its definition or branch from it had to
re-select the passage first (user request 2026-11-20: "Könnten wir das ganze
Pop-up hier zeigen, statt nur diese Sache zu zeigen?").

Variants weighed for the two actions the popup lacked ("Open linked chat",
"Delete highlight"): an action list between the note and the footer (A), the
trash in the header and the linked chat replacing "Open as new chat" in the
footer (B), three accent pills with "Delete" as a plain line at the bottom
(C). B was chosen.

## Decisions

1. **One popup for a selection and for a mark.** `FloatingPopup` gains
   `onDelete` (a trash between copy and close) and `onOpenLinkedChat`. The
   `HighlightActionsMenu` is removed; the drawer's right-click goes to the
   same popup. The mark's color sits in the ring, its note in the field, its
   definition loads as for a selection.
2. **One passage, one branch.** A mark that already has a chat offers
   "Open linked chat" in place of "Open as new chat"; "Ask in chat" stays.
3. **The mark is the saved selection.** `App.tsx` fills the surface's
   pending ref and saved-id ref from the mark (`PopupMark`), so a color pick
   recolors it, a branch links it and a quote anchors to it — the existing
   handlers, no new paths.
4. **Delete asks only when something is at stake.** A mark with a note or a
   linked chat opens `DeleteHighlightDialog` — the "Delete chat?" anatomy:
   title, clamped quote card, one consequence line per thing that applies
   ("…along with its note." / "The linked chat stays."), Cancel and a red
   Delete; Escape and the veil cancel. A bare mark deletes at once:
   re-selecting is faster than a modal.

5. **The definition is remembered with the mark** (user request, same
   day: "Könnten wir es nicht speichern?"). `highlight_definitions`
   (kind + id → text) stores the first real answer; a mark's popup serves
   it instead of calling the model again. It is written when a mark exists
   for the open popup — on a swatch click, a branch, a quote, or a mark
   opened in the popup — and deleted with the mark, so a passage marked
   again is explained again. Error lines are never stored.
   Fix 2026-11-22: a swatch clicked while the model was still answering
   left the answer unstored (the mark was only noted once an answer
   existed), so the next click on that mark reloaded it. The mark is now
   noted first; a late answer finds it. A popup opened later owns the
   answer slot — a stale answer is neither shown nor stored under it.

## Consequences

- Backend: `highlight_definitions` table, `routes/definitions.js`
  (`GET/PUT /api/definitions/highlight/:kind/:id`), cleanup in the four
  highlight delete routes; `tests/definitions.test.js`.
- Strings: `floatingPopup.openLinkedChat/deleteHighlight`,
  `deleteHighlightDialog.*`; the `highlightMenu` section is gone.
- Tests: `DeleteHighlightDialog.test.tsx`, the mark cases in
  `FloatingPopup.test.tsx`, `App.highlights.test.tsx`, `HtmlSourceApp.test.tsx`,
  `VideoPaneApp.test.tsx`; `HighlightActionsMenuNote.test.tsx` removed.
