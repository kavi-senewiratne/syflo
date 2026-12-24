/**
 * routes/coach.js
 *
 * The learning map (ADR-0020, 2026-12-05), mounted at /api/coach:
 *
 *   GET    /:rootId                    coach conversation, confirmed links,
 *                                      review schedule, due + candidate branches
 *   POST   /:rootId/ask                one coach answer (unsure|patterns|tips|free)
 *   POST   /:rootId/links/propose      link proposals (not stored)
 *   POST   /:rootId/links              confirm/reject a pair (replaces the pair's row)
 *   PATCH  /links/:id                  relabel
 *   DELETE /links/:id
 *   GET    /review/:chatId?language=   the branch's quiz question (model-made, cached)
 *   POST   /review/:chatId/answer      judge an answer from memory
 *   POST   /review/:chatId/schedule    upsert the branch's next due date
 *
 * The logic lives in ../coach.js; this file only validates, stores and shapes.
 */

const express = require('express');
const { randomUUID } = require('crypto');
const coach = require('../coach');

const KINDS = ['unsure', 'patterns', 'tips', 'free'];
const LINK_STATES = ['confirmed', 'rejected'];
const INTERVALS = [1, 3, 7];
const VERDICTS = ['right', 'partial', 'wrong'];

module.exports = (db, { isQuotaCoolingDown, markQuotaCooldown } = {}) => {
  const router = express.Router();
  const deps = { isCoolingDown: isQuotaCoolingDown, markCooldown: markQuotaCooldown };

  const getChat = db.prepare('SELECT id, parent_id, title FROM chats WHERE id = ?');
  const getLink = db.prepare('SELECT * FROM links WHERE id = ?');
  const getReview = db.prepare('SELECT * FROM reviews WHERE chat_id = ?');

  // 404 unless the id names a tree root.
  function requireRoot(req, res) {
    const chat = getChat.get(req.params.rootId);
    if (!chat || chat.parent_id) {
      res.status(404).json({ error: 'root chat not found' });
      return null;
    }
    return chat;
  }

  function requireChat(req, res) {
    const chat = getChat.get(req.params.chatId);
    if (!chat) {
      res.status(404).json({ error: 'chat not found' });
      return null;
    }
    return chat;
  }

  // ─── The map ──────────────────────────────────────────────────────────────

  router.get('/:rootId', (req, res) => {
    const root = requireRoot(req, res);
    if (!root) return;
    const messages = db
      .prepare('SELECT * FROM coach_messages WHERE root_chat_id = ? ORDER BY created_at ASC, rowid ASC')
      .all(root.id)
      .map(coach.coachRowToJson);
    const links = db
      .prepare("SELECT * FROM links WHERE root_chat_id = ? AND state = 'confirmed' ORDER BY created_at ASC")
      .all(root.id);
    const ids = coach.loadTree(db, root.id).branches.map((b) => b.chatId);
    const reviews = ids.length
      ? db.prepare(`SELECT * FROM reviews WHERE chat_id IN (${ids.map(() => '?').join(',')})`).all(...ids)
      : [];
    const now = new Date();
    res.json({
      messages,
      links,
      reviews,
      due: coach.dueBranches(db, root.id, now),
      candidates: coach.reviewCandidates(db, root.id, now),
    });
  });

  router.post('/:rootId/ask', async (req, res) => {
    const root = requireRoot(req, res);
    if (!root) return;
    const body = req.body || {};
    const { kind, language } = body;
    if (!KINDS.includes(kind)) return res.status(400).json({ error: 'invalid kind' });
    const question = typeof body.question === 'string' ? body.question.trim() : '';
    if (kind === 'free' && !question) return res.status(400).json({ error: 'question is required' });
    try {
      const rows = await coach.askCoach(db, { rootId: root.id, kind, question, language, deps });
      res.json(rows);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ─── Links ────────────────────────────────────────────────────────────────

  router.post('/:rootId/links/propose', async (req, res) => {
    const root = requireRoot(req, res);
    if (!root) return;
    const { language } = req.body || {};
    try {
      const proposals = await coach.proposeLinks(db, { rootId: root.id, language, deps });
      res.json({ proposals });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post('/:rootId/links', (req, res) => {
    const root = requireRoot(req, res);
    if (!root) return;
    const body = req.body || {};
    const { aChatId, bChatId, state } = body;
    const label = typeof body.label === 'string' ? body.label.trim() : '';
    if (!LINK_STATES.includes(state)) return res.status(400).json({ error: 'invalid state' });
    if (!aChatId || !bChatId || aChatId === bChatId) {
      return res.status(400).json({ error: 'aChatId and bChatId must name two different chats' });
    }
    if (!label) return res.status(400).json({ error: 'label is required' });
    const ids = new Set(coach.loadTree(db, root.id).branches.map((b) => b.chatId));
    if (!ids.has(aChatId) || !ids.has(bChatId)) {
      return res.status(400).json({ error: 'both chats must belong to the tree' });
    }
    // One row per pair, whichever order it was sent in: rejecting a confirmed
    // link or re-confirming a rejected one replaces the earlier verdict.
    const id = randomUUID();
    db.transaction(() => {
      db.prepare(
        `DELETE FROM links WHERE root_chat_id = ?
           AND ((a_chat_id = ? AND b_chat_id = ?) OR (a_chat_id = ? AND b_chat_id = ?))`,
      ).run(root.id, aChatId, bChatId, bChatId, aChatId);
      db.prepare(
        'INSERT INTO links (id, root_chat_id, a_chat_id, b_chat_id, label, state, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      ).run(id, root.id, aChatId, bChatId, label, state, new Date().toISOString());
    })();
    res.status(201).json(getLink.get(id));
  });

  router.patch('/links/:id', (req, res) => {
    const row = getLink.get(req.params.id);
    if (!row) return res.status(404).json({ error: 'link not found' });
    const label = typeof (req.body || {}).label === 'string' ? req.body.label.trim() : '';
    if (!label) return res.status(400).json({ error: 'label is required' });
    db.prepare('UPDATE links SET label = ? WHERE id = ?').run(label, row.id);
    res.json(getLink.get(row.id));
  });

  router.delete('/links/:id', (req, res) => {
    const info = db.prepare('DELETE FROM links WHERE id = ?').run(req.params.id);
    if (info.changes === 0) return res.status(404).json({ error: 'link not found' });
    res.status(204).end();
  });

  // ─── Review (quiz) ────────────────────────────────────────────────────────

  // `text` is the quiz question the model made from the learner's question +
  // answer back then (mockup §11 B); `original` the learner's own words.
  router.get('/review/:chatId', async (req, res) => {
    const chat = requireChat(req, res);
    if (!chat) return;
    try {
      const question = await coach.reviewQuestionFor(db, {
        chatId: chat.id,
        title: chat.title,
        language: req.query.language,
        deps,
      });
      res.json({ question });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post('/review/:chatId/answer', async (req, res) => {
    const chat = requireChat(req, res);
    if (!chat) return;
    const body = req.body || {};
    const answer = typeof body.answer === 'string' ? body.answer : '';
    const { messageId, language } = body;
    if (!messageId) return res.status(400).json({ error: 'messageId is required' });
    const question = coach.reviewQuestions(db, chat.id).find((q) => q.messageId === messageId);
    if (!question) return res.status(404).json({ error: 'review question not found' });
    try {
      const result = await coach.reviewAnswer(db, {
        question: question.text,
        oldAnswer: question.answer,
        answer,
        language,
        deps,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post('/review/:chatId/schedule', (req, res) => {
    const chat = requireChat(req, res);
    if (!chat) return;
    const { intervalDays, verdict } = req.body || {};
    if (!INTERVALS.includes(intervalDays)) return res.status(400).json({ error: 'intervalDays must be 1, 3 or 7' });
    if (!VERDICTS.includes(verdict)) return res.status(400).json({ error: 'invalid verdict' });
    const now = new Date();
    db.prepare(
      `INSERT INTO reviews (chat_id, due_at, interval_days, reviewed_at, last_verdict)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(chat_id) DO UPDATE SET
         due_at = excluded.due_at,
         interval_days = excluded.interval_days,
         reviewed_at = excluded.reviewed_at,
         last_verdict = excluded.last_verdict`,
    ).run(chat.id, coach.nextDueAt(now, intervalDays), intervalDays, now.toISOString(), verdict);
    res.json(getReview.get(chat.id));
  });

  return router;
};
