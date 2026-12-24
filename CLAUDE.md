# Syflo — repo conventions

## Language

- **All code — backend and frontend — is written in English**: comments,
  identifiers, commit messages, error messages, log lines (user request
  2026-07-25). German appears only as UI copy in the DE half of
  `frontend/src/strings.ts`.
- User-facing strings live in `frontend/src/strings.ts` with EN and DE
  kept exactly parallel; German copy must be orthographically correct
  (ä/ö/ü/ß). No emojis anywhere — Lucide icons only.

## Domain language & decisions

- `CONTEXT.md` is the glossary — use its terms in code and tests.
- `docs/adr/` records the decisions; ADR-0008 governs the provider
  layer (cloud under user-owned keys, local as private fallback).
- UI work follows the approved mockups in `design/mockup-*.html` (local
  working material, gitignored — `docs/STYLE.md` is the written UI source
  of truth in the repo); new UI must use only standard theme tokens so all
  five themes work.
- **Every visual element must adapt to the active theme** (user rule
  2026-07-26): color ONLY via the standard token families the
  `:root[data-theme]` blocks in `frontend/src/index.css` remap — accents
  via `blue-*`, neutrals via `gray-*`. Never hardcode brand or literal
  colors (`red-*`, hex values) for decoration; `red-*` is reserved for
  errors/destructive actions, which deliberately look alike in all themes.
  Before finishing UI work, check the change in all five themes.
  (Sole exception: the per-theme logo variants in `Logo.tsx` — their
  colors are fixed brand constants of each theme's logo, documented there.)

## Source parity

- **A feature built for the PDF source applies to the HTML source too — in
  the same change** (user rule 2026-12-02, after the jump thread and the glow
  reached HTML six days late and the page had its own flat flash meanwhile).
  PdfView, HtmlPane and VideoPane are three doors to one reading experience:
  a jump, a mark, a glow, a popup or a keyboard gesture is one feature with
  three surfaces, never a PDF feature that HTML "gets later". The HTML page
  lives in a cross-origin iframe, so the bridge (`backend/bridge/`) is where a
  measurement or gesture gets its page-side half; `docs/STYLE.md` §7 and
  `backend/bridge/PROTOCOL.md` show the pattern (jump-to-anchor / anchor-in-view).
  Before calling a source feature done: tried in the PDF AND in an HTML page.

## Testing

- Backend: `cd backend && npm test` (Jest; the script sets NODE_OPTIONS).
- Frontend: `cd frontend && npm test` (vitest) plus typecheck.
- Run the affected suite after every feature before calling it done.
- **Every frontend feature is verified in the RUNNING app, never on green
  tests alone** (user rule 2026-08-02). Drive it in a real browser —
  Playwright, or the Chrome DevTools MCP when the Playwright browser is
  already in use: open the app, perform the actual gesture (select the text,
  click the button), then read the result back from the UI *and* from the
  database. State what was clicked and what came out; "the tests pass" is not
  a verification.
  Green tests routinely pass over what the real app trips on — that day
  alone: a backend still running the old code, an exhausted provider quota
  (429), a request that hung for minutes because no timeout was set, and a
  weaker fallback model echoing the prompt's own example back as the answer.
- **NEVER import a YouTube transcript more than once per verification run**
  (user rule 2026-08-29). YouTube throttles caption requests per IP: a burst
  of imports while debugging on 2026-08-28 earned an HTTP 429 "Sorry…" page,
  and from then on NO video could be loaded at all — the block outlasts the
  session and no code change can work around it. Therefore, when working on
  the transcript, the Video overview or the chapters:
  - Import ONE video, then work from the transcript already in the database
    (`videos` table) or from a fixture. Re-open the existing chat instead of
    importing the same video again.
  - Never loop, never "just try it once more", never let a test suite hit the
    live endpoint — `fetchTranscript` takes an injected `innertube` client
    precisely so tests never go out to the network.
  - A `captions-rate-limited` error means STOP for the day, not retry:
    `backend/youtube.js` deliberately leaves its retry loop on 429/403
    because retrying into a throttle deepens it.
  None of it was visible to a mock.

## Shipping to Electron

**Electron is how the app is actually used** (user rule 2026-08-02), so a
change that only lives in `backend/` or `frontend/` is not yet in the app the
user opens. The desktop build runs a MIRROR: `electron/resources/backend/`
(loaded by `main.js` via a bundled Node binary) and `frontend/dist/`. Nothing
in the running desktop app resolves back to the source folders.

After any backend change, refresh the mirror:

```bash
bash scripts/sync-electron-resources.sh
```

- That script is the single source of truth — `rsync -a --delete` from
  `backend/`, plus a copy of the system `node` binary (better-sqlite3 is a
  native module built against the system Node ABI). `electron/resources/` is
  gitignored and fully generated: NEVER hand-edit a file inside it, the next
  sync deletes the edit.
- `electron/package.json`'s `build` / `build:dir` scripts call the sync and
  the frontend build themselves, so a full `npm run build` is always
  consistent. A bare `npm run dev` in `electron/` is NOT — it serves whatever
  the mirror last received.
- A new backend dependency is installed in `backend/` as usual; the sync
  mirrors `node_modules` along with the code.
- Left unsynced, the mirror rots silently: on 2026-08-02 it was missing
  `title.js`, `routes/feedback.js`, the `parent_word_display` migration and
  the loopback/CORS security fix — the desktop app was running backend code
  from weeks earlier while the browser dev server was current.

## Gotchas

- Ollama is the only provider with warm-up/KV-cache machinery; keep it
  gated behind `provider === 'ollama'` and never add complexity to the
  local path.
- `backend/registry.json` is the model/price registry (remote-refreshed);
  update it there, not in code.
