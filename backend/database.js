const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

// Where the data lives is decided in one place (paths.js) — the Electron
// bundle still points here via SYFLO_DATA_DIR, everything else uses ~/.syflo.
// It used to be `__dirname`, which under `npm install -g syflo` means
// node_modules: the next update would have deleted every chat.
const { resolveDataDir, DB_FILENAME } = require('./paths');

const DATA_DIR = resolveDataDir();
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, DB_FILENAME);

function createDb(dbPath = DB_PATH) {
  const db = new Database(dbPath);

  db.exec(`
    CREATE TABLE IF NOT EXISTS chats (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      parent_id TEXT,
      parent_word TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (parent_id) REFERENCES chats(id)
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      chat_id TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
      content TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (chat_id) REFERENCES chats(id)
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id TEXT PRIMARY KEY,
      message_id TEXT NOT NULL,
      chat_id TEXT NOT NULL,
      alias TEXT NOT NULL,
      filename TEXT NOT NULL,
      mimetype TEXT NOT NULL,
      path TEXT NOT NULL,
      size INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (message_id) REFERENCES messages(id),
      FOREIGN KEY (chat_id) REFERENCES chats(id)
    );

    CREATE INDEX IF NOT EXISTS idx_attachments_message ON attachments(message_id);

    -- Global settings as a key-value store. Current keys:
    --   llm_provider:      'ollama' | 'openai'
    --   openai_api_key:    raw secret (internal only, never sent to the frontend)
    --   openai_model:      e.g. 'gpt-4o' or 'gpt-4o-mini'
    --   ollama_model:      e.g. 'llama3.2-vision:11b'
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    -- Papers: PDF bound to a chat tree (ADR-0002: at most one per tree, the
    -- root chat carries paper_id). Minimal Syflo port without the marker
    -- pipeline — status is 'ready' right away, 'parsing'/'failed' stay in
    -- the CHECK for schema compatibility with Syflo.
    CREATE TABLE IF NOT EXISTS papers (
      id TEXT PRIMARY KEY,
      title TEXT,
      authors_json TEXT,
      uploaded_at TEXT NOT NULL,
      pdf_path TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('parsing', 'ready', 'failed'))
    );

    -- Videos: YouTube transcript as the second source type (ADR-0005: a tree
    -- has at most ONE source — paper OR video; the root chat carries
    -- paper_id or video_id respectively). transcript holds the full subtitle
    -- text with rough minute marks per paragraph.
    CREATE TABLE IF NOT EXISTS videos (
      id TEXT PRIMARY KEY,
      youtube_id TEXT NOT NULL,
      title TEXT NOT NULL,
      channel TEXT,
      duration_seconds INTEGER,
      language TEXT,
      transcript TEXT NOT NULL,
      url TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    -- HTML sources: the third source type (ADR-0013). html_path is the stored
    -- snapshot copy; extracted_text / sections_json are what the chat reads
    -- (visible text, cut at h1-h3). The root chat carries html_source_id.
    CREATE TABLE IF NOT EXISTS html_sources (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      html_path TEXT NOT NULL,
      extracted_text TEXT NOT NULL,
      sections_json TEXT NOT NULL,
      uploaded_at TEXT NOT NULL
    );

    -- Text anchors for highlights (Syflo port, slice 04). bbox_json holds the
    -- multi-rects in zoom=1 page coordinates; start/end_offset are kept for
    -- schema compatibility with Syflo (there: Markdown anchors).
    CREATE TABLE IF NOT EXISTS text_ranges (
      id TEXT PRIMARY KEY,
      paper_id TEXT NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
      start_offset INTEGER,
      end_offset INTEGER,
      text TEXT,
      page_number INTEGER,
      bbox_json TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_text_ranges_paper ON text_ranges(paper_id);

    -- Colored highlights. chat_id is ON DELETE SET NULL — a highlight
    -- survives its branch (issue 06). Since SQLite FKs are not enabled
    -- globally here, the chat delete path (routes/chats.js) additionally
    -- detaches explicitly.
    CREATE TABLE IF NOT EXISTS highlights (
      id TEXT PRIMARY KEY,
      text_range_id TEXT NOT NULL REFERENCES text_ranges(id) ON DELETE CASCADE,
      chat_id TEXT REFERENCES chats(id) ON DELETE SET NULL,
      color TEXT NOT NULL CHECK(color IN ('yellow','green','blue','pink','orange')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_highlights_chat ON highlights(chat_id);
    CREATE INDEX IF NOT EXISTS idx_highlights_text_range ON highlights(text_range_id);

    -- Chat text highlights (design/mockup-chat-highlights-ask-in-chat.html).
    -- Unlike PDF highlights (text_ranges.bbox_json, geometric), they anchor
    -- to message_id + character offsets into the rendered plain text of the
    -- message (textContent of the bubble) — making them reflow-safe. text
    -- holds the highlighted wording for verification during re-anchoring.
    CREATE TABLE IF NOT EXISTS message_highlights (
      id TEXT PRIMARY KEY,
      message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
      start_offset INTEGER NOT NULL,
      end_offset INTEGER NOT NULL,
      text TEXT NOT NULL,
      color TEXT NOT NULL CHECK(color IN ('yellow','green','blue','pink','orange')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_message_highlights_message ON message_highlights(message_id);

    -- Colored marks in a video's TRANSCRIPT (design/mockup-transcript-selection.html,
    -- variant A, 2026-08-16). A third anchor next to the PDF's page+rects and
    -- the chat's message+offsets: the video plus character offsets into its
    -- transcript text. start_seconds is the mark of the block the passage
    -- starts in — read from the block, never picked (user decision
    -- 2026-08-16) — and it is what lets the way back land on the sentence AND
    -- the moment. child_chat_id is ON DELETE SET NULL for the same reason as
    -- on papers: research marks outlive the chats they opened.
    CREATE TABLE IF NOT EXISTS transcript_highlights (
      id TEXT PRIMARY KEY,
      video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
      start_offset INTEGER NOT NULL,
      end_offset INTEGER NOT NULL,
      text TEXT NOT NULL,
      start_seconds INTEGER,
      -- WHICH text the offsets point into (user request 2026-08-16, chapters
      -- became colorable too): the raw transcript, or the Video overview the
      -- chapter list is rendered from. Two different texts, one table — the
      -- anchor is the same shape, and both marks belong to the same video.
      source TEXT NOT NULL DEFAULT 'transcript' CHECK(source IN ('transcript','chapter')),
      color TEXT NOT NULL CHECK(color IN ('yellow','green','blue','pink','orange')),
      child_chat_id TEXT REFERENCES chats(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_transcript_highlights_video ON transcript_highlights(video_id);
    CREATE INDEX IF NOT EXISTS idx_transcript_highlights_child_chat ON transcript_highlights(child_chat_id);

    -- Colored marks inside an HTML source (ADR-0013 decision 5). The anchor is
    -- a QUOTE anchor { exact, prefix, suffix } (JSON) that the in-page bridge
    -- re-finds on open; the backend only stores it. section is the heading
    -- the passage sits in (drawer location text). chat_id is ON DELETE SET
    -- NULL so marks outlive the chats they opened.
    CREATE TABLE IF NOT EXISTS html_highlights (
      id TEXT PRIMARY KEY,
      html_source_id TEXT NOT NULL REFERENCES html_sources(id) ON DELETE CASCADE,
      chat_id TEXT REFERENCES chats(id) ON DELETE SET NULL,
      color TEXT NOT NULL CHECK(color IN ('yellow','green','blue','pink','orange')),
      anchor_json TEXT NOT NULL,
      section TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_html_highlights_source ON html_highlights(html_source_id);
    CREATE INDEX IF NOT EXISTS idx_html_highlights_chat ON html_highlights(chat_id);

    -- Global color labels — one row per color the user RENAMED (slice 05).
    -- Deliberately NOT seeded (change 2026-08-06): the default name of a
    -- color is UI copy that follows the App language and lives in
    -- frontend/src/strings.ts, so a seeded row would freeze one language
    -- into the database. A missing row means "use the language default".
    CREATE TABLE IF NOT EXISTS highlight_labels (
      color TEXT PRIMARY KEY CHECK(color IN ('yellow','green','blue','pink','orange')),
      label TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- Notes (design/mockup-notes.html, decisions 2026-11-20). A note is the
    -- user's own text, either attached to ONE highlight of any of the four
    -- anchors (highlight_kind + highlight_id, at most one note per highlight)
    -- or free — written with /note in a chat (both NULL). A free note
    -- remembers anchor_message_id, the last message of the chat at the time,
    -- so the transcript can draw it at that point in time (same idea as
    -- chats.branch_anchor_message_id). chat_id is the chat the note was made
    -- in; for a highlight note that is the chat whose popup saved it.
    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY,
      chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
      highlight_kind TEXT CHECK(highlight_kind IN ('pdf','chat','transcript','html')),
      highlight_id TEXT,
      anchor_message_id TEXT,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_notes_highlight ON notes(highlight_kind, highlight_id);
    CREATE INDEX IF NOT EXISTS idx_notes_chat ON notes(chat_id);

    -- The definition of a highlighted passage, remembered with the mark
    -- (ADR-0017, user request 2026-11-20): the popup computed it on every
    -- click. One row per highlight; it goes when the highlight goes, so a
    -- passage marked again is explained again.
    CREATE TABLE IF NOT EXISTS highlight_definitions (
      highlight_kind TEXT NOT NULL CHECK(highlight_kind IN ('pdf','chat','transcript','html')),
      highlight_id TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (highlight_kind, highlight_id)
    );

    -- Learning map (ADR-0020, 2026-12-05): the Lern-Coach conversation per tree,
    -- cross links between branches, and the review schedule per branch.
    -- All three hang on the tree's chats and go with them (ON DELETE CASCADE;
    -- better-sqlite3 runs with foreign_keys ON, see branch_anchor_message_id).
    CREATE TABLE IF NOT EXISTS coach_messages (
      id TEXT PRIMARY KEY,
      root_chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK(role IN ('user','assistant')),
      kind TEXT CHECK(kind IN ('unsure','patterns','tips','free')),
      content TEXT NOT NULL,          -- user: plain text; assistant: JSON (see coach.js)
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_coach_messages_root ON coach_messages(root_chat_id, created_at);
    CREATE TABLE IF NOT EXISTS links (
      id TEXT PRIMARY KEY,
      root_chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
      a_chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
      b_chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
      label TEXT NOT NULL,
      state TEXT NOT NULL CHECK(state IN ('confirmed','rejected')),
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_links_root ON links(root_chat_id);
    CREATE TABLE IF NOT EXISTS reviews (
      chat_id TEXT PRIMARY KEY REFERENCES chats(id) ON DELETE CASCADE,
      due_at TEXT NOT NULL,
      interval_days INTEGER NOT NULL,
      reviewed_at TEXT NOT NULL,
      last_verdict TEXT NOT NULL CHECK(last_verdict IN ('right','partial','wrong'))
    );
    -- The quiz question of a branch (ADR-0020, mockup §11 B, 2026-12-06): the
    -- learner's own question is often no question at all (a dictated
    -- statement), so the model turns question + answer into ONE short quiz
    -- question, once per branch and language, and this row keeps it.
    CREATE TABLE IF NOT EXISTS review_questions (
      chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
      language TEXT NOT NULL,
      message_id TEXT NOT NULL,
      question TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (chat_id, language)
    );
    -- Bookmark (ADR-0022, 2026-12-11): where the learner stopped in a tree.
    -- ONE per tree (root_chat_id UNIQUE) — dragging the symbol again moves it.
    -- chat_id is the chat the spot belongs to (a branch, or the root for a
    -- source spot); anchor is JSON shaped by kind:
    --   chat:  { afterMessageId: string|null }   the line sits after that message
    --   pdf:   { pageNumber: number, y: number }  y as a fraction of the page height
    --   html:  { anchor: HtmlAnchor }             the bridge's text anchor
    --   video: { startSeconds: number }           the transcript row
    -- Checked off = row deleted; the next start then opens no tree by itself.
    CREATE TABLE IF NOT EXISTS bookmarks (
      id TEXT PRIMARY KEY,
      root_chat_id TEXT NOT NULL UNIQUE REFERENCES chats(id) ON DELETE CASCADE,
      chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
      kind TEXT NOT NULL CHECK(kind IN ('chat','pdf','html','video')),
      anchor TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  // Migration 2026-08-06: drop the rows that are still the old seeded English
  // defaults, so those colors pick up the new localized categories. A row the
  // user actually typed differs from all five and survives untouched.
  db.prepare(
    `DELETE FROM highlight_labels
      WHERE (color = 'yellow' AND label = 'Important')
         OR (color = 'green'  AND label = 'Agree')
         OR (color = 'blue'   AND label = 'Reference')
         OR (color = 'pink'   AND label = 'Question')
         OR (color = 'orange' AND label = 'Disagree')`,
  ).run();

  // Migration: chats.paper_id (nullable) — the root chat of a tree is bound
  // to a paper. Idempotent: PRAGMA check before ALTER (as in Syflo).
  const chatsCols = db.prepare('PRAGMA table_info(chats)').all();
  if (!chatsCols.some((c) => c.name === 'paper_id')) {
    db.exec('ALTER TABLE chats ADD COLUMN paper_id TEXT REFERENCES papers(id) ON DELETE SET NULL');
  }

  // Migration: chats.video_id (nullable) — counterpart to paper_id for the
  // second source type (ADR-0005). Only the root chat of a tree carries it.
  if (!chatsCols.some((c) => c.name === 'video_id')) {
    db.exec('ALTER TABLE chats ADD COLUMN video_id TEXT REFERENCES videos(id) ON DELETE SET NULL');
  }

  // Migration: chats.html_source_id (nullable) — third source type (ADR-0013),
  // carried by the root chat only, like paper_id and video_id.
  if (!chatsCols.some((c) => c.name === 'html_source_id')) {
    db.exec('ALTER TABLE chats ADD COLUMN html_source_id TEXT REFERENCES html_sources(id) ON DELETE SET NULL');
  }
  // Review card (2026-12-14, user): after a wrong answer the card shows the
  // answer back then AND a thinking pattern — one sentence the model makes
  // together with the quiz question. Rows without one are regenerated.
  if (!db.prepare('PRAGMA table_info(review_questions)').all().some((c) => c.name === 'pattern')) {
    db.exec('ALTER TABLE review_questions ADD COLUMN pattern TEXT');
  }


  // Migration: html_sources.unfrozen_json (nullable) — JSON list of the network
  // resources that could not be frozen into the stored copy (ADR-0013, decision 7).
  const htmlSourceCols = db.prepare('PRAGMA table_info(html_sources)').all();
  if (!htmlSourceCols.some((c) => c.name === 'unfrozen_json')) {
    db.exec('ALTER TABLE html_sources ADD COLUMN unfrozen_json TEXT');
  }
  // Migration: html_sources.source_url (nullable) — the web address of a URL
  // import (ADR-0013, "Web pages"); NULL for an uploaded file.
  if (!htmlSourceCols.some((c) => c.name === 'source_url')) {
    db.exec('ALTER TABLE html_sources ADD COLUMN source_url TEXT');
  }

  // Migration: chats.summary + chats.summary_last_message_id — cached LLM
  // summary of the chat for the inherited ancestor context of branches.
  // Pure cache (regenerable at any time); summary_last_message_id holds the
  // id of the last covered message for the staleness check.
  if (!chatsCols.some((c) => c.name === 'summary')) {
    db.exec('ALTER TABLE chats ADD COLUMN summary TEXT');
  }
  if (!chatsCols.some((c) => c.name === 'summary_last_message_id')) {
    db.exec('ALTER TABLE chats ADD COLUMN summary_last_message_id TEXT');
  }

  // Migration: chats.summary_display — JSON {gist, points[]} for the
  // context banner display (mockup-context-banner-variants.html §01).
  // Pure display derivation of the summary, does NOT go into the prompt;
  // null for old summaries → the UI falls back to the rendered full text.
  if (!chatsCols.some((c) => c.name === 'summary_display')) {
    db.exec('ALTER TABLE chats ADD COLUMN summary_display TEXT');
  }

  // Migration: chats.outcome — the mindmap node's second line: 4–8 words on
  // what the conversation produced (decision 2026-08-02,
  // design/mockup-mindmap-node-final.html §03). Filled by the title call that
  // runs after the first answer — which no longer overwrites the title, so a
  // node can show the passage title AND the outcome without an extra LLM call.
  // Null for branches that were never answered; the node then shows the title
  // alone.
  if (!chatsCols.some((c) => c.name === 'outcome')) {
    db.exec('ALTER TABLE chats ADD COLUMN outcome TEXT');
  }

  // Migration: chats.parent_context — for branches opened from a PDF
  // selection: the text-layer lines around the selection, captured in the
  // frontend at selection time (decision 2026-07-26). The PDF text layer
  // flattens math notation ("Rm" for R^m), so the branch prompt needs the
  // surroundings to make the selected term interpretable. Null for
  // chat-selection branches (parent_word already carries the full passage).
  if (!chatsCols.some((c) => c.name === 'parent_context')) {
    db.exec('ALTER TABLE chats ADD COLUMN parent_context TEXT');
  }

  // Migration: chats.parent_word_display — the passage as it should be SHOWN
  // (user decision 2026-08-02, option B). A formula marked in a PDF arrives
  // as "σ 2 B ← 1 m m ∑ i =1 ( x i − μ B ) 2"; the model restores it to
  // `$\sigma_B^2 \leftarrow \frac{1}{m}\sum_{i=1}^m (x_i - \mu_B)^2$` and
  // the branch header, quote chip and mindmap badge render that.
  // parent_word stays the VERBATIM extraction: it is what goes to the model
  // as context, and a reconstruction is a guess — the guess may decorate the
  // UI, it must not silently become the source. Null → show parent_word.
  if (!chatsCols.some((c) => c.name === 'parent_word_display')) {
    db.exec('ALTER TABLE chats ADD COLUMN parent_word_display TEXT');
  }

  // Migration: chats.branch_anchor_message_id + chats.branch_origin — the
  // branch trace (design/mockup-branch-trace.html, variant A, decided
  // 2026-08-09). A branch opened from a SELECTION already leaves a mark in
  // its parent: the coloured passage carrying message_highlights.child_chat_id.
  // `/btw` and `/branch` have no passage, so until now they left the parent
  // transcript untouched — the fork existed only in the sidebar and the map.
  //
  // What those two commands do have is a place in TIME: the last message that
  // existed in the parent when the command was sent. That id is the anchor;
  // the transcript draws a branch line right after that message, and the
  // branch header links back to it.
  //
  // ON DELETE SET NULL mirrors message_highlights.child_chat_id and DOES fire:
  // better-sqlite3 turns foreign_keys ON by default, unlike the sqlite3 CLI
  // (verified 2026-08-10 — an earlier comment here claimed the opposite and
  // sent a bug hunt to the wrong layer).
  // The renderer still never trusts the anchor to resolve: an id that
  // matches no message in the parent floats its line to the TOP of the
  // transcript, exactly like a branch opened in an empty chat.
  // branch_origin is 'btw' | 'topic' — selection branches deliberately get
  // NEITHER column: their passage is the better, more precise trace and a
  // second announcement of the same branch is noise (decision 2026-08-09).
  if (!chatsCols.some((c) => c.name === 'branch_anchor_message_id')) {
    db.exec(
      'ALTER TABLE chats ADD COLUMN branch_anchor_message_id TEXT '
      + 'REFERENCES messages(id) ON DELETE SET NULL',
    );
    db.exec(
      'CREATE INDEX IF NOT EXISTS idx_chats_branch_anchor ON chats(branch_anchor_message_id)',
    );
  }
  if (!chatsCols.some((c) => c.name === 'branch_origin')) {
    db.exec('ALTER TABLE chats ADD COLUMN branch_origin TEXT');
  }

  // Migration: messages.fail_reason — machine-readable cause on '*Failed*'
  // markers (mockup-model-flow §05/§06). Deterministic causes (no_key,
  // bad_key, no_vision, local_missing) stay true across reloads, so the UI
  // can keep their specific card; time-dependent quota flags remain
  // transient by design and are NEVER stored here.
  const messagesCols = db.prepare('PRAGMA table_info(messages)').all();
  if (!messagesCols.some((c) => c.name === 'fail_reason')) {
    db.exec('ALTER TABLE messages ADD COLUMN fail_reason TEXT');
  }

  // Migration: messages.pending — 1 while a question waits in the send queue
  // (mockup-model-flow §10). Persisted at enqueue so a reload can never lose
  // a typed question; cleared (and re-stamped) at dequeue. Pending rows are
  // excluded from prompts and timestamp logic.
  if (!messagesCols.some((c) => c.name === 'pending')) {
    db.exec('ALTER TABLE messages ADD COLUMN pending INTEGER NOT NULL DEFAULT 0');
  }

  // Migration: transcript_highlights.source — the table shipped hours before
  // chapters became colorable (both on 2026-08-16), so an existing dev
  // database has the table but not the column.
  const thCols = db.prepare('PRAGMA table_info(transcript_highlights)').all();
  if (thCols.length > 0 && !thCols.some((c) => c.name === 'source')) {
    db.exec("ALTER TABLE transcript_highlights ADD COLUMN source TEXT NOT NULL DEFAULT 'transcript'");
  }

  // Migration: messages.truncated — 1 when the provider ended this answer
  // mid-thought (finish_reason 'length'/'content_filter'/MAX_TOKENS, or a
  // missing finish chunk). Persisted, not just logged: a cut-off answer is
  // indistinguishable from a finished one by its text alone, so without this
  // column the "continue writing" card would vanish on reload and the user
  // would be left believing a half answer was the whole one (live incident
  // 2026-08-16: a Video overview stopped at 5:12 of 22:47).
  if (!messagesCols.some((c) => c.name === 'truncated')) {
    db.exec('ALTER TABLE messages ADD COLUMN truncated INTEGER NOT NULL DEFAULT 0');
  }

  // Migration: messages.seam_suspect — a continued answer whose seam could not
  // be verified (live incident 2026-09-07: the continuation ignored its
  // repeat-your-last-words instruction twice, so the join may hide a gap in
  // the middle of the text). Persisted for the same reason as `truncated`:
  // the damaged text reads like a whole answer, and the warning under it must
  // survive a reload. Cleared by regenerating the message (the row is
  // replaced), never by further continuation rounds — the dubious seam stays
  // in the text no matter how much grows after it.
  if (!messagesCols.some((c) => c.name === 'seam_suspect')) {
    db.exec('ALTER TABLE messages ADD COLUMN seam_suspect INTEGER NOT NULL DEFAULT 0');
  }

  // Migration: messages.search_wish_query / search_wish_error — the model
  // called web_search and nobody looked (design/mockup-search-wish-card.html).
  // Persisted for the same reason as `truncated`: an answer written without a
  // search reads exactly like one written with it, so a card that lives only in
  // the stream leaves the reader believing a stale answer is current. Reported
  // 2026-08-25: leave the chat and come back and the card is gone.
  //
  // Only DETERMINISTIC causes are stored — the same rule as fail_reason above.
  // 'no-search-provider' (no key) and 'tavily-invalid-key' (a stored key
  // Tavily rejects) stay true across reloads; 'tavily-quota-exhausted' is
  // time-dependent (Tavily resets on the 1st) and is deliberately transient,
  // so a chat opened next month does not claim an allowance is still gone.
  if (!messagesCols.some((c) => c.name === 'search_wish_query')) {
    db.exec('ALTER TABLE messages ADD COLUMN search_wish_query TEXT');
  }
  if (!messagesCols.some((c) => c.name === 'search_wish_error')) {
    db.exec('ALTER TABLE messages ADD COLUMN search_wish_error TEXT');
  }

  // Migration: messages.quote_highlight_id — the highlight an "Ask in chat"
  // quote was taken from (design/mockup-quote-jump-to-source.html, variant A).
  // The quote itself lives inside content as markdown blockquote lines; this
  // is the anchor that makes it clickable, so the bubble can jump back to the
  // passage. Deliberately ONE column and no FK: the id points at either
  // highlights (PDF) or message_highlights (chat text), and the frontend
  // resolves which via the tree-highlights list — a lookup that also answers
  // "does the source still exist?". Messages sent before this column existed,
  // and PDF selections saved without a color (no highlight row at all,
  // decision 2026-07-21), keep it null and render as plain quotes.
  if (!messagesCols.some((c) => c.name === 'quote_highlight_id')) {
    db.exec('ALTER TABLE messages ADD COLUMN quote_highlight_id TEXT');
  }

  // Migration: messages.overview_request — whether this user question was
  // sent as the Video overview (structurePrompt). Persisted instead of
  // re-derived, because the backend must not guess it from the question
  // text (the same flag would then depend on the app language and on the
  // user rewording the prompt, see buildSystemAndHistory). Without this,
  // regenerating a failed overview answer (the "retry" / "local model"
  // buttons on the quota-exhausted card) lost the flag and fell into
  // retrieval/chunking instead of the full-text overview mode it started in.
  if (!messagesCols.some((c) => c.name === 'overview_request')) {
    db.exec('ALTER TABLE messages ADD COLUMN overview_request INTEGER NOT NULL DEFAULT 0');
  }

  // Migration: messages.correction — the learning part of a corrected
  // question (ADR-0019): JSON `{ original, note, words }`. The corrected
  // wording itself IS `content` (what the model saw, what the bubble shows,
  // what highlights anchor to); this column keeps what the user typed, the
  // one note and the new words for the card under the bubble. NULL on
  // questions sent with the setting off, on questions that needed nothing,
  // and on every question from before the column existed.
  if (!messagesCols.some((c) => c.name === 'correction')) {
    db.exec('ALTER TABLE messages ADD COLUMN correction TEXT');
  }

  // Migration: messages.covered_until_seconds — the second the transcript
  // handed to THIS answer actually reached, when the context budget cut it.
  //
  // The Video overview's progress is read from its own time marks, and that
  // only works while the marks are evidence. Measured 2026-09-02 (Neel Nanda,
  // 3:57:44): the transcript was cut at 1:41:43, the truncation note named the
  // video's full length, and the model closed its last section at 3:57:44 —
  // a 2 h 16 min chapter over material it had never seen. The overview then
  // read as complete, nothing asked to be continued, and 57 % of the video
  // was gone without a trace. This column is the outside measurement that the
  // answer cannot talk its way past: a mark beyond it is an echo of the
  // prompt, not coverage.
  if (!messagesCols.some((c) => c.name === 'covered_until_seconds')) {
    db.exec('ALTER TABLE messages ADD COLUMN covered_until_seconds INTEGER');
  }

  // Migration: papers.extracted_text — lazily filled plain-text cache of the
  // PDF, fed into the chat context so the model can answer questions about
  // the paper (see pdf-text.js).
  const papersCols = db.prepare('PRAGMA table_info(papers)').all();
  if (!papersCols.some((c) => c.name === 'extracted_text')) {
    db.exec('ALTER TABLE papers ADD COLUMN extracted_text TEXT');
  }

  // Migration: message_highlights.child_chat_id — the chat branched from
  // this chat-text highlight, mirroring highlights.chat_id (PDF side). Same
  // ON DELETE SET NULL: the highlight outlives its branch.
  const messageHighlightsCols = db.prepare('PRAGMA table_info(message_highlights)').all();
  if (!messageHighlightsCols.some((c) => c.name === 'child_chat_id')) {
    db.exec(
      'ALTER TABLE message_highlights ADD COLUMN child_chat_id TEXT REFERENCES chats(id) ON DELETE SET NULL',
    );
    db.exec(
      'CREATE INDEX IF NOT EXISTS idx_message_highlights_child_chat ON message_highlights(child_chat_id)',
    );
  }

  // Migration: source_chunks — paragraph chunks + embeddings for the
  // retrieval mode of long sources (retrieval.js, ADR-0006). Pure cache:
  // regenerable at any time from papers.extracted_text or videos.transcript.
  // text_hash holds the hash of the source text the chunks were built from —
  // if it changes (e.g. re-extraction of a truncated cache), chunking is
  // redone. embedding is a Float32 BLOB (cosine search in JS; with ~100–200
  // chunks per source no vector database is needed).
  db.exec(`
    CREATE TABLE IF NOT EXISTS source_chunks (
      id TEXT PRIMARY KEY,
      source_type TEXT NOT NULL CHECK(source_type IN ('paper', 'video', 'html')),
      source_id TEXT NOT NULL,
      chunk_index INTEGER NOT NULL,
      heading TEXT,
      content TEXT NOT NULL,
      embedding BLOB,
      text_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_source_chunks_source
      ON source_chunks(source_type, source_id, chunk_index);
  `);

  // Migration: usage_log — token counts of every response (ADR-0008 slice 7).
  // Basis of the cost estimate (× registry price table) and the free-tier
  // daily counter. Pure metrics, NEVER conversation content.
  db.exec(`
    CREATE TABLE IF NOT EXISTS usage_log (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      model TEXT NOT NULL,
      prompt_tokens INTEGER,
      completion_tokens INTEGER,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_usage_log_created ON usage_log(created_at);
  `);

  // Migration: usage_log.kind / usage_log.outcome — WHERE a call came from and
  // HOW it ended (2026-08-11). The log used to have exactly one writer, the
  // successful chat answer in routes/messages.js, so the model window claimed
  // "0/20" for Gemini Flash while the daily quota was long exhausted: title
  // generation, /btw, Explain and passage titles spent the same quota
  // invisibly, and a 429 — a spent call as well — left no trace at all
  // (measured 2026-08-10: four logged Flash answers, full limit).
  //   kind:    'chat' | 'title' | 'btw' | 'explain' | 'passage_title'
  //   outcome: 'ok' | 'failed' | 'quota'
  // The defaults carry the meaning of the existing rows: every one of them was
  // a successful chat answer, because nothing else could write one.
  const usageCols = db.prepare("PRAGMA table_info('usage_log')").all();
  if (!usageCols.some((c) => c.name === 'kind')) {
    db.exec("ALTER TABLE usage_log ADD COLUMN kind TEXT NOT NULL DEFAULT 'chat'");
  }
  if (!usageCols.some((c) => c.name === 'outcome')) {
    db.exec("ALTER TABLE usage_log ADD COLUMN outcome TEXT NOT NULL DEFAULT 'ok'");
  }

  // Migration: embedding_model — the stamp of the model that embedded the
  // chunks (ADR-0006 addendum 2026-07-25). Vectors of different models live
  // in incompatible spaces; a mismatch means a rebuild. Existing rows
  // without a stamp come from nomic-embed-text (the model before the switch
  // to bge-m3) and are rebuilt on the next access.
  const chunkCols = db.prepare("PRAGMA table_info('source_chunks')").all();
  if (!chunkCols.some((c) => c.name === 'embedding_model')) {
    db.exec("ALTER TABLE source_chunks ADD COLUMN embedding_model TEXT NOT NULL DEFAULT 'nomic-embed-text'");
  }

  // Migration: allow source_type 'html' (ADR-0013). SQLite cannot alter a CHECK
  // constraint, so a table still carrying the old one is rebuilt with its rows
  // copied over. Idempotent: the rebuilt table's SQL names 'html'.
  const chunkSql = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'source_chunks'").get();
  if (chunkSql && !chunkSql.sql.includes("'html'")) {
    db.transaction(() => {
      db.exec(`
        CREATE TABLE source_chunks_new (
          id TEXT PRIMARY KEY,
          source_type TEXT NOT NULL CHECK(source_type IN ('paper', 'video', 'html')),
          source_id TEXT NOT NULL,
          chunk_index INTEGER NOT NULL,
          heading TEXT,
          content TEXT NOT NULL,
          embedding BLOB,
          text_hash TEXT NOT NULL,
          created_at TEXT NOT NULL,
          embedding_model TEXT NOT NULL DEFAULT 'nomic-embed-text'
        );
        INSERT INTO source_chunks_new
          SELECT id, source_type, source_id, chunk_index, heading, content, embedding,
                 text_hash, created_at, embedding_model FROM source_chunks;
        DROP TABLE source_chunks;
        ALTER TABLE source_chunks_new RENAME TO source_chunks;
        CREATE INDEX IF NOT EXISTS idx_source_chunks_source
          ON source_chunks(source_type, source_id, chunk_index);
      `);
    })();
  }

  // Reference links: the citations a paper prints and the works behind them.
  //
  // paper_references is the bibliography — one row per DISTINCT anchor, since
  // a work cited five times has one reference row. `work_*` is filled by the
  // OpenAlex match and stays NULL for a row nothing resolved; such a row
  // still shows its printed `raw_text` in the UI.
  //
  // paper_citations is the click targets — one row per mark in the running
  // text, in PDF user space so the frontend can scale it to any zoom.
  //
  // Both are a CACHE, rebuildable from the PDF at any time, so they cascade
  // away with the paper and carry no migration burden of their own.
  db.exec(`
    CREATE TABLE IF NOT EXISTS paper_references (
      id TEXT PRIMARY KEY,
      paper_id TEXT NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
      anchor TEXT NOT NULL,
      ordinal INTEGER NOT NULL,
      raw_text TEXT NOT NULL,
      label TEXT,
      work_openalex_id TEXT,
      work_title TEXT,
      work_authors_json TEXT,
      work_year INTEGER,
      work_citations INTEGER,
      -- Where OpenAlex says the work appeared, kept apart from parsed_venue
      -- (which is read off the printed row) so a resolved fact and a guess
      -- stay distinguishable.
      work_venue TEXT,
      -- Set once the second source has been asked for the facts of this row,
      -- hit or miss.
      facts_done INTEGER NOT NULL DEFAULT 0,
      doi TEXT,
      arxiv_id TEXT,
      pdf_url TEXT,
      -- Read off the printed row itself (reference-parse.js). Kept apart from
      -- the work_* columns so the UI can still tell "OpenAlex knows this" from
      -- "we read it off the page", while both fill the same card layout.
      parsed_title TEXT,
      parsed_authors_json TEXT,
      parsed_venue TEXT,
      parsed_year INTEGER,
      -- Set once a title lookup has run for this row, hit or miss. A row
      -- nothing can find must not be searched again on every click.
      lookup_done INTEGER NOT NULL DEFAULT 0,
      -- The silent web search for a full text the paper never linked
      -- (fulltext-search.js). fulltext_host is the only trace of the search
      -- the card shows; fulltext_done marks a miss as well as a hit.
      fulltext_url TEXT,
      fulltext_host TEXT,
      fulltext_done INTEGER NOT NULL DEFAULT 0,
      UNIQUE(paper_id, anchor)
    );

    CREATE TABLE IF NOT EXISTS paper_citations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      paper_id TEXT NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
      reference_id TEXT REFERENCES paper_references(id) ON DELETE CASCADE,
      anchor TEXT NOT NULL,
      page INTEGER NOT NULL,
      x0 REAL NOT NULL, y0 REAL NOT NULL, x1 REAL NOT NULL, y1 REAL NOT NULL,
      -- The line the glyphs of this mark sit on. The rect above is the LINK
      -- BOX, whose distance to that line differs per paper, so the underline
      -- is hung off the baseline instead (pdf-citations.js). NULL means the
      -- geometry predates the measurement and gets refreshed on next read.
      baseline REAL
    );

    CREATE INDEX IF NOT EXISTS idx_paper_citations_paper
      ON paper_citations(paper_id, page);
    CREATE INDEX IF NOT EXISTS idx_paper_references_paper
      ON paper_references(paper_id);
  `);

  // Migration: paper_references.parsed_* — for databases created before the
  // printed row was parsed (2026-08-09).
  const refCols = db.prepare("PRAGMA table_info('paper_references')").all();
  for (const [name, type] of [
    ['parsed_title', 'TEXT'],
    ['parsed_authors_json', 'TEXT'],
    ['parsed_venue', 'TEXT'],
    ['parsed_year', 'INTEGER'],
    ['lookup_done', 'INTEGER NOT NULL DEFAULT 0'],
    // The silent web search for a full text the paper never linked
    // (design/mockup-citation-card-standard.html § 04, 2026-08-10).
    // `fulltext_host` is the one thing the card admits about the search;
    // `fulltext_done` remembers a MISS too, so a row nothing can find is not
    // searched again on every click — the same economy as lookup_done.
    // Where OpenAlex says the work appeared. Separate from parsed_venue (read
    // off the printed row), so the UI can still tell a resolved fact from a
    // guess — and prefer the resolved one (2026-08-12).
    ['work_venue', 'TEXT'],
    // Set once the second source has been asked for this row's facts, hit or
    // miss — a reference nothing can find must not be asked again on every
    // click (2026-08-12).
    ['facts_done', 'INTEGER NOT NULL DEFAULT 0'],
    ['fulltext_url', 'TEXT'],
    ['fulltext_host', 'TEXT'],
    ['fulltext_done', 'INTEGER NOT NULL DEFAULT 0'],
  ]) {
    if (!refCols.some((c) => c.name === name)) {
      db.exec(`ALTER TABLE paper_references ADD COLUMN ${name} ${type}`);
    }
  }

  // Migration: paper_citations.baseline — for databases whose citation
  // geometry was written before the underline was hung off the text baseline
  // (2026-08-10). Old rows keep NULL and are re-measured from the PDF on the
  // next read (references.js), so no re-import is needed.
  const citeCols = db.prepare("PRAGMA table_info('paper_citations')").all();
  if (!citeCols.some((c) => c.name === 'baseline')) {
    db.exec('ALTER TABLE paper_citations ADD COLUMN baseline REAL');
  }

  // Migration: papers.citation_geometry_version — which measurement the rows
  // in paper_citations came from. 0 means "written before the underline was
  // hung off the text baseline" (2026-08-10); such a paper is re-measured from
  // its own PDF on the next read, so no re-import is needed.
  const paperCols1 = db.prepare('PRAGMA table_info(papers)').all();
  if (!paperCols1.some((c) => c.name === 'citation_geometry_version')) {
    db.exec('ALTER TABLE papers ADD COLUMN citation_geometry_version INTEGER NOT NULL DEFAULT 0');
  }

  // Migration: papers.references_status — 'pending' | 'ready' | 'none'.
  // 'none' is the honest answer for a Word export or a scan: extraction ran
  // and found nothing, so the UI must not keep showing a spinner.
  const paperCols2 = db.prepare('PRAGMA table_info(papers)').all();
  if (!paperCols2.some((c) => c.name === 'references_status')) {
    db.exec("ALTER TABLE papers ADD COLUMN references_status TEXT NOT NULL DEFAULT 'pending'");
  }
  // Migration: papers.openalex_id — which work this PDF IS. It answers
  // "do I already have this one?" when a citation offers to open a paper,
  // so the same work never becomes two trees.
  if (!paperCols2.some((c) => c.name === 'openalex_id')) {
    db.exec('ALTER TABLE papers ADD COLUMN openalex_id TEXT');
  }

  // Migration: chats.cited_from_chat_id / cited_ref_label — where a tree came
  // from when it was opened out of another paper's citation. Mirrors the
  // "Branched from" line the branch header already shows, pointed at a
  // different kind of parent (design/mockup-paper-reference-links.html § 07).
  const chatCols2 = db.prepare('PRAGMA table_info(chats)').all();
  if (!chatCols2.some((c) => c.name === 'cited_from_chat_id')) {
    db.exec('ALTER TABLE chats ADD COLUMN cited_from_chat_id TEXT REFERENCES chats(id) ON DELETE SET NULL');
  }
  if (!chatCols2.some((c) => c.name === 'cited_ref_label')) {
    db.exec('ALTER TABLE chats ADD COLUMN cited_ref_label TEXT');
  }

  // Migration: chats.pinned_at — a root chat the user keeps coming back to,
  // lifted out of the date sections into one "Pinned" section at the top of
  // the sidebar (design/mockup-pinned-chats.html, variant A, decided
  // 2026-08-11). NULL means not pinned; that is the only state that exists
  // today, so the section simply doesn't render until something is pinned.
  //
  // A TIMESTAMP rather than a boolean flag: the section orders itself
  // most-recently-pinned first, which needs no second column, and it keeps
  // the same shape as every other "when did this happen" column in the schema.
  // Only ROOT chats are ever pinned — the sidebar section lists trees, and a
  // pinned branch would have no tree to sit in (enforced in routes/chats.js).
  if (!chatCols2.some((c) => c.name === 'pinned_at')) {
    db.exec('ALTER TABLE chats ADD COLUMN pinned_at TEXT');
  }

  // Migration: categories — containers for ROOT chats that the USER names,
  // next to the two groupings the system imposes (Pinned, and the relative
  // date sections). design/mockup-sidebar-categories-v2.html, decided
  // 2026-08-16.
  //
  // A subcategory is just a category with a parent — one table, not two, so
  // renaming and deleting are the same code at both levels. Depth is capped at
  // TWO by a rule in routes/categories.js, not by the schema: SQLite cannot
  // express "a row with a parent may not have children", and encoding it as a
  // level column would let the two representations drift apart.
  //
  // `collapsed` lives here because it belongs to the category, which has a row
  // to hang off. The collapse state of the DATE sections has no such row and
  // stays in the frontend's localStorage next to the sidebar's own flag.
  db.exec(`
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      parent_id TEXT REFERENCES categories(id) ON DELETE CASCADE,
      position INTEGER NOT NULL DEFAULT 0,
      collapsed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    )
  `);

  // chats.category_id — NULL means "uncategorised", which is where every chat
  // starts and where a chat returns when its category is deleted. It points at
  // either level: filing into "Robotics" and filing into "Robotics / Teleop
  // data" are the same column, because a subcategory is a category.
  if (!chatCols2.some((c) => c.name === 'category_id')) {
    db.exec('ALTER TABLE chats ADD COLUMN category_id TEXT REFERENCES categories(id) ON DELETE SET NULL');
  }

  // Invariant: a chat is filed OR pinned, never both — the two answer the same
  // question (where does this tree live), and holding both left chats sitting
  // in a category while their menu still offered "Unpin" (user report
  // 2026-08-16). routes/chats.js keeps this true going forward; this repairs
  // rows written before the rule existed. Idempotent and normally a no-op.
  db.exec('UPDATE chats SET pinned_at = NULL WHERE category_id IS NOT NULL AND pinned_at IS NOT NULL');

  // A model the provider switched off leaves the SETTING behind (user report
  // 2026-09-04). Groq retired llama-3.3-70b-versatile for free and developer
  // keys in August 2026, and the picker still had it selected: every answer
  // began with a 404, the ladder moved on, and the only visible trace was a
  // "no longer available" badge that a backend restart wiped, because that
  // state lives in memory. Removing it from the registry is not enough — the
  // stored choice has to move with it, or it resolves to the unknown-model
  // fallback and keeps costing a failed call per question.
  // Written as a list, not a special case: the next retirement is a line here.
  const RETIRED_MODELS = {
    groq_model: {
      'llama-3.3-70b-versatile': 'qwen/qwen3.8-27b',
      'llama-3.1-8b-instant': 'openai/gpt-oss-20b',
    },
  };
  for (const [key, replacements] of Object.entries(RETIRED_MODELS)) {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
    const replacement = row && replacements[row.value];
    if (replacement) {
      db.prepare('UPDATE settings SET value = ? WHERE key = ?').run(replacement, key);
      console.warn(`[settings] ${key}: "${row.value}" was retired by the provider — switched to "${replacement}".`);
    }
  }

  return db;
}

module.exports = { createDb, DB_PATH };
