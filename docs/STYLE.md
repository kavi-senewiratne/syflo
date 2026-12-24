# Syflo — Visual Style Guide

> The written rules behind Syflo's UI. Domain terms live in `/CONTEXT.md`, decisions in
> `docs/adr/`. New UI is designed as a standalone HTML mockup first (variants side by
> side, one gets approved, then implementation starts — see **Mockup** in CONTEXT.md);
> the mockup pages are a local design workshop and are not part of this repo. This
> document distills what they and the running code agree on. It absorbs and supersedes
> `design/ui-vocabulary.md` (2026-08-15).
>
> Everything here is a description of what the app already does most often. New UI must
> reuse these recipes rather than inventing a neighbour that is 1 px different.

## 1. Themes and color tokens

Syflo ships five themes, applied as `data-theme` on `<html>` (`frontend/src/theme.ts`,
stored under `syflo.theme`):

| `data-theme` | Label | Character |
|---|---|---|
| `professional` | Simply Blue | Light, plain: Tailwind's default grays, pinned `#2563EB` accent, system font. |
| `mushroom-kingdom` | Mushroom Kingdom | Light storybook: cream card stock, navy 2px outlines, red accent, Baloo 2 + Press Start 2P. **Default theme.** |
| `hyrule` | Hyrule | Light parchment: sage neutrals, Sheikah-teal accent, film grain, Karla + Marcellus. The typing dots carry no glow (user decision 2026-12-08: the bouncing dots glowing looked odd; the `box-shadow` from mockup v4 was removed; no theme glows its typing dots). |
| `ink-blue` | Ink Blue | Light, cool navy neutrals, sticker shadows, DM Sans + Space Grotesk. **Hidden** from the picker since 2026-08-13 but still valid for stored preferences (`ThemeInfo.hidden` is the supported way to retire a theme). |
| `matrix` | Matrix | The only dark theme: phosphor green on near-black, **inverted gray ramp** (`gray-50` = darkest surface, `gray-900/950` = brightest text), IBM Plex Mono. |

### The one color rule

**Every visual element adapts to the active theme.** Color only through the standard
token families that the `:root[data-theme]` blocks in `frontend/src/index.css` remap:

- **Accents via `blue-*`** — the blue scale carries whatever hue the theme's accent is
  (red in Mushroom Kingdom, teal in Hyrule, phosphor green in Matrix). Writing
  `bg-blue-600` means "the accent", never literally blue.
- **Neutrals via `gray-*`** (plus `--color-white` as the page ground).
- **`red-*` is reserved for errors and destructive actions**, which deliberately look
  alike in all themes (only Matrix re-tunes red/green/amber for its dark surfaces).
- **Never hardcode a brand color or hex value for decoration.**
- Before finishing any UI work, **check the change in all five themes.**

How it works: there is no `@theme` block — the namespace is Tailwind v4's built-in
default theme, and a Syflo theme is purely a scoped re-declaration of those variables
under `:root[data-theme='…']`. Components write plain utilities (`bg-blue-600`,
`text-gray-500`); Tailwind compiles them to `var(--color-*)`, which the theme block has
already re-pointed. Semantics stay stable across themes: white/gray → surfaces and
neutral text, blue → the accent (buttons, active states, links), red/green/amber →
status.

### Fixed product constants (the only exceptions)

- **The five highlight colors** (yellow, green, blue, pink, orange) are a highlight's
  identity and are written as literal hex, never token classes — the themes would remap
  them (Matrix turns `blue-600` phosphor green, Mushroom turns it red), and a
  highlight must stay the same color everywhere it appears.
- **The logo** (`frontend/src/components/Logo.tsx`): every theme renders the same
  branch mark in its own material; its colors and fonts are the fixed brand constants
  of each theme's logo, intentionally hardcoded. Adding a theme forces a logo variant
  (the variants live in an exhaustive `Record<ThemeId, …>`).
- **PDF highlight tints**: the PDF page is white paper in every theme, so its marks are
  theme-independent pastels. The same goes for every rule drawn ON the paper — the branch
  underline of a linked mark (`PAPER_LINK_INK`, the chat's ink at 55 %) and the dotted
  citation rule (`PAPER_CITATION_INK`): a gray token there flips with the dark themes, and
  in Matrix `border-gray-900/50` was a pale green line on white (user report 2026-11-20).
- **The HTML source frame** (`HtmlPane`): the page inside runs its own design and assumes a
  white canvas, so the iframe is literal `#fff` in every theme — `bg-white` turns dark in
  Matrix and a page without a background of its own would show black text on it.

### Shadows and radii

Elevation is themed as **hard offset shadows, no blur**: the Tailwind `shadow-*`
utilities are redirected to `4px 4px 0 var(--syflo-shadow-ink)` for elements and
`6px 6px 0` for cards/overlays/modals, with the ink color set per theme. The
`--radius-*` ramp is also per theme (Matrix is nearly square at 2–8px, the playful
themes round up to 13–22px) — so `rounded-xl` means "card-round in this theme's
idiom", not a fixed pixel value.

### Matrix specifics worth knowing

- The gray ramp is inverted; **never assume `gray-50` is light.** A wash like
  `bg-gray-50` is a dark surface there.
- IBM Plex Mono ships no 700 weight, so **brightness substitutes for font-weight**:
  headings and `strong` step up the ramp and glow instead of getting bolder.
- The destructive button keeps its standard markup (`bg-red-600 text-white`); the theme
  restyles that literal class for the dark ground. Don't invent a Matrix-only variant.

## 2. Typography

- Body and display faces are theme properties, loaded self-hosted via `@fontsource/*`
  (never a CDN). Two semantic slots exist that themes restyle: **`.font-serif` is "the
  display face"** and **`.uppercase` is "a section label"** (themes adjust its size and
  letter-spacing). Use them for those roles; don't expect them to literally mean serif
  or uppercase styling alone.
- There is no global type scale in CSS — sizes are utilities per the ladder in §3.
- **Math**: KaTeX letters inherit the theme font (symbols and accents keep KaTeX's own
  fonts — UI faces lack ∑ √ big-paren glyphs) — except in **Matrix**, where formulas use
  KaTeX's own faces: a monospace font has no math metrics and a screen of equations was
  unreadable (user decision 2026-11-20, Variante D). The chat system prompt sets every
  equation as a `$$` display block followed by a one-sentence symbol definition; inline
  `$…$` is for single symbols in prose only. A display box (`.katex-display > .katex`)
  hugs its formula (`width: fit-content`, auto margins, no max-width): the element-painted
  highlight and the linked-chat bar cover the formula, not the column (user report
  2026-11-20); a formula wider than the column keeps its full box and scrolls. `clipMathText`
  treats `$$` as one delimiter and keeps a quote that is one long display span intact —
  the fade mask clips it. Inline math is padded by
  `--syflo-math-italic-correction: 0.1em` because none of the five theme fonts ships a
  true italic and the synthesized oblique overhangs its box. Titles render through
  `MathText`, deliberately **not** a markdown pipeline: a stray `_` or `*` in a title
  must never turn into emphasis. Single-line clipping of math uses the fade mask
  (`syflo-math-fade`), not `truncate` — `text-overflow` lets KaTeX's positioned spans
  leak past the ellipsis.

## 3. The size ladder

Extracted from the running code by counting occurrences; new UI picks from these rungs.

- **Text**: `text-[10px]` badges · `11px` footnotes · `11.5px` subtitles · `12px`
  buttons · `12.5px` pill labels · `13px` row titles and card bodies · `text-sm` (14px)
  headings.
- **Radii**: `rounded-md` buttons · `rounded-lg` rows/chips · `rounded-xl` cards/menus ·
  `rounded-2xl` popups/dialogs · `rounded-full` badges/pills.
- **Lucide icon sizes**: `9–10` in badges · `11` in buttons next to 12px labels ·
  `12–14` in menu rows · `15` in card headers and popup close buttons · `16` in dialog
  headers. `strokeWidth` stays default except tiny check marks in color swatches
  (`3`–`3.5`).

## 4. Component recipes

### Buttons

| Role | Recipe |
|---|---|
| **Card action** (EVERY clickable action in a chat bubble or chat-area card — user decision 2026-09-12) | `inline-flex items-center gap-1 rounded-md border border-blue-100 bg-blue-50 px-2 py-0.5 text-[12px] font-semibold text-blue-700 transition-colors hover:bg-blue-100` — exported as `CARD_ACTION_BTN` (plus `_LINK` / `_DISABLEABLE`) in `components/ChatArea/cardActionButton.ts`; never restyle inline |
| **Quiet blue door** (popup/card footers) | `flex items-center justify-center gap-2 w-full px-3 py-2 rounded-lg text-sm font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 transition-colors` |
| **Filled primary** (dialogs only) | `text-sm font-semibold px-3.5 py-1.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50` |
| **Filled on a card in the transcript** | `h-7 px-3 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800` — blue-700, not 600: measured against each theme's `white`, 600 fails contrast in Hyrule/Mushroom |
| **Destructive, primary** | `px-4 py-2 rounded-lg text-sm font-medium text-white bg-red-600 hover:bg-red-700` |
| **Destructive, quiet** (e.g. Remove key) | `px-3 py-2 rounded-lg text-sm font-medium text-red-600 hover:bg-red-50` |
| **Error surface** | `text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg border border-red-100` |
| **Icon button** | `p-1 rounded-md text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors` |

Conventions: disabled always pairs `disabled:opacity-50` with a neutralized hover
(`disabled:hover:bg-<own surface>`) so the button doesn't *look* clickable; every
spinner state carries `aria-busy`. **A disabled button never carries an explanation** —
that's a sentence pretending to be a control; the reason goes in text above, and the
door either exists or doesn't. **A waiting button re-enables itself** (countdown in the
label) — never clickable before clicking can work. And **a surface that animates while
idle is lying**: nothing spins unless work is happening. **One ring per job**: while a
dictation records, the send button stays enabled — a click ends the recording and
sends as soon as the transcript lands; during that wait the send button carries the
ring (`aria-busy`) and the microphone goes quiet instead of spinning beside it
(user request 2026-11-20: dictate, speak, send — no second click on the microphone).
**The note field's check (ADR-0015, amended 2026-11-21):** the one `NoteField` carries
a check button beside its microphone, in the microphone's gray — two icon buttons in
one field share one anatomy, no fill, no wash, no accent stroke. It exists only while
there is unsaved, non-empty text (an emptied note shows none: Enter or blur delete it),
slides in over the button transition (`w-8`/`w-0 -ml-2` + opacity), takes no focus
while hidden (`aria-hidden`, `tabIndex -1`), swallows its own mousedown so the field
keeps the caret, and carries the ring (`aria-busy`) until the owner's save resolves.
Then the check answers for one flash beat (450 ms): the caret leaves the field (a saved
note is done, not being typed; the focus ring fades on a 200 ms clock) and the check
lands (`syflo-receipt-pop`: scale 0.8 → 1.22 → 0.96 → 1 over 320 ms) in the pressed look
(`bg-gray-100 text-gray-900`), labelled "Saved" — then it slides out. The field itself
does NOT glow (user decision 2026-11-21). A quick save otherwise looked like nothing
happened (user report 2026-11-21, twice).
An owner that closes the field (the note line) does so through `onSaved`, after the receipt.

### The popup shell (floating cards: selection popup, citation card)

One shell, deliberately shared: `bg-white rounded-2xl shadow-2xl border border-gray-100
overflow-hidden`, a header with a 10px uppercase overline above the title, and a
`gray-50` footer whose buttons are **stacked, full-width and all the same quiet blue —
same surface, same color; order alone communicates priority** (decision 2026-07-20). A
filled button inside the shell was tried and looked like another app's control.

- **The state lives in the door**: a paywalled work reads "No free PDF", an imported
  one "Go to tree", a downloading one shows a spinner in a button that keeps its place
  and size — only icon and label change, the button never jumps.
- **Fixed width** (384px for the citation card): a window that keeps its size beats one
  that fits its content — two clicks in a row must not open two differently sized
  windows.
- Position is clamped against the **measured** height (ResizeObserver), because a card
  cut off at the bottom edge loses its doors.
- `role="menu"` (or `role="dialog"`) is the single wiring point for keyboard
  navigation (ADR-0011) — no popup needs bespoke key handling.
- **A mark opens the same popup as a selection** (ADR-0017, 2026-11-20): its color in
  the ring, its note in the field, a trash between copy and close, and "Open linked
  chat" in place of "Open as new chat" when the mark already has a chat. Deleting
  asks only when a note or a linked chat is at stake — the "Delete chat?" anatomy,
  one consequence line per thing that applies; a bare mark goes without a question.

### Cards under an answer bubble (continue, search wish, seam warning, fail/quota)

- **Under the answer, never instead of it** — when real content exists, the card is a
  caveat, not a replacement. Only the `*Failed*` / `*Interrupted*` markers replace
  content, and they get the quiet gray error line + retry button.
- Shared base: `mt-2 flex flex-col items-start gap-2 text-[12.5px] text-gray-400`, an
  italic message line with a 13px icon, then a button row from the table above.
- **One card per bubble**: two cards would fight for the same click (the seam warning
  hides while a continuation still streams).
- **Never a frame inside the frame**: four of five themes give the bubble its own
  border + hard offset shadow, so a bordered card inside it reads as a window inside a
  window. Fix by dropping the second frame, not restyling it — a footer marks itself
  with a wash of the accent (`blue-100/40` is the only token wash that separates from
  the bubble in all five themes), no border, no shadow.
- Cards use standard grays for their TEXT so all themes can recolor them; their
  buttons wear the accent pill. **There is no gray secondary button in a card**
  (user decision 2026-09-12): the gray twin that used to mark secondary exits read
  as unthemed next to the accent — gray stays gray in every theme, while `blue-*`
  is exactly what the themes remap. Order alone communicates priority, same rule
  as the popup shell.
- Card copy: honest and minimal — one line naming the culprit, exits that actually lead
  out, at most one footnote. A resource is named by **file and host** —
  `tex-mml-chtml.js (cdnjs.cloudflare.com): no internet` via `html/resourceLabel.ts` —
  never by its full address: a 90-character URL wraps three times in the chat column
  and cuts the reason mid-word. Long tokens wrap with `[overflow-wrap:anywhere]`, not
  `break-all`, so a break lands between words whenever one fits. **Never two sentences in one paragraph**: the second is
  always a different kind of claim, so it gets its own line and the darker gray.

### The suggestion pill (ADR-0021, empty chat)

- One `CARD_ACTION_BTN` in the quote slot above the composer (`mb-2 mx-2 flex
  flex-wrap gap-1.5`), no icon, carrying the sentence that lands in the field:
  "Give me an overview of the content." on a PDF/HTML root, "What does this mean
  here?" on a passage branch. A click fills the field and focuses it; the user
  sends. Shown only while the chat has no message and the field is empty — never
  during first run, dictation, sending/streaming, or with a quote waiting. With
  the pill present the empty state shows its title only (no right-click hint).
- Focus item `composer-suggestion`; its row's test id must differ from that
  (`findItemPieces` matches test ids too).

### The bookmark (ADR-0022, mockup-resume §00–§10)

- **The symbol** is the LAST element at the right end of a column head — ONE per
  view (user, 2026-12-11): in the source head (PDF toolbar, HTML head, video head)
  while a source is on screen, in the chat head only for a chat-only tree. The
  drop zones of every column stay, so the page's symbol also lands in the chat.
  Lucide `Bookmark` 16 px in `text-gray-400`, no label, `data-tip` only ("Drag onto the
  spot where you stop" / "Jump to the bookmark"). With a bookmark in the tree it
  is `fill-current text-blue-600` in EVERY head of that tree. While dragging the
  slot stays as a dashed empty frame (`border-dashed border-gray-300`), a ghost
  (`rotate-[-8deg]`, `drop-shadow`) follows the pointer in a portal, and the
  landing spot is a 2 px `bg-blue-600` line with a 6 px dot at its left end
  (`bookmark-drop-line`). Never in the sidebar top.
- **In the chat** the bookmark is a line in the branch-trace anatomy: hairline
  `bg-gray-200` with a centred pill (`h-6 rounded-full bg-gray-100 px-2.5`)
  holding the symbol ALONE (`Bookmark` 13 px `fill-current text-blue-600`) —
  no note text, no field, no time chip (§11, 2026-12-15). The pill is the
  button that folds the card open and shut (`aria-expanded`). Flash = the one
  beat with `--flash-color: var(--color-blue-600)`.
- **On a page** (PDF, HTML) it is a margin mark 12 px left of the text (PDF) or
  42 px left of the block in the gutter (HTML): the symbol 18 px filled on a
  28 px round button, no hairline; a click folds the card. Above 62 % of the
  view the card hangs UP (`hangUp`).
- **The card** sits AT the bookmark: under the chat line (`max-w-[560px]`) or
  beside the margin mark (slot `left-10 w-[338px] pr-2 pb-2`, scrollable at
  70 % of the view — the air keeps the theme's offset shadow whole),
  `rounded-xl border border-gray-200 bg-white shadow-sm p-3.5 gap-2.5`, head
  row = filled symbol 14 px + "Bookmark" + the chevron button on the right
  (`h-7 w-7 rounded-lg`, `data-tip` "Collapse"; absent while the note field
  is open) — NO check in the head (it read as "close", 2026-12-14). **At the drop the card opens at once** (glides
  in 220 ms `syflo-coach-in`, no roll, no flash, no typing dots) with
  everything in it: the note field as a `bg-gray-50 rounded-lg` wash holding
  `BookmarkNoteField` (borderless input, mic, NO check — `showSave={false}`),
  the three coach lines, and ONE pill right-aligned, "Save" (`bookmark-save`,
  `CARD_ACTION_BTN`). Enter, the pill and Escape fold the card: only the
  symbol stays (§11 1a, 2026-12-15). Every later open (a click on the symbol,
  the arrival film) shows the note as a `bg-blue-100/40 rounded-lg` line
  (`text-[12.5px]`), the lines, and the pills "Test knowledge n" + "Done"
  (`bookmark-done`, ring before the label while it runs).
  Coach lines are `text-[12.5px] text-gray-700`, `gap-1.5`, the lead in bold,
  three short lines with no sentence end and no lesson title: "**12 questions**
  · 35 minutes", "**Last** “…”", "**6 branches** to test". No time of day
  anywhere. The card asks no question: reviews run on the map only.
- **The flash belongs to the way back only**: the arrival film (roll, 3 × 0.45 s
  flash, card glide) plays on entering the tree; a drop never flashes, whatever
  surface the bookmark comes from or goes to (App passes one arrival tick to all
  four surfaces and resets it to 0 on a drop, 2026-12-14).
- Focus items: `chat-bookmark`, `pdf-bookmark`, `html-bookmark`, `video-bookmark`.
- **The note field dictates like every field** (2026-12-15): `VoiceWaveform`
  row above the line while listening, field read-only with an empty
  placeholder, the 32 px round microphone (`h-8 w-8 rounded-full shadow-none`,
  `Mic`/`MicOff`/`Loader2` 16) filled `text-white bg-blue-500` while listening,
  the wash ringed `ring-2 ring-blue-100`. No field of the app gets a smaller
  private dictation.
- **One symbol per view, any kind of bookmark**: the head symbol (chat head,
  or the PDF/HTML/video head when a source is on screen) is filled whenever
  the TREE has a bookmark, whichever pane holds it, and the click jumps there.

### Ask differently (the last question's pill and editor)

- **Entry (ADR-0017, mockup-ask-again §01 B):** a quiet text pill under the
  chat's LAST question, right-aligned — `inline-flex items-center gap-1
  rounded-full px-2 py-0.5 text-[10.5px] text-gray-400 hover:bg-gray-100
  hover:text-gray-700` with `Pencil` 11px — in a `h-5` row that is always in
  the layout; the pill itself is `opacity-0` until the row is hovered or the
  pill focused (`group-hover:opacity-100 focus:opacity-100`). Nothing in
  Syflo sits beside a bubble: an action is a row under the content or a line
  between bubbles. Earlier questions get no row at all (hidden, not disabled),
  and the row disappears while an answer streams.
- **Editor (§02 A + §05 C, 2026-12-04):** the bubble becomes a card
  (1.25rem radius, `0.6rem 0.75rem 0.75rem 1.125rem` padding, 15px)
  `bg-white border border-blue-300 ring-2 ring-blue-100`. Inside, at the
  top, the OLD wording as a quote — `rounded-lg bg-gray-100 px-3 py-1.5
  text-[13px] text-gray-600`, a wash, never a border (no frame in a frame) —
  and under it the EMPTY field (no placeholder; the quote says what it is)
  with the note field's microphone on the right (`shadow-none`). Under the
  card the `CARD_ACTION_BTN` pill `Neu fragen` (disabled until there is
  text) and the icon-button X. Everything else in the transcript dims (`opacity-40`) while
  the draft is open. Enter sends, Escape cancels — not explained in the UI.
- **The one honest line:** `text-[11px] text-gray-400` above the pill,
  `1 Highlight geht verloren`, only when the old pair carries highlights.

### The correction card (under a corrected question)

- **The bubble shows the corrected wording; the card shows only the learning
  part** (ADR-0019, mockup-german-correction §01 B2, 2026-12-04). A full-width
  `rounded-2xl bg-blue-100/40 px-4 py-3` block under the question bubble, inside
  the bubble's column (`max-width: min(42rem, 100%)`), no border and no shadow —
  the accent wash is the one surface that separates from the bubble in all five
  themes without becoming a frame in a frame. Anatomy: a 10px uppercase overline
  (`Languages` 11px + `Korrektur`), ONE note line (`text-[12.5px] text-gray-600`),
  then the words as pill chips (`inline-block rounded-full bg-white px-2 py-0.5
  text-[11px] text-gray-700`), each ONE run of text — `**die Menge**, die Mengen
  · set` — never flex-gapped pieces (a gap put a space before the comma).
- **No card when there is nothing to learn**: no note and no words → nothing
  under the bubble; a question that was already fine leaves no trace, and
  there is no "all correct" line. A failed correction call shows no error
  either — the question goes out as typed.
- **While the correction runs** (§02 A: correct first, then ask) the `h-5`
  row under the optimistic bubble — the same row the "Ask differently" pill
  uses later — carries `Loader2` 11px `animate-spin` + `Korrektur` in
  `text-[10.5px] text-gray-400`, `aria-busy`. It disappears with the
  `started` event, which also swaps the typed text for the corrected one:
  the bubble changes exactly once.
- **The switch** lives in Settings → Language under the language tiles
  (§03 A2): `SpellCheck` 13px + `Meine Fragen korrigieren` + the standard
  30×18 switch, ONE gray note line naming the language that applies. It
  saves on click, alone (never with the provider or the model), and flips
  back if the save fails. No target language of its own — the App language is
  the language.

### Kurzinfo (data-tip)

- **The native `title` attribute is dead in this app**: Chromium pops it up only after
  a second of stillness and in the running app it often never appeared (2026-08-11,
  again 2026-09-12) — and it never matches the theme. The replacement is the CSS-only
  `data-tip` bubble in `index.css` (ink `gray-900` on paper `gray-50`, which every
  theme remaps — Matrix inverts to light-on-dark automatically).
- Icon-only controls carry `data-tip` directly. **Not every icon**: a control sitting
  beside the value it changes explains itself and shows nothing.
- **Every cut text gets the bubble** (user rule 2026-11-22: "wherever I cannot read
  the whole text, hovering shows it"): `truncate`, `syflo-math-fade` and
  `line-clamp-*` labels alike — sidebar rows, menu rows (progress edge, branch
  picker, move-to-category, model picker), pane headers (PDF/video/web title),
  dialogs' quote cards, note and highlight cards, attachment chips, citation
  titles. Spread `overflowTip(fullText)` from `src/overflowTip.ts` onto the row
  (`plainMathText(...)` for MathText labels) or `overflowTipFromText()` for plain
  labels, and mark the cut element(s) `data-overflow-label` (a value on the mark
  names its own text; a row may carry several). It measures on hover / keyboard
  focus and arms `data-tip` + `data-tip-fixed` **only while the text really is
  cut** — a bubble repeating a fully visible label is noise. A row with a standing
  bubble of its own keeps it in `data-tip-idle` (note cards: "Open note").
- **The text bubble waits 1 s** (`OVERFLOW_TIP_DELAY_MS`, user decision 2026-12-09:
  a whole question popping up the instant the pointer crossed a cut label on its
  way elsewhere was a startle). Leaving the row within the dwell shows nothing;
  the label is measured when the dwell ends. Icon `data-tip` stays instant — a
  symbol's name is one word, not a wall of text.
- The armed bubble is ONE floating element under `<body>` (`.syflo-tip-floating`,
  same look as the `::after` via `.syflo-tip-card`), placed under the label, above
  it when the window ends there, `max-width` = the row (`{ wide: true }`) or 14rem.
  Not a `::after` and not `position: fixed` inside the row: menus and chat bubbles
  keep a `transform` after their entrance animation and become the containing
  block, and the menu's scroll box clipped the bubble again (measured 2026-11-22).
- The branch quote under the chat header is the one bubble that is a real element
  (formulas): it wears `.syflo-tip-card`, not a light card of its own — two hover
  popups that look different read as two kinds of thing (user report 2026-11-22).

### The progress edge (section row under a column header)

- **One row, one edge** (ADR-0016, design/mockup-pdf-outline.html §09): a slim
  row directly under the PDF toolbar / chat header — `px-4 py-1 text-[11.5px]
  text-gray-500`, parent › current (`font-medium text-gray-700`), counter
  `tabular-nums text-gray-400`, 12px chevrons — and beneath it a `h-[5px]` edge of
  `bg-gray-200` segments with 2px gaps, filled with `bg-blue-600` (the accent) up
  to the reading position. The fill carries `syflo-edge-fill`: it is a bar, not a
  button, so index.css strips the themes' accent-button skin from it (Mushroom
  Kingdom's border + inset line showed as a black line along the edge, 2026-12-06).
  The whole row is the button (`hover:bg-gray-50`, open =
  `bg-gray-50`); a segment is a button of its own with the section as `aria-label`
  and `data-tip`.
- The list opens as the standard menu (`role="menu"`, `rounded-xl border
  border-gray-100 bg-white py-1 shadow-2xl`, active item `bg-blue-50 font-semibold
  text-blue-700`, deeper levels indented 0.75rem per level), never wider than its
  column. No edge when there is nothing to list — hidden, not disabled.
- One component for both places (`components/ProgressEdgeBar.tsx`): the PDF pane
  lists the paper's bookmarks, the chat column its questions.

### The sidebar's "New category" row

- The first thing in the root list, under the header and above the pinned section
  (design/mockup-new-category.html, variant A1, user decision 2026-11-30): a
  `button` with the 12px `FolderPlus` and the "New category" label — `text-xs
  text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-md py-1`, normal case,
  no chevron. It is an action, not a heading, and must never look like one.
- Always there in the default view (no chats, no timeline, no categories alike); gone
  only inside an expanded tree. Clicking opens the naming field at the END of the
  categories, where the new one will live; the row stays. It is a drop target like a
  category row (`ring-1 ring-inset ring-blue-400`), and a chat dropped on it is filed
  into the category that is then named.
- History: the header's folder-plus was removed on 2026-08-16 (three icons, nobody
  reached for it); the right-click path "Move to category → New category…" remains.

### Menus

- Shell: `fixed z-50 bg-white rounded-xl shadow-2xl border border-gray-100
  overflow-hidden`, clamped to the viewport.
- **Width is a minimum, never fixed** (`minWidth` + `width: max-content`): the menu
  sizes to its longest action — a fixed width wrapped German labels in Matrix's wide
  monospace. Rows carry `whitespace-nowrap`.
- Behavior: closes on Escape and outside click (attach the `mousedown` listener on the
  next tick so the opening click doesn't immediately close it); recolor swatches keep
  the menu open for comparing; an action that doesn't apply is **hidden, not
  disabled**; **every delete asks first** (user rule 2026-11-22) — the "Delete chat?"
  anatomy in `components/DeleteDialog.tsx`, one consequence line per thing that applies.
- **Right-click menus share the sidebar's shell** (`bg-white border border-gray-200
  rounded-lg shadow-lg py-1 min-w-[140px]`, rows `px-3 py-1.5 text-sm`, 13px icon),
  with an invisible `fixed inset-0 z-40` backdrop for the outside click. A menu opened
  from inside the transcript is portaled to `document.body` (`NoteContextMenu`): the
  bubbles' entrance animations leave a `transform` behind, and `fixed` inside a
  transformed box is not fixed to the viewport. A one-row menu is fine when the left
  click already is every other action (a note: jump or edit, so the row is "Delete note"),
  and the row opens the delete question, never deletes on its own.

### Dialogs

- Overlay `fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4`
  (click closes); panel `role="dialog" aria-modal="true"` +
  `bg-white rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden` (narrow dialogs
  `max-w-md`); header `px-5 py-4 border-b border-gray-100` with a `text-base
  font-semibold` title and the standard icon close button.
- **Escape closes — like every other transient surface in the app.** No exceptions;
  a dialog without an Escape path dead-ends the keyboard journey.
- **Source dialogs share one anatomy** (research paper, YouTube transcript, web page —
  user decision 2026-09-30: every source loads the same way): icon + `text-[15px]`
  title in a `px-5 pt-4` header, ONE explanatory `12.5px` gray line, then an input row
  (`rounded-xl` bordered field with a leading icon, the filled `bg-blue-500 rounded-xl`
  button inline at its right), results/hints/errors below. No footer bar, no pill-sized
  primary. Progress stays on the button that started it (`aria-busy` + spinner); there
  is no floating progress note anywhere in the app — a file upload spins the attach
  button, the outcome is the source pane itself.
- **Fixed body height** for tabbed dialogs (content scrolls internally) so the modal
  doesn't jump between tabs. The tab rail auto-sizes (`min-w-40 max-w-56`) because
  fixed widths overflow in the wide theme fonts; it declares `data-keyboard-rail` so
  ↑/↓ walk the tabs and → crosses into the page. The focus ring enters a dialog on the
  active tab — the same "here you are" convention as the sidebar's open chat row.

### Selection lists (step 2 of the model tab)

- **One recipe for choosing a model, cloud or local**: a `role="radiogroup"` box
  (`rounded-lg border border-gray-200 overflow-hidden`) of `role="radio"` rows
  (`px-3 py-2 border-b border-gray-50`, selected `bg-blue-50`), each with the radio
  dot `w-3.5 h-3.5 rounded-full border` (selected `border-blue-600 border-[4.5px]
  bg-white`). The choice is a form value saved by the tab's Activate button — never
  a per-row "Activate" door. `ModelTierList` (cloud) and `LocalLibrary` (Ollama)
  share it (user feedback 2026-10-31: the library must select like the rest of the
  tab).
- **"In use" is a marker, not a pill**: the provider card's green dot plus 9px
  uppercase `Active` (`text-green-700`). A blue pill reading "Active" was mistaken
  for a button.
- **Every item appears once**: a model is a row OR a card, never both. The
  recommendation card exists only while its model is not installed; afterwards the
  row carries a `Recommended` badge (blue outline badge, see below).

### Chips and badges

- **Chips are pill-shaped and border-less** when they carry content (attachments,
  queued model): `inline-flex items-center gap-…, rounded-full bg-gray-100 …`.
  Filter chips are the exception: `rounded-full border px-2.5 py-[3px] text-[11px]`,
  where **active = accent border + bold (`border-blue-600 text-blue-700 font-bold`),
  never a filled surface** — fills collide with the highlight dot colors. While "All"
  is active nothing fades: a bar of grayed chips reads as "everything is off".
- **Badges**: `inline-flex items-center gap-1 rounded-full border px-1.5 py-px
  text-[10px] font-semibold whitespace-nowrap`. The color family is the state's
  meaning: **gray = "we do not know", amber = "there is a wait to sit out"**, green =
  saved/OK, blue = an action to take. A row carrying a state badge is a row that cannot
  be used right now — membership and badge come from the same source so they can't
  disagree; group headlines stay neutral (a colored headline would double the alarm).
  A badge never repeats what its label already says (no check icon next to "saved").
- Facts about the machine (local library's hardware line, mockup-local-library §08 C):
  icon + label + **one content chip per fact** (`RTX 5080 Laptop GPU` · `16 GB graphics
  memory`), never one sentence — a 34-character GPU name wraps a sentence mid-phrase
  ("16 GB / graphics memory") in the 366px settings column, while chips move whole.
  Vendor prefixes (`NVIDIA GeForce`) are dropped from the chip and kept in its tooltip.
- Key fingerprints: a stored API key shows as a chip (`font-mono`, `tvly-…seCS`) whose
  only exit is Remove — an editable "replace" field next to a stored key reads as "no
  key here".

### The map header and the learning layer (ADR-0020)

- **Four equal chips on the left, nothing on the right** (`MapHeader.tsx`, mockup
  learning-map §08 A): *Marks* (menu chip: chevron, the chosen lens in gray after the
  label — `Alle 16` or the kind names), *Links* (count after the label; on: `1 fest ·
  2 neu`), *Test knowledge* (due count as a filled accent badge; while a round runs the
  chip is on and carries `2 von 5`, a segment meter up to 8 segments, and the X that
  ends the round), *Learning coach* (on while the column is open). The chip recipe is
  the filter-chip one above. The chip for a round that has nothing to test is hidden,
  never disabled. With links on, "Suggest more" sits at the right end as a
  `CARD_ACTION_BTN` pill with a Sparkles icon (ring while it works).
- **The marks menu** is the standard menu (`rounded-[10px] border p-1`, items
  `rounded-md px-2.5 py-1.5 text-[12.5px]`, chosen = `bg-gray-100 font-semibold`),
  "All" with a check on top, a rule, then one row per kind with its square dot and the
  count in gray on the right. Escape and a click outside close it — the outside
  listener runs in the capture phase, because React Flow's pane stops the mousedown
  from bubbling (a click on the canvas left the menu open, 2026-12-05).
- **Cross-link arcs** (`LinkEdge.tsx`): the theme's `--syflo-map-active` at 2 px,
  dashed `5 5` while proposed. The label is a pill in the node's surface
  (`.syflo-map-xlabel`: node bg, node line, `text-[11px]`, Link2 icon), dashed border
  while proposed, with 18 px check/X buttons; confirmed, the label is the button
  (click = side question) and a faint X removes the link. Geometry: row neighbours arc
  over the row with the pill 40 px above the card edge (between the edge labels and
  the trunk at 58 px), distant pairs under the lower card with the pill 44 px below
  (the children's trunk runs at 26 px). Tuned in the running app — do not lift the
  pill into the label row again. A second arc on the same side of a row takes the
  next **lane**, 28 px further out (`LINK_LANE`, `assignLanes`): two pills on the
  trunk line sat on top of each other and the lower X could not be clicked
  (Playwright edge run 2026-12-05). ROW_GAP holds two lanes; a third would touch
  the band above.
- **The review card** (`ReviewCard.tsx`) hangs 12 px under the tested card in a
  React Flow `NodeToolbar` (unscaled): `.syflo-map-pop` = node surface, node line,
  the hard offset shadow, `w-[330px] rounded-xl p-3.5 gap-2.5`, and it glides in
  with `syflo-coach-in`. Calendar meta line (`text-[11px] gray-500`) "From your
  question of 29 Nov", then **the quiz question** bold — the model makes it from
  the learner's question + the answer back then, once per branch and language
  (`review_questions`; mockup §11 B, user decision 2026-12-06: the learner's own
  question is often a dictated statement and says nothing about what to do) — then
  the learner's own words as one gray 11 px line "Back then: “…”" cut at a word
  boundary after ~70 characters with a "show all"/"less" text link, then the
  `AskField` with the placeholder "Your answer …". While the question is being
  made (2–10 s on gemma4:12b) the card already stands there with the chat's typing
  dots (`data-loading`); when the model cannot answer, the learner's words become
  the question (`generated: false`) and nothing is stored. Below: the verdict
  line (bold verdict + what is missing); when the answer was not right, the
  answer back then as a QUOTE (mockup-learning-map §15 A, 2026-12-14): a 2 px
  `border-l-2 border-blue-600` edge, no box, label "Answer back then" in
  `text-[11px] font-semibold text-gray-500` and never uppercase (Mushroom sets
  `.uppercase` in its pixel font), text `text-gray-800`; under it the thinking
  pattern line — Lucide `Lightbulb` 13 px in `text-gray-500` (never the accent:
  in Mushroom that is red) + bold "Thinking pattern" + " · " + the model's one
  sentence (`review-shown`, `review-pattern`; `review_questions.pattern`). Then
  ONE pill "Next" as `CARD_ACTION_BTN`, right-aligned, that walks on and sets
  the interval silently (user, 2026-12-14: no "test again in n days" offers).
  The same quote + pattern anatomy sits in the bookmark card's review stage. No "Comparing …" line — the send
  button's ring is the only busy signal (TASTE §2). While a round runs every
  other card and every arc fades to the filter's dim.
- **The chosen card** (mockup §16 A, 2026-12-14): the first click on a card
  chooses it, the second (or its door, or Enter) opens the chat. Chosen: ring
  and lit path on it; path to the root, children and link partners at full
  strength, every other card and edge at the filter's dim (0.28 / 0.22); its
  confirmed links shown even with the layer off, other links at 0.35 when the
  layer is on. The door is `syflo-map-door` in the footer's right end: 20 px,
  radius 6, 1.5 px border and a 10 % wash in `currentColor` (so it takes the
  card's ink on every theme), ArrowRight 11 px, `data-tip` "Zum Chat"; the
  footer drops its 0.7 opacity while the card is chosen. Escape or a click on
  the canvas lets go; the next Escape leaves the map.
- **Due marker** on a card's footer, right end: Clock + `heute` at full strength for
  a due branch, Check + `3 Tage` at 0.7 for one that waits. The clock is the countdown
  icon (TASTE §5), not an alarm.
- **The coach column** (`CoachColumn.tsx`): 20 rem, left border, head row like the
  highlights drawer (icon + title, X), an Info hint line, then the conversation in
  **the chat's own anatomy** (mockup §09 A, user decision 2026-12-06 "Chat sollte
  gleich aussehen"): the question bubble is MessageBubble's — `bg-gray-100`, 2 rem,
  `0.75rem 1.125rem`, 15 px / 1.65 — never the accent (a blue bubble reads as a
  button, TASTE §3); answers are running text at 15 px with the meta line (Clock,
  "Answer from 22 Nov · ↻ Ask again" as a text button), cards `rounded-lg border px-3
  py-2` with title / gray sub / a MessageSquare line "Your questions: “…” (date)", and
  `CARD_ACTION_BTN` pills. While the model works the chat's typing dots stand where
  the answer will be — no "Thinking …" line. A fresh answer arrives piece by piece
  (§10 B): meta line, sentence, cards, sentence, pills each run `syflo-coach-in`
  (the content-in beat, 220 ms) 90 ms apart; history present at mount stands still.
  There is no "Save as note" pill under a coach answer (removed 2026-12-14, user
  decision: the notes column, not the coach, is where notes come from).
  Footer: the three chips (filter chip recipe; a chip with a stored answer is on and
  wears a check) over the `AskField` in its `chat` look.
- **`AskField`** has two looks. `field` (the review card) is NoteField's field
  (gray-200 border, rounded-xl, focus ring, NO shadow, microphone inside) with a
  SendHorizontal button after the microphone. `chat` (the coach) is the chat
  composer's pill: `border-gray-300 rounded-3xl shadow-sm`, 15 px text, the 36 px
  microphone and the 36 px accent send circle with ArrowUp. Both: Enter = send, the
  send button shows a ring while the owner is busy. Never for a note (that stays
  NoteField, whose Enter saves).

### Drop-ups and layering

`components/Popover.tsx` is the one portal layer for drop-ups: **it does position
only — the caller keeps the optics** and passes its own class recipe. It exists because
in-pane `absolute` panels get clipped by `overflow-hidden` columns. Z-order is part of
position: in-pane layers z-10…30, popovers z-40, menus/dialogs/popups z-50, focus ring
z-60. Inside the chat pane the column header is z-30 and the progress edge below it
z-20: equal z-levels paint in DOM order, so the later edge covered the header's quote
tooltip whenever its section row was visible (2026-11-21).

## 5. Icons

- **Lucide only — no emojis anywhere**: in the app, in mockups, in UI copy.
- Sizes per the ladder (§3); icons in flex rows carry `shrink-0` (plus `mt-0.5` with
  `items-start`); decorative icons are `aria-hidden`, meaningful ones carry an
  `aria-label` ("the icon replaces a '·' separator — the eye jumps straight to 'who'
  or 'when'").
- App-wide icon vocabulary: `Info` (13px) = a hint/aside; `Clock` = the one countdown
  idiom; `Loader2` + `animate-spin` + `aria-busy` = every spinner; each slash command
  keeps its own icon (a shared one would mute the line). Lucide carries no brand
  icons — use the closest generic (`TvMinimalPlay` for YouTube).

## 6. Copy and i18n

- All user-facing strings live in `frontend/src/strings.ts`: `en` is the source of the
  types, `de: Strings` forces every new line to exist in both languages; strings with
  values are functions (`truncatedAtMark(mark)`); plurals are ternaries in place —
  deliberately no i18n framework at two locales. German copy must be orthographically
  correct (ä/ö/ü/ß).
- **The reader is owed the consequence, not the cause**: "Search paused", not "Too many
  requests". **Numbers and limits, never a recommendation**: "1000 searches a month
  free" is a fact the reader can weigh; "recommended" would be deciding for them.
- Command names (`/btw`, `/branch`) are never translated — the label teaches the
  trigger. Silent gestures (Escape, the first keystroke) are never explained in the UI.

## 7. Motion

- **A question jump parks the question at the top of the column** (user decision
  2026-11-22: "der Chat sollte aufhalten, wo die Frage oben ist, nahe zum Header"), 12 px
  under the container's top edge — the same spot a freshly sent question lands in
  (`QUESTION_ANCHOR_GAP`). Stepper, popover and Alt+↑/↓ all scroll the chat container
  itself (`scrollTo`, smooth unless reduced motion), never `scrollIntoView`, and never
  to the midline. Only highlight jumps from the drawer center their target, because a
  mark can sit anywhere inside a long answer.
- **One flash beat everywhere: 3 × 0.45 s ease-in-out** (jump flashes, highlight
  pulses, focus-ring glow). If the beat changes, it changes for all of them.
- **The pulse brightens, never darkens**: flashes lift the resting tone toward white
  (via the token, so Matrix brightens from its own dark tints) instead of dipping to a
  saturated dark peak.
- Jump halos are one overlay group on `<body>` whose `drop-shadow` runs around the
  target's shared silhouette; light themes blend white × `multiply`, Matrix flips to
  black × `screen`. The flash color for element jumps is `var(--color-blue-600)` — the
  theme's accent, so the flash is red in Mushroom and green in Matrix.
- **In the chat, the jump flash is halo + lift from the overlay, nothing in the message
  animates** (2026-11-22). `paintFlashChatRange` hands the mark's text rects and formula
  boxes to flashGlow.ts with `lift: true`: the halo group cuts the drop-shadow from the
  silhouette, the lift group paints the same rectangles in the lift colour, blended so
  the ink stays put — light themes white 55 % under `overlay` (pastel → 255/248/202,
  pixel-identical to the old ::highlight lift, dark ink untouched), Matrix the marker
  tone at 50 % under `screen` (tint 79/73/14 → 164/145/24, light ink stays light,
  2.9:1 at the peak). Both groups run the one compositor-animated opacity beat.
- **A jump to a question parks it below the top edge and glows only once it stands
  there** (2026-12-14, coach-card jump: "die Stelle leuchtet auf, nicht die Blase").
  `scrollToMessage` without a range scrolls the column itself to the row top minus
  `QUESTION_ANCHOR_GAP` (like a freshly sent question and the question navigation),
  never `scrollIntoView` center — the row also holds the correction card and can be
  taller than the column, which hid the bubble. The flash waits for three quiet frames
  AND the target in view, re-aims up to three times when the content above grew after a
  chat switch, hard cap 4 s. Answers and marked passages still go to the midline.
  Why: the old ::highlight lift animated a custom property on the message row that
  inherited into every descendant — 59 ms a frame on a KaTeX-heavy answer, so the fill
  ran ~150 ms behind the halo and snapped off at the end ("beim Rücksprung zur großen
  Formel ist das Aufglühen sehr komisch"). Rejected the same days: opaque marker peak
  ("sehr gelb"), accent ring ("brauchen wir nicht"), lift without halo ("glüht sich nicht
  richtig aus"). PDF keeps its own group and `syflo-pdf-hl-lift`.
- **A measured halo is cut from the text, never from the blocks** (chat, transcript,
  chapters — flashGlow.ts): `Range.getClientRects()` adds the border box of every element
  the range fully contains, so a fully marked `<p>` or `<li>` reports its full-width
  block — `textRectsOfRange` measures one sub-range per text node instead. An element is
  measured on what its mark paints (`paintedRectsOfElement` drops padding under
  `background-clip: content-box`), every box is cut to its overflow ancestors' client
  boxes, and the clip chains and paddings are resolved once per target, re-measured
  every frame only while the scroller still moves (`TargetMeta`): measuring cost
  ~55 ms a frame before.
- **A jump from the chat into the source leads the eye before it glows** (user report
  2026-11-20: the glow ran in the left column while the eyes were still on the link in
  the right one). `jumpThread.ts` draws a thin line from the clicked quote to the mark
  (0.7 s), lands with a dot (0.15 s), and fades (0.3 s) while the glow starts — the
  glow waits for the line. The line is in `var(--color-blue-600)` (the accent, not the
  mark's color: it is a pointer of the UI). Only after the scroll has settled, measured
  once; reduced motion skips the line and glows at once. Chosen as variant C of
  `design/mockup-jump-transition.html` (A comet, B spotlight, D edge pulse rejected).
  The HTML source gets the same hand-off and the same glow (2026-12-02, user report
  "keine Übergangsanimation, Aufglühen komisch"): the page cannot be measured from
  outside, so the bridge scrolls, waits for the same three still frames and reports the
  quote's text boxes (`jump-to-anchor` → `anchor-in-view`, bridge/PROTOCOL.md); HtmlPane
  draws thread and halo over the frame, pinned to white paper (`showFlashGlow({ paper })`).
  **The halo follows the page while it runs** (2026-12-15, user report "das Ausglühen hat
  sich mit dem Scrollen bewegt"): the arrival boxes are viewport coordinates of one moment,
  so the bridge reports them again on every scroll/resize for 4 s (`anchor-rects`), and
  HtmlPane hands the glow a `motionKey` so it re-measures each frame — measured in the
  running app: 1 px off the text through three wheel steps, 361 px before.
  No source paints its own flash.
- **One feature, three surfaces** (user rule 2026-12-02): whatever a jump, mark, glow
  or gesture does in the PDF, it does in the HTML page and the video pane in the same
  change — see CLAUDE.md "Source parity".
- **Three everyday gestures, nothing more** (user request 2026-11-21: "jede Taste und
  alle Übergänge smooth, eine kleine Reaktion — nicht übertreiben"), all in `index.css`
  under "Motion vocabulary":
  1. **Every button answers the press**: `scale: 0.97` while `:active` (sidebar rows
     0.985), eased back over 140 ms. One shared transition list for `button`,
     `[role='button']` and `[data-focus-item].cursor-pointer` — color, opacity, scale and
     margin all move on the same 140 ms clock; no button picks its own duration.
  2. **Floating surfaces pop in**: `[role='menu']` and `[role='dialog']` fade and scale
     from 0.98 over 140 ms (`syflo-pop-in`). The ARIA role IS the hook — a new menu that
     follows ADR-0011 animates without any extra class.
  3. **Arriving content fades up**: `.syflo-content-in` (opacity + 3 px rise, 180 ms) on
     the element that mounts — the chat shell on a chat switch (keyed by chat id), the
     loaded definition in the highlight popup.
  Animate only `opacity`, `scale` and `translate` — never `transform`, which would
  collide with Tailwind's translate utilities. Position a surface in a LAYOUT effect, not
  an effect: the popup used to paint one frame at (0,0) before moving.
- **No intermediate frames on layout flips**: the composer measures its one-line/two-line
  decision in `useLayoutEffect`, so the keystroke that crosses the threshold paints the
  settled two-row layout, not the clipped and the stretched states before it.
- `prefers-reduced-motion` is honored for every looping animation and switches the three
  gestures above off.
- **The corrected question swaps with the theme's gesture** (ADR-0019; decided 2026-12-05
  from `design/mockup-correction-transition.html` §02 — one gesture per theme instead of one
  for all; Mushroom and Simply Blue re-chosen 2026-12-06 from §03/§04 after both went
  unnoticed in a real chat; Simply Blue re-chosen once more the same day after the pulse
  "showed no mark in the bubble"): Simply Blue crossfades (140/220 ms) and then every changed
  word carries a light wash of the bubble's ink (`--syflo-corr-wash`, white at 38 % on the blue
  bubble) that fades over 1.35 s from 200 ms — no movement, the text marks the swap (§04 S1;
  the wash is a resolved token, never `color-mix(… currentColor …)`: that cannot be
  interpolated and Chromium flipped it off at half time instead of fading, measured with
  `design/pw-correction-glow-compare.mjs`),
  Ink Blue lifts-and-settles (old text up 5 px + blur, new text
  in from below), Mushroom squashes and stretches (duck 0.9, spring 14 px up at 1.07, land
  at 0.93, 640 ms, the landing on the theme's bouncy easing; the text swaps at the top),
  Hyrule sweeps a light glint over the bubble (720 ms, the text swaps under it), Matrix
  decodes only the changed words through ASCII glyphs (45 ms a letter, lead 4). The plain
  crossfade remains the fallback for an unknown theme. **The text ends the swap** (§05,
  2026-12-06: "like Simply Blue and Matrix, you should see on the text that it is done"):
  after the Mushroom pop each changed word carries the same light wash as in Simply Blue
  (`--syflo-corr-wash`, white at 38 % on the red bubble, all words at once from 300 ms as the
  bubble lands, fading over 1.35 s; 2026-12-08, replacing the coin pop MT1 and the gold wiggle
  MT3 of 2026-12-06 — "the pop so it looks like Mario, in the bubble the Simply Blue
  highlight"); after the Hyrule glint each changed word glows the theme's gold
  with a soft halo and settles to the bubble's ink (1.1 s, 90 ms apart from 420 ms). Changed
  words are `.syflo-corr-word` spans with their stagger index `--i` (capped at 12, late words
  share the last slot); a question with a formula keeps MathText and gets no word cue.
  Mechanics in `components/ChatArea/correctionSwap.ts` + `CorrectionSwap.tsx`: two layers in
  one grid cell, the container's height glides, layers change only opacity/translate/filter;
  the bubble carries `.syflo-corr-host-<variant>`. Plays ONCE per message (the stream pins
  the typed wording as `correctionFrom`; a re-opened chat renders plainly), never under
  reduced motion. The ring fades for one beat (280 ms), then the card glides in with
  `.syflo-content-in`. The quote above the question never moves.
- **The row under the bubble only grows, and the view above it stays put** (2026-12-08,
  Simply Blue in a long chat: "diese Schiebung ist nicht glatt"). While the swap plays the
  ring's row and the card share ONE grid cell (`CorrectionTail`, `.syflo-corr-tail`) whose
  height glides from the ring's 20 px to the card's over 320 ms; without a card the cell
  closes and pulls in the column gap (`is-empty`). Before, the card mounted at full height
  the moment the swap started and the ring's row unmounted 280 ms later — with the view at
  the bottom (a question that could not be parked at the top) the bubble jumped 79 px up
  (the column re-anchored the new question) and 28 px back down. Chromium's scroll
  anchoring then followed the growing row (its anchor sat below it, 49 px), so the chat
  column switches `overflow-anchor: none` for the swap's duration
  (`:has(.syflo-corr-tail)`). Measured frame by frame with
  `design/pw-correction-swap-still.mjs`; after the change the bubble's top is constant.
- **Entering a tree with a bookmark is a film** (ADR-0022 §05/§06): content first at the
  top, the column rolls 500 ms (smooth `scrollTo`) to the spot, the pill / mark flashes
  the one beat in the accent, then the card glides in 220 ms at the bookmark
  (`.syflo-content-in`). Every entry until Done; never under reduced motion. The
  DROP is not an entry: the card appears at once, without roll, flash or dots.
- **"Next" on the review card is a receipt, then a hand-over** (mockup-learning-map
  §15 T3, user decision 2026-12-14): the body folds to one line "Not yet · Pattern
  noted" with a check (`review-receipt`, 200 ms `.syflo-content-in`), holds 500 ms,
  then the card slides 16 px left and fades in 160 ms (`.syflo-review-out`) while the
  next card rises under its node (`.syflo-coach-in` with a 90 ms delay). Beats in
  `ReviewCard.tsx` (`REVIEW_FOLD_MS/HOLD_MS/OUT_MS`); reduced motion: next card at once.
- **"Test knowledge" from the card is a view transition** (ADR-0022 §09): the chat stage
  (`.syflo-view-stage`) dims to 0.35 and lifts 6 px over 220 ms (`.syflo-view-dim`), the
  map rises from 28 px below 90 ms later (`.syflo-view-rise`); back = `.syflo-view-sink`
  for 230 ms before the map unmounts. Reduced motion: hard cut.
- **A pulse never crosses its own ink**: during a flash the text color stays put; where a
  surface lifts (PDF), it lifts toward white from the resting tone. Crossfading the ink
  to dark made text and surface meet halfway, so a formula dissolved twice per pulse
  (measured 2026-11-21) — one reason the chat now rings instead of lifting.
- **A linked formula on its own line** (display formula, wide inline formula) carries its
  bar flush under the wash — the row right below the mark, where the prose line sits (the
  box's bottom padding is the offset); only inline formulas measure the prose baseline.

## 8. Keyboard and focus (ADR-0011)

- Keyboard navigation adds exactly one visual element: the **focus ring** — a single
  fixed overlay (`2px white halo + 1px gray-900 ring, radius 7`), one shape around the
  whole item even when the item is painted in pieces. **It carries no hue on purpose**:
  color is already spoken for (blue fill = "this chat is open", colored bar = highlight
  kind). Buttons drop the browser's native ring; text fields keep theirs — there the
  ring is the caret's home.
- New interactive UI joins the system declaratively: `data-focus-item` on items,
  `role="menu"` / `role="dialog"` on takeover surfaces, `data-keyboard-rail` on a tab
  column. No component wires its own key handling.

## 9. CSS mechanics and traps

- **The cascade-layers trap**: Tailwind v4 puts its utilities in `@layer utilities`,
  and *unlayered CSS beats any layer regardless of specificity*. Every top-level rule
  in `index.css` silently overrides utilities. The themes exploit this deliberately
  (restyling literal classes like `.border-gray-200`); everyone else must beware —
  never add an unlayered reset or broad rule without excluding what Tailwind already
  positions (`:not(.absolute):not(.fixed):not(.sticky)`).
- `!important` is reserved for beating **inline styles** (and one documented
  specificity fight) — never for winning against layers.
- The chat-bubble skins key on `.bg-gray-100.select-text` / `.prose.select-text`,
  never bare `.prose` — otherwise every embedded `prose` block (the `/btw` fold-out)
  grows a bubble inside a bubble.
- Styling that themes must override lives in `index.css` under a `.syflo-*` class, not
  inline in the component.
- **A one-line clip can't contain display math**: `$$…$$` renders as a
  `.katex-display` block, and a block ignores `white-space: nowrap`/`truncate` —
  the branch header stacked its formulas under each other (2026-11-21). One-line
  surfaces render quotes via `InlineMarkdown`, which folds display blocks back
  into inline `$…$`; only the full-quote tooltip passes `displayMath="block"`.
  The line box still grows with the TALLEST inline formula even when it sits
  hidden behind the fade, so a math quote is a fixed-height flex box
  (`flex h-7 items-center`) with ONE child, never two (a second flex item
  drops the label's trailing space).
- **A theme's `.font-serif` override sets the family, never a `font-size`**: being
  unlayered, a fixed size there beats every `text-*` utility on the element — Mushroom
  Kingdom's 22px blew the citation card's 13px raw-text fallback up to display size
  (fixed 2026-09-12). A place that wants a display size sets its own class
  (`.syflo-empty-title`).
- **A single newline in an answer IS a line break** (`remark-breaks` in
  `MessageBubble` and `BtwPanel`, 2026-11-22): custom instructions such as "a
  section of at most 6 lines" make the model stack bare lines with single
  newlines, and CommonMark folded them into one run-on paragraph. Models never
  hard-wrap prose, so every single newline is one the model meant. Math, code
  and tables are separate nodes and stay as they are. Base rule (9) of the
  system prompt additionally asks for blank lines between stand-alone lines,
  so the stored Markdown reads cleanly outside the app too.

## 10. Verifying UI work

Green tests are not verification. Every frontend change is checked in the **running
app** (real browser, real gesture, read the result from the UI and the database) — and
**in all five themes** before it's done. The theme most likely to break an assumption
is Matrix: dark ground, inverted grays, wide monospace labels.
