/**
 * tests/correction.test.js
 *
 * The pure half of the question correction (ADR-0019): skip rules, the
 * quote split, the prompt and the reply parser. The call itself is covered
 * by messages.test.js ("question correction").
 */

const {
  shouldCorrect,
  splitLeadingQuote,
  correctionMessages,
  parseCorrectionReply,
  correctionRecord,
  parseStoredCorrection,
  MAX_CORRECTION_CHARS,
  MIN_CORRECTION_TOKENS,
  correctionMaxTokens,
} = require('../correction');

describe('shouldCorrect', () => {
  const base = { enabled: true, language: 'de', content: 'Was ist ein Satz von Werten?' };

  it('corrects a plain question in a supported App language', () => {
    expect(shouldCorrect(base)).toBe(true);
    expect(shouldCorrect({ ...base, language: 'en' })).toBe(true);
  });

  it('does nothing while the switch is off', () => {
    expect(shouldCorrect({ ...base, enabled: false })).toBe(false);
  });

  it('needs a known App language — no language, no correction', () => {
    expect(shouldCorrect({ ...base, language: null })).toBe(false);
    expect(shouldCorrect({ ...base, language: 'fr' })).toBe(false);
  });

  it('leaves auto-sent and continued messages alone', () => {
    expect(shouldCorrect({ ...base, overview: true })).toBe(false);
    expect(shouldCorrect({ ...base, continueOf: { userMsgId: 'x' } })).toBe(false);
  });

  it('skips a files-only message and a message that is only a quote', () => {
    expect(shouldCorrect({ ...base, content: '' })).toBe(false);
    expect(shouldCorrect({ ...base, content: '   ' })).toBe(false);
    expect(shouldCorrect({ ...base, content: '> only a quote\n' })).toBe(false);
  });

  it('skips pasted text beyond the cap — two dictated pages fit (2026-12-06: 2351 chars were skipped at 1500)', () => {
    expect(MAX_CORRECTION_CHARS).toBe(8000);
    expect(shouldCorrect({ ...base, content: 'a'.repeat(2351) })).toBe(true);
    expect(shouldCorrect({ ...base, content: 'a'.repeat(MAX_CORRECTION_CHARS) })).toBe(true);
    expect(shouldCorrect({ ...base, content: 'a'.repeat(MAX_CORRECTION_CHARS + 1) })).toBe(false);
  });
});

describe('correctionMaxTokens', () => {
  it('starts at the floor for a sentence and grows with the text', () => {
    expect(correctionMaxTokens('Was ist ein Satz von Werten?')).toBe(MIN_CORRECTION_TOKENS);
    expect(correctionMaxTokens('')).toBe(MIN_CORRECTION_TOKENS);
    // 2351 chars / 2.5 + 300 = 1241
    expect(correctionMaxTokens('a'.repeat(2351))).toBe(1241);
    expect(correctionMaxTokens('a'.repeat(8000))).toBe(3500);
  });
});

describe('splitLeadingQuote', () => {
  it('keeps the quote lines and the blank line after them as the prefix', () => {
    const { quotePrefix, rest } = splitLeadingQuote('> line one\n> line two\n\nMeine Frage');
    expect(quotePrefix).toBe('> line one\n> line two\n\n');
    expect(rest).toBe('Meine Frage');
  });

  it('returns no prefix for a plain question', () => {
    expect(splitLeadingQuote('Meine Frage')).toEqual({ quotePrefix: '', rest: 'Meine Frage' });
  });
});

describe('correctionMessages', () => {
  it('names the target language and asks for the JSON shape', () => {
    const msgs = correctionMessages('also wenn ich das erklären kann', 'de');
    expect(msgs).toHaveLength(2);
    expect(msgs[0].role).toBe('system');
    expect(msgs[0].content).toMatch(/German language coach/);
    expect(msgs[0].content).toMatch(/"corrected"/);
    expect(msgs[0].content).toMatch(/return it unchanged/);
    expect(msgs[1]).toEqual({ role: 'user', content: 'also wenn ich das erklären kann' });
  });

  it('speaks English for an English App language', () => {
    expect(correctionMessages('x', 'en')[0].content).toMatch(/English language coach/);
  });
});

describe('parseCorrectionReply', () => {
  const original = 'Teilmenge heißt, dass das ein Satz von Werten ist.';

  it('reads a clean JSON reply', () => {
    const raw = JSON.stringify({
      corrected: 'Teilmenge heißt, dass es eine Menge von Werten ist.',
      note: '„Menge“ ist im mathematischen Kontext das richtige Wort.',
      words: [{ word: 'die Menge', plural: 'die Mengen', meaning: 'set' }],
    });
    const parsed = parseCorrectionReply(raw, original);
    expect(parsed.changed).toBe(true);
    expect(parsed.corrected).toBe('Teilmenge heißt, dass es eine Menge von Werten ist.');
    expect(parsed.note).toBe('„Menge“ ist im mathematischen Kontext das richtige Wort.');
    expect(parsed.words).toEqual([{ word: 'die Menge', plural: 'die Mengen', meaning: 'set' }]);
  });

  it('survives fences and prose around the object', () => {
    const raw = 'Here you go:\n```json\n{"corrected": "Besser.", "note": "", "words": []}\n```';
    const parsed = parseCorrectionReply(raw, 'Beser.');
    expect(parsed.corrected).toBe('Besser.');
    expect(parsed.note).toBeNull();
    expect(parsed.words).toEqual([]);
  });

  it('treats a re-wrapped but identical text as unchanged', () => {
    const parsed = parseCorrectionReply(JSON.stringify({ corrected: original.replace(', ', ',\n'), note: '', words: [] }), original);
    expect(parsed.changed).toBe(false);
    expect(parsed.corrected).toBe(original);
  });

  it('falls back to the original when the corrected field is empty or missing', () => {
    expect(parseCorrectionReply('{"corrected": "", "note": "", "words": []}', original).corrected).toBe(original);
    expect(parseCorrectionReply('{"note": "x", "words": []}', original).corrected).toBe(original);
  });

  it('drops malformed words, the literal "null" plural, and caps the list', () => {
    const raw = JSON.stringify({
      corrected: original,
      note: '',
      words: [
        { word: 'schnell', plural: 'null', meaning: 'fast' },
        { word: '', plural: null, meaning: 'empty' },
        'not an object',
        { word: 'a' }, { word: 'b' }, { word: 'c' }, { word: 'd' }, { word: 'e' },
      ],
    });
    const parsed = parseCorrectionReply(raw, original);
    expect(parsed.words[0]).toEqual({ word: 'schnell', plural: null, meaning: 'fast' });
    expect(parsed.words).toHaveLength(4);
  });

  it('returns null when there is no JSON at all', () => {
    expect(parseCorrectionReply('Sorry, I cannot help with that.', original)).toBeNull();
    expect(parseCorrectionReply('', original)).toBeNull();
    expect(parseCorrectionReply('{not json', original)).toBeNull();
  });
});

describe('correctionRecord', () => {
  it('is null when nothing changed and there is nothing to learn', () => {
    expect(correctionRecord({ corrected: 'x', changed: false, note: null, words: [] }, 'x')).toBeNull();
    expect(correctionRecord(null, 'x')).toBeNull();
  });

  it('keeps the original and the learning part when something changed', () => {
    const rec = correctionRecord({ corrected: 'y', changed: true, note: null, words: [] }, 'x');
    expect(rec).toEqual({ original: 'x', note: null, words: [] });
  });

  it('keeps a card even when the wording stayed — a note alone is worth showing', () => {
    const rec = correctionRecord({ corrected: 'x', changed: false, note: 'Tipp', words: [] }, 'x');
    expect(rec).toEqual({ original: 'x', note: 'Tipp', words: [] });
  });
});

describe('parseStoredCorrection', () => {
  it('reads the JSON column back and tolerates junk', () => {
    expect(parseStoredCorrection(null)).toBeNull();
    expect(parseStoredCorrection('{"original":"a","note":null,"words":[]}')).toEqual({ original: 'a', note: null, words: [] });
    expect(parseStoredCorrection('{broken')).toBeNull();
    expect(parseStoredCorrection({ original: 'o' })).toEqual({ original: 'o' });
  });
});
