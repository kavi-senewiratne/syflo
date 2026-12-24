/**
 * components/fitTextarea.ts
 *
 * Size a one-line textarea to its text (NoteField, AskField): grow to the
 * max-height, then scroll. Below the max the scrollbar is hidden outright —
 * a fractional-pixel overflow at a non-integer device scale (Electron at
 * 1.44) otherwise paints an overlay thumb next to a single line of text,
 * which looked like a stray third symbol in the review card (user,
 * 2026-12-16). Fonts that arrive after mount change the line height, so the
 * caller fits again when they are ready.
 */
export function fitTextarea(el: HTMLTextAreaElement) {
  el.style.height = 'auto';
  const maxText = getComputedStyle(el).maxHeight;
  const max = /px$/.test(maxText) ? parseFloat(maxText) : Infinity;
  const wanted = el.scrollHeight;
  const capped = wanted > max;
  el.style.height = `${capped ? max : wanted}px`;
  el.style.overflowY = capped ? 'auto' : 'hidden';
}

/** Fit now and once more when the web fonts have loaded. */
export function fitTextareaWithFonts(el: HTMLTextAreaElement) {
  fitTextarea(el);
  const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
  if (fonts && fonts.status !== 'loaded') void fonts.ready.then(() => { if (el.isConnected) fitTextarea(el); });
}
