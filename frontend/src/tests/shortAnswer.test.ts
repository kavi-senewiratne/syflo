import { describe, it, expect } from 'vitest';
import { shortAnswer } from '../bookmark/shortAnswer';

describe('shortAnswer (bookmark card "Show answer")', () => {
  it('leaves a short answer as it is, headings and list markers dropped', () => {
    expect(shortAnswer('### 1. Sicherheit\n\n* Sicherheit: der Roboter darf nie in F.\n* Stabilität: das System nähert sich.'))
      .toBe('Sicherheit: der Roboter darf nie in F. Stabilität: das System nähert sich.');
  });
  it('cuts a long answer at the last sentence end before the limit', () => {
    const sentence = 'Der Filter korrigiert die Stellgröße minimal, damit die sichere Menge nie verlassen wird. ';
    const out = shortAnswer(sentence.repeat(10));
    expect(out.length).toBeLessThanOrEqual(360);
    expect(out.endsWith('wird.')).toBe(true);
    expect(out.length).toBeGreaterThan(180);
  });
  it('cuts at a word with an ellipsis when no sentence end is near', () => {
    const out = shortAnswer('wort '.repeat(200));
    expect(out.endsWith('…')).toBe(true);
    expect(out.length).toBeLessThanOrEqual(361);
  });
  it('handles an empty answer', () => {
    expect(shortAnswer('')).toBe('');
  });
});

it('drops a heading marker that arrived flattened, so the cut never ends in "###…" (2026-12-17)', () => {
  const flat = 'Um Stichproben zu ziehen, nutzt man verschiedene Ansätze. ' + 'Da das Dokument keine Anleitung enthält, erkläre ich hier die gängigen Methoden: ### 1. Inverse Transformation ' + 'x'.repeat(400);
  const out = shortAnswer(flat);
  expect(out).not.toMatch(/#/);
  expect(out).toContain('Methoden: 1. Inverse');
  expect(shortAnswer('Kurz. ## Titel ### Unter')).toBe('Kurz. Titel Unter');
});
