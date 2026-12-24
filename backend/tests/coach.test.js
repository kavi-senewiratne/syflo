/**
 * tests/coach.test.js
 *
 * The learning map (ADR-0020): /api/coach routes and the pure logic in
 * coach.js. The OpenAI SDK is mocked as in explain.test.js, the local
 * provider is active, so every "model" answer is scripted here.
 */

jest.mock('openai');
const OpenAI = require('openai');

const request = require('supertest');
const path = require('path');
const fs = require('fs');
const { randomUUID } = require('crypto');
const { createApp } = require('../server');
const { createDb } = require('../database');
const coach = require('../coach');

const TEST_DB_PATH = path.join(__dirname, 'coach_test.db');

let app;
let db;
let mockCreate;

const json = (obj) => ({ choices: [{ message: { content: JSON.stringify(obj) } }] });

beforeEach(() => {
  mockCreate = jest.fn();
  OpenAI.mockImplementation(() => ({ chat: { completions: { create: mockCreate } } }));
  if (fs.existsSync(TEST_DB_PATH)) fs.unlinkSync(TEST_DB_PATH);
  db = createDb(TEST_DB_PATH);
  require('../llm').setSetting(db, 'llm_provider', 'ollama');
  app = createApp(db);
});

afterEach(() => {
  db.close();
  if (fs.existsSync(TEST_DB_PATH)) fs.unlinkSync(TEST_DB_PATH);
});

// ─── Fixture: one tree with a root and three branches ───────────────────────

let clock = 0;
function addMessage(chatId, role, content, date = '2026-11-20') {
  const id = randomUUID();
  // Ascending timestamps inside one day keep the order deterministic.
  const createdAt = `${date}T10:${String(clock++ % 60).padStart(2, '0')}:00.000Z`;
  db.prepare('INSERT INTO messages (id, chat_id, role, content, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(id, chatId, role, content, createdAt);
  return id;
}

// Straight into the table: POST /api/chats with a parent_id starts the eager
// ancestor summary (a model call of its own) that would pollute the mock.
async function createChat(title, parentId = null) {
  const id = randomUUID();
  const createdAt = `2026-11-19T09:${String(clock++ % 60).padStart(2, '0')}:00.000Z`;
  db.prepare('INSERT INTO chats (id, title, parent_id, created_at) VALUES (?, ?, ?, ?)')
    .run(id, title, parentId, createdAt);
  return id;
}

/**
 * root: 1 question; A: 2 questions (one "was ist"); B: 1 question with a
 * failed marker and then a real answer; C: no questions. A has a child A1.
 */
async function buildTree() {
  clock = 0;
  const root = await createChat('Safety filter paper');
  const rootQ = addMessage(root, 'user', 'Warum braucht man überhaupt einen Filter?');
  addMessage(root, 'assistant', 'Because the controller alone can leave the safe set.');
  const a = await createChat('Alpha and the boundary', root);
  const aQ1 = addMessage(a, 'user', 'Was ist alpha hier genau?', '2026-11-21');
  addMessage(a, 'assistant', 'Alpha is a class K function that scales how fast h may fall.', '2026-11-21');
  const aQ2 = addMessage(a, 'user', 'Und was passiert ohne alpha statt mit?', '2026-11-22');
  addMessage(a, 'assistant', 'Without alpha h could never decrease, so you could never approach the boundary.', '2026-11-22');
  const b = await createChat('Worst-case disturbance', root);
  const bQ = addMessage(b, 'user', 'Wieso ein min über d und kein max?');
  addMessage(b, 'assistant', '*Failed*');
  addMessage(b, 'assistant', 'The min picks the worst disturbance for the safety condition.');
  const c = await createChat('Discrete-time model', root);
  addMessage(c, 'assistant', 'A branch without a question.');
  const a1 = await createChat('Class K functions', a);
  const a1Q = addMessage(a1, 'user', 'Was bedeutet class K?');
  addMessage(a1, 'assistant', 'Strictly increasing and zero at zero.');
  db.prepare('UPDATE chats SET outcome = ? WHERE id = ?').run('alpha bounds the descent of h', a);
  return { root, a, b, c, a1, rootQ, aQ1, aQ2, bQ, a1Q };
}

// ─── Pure functions ──────────────────────────────────────────────────────────

describe('coach.js – pure functions', () => {
  describe('verdictFor', () => {
    const claims = ['one', 'two', 'three'];
    const statuses = (...s) => s.map((status, i) => ({ id: `K${i + 1}`, status }));

    it('gates answers under four words as wrong without looking at claims', () => {
      expect(verdict(3, statuses('covered', 'covered', 'covered')))
        .toEqual({ verdict: 'wrong', covered: 0, intervalDays: 1 });
    });
    it('is wrong on any contradiction', () => {
      expect(verdict(10, statuses('covered', 'contradicts', 'covered')))
        .toEqual({ verdict: 'wrong', covered: 2, intervalDays: 1 });
    });
    it('is right with every claim covered (7 days)', () => {
      expect(verdict(10, statuses('covered', 'covered', 'covered')))
        .toEqual({ verdict: 'right', covered: 3, intervalDays: 7 });
    });
    it('is partial from half the claims up (3 days)', () => {
      expect(verdict(10, statuses('covered', 'covered', 'missing')))
        .toEqual({ verdict: 'partial', covered: 2, intervalDays: 3 });
    });
    it('is wrong below half', () => {
      expect(verdict(10, statuses('covered', 'missing', 'missing')))
        .toEqual({ verdict: 'wrong', covered: 1, intervalDays: 1 });
    });

    function verdict(answerWordCount, perClaim) {
      return coach.verdictFor({ claims, perClaim, answerWordCount });
    }
  });

  describe('computeStats', () => {
    const tree = {
      branches: [
        { id: 'B0', questions: [{ text: 'Why does it work?', date: '2026-11-20' }] },
        {
          id: 'B1',
          questions: [
            { text: 'Was ist alpha?', date: '2026-11-21' },
            { text: 'What does class K mean here?', date: '2026-11-21' },
            { text: 'Unterschied zu HJ statt CBF?', date: '2026-11-22' },
          ],
        },
        { id: 'B2', questions: [] },
      ],
      questionCount: 4,
    };
    it('counts in code: totals, evenings, question types, per branch', () => {
      expect(coach.computeStats(tree)).toEqual({
        questionCount: 4,
        branchCount: 3,
        evenings: 3,
        whatIsCount: 2,
        whyCount: 1,
        compareCount: 1,
        perBranch: [{ id: 'B0', questions: 1 }, { id: 'B1', questions: 3 }, { id: 'B2', questions: 0 }],
        mostAskedBranch: 'B1',
      });
    });
  });

  it('nextDueAt adds whole days', () => {
    expect(coach.nextDueAt(new Date('2026-12-05T10:00:00.000Z'), 3)).toBe('2026-12-08T10:00:00.000Z');
  });

  it('parseJsonObject tolerates fences and prose around the object', () => {
    expect(coach.parseJsonObject('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(coach.parseJsonObject('Here you go: {"a":1} done.')).toEqual({ a: 1 });
    expect(() => coach.parseJsonObject('no json here')).toThrow('coach-no-json');
  });
});

// ─── loadTree ────────────────────────────────────────────────────────────────

describe('coach.loadTree', () => {
  it('numbers branches in tree order and questions globally, skipping failed markers', async () => {
    const t = await buildTree();
    const tree = coach.loadTree(db, t.root);
    expect(tree.branches.map((b) => [b.id, b.chatId, b.parentId, b.depth])).toEqual([
      ['B0', t.root, null, 0],
      ['B1', t.a, 'B0', 1],
      ['B2', t.a1, 'B1', 2],
      ['B3', t.b, 'B0', 1],
      ['B4', t.c, 'B0', 1],
    ]);
    expect(tree.questionCount).toBe(5);
    const b3 = tree.branches[3];
    expect(b3.questions).toHaveLength(1);
    expect(b3.questions[0].id).toBe('Q5');
    expect(b3.questions[0].answer).toContain('worst disturbance');
    expect(b3.firstAnswer).toContain('worst disturbance');
    expect(tree.branches[1].outcome).toBe('alpha bounds the descent of h');
  });
});

// ─── GET /api/coach/:rootId ──────────────────────────────────────────────────

describe('GET /api/coach/:rootId', () => {
  it('is empty on a fresh tree; candidates are the branches with a question', async () => {
    const t = await buildTree();
    const res = await request(app).get(`/api/coach/${t.root}`);
    expect(res.status).toBe(200);
    expect(res.body.messages).toEqual([]);
    expect(res.body.links).toEqual([]);
    expect(res.body.reviews).toEqual([]);
    expect(res.body.due).toEqual([]);
    // Tree order, never the root, never the question-less branch C.
    expect(res.body.candidates).toEqual([t.a, t.a1, t.b]);
  });

  it('404s for an unknown id and for a branch', async () => {
    const t = await buildTree();
    expect((await request(app).get('/api/coach/nope')).status).toBe(404);
    expect((await request(app).get(`/api/coach/${t.a}`)).status).toBe(404);
  });
});

// ─── POST /api/coach/:rootId/ask ─────────────────────────────────────────────

describe('POST /api/coach/:rootId/ask', () => {
  it('rejects a bad kind and a free question without text', async () => {
    const t = await buildTree();
    expect((await request(app).post(`/api/coach/${t.root}/ask`).send({ kind: 'nope' })).status).toBe(400);
    expect((await request(app).post(`/api/coach/${t.root}/ask`).send({ kind: 'free' })).status).toBe(400);
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('unsure: stores both rows, maps real ids and drops invented ones', async () => {
    const t = await buildTree();
    mockCreate.mockResolvedValue(json({
      intro: 'Zwei Stellen.',
      cards: [
        { title: 'Alpha zweimal', sub: 'Du hast zweimal nach alpha gefragt.', evidenceQuestions: ['Q2', 'Q99'], branch: 'B1' },
        { title: 'Erfunden', sub: 'Nichts dahinter.', evidenceQuestions: ['Q77'], branch: 'B42' },
      ],
      outro: 'Fang bei alpha an.',
      actions: [{ kind: 'quiz', branch: 'B1' }, { kind: 'quiz', branch: 'B99' }],
    }));

    const res = await request(app).post(`/api/coach/${t.root}/ask`).send({ kind: 'unsure', language: 'de' });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ role: 'user', kind: 'unsure', content: 'Wo war ich unsicher?' });
    const a = res.body.assistant;
    expect(a.role).toBe('assistant');
    expect(a.content.intro).toBe('Zwei Stellen.');
    expect(a.content.cards).toHaveLength(2);
    expect(a.content.cards[0].chatId).toBe(t.a);
    expect(a.content.cards[0].evidence).toEqual([
      { messageId: t.aQ1, chatId: t.a, text: 'Was ist alpha hier genau?', date: '2026-11-21' },
    ]);
    expect(a.content.cards[1].chatId).toBeNull();
    expect(a.content.cards[1].evidence).toEqual([]);
    expect(a.content.actions).toEqual([{ kind: 'quiz', chatId: t.a }]);

    // The call: thinking off, JSON mode, German answer, ids in the prompt.
    const call = mockCreate.mock.calls[0][0];
    expect(call.reasoning_effort).toBe('none');
    expect(call.response_format).toEqual({ type: 'json_object' });
    expect(call.messages[0].content).toContain('German');
    expect(call.messages[1].content).toContain('Q2 [B1, 2026-11-21]');

    // Stored: user text plain, assistant content as JSON.
    const rows = db.prepare('SELECT role, kind, content FROM coach_messages ORDER BY created_at').all();
    expect(rows.map((r) => r.role)).toEqual(['user', 'assistant']);
    expect(JSON.parse(rows[1].content).cards[0].evidence[0].messageId).toBe(t.aQ1);

    // The GET returns the assistant content parsed.
    const get = await request(app).get(`/api/coach/${t.root}`);
    expect(get.body.messages[1].content.cards[0].chatId).toBe(t.a);
  });

  it('tips: hands the computed counts to the model and drops cards with foreign numbers', async () => {
    const t = await buildTree();
    mockCreate.mockResolvedValue(json({
      intro: 'Drei Tipps.',
      cards: [
        { title: 'Mehr Warum', sub: '2 von 5 Fragen waren Was-ist-Fragen.', action: 'Frag beim nächsten Mal warum.', evidenceQuestions: ['Q2'] },
        { title: 'Erfunden', sub: '23 von 46 Fragen.', action: 'Egal.', evidenceQuestions: ['Q2'] },
      ],
      outro: '',
      actions: [],
    }));

    const res = await request(app).post(`/api/coach/${t.root}/ask`).send({ kind: 'tips', language: 'en' });
    expect(res.status).toBe(200);
    expect(res.body.user.content).toBe('How do I learn better?');
    const prompt = mockCreate.mock.calls[0][0].messages[1].content;
    expect(prompt).toContain('asked 5 questions in total');
    expect(prompt).toContain('2 of them are "what is" questions');
    expect(prompt).toContain('2 are "why" questions');
    expect(mockCreate.mock.calls[0][0].messages[0].content).toContain('English');
    const cards = res.body.assistant.content.cards;
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ title: 'Mehr Warum', action: 'Frag beim nächsten Mal warum.', chatId: t.a });
  });

  it('patterns: maps the quote id to a message, keeps the "how to think with it" line', async () => {
    const t = await buildTree();
    mockCreate.mockResolvedValue(json({
      intro: '', outro: '',
      cards: [{ title: 'Worst case first', sub: 'B3.', action: 'Ask what breaks first.', evidenceQuestions: [], quote: 'Q5', branch: 'B3' }],
    }));
    const res = await request(app).post(`/api/coach/${t.root}/ask`).send({ kind: 'patterns' });
    expect(res.status).toBe(200);
    expect(res.body.assistant.content.cards[0].quote).toMatchObject({ messageId: t.bQ, chatId: t.b });
    expect(res.body.assistant.content.cards[0].action).toBe('Ask what breaks first.');
  });

  it('patterns: asks for ways of reasoning, not terms, and shows the model each branch\'s first answer', async () => {
    const t = await buildTree();
    mockCreate.mockResolvedValue(json({ intro: '', outro: '', cards: [] }));
    const res = await request(app).post(`/api/coach/${t.root}/ask`).send({ kind: 'patterns' });
    expect(res.status).toBe(200);
    const prompt = mockCreate.mock.calls[0][0].messages[1].content;
    expect(prompt).toContain('first answer:');
    expect(prompt).toContain('WAY OF REASONING');
    expect(prompt).toContain('NEVER a term, concept, method name or fact');
    expect(prompt).toContain('"action":"one sentence: how to think with it"');
  });

  it('free: passes the question and the previous conversation, stores the question as user row', async () => {
    const t = await buildTree();
    mockCreate.mockResolvedValueOnce(json({ intro: 'Erste Antwort.', cards: [{ title: 'Karte eins', sub: '', branch: 'B1' }], outro: '' }));
    await request(app).post(`/api/coach/${t.root}/ask`).send({ kind: 'unsure' });
    mockCreate.mockResolvedValueOnce(json({ intro: 'Antwort.', cards: [], outro: '' }));
    const res = await request(app).post(`/api/coach/${t.root}/ask`).send({ kind: 'free', question: 'Welche Stelle zuerst?' });
    expect(res.status).toBe(200);
    expect(res.body.user.content).toBe('Welche Stelle zuerst?');
    expect(res.body.assistant.content).toEqual({ intro: 'Antwort.', cards: [], outro: '', actions: [] });
    const prompt = mockCreate.mock.calls[1][0].messages[1].content;
    expect(prompt).toContain('THE LEARNER NOW ASKS: Welche Stelle zuerst?');
    expect(prompt).toContain('coach: Erste Antwort. [Karte eins]');
  });

  it('stores nothing when the model fails or returns no JSON', async () => {
    const t = await buildTree();
    mockCreate.mockRejectedValueOnce(new Error('connect ECONNREFUSED 127.0.0.1:11434'));
    let res = await request(app).post(`/api/coach/${t.root}/ask`).send({ kind: 'unsure' });
    expect(res.status).toBe(500);
    expect(res.body.error).toContain('ECONNREFUSED');
    mockCreate.mockResolvedValueOnce({ choices: [{ message: { content: 'not json' } }] });
    res = await request(app).post(`/api/coach/${t.root}/ask`).send({ kind: 'unsure' });
    expect(res.status).toBe(500);
    expect(res.body.error).toBe('coach-no-json');
    expect(db.prepare('SELECT COUNT(*) AS n FROM coach_messages').get().n).toBe(0);
    // Both failures are on the meter under their own kind.
    const usage = db.prepare('SELECT kind, outcome FROM usage_log').all();
    expect(usage).toEqual([{ kind: 'coach', outcome: 'failed' }, { kind: 'coach', outcome: 'failed' }]);
  });
});

// ─── Links ───────────────────────────────────────────────────────────────────

describe('links', () => {
  it('propose: keeps only pairs that are not parent–child, not "beide", not already judged', async () => {
    const t = await buildTree();
    // A1 and C are already rejected (in reversed order).
    await request(app).post(`/api/coach/${t.root}/links`)
      .send({ aChatId: t.c, bChatId: t.a1, label: 'old', state: 'rejected' });
    mockCreate.mockResolvedValue(json({
      links: [
        { a: 'B1', b: 'B2', label: 'A1 ist Spezialfall von A', evidence: 'parent-child' },
        { a: 'B1', b: 'B3', label: 'beide beschreiben eine sichere Menge', evidence: 'flat' },
        { a: 'B3', b: 'B4', label: 'Worst case braucht das diskrete Modell', evidence: 'the min over d' },
        { a: 'B2', b: 'B4', label: 'A1 ersetzt C, wenn stetig', evidence: 'already rejected' },
        { a: 'B3', b: 'B3', label: 'self', evidence: '' },
        { a: 'B3', b: 'B77', label: 'invented', evidence: '' },
      ],
    }));
    const res = await request(app).post(`/api/coach/${t.root}/links/propose`).send({ language: 'de' });
    expect(res.status).toBe(200);
    expect(res.body.proposals).toEqual([
      { aChatId: t.b, bChatId: t.c, label: 'Worst case braucht das diskrete Modell', evidence: 'the min over d' },
    ]);
    // The root is not part of the branch lines, first answers are.
    const prompt = mockCreate.mock.calls[0][0].messages[1].content;
    expect(prompt).not.toContain('B0 ');
    expect(prompt).toContain('first answer: Alpha is a class K function');
    expect(db.prepare('SELECT COUNT(*) AS n FROM links').get().n).toBe(1); // proposals are not stored
  });

  it('confirm then reject the same pair reversed leaves one row, rejected', async () => {
    const t = await buildTree();
    const first = await request(app).post(`/api/coach/${t.root}/links`)
      .send({ aChatId: t.a, bChatId: t.b, label: 'A braucht B für d', state: 'confirmed' });
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({ a_chat_id: t.a, b_chat_id: t.b, state: 'confirmed', root_chat_id: t.root });
    let get = await request(app).get(`/api/coach/${t.root}`);
    expect(get.body.links).toHaveLength(1);

    const second = await request(app).post(`/api/coach/${t.root}/links`)
      .send({ aChatId: t.b, bChatId: t.a, label: 'A braucht B für d', state: 'rejected' });
    expect(second.status).toBe(201);
    const rows = db.prepare('SELECT * FROM links').all();
    expect(rows).toHaveLength(1);
    expect(rows[0].state).toBe('rejected');
    get = await request(app).get(`/api/coach/${t.root}`);
    expect(get.body.links).toEqual([]); // rejected rows are not listed
  });

  it('validates state, tree membership and self pairs', async () => {
    const t = await buildTree();
    const other = await createChat('Another tree');
    const post = (body) => request(app).post(`/api/coach/${t.root}/links`).send(body);
    expect((await post({ aChatId: t.a, bChatId: t.b, label: 'x', state: 'maybe' })).status).toBe(400);
    expect((await post({ aChatId: t.a, bChatId: other, label: 'x', state: 'confirmed' })).status).toBe(400);
    expect((await post({ aChatId: t.a, bChatId: t.a, label: 'x', state: 'confirmed' })).status).toBe(400);
  });

  it('PATCH relabels, DELETE removes', async () => {
    const t = await buildTree();
    const { body } = await request(app).post(`/api/coach/${t.root}/links`)
      .send({ aChatId: t.a, bChatId: t.b, label: 'old', state: 'confirmed' });
    const patched = await request(app).patch(`/api/coach/links/${body.id}`).send({ label: 'new label' });
    expect(patched.status).toBe(200);
    expect(patched.body.label).toBe('new label');
    expect((await request(app).delete(`/api/coach/links/${body.id}`)).status).toBe(204);
    expect((await request(app).delete(`/api/coach/links/${body.id}`)).status).toBe(404);
  });
});

// ─── Review ──────────────────────────────────────────────────────────────────

describe('review', () => {
  it('GET asks the model for ONE quiz question from the picked exchange and keeps it (§11 B)', async () => {
    const t = await buildTree();
    mockCreate.mockResolvedValueOnce(json({ question: 'Warum ein min über die Störung d?', pattern: 'Frag, wer die Variable wählt: Gegner minimieren, Regler maximieren.' }));
    const res = await request(app).get(`/api/coach/review/${t.b}?language=de`);
    expect(res.body.question).toEqual({
      messageId: t.bQ,
      text: 'Warum ein min über die Störung d?',
      original: 'Wieso ein min über d und kein max?',
      answer: 'The min picks the worst disturbance for the safety condition.',
      pattern: 'Frag, wer die Variable wählt: Gegner minimieren, Regler maximieren.',
      date: '2026-11-20',
      generated: true,
    });
    expect(mockCreate.mock.calls[0][0].messages[1].content).toContain('thinking pattern');
    const prompt = mockCreate.mock.calls[0][0].messages[1].content;
    expect(prompt).toContain('Worst-case disturbance');
    expect(prompt).toContain('The min picks the worst disturbance');
    // Second open: the stored question, no second model call.
    const again = await request(app).get(`/api/coach/review/${t.b}?language=de`);
    expect(again.body.question.text).toBe('Warum ein min über die Störung d?');
    expect(again.body.question.pattern).toBe('Frag, wer die Variable wählt: Gegner minimieren, Regler maximieren.');
    expect(mockCreate).toHaveBeenCalledTimes(1);
    // A stored question from before the pattern existed is made afresh.
    db.prepare('UPDATE review_questions SET pattern = NULL').run();
    mockCreate.mockResolvedValueOnce(json({ question: 'Warum ein min über die Störung d?', pattern: 'Neu gemacht.' }));
    expect((await request(app).get(`/api/coach/review/${t.b}?language=de`)).body.question.pattern).toBe('Neu gemacht.');
    expect(mockCreate).toHaveBeenCalledTimes(2);
    expect(db.prepare('SELECT COUNT(*) AS n FROM review_questions').get().n).toBe(1);
    expect((await request(app).get(`/api/coach/review/${t.c}`)).body.question).toBeNull();
    expect((await request(app).get('/api/coach/review/nope')).status).toBe(404);
  });

  it('GET falls back to the learner\'s own words when the model fails, and stores nothing', async () => {
    const t = await buildTree();
    mockCreate.mockRejectedValueOnce(new Error('ollama down'));
    const res = await request(app).get(`/api/coach/review/${t.b}?language=de`);
    expect(res.status).toBe(200);
    expect(res.body.question).toMatchObject({ messageId: t.bQ, text: 'Wieso ein min über d und kein max?', generated: false });
    expect(db.prepare('SELECT COUNT(*) AS n FROM review_questions').get().n).toBe(0);
  });

  it('GET makes a new question when the picked message changed', async () => {
    const t = await buildTree();
    mockCreate.mockResolvedValueOnce(json({ question: 'Erste Frage?', pattern: 'p' }));
    await request(app).get(`/api/coach/review/${t.b}?language=de`);
    // A later, longer exchange becomes the pick.
    addMessage(t.b, 'user', 'Und was ist mit dem max über u?', '2026-11-25');
    addMessage(t.b, 'assistant', 'The max over u is the controller doing its best; the min over d the disturbance doing its worst. Together they form the Isaacs condition.', '2026-11-25');
    mockCreate.mockResolvedValueOnce(json({ question: 'Zweite Frage?', pattern: 'p' }));
    const res = await request(app).get(`/api/coach/review/${t.b}?language=de`);
    expect(res.body.question.text).toBe('Zweite Frage?');
    expect(mockCreate).toHaveBeenCalledTimes(2);
  });

  it('a two-word answer is wrong (1 day) without a model call', async () => {
    const t = await buildTree();
    const res = await request(app).post(`/api/coach/review/${t.a}/answer`)
      .send({ messageId: t.aQ1, answer: 'Keine Ahnung.' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ verdict: 'wrong', covered: 0, total: 0, missing: '', intervalDays: 1, claims: [] });
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('full coverage is right (7 days); a contradiction is wrong', async () => {
    const t = await buildTree();
    mockCreate
      .mockResolvedValueOnce(json({ claims: ['Alpha is a class K function.', 'It scales how fast h may fall.'] }))
      .mockResolvedValueOnce(json({ per_claim: [{ id: 'K1', status: 'covered' }, { id: 'K2', status: 'covered' }], one_line_missing: '' }));
    let res = await request(app).post(`/api/coach/review/${t.a}/answer`)
      .send({ messageId: t.aQ1, answer: 'Alpha ist eine Klasse-K-Funktion und bremst den Abstieg von h.', language: 'de' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ verdict: 'right', covered: 2, total: 2, intervalDays: 7 });
    expect(res.body.claims).toEqual([
      { id: 'K1', text: 'Alpha is a class K function.', status: 'covered' },
      { id: 'K2', text: 'It scales how fast h may fall.', status: 'covered' },
    ]);
    // The claims come from the stored answer, the judgement sees the learner's words.
    expect(mockCreate.mock.calls[0][0].messages[1].content).toContain('Alpha is a class K function that scales');
    expect(mockCreate.mock.calls[1][0].messages[1].content).toContain('bremst den Abstieg');

    mockCreate.mockReset();
    mockCreate
      .mockResolvedValueOnce(json({ claims: ['Alpha is a class K function.', 'It scales how fast h may fall.'] }))
      .mockResolvedValueOnce(json({ per_claim: [{ id: 'K1', status: 'covered' }, { id: 'K2', status: 'contradicts' }], one_line_missing: 'Alpha does not make the condition stricter.' }));
    res = await request(app).post(`/api/coach/review/${t.a}/answer`)
      .send({ messageId: t.aQ1, answer: 'Alpha macht die Bedingung strenger und verbietet jede Bewegung.' });
    expect(res.body).toMatchObject({ verdict: 'wrong', covered: 1, total: 2, intervalDays: 1, missing: 'Alpha does not make the condition stricter.' });
  });

  it('404s on a message that is not a review question of the chat', async () => {
    const t = await buildTree();
    const res = await request(app).post(`/api/coach/review/${t.a}/answer`)
      .send({ messageId: t.bQ, answer: 'Vier Wörter sind es hier.' });
    expect(res.status).toBe(404);
  });

  it('schedule upserts the row; GET lists it under reviews, and under due once past', async () => {
    const t = await buildTree();
    const before = Date.now();
    const res = await request(app).post(`/api/coach/review/${t.a}/schedule`).send({ intervalDays: 3, verdict: 'partial' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ chat_id: t.a, interval_days: 3, last_verdict: 'partial' });
    const due = Date.parse(res.body.due_at) - Date.parse(res.body.reviewed_at);
    expect(due).toBe(3 * 24 * 3600 * 1000);
    expect(Date.parse(res.body.reviewed_at)).toBeGreaterThanOrEqual(before - 1000);

    let get = await request(app).get(`/api/coach/${t.root}`);
    expect(get.body.reviews).toHaveLength(1);
    expect(get.body.reviews[0].chat_id).toBe(t.a);
    expect(get.body.due).toEqual([]);
    // Nothing due: the never-reviewed branches with a question are the candidates.
    expect(get.body.candidates).toEqual([t.a1, t.b]);

    // A second schedule replaces, never duplicates.
    await request(app).post(`/api/coach/review/${t.a}/schedule`).send({ intervalDays: 7, verdict: 'right' });
    expect(db.prepare('SELECT COUNT(*) AS n FROM reviews').get().n).toBe(1);

    db.prepare('UPDATE reviews SET due_at = ? WHERE chat_id = ?').run('2020-01-01T00:00:00.000Z', t.a);
    get = await request(app).get(`/api/coach/${t.root}`);
    expect(get.body.due).toEqual([t.a]);
    expect(get.body.candidates).toEqual([t.a]);
  });

  it('rejects an interval or verdict outside the ladder', async () => {
    const t = await buildTree();
    expect((await request(app).post(`/api/coach/review/${t.a}/schedule`).send({ intervalDays: 2, verdict: 'right' })).status).toBe(400);
    expect((await request(app).post(`/api/coach/review/${t.a}/schedule`).send({ intervalDays: 1, verdict: 'meh' })).status).toBe(400);
  });
});

// ─── Deletion ────────────────────────────────────────────────────────────────

describe('deleting the root chat', () => {
  it('takes the coach rows, links and reviews with it (ON DELETE CASCADE)', async () => {
    const t = await buildTree();
    mockCreate.mockResolvedValue(json({ intro: 'x', cards: [], outro: '' }));
    await request(app).post(`/api/coach/${t.root}/ask`).send({ kind: 'unsure' });
    await request(app).post(`/api/coach/${t.root}/links`)
      .send({ aChatId: t.a, bChatId: t.b, label: 'l', state: 'confirmed' });
    await request(app).post(`/api/coach/review/${t.a}/schedule`).send({ intervalDays: 1, verdict: 'wrong' });

    const del = await request(app).delete(`/api/chats/${t.root}`);
    expect(del.status).toBe(200);
    expect(db.prepare('SELECT COUNT(*) AS n FROM coach_messages').get().n).toBe(0);
    expect(db.prepare('SELECT COUNT(*) AS n FROM links').get().n).toBe(0);
    expect(db.prepare('SELECT COUNT(*) AS n FROM reviews').get().n).toBe(0);
  });

  it('deleting one branch drops only its link and review', async () => {
    const t = await buildTree();
    await request(app).post(`/api/coach/${t.root}/links`)
      .send({ aChatId: t.a1, bChatId: t.b, label: 'l', state: 'confirmed' });
    await request(app).post(`/api/coach/${t.root}/links`)
      .send({ aChatId: t.b, bChatId: t.c, label: 'm', state: 'confirmed' });
    await request(app).post(`/api/coach/review/${t.a1}/schedule`).send({ intervalDays: 1, verdict: 'wrong' });
    await request(app).post(`/api/coach/review/${t.b}/schedule`).send({ intervalDays: 1, verdict: 'wrong' });

    await request(app).delete(`/api/chats/${t.a}`); // takes A1 with it
    expect(db.prepare('SELECT label FROM links').all()).toEqual([{ label: 'm' }]);
    expect(db.prepare('SELECT chat_id FROM reviews').all()).toEqual([{ chat_id: t.b }]);
  });
});

describe('substituteBranchIds', () => {
  const { substituteBranchIds } = require('../coach');
  it('turns a B id inside a label into the branch title', () => {
    const byId = new Map([['B1', { title: 'Hamilton-Jacobi (HJ)' }], ['B9', { title: 'Jacobi-Matrix' }]]);
    expect(substituteBranchIds('B1 nutzt B9 für HJ-Reachability', byId)).toBe('Hamilton-Jacobi (HJ) nutzt Jacobi-Matrix für HJ-Reachability');
    expect(substituteBranchIds('B7 unknown stays', byId)).toBe('B7 unknown stays');
  });
});

describe('pickReviewQuestion', () => {
  const { pickReviewQuestion } = require('../coach');
  it('asks the question whose answer back then said the most, not the first one', () => {
    const chats = db.prepare('INSERT INTO chats (id, title, parent_id, created_at) VALUES (?, ?, ?, ?)');
    chats.run('rq-root', 'Paper', null, '2026-12-01T09:00:00Z');
    chats.run('rq-branch', 'Jacobi-Matrix', 'rq-root', '2026-12-01T09:30:00Z');
    const chat = { id: 'rq-branch' };
    const insert = db.prepare('INSERT INTO messages (id, chat_id, role, content, created_at) VALUES (?, ?, ?, ?, ?)');
    insert.run('rq-u1', chat.id, 'user', 'Also das habe ich nicht verstanden.', '2026-12-01T10:00:00Z');
    insert.run('rq-a1', chat.id, 'assistant', 'Kurz.', '2026-12-01T10:00:05Z');
    insert.run('rq-u2', chat.id, 'user', 'Was genau bedeutet die Jacobi-Matrix hier?', '2026-12-01T10:01:00Z');
    insert.run('rq-a2', chat.id, 'assistant', 'Die Jacobi-Matrix enthält alle partiellen Ableitungen und beschreibt die lokale Linearisierung des Systems.', '2026-12-01T10:01:05Z');
    const picked = pickReviewQuestion(db, chat.id);
    expect(picked.messageId).toBe('rq-u2');
  });
});
