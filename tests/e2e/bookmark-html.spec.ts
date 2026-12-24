/**
 * tests/e2e/bookmark-html.spec.ts
 *
 * The bookmark on an HTML page (ADR-0022, source parity with the PDF): the
 * page lives in a cross-origin iframe, so the bridge supplies the page-side
 * half (probe-bookmark / set-bookmark / jump-to-bookmark, PROTOCOL.md).
 *
 *   1. The symbol at the right end of the HTML head is dragged onto a
 *      paragraph of the page: drop line over the page, margin mark + the
 *      card at once with the note field, the lines and "Save" (mockup §11,
 *      2026-12-15); Enter saves and folds the card to the bare mark, the
 *      note stored with the text anchor.
 *   2. The next open: the page rolls to the mark, the mark flashes, the card
 *      glides in beside the mark with the note on top.
 *   3. The chat head's symbol is filled too; a click on the HTML symbol
 *      rolls back to the mark after the page was scrolled away.
 *   4. Done removes mark and card; the row is gone.
 */

import { test, expect } from '@playwright/test';
import { ORIGIN, bookmarkRows, dragBookmark, openDb, prepare } from './bookmarkHelpers';

test.describe.configure({ mode: 'serial' });

function htmlTree() {
  const db = openDb();
  const row = db.prepare(
    `SELECT c.id, c.title FROM chats c
      WHERE c.parent_id IS NULL AND c.html_source_id IS NOT NULL
      ORDER BY c.created_at DESC LIMIT 1`,
  ).get() as { id: string; title: string } | undefined;
  db.close();
  return row ?? null;
}

function removeBookmark(rootId: string) {
  const db = openDb();
  db.prepare('DELETE FROM bookmarks WHERE root_chat_id = ?').run(rootId);
  db.close();
}

test('drop on a paragraph, note, next open beside the mark, jump, done', async ({ page }) => {
  const tree = htmlTree();
  test.skip(!tree, 'no HTML tree in the database');
  removeBookmark(tree!.id);
  await prepare(page);
  await page.goto(ORIGIN);
  await page.getByTestId('root-list-html-tag').first().locator('..').click();
  const frameEl = page.getByTestId('html-source-frame');
  await expect(frameEl).toBeVisible({ timeout: 30_000 });
  const frame = page.frameLocator('[data-testid="html-source-frame"]');
  const paragraphs = frame.locator('p');
  await expect(paragraphs.nth(3)).toBeVisible({ timeout: 30_000 });
  // Deep enough that the roll on the next open has something to do.
  const target = paragraphs.nth(3);
  await target.scrollIntoViewIfNeeded();
  const tBox = (await target.boundingBox())!;
  const fBox = (await frameEl.boundingBox())!;

  // 1. Drop on the paragraph.
  const source = page.getByTestId('html-bookmark-source');
  await expect(source).toBeVisible();
  await dragBookmark(page, source, { x: tBox.x + tBox.width / 2, y: tBox.y + 4 }, {
    beforeDrop: async () => {
      const line = page.getByTestId('bookmark-drop-line');
      await expect(line).toHaveAttribute('data-kind', 'html', { timeout: 5000 });
      const lb = (await line.boundingBox())!;
      expect(lb.x).toBeGreaterThanOrEqual(fBox.x - 1);
      expect(lb.x + lb.width).toBeLessThanOrEqual(fBox.x + fBox.width + 1);
    },
  });
  const mark = page.getByTestId('html-bookmark-mark');
  await expect(mark).toBeVisible();
  // The drop opens the card at once, the note field inside it; no popover,
  // no flash, no loading dots (user, 2026-12-14).
  await expect(page.getByTestId('html-bookmark-popover')).toHaveCount(0);
  const dropCard = page.getByTestId('bookmark-card');
  await expect(dropCard).toBeVisible();
  await expect(mark).not.toHaveAttribute('data-flash', 'true');
  await expect(dropCard.getByTestId('bookmark-overview-loading')).toHaveCount(0);
  await expect(dropCard.getByTestId('bookmark-note-input')).toBeFocused();
  await expect(dropCard.getByTestId('bookmark-save')).toBeVisible();
  await dropCard.getByTestId('bookmark-note-input').fill('hier weiterlesen');
  await dropCard.getByTestId('bookmark-note-input').press('Enter');
  // Enter saves and folds the card; the mark opens it with the note line.
  await expect(dropCard).toHaveCount(0);
  await expect(mark).toBeVisible();
  await mark.click();
  await expect(dropCard).toBeVisible();
  await expect(dropCard.getByTestId('bookmark-card-note-field')).toHaveCount(0);
  await expect(dropCard.getByTestId('bookmark-card-note')).toHaveText('hier weiterlesen');
  await expect(dropCard.getByTestId('bookmark-done')).toHaveText('Erledigt');
  const rows = bookmarkRows(tree!.id);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ kind: 'html', note: 'hier weiterlesen' });
  expect(typeof rows[0].anchor.anchor.exact).toBe('string');
  expect(rows[0].anchor.anchor.exact.length).toBeGreaterThan(0);
  // The mark sits at the paragraph's top edge, inside the frame.
  const mBox0 = (await mark.boundingBox())!;
  expect(Math.abs(mBox0.y - tBox.y)).toBeLessThan(24);
  await expect(source).toHaveAttribute('data-active', 'true');
  // One symbol per view: with a source on screen the chat head shows none.
  await expect(page.getByTestId('chat-bookmark-source')).toHaveCount(0);

  // 1b. Back from the list with the field still open (a second drop reopens
  //     it): the tree greets the learner with the card, the editor is gone
  //     (user report 2026-12-11).
  await dragBookmark(page, source, { x: tBox.x + tBox.width / 2, y: tBox.y + 4 });
  await expect(dropCard.getByTestId('bookmark-note-input')).toBeFocused();
  await dropCard.getByTestId('bookmark-note-input').fill('hier weiterlesen, Kapitel 5');
  await page.getByText('Alle Chats').click();
  await page.getByTestId('root-list-html-tag').first().locator('..').click();
  await expect(page.getByTestId('bookmark-card')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('bookmark-card-note-field')).toHaveCount(0);
  expect(bookmarkRows(tree!.id)[0].note).toBe('hier weiterlesen, Kapitel 5');
  await expect(page.getByTestId('bookmark-card').getByTestId('bookmark-card-note')).toHaveText('hier weiterlesen, Kapitel 5');

  // 2. The next open: the mark in view, flash, card beside it with the note.
  await page.reload();
  await expect(page.getByTestId('html-bookmark-mark')).toHaveAttribute('data-flash', 'true', { timeout: 60_000 });
  const card = page.getByTestId('bookmark-card');
  await expect(card).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId('html-bookmark-card-slot')).toBeVisible();
  await expect(card.getByTestId('bookmark-card-note')).toHaveText('hier weiterlesen, Kapitel 5');
  const fBox2 = (await page.getByTestId('html-source-frame').boundingBox())!;
  const mBox = (await page.getByTestId('html-bookmark-mark').boundingBox())!;
  expect(mBox.y).toBeGreaterThan(fBox2.y);
  expect(mBox.y + mBox.height).toBeLessThan(fBox2.y + fBox2.height);
  const cardBox = (await card.boundingBox())!;
  expect(cardBox.x).toBeGreaterThan(mBox.x);
  await expect(page.getByTestId('chat-scroll-container').getByTestId('bookmark-line')).toHaveCount(0);
  // The mark folds the card and opens it again; no field either way (the
  // note is read-only after the drop).
  await page.getByTestId('html-bookmark-mark').click();
  await expect(card).toHaveCount(0);
  await page.getByTestId('html-bookmark-mark').click();
  await expect(card).toBeVisible();
  await expect(page.getByTestId('bookmark-note-input')).toHaveCount(0);

  // 3. The symbol rolls back to the mark after scrolling the page away.
  const frame2 = page.frameLocator('[data-testid="html-source-frame"]');
  await frame2.locator('body').evaluate(() => { window.scrollTo(0, document.documentElement.scrollHeight); });
  await page.getByTestId('html-bookmark-source').click();
  await expect.poll(async () => {
    const m = await page.getByTestId('html-bookmark-mark').boundingBox();
    const f = await page.getByTestId('html-source-frame').boundingBox();
    return m && f ? m.y > f.y && m.y < f.y + f.height : false;
  }, { timeout: 8000 }).toBe(true);

  // 4. Done.
  await card.getByTestId('bookmark-done').click();
  await expect(card).toHaveCount(0);
  await expect(page.getByTestId('html-bookmark-mark')).toHaveCount(0);
  await expect(page.getByTestId('html-bookmark-source')).not.toHaveAttribute('data-active', 'true');
  expect(bookmarkRows(tree!.id)).toHaveLength(0);

  // 5. The tree's symbol lives in the HTML head, but the bookmark may sit
  // in the CHAT (user 2026-12-15: the symbol stayed grey and a click did
  // nothing). The head symbol is filled for a chat bookmark too, and the
  // click rolls the chat to its line.
  // (This tree's root chat is empty: the drop lands on the top of the
  // transcript, the line sits above the first row.)
  const chatScroller = page.getByTestId('chat-scroll-container');
  const c0 = (await chatScroller.boundingBox())!;
  await dragBookmark(page, page.getByTestId('html-bookmark-source'), { x: c0.x + c0.width / 2, y: c0.y + 60 });
  await expect(card).toHaveAttribute('data-editing', 'true');
  await page.getByTestId('bookmark-note-input').fill('im Chat');
  await page.getByTestId('bookmark-save').click();
  await expect(card).toHaveCount(0);
  await expect(page.getByTestId('html-bookmark-source')).toHaveAttribute('data-active', 'true');
  await chatScroller.evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await page.getByTestId('html-bookmark-source').click();
  await expect(page.getByTestId('bookmark-pill')).toHaveAttribute('data-flash', 'true', { timeout: 8000 });
  const lBox = (await page.getByTestId('bookmark-line').boundingBox())!;
  const sBox = (await chatScroller.boundingBox())!;
  expect(lBox.y).toBeGreaterThan(sBox.y);
  expect(lBox.y + lBox.height).toBeLessThan(sBox.y + sBox.height);
});
