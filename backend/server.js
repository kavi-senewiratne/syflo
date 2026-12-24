require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');
const { createDb } = require('./database');

// One folder for database AND uploads (paths.js). Before 2026-08-21 these two
// disagreed — the database went to backend/, the uploads to the repo root —
// so a copied installation arrived with dangling attachment links.
const { resolveDataDir, migrateLegacyData } = require('./paths');

const DATA_DIR = resolveDataDir();
const DEFAULT_UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

// options.uploadsDir lets a test hand in a throwaway folder. Without it a test
// would have to guess the real one and write probe files into the user's own
// attachments — the same class of mistake that moved a real database into a
// temp folder on 2026-08-21.
function createApp(db, options = {}) {
  const UPLOADS_DIR = options.uploadsDir || DEFAULT_UPLOADS_DIR;
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  const app = express();
  // No CORS layer on purpose: every legitimate client is same-origin (Vite
  // proxies /api in dev, Electron loads the backend origin directly), so
  // browsers must NOT be granted cross-origin access to chats and settings.
  app.use(express.json());

  // Per-source origins (src-<id>.localhost) are answered here and never fall
  // through to the guard below or to any API/app route (ADR-0013 decision 4).
  app.use(require('./source-origin').sourceOrigin(db));

  // DNS-rebinding guard: a malicious site can point its own hostname at
  // 127.0.0.1 and bypass same-origin checks — the Host header is the tell.
  const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
  app.use((req, res, next) => {
    const hostname = (req.headers.host || '').replace(/:\d+$/, '');
    if (!LOCAL_HOSTS.has(hostname)) {
      return res.status(403).json({ error: 'forbidden host' });
    }
    next();
  });

  // Serve uploaded files for the frontend
  // (display images/documents in old messages). Forced download headers:
  // an uploaded HTML file must never execute same-origin with the app
  // (<img> rendering is unaffected by Content-Disposition).
  app.use('/uploads', express.static(UPLOADS_DIR, {
    setHeaders: (res) => {
      res.setHeader('Content-Disposition', 'attachment');
      res.setHeader('X-Content-Type-Options', 'nosniff');
    },
  }));

  // options.messages: e.g. { extractPdfTextFn } — injectable for tests.
  // Built BEFORE the chats router: the passage-title endpoint there shares
  // this router's quota memory, so an exhausted provider is skipped and a
  // fresh wall is remembered for the picker badges (2026-08-02).
  const messagesRouter = require('./routes/messages')(db, UPLOADS_DIR, options.messages);
  app.use('/api/chats', require('./routes/chats')(db, {
    isQuotaCoolingDown: messagesRouter.isQuotaCoolingDown,
    markQuotaCooldown: messagesRouter.markQuotaCooldown,
    // A successful side-task call proves the model answers again, so it must
    // clear the entry too — otherwise a model stays "Status unbekannt" in the
    // picker until a full chat answer happens to hit it (2026-08-21).
    clearQuotaCooldown: messagesRouter.clearQuotaCooldown,
  }));
  app.use('/api/chats/:chatId/messages', messagesRouter);
  // Sidebar categories — user-made containers for root chats, one nesting
  // level deep (design/mockup-sidebar-categories-v2.html).
  app.use('/api/categories', require('./routes/categories')(db));
  // Quota-cooldown snapshot for the model-picker badges (mockup-quota-states
  // §06). The map lives in the messages router — the only place quotas are
  // learned — so this is just a read-through.
  app.get('/api/quota-cooldowns', (req, res) => {
    res.json({ cooldowns: messagesRouter.getQuotaCooldowns() });
  });
  // explain shares the chat's conversation-context builder (KV prefix
  // sharing, 2026-07-25): a word explanation thus hits Ollama's cache
  // instead of evicting the single KV slot with a standalone prompt.
  // It also shares the chat's quota memory (2026-07-28): a definition that
  // hits a limit fails over along the same candidate ladder, and known
  // walls are skipped by both routes.
  // /btw shares the chat's context builder for the same reason explain does —
  // an aside that cannot see the conversation cannot answer "what does this
  // mean?". The traffic is one-way: the conversation never sees the aside.
  app.use('/api/btw', require('./routes/btw')(db, {
    buildSystemAndHistory: messagesRouter.buildSystemAndHistory,
    isQuotaCoolingDown: messagesRouter.isQuotaCoolingDown,
    markQuotaCooldown: messagesRouter.markQuotaCooldown,
    // A successful side-task call proves the model answers again, so it must
    // clear the entry too — otherwise a model stays "Status unbekannt" in the
    // picker until a full chat answer happens to hit it (2026-08-21).
    clearQuotaCooldown: messagesRouter.clearQuotaCooldown,
  }));
  // The learning map (ADR-0020): coach answers, link proposals and review
  // judging are side tasks like /btw — same quota memory, same ladder.
  app.use('/api/coach', require('./routes/coach')(db, {
    isQuotaCoolingDown: messagesRouter.isQuotaCoolingDown,
    markQuotaCooldown: messagesRouter.markQuotaCooldown,
  }));
  app.use('/api/explain', require('./routes/explain')(db, {
    buildSystemAndHistory: messagesRouter.buildSystemAndHistory,
    isQuotaCoolingDown: messagesRouter.isQuotaCoolingDown,
    markQuotaCooldown: messagesRouter.markQuotaCooldown,
    // A successful side-task call proves the model answers again, so it must
    // clear the entry too — otherwise a model stays "Status unbekannt" in the
    // picker until a full chat answer happens to hit it (2026-08-21).
    clearQuotaCooldown: messagesRouter.clearQuotaCooldown,
  }));
  // options.papers: e.g. { extractPdfTextFn, embedTextsFn } — injectable for tests.
  app.use('/api/papers', require('./routes/papers')(db, UPLOADS_DIR, options.papers));
  // URL import must come first: /from-url is not an :id of the router below.
  // The render channel file is how a backend started BEFORE Electron finds the
  // renderer (ignored under Jest so tests never reach a running app).
  app.use('/api/html-sources', require('./routes/html-sources-url')(db, UPLOADS_DIR, {
    ...options.htmlSources,
    urlImport: {
      channelFile: process.env.NODE_ENV === 'test' ? null : path.join(resolveDataDir(), 'render-channel.json'),
      ...(options.htmlSources && options.htmlSources.urlImport),
    },
  }));
  app.use('/api/html-sources', require('./routes/html-sources')(db, UPLOADS_DIR, options.htmlSources));
  app.use('/api/html-highlights', require('./routes/html-highlights')(db));
  app.use('/api/html-sources', require('./routes/html-sources-embed')(db));
  // options.youtube: { searchVideosFn, fetchTranscriptFn } — injectable for tests.
  app.use('/api/youtube', require('./routes/youtube')(db, options.youtube));
  // Highlights + labels: paths like /api/papers/:id/highlights and
  // /api/highlight-labels live in one router, hence mounted on /api.
  app.use('/api', require('./routes/highlights')(db));
  // Chat text highlights: /api/chats/:id/message-highlights and
  // /api/message-highlights/:id share one router → mounted on /api.
  app.use('/api', require('./routes/message-highlights')(db));
  // Colored marks in a video transcript — the third highlight anchor
  // (design/mockup-transcript-selection.html, 2026-08-16).
  app.use('/api', require('./routes/transcript-highlights')(db));
  // Tree-wide highlight overview for the highlights drawer:
  // /api/chats/:id/tree-highlights → mounted on /api.
  app.use('/api', require('./routes/tree-highlights')(db));
  // Notes on highlights and free /note notes, plus the all-notes page:
  // /api/notes, /api/notes/highlight/:kind/:id, /api/chats/:id/notes.
  app.use('/api', require('./routes/notes')(db));
  // Bookmarks (ADR-0022): where the learner stopped, one per tree.
  app.use('/api', require('./routes/bookmarks')(db));
  // The remembered definition of a highlighted passage (ADR-0017):
  // /api/definitions/highlight/:kind/:id.
  app.use('/api', require('./routes/definitions')(db));
  app.use('/api/settings', require('./routes/settings')(db, {
    // Provider switches release waiting local questions whose provider is
    // now cloud (mockup-model-flow §07).
    onLLMSettingsChanged: () => messagesRouter.reevaluateQueue(),
    ollamaFetch: options.ollamaFetch,
    // options.ollamaDaemon: { ensure } — the daemon Syflo starts itself when
    // the provider switches to a local model (ADR-0014). Absent in tests.
    ollamaDaemon: options.ollamaDaemon,
  }));
  // options.transcribe: { manager } — injectable for tests (fake whisper).
  app.use('/api/transcribe', require('./routes/transcribe')(options.transcribe));
  app.use('/api/search', require('./routes/search')(db));
  // options.system: { platform, arch, totalmem, exec } and options.ollamaFetch
  // — the hardware probes and the Ollama daemon, injectable for tests.
  app.use('/api/system', require('./routes/system')(db, { system: options.system, ollamaFetch: options.ollamaFetch }));
  app.use('/api/usage', require('./routes/usage')(db));
  // Hands the frontend the Web3Forms access key + diagnostics — the actual
  // POST to Web3Forms happens client-side (their free plan blocks server calls).
  app.use('/api/feedback', require('./routes/feedback')(db));

  // Packaged desktop app (Electron): serve the built frontend same-origin
  // so the relative /api calls work without a proxy.
  // Mounted after the API routes so /api and /uploads keep precedence.
  const frontendDir = options.frontendDir ?? process.env.SYFLO_FRONTEND_DIR;
  if (frontendDir) {
    app.use(express.static(frontendDir));
    // SPA fallback: unknown non-API paths get the index.html
    app.get(/^\/(?!api\/|uploads\/).*/, (req, res) => {
      res.sendFile(path.join(frontendDir, 'index.html'));
    });
  }

  app.use((err, req, res, next) => {
    console.error('Error:', err.message);
    res.status(500).json({ error: err.message });
  });

  return app;
}

if (require.main === module) {
  // One-time move of a pre-npm installation. Runs only from the real entry
  // point — never from a require, and never from a test: migrateLegacyData
  // throws unless both paths are handed in, so no default can reach a real
  // install (that mistake cost an 11 MB database once, on 2026-08-21).
  const legacyDir = __dirname;
  const { moved } = migrateLegacyData({
    legacyDir,
    legacyUploadsDir: path.join(legacyDir, '..', 'uploads'),
    // whisper.js read the model from <repo>/models before the move.
    legacyModelsDir: path.join(legacyDir, '..', 'models'),
    dataDir: DATA_DIR,
  });
  if (moved.length > 0) {
    console.log(`Moved existing data to ${DATA_DIR}: ${moved.join(', ')}`);
  }

  const db = createDb();

  // Empty chats abandoned by quitting/reloading the app never hit the
  // frontend's navigation cleanup — sweep them here (see cleanup.js).
  const { sweepAbandonedChats } = require('./cleanup');
  const swept = sweepAbandonedChats(db);
  if (swept > 0) {
    console.log(`Removed ${swept} abandoned empty chat${swept === 1 ? '' : 's'}`);
  }

  // Ollama is started by Syflo when — and only when — a local model is the
  // chosen provider (ADR-0014): a cloud-only user never pays for a daemon
  // they do not use. Found running → left alone; started here → stopped with
  // the backend. The daemon's chatter goes to ollama.log beside the database,
  // one session per file.
  const { createOllamaDaemon, findOllamaBinary } = require('./ollama-daemon');
  const { getSetting } = require('./llm');
  const os = require('os');
  const { spawn, spawnSync } = require('child_process');
  const ollamaDaemon = createOllamaDaemon({
    fetch: (...args) => fetch(...args),
    spawn,
    spawnSync,
    findBinary: () => findOllamaBinary({ homedir: os.homedir(), exists: fs.existsSync }),
    env: process.env,
    log: (line) => console.log(`[ollama] ${line}`),
    logFd: fs.openSync(path.join(DATA_DIR, 'ollama.log'), 'w'),
    waitMs: 10000,
  });
  // `node --watch` restarts this process on every save, and each restart
  // would otherwise stop the daemon and reload the model; the next start
  // finds it running and leaves it. SYFLO_KEEP_OLLAMA=1 is the supported
  // switch; WATCH_REPORT_DEPENDENCIES is the marker Node itself puts into a
  // watch-mode child (seen on Node 22, undocumented) so plain `npm run dev`
  // behaves without anyone remembering the variable.
  const keepOllama = process.env.SYFLO_KEEP_OLLAMA === '1' || process.env.WATCH_REPORT_DEPENDENCIES !== undefined;
  const stopDaemon = () => {
    if (!keepOllama) ollamaDaemon.stop();
  };
  const stopDaemonAndExit = () => {
    stopDaemon();
    process.exit(0);
  };
  // The launcher (bin/syflo.js, electron/main.js) ends the backend with a
  // signal; Node would exit without running 'exit' handlers for it, and an
  // orphaned daemon would hold the port and the GPU memory.
  process.on('SIGINT', stopDaemonAndExit);
  process.on('SIGTERM', stopDaemonAndExit);
  process.on('exit', stopDaemon);
  // SYFLO_EXIT_ON_STDIN_END=1: the launcher holds a pipe to this stdin and
  // closes it to ask for a shutdown — the one request that arrives on every
  // platform (a kill on Windows runs no handler at all) and also when the
  // launcher itself dies without a goodbye. Opt-in, because a stdin that is
  // /dev/null ends at once.
  if (process.env.SYFLO_EXIT_ON_STDIN_END === '1') {
    process.stdin.on('end', stopDaemonAndExit);
    process.stdin.on('error', stopDaemonAndExit);
    process.stdin.resume();
  }

  const app = createApp(db, { ollamaDaemon });
  const PORT = process.env.PORT || 3001;
  // Loopback only: Syflo is a single-user local app — other devices on the
  // network must not reach chats, uploads, or stored keys.
  const listen = () =>
    app.listen(PORT, '127.0.0.1', () => {
      console.log(`Syflo backend running on http://localhost:${PORT}`);
    });
  // With a local model chosen the port opens only once Ollama answers (or
  // has given up): the launcher waits for this port before it shows the
  // window, so the first question never races a daemon that is still
  // binding. ensure() never rejects; the second `listen` is belt and braces.
  if (getSetting(db, 'llm_provider') === 'ollama') ollamaDaemon.ensure().then(listen, listen);
  else listen();
}

module.exports = { createApp };
