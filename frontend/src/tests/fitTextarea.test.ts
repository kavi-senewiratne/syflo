import { describe, it, expect } from 'vitest';
import { fitTextarea } from '../components/fitTextarea';

function textarea(scrollHeight: number, maxHeight: string) {
  const el = document.createElement('textarea');
  el.style.maxHeight = maxHeight;
  Object.defineProperty(el, 'scrollHeight', { get: () => scrollHeight });
  document.body.appendChild(el);
  return el;
}

describe('fitTextarea (one-line field that grows with its text)', () => {
  it('grows to the text and hides the scrollbar below the max', () => {
    const el = textarea(67, '120px');
    fitTextarea(el);
    expect(el.style.height).toBe('67px');
    expect(el.style.overflowY).toBe('hidden');
  });

  it('stops at the max and scrolls from there', () => {
    const el = textarea(301, '120px');
    fitTextarea(el);
    expect(el.style.height).toBe('120px');
    expect(el.style.overflowY).toBe('auto');
  });

  it('never scrolls without a max in px', () => {
    const el = textarea(301, '');
    fitTextarea(el);
    expect(el.style.height).toBe('301px');
    expect(el.style.overflowY).toBe('hidden');
  });
});
