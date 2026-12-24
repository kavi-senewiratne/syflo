/**
 * correction.js
 *
 * Question correction (ADR-0019): when the setting is on, every question is
 * rewritten in natural, native wording of the App language BEFORE it is
 * sent to the model — the corrected text becomes the question (stored in
 * `messages.content`, shown in the bubble, seen by the model), and the
 * learning part (one note, a few new words with article, plural and
 * meaning) lands in `messages.correction`, rendered as a card under the
 * question. The answer stays an answer.
 *
 * This module is the pure half: the prompt, the reply parser and the
 * skip rules. The call itself (ladder, timeouts, usage) lives in
 * routes/messages.js next to the other side calls.
 */

// Above this a question is pasted text, not a sentence to learn from — and a
// correction call that long costs more than it teaches. 1500 until
// 2026-12-06: a dictated paragraph of 2351 characters was skipped without a
// trace ("die Korrektur kam nicht"), so the cap is now about two dictated
// pages. Everything below it is corrected, and the budgets scale with it.
const MAX_CORRECTION_CHARS = 8000;

// The reply must stay small: the rewording plus a note and a few words. The
// cap protects against a model that starts explaining grammar in the JSON,
// so it grows with the text instead of being one number: German runs at
// about 3 characters per token, 2.5 leaves room, plus the JSON around it.
const MIN_CORRECTION_TOKENS = 1200;
const CHARS_PER_TOKEN = 2.5;
const REPLY_OVERHEAD_TOKENS = 300;

/** The max_tokens for correcting `text`: enough to say it all back, never less than the floor. */
function correctionMaxTokens(text) {
  return Math.max(MIN_CORRECTION_TOKENS, Math.ceil(String(text || '').length / CHARS_PER_TOKEN) + REPLY_OVERHEAD_TOKENS);
}

const MAX_WORDS = 4;
const MAX_NOTE_CHARS = 200;

const TARGET_LANGUAGES = {
  de: 'German',
  en: 'English',
};

function isSupportedLanguage(language) {
  return Object.prototype.hasOwnProperty.call(TARGET_LANGUAGES, language);
}

/**
 * Same split as the frontend's chat/messageQuote.ts: an "Ask in chat"
 * question opens with `> ` quote lines taken from the source. Those lines
 * are the source's words, not the learner's — they are never corrected.
 */
function splitLeadingQuote(content) {
  const lines = String(content).split('\n');
  let i = 0;
  while (i < lines.length && lines[i].startsWith('> ')) i++;
  if (i === 0) return { quotePrefix: '', rest: content };
  let j = i;
  while (j < lines.length && lines[j].trim() === '') j++;
  return { quotePrefix: lines.slice(0, j).join('\n') + '\n', rest: lines.slice(j).join('\n') };
}

/**
 * Whether a question is corrected at all. Only a fresh question typed by
 * the user in a supported App language: not the auto-sent overview prompt,
 * not a continuation round, not a files-only message, nothing longer than
 * the cap.
 */
function shouldCorrect({ enabled, language, content, overview = false, continueOf = null }) {
  if (!enabled) return false;
  if (!isSupportedLanguage(language)) return false;
  if (overview || continueOf) return false;
  const { rest } = splitLeadingQuote(content || '');
  const text = rest.trim();
  if (!text) return false;
  if (text.length > MAX_CORRECTION_CHARS) return false;
  return true;
}

/**
 * The prompt. One system message (the job), one user message (the text).
 * The reply is JSON only — parsed by parseCorrectionReply, which also
 * survives fences and prose around the object.
 */
function correctionMessages(text, language) {
  const name = TARGET_LANGUAGES[language];
  const wordsRule = language === 'de'
    ? 'Each entry: "word" = the noun with its article in nominative singular (e.g. "die Menge") or the verb/adjective in base form, "plural" = the plural form with article for nouns (e.g. "die Mengen") or null, "meaning" = a short English translation.'
    : 'Each entry: "word" = the word in base form, "plural" = the plural form for countable nouns or null, "meaning" = a short plain-English gloss.';
  return [
    {
      role: 'system',
      content:
        `You are a ${name} language coach. The user is learning ${name} and is about to send the message below to an assistant. ` +
        `Rewrite the message as a fluent native speaker of ${name} would say it, in natural everyday wording — ` +
        'keep the meaning, the tone and the level of detail; fix grammar, word choice, idiom and spelling; do not answer the message, ' +
        'do not add or remove content, do not shorten it. Keep every code span, formula, URL, @mention, file name, number and quoted term verbatim. ' +
        `If the message is NOT written in ${name} (for example in another language, or only code, numbers or names), do not translate it: return it unchanged. ` +
        'Then add at most ONE short note (one sentence, only if it teaches something a learner would not guess — never a list of errors, never a grammar rule), ' +
        `and up to ${MAX_WORDS} words from the message or from the rewording that are worth learning, ` +
        'with the entry the learner would look up. ' + wordsRule + ' ' +
        'If the message is already natural, return it unchanged with an empty note and no words. ' +
        'Reply with ONLY a JSON object, no markdown fences, no commentary: ' +
        '{"corrected": "<the rewritten message, with the original line breaks>", "note": "<one sentence or empty string>", "words": [{"word": "...", "plural": "... or null", "meaning": "..."}]}. ' +
        `Write "note" in ${name}.`,
    },
    { role: 'user', content: text },
  ];
}

function jsonStringField(obj, key) {
  const v = obj[key];
  return typeof v === 'string' ? v : '';
}

/** Whitespace-insensitive equality: a model that only re-wraps lines changed nothing. */
function sameText(a, b) {
  return String(a).replace(/\s+/g, ' ').trim() === String(b).replace(/\s+/g, ' ').trim();
}

/**
 * Pull the JSON object out of the reply: models wrap it in ```json fences
 * or put a sentence in front. The first `{` to the last `}` is the object.
 */
function extractJson(raw) {
  const text = String(raw || '').trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

/**
 * Parse the reply into what gets stored. Returns null when the reply is
 * unusable (no JSON, empty text) — the question then goes out as typed.
 *
 *   corrected — the text to send and show (the original when unchanged)
 *   changed   — whether the wording differs from the original
 *   note      — one sentence or null
 *   words     — [{ word, plural, meaning }]
 */
function parseCorrectionReply(raw, original) {
  const obj = extractJson(raw);
  if (!obj || typeof obj !== 'object') return null;

  let corrected = jsonStringField(obj, 'corrected').trim();
  if (!corrected) corrected = original;
  const changed = !sameText(corrected, original);
  if (!changed) corrected = original;

  const noteRaw = jsonStringField(obj, 'note').trim();
  const note = noteRaw ? noteRaw.slice(0, MAX_NOTE_CHARS) : null;

  const words = Array.isArray(obj.words)
    ? obj.words
        .filter((w) => w && typeof w === 'object' && typeof w.word === 'string' && w.word.trim())
        .slice(0, MAX_WORDS)
        .map((w) => ({
          word: w.word.trim(),
          plural: typeof w.plural === 'string' && w.plural.trim() && w.plural.trim().toLowerCase() !== 'null'
            ? w.plural.trim()
            : null,
          meaning: typeof w.meaning === 'string' && w.meaning.trim() ? w.meaning.trim() : null,
        }))
    : [];

  return { corrected, changed, note, words };
}

/**
 * The stored shape of `messages.correction` (JSON text). Null when there is
 * nothing to show AND nothing changed — a question that was already fine
 * leaves no trace.
 */
function correctionRecord(parsed, originalText) {
  if (!parsed) return null;
  const hasCard = Boolean(parsed.note) || parsed.words.length > 0;
  if (!parsed.changed && !hasCard) return null;
  return {
    original: originalText,
    note: parsed.note,
    words: parsed.words,
  };
}

/**
 * Read the stored column back for the API: a JSON string, a parsed object,
 * or nothing — always an object or null on the wire.
 */
function parseStoredCorrection(value) {
  if (!value) return null;
  if (typeof value === 'object') return value;
  try {
    const obj = JSON.parse(value);
    return obj && typeof obj === 'object' ? obj : null;
  } catch {
    return null;
  }
}

module.exports = {
  MAX_CORRECTION_CHARS,
  MIN_CORRECTION_TOKENS,
  correctionMaxTokens,
  TARGET_LANGUAGES,
  isSupportedLanguage,
  splitLeadingQuote,
  shouldCorrect,
  correctionMessages,
  parseCorrectionReply,
  correctionRecord,
  parseStoredCorrection,
};
