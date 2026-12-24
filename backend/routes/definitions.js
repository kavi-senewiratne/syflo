/**
 * definitions.js
 *
 * The definition of a highlighted passage, remembered with the mark
 * (ADR-0017, user request 2026-11-20). The selection popup used to ask the
 * model for the same passage on every click; now the first answer is stored
 * under the highlight and served back until the highlight is deleted — a
 * passage marked again is explained again.
 *
 * Endpoints (mounted at /api in server.js):
 *   GET /api/definitions/highlight/:kind/:highlightId   {text} or 404
 *   PUT /api/definitions/highlight/:kind/:highlightId   upsert {text}
 */

const express = require('express');

const KINDS = ['pdf', 'chat', 'transcript', 'html'];

const HIGHLIGHT_TABLE = {
  pdf: 'highlights',
  chat: 'message_highlights',
  transcript: 'transcript_highlights',
  html: 'html_highlights',
};

module.exports = (db) => {
  const router = express.Router();
  const get = db.prepare(
    'SELECT text, created_at FROM highlight_definitions WHERE highlight_kind = ? AND highlight_id = ?',
  );
  const upsert = db.prepare(
    `INSERT INTO highlight_definitions (highlight_kind, highlight_id, text, created_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(highlight_kind, highlight_id) DO UPDATE SET text = excluded.text, created_at = excluded.created_at`,
  );

  router.get('/definitions/highlight/:kind/:highlightId', (req, res) => {
    const { kind, highlightId } = req.params;
    if (!KINDS.includes(kind)) return res.status(400).json({ error: 'invalid highlight kind' });
    const row = get.get(kind, highlightId);
    if (!row) return res.status(404).json({ error: 'no definition' });
    res.json({ text: row.text, createdAt: row.created_at });
  });

  router.put('/definitions/highlight/:kind/:highlightId', (req, res) => {
    const { kind, highlightId } = req.params;
    if (!KINDS.includes(kind)) return res.status(400).json({ error: 'invalid highlight kind' });
    const text = typeof (req.body || {}).text === 'string' ? req.body.text.trim() : '';
    if (!text) return res.status(400).json({ error: 'text is required' });
    const highlight = db.prepare(`SELECT id FROM ${HIGHLIGHT_TABLE[kind]} WHERE id = ?`).get(highlightId);
    if (!highlight) return res.status(404).json({ error: 'highlight not found' });
    const now = new Date().toISOString();
    upsert.run(kind, highlightId, text, now);
    res.json({ text, createdAt: now });
  });

  return router;
};
