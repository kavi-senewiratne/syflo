# 15. Notes on highlights, and `/note`

Status: accepted (2026-11-20). Mockup: `design/mockup-notes.html` (local
working material); the written UI truth is this ADR and `docs/STYLE.md`.

## Context

A reader marks passages in five colors, but has nowhere to write WHY a
passage matters or what to do with it. The question came up in three forms
(2026-11-20): a note while marking, a way to see the notes of one paper, and
one place for the notes of every tree.

## Decisions

1. **A note hangs on a highlight — not a fifth anchor.** One optional note
   per highlight, for all four kinds (PDF, chat, transcript, HTML). The
   `notes` table keys it by `(highlight_kind, highlight_id)`; deleting the
   highlight deletes the note.
2. **Written in the selection popup, right after the color pick.** The
   field appears under the swatch row once the mark is persisted. Enter and
   leaving the field save, an emptied text deletes. **Amended 2026-11-21:**
   a check button next to the microphone makes the save visible (the user
   had no way to tell that Enter saved). It appears only while there is
   unsaved, non-empty text and vanishes after the save; it wears the
   microphone's gray so the two icon buttons share one anatomy, spins
   while the save is in flight, and then shows the receipt for one beat
   (450 ms, pressed look, "Saved") before it slides out — a quick save
   otherwise looked like nothing happened (mockup §01c, B3). Rejected: a check that
   is always there (a button with nothing to do beside an empty field),
   an accent-filled or accent-washed check (stood out against the
   microphone), a check in the accent stroke (two colors for two buttons
   of one field).
   Rejected: a fourth action "Add note" in the highlight menu (one more
   click), and both at once (two places to keep equal).
3. **The field is the standard dialog field.** Gray-200 border, rounded-xl,
   focus ring, NO shadow — the composer is the only field with a shadow;
   the eighteen other fields of the app have none. The microphone sits
   inside on the right; while recording the VoiceWaveform shows above the
   field, exactly as above the composer. The filled microphone carries
   `shadow-none`: the themes' hard offset shadow ran over the field's edge.
   One component, `NoteField`, for every place a note is typed.
4. **`/note <text>` is a free note on the chat**, never sent to the model.
   It is anchored after the last message at the time, drawn as a quiet line
   between the bubbles (the weight of a branch trace), and edited in place.
5. **The drawer shows the note under the quote**, with a "With note" chip
   that narrows on top of the color chips.
6. **One page for every note of every tree.** A note button in the sidebar
   head (and rail) switches the middle column to it; the sidebar then lists
   the trees that carry notes with a count, and a click scrolls the page to
   that tree. Cards: note first, quote in gray italics, source line, day. A
   click lands on the passage like a drawer card. The search field has no
   microphone (user decision). Rejected: a `/notes` command (invisible) and
   a tab in the drawer (only exists with an open chat).

7. **A mark with a note shows an edge** in the color's deep tone, right
   before its first line (mockup `design/mockup-note-marker.html`, F,
   2026-11-20; icons and dots were rejected). 3 px in a chat bubble; on
   paper 2 px at 100 % growing with the zoom to 3 px (thinner beside 10 px
   type). The bar keeps 2 px of air to the mark and ALWAYS stays next to it
   (a bar at the line start was rejected as "not next to the highlight"):
   in a tight word gap it slides in and narrows, down to 1.5 px, with half
   a pixel to the glyph before. The glyph before is read from the text
   layer (paper) or the previous non-space character (chat).
   Measured per glyph on the Safety Filter paper at 100 % and zoomed, and
   in the chat: no glyph touched; line start, after a comma, justified
   2.5 px gaps, mid-sentence chat. HTML and video marks have no edge yet.
8. **The highlight menu carries the note** in the same NoteField between
   the colors and the actions, so a note can be read and edited from the
   mark itself.

9. **A note is deleted where it is shown — by right-click** (mockup
   `design/mockup-note-delete.html`, 2026-11-21). The card on the notes
   page and the `/note` line in the chat open a one-row menu, "Delete
   note", in the sidebar menu's exact anatomy; the only row, because the
   left click is already the other action (jump, edit). The row asks first
   — "Delete note?", the note in the quote card, "The highlight stays." when
   it sits on a mark (user rule 2026-11-22: every delete asks). The mark
   stays. Rejected: a trash in the note field (the user: "we don't
   need that in the popup"), a hover trash on the cards (a hidden gesture).
   Right-click keeps its other meanings in the chat (word → explain, mark →
   its popup). The menu hangs on `document.body`: a `fixed` child of the
   transcript's animated (transformed) boxes is positioned against them.

## Consequences

- `GET /api/notes` resolves each note's tree, quote and location so the
  page needs no second lookup; `tree-highlights` carries `note`.
- The notes view is a third `viewMode` next to chat and mindmap, laid over
  the chat column so the open chat keeps its state for the way back.
