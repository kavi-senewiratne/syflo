/**
 * tests/e2e/ollama-autostart.spec.ts
 *
 * Syflo starts Ollama itself when a local model is chosen (ADR-0014,
 * 2026-11-10). Unlike local-library.spec.ts this spec must NOT find Ollama
 * running — it proves that Syflo brings it up, so it starts its own backend
 * (port 3011, a throwaway data dir, the built frontend same-origin) and reads
 * that backend's log. A real Ollama binary and one installed model are
 * needed; nothing is mocked.
 *
 *   1. Cloud default: the backend comes up, Ollama stays down (a cloud-only
 *      user never pays for the daemon).
 *   2. The provider switches to `ollama` → Ollama is started right then.
 *   3. The backend ends → the daemon it started ends with it.
 *   4. Next start with a local model chosen → Ollama is up before the UI
 *      needs it; the library shows models, not the "start it" hint.
 *   5. A real question gets a real answer — the exact "Connection error" of
 *      2026-11-10, now gone.
 *   6. Teardown: the backend ends, Ollama with it.
 *
 * Needs: no Ollama on :11434, nothing on :3011, frontend/dist built.
 */

import { test, expect, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const PORT = 3011;
const BACKEND = `http://localhost:${PORT}`;
const OLLAMA = 'http://localhost:11434';
const REPO = path.resolve(__dirname, '..', '..');

async function up(url: string): Promise<boolean> {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(1000) });
    return r.ok;
  } catch {
    return false;
  }
}

type Backend = { proc: ChildProcess; log: string[]; waitForLine: (re: RegExp, ms: number) => Promise<string> };

function startBackend(dataDir: string): Backend {
  const proc = spawn(process.execPath, [path.join(REPO, 'backend', 'server.js')], {
    cwd: path.join(REPO, 'backend'),
    env: {
      ...process.env,
      PORT: String(PORT),
      SYFLO_DATA_DIR: dataDir,
      SYFLO_FRONTEND_DIR: path.join(REPO, 'frontend', 'dist'),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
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
  return { proc, log, waitForLine };
}

function stopBackend(b: Backend): Promise<void> {
  return new Promise((resolve) => {
    if (b.proc.exitCode !== null) return resolve();
    b.proc.once('exit', () => resolve());
    b.proc.kill('SIGTERM');
  });
}

async function openOllamaLibrary(page: Page) {
  await page.getByRole('button', { name: 'Open settings' }).first().click();
  await page.locator('nav button').filter({ hasText: /^Model$/ }).click();
  await page.getByTestId('provider-card-ollama').click();
  await expect(page.getByTestId('hardware-line')).toBeVisible();
}

test('Syflo starts Ollama when a local model is chosen, and stops what it started', async ({ page, request }) => {
  test.skip(await up(`${OLLAMA}/api/version`), 'Ollama is already running — this spec proves Syflo starts it. Stop it first.');
  test.skip(await up(`${BACKEND}/api/chats`), `something already answers on :${PORT}.`);
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'syflo-autostart-'));
  let backend: Backend | null = null;

  try {
    // 1. Cloud default: no daemon for a user who does not use it.
    backend = startBackend(dataDir);
    await expect.poll(() => up(`${BACKEND}/api/chats`), { timeout: 30_000 }).toBe(true);
    await new Promise((r) => setTimeout(r, 2000));
    expect(await up(`${OLLAMA}/api/version`)).toBe(false);
    expect(backend.log.join('\n')).not.toMatch(/Started Ollama/);

    // 2. Switching to a local model is the moment Ollama is needed.
    const put = await request.put(`${BACKEND}/api/settings`, { data: { llm_provider: 'ollama' } });
    expect(put.ok()).toBe(true);
    await backend.waitForLine(/\[ollama\] Started Ollama \(.+\)\.$/, 30_000);
    await expect.poll(() => up(`${OLLAMA}/api/version`), { timeout: 10_000 }).toBe(true);
    const tags = await (await request.get(`${OLLAMA}/api/tags`)).json();
    const names: string[] = tags.models.map((m: { name: string }) => m.name);
    const model = names.includes('gemma4:12b') ? 'gemma4:12b' : names[0];
    expect(model, 'at least one model must be installed in Ollama').toBeTruthy();
    await request.put(`${BACKEND}/api/settings`, { data: { ollama_model: model } });

    // 3. The backend ends → the daemon it started ends too.
    await stopBackend(backend);
    backend = null;
    await expect.poll(() => up(`${OLLAMA}/api/version`), { timeout: 15_000 }).toBe(false);

    // 4. Next start with a local model chosen: up before the UI asks.
    backend = startBackend(dataDir);
    await backend.waitForLine(/\[ollama\] Started Ollama/, 30_000);
    await expect.poll(() => up(`${BACKEND}/api/chats`), { timeout: 30_000 }).toBe(true);
    await expect.poll(async () => (await (await request.get(`${BACKEND}/api/system/recommendation`)).json()).ollamaReachable, { timeout: 15_000 }).toBe(true);

    await page.goto(`${BACKEND}/`);
    await openOllamaLibrary(page);
    await expect(page.getByTestId(`library-row-${model}`)).toBeVisible();
    await expect(page.getByTestId('ollama-unreachable')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('hardware-line')).toBeHidden();

    // 5. The real thing: a question answered locally, no "Connection error".
    await page.getByRole('button', { name: 'New Chat' }).first().click();
    const composer = page.getByTestId('chat-textarea');
    await composer.click();
    await composer.fill('Reply with exactly one short sentence: what is 2 + 2?');
    await composer.press('Enter');
    const rows = page.locator('[data-testid^="message-row-"]');
    await expect(rows).toHaveCount(2, { timeout: 3 * 60 * 1000 });
    const answerRow = rows.nth(1);
    await expect(answerRow).toContainText(/4|four/i, { timeout: 3 * 60 * 1000 });
    await expect(answerRow).not.toContainText(/\*Failed\*|\*Interrupted\*|Connection error/);

    // 6. Teardown: Syflo takes its daemon with it.
    await stopBackend(backend);
    backend = null;
    await expect.poll(() => up(`${OLLAMA}/api/version`), { timeout: 15_000 }).toBe(false);
  } finally {
    if (backend) await stopBackend(backend);
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
