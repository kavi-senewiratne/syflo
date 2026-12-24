# 17. Ask differently: reword the last question, replace its answer

Status: accepted (2026-11-20). Mockup: `design/mockup-ask-again.html`
(local working material; §01 B, §02 A and §03 C are the approved state);
the written UI truth is this ADR and `docs/STYLE.md`.

## Context

A question asked badly — too vague, dictated with a wrong word, missing
"with the formula" — could only be followed by a second question, so the
transcript kept both and the model answered the bad one first. The retry
button exists only for `*Failed*` / `*Interrupted*` markers; a real answer
had no way to be re-done with better wording.

Variants weighed. Entry (§01): a pencil beside the bubble on hover (A), a
quiet text pill under the question (B), a card-action pill under the answer
that is always visible (C). Where to reword (§02): in the bubble itself (A)
or in the composer with a chip (B). The old answer (§03): a version stepper
on the bubble (A), a collapsed "previous version" line between the bubbles
(B), plain replacement (C).

## Decision

- **Only the chat's last question** can be asked differently, and only
  while nothing is being answered. Earlier questions show nothing (hidden,
  not disabled): rewording an old question is what a branch is for.
- **Entry: a quiet text pill under the question**, right-aligned, that
  fades in on hover or keyboard focus (`Anders stellen`, 10.5px gray, pencil
  11px). The row is always in the layout so the answer never moves. Chosen
  over A because no action in Syflo sits beside a bubble — every action is a
  row under the content or a line between bubbles — and over C because a
  permanent accent pill under every last answer is noise for readers who
  never reword.
- **Reword in the bubble**: the question bubble becomes a white card with
  the accent border and ring, the dictation microphone inside, the
  `Neu fragen` card-action pill and an X under it. **The field starts
  empty; the old wording sits inside the card above it as a quiet quote**
  (gray wash, 13px, no border — mockup §05 C, decided 2026-12-04): the
  draft used to be prefilled with the old text, so dictating a new wording
  meant deleting the old one first. Variants weighed: the old bubble kept
  with an empty field under it (A), the old wording as a gray line above
  the field (B). No placeholder in the field — the quote says what it is. Everything else in the
  transcript dims to 40 % while the draft is open. Enter sends, Shift+Enter
  breaks the line, Escape and the X cancel. The composer stays untouched.
- **The old pair is replaced.** The question keeps its id and position with
  the new text; the old answer is deleted together with every chat
  highlight (and highlight note) anchored in the old question or answer.
  Before sending, ONE line above the pill says how many highlights go
  (`1 Highlight geht verloren`); otherwise nothing is said. If plain
  replacement turns out not to be enough, a collapsed "Vorherige Fassung"
  line between the bubbles (mockup §03 B) is the planned extension; it
  would need `messages.superseded_by`.
- Backend: `POST /api/chats/:chatId/messages/reask` with `messageId` and
  `content` — 409 unless the message is the chat's last question and no
  answer for the chat is queued or running; the new answer streams through
  the regenerate path (same context, same attachments, overview flag kept).

## Consequences

- A reworded question with attachments keeps them; the attachments reappear
  with the persisted message once the new answer starts.
- Branches opened from a highlight in the old answer keep existing; only
  the highlight itself is gone.
- `design/pw-reask.mjs` drives the full gesture against a backend on port
  3011 with a copy of the data folder and reads the result from the UI and
  the database; `design/pw-reask-themes.mjs` screenshots the hover and
  editing states in the other themes.
