# 14. Syflo starts Ollama itself when a local model is chosen

Status: accepted (2026-11-10). Amends the fact recorded in ADR-0008 ("the npm
install never starts Ollama") — it does now, under the rules below.

## Context

Syflo only ever *asked* whether something answers on `localhost:11434` and
showed "Ollama isn't reachable — start it" when nothing did. That was never a
decision, only an assumption: the official Ollama install runs at login (a
menu-bar app on macOS and Windows, a systemd unit from the Linux installer),
so Syflo never had to. A user-level install without a service — Ollama
unpacked into `~/.local/ollama`, not on the PATH — fell through the gap: with
`llm_provider = ollama` the first question failed with a bare "Connection
error" (2026-11-10, npm 0.1.5 on Linux). The dev launcher `syflo-dev` had
patched exactly this since 2026-10-31, for the dev version only.

Grill of 2026-11-10, variant A (silent start) chosen over B (start + toast)
and C (a "Start Ollama" button on the hint).

## Decisions

1. **Start only for a local model.** The daemon is started when the chosen
   provider is `ollama`: at backend start, and the moment the provider
   switches to `ollama` (settings PUT). A cloud-only user never pays Ollama's
   memory for a daemon they do not use — the one real downside named in the
   grill.
2. **Port first, spawn second.** A daemon that already answers — the user's
   own, another app's, the menu-bar app — is used and never duplicated.
3. **Stop only what Syflo started.** On exit the backend ends the daemon it
   spawned; one it found running is left alone. `SYFLO_KEEP_OLLAMA=1` (and
   Node's own watch-mode marker, so `npm run dev` just works) keeps even the
   spawned daemon across a `node --watch` restart — the next process finds it
   running and treats it as foreign.
4. **Find, never install.** PATH first, then the installers' places per
   platform (`backend/ollama-daemon.js` `knownLocations`). Nothing found → the
   library's "Install Ollama" door and a hint that says Syflo would start it.
5. **The port opens when the daemon answers.** With a local model chosen the
   backend listens only after `ensure()` settles (10 s budget), so the
   launcher's "backend is up" also means "Ollama is up" and the first question
   never races a daemon still binding. Not installed → no wait.
6. **Shutdown is a request, not a kill.** Launchers (`bin/syflo.js`,
   `electron/main.js`) hold a pipe to the backend's stdin and close it to ask
   for a shutdown (`SYFLO_EXIT_ON_STDIN_END=1`); the kill is a 3 s fallback.
   A kill runs no handler on Windows, and the pipe also closes when the
   launcher dies without saying goodbye (SIGKILL, crash) — measured on Linux
   for both SIGINT and SIGKILL of the launcher: daemon gone, port free.
7. **Windows ends the tree.** Ollama's model runner is a child of the daemon;
   `TerminateProcess` reaches one process, so the stop is `taskkill /T /F`.
8. **Silent, logged.** No card, no toast. One `[ollama] …` line on the
   backend's terminal; the daemon's own output goes to `ollama.log` beside the
   database, one session per file.

## Consequences

- The dev launcher's Ollama block is now redundant for the backend; it stays
  harmless (decision 2) and still owns the Ollama it starts.
- `OLLAMA_FLASH_ATTENTION=1` and `OLLAMA_KEEP_ALIVE=-1` are set for a daemon
  Syflo starts (what `syflo-dev` used since 2026-10-31); the user's own values
  win. A foreign daemon keeps its owner's configuration.
- A backend killed with SIGKILL (not its launcher) still orphans the daemon;
  the next start finds it running and uses it. Accepted: rare, and a pid file
  would need a cross-platform "is this still our Ollama?" check to be safe.
- Switching from a local model to a cloud provider mid-session leaves the
  daemon running until exit; the user may switch back.

## Verification

- `backend/tests/ollama-daemon.test.js` — lookup per platform, start/stop
  rules, the error-without-exit case, the win32 tree kill, concurrency.
- `tests/e2e/ollama-autostart.spec.ts` — the real thing on this machine:
  cloud default starts nothing, the switch starts it, exit stops it, the next
  start brings it up before the UI, a real local answer.
- `tests/e2e/ollama-autostart-edges.spec.ts` — foreign daemon left alone, not
  installed, a stranger on :11434, launcher gone, watch mode.
