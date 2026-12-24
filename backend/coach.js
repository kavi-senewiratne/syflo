/**
 * coach.js
 *
 * The learning map's logic (ADR-0020, 2026-12-05): the Lern-Coach that reads
 * one chat tree and answers "where was I unsure", "which thinking patterns do
 * I learn here", "how do I learn better" or a free question; cross-link
 * proposals between branches; and the review round (quiz) per branch.
 *
 * Everything the model sees is built here from the tree — titles, outcome
 * lines and the learner's own questions, never the paper. The model answers
 * in JSON and refers to branches and questions ONLY by short ids (B0, Q7…):
 * the spike against gemma4:12b (design/spike-coach) showed that real ids get
 * mangled and totals get invented, so ids are mapped back to real rows in
 * code (invented ones are dropped), counts are computed in code and handed
 * to the model as given facts, and the review verdict is a RULE over the
 * model's per-claim judgement rather than the model's own verdict.
 *
 * Provider handling copies routes/explain.js: the local provider is called
 * directly (no ladder, privacy guard), a cloud provider walks the shared
 * candidate ladder in quota.js. Every call is logged under usage kind 'coach'.
 */

const { randomUUID } = require('crypto');
const { getLLMClient, getSetting, noThinkExtras } = require('./llm');
const { callCloudLadder, isRateLimit, isModelUnavailable } = require('./quota');
const { recordUsage } = require('./usage');

// Time budget: a coach answer reads a whole tree, so it gets more room than
// a definition popup (explain: 20 s) but still ends before the user gives up.
const COACH_BUDGET_MS = 45000;
const COACH_CALL_MS = 30000;
const LOCAL_TIMEOUT_MS = 60000;

const MARKERS = new Set(['*Failed*', '*Interrupted*']);
const FIRST_ANSWER_CHARS = 300;
const ANSWER_CHARS = 1800;
const QUESTION_CHARS = 240;
const EVIDENCE_CHARS = 300;

const LANGUAGE_NAME = { de: 'German', en: 'English' };

// The chip questions as the user row of the coach conversation. Stored as
// user content (the learner's question in the learner's language), not as UI
// copy — the frontend renders the row, it does not translate it.
const CANONICAL_QUESTION = {
  de: {
    unsure: 'Wo war ich unsicher?',
    patterns: 'Welche Denkmuster lerne ich hier?',
    tips: 'Wie lerne ich besser?',
  },
  en: {
    unsure: 'Where was I unsure?',
    patterns: 'Which thinking patterns do I learn here?',
    tips: 'How do I learn better?',
  },
};

const clip = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
// The answer as a QUOTE (review card "answer back then"): heading lines and
// list markers go before the text is flattened — flattened, a "### Methoden"
// heading is no line any more, the frontend's excerpt could not drop it and
// cut it to a bare "###…" (user, 2026-12-17: "warum sehe ich ### hier?").
const quoteBody = (s) => String(s || '')
  .replace(/^\s{0,3}#{1,6}\s+.*$/gm, '')
  .replace(/^\s*(?:[-*+]|\d+[.)])\s+/gm, '');
const isRealAnswer = (m) =>
  m.role === 'assistant' && !!m.content && !MARKERS.has(m.content.trim());

// A learner's custom instructions once asked every answer to open with a
// language-correction block ("🇩🇪 **Deutsche Korrektur** … ━━━ … answer");
// twenty answers in the database still carry it. The coach quotes answers
// (the review card's "answer back then", the judge, the branch lines), and
// the block is not the answer (user, 2026-12-15: "Ich habe hier deutsche
// Korrektur bekommen, statt meiner Antwort"). So the body starts after the
// first rule line when the text opens with such a block; a block without a
// rule loses only its heading paragraph and the corrected sentence after it.
const CORRECTION_HEAD = /^\s*(?:\u{1F1E9}\u{1F1EA}|[*_#\s]*(?:Deutsche Korrektur|Dein Deutsch|German correction))/u;
const RULE_LINE = /^\s*(?:[━─—]{3,}|-{3,}|\*{3,})\s*$/m;
function answerBody(content) {
  const text = String(content || '');
  if (!CORRECTION_HEAD.test(text)) return text;
  const rule = RULE_LINE.exec(text);
  if (rule) return text.slice(rule.index + rule[0].length).trim();
  const paragraphs = text.split(/\n\s*\n/);
  return paragraphs.slice(2).join('\n\n').trim();
}
const words = (s) => String(s || '').trim().split(/\s+/).filter(Boolean);

function normalizeLanguage(language) {
  return language === 'en' ? 'en' : 'de';
}

// ─── Tree ────────────────────────────────────────────────────────────────────

/**
 * Walk the tree below `rootId` in tree order (depth-first, siblings by
 * creation time) and number branches B0… and questions Q1… (global across
 * the tree). B0 is the root.
 */
function loadTree(db, rootId) {
  const rows = db
    .prepare(
      `WITH RECURSIVE t(id) AS (
         SELECT id FROM chats WHERE id = ?
         UNION ALL
         SELECT c.id FROM chats c JOIN t ON c.parent_id = t.id
       )
       SELECT c.id, c.parent_id, c.title, c.outcome, c.created_at
         FROM t JOIN chats c ON c.id = t.id`,
    )
    .all(rootId);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const children = new Map();
  for (const r of rows) {
    if (!r.parent_id || !byId.has(r.parent_id)) continue;
    if (!children.has(r.parent_id)) children.set(r.parent_id, []);
    children.get(r.parent_id).push(r);
  }
  for (const list of children.values()) {
    list.sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0));
  }

  const ordered = [];
  const walk = (row, depth) => {
    ordered.push({ row, depth });
    for (const child of children.get(row.id) || []) walk(child, depth + 1);
  };
  const root = byId.get(rootId);
  if (root) walk(root, 0);

  const selectMessages = db.prepare(
    'SELECT id, role, content, created_at FROM messages WHERE chat_id = ? ORDER BY created_at ASC, rowid ASC',
  );
  const bIdOf = new Map(ordered.map(({ row }, i) => [row.id, 'B' + i]));
  let qn = 0;
  const branches = ordered.map(({ row, depth }) => {
    const msgs = selectMessages.all(row.id);
    const first = msgs.find(isRealAnswer);
    const questions = [];
    for (let i = 0; i < msgs.length; i++) {
      if (msgs[i].role !== 'user') continue;
      // The answer is the first real assistant message before the next
      // question; a '*Failed*' marker there means no answer.
      let answer = '';
      for (let j = i + 1; j < msgs.length && msgs[j].role !== 'user'; j++) {
        if (isRealAnswer(msgs[j])) { answer = clip(answerBody(msgs[j].content), ANSWER_CHARS); break; }
      }
      questions.push({
        id: 'Q' + (++qn),
        messageId: msgs[i].id,
        text: msgs[i].content,
        date: String(msgs[i].created_at || '').slice(0, 10),
        answer,
      });
    }
    return {
      id: bIdOf.get(row.id),
      chatId: row.id,
      parentId: row.parent_id && bIdOf.has(row.parent_id) ? bIdOf.get(row.parent_id) : null,
      depth,
      title: row.title || '',
      outcome: row.outcome || '',
      firstAnswer: first ? clip(answerBody(first.content), FIRST_ANSWER_CHARS) : '',
      questions,
    };
  });
  return { branches, questionCount: qn };
}

// ─── Stats (computed in code — the model invents totals) ─────────────────────

const WHAT_IS_RE = /\b(was ist|was sind|was bedeute[tn]|what is|what are|what does\b.*\bmean)\b/i;
const WHY_RE = /\b(warum|wieso|weshalb|why)\b/i;
const COMPARE_RE = /\b(statt|anstatt|unterschied|instead|difference|vs\.?|versus)\b/i;

function computeStats(tree) {
  const all = tree.branches.flatMap((b) => b.questions);
  const perBranch = tree.branches.map((b) => ({ id: b.id, questions: b.questions.length }));
  let most = null;
  for (const p of perBranch) {
    if (p.questions > 0 && (!most || p.questions > most.questions)) most = p;
  }
  return {
    questionCount: all.length,
    branchCount: tree.branches.length,
    evenings: new Set(all.map((q) => q.date).filter(Boolean)).size,
    whatIsCount: all.filter((q) => WHAT_IS_RE.test(q.text)).length,
    whyCount: all.filter((q) => WHY_RE.test(q.text)).length,
    compareCount: all.filter((q) => COMPARE_RE.test(q.text)).length,
    perBranch,
    mostAskedBranch: most ? most.id : null,
  };
}

// ─── Model call ──────────────────────────────────────────────────────────────

function parseJsonObject(raw) {
  const text = String(raw || '').replace(/^```(?:json)?\s*|\s*```$/g, '').trim();
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === 'object') return parsed;
  } catch (_) { /* fall through to the block search */ }
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      const parsed = JSON.parse(text.slice(start, end + 1));
      if (parsed && typeof parsed === 'object') return parsed;
    } catch (_) { /* no usable block */ }
  }
  throw new Error('coach-no-json');
}

/**
 * One JSON-mode completion on the active provider. Local: a direct call with
 * thinking off; cloud: the shared failover ladder. Returns the parsed object
 * or throws (no JSON, provider down, every cloud candidate exhausted).
 */
async function completeJson(db, { messages, label = 'coach', deps = {} }) {
  const activeProvider = getSetting(db, 'llm_provider');

  if (activeProvider === 'ollama') {
    let local = null;
    try {
      local = getLLMClient(db);
      const { client, model, provider } = local;
      const completion = await client.chat.completions.create(
        {
          model,
          ...noThinkExtras(provider),
          temperature: 0,
          response_format: { type: 'json_object' },
          messages,
        },
        { timeout: LOCAL_TIMEOUT_MS },
      );
      const parsed = parseJsonObject(completion.choices?.[0]?.message?.content);
      recordUsage(db, { provider, model, kind: 'coach', outcome: 'ok' });
      return parsed;
    } catch (err) {
      if (local) {
        recordUsage(db, { provider: local.provider, model: local.model, kind: 'coach', outcome: 'failed' });
      }
      throw err;
    }
  }

  let lastErr = null;
  const result = await callCloudLadder(db, {
    activeProvider,
    messages,
    budgetMs: COACH_BUDGET_MS,
    callMs: COACH_CALL_MS,
    isCoolingDown: deps.isCoolingDown,
    markCooldown: deps.markCooldown,
    label,
    extraBody: () => ({ temperature: 0 }),
    onError: (err, cand) => {
      recordUsage(db, {
        provider: cand.provider, model: cand.model, kind: 'coach',
        outcome: isRateLimit(err) ? 'quota' : 'failed',
      });
      if (!isRateLimit(err) && !isModelUnavailable(err)) lastErr = err;
    },
  });
  if (!result) {
    throw lastErr ?? new Error(
      'No configured cloud model could answer right now — try again in a moment or switch to the local model.',
    );
  }
  try {
    const parsed = parseJsonObject(result.raw);
    recordUsage(db, { provider: result.provider, model: result.model, kind: 'coach', outcome: 'ok' });
    return parsed;
  } catch (err) {
    recordUsage(db, { provider: result.provider, model: result.model, kind: 'coach', outcome: 'failed' });
    throw err;
  }
}

// ─── Prompts ─────────────────────────────────────────────────────────────────

function systemPrompt(language) {
  return (
    'You are the learning coach inside a reading app. You see only the branches of one ' +
    'chat tree (titles and outcome lines) and the learner\'s own questions, never the paper ' +
    'itself. Answer ONLY with valid JSON that matches the given schema, without markdown. ' +
    `Write every text value in ${LANGUAGE_NAME[language]}. Refer to branches and questions ` +
    'ONLY by their ids (B…, Q…) exactly as given; never invent ids. When the data does not ' +
    'support a statement, return empty lists instead of guessing.'
  );
}

function branchLines(tree, { withFirstAnswer = false, skipRoot = false } = {}) {
  return tree.branches
    .filter((b) => !(skipRoot && b.id === 'B0'))
    .map((b) => {
      const parent = b.parentId ? `(parent ${b.parentId})` : '(root)';
      let line = `${b.id} ${parent} · ${clip(b.title, 90)}`;
      if (b.outcome) line += ` · outcome: ${clip(b.outcome, 120)}`;
      if (withFirstAnswer && b.firstAnswer) line += ` · first answer: ${clip(b.firstAnswer, 260)}`;
      return line;
    })
    .join('\n');
}

function questionLines(tree) {
  const lines = tree.branches.flatMap((b) =>
    b.questions.map((q) => `${q.id} [${b.id}, ${q.date}] ${clip(q.text, QUESTION_CHARS)}`),
  );
  return lines.length ? lines.join('\n') : '(no questions)';
}

function contextBlock(tree) {
  return (
    `BRANCHES (id (parent) · title · outcome):\n${branchLines(tree)}\n\n` +
    `LEARNER'S QUESTIONS (id [branch, date] text):\n${questionLines(tree)}`
  );
}

const ANSWER_SCHEMA_TAIL =
  '"outro":"one sentence","actions":[{"kind":"quiz","branch":"B.."}]}';

function taskPrompt(kind, { tree, stats, question, history }) {
  switch (kind) {
    case 'unsure':
      return (
        `${contextBlock(tree)}\n\n` +
        'TASK: Where was the learner unsure? Find 2 to 4 places where the same thing was ' +
        'asked repeatedly or a question shows that something was misunderstood. Each place ' +
        'names its branch and the questions that show it. "actions" may suggest a review ' +
        'quiz for a branch worth revisiting (at most 2).\n' +
        'SCHEMA: {"intro":"one sentence","cards":[{"title":"at most 8 words","sub":"one ' +
        'sentence: what was unclear and why you think so","evidenceQuestions":["Q.."],' +
        '"branch":"B.."}],' + ANSWER_SCHEMA_TAIL
      );
    case 'patterns':
      // The learner wants ways of thinking, not the paper's vocabulary (user
      // decision 2026-12-14: "nicht Begriffe lernen, sondern was das
      // übersichtliche Denkmuster ist, um die Konzepte besser zu lernen"). The
      // model therefore also sees each branch's first answer — titles and
      // outcome lines alone made it list concepts, and the answer looked like
      // "where was I unsure".
      return (
        `BRANCHES (id (parent) · title · outcome · first answer):\n${branchLines(tree, { withFirstAnswer: true })}\n\n` +
        `LEARNER'S QUESTIONS (id [branch, date] text):\n${questionLines(tree)}\n\n` +
        'TASK: Which thinking patterns does this PAPER use (2 to 4)? A thinking pattern is a ' +
        'reusable WAY OF REASONING that carries over to other papers: a rule of thumb such as ' +
        '"reduce the new problem to a solved one", "trade off X against Y and say where the ' +
        'sweet spot is", "argue from what must stay invariant", "measure against the simplest ' +
        'baseline first". It is NEVER a term, concept, method name or fact of the paper: a ' +
        'card whose title is a noun from the branches ("attention", "KV cache", "the loss") ' +
        'is wrong. The patterns are the paper\'s, not the learner\'s. For each pattern: ' +
        '"title" names the pattern as a short imperative or rule of thumb; "sub" says in one ' +
        'or two sentences how the paper applies it and which branches show it; "action" says ' +
        'in one sentence how the learner can think with this pattern to understand the ' +
        'concepts of this paper better (second person); "evidenceQuestions" lists the ' +
        'learner\'s own questions that touch it (may be empty) and "quote" the ONE question ' +
        'id worth citing, or null. The outro names a pattern the learner never asked about, ' +
        'if there is one.\n' +
        'SCHEMA: {"intro":"one sentence","cards":[{"title":"at most 8 words, a rule of ' +
        'thumb","sub":"one or two sentences: how the paper applies it and which branches show ' +
        'it","action":"one sentence: how to think with it","evidenceQuestions":["Q.."],' +
        '"quote":"Q.. or null","branch":"B.."}],' + ANSWER_SCHEMA_TAIL
      );
    case 'tips': {
      const perBranch = stats.perBranch
        .filter((p) => p.questions > 0)
        .map((p) => `${p.id}: ${p.questions}`)
        .join(', ');
      return (
        `${contextBlock(tree)}\n\n` +
        `COUNTS (computed, the only numbers you may use): the learner asked ${stats.questionCount} ` +
        `questions in total across ${stats.branchCount} branches on ${stats.evenings} different days; ` +
        `${stats.whatIsCount} of them are "what is" questions, ${stats.whyCount} are "why" questions, ` +
        `${stats.compareCount} compare two things. Questions per branch: ${perBranch || 'none'}` +
        `${stats.mostAskedBranch ? `; most asked in ${stats.mostAskedBranch}` : ''}.\n\n` +
        'TASK: 2 to 4 tips TO THE LEARNER (second person), how they should ask or learn ' +
        'differently with the next paper. No tips on how to explain things: the learner ' +
        'asks, they do not explain. Every tip rests on question ids and on the counts ' +
        'given above; never compute or invent a number. "action" is one sentence saying ' +
        'what to do next time.\n' +
        'SCHEMA: {"intro":"one sentence","cards":[{"title":"at most 6 words","sub":"the ' +
        'evidence, with the given numbers","action":"one sentence","evidenceQuestions":["Q.."]}],' +
        ANSWER_SCHEMA_TAIL
      );
    }
    case 'free':
      return (
        `${contextBlock(tree)}\n\n` +
        `PREVIOUS COACH CONVERSATION:\n${history || '(none)'}\n\n` +
        `THE LEARNER NOW ASKS: ${clip(question, 1000)}\n\n` +
        'TASK: Answer the learner\'s question from the tree and the questions above. Cards ' +
        'are optional: use them only for concrete places (branch + question ids), otherwise ' +
        'answer in "intro" and leave "cards" empty.\n' +
        'SCHEMA: {"intro":"the answer, one to three sentences","cards":[{"title":"at most 8 ' +
        'words","sub":"one sentence","evidenceQuestions":["Q.."],"branch":"B.."}],' +
        ANSWER_SCHEMA_TAIL
      );
    default:
      throw new Error(`unknown coach kind: ${kind}`);
  }
}

// ─── Answer mapping (B/Q ids → real rows; invented ids are dropped) ──────────

function indexTree(tree) {
  const branchById = new Map(tree.branches.map((b) => [b.id, b]));
  const questionById = new Map();
  for (const b of tree.branches) {
    for (const q of b.questions) questionById.set(q.id, { ...q, branch: b });
  }
  return { branchById, questionById };
}

function evidenceOf(q) {
  return {
    messageId: q.messageId,
    chatId: q.branch.chatId,
    text: clip(q.text, EVIDENCE_CHARS),
    date: q.date,
  };
}

function numbersIn(text) {
  return (String(text || '').match(/\d+/g) || []).map(Number);
}

function statNumbers(stats) {
  const set = new Set([
    stats.questionCount, stats.branchCount, stats.evenings,
    stats.whatIsCount, stats.whyCount, stats.compareCount,
  ]);
  for (const p of stats.perBranch) set.add(p.questions);
  return set;
}

function mapAnswer(tree, raw, { kind, stats } = {}) {
  const { branchById, questionById } = indexTree(tree);
  const allowed = kind === 'tips' && stats ? statNumbers(stats) : null;
  const cards = [];
  for (const c of Array.isArray(raw.cards) ? raw.cards : []) {
    if (!c || typeof c !== 'object') continue;
    const ids = Array.isArray(c.evidenceQuestions) ? c.evidenceQuestions : [];
    const evidence = ids
      .map((id) => questionById.get(String(id)))
      .filter(Boolean)
      .map(evidenceOf);
    const branch = branchById.get(String(c.branch || ''));
    const quoteQ = c.quote ? questionById.get(String(c.quote)) : null;
    // Tips: a number the stats do not contain is an invented one (the spike
    // showed "23 of 46" over 12 questions). Numbers inside question ids ("Q7")
    // are not counts and are ignored.
    const sub = typeof c.sub === 'string' ? c.sub : '';
    if (allowed) {
      const nums = numbersIn(sub.replace(/\bQ\d+\b/g, '').replace(/\bB\d+\b/g, ''));
      if (nums.some((n) => !allowed.has(n))) continue;
    }
    const card = {
      title: typeof c.title === 'string' ? c.title : '',
      sub,
      chatId: branch ? branch.chatId : (evidence[0]?.chatId ?? null),
      evidence,
      quote: quoteQ ? evidenceOf(quoteQ) : null,
    };
    if (typeof c.action === 'string') card.action = c.action;
    if (!card.title && !card.sub) continue;
    cards.push(card);
  }
  const actions = [];
  for (const a of Array.isArray(raw.actions) ? raw.actions : []) {
    const branch = a && branchById.get(String(a.branch || ''));
    if (!branch || branch.id === 'B0') continue;
    if (actions.some((x) => x.chatId === branch.chatId)) continue;
    actions.push({ kind: 'quiz', chatId: branch.chatId });
  }
  return {
    intro: typeof raw.intro === 'string' ? raw.intro : '',
    cards,
    outro: typeof raw.outro === 'string' ? raw.outro : '',
    actions,
  };
}

// ─── Coach conversation ──────────────────────────────────────────────────────

function parseStoredAnswer(content) {
  try {
    const parsed = JSON.parse(content);
    return parsed && typeof parsed === 'object' ? parsed : { intro: '', cards: [], outro: '', actions: [] };
  } catch (_) {
    return { intro: String(content || ''), cards: [], outro: '', actions: [] };
  }
}

function coachRowToJson(row) {
  return {
    id: row.id,
    role: row.role,
    kind: row.kind,
    content: row.role === 'assistant' ? parseStoredAnswer(row.content) : row.content,
    created_at: row.created_at,
  };
}

function historyBlock(db, rootId) {
  const rows = db
    .prepare(
      `SELECT * FROM (
         SELECT role, content, created_at, rowid FROM coach_messages WHERE root_chat_id = ?
         ORDER BY created_at DESC, rowid DESC LIMIT 10
       ) ORDER BY created_at ASC, rowid ASC`,
    )
    .all(rootId);
  return rows
    .map((r) => {
      if (r.role === 'user') return `learner: ${clip(r.content, 300)}`;
      const a = parseStoredAnswer(r.content);
      const titles = (a.cards || []).map((c) => c.title).filter(Boolean).join(' / ');
      return `coach: ${clip(a.intro, 300)}${titles ? ` [${titles}]` : ''}`;
    })
    .join('\n');
}

/**
 * Answer one coach question for the tree, store both rows, return them.
 * Nothing is stored when the model fails.
 */
async function askCoach(db, { rootId, kind, question, language, deps }) {
  const lang = normalizeLanguage(language);
  const tree = loadTree(db, rootId);
  const stats = computeStats(tree);
  const history = kind === 'free' ? historyBlock(db, rootId) : '';
  const messages = [
    { role: 'system', content: systemPrompt(lang) },
    { role: 'user', content: taskPrompt(kind, { tree, stats, question, history }) },
  ];
  const raw = await completeJson(db, { messages, label: `coach ${kind}`, deps });
  const answer = mapAnswer(tree, raw, { kind, stats });

  const userText = kind === 'free' ? String(question).trim() : CANONICAL_QUESTION[lang][kind];
  const now = new Date();
  const userRow = {
    id: randomUUID(), root_chat_id: rootId, role: 'user', kind,
    content: userText, created_at: now.toISOString(),
  };
  const assistantRow = {
    id: randomUUID(), root_chat_id: rootId, role: 'assistant', kind,
    content: JSON.stringify(answer),
    // One millisecond later so ORDER BY created_at keeps the pair in order.
    created_at: new Date(now.getTime() + 1).toISOString(),
  };
  const insert = db.prepare(
    'INSERT INTO coach_messages (id, root_chat_id, role, kind, content, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  );
  db.transaction(() => {
    for (const r of [userRow, assistantRow]) {
      insert.run(r.id, r.root_chat_id, r.role, r.kind, r.content, r.created_at);
    }
  })();
  return { user: coachRowToJson(userRow), assistant: coachRowToJson(assistantRow) };
}

// ─── Review (quiz) ───────────────────────────────────────────────────────────

/** Every user message of the chat that got a real answer, in order. */
function reviewQuestions(db, chatId) {
  const msgs = db
    .prepare('SELECT id, role, content, created_at FROM messages WHERE chat_id = ? ORDER BY created_at ASC, rowid ASC')
    .all(chatId);
  const out = [];
  for (let i = 0; i < msgs.length; i++) {
    if (msgs[i].role !== 'user' || !String(msgs[i].content || '').trim()) continue;
    for (let j = i + 1; j < msgs.length && msgs[j].role !== 'user'; j++) {
      if (isRealAnswer(msgs[j])) {
        out.push({
          messageId: msgs[i].id,
          text: msgs[i].content,
          date: String(msgs[i].created_at || '').slice(0, 10),
          answer: clip(quoteBody(answerBody(msgs[j].content)), ANSWER_CHARS),
          // Full length, before the clip: the pick below prefers substance.
          answerLength: answerBody(msgs[j].content).length,
        });
        break;
      }
    }
  }
  return out;
}

/**
 * The question a round asks for this branch: the one whose answer back then
 * said the most. The FIRST question of a branch is often a vague follow-up
 * ("also dieses Konzept habe ich nicht so gut verstanden …", seen in the
 * running app 2026-12-05) — the substantial exchange comes later. Ties keep
 * the earlier one.
 */
function pickReviewQuestion(db, chatId) {
  const all = reviewQuestions(db, chatId);
  if (all.length === 0) return null;
  return all.reduce((best, q) => (q.answerLength > best.answerLength ? q : best), all[0]);
}

/**
 * The question the card ASKS (mockup §11 B, 2026-12-06): the learner's own
 * question is often a dictated statement ("Und Übergang will hier heißt wie
 * also die Umgebung sich ändert …" — Kavi: "ich verstehe gar nicht, was ich
 * hier tun sollte"). So the model turns question + answer back then into one
 * short quiz question, once per branch and language; `review_questions`
 * keeps it until the picked message changes. When the model cannot answer,
 * the card falls back to the original text (`generated: false`) and nothing
 * is stored, so the next open tries again.
 */
async function reviewQuestionFor(db, { chatId, title, language, deps }) {
  const picked = pickReviewQuestion(db, chatId);
  if (!picked) return null;
  const lang = normalizeLanguage(language);
  // `answer`: the app's answer back then, for the bookmark card's "show
  // answer" pill (ADR-0022) — clipped like the judge sees it.
  const base = { messageId: picked.messageId, original: picked.text, date: picked.date, answer: clip(picked.answer, ANSWER_CHARS) };
  const cached = db
    .prepare('SELECT message_id, question, pattern FROM review_questions WHERE chat_id = ? AND language = ?')
    .get(chatId, lang);
  // A row without a pattern predates 2026-12-14 and is made afresh.
  if (cached && cached.message_id === picked.messageId && cached.pattern) {
    return { ...base, text: cached.question, pattern: cached.pattern, generated: true };
  }
  let question = '';
  let pattern = '';
  try {
    const raw = await completeJson(db, {
      messages: [
        { role: 'system', content: systemPrompt(lang) },
        {
          role: 'user',
          content:
            `BRANCH TITLE: ${clip(title, 120)}\n` +
            `The learner's question back then (dictated, may be garbled or a statement): "${clip(picked.text, 400)}"\n` +
            `The app's answer back then: "${clip(picked.answer, ANSWER_CHARS)}"\n` +
            'TASK: Write ONE quiz question, at most 20 words, that tests whether the learner can ' +
            'state the core of that answer from memory. Ask for the concept itself (what, why, ' +
            'how), name the terms the answer uses; never refer to "the answer", "back then" or ' +
            'the question. No preamble, no multiple questions.\n' +
            'Also write ONE thinking pattern, at most 30 words: how to approach questions of ' +
            'this kind (the move, not the fact) — e.g. "ask where the uncertainty sits: in the ' +
            'system or in the observer". Plain words, no heading.\n' +
            'SCHEMA: {"question":"…","pattern":"…"}',
        },
      ],
      label: 'coach review question',
      deps,
    });
    question = typeof raw.question === 'string' ? raw.question.trim() : '';
    pattern = typeof raw.pattern === 'string' ? raw.pattern.trim() : '';
  } catch {
    question = '';
  }
  if (!question) return { ...base, text: picked.text, pattern: '', generated: false };
  db.prepare(
    `INSERT INTO review_questions (chat_id, language, message_id, question, pattern, created_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(chat_id, language) DO UPDATE SET
       message_id = excluded.message_id, question = excluded.question, pattern = excluded.pattern, created_at = excluded.created_at`,
  ).run(chatId, lang, picked.messageId, question, pattern, new Date().toISOString());
  return { ...base, text: question, pattern, generated: true };
}

async function extractClaims(db, { question, answer, language, deps }) {
  const lang = normalizeLanguage(language);
  const messages = [
    { role: 'system', content: systemPrompt(lang) },
    {
      role: 'user',
      content:
        `The learner's question back then: "${clip(question, 400)}"\n` +
        `The app's answer back then: "${clip(answer, ANSWER_CHARS)}"\n` +
        'TASK: Break that answer into 2 to 4 core claims, each one short sentence, that ' +
        'someone would have to state to answer the question correctly.\n' +
        'SCHEMA: {"claims":["…","…"]}',
    },
  ];
  const raw = await completeJson(db, { messages, label: 'coach claims', deps });
  return (Array.isArray(raw.claims) ? raw.claims : [])
    .filter((c) => typeof c === 'string' && c.trim())
    .map((c) => c.trim())
    .slice(0, 4);
}

async function judgeAnswer(db, { claims, answer, language, deps }) {
  const lang = normalizeLanguage(language);
  const list = claims.map((c, i) => `K${i + 1}: ${c}`).join('\n');
  const messages = [
    { role: 'system', content: systemPrompt(lang) },
    {
      role: 'user',
      content:
        `Core claims of the correct answer:\n${list}\n\n` +
        `The learner's answer today, from memory:\n"${clip(answer, 1500)}"\n\n` +
        'TASK: Check for EACH claim separately whether today\'s answer contains it in ' +
        'substance (same idea in other words counts; another language counts). A claim ' +
        'that today\'s answer CONTRADICTS is "contradicts".\n' +
        'SCHEMA: {"per_claim":[{"id":"K1","status":"covered|missing|contradicts"}],' +
        '"one_line_missing":"one sentence that STATES the missing content itself, as the ' +
        'correct answer put it — never a critique of the learner\'s answer (empty when nothing)"}',
    },
  ];
  const raw = await completeJson(db, { messages, label: 'coach judge', deps });
  const byId = new Map(
    (Array.isArray(raw.per_claim) ? raw.per_claim : [])
      .filter((p) => p && typeof p === 'object')
      .map((p) => [String(p.id), String(p.status || '')]),
  );
  // One status per given claim, in claim order; an unknown status is 'missing'.
  const perClaim = claims.map((text, i) => {
    const status = byId.get(`K${i + 1}`);
    return {
      id: `K${i + 1}`,
      text,
      status: ['covered', 'missing', 'contradicts'].includes(status) ? status : 'missing',
    };
  });
  return { perClaim, missing: typeof raw.one_line_missing === 'string' ? raw.one_line_missing.trim() : '' };
}

/**
 * The verdict is a rule, not the model's opinion (spike-v2): fewer than four
 * words is "wrong" without any model call; a contradiction is wrong; every
 * claim covered is right (7 days); at least half is partial (3 days).
 */
function verdictFor({ claims = [], perClaim = [], answerWordCount = 0 }) {
  if (answerWordCount < 4) return { verdict: 'wrong', covered: 0, intervalDays: 1 };
  const total = claims.length;
  const covered = perClaim.filter((p) => p.status === 'covered').length;
  const contradicts = perClaim.some((p) => p.status === 'contradicts');
  if (contradicts) return { verdict: 'wrong', covered, intervalDays: 1 };
  if (total > 0 && covered === total) return { verdict: 'right', covered, intervalDays: 7 };
  if (total > 0 && covered >= Math.ceil(total / 2)) return { verdict: 'partial', covered, intervalDays: 3 };
  return { verdict: 'wrong', covered, intervalDays: 1 };
}

/** The whole review round for one answer: gate, claims, judgement, rule. */
async function reviewAnswer(db, { question, oldAnswer, answer, language, deps }) {
  const answerWordCount = words(answer).length;
  if (answerWordCount < 4) {
    return { ...verdictFor({ answerWordCount }), total: 0, missing: '', claims: [] };
  }
  const claims = await extractClaims(db, { question, answer: oldAnswer, language, deps });
  const { perClaim, missing } = await judgeAnswer(db, { claims, answer, language, deps });
  const verdict = verdictFor({ claims, perClaim, answerWordCount });
  return { ...verdict, total: claims.length, missing, claims: perClaim };
}

// ─── Links ───────────────────────────────────────────────────────────────────

const pairKey = (a, b) => [a, b].sort().join('|');

function existingPairs(db, rootId) {
  return new Set(
    db.prepare('SELECT a_chat_id, b_chat_id FROM links WHERE root_chat_id = ?')
      .all(rootId)
      .map((r) => pairKey(r.a_chat_id, r.b_chat_id)),
  );
}

/** "B9" inside a label → the title of B9, clipped to a few words. */
function substituteBranchIds(label, branchById) {
  return label.replace(/\bB\d+\b/g, (id) => {
    const branch = branchById.get(id);
    return branch ? clip(branch.title, 40) : id;
  });
}

async function proposeLinks(db, { rootId, language, deps }) {
  const lang = normalizeLanguage(language);
  const tree = loadTree(db, rootId);
  if (tree.branches.length < 3) return []; // fewer than two branches: no pair
  const messages = [
    { role: 'system', content: systemPrompt(lang) },
    {
      role: 'user',
      content:
        `BRANCHES (id (parent) · title · outcome · first answer):\n` +
        `${branchLines(tree, { withFirstAnswer: true, skipRoot: true })}\n\n` +
        'TASK: At most 3 cross links between branches that are NOT parent and child. ' +
        'Each link MUST name a mechanism or a direction: "A needs B for …", "A is a special ' +
        'case of B", "A replaces B when …", "A contradicts B on …". Labels that start with ' +
        '"both" or only claim a similarity are FORBIDDEN. At most 8 words. Write the label ' +
        'with the branch TITLES (short), never with the B ids. Name the place ' +
        'in the first-answer excerpt as evidence.\n' +
        'SCHEMA: {"links":[{"a":"B..","b":"B..","label":"…","evidence":"…"}]}',
    },
  ];
  const raw = await completeJson(db, { messages, label: 'coach links', deps });
  const { branchById } = indexTree(tree);
  const taken = existingPairs(db, rootId);
  const seen = new Set();
  const out = [];
  for (const l of Array.isArray(raw.links) ? raw.links : []) {
    if (!l || typeof l !== 'object') continue;
    const a = branchById.get(String(l.a || ''));
    const b = branchById.get(String(l.b || ''));
    // A B id in the label (the model wrote "B1 nutzt B9 …" in the running app,
    // 2026-12-05) becomes that branch's title, so the pill reads on the map.
    const label = typeof l.label === 'string' ? substituteBranchIds(l.label.trim(), branchById) : '';
    if (!a || !b || !label) continue;
    if (a.id === b.id || a.id === 'B0' || b.id === 'B0') continue;
    if (a.parentId === b.id || b.parentId === a.id) continue;
    if (/^(beide|both)\b/i.test(label)) continue;
    const key = pairKey(a.chatId, b.chatId);
    if (taken.has(key) || seen.has(key)) continue;
    seen.add(key);
    out.push({
      aChatId: a.chatId,
      bChatId: b.chatId,
      label,
      evidence: typeof l.evidence === 'string' ? l.evidence.trim() : '',
    });
    if (out.length === 3) break;
  }
  return out;
}

// ─── Due logic ───────────────────────────────────────────────────────────────

function nextDueAt(now, intervalDays) {
  const base = now instanceof Date ? now : new Date(now);
  return new Date(base.getTime() + intervalDays * 24 * 60 * 60 * 1000).toISOString();
}

function treeChatIds(db, rootId) {
  return loadTree(db, rootId).branches.map((b) => b.chatId);
}

/** Chat ids of the tree whose review is due, in tree order. */
function dueBranches(db, rootId, now = new Date()) {
  const ids = treeChatIds(db, rootId);
  if (ids.length === 0) return [];
  const nowIso = (now instanceof Date ? now : new Date(now)).toISOString();
  const due = new Set(
    db.prepare(`SELECT chat_id FROM reviews WHERE due_at <= ? AND chat_id IN (${ids.map(() => '?').join(',')})`)
      .all(nowIso, ...ids)
      .map((r) => r.chat_id),
  );
  return ids.filter((id) => due.has(id));
}

/**
 * What the review round offers: the due branches, or — when nothing is due —
 * every branch (never the root) with a question that was never reviewed.
 */
function reviewCandidates(db, rootId, now = new Date()) {
  const due = dueBranches(db, rootId, now);
  if (due.length) return due;
  const tree = loadTree(db, rootId);
  const reviewed = new Set(
    db.prepare('SELECT chat_id FROM reviews').all().map((r) => r.chat_id),
  );
  return tree.branches
    .filter((b) => b.id !== 'B0' && !reviewed.has(b.chatId) && b.questions.some((q) => q.answer))
    .map((b) => b.chatId);
}

module.exports = {
  quoteBody,
  answerBody,
  loadTree,
  substituteBranchIds,
  computeStats,
  completeJson,
  parseJsonObject,
  askCoach,
  mapAnswer,
  coachRowToJson,
  pickReviewQuestion,
  reviewQuestionFor,
  reviewQuestions,
  extractClaims,
  judgeAnswer,
  verdictFor,
  reviewAnswer,
  proposeLinks,
  dueBranches,
  reviewCandidates,
  nextDueAt,
  CANONICAL_QUESTION,
};
