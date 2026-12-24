process.env.OPENAI_API_KEY = 'test-key-for-unit-tests';
const request = require('supertest');
const { createApp } = require('../server');
const { createDb } = require('../database');
const path = require('path');
const fs = require('fs');

const TEST_DB_PATH = path.join(__dirname, 'definitions.test.db');

let app;
let db;

beforeEach(() => {
  if (fs.existsSync(TEST_DB_PATH)) fs.unlinkSync(TEST_DB_PATH);
  db = createDb(TEST_DB_PATH);
  app = createApp(db);
  db.prepare(
    'INSERT INTO chats (id, title, created_at) VALUES (?, ?, ?)',
  ).run('root', 'A chat', '2026-07-01T00:00:00.000Z');
  db.prepare(
    "INSERT INTO messages (id, chat_id, role, content, created_at) VALUES (?, ?, 'assistant', ?, ?)",
  ).run('msg-1', 'root', 'model predictive control is a method', '2026-07-02T00:01:00.000Z');
  db.prepare(
    `INSERT INTO message_highlights (id, message_id, start_offset, end_offset, text, color, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run('mh-1', 'msg-1', 0, 24, 'model predictive control', 'blue', '2026-07-02T00:02:00.000Z', '2026-07-02T00:02:00.000Z');
});

afterEach(() => {
  db.close();
  if (fs.existsSync(TEST_DB_PATH)) fs.unlinkSync(TEST_DB_PATH);
});

// ADR-0017: the definition is remembered with the mark and goes with it.
describe('highlight definitions', () => {
  it('answers 404 before a definition is stored, then serves the stored text', async () => {
    await request(app).get('/api/definitions/highlight/chat/mh-1').expect(404);
    const put = await request(app)
      .put('/api/definitions/highlight/chat/mh-1')
      .send({ text: 'A control method that optimizes over a horizon.' })
      .expect(200);
    expect(put.body.text).toBe('A control method that optimizes over a horizon.');
    const got = await request(app).get('/api/definitions/highlight/chat/mh-1').expect(200);
    expect(got.body.text).toBe('A control method that optimizes over a horizon.');
  });

  it('overwrites on a second PUT and refuses an empty text or an unknown mark', async () => {
    await request(app).put('/api/definitions/highlight/chat/mh-1').send({ text: 'first' }).expect(200);
    await request(app).put('/api/definitions/highlight/chat/mh-1').send({ text: 'second' }).expect(200);
    const got = await request(app).get('/api/definitions/highlight/chat/mh-1').expect(200);
    expect(got.body.text).toBe('second');
    await request(app).put('/api/definitions/highlight/chat/mh-1').send({ text: '  ' }).expect(400);
    await request(app).put('/api/definitions/highlight/chat/nope').send({ text: 'x' }).expect(404);
    await request(app).put('/api/definitions/highlight/video/mh-1').send({ text: 'x' }).expect(400);
  });

  it('goes with the highlight: deleting the mark deletes its definition', async () => {
    await request(app).put('/api/definitions/highlight/chat/mh-1').send({ text: 'kept?' }).expect(200);
    await request(app).delete('/api/message-highlights/mh-1').expect(204);
    expect(db.prepare('SELECT COUNT(*) n FROM highlight_definitions').get().n).toBe(0);
  });
});
