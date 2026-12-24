# 22. The bookmark: where the learner stopped, and the card that greets them there

Status: accepted (2026-12-11). Mockup: `design/mockup-resume.html` (local
working material, §00–§10, rounds 1–6); the written UI truth is this ADR and
`docs/STYLE.md` §4 "The bookmark" and §7.

## Context

After closing Syflo in the evening the learner did not know the next day where
they had stopped (user, 2026-12-09). The app opened on an empty middle column,
and the tree with yesterday's work sat under "Older" in the sidebar because the
list groups by `created_at`. Three variants were drawn; the user kept the coach
pills of C ("Again in my own words", "Test knowledge") and dropped the automatic
"last chat" door (A/B): the LEARNER marks the spot, because the spot is a
chat message on one evening and a PDF paragraph on the next. A `/bookmark`
command and a popup door were rejected for the same reason — the mark must be
able to land on the page itself.

## Decisions

1. **One bookmark per tree, set by drag and drop** (§00–§04). The Lucide
   `Bookmark` symbol is the LAST element at the right end of every column
   head (chat head after "Highlights", PDF toolbar after the page nav, HTML
   head after the outline chip, video head after the view switch) — 16 px,
   gray, no label; never in the sidebar top (§00 A, user 2026-12-11). Pointer-
   dragging it lifts a ghost (rotated −8°), leaves a dashed empty slot in the
   head and shows the landing spot as an accent line with a dot: between two
   messages in the chat, between two text rows on a PDF page, before or after
   a block of the HTML page, after a transcript block of a video. Dropping
   stores `bookmarks` (root_chat_id UNIQUE, chat_id, kind chat|pdf|html|video,
   anchor JSON, note); a second drop anywhere in the tree MOVES the one
   bookmark and keeps its note. Escape cancels a drag. The symbol is filled
   in the accent while a bookmark exists, in every head of the tree, and a
   click rolls to the spot.
2. **The note is typed where the bookmark is** (§03/§04, "no field in a
   field"). In the chat the bookmark is a line in the branch-trace anatomy
   (hairline + pill with the symbol, NO time chip); the pill itself is the
   field (text, mic, check) and shows the text afterwards. On a page (PDF,
   HTML) it is a margin mark whose popover is the field. In the transcript it
   is the chat line. Enter or blur saves, Escape reverts.
3. **The tree opens at the bookmark as a film, every time until checked off**
   (§05/§06). On the first start with a bookmark waiting and no chat open,
   the newest bookmark's chat opens. Entering such a tree: content first at
   the top, then the column rolls 500 ms to the spot, the pill / mark flashes
   the one beat (3 × 0.45 s, accent), and the card glides in 220 ms AT the
   bookmark — under the chat line (max 560 px) or beside the margin mark.
   Reduced motion: no roll, no flash, no glide.
4. **The bookmark card** (§06): head "Bookmark" + symbol + a check button
   (data-tip "Done"); the note on top only for page/video bookmarks (in the
   chat it already stands in the pill); then coach lines computed in CODE from
   the tree (`GET /bookmarks/:id/overview`): "**2 questions** about <branch>,
   48 minutes." (the last day's questions and the span of that day),
   "**Last** it was about “…”." (the last question, 140 chars), "**Due** n
   branches" or "**To test** n branches". No time of day anywhere (user,
   2026-12-11). Pills in `CARD_ACTION_BTN`: "Again in my own words", "Test
   knowledge n". Done deletes the row: card, line, mark, sidebar symbol go;
   the next start does not jump.
5. **(Void since 2026-12-14, see corrections below.) "Again in my own words" turns the card into the lean review card in
   place** (§07/§08, ADR-0020 §11 B): bold quiz question + field only — no
   sub-line, no "Your answer", no "Back then" (user 2026-12-11: "only the
   necessary text"; TASTE §2 third correction). Verdict = one bold sentence +
   what is missing; pills "Try again", "Show answer" (the old answer as a
   `bg-blue-100/40` wash block in the card, no second border), "Ask in chat"
   (fills the composer). NO schedule pills — the interval (7/3/1) is set
   silently through `/api/coach/schedule`. The branch asked is the bookmark's
   chat if it has an answered question, else the branch of the last question.
6. **"Test knowledge" is a film into the learning map** (§09): the chat dims
   (220 ms, 6 px up), the map rises from below 90 ms later and opens WITH a
   review round over the candidates; leaving the map is the film backwards.
   The round itself follows ADR-0020 §5 unchanged.
7. **Sidebar** (§10): the root row of a bookmarked tree carries the symbol
   and a "Bookmarks" section lists those trees on top (excluded from the other
   groups). A click on the root row opens the tree AT the bookmark.
8. **Source parity**: the HTML page gets its half in the bridge
   (`probe-bookmark` / `set-bookmark` / `jump-to-bookmark`, PROTOCOL.md) — the
   page measures the block under the pointer, draws nothing itself and reports
   the mark's rect so Syflo paints the mark over the frame; the video pane
   anchors by transcript seconds and renders the chat line after that block.

## Consequences

- New table `bookmarks` (cascade from `chats`), route file
  `routes/bookmarks.js`, bridge section in `bridge-core.js`; frontend module
  `bookmark/` (drop-zone registry + pointer drag hook), components
  `BookmarkSource`, `BookmarkMark`, `BookmarkNoteField`, `BookmarkCard`,
  `ChatArea/BookmarkLine`; `reviewQuestionFor` now also returns the old
  answer for "Show answer".
- The symbol is one more focus item in every column head (ADR-0011), so the
  keyboard path through the video head gained a step (tests updated).
- Verified in the running app with Playwright (`tests/e2e/bookmark-chat`,
  `-pdf`, `-html`): drag, note, reload film, card copy, review, map round,
  move, deleted anchor, done; Jest `bookmarks.test.js`, `bridge-core.test.js`.

## Edge cases (listed, tested, result)

- Empty tree / no questions: card shows the note only, no coach lines
  (backend test "empty tree zeros").
- Anchor message deleted: the chat line falls back to the top of the
  transcript (e2e "deleted anchor").
- Second drop: moves, keeps note (backend + e2e). Drop on the same gap: no-op
  update.
- Drag cancelled (Escape, drop outside any zone): nothing stored, slot
  restored (e2e).
- Root deleted: cascade removes the row (backend test).
- Reload / next start: film plays once per entry, not on every render
  (e2e reload). Theme switch: tokens only, checked in all five themes.
- Narrow column: the head pads `@max-[30rem]` so the symbol never overlaps
  "Highlights"; the card is `max-w-[560px]`.
- Reduced motion: static placement, no roll/flash/glide.
- Backend error on drop: the slot springs back, nothing optimistic stays.
- Review while the model is busy: the field shows the ring; an error shows
  the card's failed line.

## Corrections from the first day in use (2026-12-11, Kavi)

- **The note is read-only once the learner is back.** The pill and the
  margin mark never open a field; the note is text there. The only field is
  the one inside the card at the drop (below).
- **"Test knowledge" walks the last session only**: the overview returns
  `candidateIds` = the branches with an answered question on the last day
  (the root only when it is the sole one); the map's round takes these ids,
  not the coach's full candidate list ("24 Zweige" on a 16-section course).
- **The answer back then is an excerpt**: `bookmark/shortAnswer.ts` drops
  heading lines and list markers and cuts at the last sentence end before 360
  characters. The card slot beside a margin mark is capped at 70 % of the
  view and scrolls, with 8 px of air so the theme's offset shadow is not cut
  (Mushroom showed a black edge, 2026-12-14). A back arrow in the head goes
  back to the overview.
- **The drop line paints its colour via `var(--color-blue-600)`**, not the
  utility: the themes restyle `.bg-blue-600` into their button skins
  (Mushroom made a 2 px line a navy-bordered gold block).
- **HTML: the mark sits in the gutter** 42 px left of the block; the card
  hangs under the mark (mockup §02), no hairline across the block.
- **One symbol per view**: with a source on screen the chat head shows no
  symbol (`bookmarkSourceInHead`); the source head's symbol is dragged into
  the chat column as well — the drop zones never depended on the source.
- **Re-opening the tree from the list is an entry** (card + film even when
  the bookmark's chat was already active); an arrival closes an open note
  editor on every surface, and the field closes even when its save fails
  (a stuck editor hid the card). No hairline across the text on a page —
  the margin mark alone marks the spot, as in mockup §02.
- **The drop opens the card at once, the note field inside it** (2026-12-14,
  "sollte automatisch diese Box öffnen ohne Animation"): no roll, no flash,
  no typing dots — the card stands there with the field as a wash block
  (`bookmark-card-note-field`) and the coach lines fill in when the overview
  arrives. Enter/check saves and the field becomes the note line (page
  bookmarks) or disappears (the chat line carries the note). Escape keeps the
  old note. This replaced the pill/popover editors (mockup §02b, variant B).
  A note save keeps the card: the HTML pane keys its anchor on the anchor's
  content, not on the replaced bookmark object.
- **After an answer: no schedule pills** (2026-12-14, "Wir sollten nicht das
  Wissen nochmal testen in ein paar Tagen"). A wrong or partial answer shows
  the answer back then (excerpt) and a **thinking pattern** by itself — the
  model writes the pattern with the quiz question (`review_questions.pattern`,
  ≤ 30 words: the move, not the fact). The same on the map's review card
  (ADR-0020 §5 amended): one "Next" pill walks on, the interval is set silently.
- Still open with the user: the answer field's anatomy (long text, send while
  recording, one send button for card, map and chat).

## Corrections 2026-12-15 (Kavi, mockup-resume §11 — the only section left)

- **The drop shows everything at once, "Save" confirms** ("kein Weiter am
  Anfang, alles sehen, Notiz im Feld, etwas zum Bestätigen"): the card opens
  with the note FIELD (no check inside it, `showSave={false}`), the three
  coach lines and ONE pill "Save" (`bookmark-save`, CARD_ACTION_BTN). Enter
  and the pill save; Escape lets go; all three FOLD the card — only the
  symbol stays. A step-wise card ("Weiter" between the lines, dots) was
  mocked and rejected: "nach Weiter ist viel Text, aber alles auf einmal ist
  okay, besser formatiert".
- **The head has no check any more**: the check read as "close" when the
  learner only wanted to fold the card. The chevron (`bookmark-collapse`)
  folds — and appears only once the note is saved ("Aufklappe sollte nicht
  da sein, bevor ich sie speichere"); before that "Save" or Escape is the way out; "Done" is a WORD on a pill (`bookmark-done`, with the ring while it
  runs) next to "Test knowledge n" on every later open.
- **Folded = the bare symbol** ("zugeklappt nur das Symbol und keinen
  Text"): the chat line carries the symbol alone (`BookmarkLine` has no note
  text and no field), the margin mark likewise; a click on either toggles
  the card (`onToggle`, `aria-expanded`). App bumps `bookmarkCloseTick` on
  every fold and all four surfaces set their stage to idle.
- **Three short lines, no lesson title, no sentence end**: "12 Fragen · 35
  Minuten", "Zuletzt „…“", "6 Zweige zu testen" (the lead in bold; the
  learner is in the document already — "Teil II · Lektion 1 brauchen wir
  nicht"; "Zu testen ist ein Zweig zum Testen" was not understood).
- **Chat and page show the SAME card with the same pills**; the card always
  carries the note (the line never does). **Reviews run on the map only**:
  the card asks no question (§07–§08b of the mockup were dropped; "vielleicht
  machen wir das zuerst in der Lernkarte").
- **Mockup elements measured against the app's recipes** before the build
  (user rule 2026-12-15, ~/.claude/CLAUDE.md): pill `rounded-md
  border-blue-100`, card `shadow-sm p-3.5`, filled symbols, note-field icons
  12 px, chat line `bg-gray-100`; the mockup now holds only §11.
- Edge cases covered by the specs: Escape in the field (card folds, note
  unchanged), a second drop (field with the old note), fold while the
  overview is still loading (the lines fill in on the next open), a save
  that fails (the field closes, the card folds), reload (arrival film opens
  the card with the note line), reduced motion (no film, card at once),
  theme skins (five themes, `design/shots/bookmark-*-drop.png`).

### Same day, two more corrections (Kavi, 2026-12-15 afternoon)

- **Dictation in the note field is the app's standard dictation** ("Wenn ich
  was diktiert habe, für Lesezeichen gab es keine Welle. Das Design sollte
  Standard sein. Überall."): `BookmarkNoteField` now carries the anatomy of
  `NoteField` / `AskField` / the composer — the `VoiceWaveform` row above the
  line while listening (`bookmark-note-waveform-row`), the field read-only
  with an empty placeholder, the 32 px round microphone filled (`bg-blue-500`,
  `MicOff` 16) and `Loader2` while the transcript lands, the wash ringed
  (`ring-2 ring-blue-100`). Unit test `BookmarkNoteField.test.tsx` (mocked
  `useVoiceInput`) + `design/pw-bookmark-dictation.mjs` in the running app
  with a fake microphone (shot `design/shots/bookmark-dictation.png`). The
  rule became general: a mockup/feature takes the app's COMPONENT, not only
  its look (`~/.claude/TASTE.md` §1).
- **The head symbol in a source head knows the chat bookmark too** ("Ich habe
  Lesezeichen im Chat abgelegt und wenn ich auf dieses Symbol anklicke, gehe
  ich nicht zur Stelle im Chat."): in a tree with an HTML page or a video the
  symbol sits in the source head, and `App` handed that pane only a bookmark
  of its own kind — a chat bookmark left the symbol grey and the click dead.
  All four panes now receive the tree's bookmark (`activeBookmark`); each
  pane already filters its kind for the mark (`htmlBookmark`,
  `videoBookmark`, `pdfBookmark`), the symbol is filled for any kind and the
  click goes through `jumpToBookmark`, which rolls the chat. Covered by step
  5 of `tests/e2e/bookmark-html.spec.ts` (drop from the HTML head into the
  chat, symbol active, click → chat line in view + flash). The PDF head was
  already right (it received the tree's bookmark).

## Open

- Keyboard path for setting a bookmark (a key on a focused message, ADR-0011)
  — only pointer drag today.
- Video: verified by unit tests and the chat spec's shared code only; no video
  tree in the verification database (YouTube import limit, CLAUDE.md).
- Autoscroll while dragging near the column edge is not implemented.
- **The drop never flashes; only the way back does** (2026-12-14, "glüht
  dreimal auf"). Cause: every surface got the arrival tick only while the
  bookmark was of its own kind (`kind === 'pdf' ? tick : 0`), so a drop after
  "done", or a move from the chat to the page, took the surface from 0 to the
  old tick — and played the arrival film on the drop. Now all four surfaces
  get the same tick, the drop and every plain chat select set it back to 0,
  and a surface mounting later never replays an old entry. The card still
  glides in (220 ms, `syflo-coach-in`) at the drop; the roll + flash + glide
  film stays for the next entry, where the learner must find the spot.
- **One pill on the card** (2026-12-14, "hier brauchen wir nur Wissen
  testen"): "Again in my own words" went — the review in place asked the
  same thing as the map's round. §5 above is void; the card holds the note,
  the coach lines and "Test knowledge n". The in-place review stage, its
  back arrow, "Try again" and "Ask in chat" are gone from `BookmarkCard`.
