# 20. The mind map as a learning page: coach, cross links, review rounds

Status: accepted (2026-12-05). Mockup: `design/mockup-learning-map.html`
(local working material, §00, §02, §05–§08); the written UI truth is this ADR
and `docs/STYLE.md`.

## Context

The map showed the same words on cards and edges that the sidebar already
showed, and a reader learned nothing from it that the chats had not said
(user report 2026-11-22: "nicht so nützlich … das Ziel ist zu lernen").
Seven variants were drawn; the user kept three (2026-12-04) and rejected a
"what is still open" lens (A), ghost nodes for unread sections (C) and an
own-words line per card (D). A model spike on the local model (gemma4:12b,
`design/spike-coach/`, 2026-12-04) decided how the three are built.

## Decisions

1. **The map takes the whole middle column** (§00). The 20–80 % strip over
   the chat and its drag handle are gone; the map lays over the chat like
   the notes page (ADR-0015) and the sidebar switch (or a card click, which
   opens that branch) leads back. Keyboard regions (ADR-0011): sidebar, map,
   coach — side by side.
2. **One header, four equal chips** (§08 A, user choice 2026-12-05):
   *Marks* (a menu holding the highlight kinds that were a chip row —
   multi-select, "All" clears, the chip names the chosen lens), *Links*,
   *Test knowledge*, *Learning coach*. Nothing sits on the right; with the
   link layer on, "Suggest more" takes the right end as a card-action pill.
   Rejected: a three-position switch (B) and two menu chips (C).
3. **Learning coach** (§02 B): a chat about the learner's learning whose
   context is their questions and the findings of the tree — never the
   paper. Three chips over the field: *Where was I unsure?*, *Which thinking
   patterns do I learn here?* (the PAPER's patterns, each card tied to the
   learner's own questions), *How do I learn better?*. "Summarize my
   learning" was dropped (user, 2026-12-04). Every answer has one anatomy:
   a sentence, cards citing the learner's questions (a click jumps there),
   a sentence, action pills. **Answers are stored per tree**
   (`coach_messages`): a chip that already has an answer scrolls to it
   without a model call; "Ask again" in the meta line asks afresh; the field
   continues the conversation. The model refers to branches and questions
   by B/Q ids only; the backend maps them back and DROPS invented ids. The
   numbers in the tips (question counts, evenings, what-is vs why) are
   computed in code and handed to the model; a card whose numbers were not
   given is dropped — the spike produced "3 of 1084" from a 46-question
   tree.
4. **Cross links** (§05 E): a `links` table per tree (`a`, `b`, label,
   confirmed | rejected). Nothing happens on opening; "Suggest more" is one
   model call that proposes at most three pairs with a mechanism in the
   label ("A needs B for …"); labels starting with "both" and parent–child
   pairs are filtered in code, rejected pairs are never proposed again.
   Proposals are dashed and live in the browser until confirmed (solid,
   stored) or rejected (stored as rejected). The layer is a per-tree switch
   (localStorage) that shows ONLY the arcs with their label — tree edges keep
   their texts as before (user, 2026-12-04, second decision). Row neighbours
   arc over the row, distant pairs under it; the pill sits between the edge
   labels and the trunk (tuned in the running app). A click on a confirmed
   pill opens the first branch with "/btw How are A and B related?" in the
   composer. Left for later: drawing an own link by hand.
5. **Review rounds** (§06 F): a `reviews` row per branch (`due_at`,
   `interval_days`, last verdict). **A round never starts by itself** (user,
   2026-12-04): only the *Test knowledge* chip (or the coach's "test now"
   pill) opens one, over the due branches — or, while nothing is due yet,
   over the never-reviewed ones. The card under the node shows the
   learner's own first question of that branch, a field, the verdict and
   ONE pill ("Next") — the interval is set silently. **Amended 2026-12-14**
   (user: "Wir sollten nicht das Wissen nochmal testen in ein paar Tagen"):
   the two schedule pills ("Next · in n days", "Again tomorrow") are gone;
   when the answer was not right the card shows the answer back then (an
   excerpt) and a thinking pattern the model wrote together with the quiz
   question (`review_questions.pattern`, ≤ 30 words, the move not the fact).
   The same anatomy serves the bookmark card (ADR-0022). Look and motion
   decided 2026-12-14 from mockup-learning-map §15: A (quote with an accent
   edge, lightbulb in gray, label never uppercase) and T3 ("Next" folds the
   body to a receipt line, holds, slides out; the next card rises). The verdict is
   claims-based: the app's answer back then is split into 2–4 claims, each
   is checked covered / missing / contradicts, and a RULE decides — any
   contradiction or fewer than half covered is wrong (1 day), all covered
   is right (7 days), else partial (3 days); answers under four words are
   wrong without a model call. Rejected: a one-shot "is this right?" judge
   (accepted "Ja." and wrong answers in the spike). The chip hides when
   there is nothing to test (no deactivated button, TASTE §3); during a
   round everything but the current card fades, links included.

## Consequences

- New backend module `coach.js` and route `/api/coach`; three tables with
  ON DELETE CASCADE from `chats`; usage kind `coach`.
- The map no longer shows beside an open chat; the lit path loses its live
  link to the chat column (accepted in §00's "against").
- Every coach answer and every proposal is one model call over all the
  tree's questions (2–17 s on gemma4:12b).
- Escape on the map leaves it for the chat; the map therefore counts as
  `escapeTaken` for the keyboard ring (ADR-0011), whose own Escape otherwise
  took the key first (Playwright edge run 2026-12-05).
- The review card asks a model-made quiz question, not the learner's own
  words (2026-12-06, mockup §11 B): the first exchange of a branch is often a
  dictated statement ("Und Übergang will hier heißt wie also die Umgebung sich
  ändert …"), which as a bold "question" left the learner not knowing what to
  do. One extra model call per branch and language, kept in `review_questions`
  until the picked message changes; the judge still compares against the
  answer back then. Rejected: a fixed task line over the quote (A — the task
  stays unclear when the quote is no sentence) and "Explain <title> in your
  own words" without a model (C — unwieldy with formula titles, and it does
  not test the gap of that evening).
- A branch's color bar counts every anchor kind — PDF, HTML page, chat text,
  transcript. The HTML page was missing from the tree query until 2026-12-06
  (CLAUDE.md source parity): HTML-born branches sat on the map without a bar.
  Marks WITHOUT a branch are still invisible on the map (mockup §13, open).
- The coach answer has no "Save as note" pill any more (user decision
  2026-12-14, "diese Option löschen"): notes come from the notes column, the
  coach only points at the learner's own questions. The pill's state machine
  (ring, check, spring-back) and `answerAsNote` went with it.
- *Which thinking patterns do I learn here?* answered with the paper's terms
  and looked like *Where was I unsure?* (user, 2026-12-14: "nicht Begriffe
  lernen, sondern was das übersichtliche Denkmuster ist"). The prompt now
  defines a pattern as a reusable way of reasoning (a rule of thumb, never a
  noun from the branches), shows the model each branch's first answer, and
  every card carries an "action" line: how to think with the pattern to learn
  the paper's concepts better.
- A chip with a stored answer goes to its QUESTION, parked below the top edge,
  and the question bubble wears the chat's jump glow (`syflo-hl-flash`, accent
  `--flash-color`) once the scroll settled — not to the answer with a blue tint
  (user, 2026-12-14: "ich sollte zur Frage gehen und die Frageblase sollte
  aufglühen, wie bei dem normalen Chat, nicht die Antwort"). Filmed by
  Playwright: bubble at 12 px, glow 800–2150 ms.
- **Chip counts stay gray in both states** (user, 2026-12-15: "dieses helle
  Blau ist noch da" beside the pressed "Wissen testen 1 von 22"; b chosen of
  a) count in the label's blue, b) gray like the unpressed chips, c) leave).
  The pressed chip is border plus bold label in the accent; the count beside
  it is a secondary value and reads gray in every chip (marks, links, round).
- **"Test knowledge" under the first coach answer only, column draggable**
  (user, 2026-12-15: "muss ich nicht immer Wissen testen sehen … rechte
  Seitenleiste vergrößern und verkleinern, wie bei einem normalen Chat";
  mockup §18, C chosen). The model names a branch worth revisiting in nearly
  every answer, so the pill hung under all of them; now only the first answer
  carries it, later answers keep their branch pills. The column takes the chat
  column's divider recipe (`usePaneResize`, 16–32 rem, `syflo.coachPaneWidth`).
  Rejected: A (pill only when a branch is due — never on a tree without a
  plan) and B (one pill in the column head — a second element next to close).
- **The coach quotes the answer, not the correction block** (user, 2026-12-15:
  "Ich habe hier deutsche Korrektur bekommen, statt meiner Antwort"). Twenty
  answers from before ADR-0019 open with the custom-instructions block
  "🇩🇪 **Deutsche Korrektur** … ━━━ …"; `answerBody` in coach.js cuts it off
  at the rule line (or, without one, drops heading and corrected sentence)
  before the review card's "answer back then", the judge and the branch lines
  see the text. Verified by API on a spare backend port: the "Vorwärtsinvarianz
  und sichere Zone" branch now answers with "Um diese drei Konzepte …".
- **The quote's "show all" is a fold-out, not a link** (user, 2026-12-15:
  "mach es wie den Rest der App"). The underlined "ganz zeigen" was the only
  text link in the app; everywhere else a long text folds with a gray label
  and a 12 px chevron (thinking row, citation card, popup header). The review
  card now uses that recipe: `text-gray-400 hover:text-gray-600`, ChevronRight
  folded / ChevronDown open, `aria-expanded`. Measured in all five themes
  (gray token, no underline, one chevron); `tests/e2e/review-fold.spec.ts`.
  Edge cases: quote ≤ 70 chars shows no toggle; keyboard Enter/Space works
  (native button); nothing animates, so reduced motion needs no branch.
- **No "back then" quote under the quiz question** (user, 2026-12-16: "bei
  Wissen testen brauchen wir den Damals-Teil nicht"). The card is question,
  field, verdict; the learner's original words and their fold-out (above)
  are gone, with `backThen`/`showAll`/`showLess` and
  `tests/e2e/review-fold.spec.ts`. The wrong-answer path still shows the
  answer back then. Edge cases: a model-made and a fallback question now
  render the same block; nothing else changed in height or focus.
- **The answer field hides its scrollbar below the max height** (user,
  2026-12-16: "Eingabefeld-Symbole sehen komisch aus, wenn Text lang ist").
  The symbols were already bottom-aligned (`items-end`, measured: mic and
  field share a bottom edge to < 1 px); what looked wrong was Electron's
  overlay scrollbar thumb next to one line of text — a fractional-pixel
  overflow at the screen's 1.44 scale, which headless Chromium at 1.0 never
  showed. `components/fitTextarea.ts` now sizes NoteField and AskField alike:
  height = text up to the max (7.5 rem), `overflow-y: hidden` below it,
  `auto` only at the max; fits again once the web fonts are loaded.
  `tests/e2e/review-field.spec.ts` runs at scale 1.44 against :5173 and the
  built bundle on :3001. Edge cases: empty field, three lines, past the max
  (120 px, scrolls), fonts late; reduced motion unaffected (no animation).
- **The answer field's controls drop under the text once it wraps, and
  send is the composer's arrow** (user, 2026-12-17, screenshot of a
  five-line answer: "Mikrofon und Schicksymbol sind in einem komischen Ort.
  Sollte vielleicht unten sein von dem Text, wenn der Text lang ist. Und
  Schick-Taste … sieht nicht aus wie das Symbol auf anderen Stellen").
  `AskField` (review card AND coach composer) now does what the chat
  composer does: beside a single line the microphone and send sit at the
  right; as soon as the text wraps the field takes the full row and the two
  controls move under it, right-aligned. The decision is measured at the
  single-row width (the controls' reserve is remembered while they are
  beside the text), so it cannot oscillate; `data-multiline` on the row.
  The send button is the composer's in every look: arrow in the accent
  circle (32 px in the card, 36 px in the coach), dimmed to 30 % while there
  is nothing to send, the ring at full strength while busy; the paper plane
  (`SendHorizontal`) is gone, and the button carries the "Send" tip. No
  mockup: the composer is the recipe (TASTE: a field takes the app's
  component, never a smaller own version). Measured in the running app
  (`design/pw-askfield-wrap.mjs`, `pw-askfield-themes.mjs`): short text →
  controls on the line (`mic.y === send.y`, field bottom shared); 130 chars
  → `multiline=true`, controls 6 px under the text's bottom edge, send flush
  with the field's right padding; back to short → single line again; coach
  composer identical; all five themes (Mushroom Kingdom's gold send with
  offset shadow applies by itself). Edge cases: empty field (send dimmed,
  not hidden: the composer does the same), window narrowed with long text
  (stays multiline, re-measured by a ResizeObserver on the row), dictation
  while multiline (mic keeps `ml-auto`, send beside it), browser without
  dictation (send alone takes `ml-auto`), jsdom/hidden tab (no width →
  last decision kept). Open: a column drag that makes a short line wrap is
  measured on the next keystroke or resize only, not on the drag itself.
- **Send while dictating in the answer field and the coach composer**
  (user, 2026-12-17: "Sollte auch möglich sein, zu diktieren und dann
  gleich die Schick-Taste zu klicken"). `AskField` takes the composer's
  recipe of 2026-11-20: the send button stays open while recording; the
  click (or Enter) ends the dictation and queues the send, the button turns
  the ring at full strength while the transcript is made (the microphone
  stays still — one ring per piece of work), and the text goes out the
  moment the transcript lands in the field. A send asked during a running
  transcription queues the same way. Verified with a fake microphone and a
  held `/api/transcribe` route (`design/pw-askfield-dictate-send.mjs`):
  recording → send enabled; click → mic released, send `aria-busy`, ring on
  send only, opacity 1; route released → field empty, ring gone. Unit:
  `AskField.test.tsx`. Open: the "Ask differently" editor (`ReaskEditor`)
  still locks its pill while recording — its action is a pill, not a send
  circle; aligning it is the next step if asked.
- **A review round lights the tested card's way, not the open chat's**
  (user, 2026-12-17, screenshot: "diese Blase ist gewählt, aber die Kante
  ist nicht blau. Eine andere Kante ist blau"). `buildLayout` lit the path
  of `selected ?? activeChatId` even while `focus` (the round's card) was
  set, so the chat still open under the map kept its blue path while the
  tested card sat on a gray line. Now a focus that is in the tree takes the
  lit path: its way up to the root, nothing below (its children are dimmed
  anyway); a chosen card yields to the round; a focus outside the tree
  changes nothing. Unit: `MindMapLayout.test.ts` "lit path during a review
  round"; in the running app (`design/pw-round-path.mjs`) the lit edges go
  from five (open chat's path) to the one edge root → tested card.
- **"Answer back then" is the jump to its source** (user, 2026-12-17:
  "vielleicht sollte es eine Möglichkeit geben, zur Quelle zu gehen";
  mockup `design/mockup-review-source.html`, artifact
  https://claude.ai/artifact/9UdqZ3xDWHQuoJRwSBzo3d, user chose A). The
  quote block in `ReviewCard` is the chat's clickable quote, one recipe
  (`.syflo-quote-link`): at rest it reads as before, hover shows the wash
  and the corner-up-left icon at the kicker's right, click, Enter and Space
  jump, a click that ends a text selection does not. The jump is the coach
  cards' (`onJump(chatId, question.messageId)` → `openChat` → the chat opens
  with the question parked at the top and glowing); `ReviewCard` gets
  `onJump` from the map, without it the quote stays plain text (tests).
  Rejected: B a "Zur Quelle" pill beside "Weiter" (a second pill, away from
  the quote), C the date line as the link (11 px target, far from the
  quote). Verified in the running app (`design/pw-review-source.mjs`):
  wrong answer → quote `role=button`, tip "Zur Quelle dieses Zitats
  springen", icon opacity 0 at rest / 0.8 on hover, wash on hover; click →
  map closed, branch chat open, question bubble parked at the top with the
  ring. Edge cases: right answer (no quote, nothing to jump), no `onJump`
  (plain), keyboard (Enter/Space), selection inside the quote (no jump).
  Open: the round ends with the jump (the map unmounts) — coming back to
  the map starts a new round rather than resuming the old one.
- **One scene change for every way between map and chat** (user,
  2026-12-17, after the quote jump: "flüssiger Übergang bitte"). The rise
  (260 ms, 90 ms late, from 14 px below) and the sink (220 ms, to 14 px
  below, `pointer-events: none`) of the bookmark's map (mockup §09) now play
  on every entry and exit: sidebar switch, Escape, the card's door, a coach
  card, the review card's quote. `App.tsx` remembers whether the map was
  open (`wasMapRef`) instead of asking where it came from; the chat under it
  still dims only when the map came from the bookmark. Measured in the page
  (`design/pw-map-scene.mjs`): rise 0 → 0.79 → 1; sink 1.00 → 0.81 (3 px)
  → 0.35 (9 px) → 0.11 (12 px) → unmounted at 230 ms; reduced motion: in at
  1 and out at 0 at once, no motion. Rejected for now: §17's flights (B card
  flies into its sidebar row, C thread to the row) — the app's own scene
  change is the recipe already in use; §17 stays open if the plain sink is
  not enough.
- **"Answer back then" never ends in "###…"** (user, 2026-12-17, screenshot:
  "warum sehe ich ### hier?"). The backend flattens the quote's whitespace
  before the frontend's excerpt runs, so a "### 1. Methoden" heading was no
  line any more, `shortAnswer` could not drop it, and the 360-char cut left
  the bare marker. Two guards: `quoteBody` in `backend/coach.js` drops
  heading lines and list markers before the clip (review questions), and
  `shortAnswer` drops any flattened `#` run between spaces. Tests:
  `coach-answer-body.test.js`, `shortAnswer.test.ts`. The backend on :3001
  has to restart for the first guard; the frontend guard already shows
  "Methoden: 1. Inverse …" without it.
- **A round survives leaving the map** (user, 2026-12-17: "als ich
  zurückkam, musste ich Wissen-Test von Anfang an anfangen"). The map
  unmounts when a chat opens (a coach card, the review card's quote, the
  switch, Escape), and the round lived in `MindMap`'s state. Now the stand
  (`ids`, `at`) is kept per tree root in a module map (`roundByTree`),
  written by the round's setters and read on mount and on a tree switch;
  "End round" and the last card's "Next" forget it. Coming back shows the
  same card again, freshly asked (the generated quiz question is stored
  server-side, so no new model call); an answer given before the jump is
  not replayed — the learner answers again after reading the source.
  Verified in the running app (`design/pw-round-resume.mjs`): "1 von 7" +
  card id before leaving, the same after coming back; after "End round" and
  a return, no card. Edge cases: another tree keeps its own stand; a stand
  whose ids left the tree yields `roundChatId` to a card the layout does
  not hold (the toolbar hangs on nothing — next step if seen).
- **Switching cards by hand during a round: "Zurück" and "Überspringen" on
  the card** (user, 2026-12-17: "vielleicht sollte es eine Option geben,
  für Wissen-Test manuell zwischen den Blasen zu wechseln"; mockup
  `design/mockup-round-nav.html`, artifact
  https://claude.ai/artifact/JzfRvQQTwNRAiLrhQcMckV, user chose C). Under
  the answer field a row of quiet gray text buttons (12 px, no border,
  `NAV_BTN`): "‹ Zurück" left, hidden on the first card (an action that
  does not apply is hidden, never disabled), "Überspringen ›" right, which
  moves on without an answer and ends the round on the last card like
  "Next". After the answer the row holds "Zurück" and the accent pill
  "Weiter" (Skip's place). `MindMap` passes `onBack` (only when `at > 0`)
  and `onSkip`; both write the round stand like "Next" (so it survives
  leaving the map, see above). Rejected: A arrows in the header chip (12 px
  targets far from the card), B clickable meter segments (5 px tall, no
  meter above 8 cards). Verified in the running app
  (`design/pw-round-nav.mjs`): card 1 → no Back, Skip; Skip → "2 von 7",
  Back appears, another card; Back → "1 von 7", the first card, Back gone;
  Skip reads gray-400 at 12 px with no background. Unit:
  `ReviewCard.test.tsx` "switching cards by hand". Edge cases: first card
  (no Back), last card (Skip ends the round), after the answer (Skip gone,
  Back stays), no handlers (no row), a round of one card (Skip ends it).
- **A card click is two steps** (user, 2026-12-14: "ich sollte zuerst die
  Verbindungen hier sehen, und dann vielleicht noch einen Schritt, um zum Chat
  zu gehen"; mockup-learning-map §16, variant A chosen). The first click
  CHOOSES the card: the ring and the lit path move to it, its path to the
  root, its children and its link partners stay bright while the rest fades
  to the filter's dim, and its confirmed links show even with the layer off
  (with the layer on, the links of other cards fade). The chosen card wears a
  small framed arrow in its footer, the door. A second click on the card, the
  door, or Enter opens the chat; Escape and a click on the canvas let go of
  the choice, and only the next Escape leaves the map. The choice lives in
  App.tsx (`mapSelectedId`) so the Escape chain and the keyboard ring see it;
  it is not persisted and goes with the map. A running review round wins over
  it. Since 2026-12-15 the chosen card lights its WHOLE subtree — every
  descendant card and line, not only the direct children (user: "alle Kinder,
  Äste und Blasen"; a grandchild in the dim mass next to a bright child read
  as cut off). The open chat without a choice keeps the direct-children rule
  of 2026-11-21, because the root is open most of the time and its subtree is
  the whole tree (`litSubtree` vs `litEdgeTargets` in MindMap/index.tsx;
  tests/e2e/map-subtree.spec.ts drives it in the running app). Rejected: B (a small card with the first question and the links under
  the node — one more box on the map) and C (the coach column shows the
  branch — the eye wanders to the side).
