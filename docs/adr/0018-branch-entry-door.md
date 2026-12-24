# 18. Branch entry: the back link follows the door the user came through

Status: accepted (2026-11-22). No mockup — the user asked for the behaviour
directly ("ich brauche kein Mockup, bitte implementiere es"); nothing in the
UI changes shape, only where two existing actions lead.

## Context

A passage can be marked in two surfaces at once: "control barrier functions"
in the paper (yellow, the branch was born from it on 2026-11-20) and
"Control Barrier Functions (CBF)" in the root chat (blue, marked two days
later). The user entered the branch through the chat mark, clicked
"Branch from" and landed in the paper. `chat/branchSource.ts` ranked the
anchors (PDF first), and a chat mark with the same passage had no way to
reach the existing branch at all — the popup only offered a second branch.

Variants weighed: (A) the chat mark with the same wording offers the existing
branch, links itself as a second anchor, and the back link follows the last
door used; (B) no linking, the back link only remembers the entry surface.
A chosen: one branch, two doors, both visible in the tree.

## Decision

- **A chat selection or unlinked chat mark whose passage already has a branch
  under the chat it lives in** gets "Open linked chat" in the popup instead
  of "Open as new chat" (`findChildByPassage`, `chat/branchEntry.ts`). Taking
  it links the mark to that branch (`message_highlights.child_chat_id`), so
  the mark reads as a branch mark from then on. Same passage = equal after
  lower-casing, whitespace folding, surrounding quotes/punctuation and a
  trailing "(ABBR)" removed; `parent_word` and `parent_word_display` both
  count.
- **Every branch remembers its door** (`syflo.branchEntry` in localStorage,
  per branch id: highlight kind + id). Set when a branch is created from a
  mark and whenever a mark's "Open linked chat" is taken. Tree, mind map and
  sidebar clicks are not doors and leave it untouched; before any door was
  used the birth anchor decides, as before.
- **"Branch from" and a mind-map click follow the door** while its mark still
  exists and still belongs to the branch (`branchSourceJump(…, entry)`); a
  deleted mark falls back to the old rank (PDF, then chat text).
- **A branch-word link is a door too** (second user report, same day: the
  automatic link on "Control Barrier Functions" jumped straight into the
  branch and the back link went to the paper). A bare link still jumps at
  once, but records `{kind: 'word', chatId, messageId}`; the back link then
  opens the parent on that message (no mark to flash). A link that sits UNDER
  a mark no longer jumps: the mark's popup wins ("I should see the popup
  first, then go to the linked chat like always"), so the door becomes the
  mark. Keyboard activation (Enter on the link) keeps the direct jump.

## Consequences

- Reading the paper and entering a branch through the paper mark jumps back
  into the paper; entering through the chat mark jumps back to the chat mark.
  Verified with Playwright on 2026-11-22 (DB copy, port 3012): the popup on
  the chat mark showed "Verknüpften Chat öffnen", the link was persisted, the
  back link opened the root chat on the blue mark with the PDF untouched; via
  the PDF mark the back link flashed the yellow PDF mark instead; the door
  survived a reload.
- The door is per browser profile, not in the database — a second machine
  starts from the birth anchor. Acceptable: it is a reading position, not
  content.
- Tests: `frontend/src/tests/branchEntry.test.ts`,
  `branchSource.test.ts` (remembered door, fallback when the mark is gone).

## Addendum 2026-12-11 — `/branch` carries the composer's attachments

- **Trigger:** a pasted screenshot stayed in the composer and the branch question went out without it
  (user report; the chat row was created 30 ms before the message, the `attachments` table stayed empty).
  Ctrl+V and Shift+Insert themselves were fine (Playwright, `design/pw-paste-send.mjs`).
- **Decision:** `onOpenTopicBranch(topic, parentId, attachments)` — the branch's first question is a
  question like any other. The composer clears the chips exactly as on a normal send; if the branch
  cannot be opened, `App` rethrows and the composer puts the chips back.
- **Rejected:** keeping the attachments in the composer for the *next* question (silent loss of
  context; the user cannot tell which message the image belongs to).
- **Open edge cases:** `/btw` and `/note` still ignore attachments (the chip stays; an aside has no
  file route). `/branch` with an image but no topic does nothing, as before.
- **Tests:** `ChatArea.test.tsx` (paste + `/branch`, failure restores the chip), `BranchCommand.test.tsx`
  (third argument `[]`); `design/pw-paste-branch.mjs` against the built app: multipart with the file to
  the child chat, image above the bubble.
