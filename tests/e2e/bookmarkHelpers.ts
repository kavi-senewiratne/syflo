/**
 * tests/e2e/bookmarkHelpers.ts
 *
 * Shared pieces of the bookmark specs (ADR-0022): the app origin and the
 * backend to talk to, the SQLite file the backend serves (to seed a tree
 * and to read what was really stored), and the pointer drag that moves the
 * bookmark symbol — a real pointer sequence, as the hook is written for.
 *
 *   E2E_ORIGIN   default http://localhost:5173 (Vite) — the built frontend
 *                served by the backend itself works as well
 *   E2E_BACKEND  default http://localhost:3001
 *   SYFLO_DB     default ~/.syflo/syflo.db — MUST be the file the backend
 *                under E2E_BACKEND reads
 */

import { createRequire } from 'module';
import os from 'os';
import path from 'path';
import { randomUUID } from 'crypto';
import type { Page, Locator } from '@playwright/test';

// Playwright transpiles specs to CommonJS: __filename exists, import.meta does not.
const require = createRequire(__filename);
// The backend's own driver, so the spec needs no dependency of its own.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const Database: any = require('../../backend/node_modules/better-sqlite3');

export const ORIGIN = process.env.E2E_ORIGIN ?? 'http://localhost:5173';
export const BACKEND = process.env.E2E_BACKEND ?? 'http://localhost:3001';
export const DB_PATH = process.env.SYFLO_DB ?? path.join(os.homedir(), '.syflo', 'syflo.db');

export function openDb() {
  return new Database(DB_PATH);
}

export interface SeededTree {
  root: string;
  branch: string;
  rootQ1: string;
  rootA1: string;
  rootQ2: string;
  branchQ1: string;
  branchQ2: string;
}

/**
 * A tree of its own: root with two exchanges on 2026-12-09, a branch with
 * two exchanges on 2026-12-10 (20:00 → 20:48 — "2 questions, 48 minutes").
 * Titles carry a marker so cleanup finds everything.
 */
export function seedTree(marker: string): SeededTree {
  const db = openDb();
  const chat = (title: string, parent: string | null, at: string) => {
    const id = randomUUID();
    db.prepare('INSERT INTO chats (id, title, parent_id, created_at) VALUES (?, ?, ?, ?)').run(id, title, parent, at);
    return id;
  };
  const msg = (chatId: string, role: string, content: string, at: string) => {
    const id = randomUUID();
    db.prepare('INSERT INTO messages (id, chat_id, role, content, created_at) VALUES (?, ?, ?, ?, ?)').run(id, chatId, role, content, at);
    return id;
  };
  const root = chat(`${marker} Safety filters`, null, '2026-12-09T09:00:00.000Z');
  const rootQ1 = msg(root, 'user', 'Warum braucht ein Regler überhaupt einen Sicherheitsfilter?', '2026-12-09T09:00:00.000Z');
  const rootA1 = msg(root, 'assistant', 'Weil der Regler allein die sichere Menge verlassen kann; der Filter korrigiert seine Stellgröße minimal.', '2026-12-09T09:01:00.000Z');
  const rootQ2 = msg(root, 'user', 'Was ist die sichere Menge genau?', '2026-12-09T09:05:00.000Z');
  msg(root, 'assistant', 'Die Menge aller Zustände, aus denen man für immer die Randbedingungen einhalten kann.', '2026-12-09T09:06:00.000Z');
  const branch = chat(`${marker} Alpha und der Rand`, root, '2026-12-10T19:59:00.000Z');
  const branchQ1 = msg(branch, 'user', 'Was macht alpha in der Barrierebedingung?', '2026-12-10T20:00:00.000Z');
  msg(branch, 'assistant', 'Alpha ist eine Klasse-K-Funktion: sie skaliert, wie schnell h fallen darf, wenn man sich dem Rand nähert.', '2026-12-10T20:01:00.000Z');
  const branchQ2 = msg(branch, 'user', 'Und was passiert ohne alpha?', '2026-12-10T20:40:00.000Z');
  msg(branch, 'assistant', 'Ohne alpha dürfte h nie sinken, also könnte man sich dem Rand nie nähern — zu konservativ.', '2026-12-10T20:48:00.000Z');
  db.close();
  return { root, branch, rootQ1, rootA1, rootQ2, branchQ1, branchQ2 };
}

export function cleanupTrees(marker: string) {
  const db = openDb();
  const ids: string[] = db.prepare('SELECT id FROM chats WHERE title LIKE ?').all(`${marker}%`).map((r: { id: string }) => r.id);
  if (ids.length) {
    const q = ids.map(() => '?').join(',');
    db.prepare(`DELETE FROM bookmarks WHERE root_chat_id IN (${q}) OR chat_id IN (${q})`).run(...ids, ...ids);
    db.prepare(`DELETE FROM reviews WHERE chat_id IN (${q})`).run(...ids);
    db.prepare(`DELETE FROM review_questions WHERE chat_id IN (${q})`).run(...ids);
    db.prepare(`DELETE FROM messages WHERE chat_id IN (${q})`).run(...ids);
    // Children first: chats.parent_id references chats.
    db.prepare(`DELETE FROM chats WHERE id IN (${q}) AND parent_id IS NOT NULL`).run(...ids);
    db.prepare(`DELETE FROM chats WHERE id IN (${q})`).run(...ids);
  }
  db.close();
}

export function bookmarkRows(rootId: string) {
  const db = openDb();
  const rows = db.prepare('SELECT * FROM bookmarks WHERE root_chat_id = ?').all(rootId);
  db.close();
  return rows.map((r: { anchor: string }) => ({ ...r, anchor: JSON.parse(r.anchor) }));
}

/** German UI, light theme — one theme for the checks, all five by eye later. */
export async function prepare(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('syflo.appLanguage', 'de');
    // Every date section open: the seeded trees are older than "yesterday",
    // and a fresh browser closes those sections once by default.
    localStorage.setItem('syflo.sidebarOlderGroupsCollapsed', '1');
    localStorage.setItem('syflo.sidebarClosedSections', '[]');
  });
}

/**
 * Drag the bookmark symbol with the mouse to a point, in steps, so the
 * drop line can be checked mid-way. Returns after the pointer is released.
 */
export async function dragBookmark(page: Page, source: Locator, to: { x: number; y: number }, opts: { beforeDrop?: () => Promise<void>; cancel?: boolean } = {}) {
  const box = await source.boundingBox();
  if (!box) throw new Error('bookmark source has no box');
  const sx = box.x + box.width / 2;
  const sy = box.y + box.height / 2;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx + 10, sy + 10, { steps: 3 });
  await page.mouse.move(to.x, to.y, { steps: 12 });
  if (opts.beforeDrop) await opts.beforeDrop();
  if (opts.cancel) {
    await page.keyboard.press('Escape');
    await page.mouse.up();
    return;
  }
  await page.mouse.up();
}
