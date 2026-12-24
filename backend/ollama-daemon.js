/**
 * ollama-daemon.js — Syflo starts Ollama itself when a local model is chosen
 * (ADR-0014, 2026-11-10).
 *
 * Until now Syflo only ASKED whether something answers on localhost:11434 and
 * showed "start it yourself" when nothing did. That assumed the official
 * Ollama install, whose menu-bar app (macOS, Windows) or systemd unit (Linux
 * installer) runs at login. A user-level install without a service — Ollama
 * unpacked into ~/.local/ollama, no PATH entry — fell through: the question
 * in the composer failed with "Connection error" (seen 2026-11-10).
 *
 * Rules, each one a decision from the grill of 2026-11-10:
 *   - Start only when the CHOSEN provider is `ollama`. A cloud-only user never
 *     pays Ollama's memory for a daemon they do not use (the one real
 *     downside named in the grill).
 *   - Check the port first, spawn only when nothing answers: a daemon the user
 *     (or another app) already runs is never touched, never duplicated.
 *   - Stop on exit ONLY what Syflo itself started. A daemon found running
 *     stays running.
 *   - Find the binary on the PATH first, then at the places the installers
 *     use per platform. Nothing found → the old hint stays; Syflo never
 *     installs anything.
 *   - Silent (variant A): no card, no toast. The log line is for the terminal.
 *
 * Everything that touches the machine — fs, spawn, fetch, env — is injected,
 * so the tests never look for or start a real daemon.
 */

const path = require('path');

const OLLAMA_URL = 'http://localhost:11434';

// Where the installers put the binary, after the PATH. Order = likelihood.
function knownLocations({ platform, env, homedir }) {
  if (platform === 'darwin') {
    return [
      '/usr/local/bin/ollama', // the .app's symlink and the Homebrew Intel path
      '/opt/homebrew/bin/ollama',
      '/Applications/Ollama.app/Contents/Resources/ollama',
      path.join(homedir, 'Applications', 'Ollama.app', 'Contents', 'Resources', 'ollama'),
    ];
  }
  if (platform === 'win32') {
    const local = env.LOCALAPPDATA || path.join(homedir, 'AppData', 'Local');
    const programs = env.ProgramFiles || 'C:\\Program Files';
    return [
      path.join(local, 'Programs', 'Ollama', 'ollama.exe'),
      path.join(programs, 'Ollama', 'ollama.exe'),
    ];
  }
  return [
    '/usr/local/bin/ollama', // the official install.sh
    '/usr/bin/ollama',
    path.join(homedir, '.local', 'ollama', 'bin', 'ollama'), // unpacked tarball
    path.join(homedir, '.local', 'bin', 'ollama'),
  ];
}

// The full path of the Ollama binary, or null. PATH first (an install the
// user can run as `ollama` is the one they mean), then the known places.
function findOllamaBinary({ platform = process.platform, env = process.env, homedir, exists } = {}) {
  const exe = platform === 'win32' ? 'ollama.exe' : 'ollama';
  const pathSep = platform === 'win32' ? ';' : ':';
  const dirs = (env.PATH || env.Path || '').split(pathSep).filter(Boolean);
  for (const dir of dirs) {
    const candidate = path.join(dir, exe);
    if (exists(candidate)) return candidate;
  }
  for (const candidate of knownLocations({ platform, env, homedir })) {
    if (exists(candidate)) return candidate;
  }
  return null;
}

/**
 * createOllamaDaemon(deps) → { ensure, stop, startedByUs }
 *
 * deps:
 *   fetch       — probes /api/version
 *   spawn       — child_process.spawn or a fake
 *   spawnSync   — child_process.spawnSync or a fake (Windows stop only)
 *   platform    — process.platform or a fake
 *   findBinary  — () => path | null
 *   env         — the environment the daemon inherits
 *   log         — (line) => void
 *   logFd       — an open file descriptor for the daemon's stdout/stderr, or
 *                 'ignore'; the daemon's own chatter must not land on Syflo's
 *                 terminal
 *   waitMs, intervalMs — how long ensure() waits for the port after spawning
 */
function createOllamaDaemon({
  fetch,
  spawn,
  spawnSync = () => {},
  platform = process.platform,
  findBinary,
  env = {},
  log = () => {},
  logFd = 'ignore',
  waitMs = 15000,
  intervalMs = 250,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
}) {
  let child = null;
  let pending = null;

  async function reachable() {
    try {
      const r = await fetch(`${OLLAMA_URL}/api/version`);
      return Boolean(r && r.ok);
    } catch {
      return false;
    }
  }

  async function attempt() {
    if (await reachable()) return 'running';
    const binary = findBinary();
    if (!binary) {
      log('Ollama is not installed — local models stay unavailable until it is.');
      return 'not-installed';
    }
    // Flash attention and an unlimited keep-alive are what syflo-dev used
    // since 2026-10-31: the one model Syflo talks to stays loaded for the
    // session instead of paying the prefill again after five idle minutes.
    // The user's own values win when set.
    child = spawn(binary, ['serve'], {
      env: { OLLAMA_FLASH_ATTENTION: '1', OLLAMA_KEEP_ALIVE: '-1', ...env },
      stdio: ['ignore', logFd, logFd],
      windowsHide: true,
    });
    // A binary that cannot be executed (EACCES, a stale symlink) reports
    // 'error' and NEVER 'exit' — measured on Node 22, 2026-11-10 — so both
    // events must clear the handle, or the wait below would run its full
    // course and stop() would later signal a process that never existed.
    child.on('error', (err) => {
      log(`Could not start Ollama (${err.message}).`);
      child = null;
    });
    child.on('exit', () => {
      child = null;
    });
    const deadline = Date.now() + waitMs;
    while (Date.now() < deadline) {
      if (child === null) break; // died right away (port taken, bad binary)
      if (await reachable()) {
        log(`Started Ollama (${binary}).`);
        return 'started';
      }
      await sleep(intervalMs);
    }
    if (child !== null) {
      // Alive but silent: nothing to keep. A daemon that did not bind within
      // the wait would hold the GPU for a session that cannot use it.
      stop();
    }
    log(`Started Ollama (${binary}) but it did not answer on localhost:11434.`);
    return 'failed';
  }

  // Resolves to 'running' (was already up), 'started' (we spawned it and it
  // answers), 'not-installed' (no binary) or 'failed' (spawned, no answer,
  // or anything threw). Never rejects: the startup path does not await a
  // result and an unhandled rejection would take the backend down with it.
  // Concurrent calls share one attempt — a settings PUT during startup must
  // not launch a second daemon.
  function ensure() {
    if (pending) return pending;
    pending = attempt()
      .catch((err) => {
        log(`Could not start Ollama (${err.message}).`);
        child = null;
        return 'failed';
      })
      .finally(() => {
        pending = null;
      });
    return pending;
  }

  // Ends the daemon Syflo started; one it found running is left alone.
  function stop() {
    if (child && !child.killed) {
      try {
        if (platform === 'win32') {
          // TerminateProcess reaches only the one process. Ollama's model
          // runner is a child of the daemon and would stay behind holding the
          // GPU memory, so the whole tree goes (/T), forcibly (/F).
          spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
        } else {
          child.kill();
        }
      } catch {
        /* already gone */
      }
    }
    child = null;
  }

  return { ensure, stop, startedByUs: () => child !== null };
}

module.exports = { findOllamaBinary, createOllamaDaemon, knownLocations, OLLAMA_URL };
