/**
 * tests/e2e/bookmark-chat.spec.ts
 *
 * The bookmark in the chat (ADR-0022, design/mockup-resume.html §11,
 * decided 2026-12-15), in the running app:
 *
 *   1. The symbol at the right end of the chat head is dragged between two
 *      messages: drop line while dragging, the line with the bare symbol
 *      after the drop, the card AT ONCE with the note field, the three
 *      lines and ONE pill "Save"; Enter saves and FOLDS the card — only the
 *      symbol stays. A click on the symbol opens the card again: note as a
 *      line, "Test knowledge n" and "Done"; the chevron folds it.
 *   2. The next open (reload): the tree opens by itself, the line flashes,
 *      the card glides in with the counted overview and both pills.
 *   3. No "Again in your own words": reviews run on the map only.
 *   4. "Test knowledge" → the map rises with its round; Escape sinks it.
 *   5. Edge cases: Escape cancels a drag; a second drop MOVES the bookmark
 *      and keeps the note (Escape in the field lets the card go); a deleted
 *      anchor message puts the line on top; a new drop after "done" opens
 *      the card WITHOUT a flash (the old arrival tick must not replay, user
 *      2026-12-14 "glüht dreimal auf") and the "Save" pill stores the note;
 *      done removes everything and the next start opens nothing.
 *
 * Needs the backend and the frontend (see bookmarkHelpers.ts) and a model
 * for the round's quiz question (Ollama on :11434).
 */

import { test, expect, type Page } from '@playwright/test';
import { ORIGIN, bookmarkRows, cleanupTrees, dragBookmark, prepare, seedTree, openDb } from './bookmarkHelpers';

const MARKER = 'E2E-BM-CHAT';

test.describe.configure({ mode: 'serial' });

async function gapBetween(page: Page, aId: string, bId: string) {
  const a = await page.getByTestId(`message-row-${aId}`).boundingBox();
  const b = await page.getByTestId(`message-row-${bId}`).boundingBox();
  if (!a || !b) throw new Error('rows not visible');
  return { x: a.x + a.width / 2, y: (a.y + a.height + b.y) / 2 };
}

test.beforeAll(() => cleanupTrees(MARKER));
test.afterAll(() => cleanupTrees(MARKER));

test('drop between two messages, note, next open with card, review, map round, edge cases', async ({ page }) => {
  const t = seedTree(MARKER);
  await prepare(page);
  await page.goto(ORIGIN);

  // Open the branch from the sidebar (root row → tree expands → branch row).
  await page.getByText(`${MARKER} Safety filters`).first().click();
  await expect(page.getByTestId(`message-row-${t.rootQ1}`)).toBeVisible();
  const source = page.getByTestId('chat-bookmark-source');
  await expect(source).toBeVisible();
  await expect(source).not.toHaveAttribute('data-active', 'true');

  // 5a. Escape cancels: nothing stored, no line.
  await page.getByTestId('chat-scroll-container').evaluate((el) => { el.scrollTop = 0; });
  const gap1 = await gapBetween(page, t.rootA1, t.rootQ2);
  await dragBookmark(page, source, gap1, {
    cancel: true,
    beforeDrop: async () => {
      await expect(page.getByTestId('bookmark-ghost')).toBeVisible();
      await expect(page.getByTestId('bookmark-drop-line')).toHaveAttribute('data-kind', 'chat');
    },
  });
  await expect(page.getByTestId('bookmark-line')).toHaveCount(0);
  expect(bookmarkRows(t.root)).toHaveLength(0);

  // 1. The real drop: after the first answer.
  await dragBookmark(page, source, await gapBetween(page, t.rootA1, t.rootQ2));
  const line = page.getByTestId('bookmark-line');
  await expect(line).toBeVisible();
  // DOM order: the line follows the first answer's row and precedes the next question.
  const order = await page.getByTestId('chat-scroll-container').evaluate((el, ids) => {
    const all = Array.from(el.querySelectorAll('[data-testid]')).map((n) => (n as HTMLElement).dataset.testid!);
    return [all.indexOf(`message-row-${ids.a}`), all.indexOf('bookmark-line'), all.indexOf(`message-row-${ids.b}`)];
  }, { a: t.rootA1, b: t.rootQ2 });
  expect(order[0]).toBeLessThan(order[1]);
  expect(order[1]).toBeLessThan(order[2]);
  // The drop opens the card AT ONCE with the note field inside it: no roll,
  // no flash, no loading dots (user, 2026-12-14).
  const card = page.getByTestId('bookmark-card');
  await expect(card).toBeVisible();
  await expect(card).toHaveAttribute('data-editing', 'true');
  await expect(page.getByTestId('bookmark-pill')).not.toHaveAttribute('data-flash', 'true');
  await expect(card.getByTestId('bookmark-overview-loading')).toHaveCount(0);
  const input = card.getByTestId('bookmark-note-input');
  await expect(input).toBeFocused();
  // The line shows the symbol alone, never the note (§11, 2026-12-15).
  await expect(page.getByTestId('bookmark-note-text')).toHaveCount(0);
  // Everything at once: the three lines under the field, ONE pill "Save",
  // no check in the field and no check in the head (§11 1a).
  await expect(card.getByTestId('bookmark-overview')).toContainText('2 Fragen');
  await expect(card.getByTestId('bookmark-save')).toHaveText('Speichern');
  await expect(card.getByTestId('bookmark-note-save')).toHaveCount(0);
  await expect(card.getByTestId('bookmark-done')).toHaveCount(0);
  await expect(card.getByTestId('bookmark-test')).toHaveCount(0);
  // No chevron before the note is saved (user, 2026-12-15).
  await expect(card.getByTestId('bookmark-collapse')).toHaveCount(0);
  // The pill wears the card-action recipe, like every pill in a card.
  const pillClass = await card.getByTestId('bookmark-save').getAttribute('class');
  for (const c of ['rounded-md', 'border-blue-100', 'bg-blue-50', 'text-[12px]', 'font-semibold', 'text-blue-700']) expect(pillClass).toContain(c);
  await input.fill('weiter bei der sicheren Menge');
  await input.press('Enter');
  // Enter saves and folds the card: only the symbol stays.
  await expect(card).toHaveCount(0);
  await expect(page.getByTestId('bookmark-line')).toBeVisible();
  await expect(page.getByTestId('bookmark-note-text')).toHaveCount(0);
  await expect(source).toHaveAttribute('data-active', 'true');
  let rows = bookmarkRows(t.root);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ chat_id: t.root, kind: 'chat', anchor: { afterMessageId: t.rootA1 }, note: 'weiter bei der sicheren Menge' });
  // A click on the symbol opens the card again: the note as a line, the
  // three lines, "Test knowledge n" and "Done" as pills; the chevron folds it.
  await page.getByTestId('bookmark-pill').click();
  await expect(card).toBeVisible();
  await expect(card).not.toHaveAttribute('data-editing', 'true');
  await expect(card.getByTestId('bookmark-card-note')).toHaveText('weiter bei der sicheren Menge');
  await expect(card.getByTestId('bookmark-card-note-field')).toHaveCount(0);
  await expect(card.getByTestId('bookmark-overview')).toContainText('2 Fragen · 48 Minuten');
  await expect(card.getByTestId('bookmark-overview')).not.toContainText('Zu testen');
  await expect(card.getByTestId('bookmark-overview')).toContainText(/\d Zweig(e)? zu testen/);
  await expect(card.getByTestId('bookmark-done')).toHaveText('Erledigt');
  await expect(card.getByTestId('bookmark-save')).toHaveCount(0);
  await expect(page.getByTestId('bookmark-pill')).toHaveAttribute('aria-expanded', 'true');
  await expect(card.getByTestId('bookmark-collapse')).toBeVisible();
  await card.getByTestId('bookmark-collapse').click();
  await expect(card).toHaveCount(0);
  await expect(page.getByTestId('bookmark-pill')).toHaveAttribute('aria-expanded', 'false');

  // 2. The next open: the tree opens by itself; the sidebar lists it on top.
  await page.reload();
  await expect(page.getByTestId(`message-row-${t.rootQ1}`)).toBeVisible();
  // The sidebar follows the active chat into its tree; the root list (back
  // via "Alle Chats") carries the Bookmarks section with the filled symbol.
  await page.getByText('Alle Chats').click();
  await expect(page.getByTestId('bookmarks-section')).toBeVisible();
  await expect(page.getByTestId('root-list-bookmark')).toHaveCount(1);
  await expect(line).toBeVisible();
  await expect(page.getByTestId('bookmark-pill')).toHaveAttribute('data-flash', 'true', { timeout: 8000 });
  await expect(card).toBeVisible({ timeout: 8000 });
  // Lands under the line, inside the chat column.
  const lineBox = (await line.boundingBox())!;
  const cardBox = (await card.boundingBox())!;
  expect(cardBox.y).toBeGreaterThan(lineBox.y);
  expect(cardBox.width).toBeLessThanOrEqual(560);
  // The card carries the note (the line never does) and the three lines.
  await expect(card.getByTestId('bookmark-card-note')).toHaveText('weiter bei der sicheren Menge');
  await expect(card.getByTestId('bookmark-note-input')).toHaveCount(0);
  const overview = card.getByTestId('bookmark-overview');
  await expect(overview).toContainText('2 Fragen');
  await expect(overview).toContainText('48 Minuten');
  await expect(overview).toContainText('Zuletzt');
  await expect(overview).toContainText('Und was passiert ohne alpha?');
  // 3. Reviews run on the map only: no "own words" pill, no question here.
  await expect(card.getByTestId('bookmark-own-words')).toHaveCount(0);
  await expect(card.getByTestId('bookmark-test')).toHaveText(/Wissen testen \d/);
  await expect(card.getByTestId('bookmark-done')).toHaveText('Erledigt');
  // No time anywhere on the card.
  await expect(card).not.toContainText(/\d{1,2}:\d{2}/);

  // 4. Test knowledge: the map rises with its round, Escape brings the chat back.
  await card.getByTestId('bookmark-test').click();
  const overlay = page.getByTestId('map-overlay');
  await expect(overlay).toBeVisible();
  await expect(overlay).toHaveClass(/syflo-view-rise/);
  await expect(page.getByTestId('review-card')).toBeVisible({ timeout: 120_000 });
  // The round's progress segments wear no theme button skin (Mushroom gave
  // them a border and an offset shadow, user report 2026-12-14).
  const segs = page.getByTestId('round-progress-segment');
  await expect(segs.first()).toBeVisible();
  const skins = await segs.evaluateAll((els) => els.map((el) => { const cs = getComputedStyle(el); return `${cs.boxShadow}|${cs.borderTopWidth}|${cs.height}`; }));
  for (const k of skins) expect(k).toBe('none|0px|5px');
  // The count badge wears no theme skin either.
  const badge = page.getByTestId('review-count-badge');
  if (await badge.count()) expect(await badge.evaluate((el) => getComputedStyle(el).boxShadow)).toBe('none');
  // §15 T3 (user, 2026-12-14 "es gab keinen Übergang"): after "Weiter" the
  // body folds to a receipt with a check, the card slides out, then the round
  // moves on (here: ends, one branch).
  const mapCard = page.getByTestId('review-card');
  await expect(mapCard.getByTestId('review-answer-input')).toBeVisible({ timeout: 120_000 });
  await mapCard.getByTestId('review-answer-input').fill('Alpha skaliert, wie schnell h fallen darf, wenn man dem Rand nahe kommt.');
  await mapCard.getByTestId('review-answer-input').press('Enter');
  await expect(mapCard.getByTestId('review-verdict')).toBeVisible({ timeout: 120_000 });
  await expect(mapCard.getByText(/Weiter · |Nochmal morgen/)).toHaveCount(0);
  // The film is read by an observer, not by polling: the "out" beat lasts 160 ms.
  await mapCard.evaluate((el) => {
    const log: { v: string | null; t: number }[] = [];
    (window as unknown as { __leaving: typeof log }).__leaving = log;
    new MutationObserver(() => log.push({ v: el.getAttribute('data-leaving'), t: performance.now() }))
      .observe(el, { attributes: true, attributeFilter: ['data-leaving', 'class'] });
  });
  await mapCard.getByTestId('review-next').click();
  await expect(mapCard.getByTestId('review-receipt')).toBeVisible();
  await expect(mapCard.getByTestId('review-receipt')).toContainText(/gemerkt/);
  await expect(mapCard.getByTestId('review-next')).toHaveCount(0);
  await expect(mapCard).toHaveCount(0, { timeout: 3000 });
  const beats = await page.evaluate(() => (window as unknown as { __leaving: { v: string | null; t: number }[] }).__leaving);
  const fold = beats.find((b) => b.v === 'fold');
  const out = beats.find((b) => b.v === 'out');
  expect(fold).toBeTruthy();
  expect(out).toBeTruthy();
  // Fold + hold before the slide: 200 + 500 ms, with timer slack.
  expect(out!.t - fold!.t).toBeGreaterThanOrEqual(650);
  expect(out!.t - fold!.t).toBeLessThan(1200);
  await page.keyboard.press('Escape');
  await expect(overlay).toHaveAttribute('data-closing', 'true');
  await expect(overlay).toHaveCount(0, { timeout: 3000 });
  // The bookmark card still waits in the chat.
  await expect(card).toBeVisible();

  // 5b. A second drop MOVES the bookmark (one row) and keeps the note.
  await page.getByTestId('chat-scroll-container').evaluate((el) => { el.scrollTop = 0; });
  await dragBookmark(page, source, await gapBetween(page, t.rootQ1, t.rootA1));
  await expect(page.getByTestId('bookmark-line')).toHaveCount(1);
  rows = bookmarkRows(t.root);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ anchor: { afterMessageId: t.rootQ1 }, note: 'weiter bei der sicheren Menge' });
  await expect(card.getByTestId('bookmark-note-input')).toHaveValue('weiter bei der sicheren Menge');
  // Escape lets go: the card folds, the note stays as it was.
  await card.getByTestId('bookmark-note-input').press('Escape');
  await expect(card).toHaveCount(0);
  await expect(page.getByTestId('bookmark-line')).toHaveCount(1);
  expect(bookmarkRows(t.root)[0].note).toBe('weiter bei der sicheren Menge');

  // 5c. The anchor message is deleted: the line moves to the top.
  {
    const db = openDb();
    db.prepare('DELETE FROM messages WHERE id = ?').run(t.rootQ1);
    db.close();
  }
  await page.reload();
  await expect(page.getByTestId('bookmark-line')).toBeVisible();
  const topOrder = await page.getByTestId('chat-scroll-container').evaluate((el, id) => {
    const all = Array.from(el.querySelectorAll('[data-testid]')).map((n) => (n as HTMLElement).dataset.testid!);
    return [all.indexOf('bookmark-line'), all.indexOf(`message-row-${id}`)];
  }, t.rootA1);
  expect(topOrder[0]).toBeLessThan(topOrder[1]);
  await expect(card).toBeVisible({ timeout: 10_000 });

  // 5d. Done, then a NEW drop in the same tree while the last entry's
  // arrival tick is still counted: the line must NOT flash — the drop opens
  // the card at once (user, 2026-12-14: "glüht dreimal auf").
  await card.getByTestId('bookmark-done').click();
  await expect(card).toHaveCount(0);
  await expect(page.getByTestId('bookmark-line')).toHaveCount(0);
  await page.getByTestId('chat-scroll-container').evaluate((el) => { el.scrollTop = 0; });
  await dragBookmark(page, source, await gapBetween(page, t.rootA1, t.rootQ2));
  await expect(card).toBeVisible();
  const flashed = await page.getByTestId('bookmark-pill').evaluate((el) => new Promise<boolean>((resolve) => {
    let hit = el.getAttribute('data-flash') === 'true';
    const mo = new MutationObserver(() => { if (el.getAttribute('data-flash') === 'true') hit = true; });
    mo.observe(el, { attributes: true, attributeFilter: ['data-flash'] });
    window.setTimeout(() => { mo.disconnect(); resolve(hit); }, 1500);
  }));
  expect(flashed).toBe(false);
  await expect(card.getByTestId('bookmark-note-input')).toBeFocused();
  // The "Save" pill stores the note and folds the card.
  await card.getByTestId('bookmark-note-input').fill('morgen die sichere Menge');
  await card.getByTestId('bookmark-save').click();
  await expect(card).toHaveCount(0);
  await expect.poll(() => bookmarkRows(t.root)[0]?.note).toBe('morgen die sichere Menge');

  // 5e. Done from the reopened card: everything goes, the next start opens nothing.
  await page.getByTestId('bookmark-pill').click();
  await expect(card.getByTestId('bookmark-card-note')).toHaveText('morgen die sichere Menge');
  await card.getByTestId('bookmark-done').click();
  await expect(card).toHaveCount(0);
  await expect(page.getByTestId('bookmark-line')).toHaveCount(0);
  await expect(source).not.toHaveAttribute('data-active', 'true');
  await expect(page.getByTestId('root-list-bookmark')).toHaveCount(0);
  expect(bookmarkRows(t.root)).toHaveLength(0);
  await page.reload();
  await expect(page.getByTestId('empty-state-logo')).toBeVisible();
  await expect(page.getByTestId('chat-bookmark-source')).toHaveCount(0);
});
