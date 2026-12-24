/**
 * components/ChatArea/InlineMarkdown.tsx
 *
 * Inline markdown+KaTeX rendering for short quote strings (the
 * "Branched from" banner). The chat bubbles' pipeline renders block
 * elements; here paragraphs are unwrapped so the quote flows inline with
 * its label and stays clampable (line-clamp needs continuous inline
 * content). Without this, a parent_word like "Energie $E(w_t)$…" showed
 * its raw LaTeX in the banner (live incident 2026-07-26).
 */

import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { REHYPE_KATEX_OPTIONS } from '../../markdown/katexOptions';
import 'katex/dist/katex.min.css';
import { normalizeMathDelimiters } from './MessageBubble';

// A display block as normalizeMathDelimiters writes it: `$$` alone on a
// line, the body, `$$` alone on a line — each line at the indentation of
// the source line (list items, 2026-11-30).
const DISPLAY_BLOCK = /\n?[ \t]*\$\$\n([\s\S]*?)\n[ \t]*\$\$\n?/g;

/**
 * Fold every display block back into an inline `$…$` span so the string
 * has no block-level math left. normalizeMathDelimiters deliberately turns
 * `$$…$$` (and `\begin{…}` spans) into display blocks because the chat
 * wants one centred equation per line — but a header quote is ONE line by
 * contract, and a `.katex-display` block inside it stacked the formulas
 * under each other and defeated the single-line clip (user report
 * 2026-11-21, a quote opening with `$$V_k(x) = …$$`).
 */
export function foldDisplayMath(text: string): string {
  return text.replace(DISPLAY_BLOCK, (_, body: string) => ` $${body.replace(/\s*\n\s*/g, ' ').trim()}$ `);
}

export function InlineMarkdown({ text, displayMath = 'inline' }: { text: string; displayMath?: 'inline' | 'block' }) {
  const normalized = normalizeMathDelimiters(text);
  return (
    <ReactMarkdown
      remarkPlugins={[remarkMath]}
      rehypePlugins={[[rehypeKatex, REHYPE_KATEX_OPTIONS]]}
      components={{
        p: ({ children }) => <>{children}</>,
        // A hard line break (source line ending in 2+ spaces before \n)
        // renders as a real <br/>, which no amount of white-space:nowrap on
        // an ancestor can suppress — it broke the "always one continuous
        // line" contract for PDF-selection quotes with embedded newlines
        // (user report 2026-07-31). A space keeps the flow unbroken.
        br: () => ' ',
      }}
    >
      {displayMath === 'block' ? normalized : foldDisplayMath(normalized)}
    </ReactMarkdown>
  );
}
