/**
 * katexOptions.ts — the ONE KaTeX configuration every render site shares
 * (MessageBubble, BtwPanel, InlineMarkdown, MathText, passageTitle).
 *
 * Why it exists (user report 2026-12-11): "Sicherheit $\neq$ Stabilität"
 * showed a hex box between the words. index.css lets formulas inherit the
 * theme's UI font (`body .katex { font-family: inherit }`), and KaTeX draws
 * three main-font symbols with Private Use Area glyphs that exist ONLY in
 * KaTeX_Main: `\@not` (U+E020, the slash of `\not`, hence of `\neq`/`\ne`),
 * `\@imath` (U+E131) and `\@jmath` (U+E237). No UI or system font has them,
 * so Chromium painted its missing-glyph box over the "=".
 *
 * Fix: the three macros are redefined to wrap KaTeX's own glyph in
 * `\htmlClass{syflo-katex-main}{…}`; index.css pins that class back to
 * KaTeX_Main. `trust` admits exactly this class and nothing else, so model
 * output still cannot inject arbitrary classes, hrefs or styles. The AMS
 * negations (`\nleq`, `\lvertneqq`, …) also use PUA glyphs, but they carry
 * `.amsrm`, which katex.min.css binds to KaTeX_AMS — untouched.
 *
 * Guard: tests/katexOptions.test.ts renders every main-font symbol and
 * macro KaTeX defines and fails on any PUA glyph outside that wrapper.
 */
import type { KatexOptions } from 'katex';

/** Class index.css maps back to KaTeX_Main; the only class `trust` admits. */
export const KATEX_MAIN_CLASS = 'syflo-katex-main';

const keepMainFont = (tex: string) => `\\htmlClass{${KATEX_MAIN_CLASS}}{${tex}}`;

export const KATEX_MACROS: Record<string, string> = {
  // KaTeX's own definition, with the slash wrapped. \neq and \ne expand to
  // \not= and follow automatically.
  '\\not': `\\html@mathml{\\mathrel{${keepMainFont('\\mathrlap\\@not')}}\\nobreak}{\\char"338}`,
  '\\imath': `\\html@mathml{${keepMainFont('\\@imath')}}{ı}`,
  '\\jmath': `\\html@mathml{${keepMainFont('\\@jmath')}}{ȷ}`,
};

export const katexTrust: KatexOptions['trust'] = (context) =>
  context.command === '\\htmlClass' && context.class === KATEX_MAIN_CLASS;

/** Options for katex.renderToString. */
export const KATEX_OPTIONS: KatexOptions = {
  macros: KATEX_MACROS,
  trust: katexTrust,
  strict: 'ignore',
  throwOnError: false,
};

/** Options for rehype-katex (same, plus the muted error colour). */
export const REHYPE_KATEX_OPTIONS = {
  ...KATEX_OPTIONS,
  errorColor: 'var(--color-gray-500, #6b7280)',
};
