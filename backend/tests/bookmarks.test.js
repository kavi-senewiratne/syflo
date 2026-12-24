/**
 * tests/bookmarks.test.js
 *
 * The bookmark (ADR-0022): one per tree, set/moved by PUT on any chat of the
 * tree, note by PATCH, checked off by DELETE, and the overview the coach
 * card shows — counted in code, never by a model.
 */

jest.mock('openai');

const request = require('supertest');
const path = require('path');
const fs = require('fs');
const { randomUUID } = require('crypto');
const { createApp } = require('../server');
const { createDb } = require('../database');

const TEST_DB_PATH = path.join(__dirname, 'bookmarks_test.db');

let app;
let db;

beforeEach(() => {
  if (fs.existsSync(TEST_DB_PATH)) fs.unlinkSync(TEST_DB_PATH);
  db = createDb(TEST_DB_PATH);
  require('../llm').setSetting(db, 'llm_provider', 'ollama');
  app = createApp(db);
});

afterEach(() => {
  db.close();
  if (fs.existsSync(TEST_DB_PATH)) fs.unlinkSync(TEST_DB_PATH);
});

function addMessage(chatId, role, content, at) {
  const id = randomUUID();
  db.prepare('INSERT INTO messages (id, chat_id, role, content, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(id, chatId, role, content, at);
  return id;
}
function createChat(title, parentId = null, at = '2026-12-01T09:00:00.000Z') {
  const id = randomUUID();
  db.prepare('INSERT INTO chats (id, title, parent_id, created_at) VALUES (?, ?, ?, ?)')
    .run(id, title, parentId, at);
  return id;
}

/** root (1 question on 12-01), branch A (2 questions on 12-10, 48 min apart). */
function buildTree() {
  const root = createChat('Safety filter paper');
  addMessage(root, 'user', 'Warum ein Filter?', '2026-12-01T09:00:00.000Z');
  addMessage(root, 'assistant', 'Because the controller alone can leave the safe set.', '2026-12-01T09:01:00.000Z');
  const a = createChat('Alpha and the boundary', root);
  const aQ1 = addMessage(a, 'user', 'Was ist alpha hier genau?', '2026-12-10T20:00:00.000Z');
  addMessage(a, 'assistant', 'Alpha scales how fast h may fall.', '2026-12-10T20:01:00.000Z');
  const aQ2 = addMessage(a, 'user', 'Und was passiert ohne alpha?', '2026-12-10T20:40:00.000Z');
  addMessage(a, 'assistant', 'Without alpha h could never decrease.', '2026-12-10T20:48:00.000Z');
  return { root, a, aQ1, aQ2 };
}

describe('PUT /api/chats/:chatId/bookmark', () => {
  test('creates the bookmark on the tree root, even from a branch', async () => {
    const { root, a, aQ1 } = buildTree();
    const res = await request(app)
      .put(`/api/chats/${a}/bookmark`)
      .send({ kind: 'chat', anchor: { afterMessageId: aQ1 }, note: 'weiter bei alpha' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      root_chat_id: root, chat_id: a, kind: 'chat', anchor: { afterMessageId: aQ1 }, note: 'weiter bei alpha',
    });
    expect(res.body.id).toBeTruthy();
  });

  test('a second drop MOVES the one bookmark and keeps its note', async () => {
    const { root, a, aQ1 } = buildTree();
    const first = (await request(app).put(`/api/chats/${a}/bookmark`)
      .send({ kind: 'chat', anchor: { afterMessageId: aQ1 }, note: 'meine Notiz' })).body;
    const moved = await request(app).put(`/api/chats/${root}/bookmark`)
      .send({ kind: 'pdf', anchor: { pageNumber: 3, y: 0.42 } });
    expect(moved.status).toBe(200);
    expect(moved.body.id).toBe(first.id);
    expect(moved.body).toMatchObject({ chat_id: root, kind: 'pdf', anchor: { pageNumber: 3, y: 0.42 }, note: 'meine Notiz' });
    expect(db.prepare('SELECT COUNT(*) AS n FROM bookmarks').get().n).toBe(1);
  });

  test('rejects an unknown kind, a malformed anchor and an unknown chat', async () => {
    const { a, aQ1 } = buildTree();
    expect((await request(app).put(`/api/chats/${a}/bookmark`).send({ kind: 'note', anchor: {} })).status).toBe(400);
    expect((await request(app).put(`/api/chats/${a}/bookmark`).send({ kind: 'pdf', anchor: { pageNumber: 0, y: 2 } })).status).toBe(400);
    expect((await request(app).put(`/api/chats/${a}/bookmark`).send({ kind: 'chat', anchor: { afterMessageId: 7 } })).status).toBe(400);
    expect((await request(app).put(`/api/chats/${a}/bookmark`).send({ kind: 'video', anchor: { startSeconds: -1 } })).status).toBe(400);
    expect((await request(app).put(`/api/chats/${a}/bookmark`).send({ kind: 'html', anchor: { anchor: 'x' } })).status).toBe(400);
    expect((await request(app).put('/api/chats/nope/bookmark').send({ kind: 'chat', anchor: { afterMessageId: aQ1 } })).status).toBe(404);
    expect((await request(app).put(`/api/chats/${a}/bookmark`).send({ kind: 'chat', anchor: { afterMessageId: null } })).status).toBe(201);
  });
});

describe('GET /api/bookmarks, PATCH, DELETE', () => {
  test('lists newest first, edits the note, and checking off removes the row', async () => {
    const { a, aQ1 } = buildTree();
    const other = createChat('Second tree');
    const b1 = (await request(app).put(`/api/chats/${a}/bookmark`).send({ kind: 'chat', anchor: { afterMessageId: aQ1 } })).body;
    db.prepare('UPDATE bookmarks SET updated_at = ? WHERE id = ?').run('2026-12-01T00:00:00.000Z', b1.id);
    const b2 = (await request(app).put(`/api/chats/${other}/bookmark`).send({ kind: 'video', anchor: { startSeconds: 61 } })).body;

    const list = await request(app).get('/api/bookmarks');
    expect(list.status).toBe(200);
    expect(list.body.map((b) => b.id)).toEqual([b2.id, b1.id]);
    expect(list.body[0].anchor).toEqual({ startSeconds: 61 });

    const patched = await request(app).patch(`/api/bookmarks/${b1.id}`).send({ note: 'bis hier gelesen' });
    expect(patched.status).toBe(200);
    expect(patched.body.note).toBe('bis hier gelesen');
    expect((await request(app).patch(`/api/bookmarks/${b1.id}`).send({ note: 3 })).status).toBe(400);

    expect((await request(app).delete(`/api/bookmarks/${b1.id}`)).status).toBe(204);
    expect((await request(app).delete(`/api/bookmarks/${b1.id}`)).status).toBe(404);
    expect(db.prepare('SELECT COUNT(*) AS n FROM bookmarks').get().n).toBe(1);
  });

  test('goes with its tree when the root chat is deleted', async () => {
    const other = createChat('Lonely tree');
    const b = (await request(app).put(`/api/chats/${other}/bookmark`).send({ kind: 'pdf', anchor: { pageNumber: 1, y: 0 } })).body;
    db.prepare('DELETE FROM chats WHERE id = ?').run(other);
    expect(db.prepare('SELECT * FROM bookmarks WHERE id = ?').get(b.id)).toBeUndefined();
  });
});

describe('GET /api/bookmarks/:id/overview', () => {
  test('counts the last day, names the last question and the branches to test', async () => {
    const { root, a, aQ1, aQ2 } = buildTree();
    const b = (await request(app).put(`/api/chats/${a}/bookmark`).send({ kind: 'chat', anchor: { afterMessageId: aQ1 } })).body;
    const res = await request(app).get(`/api/bookmarks/${b.id}/overview`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      title: 'Safety filter paper',
      lastDay: '2026-12-10',
      questionsThatDay: 2,
      minutes: 48,
      lastQuestion: { chatId: a, messageId: aQ2, text: 'Und was passiert ohne alpha?', branchTitle: 'Alpha and the boundary' },
      reviewChatId: a,
      dueCount: 0,
      candidateCount: 1,
      // Only the last session's branches: the root was asked on 2026-12-09.
      candidateIds: [a],
    });
    expect(root).toBeTruthy();
  });

  test('a PDF bookmark on the root quizzes the branch of the last question', async () => {
    const { root, a } = buildTree();
    const b = (await request(app).put(`/api/chats/${root}/bookmark`).send({ kind: 'pdf', anchor: { pageNumber: 2, y: 0.5 } })).body;
    const res = await request(app).get(`/api/bookmarks/${b.id}/overview`);
    // The root holds an answered question itself, so it is its own review chat.
    expect(res.body.reviewChatId).toBe(root);
    db.prepare('DELETE FROM messages WHERE chat_id = ?').run(root);
    const res2 = await request(app).get(`/api/bookmarks/${b.id}/overview`);
    expect(res2.body.reviewChatId).toBe(a);
  });

  test('an empty tree gives zeros, not an error', async () => {
    const lonely = createChat('Empty');
    const b = (await request(app).put(`/api/chats/${lonely}/bookmark`).send({ kind: 'chat', anchor: { afterMessageId: null } })).body;
    const res = await request(app).get(`/api/bookmarks/${b.id}/overview`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ lastDay: null, questionsThatDay: 0, minutes: 0, lastQuestion: null, reviewChatId: null, candidateCount: 0 });
    expect((await request(app).get('/api/bookmarks/nope/overview')).status).toBe(404);
  });
});
