/**
 * tests/e2e/ollama-autostart-edges.spec.ts
 *
 * The edges of ADR-0014 (Syflo starts Ollama itself), each against the real
 * machine: a real Ollama binary, a real port, a real backend started by the
 * spec on :3011 with a throwaway data dir. Every test begins with NO Ollama
 * on :11434 and ends that way.
 *
 *   A. A daemon the user runs is left alone — found, used, never stopped.
 *   B. Ollama is not installed — the backend comes up at once, the library
 *      shows the install door and the hint that names what Syflo would do.
 *   C. A stranger holds :11434 — Syflo tries, gives up, stays up, and leaves
 *      no second daemon behind.
 *   D. The launcher dies without a goodbye (stdin pipe closes) — the backend
 *      ends and takes its daemon with it.
 *   E. Watch mode (SYFLO_KEEP_OLLAMA=1) — a restart keeps the daemon; the next
 *      backend adopts nothing and leaves it, as it would any foreign daemon.
 */

import { test, expect } from '@playwright/test';
import { spawn, spawnSync, type ChildProcess } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const PORT = 3011;
const BACKEND = `http://localhost:${PORT}`;
const OLLAMA = 'http://localhost:11434';
const REPO = path.resolve(__dirname, '..', '..');

// The backend's own modules, for seeding the throwaway database and for the
// same binary lookup the backend uses.
/* eslint-disable @typescript-eslint/no-require-imports */
const { createDb } = require(path.join(REPO, 'backend', 'database'));
const { setSetting } = require(path.join(REPO, 'backend', 'llm'));
const { findOllamaBinary } = require(path.join(REPO, 'backend', 'ollama-daemon'));
/* eslint-enable @typescript-eslint/no-require-imports */

async function up(url: string): Promise<boolean> {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(1000) });
    return r.ok;
  } catch {
    return false;
  }
}

// A data dir whose settings already point at a local model.
function seededDataDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'syflo-edge-'));
  const db = createDb(path.join(dir, 'syflo.db'));
  setSetting(db, 'llm_provider', 'ollama');
  db.close();
  return dir;
}

type Backend = { proc: ChildProcess; log: string[]; waitForLine: (re: RegExp, ms: number) => Promise<string>; exited: Promise<number | null> };

function startBackend(dataDir: string, extraEnv: Record<string, string | undefined> = {}): Backend {
  const proc = spawn(process.execPath, [path.join(REPO, 'backend', 'server.js')], {
    cwd: path.join(REPO, 'backend'),
    env: {
      ...process.env,
      PORT: String(PORT),
      SYFLO_DATA_DIR: dataDir,
      SYFLO_FRONTEND_DIR: path.join(REPO, 'frontend', 'dist'),
      SYFLO_EXIT_ON_STDIN_END: '1',
      ...extraEnv,
    },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const log: string[] = [];
  const waiters: Array<{ re: RegExp; resolve: (line: string) => void }> = [];
  const onChunk = (chunk: Buffer) => {
    for (const line of chunk.toString().split('\n')) {
      if (!line) continue;
      log.push(line);
      for (const w of [...waiters]) {
        if (w.re.test(line)) {
          waiters.splice(waiters.indexOf(w), 1);
          w.resolve(line);
        }
      }
    }
  };
  proc.stdout!.on('data', onChunk);
  proc.stderr!.on('data', onChunk);
  const waitForLine = (re: RegExp, ms: number) =>
    new Promise<string>((resolve, reject) => {
      const hit = log.find((l) => re.test(l));
      if (hit) return resolve(hit);
      const timer = setTimeout(() => reject(new Error(`no log line matching ${re} within ${ms} ms:\n${log.join('\n')}`)), ms);
      waiters.push({ re, resolve: (line) => { clearTimeout(timer); resolve(line); } });
    });
  const exited = new Promise<number | null>((resolve) => proc.once('exit', (code) => resolve(code)));
  return { proc, log, waitForLine, exited };
}

async function stopBackend(b: Backend, how: 'stdin' | 'SIGTERM' = 'SIGTERM'): Promise<number | null> {
  if (b.proc.exitCode !== null) return b.proc.exitCode;
  if (how === 'stdin') b.proc.stdin!.end();
  else b.proc.kill('SIGTERM');
  return b.exited;
}

const binary = findOllamaBinary({ homedir: os.homedir(), exists: fs.existsSync });

// The daemon's exact command line. A loose `ollama serve` would also match
// whatever shell carries this file's text in its arguments — it killed the
// first run of this spec (2026-11-10).
const DAEMON_PATTERN = `^${binary} serve$`;

// Last resort between tests: nothing must leak into the next one.
function killStrayOllama() {
  if (process.platform === 'win32' || !binary) return;
  spawnSync('pkill', ['-f', DAEMON_PATTERN], { stdio: 'ignore' });
}

function ollamaServeProcesses(): number {
  if (process.platform === 'win32' || !binary) return -1;
  const r = spawnSync('pgrep', ['-fc', DAEMON_PATTERN], { encoding: 'utf8' });
  return Number((r.stdout || '0').trim()) || 0;
}

test.beforeEach(async () => {
  test.skip(await up(`${OLLAMA}/api/version`), 'Ollama is already running — these specs prove what Syflo does when it is not.');
  test.skip(await up(`${BACKEND}/api/chats`), `something already answers on :${PORT}.`);
});

test.afterEach(async () => {
  killStrayOllama();
  await expect.poll(() => up(`${OLLAMA}/api/version`), { timeout: 10_000 }).toBe(false);
});

test('A. a daemon the user runs is used and never stopped', async ({ request }) => {
  test.skip(!binary, 'no Ollama binary on this machine');
  const mine = spawn(binary!, ['serve'], { stdio: 'ignore' });
  const dataDir = seededDataDir();
  let backend: Backend | null = null;
  try {
    await expect.poll(() => up(`${OLLAMA}/api/version`), { timeout: 15_000 }).toBe(true);
    backend = startBackend(dataDir);
    await expect.poll(() => up(`${BACKEND}/api/chats`), { timeout: 30_000 }).toBe(true);
    expect(backend.log.join('\n')).not.toMatch(/Started Ollama/);
    expect(ollamaServeProcesses()).toBe(1);
    const rec = await (await request.get(`${BACKEND}/api/system/recommendation`)).json();
    expect(rec.ollamaReachable).toBe(true);

    await stopBackend(backend, 'stdin');
    backend = null;
    // Still up: Syflo stops only what it started.
    await new Promise((r) => setTimeout(r, 1500));
    expect(await up(`${OLLAMA}/api/version`)).toBe(true);
    expect(mine.exitCode).toBeNull();
  } finally {
    if (backend) await stopBackend(backend);
    mine.kill();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('B. Ollama is not installed — the backend is up at once and the library says what Syflo would do', async ({ page, request }) => {
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'syflo-nohome-'));
  const dataDir = seededDataDir();
  let backend: Backend | null = null;
  try {
    // No binary on this PATH and none under this HOME: the lookup finds nothing.
    backend = startBackend(dataDir, { PATH: '/usr/bin:/bin', HOME: fakeHome });
    const started = Date.now();
    await backend.waitForLine(/\[ollama\] Ollama is not installed/, 15_000);
    await expect.poll(() => up(`${BACKEND}/api/chats`), { timeout: 15_000 }).toBe(true);
    expect(Date.now() - started).toBeLessThan(8_000); // no 10 s wait for a daemon that cannot exist
    expect(await up(`${OLLAMA}/api/version`)).toBe(false);
    const rec = await (await request.get(`${BACKEND}/api/system/recommendation`)).json();
    expect(rec.ollamaReachable).toBe(false);

    await page.goto(`${BACKEND}/`);
    await page.getByRole('button', { name: 'Open settings' }).first().click();
    await page.locator('nav button').filter({ hasText: /^Model$/ }).click();
    await page.getByTestId('provider-card-ollama').click();
    await expect(page.getByTestId('hardware-line')).toBeVisible();
    await expect(page.getByTestId('install-ollama')).toBeVisible();
    const hint = page.getByTestId('ollama-unreachable');
    await expect(hint).toBeVisible();
    await expect(hint).toContainText('Syflo starts it by itself');
  } finally {
    if (backend) await stopBackend(backend);
    fs.rmSync(dataDir, { recursive: true, force: true });
    fs.rmSync(fakeHome, { recursive: true, force: true });
  }
});

test('C. a stranger holds :11434 — Syflo tries, gives up, stays up, leaves nothing behind', async ({ request }) => {
  test.skip(!binary, 'no Ollama binary on this machine');
  test.skip(process.platform === 'win32', 'uses python3 -m http.server');
  const stranger = spawn('python3', ['-m', 'http.server', '11434', '--bind', '127.0.0.1'], { cwd: os.tmpdir(), stdio: 'ignore' });
  const dataDir = seededDataDir();
  let backend: Backend | null = null;
  try {
    await expect.poll(async () => {
      try { return (await fetch(`${OLLAMA}/api/version`)).status; } catch { return 0; }
    }, { timeout: 10_000 }).toBe(404);
    backend = startBackend(dataDir);
    // Ollama cannot bind, exits; Syflo reports it and opens its own port anyway.
    await backend.waitForLine(/\[ollama\] Started Ollama .* but it did not answer/, 20_000);
    await expect.poll(() => up(`${BACKEND}/api/chats`), { timeout: 15_000 }).toBe(true);
    const rec = await (await request.get(`${BACKEND}/api/system/recommendation`)).json();
    expect(rec.ollamaReachable).toBe(false);
    expect(ollamaServeProcesses()).toBe(0);
    const code = await stopBackend(backend, 'stdin');
    backend = null;
    expect(code).toBe(0);
  } finally {
    if (backend) await stopBackend(backend);
    stranger.kill();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('D. the launcher dies without a goodbye — the backend ends and takes its daemon with it', async () => {
  test.skip(!binary, 'no Ollama binary on this machine');
  const dataDir = seededDataDir();
  let backend: Backend | null = null;
  try {
    backend = startBackend(dataDir);
    await backend.waitForLine(/\[ollama\] Started Ollama/, 30_000);
    await expect.poll(() => up(`${BACKEND}/api/chats`), { timeout: 30_000 }).toBe(true);
    expect(ollamaServeProcesses()).toBe(1);
    // No signal, no request: the pipe simply closes, as it does when the
    // launcher process is gone.
    const code = await stopBackend(backend, 'stdin');
    backend = null;
    expect(code).toBe(0);
    await expect.poll(() => up(`${OLLAMA}/api/version`), { timeout: 15_000 }).toBe(false);
    await expect.poll(ollamaServeProcesses, { timeout: 15_000 }).toBe(0);
  } finally {
    if (backend) await stopBackend(backend);
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('E. watch mode keeps the daemon across a restart; the next backend treats it as foreign', async () => {
  test.skip(!binary, 'no Ollama binary on this machine');
  const dataDir = seededDataDir();
  let backend: Backend | null = null;
  try {
    backend = startBackend(dataDir, { SYFLO_KEEP_OLLAMA: '1' });
    await backend.waitForLine(/\[ollama\] Started Ollama/, 30_000);
    await expect.poll(() => up(`${BACKEND}/api/chats`), { timeout: 30_000 }).toBe(true);
    await stopBackend(backend, 'SIGTERM'); // what `node --watch` sends on a save
    backend = null;
    await new Promise((r) => setTimeout(r, 1500));
    expect(await up(`${OLLAMA}/api/version`)).toBe(true);

    backend = startBackend(dataDir); // the restarted process, no keep flag
    await expect.poll(() => up(`${BACKEND}/api/chats`), { timeout: 30_000 }).toBe(true);
    expect(backend.log.join('\n')).not.toMatch(/Started Ollama/);
    expect(ollamaServeProcesses()).toBe(1); // found, not duplicated
    await stopBackend(backend, 'stdin');
    backend = null;
    // Foreign to this process: left running (afterEach cleans it up).
    await new Promise((r) => setTimeout(r, 1500));
    expect(await up(`${OLLAMA}/api/version`)).toBe(true);
  } finally {
    if (backend) await stopBackend(backend);
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
