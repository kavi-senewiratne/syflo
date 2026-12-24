/**
 * tests/e2e/map-subtree.spec.ts
 *
 * A chosen card on the map lights its WHOLE subtree (user, 2026-12-15:
 * "alle Kinder, Äste und Blasen"), in the running app: root → A → A1 → A11
 * plus B. Click A: A1 and A11 and the lines to them stay bright, B and its
 * line fade. Needs backend (:3001) and frontend (:5173); no model.
 */

import { test, expect } from '@playwright/test';
import { randomUUID } from 'crypto';
import { ORIGIN, cleanupTrees, openDb, prepare } from './bookmarkHelpers';

const MARKER = 'E2E-MAP-SUBTREE';

function seed() {
  const db = openDb();
  const chat = (title: string, parent: string | null, at: string) => {
    const id = randomUUID();
    db.prepare('INSERT INTO chats (id, title, parent_id, created_at) VALUES (?, ?, ?, ?)').run(id, title, parent, at);
    db.prepare('INSERT INTO messages (id, chat_id, role, content, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(randomUUID(), id, 'user', `Frage zu ${title}`, at);
    return id;
  };
  const root = chat(`${MARKER} Wurzel`, null, '2026-12-09T09:00:00.000Z');
  const a = chat(`${MARKER} A`, root, '2026-12-09T09:01:00.000Z');
  const a1 = chat(`${MARKER} A1`, a, '2026-12-09T09:02:00.000Z');
  const a11 = chat(`${MARKER} A11`, a1, '2026-12-09T09:03:00.000Z');
  const b = chat(`${MARKER} B`, root, '2026-12-09T09:04:00.000Z');
  db.close();
  return { root, a, a1, a11, b };
}

test.use({ actionTimeout: 20_000 });
test.beforeAll(() => cleanupTrees(MARKER));
test.afterAll(() => cleanupTrees(MARKER));

test('click on a card keeps every descendant card and line bright', async ({ page }) => {
  const t = seed();
  await prepare(page);
  await page.goto(ORIGIN);
  // The app reopens the last chat and shows only ITS tree in the sidebar.
  // Wait for that restore to settle, else the all-chats list is replaced
  // under the click.
  await page.waitForLoadState('networkidle');
  const allChats = page.getByText('Alle Chats', { exact: true });
  if (await allChats.isVisible().catch(() => false)) await allChats.click();
  const rootRow = page.getByText(`${MARKER} Wurzel`).first();
  await expect(rootRow).toBeVisible();
  await rootRow.click();
  await page.getByRole('button', { name: 'Zur Mind Map wechseln' }).first().click();

  const node = (id: string) => page.locator(`.react-flow__node[data-id="${id}"]`);
  const card = (id: string) => node(id).locator('[data-testid="mindmap-node-title"]').locator('xpath=ancestor::div[contains(@style,"width")][1]');
  const edge = (id: string) => page.locator(`.react-flow__edge[data-id="${id}"]`);
  await expect(node(t.a11)).toBeVisible();

  // First click chooses A; move the mouse away so hover does not undim anything.
  await node(t.a).locator('[data-testid="mindmap-node-title"]').click();
  await page.mouse.move(5, 5);
  await expect(node(t.a).locator('[data-testid="mindmap-node-door"]')).toBeVisible();

  // The fade is a transition: wait for its end value.
  for (const id of [t.root, t.a, t.a1, t.a11]) await expect(card(id)).toHaveCSS('opacity', '1');
  await expect(card(t.b)).toHaveCSS('opacity', '0.28');

  // Lines: every line under A carries the accent class, the line to B does not.
  for (const e of [`${t.root}-${t.a}`, `${t.a}-${t.a1}`, `${t.a1}-${t.a11}`]) {
    await expect(edge(e)).toHaveClass(/syflo-map-edge-on-path/);
  }
  await expect(edge(`${t.root}-${t.b}`)).not.toHaveClass(/syflo-map-edge-on-path/);
  await expect(edge(`${t.root}-${t.b}`).locator('path').first()).toHaveCSS('opacity', '0.22');
  await expect(edge(`${t.a1}-${t.a11}`).locator('path').first()).toHaveCSS('opacity', '1');

  await page.screenshot({ path: 'tests/e2e/.results/map-subtree.png' });

  // Escape lets go: nothing dimmed any more.
  await page.keyboard.press('Escape');
  await expect(node(t.a).locator('[data-testid="mindmap-node-door"]')).toHaveCount(0);
  await expect(card(t.b)).toHaveCSS('opacity', '1');
});
