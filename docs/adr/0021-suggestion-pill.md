# 21. One suggestion pill over the composer of an empty chat

Status: accepted (2026-12-11). Mockup: `design/mockup-suggestions.html`
(local working material); the written UI truth is this ADR and `docs/STYLE.md`.

## Context

Every opened source began with the same typed question (user report
2026-12-11): a PDF or HTML page with "give me an overview", a branch cut from a
passage with "what does this mean". The empty chat offered a right-click hint
instead of that question.

## Decision

- **One pill, one question, in the quote slot above the composer** (§01 B, no
  icon). PDF and HTML roots: `suggestOverview`; branches with a passage:
  `suggestMeaning`, always the short sentence, never the quote (§04 B — a long
  quote already fills the header and would break the pill). The pill wears
  `CARD_ACTION_BTN`.
- **A click only fills the field** (`setInput` + focus, caret at the end); the
  user still sends. While the sentence stands in the field the pill steps aside
  (§02 A); clearing the field brings it back.
- **Once per chat**: shown only while the chat has no message. After the first
  question it is gone, also when the chat is reopened.
- **No pill** for a video root (the Video overview exists), a topic branch
  (`/branch <topic>`, no passage), a plain chat without a source, during the
  first run (one job: pick a model), while a dictation records or transcribes,
  while a quote waits in the composer, and while an answer is sending or
  streaming. With the pill shown, the empty state drops its right-click hint.

## Edge cases checked (Vitest + Playwright against the running app, 2026-12-11)

Empty PDF root, empty HTML root (source parity), passage branch, topic branch,
plain chat, video root; typed text hides / clearing restores; click fills,
focuses, caret at end, send enabled; keyboard ring (ADR-0011) reaches the pill
and Enter presses it; five themes; a 760 px window (pill wraps inside the
column); EN/DE; send from the pill — no flash of the pill between the cleared
field and the optimistic bubble, the question is in `messages`, the reopened
chat shows no pill.

Found and fixed on the way: the row's `data-testid` equalled the pill's focus
item, and `findItemPieces` (which also matches test ids) painted the ring on
the wrapper and swallowed Enter — the row is `composer-suggestion-row` now.

## Open

- A second pill per context (key claim, method) changes neither place nor
  recipe; not built.
- Two pre-existing dictation tests in `ChatArea.test.tsx` fail without this
  change too (fetch mock called twice); untouched here.
