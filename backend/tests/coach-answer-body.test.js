/**
 * The coach quotes answers without the language-correction block that old
 * custom instructions put in front of them (user, 2026-12-15).
 */
const { answerBody } = require('../coach');

describe('answerBody', () => {
  it('drops the correction block up to the rule line', () => {
    const text = '🇩🇪  **Deutsche Korrektur**\n\nIch habe das nicht ganz verstanden.\n\n━━━━━━━━━━━━━━━━━━━━\n\nDieser Satz beschreibt die Herausforderung.\n\nMehr.';
    expect(answerBody(text)).toBe('Dieser Satz beschreibt die Herausforderung.\n\nMehr.');
  });

  it('drops only heading and corrected sentence when there is no rule', () => {
    const text = '**Deutsche Korrektur**\n\n„Wie geht das?“\n\nSo geht das.';
    expect(answerBody(text)).toBe('So geht das.');
  });

  it('keeps a plain answer, even one that mentions a correction later', () => {
    expect(answerBody('Eine Korrektur ist hier nicht nötig.\n\n---\n\nMehr.')).toBe('Eine Korrektur ist hier nicht nötig.\n\n---\n\nMehr.');
    expect(answerBody('')).toBe('');
    expect(answerBody(null)).toBe('');
  });
});

test('quoteBody drops heading lines and list markers before the quote is flattened (2026-12-17)', () => {
  const { quoteBody } = require('../coach');
  const md = 'Erst ein Satz.\n\n### 1. Methoden\n\n- erstens\n- zweitens\n\n## Fazit\nAm Ende.';
  expect(quoteBody(md).replace(/\s+/g, ' ').trim()).toBe('Erst ein Satz. erstens zweitens Am Ende.');
});
