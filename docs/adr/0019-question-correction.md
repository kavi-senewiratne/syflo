# 19. Question correction: the question is corrected before it is asked

Status: accepted (2026-12-04). Mockup: `design/mockup-german-correction.html`
(local working material; §01 B2, §02 A and §03 A2 are the approved state);
the written UI truth is this ADR and `docs/STYLE.md`.

## Context

The maintainer learns German and had the correction wired up as a custom
instruction: "begin every answer with a correction block — my message
reworded, one note, new words with article and plural — then a rule, then
the answer". It worked, but at a price. The block took the first third of
every answer, the model sometimes dropped it or put it at the end (after a
web search it landed behind the tool results, 2026-12-04), the instruction
had to be repeated three times per prompt to hold (instruction sandwich),
and the answer itself was written in reply to the *uncorrected* question.
The correction is a feature of the question, not of the answer.

Variants weighed. Where the correction lives (§01): the corrected text
replaces the bubble and the original hides behind a collapsed line (A);
the original stays in the bubble and a card under it carries the corrected
text, the note and the words (B); the corrected text in the bubble with
the changed spans underlined and the original on hover (C). When it runs
(§02): correct first, then ask (A); both at once, the correction glides in
while the answer streams (B); correction in the composer, a second click
sends (C). Where the switch lives (§03): a block in the Language tab with
its own target language (A); a second block in the Instructions tab with
three checkboxes (B); a pill in the composer, per chat (C).

## Decision

- **The bubble shows the corrected wording; the card under it shows only
  the learning part** (B2: B with the corrected text moved up into the
  bubble). `messages.content` IS the corrected text — what the model saw,
  what the question navigation lists, what chat highlights anchor to. The
  typed original, one note and up to four words live in
  `messages.correction` (JSON `{ original, note, words[] }`) and render as
  the card: a wash of the accent under the bubble (`bg-blue-100/40`,
  `rounded-2xl`, no border — not a frame in a frame), an 10px overline
  `Korrektur` with the `Languages` icon, the note in 12.5px gray, the words
  as white chips (`die Menge, die Mengen · set`). No note and no words → no
  card; a question that needed nothing leaves no trace. There is no "all
  correct" line and no error card: the answer is the purpose, the
  correction an extra. Chosen over A because what the learner wrote
  should not be hidden behind a click, over C because accent underlines
  read as links and touch has no hover.
- **Correct first, then ask** (§02 A). One small call on the active
  provider (the cloud ladder with the side-call budget, or the local model
  directly) BEFORE the answer: the model answers the wording the bubble
  shows, and the bubble changes exactly once (typed → corrected) when the
  `started` event brings the persisted question. Meanwhile the row under
  the optimistic bubble carries a `Loader2` ring + `Korrektur` (`aria-busy`;
  the `correcting` SSE event turns it on). Cost: the answer starts one
  correction call later (1–2 s on a cloud model). Chosen over B because the
  model would answer the uncorrected text and the bubble would change
  while the answer streams, over C because every question would cost two
  clicks.
- **One switch, the language is the App language** (§03 A2). `Meine Fragen
  korrigieren` in the Language tab, under the language tiles; it saves on
  click, alone, like the search key. German App language corrects into
  German, English into English; there is deliberately no target language of
  its own — one setting less. No explanatory note under the switch either:
  the tab carried four such notes and was cut to its controls on 2026-12-05
  ("Zu viele Worte hier"). Chosen over A's own language tiles for that reason, over B
  because a fixed recipe does not belong next to free text, over C because
  the words and the language would still need a home in Settings.
- **What is corrected**: a fresh question or a reworded one (ADR-0017), in
  a supported App language, up to 8000 characters (1500 until 2026-12-06,
  when a dictated paragraph of 2351 characters was skipped without a
  trace; the reply's token budget and the timeouts grow with the text,
  `correctionMaxTokens`). Not: the auto-sent
  Video overview request, continuation rounds, files-only messages, `/btw`
  asides (their own route), a retry of an already corrected question (it
  keeps its card). The `> ` quote lines of an "Ask in chat" question are
  the source's words and go through verbatim; only the question under
  them is corrected. A message that is not in the App language is sent as
  typed — the prompt says "do not translate, return unchanged".
- **Failure is silent**: a dead call, an unreadable reply or a quota
  refusal sends the question as typed, with no card and no error line. The
  call is logged under its own usage kind `correction` so the meter shows
  the extra call per question.
- Backend: `backend/correction.js` (prompt, parser, skip rules, pure),
  `runMessageJob` in `routes/messages.js` (the call, before `started`),
  `question_correction_enabled` in settings, `language` on
  `POST /messages` and `/reask`. The reply is JSON
  `{ corrected, note, words[{ word, plural, meaning }] }`, parsed
  tolerant of fences and prose; a whitespace-only difference counts as
  unchanged.

## Consequences

- The custom instruction that produced the old correction block is
  obsolete and should be removed by hand; with both active, the answer
  still opens with a block.
- Local model (Ollama, one KV slot): the correction prompt evicts the
  paper prefix, so the answer re-prefills it. Accepted — the switch is the
  local user's choice, and the local path stays a single plain call.
- "Ask differently" quotes the corrected wording (it is the bubble's text)
  and corrects the new wording afresh; the old card is dropped with the
  old pair.
- `design/pw-german-correction.mjs` drives the gesture against a backend
  on port 3011 with a copy of the data folder, reads the bubble, the card
  and the database row, and screenshots the card in all five themes.

## Addendum 2026-12-05 — the swap

The moment the corrected question replaces the typed one now plays a
transition in the bubble; the user asked for something "subtle but
noticeable" and, shown four generic variants (crossfade, crossfade + word
glow, lift-and-settle, crossfade + bubble flash), chose instead one gesture
per theme (`design/mockup-correction-transition.html` §02): Simply Blue
crossfade, Ink Blue lift-and-settle, Mushroom Kingdom a single hop of the
bubble, Hyrule a light glint sweeping the bubble, Matrix a glyph decode of
the changed words only. The stream handler pins the typed wording on the
persisted message (`correctionFrom`, transient) and the bubble plays once;
reduced motion skips it. See docs/STYLE.md §7 and
`components/ChatArea/correctionSwap.ts`. Filmed in the running app per theme
(`design/pw-correction-transition-app.mjs`).

2026-12-06: in a real chat the Mushroom hop (6 px) and the Simply Blue
crossfade went unnoticed ("mehr cartoony", "man merkt den Übergang nicht so
viel"). Shown three stronger gestures per theme (mockup §03 M1 squash &
stretch / M2 lift off the shadow / M3 coin pop; §04 S1 word glow / S2 wipe /
S3 pulse), the user chose M1 and S3: Mushroom now ducks, springs 14 px up
and lands squashed (640 ms); Simply Blue brightens for one beat under a
fading accent ring (900 ms, `pulse`). The crossfade (`fade`) stays as the
fallback for an unknown theme. Still open from the same day: "too much at
once" in the chat at the swap moment (ring, text, card, answer row and the
auto-scroll land together).

Later on 2026-12-06: "like Simply Blue and Matrix it helps to see on the
TEXT that the swap ends" — shown three word-level cues per theme (mockup
§05: Mushroom coin pop / stamp / gold wiggle; Hyrule write-in / rune glow /
word glint), the user chose the coin pop (MT1) and the rune glow (HT2). Both
run after the bubble gesture on the changed words only (the Matrix diff,
`.syflo-corr-word`, stagger `--i`); the swap's upper bound now follows the
last word (`swapDurationMs`). A question with a formula keeps MathText and
skips the cue.

Still later on 2026-12-06, after both ran in the app: "for Simply Blue the
swap is really S1 — I saw no mark in the bubble" and "for Mushroom Kingdom
it should be MT3, I think that is better". Simply Blue now crossfades and
lets the changed words carry a light tint that fades (`glow`, §04 S1; the
`pulse` variant is gone), and the Mushroom words wiggle once in coin-gold
instead of popping (MT3, token `--syflo-corr-coin`). Hyrule keeps the rune
glow (HT2).

The glow did not look like the mockup at first ("es sieht nicht aus wie
dein Mockup"): sampling the animated background in both pages
(`design/pw-correction-glow-compare.mjs`) showed the app's wash holding
0.38 and dropping to 0 at 450 ms, the mockup's fading over 1.35 s — the
keyframe used `color-mix(… currentColor …)`, which Chromium cannot
interpolate (discrete flip at half time). The wash is now a resolved theme
token (`--syflo-corr-wash`); after the fix both curves match within 0.02.

2026-12-08: the gold wiggle did not land either, and none of the four §06
ideas (warp pipe, side-scroller, textbox, star blink) replaced it. The user
settled it himself: "we should do the pop so it looks like Mario, but in the
bubble you can simply highlight what changed, like Simply Blue". Mushroom
keeps squash & stretch (640 ms) and takes the Simply Blue word cue: every
changed word carries a light wash of the bubble's cream ink
(`--syflo-corr-wash` in the Mushroom block, white at 38 %) that fades over
1.35 s, all words at once, from 300 ms — as the bubble lands. The coin token
and the wiggle keyframes are gone; `WORD_CUE.hop` has no stagger.

2026-12-08, later: "the bubble shifts up a bit, then the mark appears, but the
shift is not smooth" (Simply Blue, a long chat). Measured frame by frame in
the running app (`design/pw-correction-swap-still.mjs`): at `started` the
card mounted at full height while invisible, the column re-anchored the new
question 79 px up; 280 ms later the ring's row unmounted and the view, clamped
at the bottom, fell 28 px; Chromium's scroll anchoring then followed the row
while the card faded in. Decision: the ring and the card share one grid cell
(`CorrectionTail`) whose height glides 20 px → card; the chat column turns
`overflow-anchor` off for the swap's duration. The bubble now stays put to
the pixel through the whole swap. Not changed: when the first answer token
replaces the thinking line the row below shrinks by 27 px — in a chat clamped
at the bottom that is still a step, unrelated to the correction.

