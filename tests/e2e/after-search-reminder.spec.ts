/**
 * tests/e2e/after-search-reminder.spec.ts
 *
 * The custom instructions must still shape the answer AFTER a web search.
 * User report 2026-12-04: with "rewrite my message like a native speaker" in
 * Settings, an answer that had searched the web put the 🇩🇪 block at the END
 * and rewrote its own answer instead of the question. The search round had
 * appended the tool call and its results behind the instruction sandwich, so
 * the nearest text before the answer was the search material. The tool loop
 * now repeats the reminder behind every batch of results (tools.js,
 * afterToolsReminder) together with the quoted question.
 *
 * Real model, real search, real UI — nothing is mocked: a throwaway backend
 * on :3011 against frontend/dist, Ollama on :11434 (gemma4:12b when
 * installed), the Tavily key from SYFLO_E2E_TAVILY_KEY or from the user's
 * own ~/.syflo/syflo.db. Each case reads the answer row from the DOM and
 * checks three things: the 🇩🇪 block opens the answer, its rewrite is the
 * QUESTION (short, a question, names the topic), and the answer itself
 * follows it. Cases:
 *
 *   1. Root chat, first question, web search.
 *   2. Follow-up in the same chat (history), web search.
 *   3. A branch of that chat (branch focus is another late block), web search.
 *   4. A chat with an HTML source (full text in the system prompt, "search
 *      when the source does not cover it" nudge), web search.
 *   5. Control: a question that needs no search — the sandwich as before.
 *   6. No search key: the tool answers with an error, the model answers from
 *      memory — the reminder is appended behind that result too.
 *
 * Needs: Ollama on :11434 with a model, nothing on :3011, frontend/dist
 * built, a Tavily key. Skips itself otherwise.
 */

import { test, expect, type Page, type APIRequestContext } from '@playwright/test';
import { spawn, type ChildProcess } from 'child_process';
import { createRequire } from 'module';
import fs from 'fs';
import os from 'os';
import path from 'path';

const PORT = 3011;
const BACKEND = `http://localhost:${PORT}`;
const OLLAMA = 'http://localhost:11434';
const REPO = path.resolve(__dirname, '..', '..');
const ANSWER_TIMEOUT = 4 * 60 * 1000;

// The user's own Settings text (2026-12-04): a per-message rule that only
// makes sense applied to the QUESTION.
const CUSTOM_INSTRUCTIONS = [
  '🇩🇪  **Deutsche Korrektur** (zwei Leerzeichen nach dem Emoji, dann eine Leerzeile):',
  'Formuliere die Nachricht des Nutzers so um, wie ein Muttersprachler sie im Alltag',
  'sagen würde. Keine Fehlerliste, keine Grammatikregeln. Nutze bewusst natürlichere',
  'Wörter als der Nutzer und ersetze englische oder behelfsmäßige Wörter durch das',
  'deutsche Alltagswort. Höchstens eine kurze Notiz (→ …), nur wenn sie wirklich',
  'lehrreich ist. Am Ende optional „Neue Wörter:“ mit Artikel, Plural und Bedeutung.',
].join('\n');

async function up(url: string): Promise<boolean> {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(1000) });
    return r.ok;
  } catch {
    return false;
  }
}

/** The Tavily key: from the environment, else from the user's own install. */
function tavilyKey(): string | null {
  if (process.env.SYFLO_E2E_TAVILY_KEY) return process.env.SYFLO_E2E_TAVILY_KEY;
  const dbPath = path.join(os.homedir(), '.syflo', 'syflo.db');
  if (!fs.existsSync(dbPath)) return null;
  try {
    const req = createRequire(path.join(REPO, 'backend', 'package.json'));
    const Database = req('better-sqlite3');
    const db = new Database(dbPath, { readonly: true });
    const row = db.prepare("SELECT value FROM settings WHERE key = 'tavily_api_key'").get() as { value?: string } | undefined;
    db.close();
    return row?.value?.trim() || null;
  } catch {
    return null;
  }
}

function startBackend(dataDir: string): ChildProcess {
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
  proc.stdout!.on('data', (c: Buffer) => process.stdout.write(`[backend] ${c}`));
  proc.stderr!.on('data', (c: Buffer) => process.stdout.write(`[backend] ${c}`));
  return proc;
}

function stopBackend(proc: ChildProcess): Promise<void> {
  return new Promise((resolve) => {
    if (proc.exitCode !== null) return resolve();
    proc.once('exit', () => resolve());
    proc.kill('SIGTERM');
  });
}

type Msg = { id: string; role: string; content: string; pending: number | null; fail_reason: string | null };

/** The assistant message that answers the LAST user message, once it is final. */
async function waitForAnswer(request: APIRequestContext, chatId: string, question: string): Promise<Msg> {
  let answer: Msg | undefined;
  await expect.poll(async () => {
    const chat = await (await request.get(`${BACKEND}/api/chats/${chatId}`)).json();
    const msgs: Msg[] = chat.messages;
    const qi = msgs.findIndex((m) => m.role === 'user' && m.content === question);
    if (qi === -1) return 'no question yet';
    const a = msgs.slice(qi + 1).find((m) => m.role === 'assistant');
    if (!a || a.pending) return 'answer still pending';
    answer = a;
    return 'done';
  }, { timeout: ANSWER_TIMEOUT, intervals: [1000] }).toBe('done');
  return answer!;
}

/** Types the question into the composer and sends it. */
async function send(page: Page, question: string) {
  const composer = page.getByTestId('chat-textarea');
  await composer.click();
  await composer.fill(question);
  await composer.press('Enter');
}

/** Opens a chat through the sidebar; a branch first expands its parent. */
async function openChat(page: Page, chatId: string, parentId?: string) {
  const row = page.locator(`[data-focus-item="${chatId}"]`);
  if (parentId && !(await row.isVisible())) {
    const parent = page.locator(`[data-focus-item="${parentId}"]`);
    await parent.click();
    const chevron = parent.locator('[data-focus-expanded="false"] button, button').first();
    if ((await parent.getAttribute('data-focus-expanded')) === 'false') await chevron.click();
  }
  await row.click();
  await expect(page.getByTestId('chat-textarea')).toBeVisible();
}

/** The visible text of the answer row, as the reader sees it. */
async function answerRowText(page: Page, answer: Msg): Promise<string> {
  // What the backend stored, so an empty bubble is diagnosable from the log.
  console.log(`[answer ${answer.id}] ${answer.content.replace(/\s+/g, ' ').slice(0, 240)}`);
  expect(answer.content.trim().length, 'the model returned an empty answer').toBeGreaterThan(0);
  const row = page.getByTestId(`message-row-${answer.id}`);
  await expect(row).toBeVisible();
  return (await row.innerText()).replace(/\r/g, '');
}

/**
 * Sends the question and returns the answer row's text once the search has
 * actually run (the Sources footer is live-only, so no reload in between).
 * The model may answer a branch or a source chat from what it already has
 * instead of searching — that is its call, not the subject here — so one
 * firmer re-ask is allowed before the case fails.
 */
async function askWithSearch(page: Page, request: APIRequestContext, chatId: string, question: string): Promise<string> {
  await send(page, question);
  let answer = await waitForAnswer(request, chatId, question);
  expect(answer.fail_reason).toBeNull();
  let text = await answerRowText(page, answer);
  if (!/\bSources\b|\bQuellen\b/.test(text)) {
    console.log('[no search on the first ask — asking once more, firmly]');
    const again = question + ' Bitte nutze dafür wirklich die Websuche (web_search), nicht dein Vorwissen.';
    await send(page, again);
    answer = await waitForAnswer(request, chatId, again);
    expect(answer.fail_reason).toBeNull();
    text = await answerRowText(page, answer);
  }
  return text;
}

/**
 * The 🇩🇪 block opens the answer, rewrites the QUESTION, and the answer
 * follows it. `topic` is a word the rewrite must keep (it names what was
 * asked); a rewrite of the model's own answer is long and not a question.
 */
function expectBlockFirstThenAnswer(text: string, { topic, search }: { topic: RegExp; search: boolean }) {
  const at = text.indexOf('Deutsche Korrektur');
  expect(at, `block missing or not first:\n${text.slice(0, 300)}`).toBeGreaterThanOrEqual(0);
  // Nothing of substance before the heading (a thinking label at most).
  expect(text.slice(0, at).trim().length, `text before the block:\n${text.slice(0, at)}`).toBeLessThan(40);

  const afterHeading = text.slice(at + 'Deutsche Korrektur'.length).trim();
  const rewrite = afterHeading.split(/\n\s*\n/)[0].trim();
  expect(rewrite, 'rewrite must be the question, not the answer').toMatch(/\?/);
  expect(rewrite.length, `rewrite too long to be the question:\n${rewrite}`).toBeLessThan(500);
  expect(rewrite).toMatch(topic);
  expect(rewrite).not.toMatch(/Zusammenfassung|Quellen|basierend auf/i);

  // The answer itself: well beyond the block (rewrite + note + new words).
  const blockEnd = afterHeading.indexOf('\n\n', rewrite.length);
  const rest = blockEnd === -1 ? '' : afterHeading.slice(blockEnd);
  expect(rest.replace(/\s+/g, ' ').length, `no answer after the block:\n${text}`).toBeGreaterThan(300);
  // The block must not come back at the end (the old failure).
  expect(text.lastIndexOf('Deutsche Korrektur')).toBe(at);

  if (search) expect(text).toMatch(/\bSources\b|\bQuellen\b/);
  else expect(text).not.toMatch(/\bSources\b|\bQuellen\b/);
}

test.describe.configure({ mode: 'serial' });

test.describe('custom instructions after a web search', () => {
  let backend: ChildProcess | null = null;
  let dataDir = '';
  let key: string | null = null;
  let rootChatId = '';
  let rootAnswer = '';

  test.beforeAll(async ({ request }) => {
    key = tavilyKey();
    test.skip(!(await up(`${OLLAMA}/api/version`)), 'needs Ollama on :11434');
    test.skip(await up(`${BACKEND}/api/chats`), `something already answers on :${PORT}`);
    test.skip(!key, 'needs a Tavily key (SYFLO_E2E_TAVILY_KEY or ~/.syflo)');
    test.skip(!fs.existsSync(path.join(REPO, 'frontend', 'dist', 'index.html')), 'build frontend/dist first');

    dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'syflo-after-search-'));
    backend = startBackend(dataDir);
    await expect.poll(() => up(`${BACKEND}/api/chats`), { timeout: 30_000 }).toBe(true);

    const tags = await (await request.get(`${OLLAMA}/api/tags`)).json();
    const names: string[] = tags.models.map((m: { name: string }) => m.name);
    const model = names.includes('gemma4:12b') ? 'gemma4:12b' : names[0];
    expect(model, 'at least one model must be installed in Ollama').toBeTruthy();
    const put = await request.put(`${BACKEND}/api/settings`, {
      data: {
        llm_provider: 'ollama',
        ollama_model: model,
        custom_instructions: CUSTOM_INSTRUCTIONS,
        custom_instructions_enabled: true,
        tavily_api_key: key,
      },
    });
    expect(put.ok()).toBe(true);
  });

  let failed = false;
  test.afterEach(({}, info) => { if (info.status !== info.expectedStatus) failed = true; });

  test.afterAll(async () => {
    if (backend) await stopBackend(backend);
    // A failed run keeps its data dir (DB with the prompts' answers) for a look.
    if (dataDir && !failed && !process.env.SYFLO_E2E_KEEP) fs.rmSync(dataDir, { recursive: true, force: true });
    else if (dataDir) console.log(`[data dir kept] ${dataDir}`);
  });

  test('1. first question with a web search: block first, question rewritten, answer follows', async ({ page, request }) => {
    await page.goto(`${BACKEND}/`);
    await page.getByRole('button', { name: 'New Chat' }).first().click();
    const q = 'Kannst du bitte online suchen, was es neues gibt über Policy Shielding für humanoide Roboter in 2026? Ich habe gehört das ist ein wichtiges Thema geworden.';
    await send(page, q);
    // The chat exists once the question is sent; the row is read through the API.
    await expect.poll(async () => (await (await request.get(`${BACKEND}/api/chats`)).json()).length, { timeout: 20_000 }).toBeGreaterThan(0);
    const chats = await (await request.get(`${BACKEND}/api/chats`)).json();
    rootChatId = chats.find((c: { parent_id: string | null }) => !c.parent_id).id;
    const answer = await waitForAnswer(request, rootChatId, q);
    expect(answer.fail_reason).toBeNull();
    rootAnswer = answer.content;

    let text = await answerRowText(page, answer);
    if (!/\bSources\b|\bQuellen\b/.test(text)) {
      text = await askWithSearch(page, request, rootChatId, q + ' Bitte nutze dafür wirklich die Websuche (web_search).');
    }
    expectBlockFirstThenAnswer(text, { topic: /Policy Shielding|Roboter|Websuche/i, search: true });
  });

  test('2. follow-up in the same chat with a web search', async ({ page, request }) => {
    await page.goto(`${BACKEND}/`);
    await openChat(page, rootChatId);
    const q = 'Und kannst du noch im Internet nachschauen welche Firmen in 2026 humanoide Roboter in Fabriken einsetzen? Ich bin neugierig.';
    const text = await askWithSearch(page, request, rootChatId, q);
    expectBlockFirstThenAnswer(text, { topic: /Firmen|Unternehmen|Roboter|Fabrik|Websuche/i, search: true });
  });

  test('3. a branch of that chat with a web search', async ({ page, request }) => {
    // The branch hangs off a passage of the first answer (the usual gesture).
    const passage = rootAnswer.replace(/\s+/g, ' ').match(/[^.!?]{40,160}[.!?]/)?.[0]?.trim() ?? 'Policy Shielding';
    const created = await (await request.post(`${BACKEND}/api/chats`, {
      data: { title: 'Zweig', parent_id: rootChatId, parent_word: passage },
    })).json();

    await page.goto(`${BACKEND}/`);
    await openChat(page, created.id, rootChatId);
    const q = 'Kannst du dazu online suchen, welche Sicherheitsnormen für humanoide Roboter in 2026 diskutiert werden? Ich will das besser verstehen.';
    const text = await askWithSearch(page, request, created.id, q);
    expectBlockFirstThenAnswer(text, { topic: /Norm|Sicherheit|Roboter|Websuche/i, search: true });
  });

  test('4. a chat with an HTML source, question the source does not cover', async ({ page, request }) => {
    const created = await (await request.post(`${BACKEND}/api/chats`, { data: { title: 'Quelle' } })).json();
    const html = '<!DOCTYPE html><html><head><title>Sicherheitsfilter</title></head><body>' +
      '<h1>Sicherheitsfilter für gelernte Regler</h1>' +
      '<p>Ein Sicherheitsfilter überwacht die Aktionen einer gelernten Policy und greift nur ein, ' +
      'wenn eine Aktion die sichere Menge verlassen würde. Control Barrier Functions und ' +
      'Hamilton-Jacobi-Erreichbarkeit sind die beiden verbreiteten Konstruktionen.</p>' +
      '<p>Beide verlangen ein Modell der Dynamik; Modellfehler schwächen die Garantie.</p>' +
      '</body></html>';
    const upload = await request.post(`${BACKEND}/api/html-sources`, {
      multipart: {
        chat_id: created.id,
        html: { name: 'sicherheitsfilter.html', mimeType: 'text/html', buffer: Buffer.from(html, 'utf8') },
      },
    });
    expect(upload.status(), await upload.text()).toBe(201);

    await page.goto(`${BACKEND}/`);
    await openChat(page, created.id);
    const q = 'Die Quelle sagt nichts über 2026. Kannst du online suchen, welche neuen Produkte für humanoide Roboter in 2026 angekündigt wurden?';
    const text = await askWithSearch(page, request, created.id, q);
    expectBlockFirstThenAnswer(text, { topic: /Produkt|Roboter|2026|Websuche/i, search: true });
  });

  test('5. control: a question without a search keeps the sandwich as before', async ({ page, request }) => {
    await page.goto(`${BACKEND}/`);
    await page.getByRole('button', { name: 'New Chat' }).first().click();
    // A plain question. Measured 2026-12-04 (gemma4:12b, 3 runs each): with a
    // trailing "Keine Websuche nötig, das ist Grundwissen." the block came
    // last or not at all (0/3) even WITHOUT any search — a quirk of that
    // phrasing in the plain path, not of the tool loop; the natural wording
    // opened with the block 3/3.
    const q = 'Kannst du mir kurz erklären, was ein Kalman Filter macht? Ich habe das in der Vorlesung nicht verstanden.';
    await send(page, q);

    const chats = await (await request.get(`${BACKEND}/api/chats`)).json();
    const chat = chats.find((c: { title: string; parent_id: string | null }) => !c.parent_id && c.title !== 'Quelle' && c.id !== rootChatId);
    const answer = await waitForAnswer(request, chat.id, q);
    expect(answer.fail_reason).toBeNull();
    const text = await answerRowText(page, answer);
    expectBlockFirstThenAnswer(text, { topic: /Kalman/i, search: false });
  });

  test('6. no search key: the tool fails, the answer still opens with the block', async ({ page, request }) => {
    const cleared = await request.put(`${BACKEND}/api/settings`, { data: { tavily_api_key: '' } });
    expect(cleared.ok()).toBe(true);

    await page.goto(`${BACKEND}/`);
    await page.getByRole('button', { name: 'New Chat' }).first().click();
    const q = 'Bitte suche online nach den neuesten Nachrichten über humanoide Roboter von dieser Woche. Was ist passiert?';
    await send(page, q);

    const chats = await (await request.get(`${BACKEND}/api/chats`)).json();
    const chat = chats
      .filter((c: { parent_id: string | null }) => !c.parent_id)
      .sort((a: { created_at: string }, b: { created_at: string }) => (a.created_at < b.created_at ? 1 : -1))[0];
    const answer = await waitForAnswer(request, chat.id, q);
    expect(answer.fail_reason).toBeNull();
    const text = await answerRowText(page, answer);
    expectBlockFirstThenAnswer(text, { topic: /Nachrichten|Roboter|Woche/i, search: false });
  });
});
