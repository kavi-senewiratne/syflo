/**
 * tests/e2e/coach-column.spec.ts
 *
 * The coach column after mockup §18 C (user, 2026-12-15): "Test knowledge"
 * only under the first answer, and the column drags like the chat column.
 * Runs on a tree that already has stored coach answers (no model call).
 * Needs backend (:3001) and frontend (:5173).
 */

import { test, expect } from '@playwright/test';
import { ORIGIN, openDb, prepare } from './bookmarkHelpers';

test.use({ actionTimeout: 20_000 });

test('one "test knowledge" pill, draggable column', async ({ page }) => {
  const db = openDb();
  const row = db.prepare(
    "SELECT c.title FROM coach_messages m JOIN chats c ON c.id = m.root_chat_id WHERE m.role = 'assistant' GROUP BY m.root_chat_id ORDER BY count(*) DESC LIMIT 1",
  ).get() as { title: string } | undefined;
  db.close();
  test.skip(!row, 'no tree with stored coach answers');
  await prepare(page);
  await page.goto(ORIGIN);
  // Forget an earlier drag once (an init script would also wipe the reload below).
  await page.evaluate(() => localStorage.removeItem('syflo.coachPaneWidth'));
  await page.reload();
  await page.waitForLoadState('networkidle');
  const allChats = page.getByText('Alle Chats', { exact: true });
  if (await allChats.isVisible().catch(() => false)) await allChats.click();
  await page.getByText(row!.title.slice(0, 30)).first().click();
  await page.getByRole('button', { name: 'Zur Mind Map wechseln' }).first().click();
  await page.getByTestId('map-overlay').waitFor();
  const coachChip = page.getByRole('button', { name: 'Lern-Coach' }).first();
  if ((await coachChip.getAttribute('aria-pressed')) !== 'true') await coachChip.click();
  const column = page.getByTestId('coach-column');
  await expect(column).toBeVisible();
  const answers = await page.getByTestId('coach-answer').count();
  expect(answers).toBeGreaterThan(0);
  // At most one pill, and if there is one it sits under the FIRST answer.
  const pills = page.getByTestId('coach-quiz-now');
  expect(await pills.count()).toBeLessThanOrEqual(1);
  if (await pills.count()) {
    const firstId = await page.getByTestId('coach-answer').first().getAttribute('data-coach-id');
    await expect(pills.first().locator('xpath=ancestor::*[@data-coach-id][1]')).toHaveAttribute('data-coach-id', firstId!);
  }
  // Drag the divider 120 px to the left: the column widens by 120 px and the width is stored.
  const before = (await column.boundingBox())!.width;
  expect(Math.round(before)).toBe(320);
  const grip = page.getByTestId('coach-pane-resizer');
  const g = (await grip.boundingBox())!;
  await page.mouse.move(g.x + g.width / 2, g.y + 200);
  await page.mouse.down();
  await page.mouse.move(g.x + g.width / 2 - 60, g.y + 200, { steps: 4 });
  await page.mouse.move(g.x + g.width / 2 - 120, g.y + 200, { steps: 4 });
  await page.mouse.up();
  const after = (await column.boundingBox())!.width;
  expect(Math.round(after - before)).toBe(120);
  expect(await page.evaluate(() => localStorage.getItem('syflo.coachPaneWidth'))).toBe('440');
  await page.screenshot({ path: 'tests/e2e/.results/coach-column.png' });
  // Reload keeps the width.
  await page.reload();
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Zur Mind Map wechseln' }).first().click();
  const coachChip2 = page.getByRole('button', { name: 'Lern-Coach' }).first();
  if ((await coachChip2.getAttribute('aria-pressed')) !== 'true') await coachChip2.click();
  expect(Math.round((await page.getByTestId('coach-column').boundingBox())!.width)).toBe(440);
});
