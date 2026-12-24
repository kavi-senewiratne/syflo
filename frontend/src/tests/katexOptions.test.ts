/**
 * Guard for markdown/katexOptions.ts: formulas inherit the theme's UI font
 * (index.css), so any glyph KaTeX draws from its Private Use Area must sit
 * inside the `.syflo-katex-main` wrapper (pinned to KaTeX_Main) or carry a
 * class katex.min.css binds to one of KaTeX's own faces. Otherwise no font on
 * the machine has the glyph and Chromium paints a hex box (user report
 * 2026-12-11: "Sicherheit [box] Stabilität" for `$\neq$`).
 *
 * The symbol list is read from KaTeX's own bundle, so a KaTeX upgrade that
 * adds a PUA glyph fails here instead of in a chat.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import katex from 'katex';
import { KATEX_MAIN_CLASS, KATEX_OPTIONS } from '../markdown/katexOptions';

const KATEX_SRC = fs.readFileSync(
  path.resolve(__dirname, '../../node_modules/katex/dist/katex.mjs'),
  'utf8',
);

/** Classes katex.min.css maps to a KaTeX face (not overridden in index.css). */
const KATEX_FONT_CLASSES = new Set([
  KATEX_MAIN_CLASS,
  'amsrm',
  'mathcal',
  'mathfrak',
  'mathscr',
  'mathsf',
  'mathtt',
  'mathbb',
  'mathboldsf',
  'mathitsf',
  'textsf',
  'texttt',
  'mainrm',
  'op-symbol',
  'delimsizing',
  'accent-body',
]);

const isPua = (cp: number) => cp >= 0xe000 && cp <= 0xf8ff;

/** Every `\name` (no `@`) that KaTeX defines as a main-font symbol or macro. */
function katexCommands(): string[] {
  const names = new Set<string>();
  for (const m of KATEX_SRC.matchAll(/defineSymbol\(math, main, \w+, "[^"]+", "\\\\([a-zA-Z]+)"/g)) {
    names.add(m[1]);
  }
  for (const m of KATEX_SRC.matchAll(/defineMacro\("\\\\([a-zA-Z]+)"/g)) names.add(m[1]);
  return [...names].sort();
}

/** PUA code points in the HTML layer that no KaTeX-font class protects. */
function unprotectedPua(html: string): string[] {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const out: string[] = [];
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  while ((node = walker.nextNode())) {
    const el = node.parentElement;
    if (!el || el.closest('.katex-mathml')) continue;
    for (const ch of node.textContent ?? '') {
      const cp = ch.codePointAt(0)!;
      if (!isPua(cp)) continue;
      let protectedBy: Element | null = null;
      for (let e: Element | null = el; e; e = e.parentElement) {
        if ([...e.classList].some((c) => KATEX_FONT_CLASSES.has(c))) { protectedBy = e; break; }
      }
      if (!protectedBy) out.push(`U+${cp.toString(16).toUpperCase()}`);
    }
  }
  return out;
}

const render = (tex: string) => katex.renderToString(tex, { ...KATEX_OPTIONS, displayMode: false });

describe('katexOptions: no Private Use Area glyph inherits the UI font', () => {
  it('reads a non-trivial command list from the KaTeX bundle', () => {
    const cmds = katexCommands();
    expect(cmds.length).toBeGreaterThan(300);
    expect(cmds).toContain('neq');
    expect(cmds).toContain('imath');
  });

  it('wraps the three main-font PUA glyphs (\\not, \\imath, \\jmath) in the KaTeX_Main class', () => {
    for (const tex of ['a \\neq b', 'a \\ne b', '\\not=', '\\not\\in', '\\imath', '\\jmath', '\\mathbf{\\imath}']) {
      const html = render(tex);
      expect(html, tex).toContain(KATEX_MAIN_CLASS);
      expect(unprotectedPua(html), tex).toEqual([]);
    }
  });

  it('leaves no unprotected PUA glyph for ANY main-font symbol or macro KaTeX defines', () => {
    const bad: string[] = [];
    for (const name of katexCommands()) {
      // Macros that take arguments or need an operand: feed a harmless one.
      let html: string;
      try {
        html = render(`\\${name}{x}{y}`);
      } catch {
        continue;
      }
      const pua = unprotectedPua(html);
      if (pua.length) bad.push(`\\${name}: ${pua.join(' ')}`);
    }
    expect(bad).toEqual([]);
  });

  it('admits only the wrapper class through trust: a model cannot smuggle classes or links', () => {
    const smuggled = render('\\htmlClass{evil}{x} \\href{https://x.y}{z}');
    expect(smuggled).not.toContain('class="enclosing evil"');
    expect(smuggled).not.toContain('<a ');
    // Untrusted commands render as red literal text, not as markup.
    expect(smuggled).toContain('>\\htmlClass<');
  });
});
