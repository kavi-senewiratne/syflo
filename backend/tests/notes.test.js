process.env.OPENAI_API_KEY = 'test-key-for-unit-tests';
const request = require('supertest');
const { createApp } = require('../server');
const { createDb } = require('../database');
const path = require('path');
const fs = require('fs');

const TEST_DB_PATH = path.join(__dirname, 'notes.test.db');

let app;
let db;

// Fixture: a paper tree plus a video tree —
//   root (paper_id=paper-1, title "CB-MCTS paper")
//   └── branch-1 (one message msg-1)
//   video-root (video_id=v-1)
beforeEach(() => {
  if (fs.existsSync(TEST_DB_PATH)) fs.unlinkSync(TEST_DB_PATH);
  db = createDb(TEST_DB_PATH);
  app = createApp(db);

  db.prepare(
    'INSERT INTO papers (id, uploaded_at, pdf_path, status) VALUES (?, ?, ?, ?)',
  ).run('paper-1', '2026-07-01T00:00:00.000Z', '/dev/null', 'ready');
  db.prepare(
    'INSERT INTO chats (id, title, created_at, paper_id) VALUES (?, ?, ?, ?)',
  ).run('root', 'CB-MCTS paper', '2026-07-01T00:00:00.000Z', 'paper-1');
  db.prepare(
    'INSERT INTO chats (id, title, parent_id, created_at) VALUES (?, ?, ?, ?)',
  ).run('branch-1', 'entropy bonus', 'root', '2026-07-02T00:00:00.000Z');
  db.prepare(
    "INSERT INTO messages (id, chat_id, role, content, created_at) VALUES (?, ?, 'assistant', ?, ?)",
  ).run('msg-1', 'branch-1', 'the entropy bonus is annealed', '2026-07-02T00:01:00.000Z');

  db.prepare(
    `INSERT INTO videos (id, youtube_id, title, channel, duration_seconds, language, url, transcript, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run('v-1', 'abc123', 'Intro to LLMs', 'Karpathy', 3587, 'en', 'https://youtube.com/watch?v=abc123',
    '[00:00] Hi everyone.', '2026-07-03T00:00:00.000Z');
  db.prepare(
    'INSERT INTO chats (id, title, created_at, video_id) VALUES (?, ?, ?, ?)',
  ).run('video-root', 'Intro to LLMs', '2026-07-03T00:00:00.000Z', 'v-1');
});

afterEach(() => {
  db.close();
  for (const f of [TEST_DB_PATH, `${TEST_DB_PATH}-wal`, `${TEST_DB_PATH}-shm`]) {
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }
});

async function createPdfHighlight() {
  const res = await request(app).post('/api/papers/paper-1/highlights').send({
    color: 'yellow', text: 'CB-MCTS', pageNumber: 3,
    rects: [{ left: 10, top: 20, width: 100, height: 14 }],
  });
  expect(res.status).toBe(201);
  return res.body;
}

async function createChatHighlight() {
  const res = await request(app).post('/api/chats/branch-1/message-highlights').send({
    messageId: 'msg-1', color: 'orange', text: 'annealed', startOffset: 22, endOffset: 30,
  });
  expect(res.status).toBe(201);
  return res.body;
}

async function createTranscriptHighlight() {
  const res = await request(app).post('/api/videos/v-1/transcript-highlights').send({
    color: 'pink', text: 'Hi everyone', startOffset: 8, endOffset: 19, startSeconds: 0,
  });
  expect(res.status).toBe(201);
  return res.body;
}

const putNote = (kind, id, body) => request(app).put(`/api/notes/highlight/${kind}/${id}`).send(body);

describe('PUT /api/notes/highlight/:kind/:id', () => {
  test('creates, then updates in place (one note per highlight)', async () => {
    const hl = await createPdfHighlight();
    const first = await putNote('pdf', hl.id, { chatId: 'root', text: '  check eq. 12 ' });
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({
      chatId: 'root', highlightKind: 'pdf', highlightId: hl.id, anchorMessageId: null, text: 'check eq. 12',
    });
    expect(typeof first.body.id).toBe('string');
    expect(first.body.createdAt).toBeTruthy();

    const second = await putNote('pdf', hl.id, { chatId: 'root', text: 'rederive eq. 12' });
    expect(second.status).toBe(200);
    expect(second.body.id).toBe(first.body.id);
    expect(second.body.text).toBe('rederive eq. 12');
    expect(db.prepare('SELECT COUNT(*) AS n FROM notes').get().n).toBe(1);
  });

  test('empty text deletes the note and answers 204', async () => {
    const hl = await createPdfHighlight();
    await putNote('pdf', hl.id, { chatId: 'root', text: 'x' });
    const res = await putNote('pdf', hl.id, { chatId: 'root', text: '   ' });
    expect(res.status).toBe(204);
    expect(db.prepare('SELECT COUNT(*) AS n FROM notes').get().n).toBe(0);
    // Emptying a highlight that never had a note is a no-op, not an error.
    expect((await putNote('pdf', hl.id, { chatId: 'root', text: '' })).status).toBe(204);
  });

  test('rejects unknown kinds, chats and highlights', async () => {
    const hl = await createPdfHighlight();
    expect((await putNote('sticker', hl.id, { chatId: 'root', text: 'x' })).status).toBe(400);
    expect((await putNote('pdf', hl.id, { text: 'x' })).status).toBe(400);
    expect((await putNote('pdf', hl.id, { chatId: 'nope', text: 'x' })).status).toBe(404);
    expect((await putNote('pdf', 'nope', { chatId: 'root', text: 'x' })).status).toBe(404);
    // The kind must match the table the id lives in.
    expect((await putNote('chat', hl.id, { chatId: 'root', text: 'x' })).status).toBe(404);
  });
});

describe('free notes (/note)', () => {
  test('POST stores the note with its anchor message', async () => {
    const res = await request(app).post('/api/chats/branch-1/notes').send({
      text: 'robust variant for chapter 4', anchorMessageId: 'msg-1',
    });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      chatId: 'branch-1', highlightKind: null, highlightId: null,
      anchorMessageId: 'msg-1', text: 'robust variant for chapter 4',
    });
  });

  test('a foreign or stale anchor is stored as null', async () => {
    const res = await request(app).post('/api/chats/root/notes').send({
      text: 'first thought', anchorMessageId: 'msg-1',
    });
    expect(res.status).toBe(201);
    expect(res.body.anchorMessageId).toBeNull();
  });

  test('rejects empty text and unknown chats', async () => {
    expect((await request(app).post('/api/chats/root/notes').send({ text: ' ' })).status).toBe(400);
    expect((await request(app).post('/api/chats/nope/notes').send({ text: 'x' })).status).toBe(404);
  });

  test('GET /api/chats/:id/notes lists only the free notes of that chat, oldest first', async () => {
    const hl = await createChatHighlight();
    await putNote('chat', hl.id, { chatId: 'branch-1', text: 'on a highlight' });
    await request(app).post('/api/chats/branch-1/notes').send({ text: 'one' });
    await request(app).post('/api/chats/branch-1/notes').send({ text: 'two' });
    await request(app).post('/api/chats/root/notes').send({ text: 'elsewhere' });
    const res = await request(app).get('/api/chats/branch-1/notes');
    expect(res.status).toBe(200);
    expect(res.body.map((n) => n.text)).toEqual(['one', 'two']);
    expect((await request(app).get('/api/chats/nope/notes')).status).toBe(404);
  });
});

describe('PATCH / DELETE /api/notes/:id', () => {
  test('edits the text, empties to delete, 404 when gone', async () => {
    const created = (await request(app).post('/api/chats/root/notes').send({ text: 'draft' })).body;
    const edited = await request(app).patch(`/api/notes/${created.id}`).send({ text: 'final' });
    expect(edited.status).toBe(200);
    expect(edited.body.text).toBe('final');
    expect(edited.body.updatedAt >= created.updatedAt).toBe(true);
    const emptied = await request(app).patch(`/api/notes/${created.id}`).send({ text: '' });
    expect(emptied.status).toBe(204);
    expect((await request(app).patch(`/api/notes/${created.id}`).send({ text: 'x' })).status).toBe(404);
    expect((await request(app).delete(`/api/notes/${created.id}`)).status).toBe(404);
  });

  test('DELETE removes a note', async () => {
    const created = (await request(app).post('/api/chats/root/notes').send({ text: 'bye' })).body;
    expect((await request(app).delete(`/api/notes/${created.id}`)).status).toBe(204);
    expect(db.prepare('SELECT COUNT(*) AS n FROM notes').get().n).toBe(0);
  });
});

describe('GET /api/notes (the all-notes page)', () => {
  test('carries root, quote and location per kind, newest first', async () => {
    const pdfHl = await createPdfHighlight();
    const chatHl = await createChatHighlight();
    const trHl = await createTranscriptHighlight();
    await putNote('pdf', pdfHl.id, { chatId: 'root', text: 'pdf note' });
    await putNote('chat', chatHl.id, { chatId: 'branch-1', text: 'chat note' });
    await putNote('transcript', trHl.id, { chatId: 'video-root', text: 'video note' });
    const free = (await request(app).post('/api/chats/branch-1/notes').send({
      text: 'free note', anchorMessageId: 'msg-1',
    })).body;

    const res = await request(app).get('/api/notes');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(4);
    // Newest first — the free note was written last.
    expect(res.body[0].id).toBe(free.id);

    const byText = Object.fromEntries(res.body.map((n) => [n.text, n]));
    expect(byText['pdf note']).toMatchObject({
      chatId: 'root', chatTitle: 'CB-MCTS paper',
      rootChatId: 'root', rootTitle: 'CB-MCTS paper', rootKind: 'pdf',
      highlightKind: 'pdf', highlightId: pdfHl.id, color: 'yellow',
      quote: 'CB-MCTS', location: { pageNumber: 3 },
    });
    // A note made in a branch resolves to the tree ROOT.
    expect(byText['chat note']).toMatchObject({
      chatId: 'branch-1', chatTitle: 'entropy bonus',
      rootChatId: 'root', rootTitle: 'CB-MCTS paper', rootKind: 'pdf',
      highlightKind: 'chat', highlightId: chatHl.id, color: 'orange',
      quote: 'annealed',
      location: { messageId: 'msg-1', startOffset: 22, endOffset: 30, chatTitle: 'entropy bonus' },
    });
    expect(byText['video note']).toMatchObject({
      rootChatId: 'video-root', rootKind: 'video',
      highlightKind: 'transcript', color: 'pink', quote: 'Hi everyone',
      location: { startSeconds: 0, source: 'transcript' },
    });
    expect(byText['free note']).toMatchObject({
      chatId: 'branch-1', rootChatId: 'root', rootKind: 'pdf',
      highlightKind: null, highlightId: null, color: null, quote: null, location: null,
      anchorMessageId: 'msg-1',
    });
    expect(byText['free note'].createdAt).toBeTruthy();
  });

  test('is empty without notes', async () => {
    const res = await request(app).get('/api/notes');
    expect(res.body).toEqual([]);
  });
});

describe('integration with highlights', () => {
  test('tree-highlights carries the note of each mark (null without one)', async () => {
    const pdfHl = await createPdfHighlight();
    const chatHl = await createChatHighlight();
    await putNote('pdf', pdfHl.id, { chatId: 'root', text: 'pdf note' });
    const res = await request(app).get('/api/chats/branch-1/tree-highlights');
    expect(res.status).toBe(200);
    const pdfItem = res.body.find((i) => i.id === pdfHl.id);
    const chatItem = res.body.find((i) => i.id === chatHl.id);
    expect(pdfItem.note).toBe('pdf note');
    expect(chatItem.note).toBeNull();
  });

  test('deleting a highlight deletes its note', async () => {
    const pdfHl = await createPdfHighlight();
    const chatHl = await createChatHighlight();
    const trHl = await createTranscriptHighlight();
    await putNote('pdf', pdfHl.id, { chatId: 'root', text: 'a' });
    await putNote('chat', chatHl.id, { chatId: 'branch-1', text: 'b' });
    await putNote('transcript', trHl.id, { chatId: 'video-root', text: 'c' });
    expect(db.prepare('SELECT COUNT(*) AS n FROM notes').get().n).toBe(3);
    expect((await request(app).delete(`/api/highlights/${pdfHl.id}`)).status).toBe(204);
    expect((await request(app).delete(`/api/message-highlights/${chatHl.id}`)).status).toBe(204);
    expect((await request(app).delete(`/api/transcript-highlights/${trHl.id}`)).status).toBe(204);
    expect(db.prepare('SELECT COUNT(*) AS n FROM notes').get().n).toBe(0);
  });

  test('deleting the chat cascades to its notes (free and highlight notes alike)', async () => {
    const chatHl = await createChatHighlight();
    await putNote('chat', chatHl.id, { chatId: 'branch-1', text: 'on a mark' });
    await request(app).post('/api/chats/branch-1/notes').send({ text: 'gone with the chat' });
    expect(db.prepare('SELECT COUNT(*) AS n FROM notes').get().n).toBe(2);
    expect((await request(app).delete('/api/chats/branch-1')).status).toBe(200);
    expect(db.prepare('SELECT COUNT(*) AS n FROM notes').get().n).toBe(0);
  });
});
