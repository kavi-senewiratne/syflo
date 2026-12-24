// The in-page bridge (ADR-0013 decisions 2, 9, 10): protocol contract with
// the parent frame. jsdom stands in for the served page; window.parent is a
// postMessage spy.
const fs = require('fs');
const { JSDOM } = require('jsdom');
const { build, OUT } = require('../bridge/build-bridge.js');

const TOKEN = 'tok-123';
const BRIDGE = build();
const windows = [];
afterEach(() => { windows.splice(0).forEach((w) => w.close()); });

async function load(body, { token = TOKEN, extraSetup } = {}) {
  const dom = new JSDOM(`<!doctype html><body>${body}</body>`, {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    url: 'http://src-1.localhost:3001/',
  });
  const w = dom.window;
  windows.push(w);
  const posted = [];
  const parent = { postMessage: (msg) => posted.push(msg) };
  Object.defineProperty(w, 'parent', { value: parent, configurable: true });
  if (extraSetup) extraSetup(w);
  const s = w.document.createElement('script');
  if (token) s.setAttribute('data-token', token);
  s.textContent = BRIDGE;
  w.document.body.appendChild(s);
  function send(data, { source = parent } = {}) {
    const ev = new w.MessageEvent('message', { data });
    Object.defineProperty(ev, 'source', { value: source });
    w.dispatchEvent(ev);
  }
  const ofType = (t) => posted.filter((m) => m.type === t);
  await tick(); // the bridge starts on DOMContentLoaded
  return { w, doc: w.document, posted, parent, send, ofType };
}

const PAGE =
  '<h1>Title</h1><p>Alpha beta gamma.</p><h2>Second</h2><p>Delta epsilon zeta.</p>' +
  '<h3>Third</h3><p>Eta theta.</p>';

function select(w, node, from, to) {
  const r = w.document.createRange();
  r.setStart(node, from);
  r.setEnd(node, to);
  const sel = w.getSelection();
  sel.removeAllRanges();
  sel.addRange(r);
  return r;
}
const tick = () => new Promise((r) => setTimeout(r, 20));

describe('bridge.js build', () => {
  test('the committed bridge.js is up to date with anchor.js + bridge-core.js', async () => {
    // Compared LF-to-LF: a Windows checkout (autocrlf) hands back CRLF.
    expect(fs.readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n')).toBe(build());
  });
});

describe('bridge messages page -> parent', () => {
  test('announces ready and the outline, tagged with the token', async () => {
    const { posted, ofType } = await load(PAGE);
    expect(posted.every((m) => m.source === 'syflo-bridge' && m.token === TOKEN)).toBe(true);
    expect(ofType('ready')).toHaveLength(1);
    expect(ofType('outline')[0].sections).toEqual([
      { level: 1, heading: 'Title' },
      { level: 2, heading: 'Second' },
      { level: 3, heading: 'Third' },
    ]);
  });

  test('a selection carries text and an anchor that resolves back', async () => {
    const { w, doc, ofType } = await load(PAGE);
    const t = doc.querySelectorAll('p')[1].firstChild;
    select(w, t, 6, 13);
    doc.dispatchEvent(new w.MouseEvent('mouseup', { bubbles: true }));
    await tick();
    const msg = ofType('selection')[0];
    expect(msg.text).toBe('epsilon');
    expect(msg.anchor.exact).toBe('epsilon');
    expect(msg.rect).toEqual(expect.objectContaining({ top: expect.any(Number), left: expect.any(Number) }));
    expect(w.SyfloAnchor.resolveAnchor(doc.body, msg.anchor).toString()).toBe('epsilon');
  });

  test('a selection names the section it sits in, not the one in view', async () => {
    const { w, doc, ofType } = await load(PAGE);
    const t = doc.querySelectorAll('p')[1].firstChild; // "Delta epsilon zeta." under <h2>Second</h2>
    select(w, t, 6, 13);
    doc.dispatchEvent(new w.MouseEvent('mouseup', { bubbles: true }));
    await tick();
    expect(ofType('selection')[0].section).toBe('Second');
  });

  test('reports selection-cleared once the selection collapses', async () => {
    const { w, doc, ofType } = await load(PAGE);
    select(w, doc.querySelectorAll('p')[0].firstChild, 0, 5);
    doc.dispatchEvent(new w.MouseEvent('mouseup', { bubbles: true }));
    await tick();
    w.getSelection().removeAllRanges();
    doc.dispatchEvent(new w.MouseEvent('mouseup', { bubbles: true }));
    await tick();
    expect(ofType('selection-cleared')).toHaveLength(1);
  });

  test('reports every mousedown as pointer-down (the parent cannot see clicks in the frame)', async () => {
    const { w, doc, ofType } = await load(PAGE);
    doc.querySelectorAll('p')[0].dispatchEvent(new w.MouseEvent('mousedown', { bubbles: true }));
    await tick();
    expect(ofType('pointer-down')).toHaveLength(1);
  });

  test('reports the current section when it changes', async () => {
    const { w, doc, ofType } = await load(PAGE);
    const hs = doc.querySelectorAll('h1,h2,h3');
    const tops = [-500, 30, 900];
    hs.forEach((h, i) => { h.getBoundingClientRect = () => ({ top: tops[i], left: 0, right: 0, bottom: 0, width: 0, height: 0 }); });
    w.dispatchEvent(new w.Event('scroll'));
    await new Promise((r) => setTimeout(r, 250));
    const last = ofType('section').pop();
    expect(last).toEqual(expect.objectContaining({ heading: 'Second', index: 1 }));
  });
});

describe('bridge commands parent -> page', () => {
  test('rejects commands without a token, with a wrong token, or from another window', async () => {
    const { doc, send } = await load(PAGE);
    const cmd = { type: 'set-highlights', highlights: [{ id: 'h1', color: 'yellow', anchor: { exact: 'beta', prefix: 'Alpha ', suffix: ' gamma.' } }] };
    send({ ...cmd });
    send({ ...cmd, token: 'wrong' });
    send({ ...cmd, token: TOKEN }, { source: { postMessage() {} } });
    expect(doc.querySelectorAll('mark[data-syflo-hl]')).toHaveLength(0);
    send({ ...cmd, token: TOKEN });
    expect(doc.querySelectorAll('mark[data-syflo-hl]')).toHaveLength(1);
  });

  test('a script without a data-token accepts no command', async () => {
    const { doc, send } = await load(PAGE, { token: null });
    send({ type: 'set-highlights', token: '', highlights: [{ id: 'h1', color: 'green', anchor: { exact: 'beta', prefix: '', suffix: '' } }] });
    expect(doc.querySelectorAll('mark[data-syflo-hl]')).toHaveLength(0);
  });

  test('set-highlights repaints everything with fixed color literals and reports what resolved', async () => {
    const { doc, send, ofType } = await load(PAGE);
    const a = (exact, prefix, suffix) => ({ exact, prefix, suffix });
    send({ type: 'set-highlights', token: TOKEN, highlights: [
      { id: 'h1', color: 'yellow', anchor: a('beta', 'Alpha ', ' gamma.') },
      { id: 'h2', color: 'pink', anchor: a('epsilon', 'Delta ', ' zeta.') },
      { id: 'h3', color: 'blue', anchor: a('nowhere', '', '') },
    ] });
    const marks = [...doc.querySelectorAll('mark[data-syflo-hl]')];
    expect(marks.map((m) => [m.dataset.syfloHl, m.dataset.color, m.textContent])).toEqual([
      ['h1', 'yellow', 'beta'], ['h2', 'pink', 'epsilon'],
    ]);
    expect(doc.getElementById('syflo-bridge-style').textContent).toMatch(/#[0-9a-fA-F]{6}|rgba\(/);
    expect(ofType('highlights-painted').pop()).toEqual(expect.objectContaining({ resolved: ['h1', 'h2'], missing: ['h3'] }));
    // repaint replaces, never stacks
    send({ type: 'set-highlights', token: TOKEN, highlights: [{ id: 'h2', color: 'green', anchor: a('epsilon', 'Delta ', ' zeta.') }] });
    expect(doc.querySelectorAll('mark[data-syflo-hl]')).toHaveLength(1);
    expect(doc.body.textContent).toContain('Delta epsilon zeta.');
    send({ type: 'set-highlights', token: TOKEN, highlights: [] });
    expect(doc.querySelectorAll('mark[data-syflo-hl]')).toHaveLength(0);
  });

  test('highlights do not break formula tokens', async () => {
    const { doc, send } = await load('<p>Energy <mjx-container><svg><text>E</text></svg></mjx-container><script type="math/tex">E=mc^2</script> is kept.</p>');
    send({ type: 'set-highlights', token: TOKEN, highlights: [
      { id: 'h1', color: 'orange', anchor: { exact: 'Energy E=mc^2 is', prefix: '', suffix: ' kept.' } },
    ] });
    const mjx = doc.querySelector('mjx-container');
    expect(mjx.querySelector('mark')).toBeNull();
    expect(mjx.querySelector('svg text').textContent).toBe('E');
    expect(mjx.hasAttribute('data-syflo-hl-atom')).toBe(true);
  });

  test('clicking a painted highlight reports its id and rect', async () => {
    const { w, doc, send, ofType } = await load(PAGE);
    send({ type: 'set-highlights', token: TOKEN, highlights: [
      { id: 'h1', color: 'yellow', anchor: { exact: 'beta', prefix: 'Alpha ', suffix: ' gamma.' } },
    ] });
    doc.querySelector('mark').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    expect(ofType('highlight-click')[0]).toEqual(expect.objectContaining({ id: 'h1', rect: expect.any(Object) }));
  });

  test('re-resolves highlights after late DOM changes (MathJax typesetting)', async () => {
    const { doc, send } = await load(PAGE);
    send({ type: 'set-highlights', token: TOKEN, highlights: [
      { id: 'h1', color: 'yellow', anchor: { exact: 'late words', prefix: '', suffix: '' } },
    ] });
    expect(doc.querySelectorAll('mark')).toHaveLength(0);
    const p = doc.createElement('p');
    p.textContent = 'some late words arrive';
    doc.body.appendChild(p);
    await new Promise((r) => setTimeout(r, 500));
    expect(doc.querySelector('mark').textContent).toBe('late words');
  });

  test('paints with the CSS Custom Highlight API when available', async () => {
    const store = new Map();
    const { doc, send } = await load(PAGE, { extraSetup: (w) => {
      w.Highlight = class { constructor(...r) { this.ranges = r; } };
      w.CSS = { highlights: store };
    } });
    send({ type: 'set-highlights', token: TOKEN, highlights: [
      { id: 'h1', color: 'yellow', anchor: { exact: 'beta', prefix: 'Alpha ', suffix: ' gamma.' } },
    ] });
    expect(doc.querySelectorAll('mark')).toHaveLength(0);
    expect([...store.keys()]).toEqual(['syflo-hl-yellow']);
    expect(store.get('syflo-hl-yellow').ranges[0].toString()).toBe('beta');
  });

  // The page is scrolled with scrollTo on the scroller, never scrollIntoView:
  // that is a no-op in the sandboxed cross-origin frame (Chromium, 2026-12-02).
  function spyScroll(doc) {
    const spy = jest.fn();
    doc.documentElement.scrollTo = spy;
    return spy;
  }

  test('scroll-to-section scrolls the document smoothly to the heading with that index', async () => {
    const { doc, send } = await load(PAGE);
    const spy = spyScroll(doc);
    doc.querySelectorAll('h1,h2,h3')[2].getBoundingClientRect = () => ({ top: 640, left: 0, right: 0, bottom: 660, width: 0, height: 20 });
    send({ type: 'scroll-to-section', token: TOKEN, index: 2 });
    expect(spy).toHaveBeenCalledWith({ top: 640, behavior: 'smooth' });
  });

  test('scroll-to-anchor scrolls to the quote and flashes it; a missing quote is reported', async () => {
    const { doc, send, ofType } = await load(PAGE);
    const spy = spyScroll(doc);
    send({ type: 'scroll-to-anchor', token: TOKEN, anchor: { exact: 'theta', prefix: 'Eta ', suffix: '.' } });
    expect(spy).toHaveBeenCalledWith(expect.objectContaining({ behavior: 'smooth' }));
    expect(doc.querySelector('mark[data-syflo-flash]').textContent).toBe('theta');
    send({ type: 'scroll-to-anchor', token: TOKEN, anchor: { exact: 'gone', prefix: '', suffix: '' } });
    expect(ofType('anchor-not-found')).toHaveLength(1);
  });

  test('jump-to-anchor scrolls, waits for the page to stand still and answers with the boxes; no in-page flash', async () => {
    const { doc, send, ofType } = await load(PAGE);
    // jsdom has no layout: hand the text node's sub-range one box, 1000 px down
    // in a 600 px tall window — centred means scrolling by 1000 - (600 - 16) / 2;
    // once scrolled, the box sits at the window's middle.
    let scrolled = false;
    const spy = jest.fn(() => { scrolled = true; });
    doc.documentElement.scrollTo = spy;
    const proto = doc.createRange().constructor.prototype;
    proto.getClientRects = function () { return [{ left: 5, top: 10, right: 85, bottom: 26, width: 80, height: 16 }]; };
    proto.getBoundingClientRect = function () { const top = scrolled ? 292 : 1000; return { left: 5, top, right: 85, bottom: top + 16, width: 80, height: 16 }; };
    Object.defineProperty(doc.defaultView, 'innerHeight', { value: 600, configurable: true });
    send({ type: 'jump-to-anchor', token: TOKEN, id: 'jump-7', anchor: { exact: 'theta', prefix: 'Eta ', suffix: '.' } });
    expect(spy).toHaveBeenCalledWith({ top: 1000 - (600 - 16) / 2, behavior: 'smooth' });
    expect(ofType('anchor-in-view')).toHaveLength(0);
    await new Promise((r) => setTimeout(r, 250));
    expect(spy).toHaveBeenCalledTimes(1);
    expect(ofType('anchor-in-view')).toEqual([
      expect.objectContaining({ id: 'jump-7', rects: [{ left: 5, top: 10, width: 80, height: 16 }] }),
    ]);
    expect(doc.querySelector('mark[data-syflo-flash]')).toBeNull();
    send({ type: 'jump-to-anchor', token: TOKEN, id: 'jump-8', anchor: { exact: 'gone', prefix: '', suffix: '' } });
    expect(ofType('anchor-not-found')).toHaveLength(1);
    delete proto.getClientRects;
    delete proto.getBoundingClientRect;
  });

  // The halo over the frame runs on after the arrival; when the page scrolls
  // under it, the quote's boxes are reported again so the halo can follow
  // (user report 2026-12-15: the glow moved with the scroll).
  test('after anchor-in-view, every scroll reports the quote\'s boxes again as anchor-rects', async () => {
    const { w, doc, send, ofType } = await load(PAGE);
    doc.documentElement.scrollTo = jest.fn();
    const proto = doc.createRange().constructor.prototype;
    let top = 10;
    proto.getClientRects = function () { return [{ left: 5, top, right: 85, bottom: top + 16, width: 80, height: 16 }]; };
    proto.getBoundingClientRect = function () { return { left: 5, top: 292, right: 85, bottom: 308, width: 80, height: 16 }; };
    Object.defineProperty(doc.defaultView, 'innerHeight', { value: 600, configurable: true });
    const frame = () => new Promise((r) => w.requestAnimationFrame(() => r()));
    // No jump yet: a scroll reports nothing.
    w.dispatchEvent(new w.Event('scroll'));
    await frame();
    expect(ofType('anchor-rects')).toHaveLength(0);
    send({ type: 'jump-to-anchor', token: TOKEN, id: 'jump-9', anchor: { exact: 'theta', prefix: 'Eta ', suffix: '.' } });
    await new Promise((r) => setTimeout(r, 250));
    expect(ofType('anchor-in-view')).toHaveLength(1);
    // The page scrolls 40 px during the glow: one report per frame, fresh boxes.
    top = 50;
    w.dispatchEvent(new w.Event('scroll'));
    w.dispatchEvent(new w.Event('scroll'));
    await frame();
    expect(ofType('anchor-rects')).toEqual([
      expect.objectContaining({ id: 'jump-9', rects: [{ left: 5, top: 50, width: 80, height: 16 }] }),
    ]);
    // A scroll inside a nested scroller bubbles too (capture listener).
    top = 70;
    doc.querySelector('p').dispatchEvent(new w.Event('scroll'));
    await frame();
    expect(ofType('anchor-rects')).toHaveLength(2);
    expect(ofType('anchor-rects')[1].rects[0].top).toBe(70);
    // A resize moves the boxes as well (the column narrows, lines rewrap).
    top = 90;
    w.dispatchEvent(new w.Event('resize'));
    await frame();
    expect(ofType('anchor-rects')).toHaveLength(3);
    expect(ofType('anchor-rects')[2].rects[0].top).toBe(90);
    // A newer jump ends the old one's reports.
    send({ type: 'jump-to-anchor', token: TOKEN, id: 'jump-10', anchor: { exact: 'Alpha', prefix: '', suffix: ' beta' } });
    w.dispatchEvent(new w.Event('scroll'));
    await frame();
    expect(ofType('anchor-rects')).toHaveLength(3);
    delete proto.getClientRects;
    delete proto.getBoundingClientRect;
  });

  test('jump-to-anchor opens the closed <details> the quote is folded into', async () => {
    const { doc, send, ofType } = await load('<details><summary>Level 2</summary><details><summary>Level 3</summary><p>Eta theta.</p></details></details>');
    spyScroll(doc);
    send({ type: 'jump-to-anchor', token: TOKEN, id: 'j', anchor: { exact: 'theta', prefix: 'Eta ', suffix: '.' } });
    expect([...doc.querySelectorAll('details')].map((d) => d.open)).toEqual([true, true]);
    await new Promise((r) => setTimeout(r, 250));
    expect(ofType('anchor-in-view')).toHaveLength(1);
  });

  test('jump-to-anchor aims again while the page still grows under the scroll (a fold opening, MathJax)', async () => {
    const { doc, send, ofType } = await load(PAGE);
    // The first scroll lands short: the quote is still 500 px below the window.
    let shots = 0;
    doc.documentElement.scrollTo = jest.fn(() => { shots++; });
    const proto = doc.createRange().constructor.prototype;
    proto.getClientRects = function () { return [{ left: 5, top: 10, right: 85, bottom: 26, width: 80, height: 16 }]; };
    proto.getBoundingClientRect = function () { const top = shots >= 2 ? 292 : shots === 1 ? 1100 : 1000; return { left: 5, top, right: 85, bottom: top + 16, width: 80, height: 16 }; };
    Object.defineProperty(doc.defaultView, 'innerHeight', { value: 600, configurable: true });
    send({ type: 'jump-to-anchor', token: TOKEN, id: 'j', anchor: { exact: 'theta', prefix: 'Eta ', suffix: '.' } });
    await new Promise((r) => setTimeout(r, 400));
    expect(shots).toBe(2);
    expect(ofType('anchor-in-view')).toHaveLength(1);
    delete proto.getClientRects;
    delete proto.getBoundingClientRect;
  });

  test('a second jump cancels the answer of the first', async () => {
    const { doc, send, ofType } = await load(PAGE);
    spyScroll(doc);
    send({ type: 'jump-to-anchor', token: TOKEN, id: 'a', anchor: { exact: 'theta', prefix: 'Eta ', suffix: '.' } });
    send({ type: 'jump-to-anchor', token: TOKEN, id: 'b', anchor: { exact: 'Alpha', prefix: '', suffix: ' beta' } });
    await new Promise((r) => setTimeout(r, 250));
    expect(ofType('anchor-in-view').map((m) => m.id)).toEqual(['b']);
  });

  test('clear-selection empties the page selection', async () => {
    const { w, doc, send } = await load(PAGE);
    select(w, doc.querySelector('p').firstChild, 0, 5);
    send({ type: 'clear-selection', token: TOKEN });
    expect(w.getSelection().isCollapsed).toBe(true);
  });

  test('hello re-announces ready and outline for a late-attached parent', async () => {
    const { send, ofType } = await load(PAGE);
    send({ type: 'hello', token: TOKEN });
    expect(ofType('ready')).toHaveLength(2);
    expect(ofType('outline')).toHaveLength(2);
  });
});

// Links (ADR-0013 decision 3: the snapshot is ONE page). A click on a link to
// another page must never navigate the frame; it is reported as open-link.
describe('links in the page', () => {
  const LINKS =
    '<a id="ext" href="https://www.youtube.com/watch?v=x">video</a>' +
    '<a id="rel" href="pend.html">next</a>' +
    '<a id="hash" href="#sec">jump</a>' +
    '<a id="js" href="javascript:void(0)">quiz</a>' +
    '<a id="mail" href="mailto:russ@mit.edu"><span id="inner">mail</span></a>';

  function click(w, el) {
    const ev = new w.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
    el.dispatchEvent(ev);
    return ev.defaultPrevented;
  }

  test('an absolute link is blocked and handed to the parent as open-link', async () => {
    const { w, doc, ofType } = await load(LINKS);
    expect(click(w, doc.getElementById('ext'))).toBe(true);
    expect(ofType('open-link')).toEqual([expect.objectContaining({ url: 'https://www.youtube.com/watch?v=x' })]);
  });

  test('a click inside a link (child element) counts as the link', async () => {
    const { w, doc, ofType } = await load(LINKS);
    expect(click(w, doc.getElementById('inner'))).toBe(true);
    expect(ofType('open-link')).toEqual([expect.objectContaining({ url: 'mailto:russ@mit.edu' })]);
  });

  test('in-page anchors and javascript: links stay the page\'s own business', async () => {
    const { w, doc, ofType } = await load(LINKS);
    expect(click(w, doc.getElementById('hash'))).toBe(false);
    expect(click(w, doc.getElementById('js'))).toBe(false);
    expect(ofType('open-link')).toHaveLength(0);
  });

  test('a relative link of an uploaded file (no source address) is blocked and goes nowhere', async () => {
    const { w, doc, ofType } = await load(LINKS);
    expect(click(w, doc.getElementById('rel'))).toBe(true);
    expect(ofType('open-link')).toHaveLength(0);
  });

  test('a relative link of a URL import resolves against the page\'s web address', async () => {
    const dom = new JSDOM(`<!doctype html><body>${LINKS}</body>`, {
      runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://src-1.localhost:3001/',
    });
    const w = dom.window;
    windows.push(w);
    const posted = [];
    Object.defineProperty(w, 'parent', { value: { postMessage: (m) => posted.push(m) }, configurable: true });
    const s = w.document.createElement('script');
    s.setAttribute('data-token', TOKEN);
    s.setAttribute('data-source-url', 'https://underactuated.mit.edu/intro.html');
    s.textContent = BRIDGE;
    w.document.body.appendChild(s);
    await tick();
    expect(click(w, w.document.getElementById('rel'))).toBe(true);
    expect(posted.filter((m) => m.type === 'open-link')).toEqual([
      expect.objectContaining({ url: 'https://underactuated.mit.edu/pend.html' }),
    ]);
  });
});

describe('bookmark (ADR-0022)', () => {
  test('probe-bookmark answers the gap at a block, with a short anchor that resolves', async () => {
    const { send, ofType, doc } = await load(PAGE);
    send({ token: TOKEN, type: 'probe-bookmark', x: 10, y: 10 });
    await tick();
    const [m] = ofType('bookmark-probe');
    expect(m).toBeTruthy();
    expect(m.anchor).toMatchObject({ side: expect.stringMatching(/^(before|after)$/) });
    expect(m.anchor.anchor.exact.length).toBeGreaterThan(0);
    expect(m.anchor.anchor.exact.length).toBeLessThanOrEqual(120);
    expect(m.rect).toEqual(expect.objectContaining({ height: 0 }));
    // The anchor finds its block again.
    const A = require('../bridge/anchor.js');
    const range = A.resolveAnchor(doc.body, m.anchor.anchor);
    expect(range).toBeTruthy();
  });

  test('set-bookmark reports the line rect, null when the anchor is gone, and jump answers in view', async () => {
    const { send, ofType, doc } = await load(PAGE);
    const anchor = { exact: 'Delta epsilon zeta.', prefix: 'Second ', suffix: ' Third Eta theta.' };
    send({ token: TOKEN, type: 'set-bookmark', anchor: { anchor, side: 'after' } });
    await tick();
    expect(ofType('bookmark-rect')).toHaveLength(1);
    expect(ofType('bookmark-rect')[0].rect).toEqual(expect.objectContaining({ height: 0 }));

    send({ token: TOKEN, type: 'jump-to-bookmark', id: 'j1' });
    await new Promise((r) => setTimeout(r, 400));
    const inView = ofType('bookmark-in-view');
    expect(inView).toHaveLength(1);
    expect(inView[0]).toMatchObject({ id: 'j1', rect: expect.objectContaining({ height: 0 }) });

    // The paragraph disappears: the next report says so.
    const p = Array.from(doc.querySelectorAll('p')).find((el) => el.textContent === 'Delta epsilon zeta.');
    p.parentNode.removeChild(p);
    send({ token: TOKEN, type: 'set-bookmark', anchor: { anchor, side: 'after' } });
    await tick();
    expect(ofType('bookmark-rect').pop().rect).toBeNull();
    send({ token: TOKEN, type: 'jump-to-bookmark', id: 'j2' });
    await tick();
    expect(ofType('bookmark-not-found')).toHaveLength(1);
    // set-bookmark with null clears it.
    send({ token: TOKEN, type: 'set-bookmark', anchor: null });
    await tick();
    expect(ofType('bookmark-rect').pop().rect).toBeNull();
  });
});
