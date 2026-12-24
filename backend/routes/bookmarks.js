/**
 * routes/bookmarks.js
 *
 * The bookmark (ADR-0022, 2026-12-11): where the learner stopped in a tree,
 * one per tree, mounted at /api:
 *
 *   GET    /bookmarks                  every bookmark (one per tree)
 *   PUT    /chats/:chatId/bookmark     set or move the tree's bookmark
 *                                      ({ kind, anchor, note? }); the chat may
 *                                      be any chat of the tree, the row hangs
 *                                      on the root
 *   PATCH  /bookmarks/:id              the note ({ note })
 *   DELETE /bookmarks/:id              checked off
 *   GET    /bookmarks/:id/overview     what the coach card says, computed in
 *                                      code (never by the model): questions and
 *                                      minutes of the last day, the last
 *                                      question, the branches due for a test
 */

const express = require('express');
const { randomUUID } = require('crypto');
const coach = require('./../coach');

const KINDS = ['chat', 'pdf', 'html', 'video'];
const NOTE_CHARS = 2000;
const LAST_QUESTION_CHARS = 140;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// The anchor's shape per kind — a wrong shape is a 400, not a row the pane
// can never resolve.
function validAnchor(kind, anchor) {
  if (!isObject(anchor)) return false;
  switch (kind) {
    case 'chat':
      return anchor.afterMessageId === null || typeof anchor.afterMessageId === 'string';
    case 'pdf':
      return Number.isInteger(anchor.pageNumber) && anchor.pageNumber >= 1
        && typeof anchor.y === 'number' && anchor.y >= 0 && anchor.y <= 1;
    case 'html':
      return isObject(anchor.anchor);
    case 'video':
      return typeof anchor.startSeconds === 'number' && anchor.startSeconds >= 0;
    default:
      return false;
  }
}

function rowToJson(row) {
  if (!row) return null;
  let anchor = null;
  try { anchor = JSON.parse(row.anchor); } catch { anchor = null; }
  return { ...row, anchor };
}

module.exports = (db) => {
  const router = express.Router();

  const getChat = db.prepare('SELECT id, parent_id, title FROM chats WHERE id = ?');
  const getBookmark = db.prepare('SELECT * FROM bookmarks WHERE id = ?');
  const getByRoot = db.prepare('SELECT * FROM bookmarks WHERE root_chat_id = ?');
  const listAll = db.prepare('SELECT * FROM bookmarks ORDER BY updated_at DESC');

  // The tree's root, walking parent_id up. A chat is its own root when it
  // has no parent.
  function rootOf(chatId) {
    let chat = getChat.get(chatId);
    const seen = new Set();
    while (chat && chat.parent_id && !seen.has(chat.id)) {
      seen.add(chat.id);
      chat = getChat.get(chat.parent_id);
    }
    return chat;
  }

  function requireBookmark(req, res) {
    const row = getBookmark.get(req.params.id);
    if (!row) {
      res.status(404).json({ error: 'bookmark not found' });
      return null;
    }
    return row;
  }

  router.get('/bookmarks', (_req, res) => {
    res.json(listAll.all().map(rowToJson));
  });

  router.put('/chats/:chatId/bookmark', (req, res) => {
    const chat = getChat.get(req.params.chatId);
    if (!chat) return res.status(404).json({ error: 'chat not found' });
    const root = rootOf(chat.id);
    if (!root) return res.status(404).json({ error: 'root chat not found' });
    const body = req.body || {};
    if (!KINDS.includes(body.kind)) return res.status(400).json({ error: 'invalid kind' });
    if (!validAnchor(body.kind, body.anchor)) return res.status(400).json({ error: 'invalid anchor' });
    if (body.note !== undefined && typeof body.note !== 'string') {
      return res.status(400).json({ error: 'note must be a string' });
    }
    const now = new Date().toISOString();
    const existing = getByRoot.get(root.id);
    const anchor = JSON.stringify(body.anchor);
    if (existing) {
      // Moving keeps the note unless the move brings its own.
      const note = body.note !== undefined ? body.note.slice(0, NOTE_CHARS) : existing.note;
      db.prepare(
        'UPDATE bookmarks SET chat_id = ?, kind = ?, anchor = ?, note = ?, updated_at = ? WHERE id = ?',
      ).run(chat.id, body.kind, anchor, note, now, existing.id);
      return res.json(rowToJson(getBookmark.get(existing.id)));
    }
    const id = randomUUID();
    db.prepare(
      `INSERT INTO bookmarks (id, root_chat_id, chat_id, kind, anchor, note, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, root.id, chat.id, body.kind, anchor, (body.note || '').slice(0, NOTE_CHARS), now, now);
    res.status(201).json(rowToJson(getBookmark.get(id)));
  });

  router.patch('/bookmarks/:id', (req, res) => {
    const row = requireBookmark(req, res);
    if (!row) return;
    const { note } = req.body || {};
    if (typeof note !== 'string') return res.status(400).json({ error: 'note must be a string' });
    db.prepare('UPDATE bookmarks SET note = ?, updated_at = ? WHERE id = ?')
      .run(note.slice(0, NOTE_CHARS), new Date().toISOString(), row.id);
    res.json(rowToJson(getBookmark.get(row.id)));
  });

  router.delete('/bookmarks/:id', (req, res) => {
    const info = db.prepare('DELETE FROM bookmarks WHERE id = ?').run(req.params.id);
    if (info.changes === 0) return res.status(404).json({ error: 'bookmark not found' });
    res.status(204).end();
  });

  // The coach lines of the bookmark card (mockup-resume §05/§06). Everything
  // here is counted, not generated: the model invents totals (coach.js).
  router.get('/bookmarks/:id/overview', (req, res) => {
    const row = requireBookmark(req, res);
    if (!row) return;
    const root = getChat.get(row.root_chat_id);
    const tree = coach.loadTree(db, row.root_chat_id);
    const chatIds = tree.branches.map((b) => b.chatId);
    const messages = chatIds.length
      ? db.prepare(
          `SELECT id, chat_id, role, content, created_at FROM messages
            WHERE chat_id IN (${chatIds.map(() => '?').join(',')})
            ORDER BY created_at ASC, rowid ASC`,
        ).all(...chatIds)
      : [];
    const questions = messages.filter((m) => m.role === 'user');
    const last = messages[messages.length - 1] || null;
    // "The last day": the calendar day of the newest message in the tree.
    const lastDay = last ? String(last.created_at).slice(0, 10) : null;
    const thatDay = lastDay ? messages.filter((m) => String(m.created_at).startsWith(lastDay)) : [];
    const minutes = thatDay.length > 1
      ? Math.max(1, Math.round((Date.parse(thatDay[thatDay.length - 1].created_at) - Date.parse(thatDay[0].created_at)) / 60000))
      : 0;
    const lastQuestion = questions[questions.length - 1] || null;
    const lastQuestionBranch = lastQuestion ? tree.branches.find((b) => b.chatId === lastQuestion.chat_id) : null;
    // Which branch "in your own words" quizzes: the bookmark's own chat when
    // it holds an answered question, else the branch of the last question.
    const bookmarkBranch = tree.branches.find((b) => b.chatId === row.chat_id);
    const answered = (b) => Boolean(b && b.questions.some((q) => q.answer));
    const reviewChatId = answered(bookmarkBranch)
      ? bookmarkBranch.chatId
      : answered(lastQuestionBranch) ? lastQuestionBranch.chatId : null;
    // "Test knowledge" walks ONLY the branches of the last session (user,
    // 2026-12-11: "nur testen, was ich das letzte Mal gelernt habe"): the
    // branches with an answered question on the last day. The root counts
    // only when it is the sole branch of that day (ADR-0020 keeps the root
    // out of a round; its questions are mostly overviews).
    const askedThatDay = new Set(thatDay.filter((m) => m.role === 'user').map((m) => m.chat_id));
    const answeredThatDay = (b) => askedThatDay.has(b.chatId) && b.questions.some((q) => q.answer);
    let candidates = tree.branches.filter((b) => b.id !== 'B0' && answeredThatDay(b)).map((b) => b.chatId);
    if (candidates.length === 0) candidates = tree.branches.filter((b) => b.id === 'B0' && answeredThatDay(b)).map((b) => b.chatId);
    const dueAll = new Set(coach.dueBranches(db, row.root_chat_id));
    const due = candidates.filter((id) => dueAll.has(id));
    res.json({
      title: root ? root.title : '',
      lastDay,
      questionsThatDay: thatDay.filter((m) => m.role === 'user').length,
      minutes,
      lastQuestion: lastQuestion
        ? {
            chatId: lastQuestion.chat_id,
            messageId: lastQuestion.id,
            text: String(lastQuestion.content).replace(/\s+/g, ' ').trim().slice(0, LAST_QUESTION_CHARS),
            branchTitle: lastQuestionBranch ? lastQuestionBranch.title : '',
          }
        : null,
      reviewChatId,
      dueCount: due.length,
      candidateCount: candidates.length,
      candidateIds: candidates,
    });
  });

  return router;
};
