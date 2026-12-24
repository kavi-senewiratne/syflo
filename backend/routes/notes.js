/**
 * notes.js
 *
 * Notes — the user's own words next to what they read
 * (design/mockup-notes.html, decisions 2026-11-20):
 *   1. A note hangs on ONE highlight of any anchor (PDF, chat text,
 *      transcript/chapter, HTML) — at most one note per highlight. It is
 *      written in the selection popup right after picking a color; an empty
 *      text removes it again (no separate delete gesture in the popup).
 *   2. `/note <text>` in the composer writes a FREE note on the chat, with no
 *      highlight. It remembers the last message at the time
 *      (anchor_message_id) so the transcript can draw it there.
 *   3. One page lists every note of every tree, grouped by root chat — the
 *      GET /api/notes payload carries everything that page needs: the root,
 *      the quote the note sits on, and where that quote is, so a click can
 *      jump straight to it.
 *
 * Endpoints (mounted at /api in server.js):
 *   PUT    /api/notes/highlight/:kind/:highlightId   upsert a highlight note
 *   POST   /api/chats/:chatId/notes                  free note
 *   PATCH  /api/notes/:id                            edit text (empty = delete)
 *   DELETE /api/notes/:id
 *   GET    /api/chats/:chatId/notes                  free notes of one chat
 *   GET    /api/notes                                every note, newest first
 */

const express = require('express');
const { randomUUID } = require('crypto');

const KINDS = ['pdf', 'chat', 'transcript', 'html'];

// Where each kind's highlight row lives — the existence check of the upsert.
const HIGHLIGHT_TABLE = {
  pdf: 'highlights',
  chat: 'message_highlights',
  transcript: 'transcript_highlights',
  html: 'html_highlights',
};

function noteToJson(row) {
  return {
    id: row.id,
    chatId: row.chat_id,
    highlightKind: row.highlight_kind,
    highlightId: row.highlight_id,
    anchorMessageId: row.anchor_message_id,
    text: row.text,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rootKindOf(root) {
  if (root.paper_id) return 'pdf';
  if (root.video_id) return 'video';
  if (root.html_source_id) return 'html';
  return 'chat';
}

module.exports = (db) => {
  const router = express.Router();

  const getNote = db.prepare('SELECT * FROM notes WHERE id = ?');
  const getByHighlight = db.prepare(
    'SELECT * FROM notes WHERE highlight_kind = ? AND highlight_id = ?',
  );
  const insertNote = db.prepare(
    `INSERT INTO notes (id, chat_id, highlight_kind, highlight_id, anchor_message_id, text, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const updateText = db.prepare('UPDATE notes SET text = ?, updated_at = ? WHERE id = ?');
  const deleteNote = db.prepare('DELETE FROM notes WHERE id = ?');

  // Walk UP from any chat to its tree root (as tree-highlights.js does).
  const rootOf = db.prepare(
    `WITH RECURSIVE up(id, parent_id, title, paper_id, video_id, html_source_id) AS (
       SELECT id, parent_id, title, paper_id, video_id, html_source_id FROM chats WHERE id = ?
       UNION ALL
       SELECT c.id, c.parent_id, c.title, c.paper_id, c.video_id, c.html_source_id
         FROM chats c JOIN up ON c.id = up.parent_id
     )
     SELECT id, title, paper_id, video_id, html_source_id FROM up WHERE parent_id IS NULL`,
  );

  // ─── Highlight notes ──────────────────────────────────────────────────────

  router.put('/notes/highlight/:kind/:highlightId', (req, res) => {
    const { kind, highlightId } = req.params;
    if (!KINDS.includes(kind)) return res.status(400).json({ error: 'invalid highlight kind' });
    const { chatId } = req.body || {};
    const text = typeof (req.body || {}).text === 'string' ? req.body.text.trim() : '';
    if (!chatId) return res.status(400).json({ error: 'chatId is required' });
    const chat = db.prepare('SELECT id FROM chats WHERE id = ?').get(chatId);
    if (!chat) return res.status(404).json({ error: 'chat not found' });
    const highlight = db
      .prepare(`SELECT id FROM ${HIGHLIGHT_TABLE[kind]} WHERE id = ?`)
      .get(highlightId);
    if (!highlight) return res.status(404).json({ error: 'highlight not found' });

    const existing = getByHighlight.get(kind, highlightId);
    const now = new Date().toISOString();
    if (!text) {
      // Emptying the field IS the delete gesture (no confirm: retyping is
      // faster than a modal).
      if (existing) deleteNote.run(existing.id);
      return res.status(204).end();
    }
    if (existing) {
      updateText.run(text, now, existing.id);
      return res.json(noteToJson(getNote.get(existing.id)));
    }
    const id = randomUUID();
    insertNote.run(id, chatId, kind, highlightId, null, text, now, now);
    res.json(noteToJson(getNote.get(id)));
  });

  // ─── Free notes (/note) ───────────────────────────────────────────────────

  router.post('/chats/:chatId/notes', (req, res) => {
    const { chatId } = req.params;
    const chat = db.prepare('SELECT id FROM chats WHERE id = ?').get(chatId);
    if (!chat) return res.status(404).json({ error: 'chat not found' });
    const body = req.body || {};
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text) return res.status(400).json({ error: 'text is required' });
    // The anchor only counts when it really is a message of THIS chat; a
    // stale or foreign id would pin the note to a place that does not exist.
    let anchor = null;
    if (typeof body.anchorMessageId === 'string' && body.anchorMessageId) {
      const msg = db
        .prepare('SELECT id FROM messages WHERE id = ? AND chat_id = ?')
        .get(body.anchorMessageId, chatId);
      if (msg) anchor = msg.id;
    }
    const now = new Date().toISOString();
    const id = randomUUID();
    insertNote.run(id, chatId, null, null, anchor, text, now, now);
    res.status(201).json(noteToJson(getNote.get(id)));
  });

  router.get('/chats/:chatId/notes', (req, res) => {
    const { chatId } = req.params;
    const chat = db.prepare('SELECT id FROM chats WHERE id = ?').get(chatId);
    if (!chat) return res.status(404).json({ error: 'chat not found' });
    const rows = db
      .prepare(
        `SELECT * FROM notes
          WHERE chat_id = ? AND highlight_id IS NULL
          ORDER BY created_at ASC, rowid ASC`,
      )
      .all(chatId);
    res.json(rows.map(noteToJson));
  });

  // ─── Edit / delete by id ──────────────────────────────────────────────────

  router.patch('/notes/:id', (req, res) => {
    const row = getNote.get(req.params.id);
    if (!row) return res.status(404).json({ error: 'note not found' });
    const text = typeof (req.body || {}).text === 'string' ? req.body.text.trim() : '';
    if (!text) {
      deleteNote.run(row.id);
      return res.status(204).end();
    }
    updateText.run(text, new Date().toISOString(), row.id);
    res.json(noteToJson(getNote.get(row.id)));
  });

  router.delete('/notes/:id', (req, res) => {
    const info = deleteNote.run(req.params.id);
    if (info.changes === 0) return res.status(404).json({ error: 'note not found' });
    res.status(204).end();
  });

  // ─── The all-notes page ───────────────────────────────────────────────────

  // Quote + location of the highlight a note sits on, per kind. Null when the
  // highlight is gone (its note is deleted with it, so this is a guard, not a
  // state the UI has to draw).
  const quoteOf = {
    pdf: db.prepare(
      `SELECT h.color, tr.text, tr.page_number
         FROM highlights h JOIN text_ranges tr ON tr.id = h.text_range_id
        WHERE h.id = ?`,
    ),
    chat: db.prepare(
      `SELECT mh.color, mh.text, mh.message_id, mh.start_offset, mh.end_offset,
              c.title AS chat_title
         FROM message_highlights mh
         JOIN messages m ON m.id = mh.message_id
         JOIN chats c ON c.id = m.chat_id
        WHERE mh.id = ?`,
    ),
    transcript: db.prepare(
      'SELECT color, text, start_seconds, source FROM transcript_highlights WHERE id = ?',
    ),
    html: db.prepare('SELECT color, anchor_json, section FROM html_highlights WHERE id = ?'),
  };

  function describeHighlight(kind, id) {
    const row = quoteOf[kind].get(id);
    if (!row) return { color: null, quote: null, location: null };
    switch (kind) {
      case 'pdf':
        return { color: row.color, quote: row.text || '', location: { pageNumber: row.page_number } };
      case 'chat':
        return {
          color: row.color,
          quote: row.text,
          location: {
            messageId: row.message_id,
            startOffset: row.start_offset,
            endOffset: row.end_offset,
            chatTitle: row.chat_title,
          },
        };
      case 'transcript':
        return {
          color: row.color,
          quote: row.text,
          location: { startSeconds: row.start_seconds, source: row.source },
        };
      case 'html': {
        let anchor = null;
        try {
          anchor = JSON.parse(row.anchor_json);
        } catch (_err) {
          anchor = null;
        }
        return {
          color: row.color,
          quote: (anchor && anchor.exact) || '',
          location: { section: row.section, anchor },
        };
      }
      default:
        return { color: null, quote: null, location: null };
    }
  }

  router.get('/notes', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT n.*, c.title AS chat_title
           FROM notes n JOIN chats c ON c.id = n.chat_id
          ORDER BY n.updated_at DESC, n.rowid DESC`,
      )
      .all();
    // Roots are looked up once per chat, not once per note.
    const roots = new Map();
    const items = rows.map((row) => {
      let root = roots.get(row.chat_id);
      if (!root) {
        root = rootOf.get(row.chat_id);
        roots.set(row.chat_id, root);
      }
      const described = row.highlight_kind
        ? describeHighlight(row.highlight_kind, row.highlight_id)
        : { color: null, quote: null, location: null };
      return {
        id: row.id,
        text: row.text,
        chatId: row.chat_id,
        chatTitle: row.chat_title,
        anchorMessageId: row.anchor_message_id,
        rootChatId: root.id,
        rootTitle: root.title,
        rootKind: rootKindOf(root),
        highlightKind: row.highlight_kind,
        highlightId: row.highlight_id,
        color: described.color,
        quote: described.quote,
        location: described.location,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    });
    res.json(items);
  });

  return router;
};
