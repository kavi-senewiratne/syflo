# 23. KaTeX glyphs the theme font cannot draw stay in KaTeX's own faces

Status: accepted (2026-12-11).

## Context

Formulas inherit the theme's UI font (`body .katex { font-family: inherit }`,
index.css, 2026-07-28) so that math sits in the same face as the prose. On
2026-12-11 the user saw "Sicherheit [box] Stabilität" in a Mushroom Kingdom
chat: the model had written `$\neq$`. KaTeX 0.16 renders `\neq` as `\not=`,
and the slash of `\not` is a Private Use Area glyph (U+E020) that exists only
in KaTeX_Main. With the inherited font no face on the machine had it, so
Chromium painted its hex box over the "=". `\imath` (U+E131) and `\jmath`
(U+E237) fail the same way; the AMS negations (`\nleq`, `\lvertneqq`, …) do
not, because they carry `.amsrm`, which katex.min.css binds to KaTeX_AMS.

Verified in the running app (Playwright, canvas metrics against a code point
no font has): the three symbols were the only tofu among ~270 glyphs of a
battery of common formulas, in all five themes.

## Decision

1. **One KaTeX configuration** — `frontend/src/markdown/katexOptions.ts` —
   is shared by every render site (MessageBubble, BtwPanel, InlineMarkdown,
   MathText, passageTitle). Options were duplicated in three places before.
2. **The three macros are redefined** to wrap KaTeX's own glyph in
   `\htmlClass{syflo-katex-main}{…}`; index.css pins that class to
   KaTeX_Main (`.mathnormal` inside it to KaTeX_Math italic, which holds the
   dotless letters). `\neq`/`\ne` follow through `\not` automatically. The
   `trust` callback admits exactly that class and nothing else, so model
   output still cannot inject classes, hrefs or styles.
3. **Two guards.** `frontend/src/tests/katexOptions.test.ts` renders every
   main-font symbol and macro from KaTeX's own bundle and fails on any PUA
   glyph outside a KaTeX-font class — a KaTeX upgrade that adds one fails in
   CI, not in a chat. `tests/e2e/katex-theme-fonts.spec.ts` measures every
   glyph of the battery on a canvas in the running app, in all five themes.

## Alternatives rejected

- `\neq → \mathrel{\char\`≠}`: renders, but KaTeX has no metrics for U+2260
  in Main-Regular and logs a console warning per formula.
- CSS on KaTeX's output structure (`.rlap .inner .mrel`): works for `\not`
  only, and breaks silently when KaTeX changes its markup.
- Giving up `font-family: inherit`: the 2026-07-28 decision stands; Matrix
  is the deliberate exception (user, 2026-11-20).
