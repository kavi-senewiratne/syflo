/**
 * MessageBubble.breaks.test.tsx
 *
 * Single newlines render as line breaks (2026-11-22). Custom instructions
 * like "a section of at most 6 lines" make the model stack bare lines with
 * single newlines; CommonMark folded them into one paragraph and the block
 * read as a run-on blob. Math, lists and code must stay untouched.
 */

import { render } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { MessageBubble } from '../components/ChatArea/MessageBubble';
import type { Message } from '../types';

function msg(content: string): Message {
  return { id: 'a1', chat_id: 'c1', role: 'assistant', content, created_at: new Date().toISOString() };
}

describe('MessageBubble – single newlines', () => {
  it('renders bare lines of a closing section as <br> inside one paragraph', () => {
    const content = 'Antwort.\n\n***\n\nDein Deutsch\nKlingt natürlich.\nNeue Wörter: die Grenze.\nTipp: perfekt.';
    const { container } = render(<MessageBubble message={msg(content)} onWordRightClick={vi.fn()} />);
    const paras = container.querySelectorAll('p');
    const section = paras[paras.length - 1];
    expect(section.querySelectorAll('br')).toHaveLength(3);
    expect(section.textContent).toBe('Dein Deutsch\nKlingt natürlich.\nNeue Wörter: die Grenze.\nTipp: perfekt.');
  });

  it('leaves display math and lists alone', () => {
    const content = '$$\na = b\n$$\n\n- eins\n- zwei';
    const { container } = render(<MessageBubble message={msg(content)} onWordRightClick={vi.fn()} />);
    expect(container.querySelectorAll('br')).toHaveLength(0);
    expect(container.querySelectorAll('li')).toHaveLength(2);
    expect(container.querySelector('.katex')).not.toBeNull();
  });
});
