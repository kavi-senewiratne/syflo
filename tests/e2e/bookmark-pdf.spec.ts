/**
 * tests/e2e/bookmark-pdf.spec.ts
 *
 * The bookmark on a PDF page (ADR-0022, mockup-resume §02/§03/§06), in the
 * running app, on the first paper tree of the database:
 *
 *   1. The symbol at the right end of the PDF toolbar is dragged onto page
 *      2: drop line on the page, margin mark + the card at once with the
 *      note field, the three lines and "Save" (mockup §11, 2026-12-15);
 *      Enter saves and folds the card to the bare mark; a click on the mark
 *      opens it again with the note as a line and the pills.
 *   2. The next open: the tree opens, the page rolls to the mark, the mark
 *      flashes, the card glides in BESIDE the mark with the note on top.
 *   3. The chat head's symbol is filled too (one bookmark per tree); a click
 *      on the PDF symbol rolls back to the mark.
 *   4. Done removes mark and card; the row is gone.
 */

import { test, expect } from '@playwright/test';
import { ORIGIN, bookmarkRows, dragBookmark, openDb, prepare } from './bookmarkHelpers';

test.describe.configure({ mode: 'serial' });

function paperTree() {
  const db = openDb();
  const row = db.prepare(
    `SELECT c.id, c.title FROM chats c
      WHERE c.parent_id IS NULL AND c.paper_id IS NOT NULL
        AND (SELECT COUNT(*) FROM messages m WHERE m.chat_id = c.id) > 0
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

test('drop on page 2, note, next open beside the mark, jump, done', async ({ page }) => {
  const tree = paperTree();
  test.skip(!tree, 'no paper tree in the database');
  removeBookmark(tree!.id);
  await prepare(page);
  await page.goto(ORIGIN);
  await page.getByTestId('root-list-pdf-tag').first().locator('..').click();
  const container = page.getByTestId('pdf-scroll-container');
  await expect(container).toBeVisible();
  const page2 = page.getByTestId('pdf-page-2');
  await expect(page2.locator('.textLayer span').first()).toBeAttached({ timeout: 60_000 });
  await page2.scrollIntoViewIfNeeded();
  const box = (await page2.boundingBox())!;

  // 1. Drop at a third of page 2.
  const source = page.getByTestId('pdf-bookmark-source');
  await expect(source).toBeVisible();
  await dragBookmark(page, source, { x: box.x + box.width / 2, y: box.y + box.height * 0.33 }, {
    beforeDrop: async () => {
      const line = page.getByTestId('bookmark-drop-line');
      await expect(line).toHaveAttribute('data-kind', 'pdf');
      const lb = (await line.boundingBox())!;
      expect(Math.abs(lb.width - box.width)).toBeLessThan(2);
    },
  });
  // The wrapper is a zero-height anchor line; the mark itself is the visible thing.
  const mark = page.getByTestId('pdf-bookmark');
  await expect(page.getByTestId('pdf-bookmark-mark')).toBeVisible();
  await expect(page2.getByTestId('pdf-bookmark')).toHaveCount(1);
  const y = parseFloat((await mark.getAttribute('data-top')) ?? '0') / 100;
  expect(y).toBeGreaterThan(0.2);
  expect(y).toBeLessThan(0.45);
  // The drop opens the card at once, the note field inside it; no popover,
  // no flash, no loading dots (user, 2026-12-14).
  await expect(page.getByTestId('pdf-bookmark-popover')).toHaveCount(0);
  const dropCard = page.getByTestId('bookmark-card');
  await expect(dropCard).toBeVisible();
  await expect(page.getByTestId('pdf-bookmark-mark')).not.toHaveAttribute('data-flash', 'true');
  await expect(dropCard.getByTestId('bookmark-overview-loading')).toHaveCount(0);
  await expect(dropCard.getByTestId('bookmark-note-input')).toBeFocused();
  await expect(dropCard.getByTestId('bookmark-save')).toBeVisible();
  await expect(dropCard.getByTestId('bookmark-note-save')).toHaveCount(0);
  await dropCard.getByTestId('bookmark-note-input').fill('ab hier Abschnitt 3 lesen');
  await dropCard.getByTestId('bookmark-note-input').press('Enter');
  // Enter saves and folds the card: only the mark stays; a click on the
  // mark opens it with the note as a line (§11, 2026-12-15).
  await expect(dropCard).toHaveCount(0);
  await expect(page.getByTestId('pdf-bookmark-mark')).toBeVisible();
  await page.getByTestId('pdf-bookmark-mark').click();
  await expect(dropCard).toBeVisible();
  await expect(dropCard.getByTestId('bookmark-card-note-field')).toHaveCount(0);
  await expect(dropCard.getByTestId('bookmark-card-note')).toHaveText('ab hier Abschnitt 3 lesen');
  await expect(dropCard.getByTestId('bookmark-done')).toHaveText('Erledigt');
  // The card's offset shadow is not clipped by the slot (Mushroom, 2026-12-14).
  const slotOverflow = await page.getByTestId('pdf-bookmark-card-slot').evaluate((el) => {
    const card = el.querySelector('[data-testid="bookmark-card"]') as HTMLElement;
    return { right: el.clientWidth - (card.offsetLeft + card.offsetWidth), bottom: el.clientHeight - (card.offsetTop + card.offsetHeight) };
  });
  expect(slotOverflow.right).toBeGreaterThanOrEqual(6);
  expect(slotOverflow.bottom).toBeGreaterThanOrEqual(6);
  let rows = bookmarkRows(tree!.id);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ kind: 'pdf', note: 'ab hier Abschnitt 3 lesen' });
  expect(rows[0].anchor.pageNumber).toBe(2);
  expect(Math.abs(rows[0].anchor.y - y)).toBeLessThan(0.002);
  await expect(source).toHaveAttribute('data-active', 'true');
  // One symbol per view: with a source on screen the chat head shows none.
  await expect(page.getByTestId('chat-bookmark-source')).toHaveCount(0);
  // The chevron folds the card; the mark opens it again.
  await dropCard.getByTestId('bookmark-collapse').click();
  await expect(dropCard).toHaveCount(0);
  await page.getByTestId('pdf-bookmark-mark').click();
  await expect(dropCard).toBeVisible();

  // 2. The next open: the mark in view, flash, card beside it with the note.
  await page.reload();
  await expect(page.getByTestId('pdf-bookmark-mark')).toHaveAttribute('data-flash', 'true', { timeout: 60_000 });
  const card = page.getByTestId('bookmark-card');
  await expect(card).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId('pdf-bookmark-card-slot')).toBeVisible();
  await expect(card.getByTestId('bookmark-card-note')).toHaveText('ab hier Abschnitt 3 lesen');
  const cBox = (await container.boundingBox())!;
  const mBox = (await page.getByTestId('pdf-bookmark-mark').boundingBox())!;
  expect(mBox.y).toBeGreaterThan(cBox.y);
  expect(mBox.y + mBox.height).toBeLessThan(cBox.y + cBox.height);
  const cardBox = (await card.boundingBox())!;
  expect(cardBox.x).toBeGreaterThan(mBox.x);
  await expect(page.getByTestId('chat-scroll-container').getByTestId('bookmark-line')).toHaveCount(0);

  // 3. The symbol jumps back to the mark.
  await container.evaluate((el) => { el.scrollTop = 0; });
  await source.click();
  await expect.poll(async () => {
    const m = await page.getByTestId('pdf-bookmark-mark').boundingBox();
    const c = await container.boundingBox();
    return m && c ? m.y > c.y && m.y < c.y + c.height : false;
  }, { timeout: 8000 }).toBe(true);

  // 4. The page's symbol also serves the chat: dragged under the first
  //    answer it MOVES the one bookmark there (mark gone, line in the chat,
  //    the card with the field opens there at once).
  const msgRows = page.getByTestId('chat-scroll-container').locator('[data-testid^="message-row-"]');
  await page.getByTestId('chat-scroll-container').evaluate((el) => { el.scrollTop = 0; });
  const r0 = (await msgRows.nth(0).boundingBox())!;
  await dragBookmark(page, source, { x: r0.x + r0.width / 2, y: r0.y + r0.height + 2 }, {
    beforeDrop: async () => { await expect(page.getByTestId('bookmark-drop-line')).toHaveAttribute('data-kind', 'chat'); },
  });
  await expect(page.getByTestId('chat-scroll-container').getByTestId('bookmark-line')).toHaveCount(1);
  await expect(page.getByTestId('pdf-bookmark')).toHaveCount(0);
  const chatCard = page.getByTestId('chat-scroll-container').getByTestId('bookmark-card');
  await expect(chatCard).toBeVisible();
  await expect(chatCard.getByTestId('bookmark-note-input')).toHaveValue('ab hier Abschnitt 3 lesen');
  await chatCard.getByTestId('bookmark-note-input').press('Escape');
  await expect(chatCard).toHaveCount(0);
  await expect(page.getByTestId('bookmark-note-text')).toHaveCount(0);
  rows = bookmarkRows(tree!.id);
  expect(rows).toHaveLength(1);
  expect(rows[0].kind).toBe('chat');

  // 5. Done, from the card of the next open.
  await page.reload();
  const card2 = page.getByTestId('bookmark-card');
  await expect(card2).toBeVisible({ timeout: 60_000 });
  await card2.getByTestId('bookmark-done').click();
  await expect(card2).toHaveCount(0);
  await expect(page.getByTestId('chat-scroll-container').getByTestId('bookmark-line')).toHaveCount(0);
  await expect(source).not.toHaveAttribute('data-active', 'true');
  expect(bookmarkRows(tree!.id)).toHaveLength(0);
});
