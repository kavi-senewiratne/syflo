/**
 * tests/e2e/review-field.spec.ts
 *
 * The review card after the user decisions of 2026-12-16: no "back then"
 * quote under the quiz question, and the answer field grows with its text
 * with the symbols at the bottom and no scrollbar below the max height (the
 * overlay thumb at Electron's 1.44 scale looked like a stray symbol). Runs
 * on the tree that holds the longest stored review question; a model may be
 * asked once for the question. Needs backend (:3001) and frontend (:5173).
 * E2E_ORIGIN=http://localhost:3001 checks the built bundle Electron loads.
 */

import { test, expect } from '@playwright/test';
import { ORIGIN, openDb, prepare } from './bookmarkHelpers';

// Electron on the user's screen runs at 1.44; a fractional scale is where
// the one-pixel overflow showed.
test.use({ actionTimeout: 20_000, deviceScaleFactor: 1.44, viewport: { width: 1280, height: 800 } });

test('review card: no back-then quote; controls drop under the text when it wraps', async ({ page }) => {
  const db = openDb();
  const row = db.prepare(
    "SELECT c.id, c.parent_id FROM review_questions r JOIN messages m ON m.id = r.message_id JOIN chats c ON c.id = r.chat_id WHERE r.pattern != '' ORDER BY length(m.content) DESC LIMIT 1",
  ).get() as { id: string; parent_id: string | null } | undefined;
  let title: string | undefined;
  if (row) {
    let id = row.id, parent = row.parent_id;
    while (parent) { id = parent; parent = (db.prepare('SELECT parent_id FROM chats WHERE id = ?').get(id) as { parent_id: string | null }).parent_id; }
    title = (db.prepare('SELECT title FROM chats WHERE id = ?').get(id) as { title: string }).title;
  }
  db.close();
  test.skip(!title, 'no stored review question');
  await prepare(page);
  await page.goto(ORIGIN);
  await page.waitForLoadState('networkidle');
  const allChats = page.getByText('Alle Chats', { exact: true });
  if (await allChats.isVisible().catch(() => false)) await allChats.click();
  await page.getByText(title!.slice(0, 30)).first().click();
  await page.getByRole('button', { name: 'Zur Mind Map wechseln' }).first().click();
  await page.getByTestId('map-overlay').waitFor();
  await page.getByRole('button', { name: /Wissen testen/ }).first().click();
  await page.getByTestId('review-question').waitFor();
  const card = page.getByTestId('review-card');
  await expect(page.getByTestId('review-original')).toHaveCount(0);
  await expect(card).not.toContainText('Damals');
  await card.screenshot({ path: 'tests/e2e/.results/review-no-backthen.png' });

  const input = page.getByTestId('review-answer-input');
  const mic = page.getByTestId('review-answer-mic');
  const send = page.getByTestId('review-answer-send');
  const measure = async () => {
    const i = (await input.boundingBox())!, m = (await mic.boundingBox())!, s = (await send.boundingBox())!;
    const ov = await input.evaluate((el) => ({ sh: el.scrollHeight, ch: el.clientHeight, overflowY: getComputedStyle(el).overflowY, h: getComputedStyle(el).height, lh: getComputedStyle(el).lineHeight }));
    const multiline = await page.getByTestId('review-answer').locator('[data-look]').getAttribute('data-multiline');
    return { inputBottom: i.y + i.height, inputTop: i.y, micTop: m.y, micBottom: m.y + m.height, sendTop: s.y, sendBottom: s.y + s.height, inputH: i.height, multiline, ...ov };
  };
  const short = await measure();
  console.log('short', JSON.stringify(short));
  expect(short.overflowY).toBe('hidden');
  expect(short.multiline).toBeNull();
  expect(Math.abs(short.micBottom - short.inputBottom)).toBeLessThan(1);
  await input.fill('sdfs' + 'd'.repeat(70));
  await page.waitForTimeout(200);
  const long = await measure();
  console.log('long', JSON.stringify(long));
  // Full-width field once wrapped: 74 chars make two lines here, not three as beside the controls.
  expect(long.inputH).toBeGreaterThan(short.inputH + 15);
  expect(long.overflowY).toBe('hidden');
  // Wrapped text: the controls drop UNDER the field, on one row (ADR-0020, user 2026-12-17).
  expect(long.multiline).toBe('true');
  expect(long.micTop).toBeGreaterThanOrEqual(long.inputBottom);
  expect(Math.abs(long.sendTop - long.micTop)).toBeLessThan(1);
  await card.screenshot({ path: 'tests/e2e/.results/review-field-long.png' });
  await input.fill('sdfs' + 'd'.repeat(400));
  await page.waitForTimeout(200);
  const max = await measure();
  console.log('max', JSON.stringify(max));
  expect(max.inputH).toBe(120);
  expect(max.overflowY).toBe('auto');
  expect(max.multiline).toBe('true');
  expect(max.micTop).toBeGreaterThanOrEqual(max.inputBottom);
  await card.screenshot({ path: 'tests/e2e/.results/review-field-max.png' });
});
