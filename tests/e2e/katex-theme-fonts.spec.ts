/**
 * tests/e2e/katex-theme-fonts.spec.ts
 *
 * Every symbol KaTeX draws must have a glyph in the font that ends up
 * painting it — in all five themes. User report 2026-12-11: "Sicherheit
 * $\neq$ Stabilität" showed a hex box: formulas inherit the theme's UI font
 * (index.css), and the slash of `\not` is a Private Use Area glyph that only
 * KaTeX_Main has, so Chromium painted its missing-glyph box over the "=".
 * markdown/katexOptions.ts now pins those glyphs back to KaTeX_Main.
 *
 * The check is the browser's own: a battery of formulas is rendered with the
 * app's KaTeX options, dropped into the running app's prose, and every
 * character is measured on a canvas with the font the DOM resolved for it.
 * A character whose metrics equal those of U+F0000 (a code point no font
 * has) is a tofu box. Runs against the app at SYFLO_URL (default :3001,
 * the backend serving frontend/dist); the dev server on :5173 works too.
 */

import { test, expect } from '@playwright/test';
import katex from '../../frontend/node_modules/katex/dist/katex.mjs';
import { KATEX_MAIN_CLASS, KATEX_OPTIONS } from '../../frontend/src/markdown/katexOptions';

const THEMES = ['ink-blue', 'professional', 'mushroom-kingdom', 'hyrule', 'matrix'];
const BASE = process.env.SYFLO_URL ?? 'http://127.0.0.1:3001';

const FORMULAS = [
  'a \\neq b', 'a \\ne b', 'x \\not= y', 'x \\not\\in S', '\\imath \\jmath',
  '\\leq \\geq \\approx \\equiv \\in \\notin \\ni \\subset \\subseteq \\supset \\cup \\cap \\setminus',
  '\\infty \\partial \\nabla \\sum_{i=1}^n \\prod \\int_0^1 \\oint \\lim',
  '\\to \\rightarrow \\leftarrow \\Rightarrow \\Leftrightarrow \\leftrightarrow \\mapsto \\uparrow \\downarrow',
  '\\forall \\exists \\nexists \\neg \\land \\lor \\pm \\mp \\times \\cdot \\div \\ast \\star \\circ \\bullet',
  '\\ldots \\cdots \\vdots \\ddots \\prime \\dagger \\hbar \\ell \\wp \\Re \\Im \\aleph \\emptyset \\varnothing',
  '\\alpha \\beta \\gamma \\delta \\epsilon \\varepsilon \\zeta \\eta \\theta \\vartheta \\iota \\kappa \\lambda \\mu \\nu \\xi \\pi \\rho \\sigma \\tau \\upsilon \\phi \\varphi \\chi \\psi \\omega',
  '\\Gamma \\Delta \\Theta \\Lambda \\Xi \\Pi \\Sigma \\Upsilon \\Phi \\Psi \\Omega',
  '\\hat{x} \\bar{x} \\tilde{x} \\vec{x} \\dot{x} \\ddot{x} \\overline{ab} \\underline{ab} \\sqrt{x} \\sqrt[3]{x}',
  '\\frac{a}{b} x^{2} x_{i} \\binom{n}{k} \\mathbb{R} \\mathcal{L} \\mathfrak{g} \\mathrm{d} \\mathbf{v} \\boldsymbol{\\theta} \\mathsf{A} \\mathtt{B}',
  '\\langle x, y \\rangle \\lfloor x \\rfloor \\lceil x \\rceil \\| v \\| \\left( \\frac{1}{2} \\right) \\{ a \\}',
  '\\nleq \\ngeq \\nsubseteq \\lvertneqq \\gvertneqq \\nmid \\nparallel \\ncong \\nsim \\lneq \\gneq',
  '\\top \\bot \\vdash \\models \\perp \\parallel \\mid \\oplus \\otimes \\odot \\propto \\sim \\simeq \\cong \\ll \\gg \\angle \\triangle \\square',
  '\\min \\max \\arg\\max \\log \\exp \\sin \\cos \\det \\dim \\ker \\sup \\inf',
  '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix} \\begin{cases} 1 & x \\geq 0 \\\\ 0 & \\text{sonst} \\end{cases}',
];

type Tofu = { ch: string; cp: string; font: string; formula: string };

const BATTERY_HTML = FORMULAS.map(
  (tex, i) =>
    `<li data-formula="${i}"><strong>Formel ${i}:</strong> ` +
    katex.renderToString(tex, { ...KATEX_OPTIONS, displayMode: false }) +
    '</li>',
).join('');

for (const theme of THEMES) {
  test(`theme ${theme}: every KaTeX glyph has a font`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem('syflo.theme', t), theme);
    await page.goto(BASE + '/');
    await page.locator('body').waitFor();
    await page.evaluate(
      ({ html }) => {
        const host = document.createElement('div');
        host.id = 'katex-probe';
        host.className = 'prose';
        host.innerHTML = `<ul>${html}</ul>`;
        document.body.appendChild(host);
      },
      { html: BATTERY_HTML },
    );
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe(theme);

    const result = await page.evaluate(
      ({ formulas, mainClass }) => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d')!;
        const measure = (font: string, text: string) => {
          ctx.font = font;
          const m = ctx.measureText(text);
          return [m.width, m.actualBoundingBoxAscent, m.actualBoundingBoxDescent, m.actualBoundingBoxLeft, m.actualBoundingBoxRight].map((v) => Math.round(v * 100));
        };
        const tofu: Tofu[] = [];
        let chars = 0;
        const root = document.getElementById('katex-probe')!;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let n: Node | null;
        while ((n = walker.nextNode())) {
          const el = n.parentElement!;
          if (!el.closest('.katex-html')) continue;
          const s = getComputedStyle(el);
          const font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
          const ref = measure(font, '\u{F0000}').join(',');
          for (const ch of n.textContent ?? '') {
            const cp = ch.codePointAt(0)!;
            if (cp <= 0x20 || cp === 0x200b || cp === 0xa0) continue;
            chars++;
            if (measure(font, ch).join(',') === ref) {
              const li = el.closest('li')!;
              tofu.push({ ch, cp: 'U+' + cp.toString(16).toUpperCase(), font: s.fontFamily.slice(0, 40), formula: formulas[Number(li.dataset.formula)] });
            }
          }
        }
        const neq = root.querySelector(`.${mainClass}`)!;
        return { tofu, chars, neqFont: getComputedStyle(neq).fontFamily, neqText: neq.textContent };
      },
      { formulas: FORMULAS, mainClass: KATEX_MAIN_CLASS },
    );

    expect(result.chars).toBeGreaterThan(200);
    expect(result.neqFont.startsWith('KaTeX_Main')).toBe(true);
    expect(result.neqText).toBe('');
    expect(result.tofu).toEqual([]);
  });
}
