/*
 * Syflo bridge - the script the backend injects into an HTML source
 * (ADR-0013 decisions 2, 5, 9, 10). It is concatenated after anchor.js into
 * bridge.js by build-bridge.js; window.SyfloAnchor is available here.
 * Full protocol: backend/bridge/PROTOCOL.md. Summary:
 *
 * Every message carries { source: 'syflo-bridge', token, type, ... }; the
 * token is the data-token attribute of this <script> tag, and window.parent
 * is the only peer.
 *
 * Page -> parent:  ready | outline { sections:[{level,heading}] }
 *   | selection { text, anchor, rect } | selection-cleared | pointer-down
 *   | highlight-click { id, rect } | section { heading, index }
 *   | highlights-painted { resolved:[id], missing:[id] }
 *   | anchor-not-found { anchor } | anchor-in-view { id, rects } | open-link { url }
 * Parent -> page (only from window.parent AND with the matching token):
 *   set-highlights { highlights:[{id,color,anchor}] } | scroll-to-anchor { anchor }
 *   | jump-to-anchor { id, anchor } | scroll-to-section { index }
 *   | clear-selection | hello
 */
(function () {
  var script = document.currentScript;
  var token = (script && script.getAttribute('data-token')) || '';
  // Optional hardening: when the server knows the Syflo origin it can pin it.
  var parentOrigin = (script && script.getAttribute('data-parent-origin')) || '';
  // A URL import remembers the web address it came from: relative links in the
  // snapshot resolve against it. An uploaded file has no such address.
  var sourceUrl = (script && script.getAttribute('data-source-url')) || '';
  var A = window.SyfloAnchor;

  var COLORS = {
    // Deep tones at a fixed opacity: they read on light AND dark pages
    // (ADR-0013 decision 10) and are the same in every Syflo theme.
    yellow: 'rgba(202,138,4,0.42)',
    green: 'rgba(22,163,74,0.38)',
    blue: 'rgba(37,99,235,0.36)',
    pink: 'rgba(219,39,119,0.36)',
    orange: 'rgba(234,88,12,0.40)',
  };
  var FLASH = 'rgba(250,204,21,0.85)';
  var NOT_TEXT = 'script,style,noscript,canvas,svg,template,textarea,select,mjx-container,math,.katex';

  function post(type, payload) {
    if (!token) return;
    var msg = { source: 'syflo-bridge', token: token, type: type };
    for (var k in payload) if (Object.prototype.hasOwnProperty.call(payload, k)) msg[k] = payload[k];
    try { window.parent.postMessage(msg, parentOrigin || '*'); } catch (e) { /* no parent */ }
  }

  function rectOf(range) {
    var r = range.getBoundingClientRect ? range.getBoundingClientRect() : { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  }

  // ---- styles ------------------------------------------------------------
  function ensureStyle() {
    if (document.getElementById('syflo-bridge-style')) return;
    var css = '';
    Object.keys(COLORS).forEach(function (c) {
      css += '::highlight(syflo-hl-' + c + '){background-color:' + COLORS[c] + ';color:inherit;}\n';
      css += 'mark[data-syflo-hl][data-color="' + c + '"]{background-color:' + COLORS[c] + ';color:inherit;}\n';
      css += '[data-syflo-hl-atom="' + c + '"]{background-color:' + COLORS[c] + ';}\n';
    });
    css += '::highlight(syflo-flash){background-color:' + FLASH + ';color:inherit;}\n';
    css += 'mark[data-syflo-flash]{background-color:' + FLASH + ';color:inherit;}\n';
    var st = document.createElement('style');
    st.id = 'syflo-bridge-style';
    st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
  }

  // ---- painting ------------------------------------------------------------
  var useApi = function () {
    return typeof window.Highlight === 'function' && window.CSS && window.CSS.highlights;
  };
  var current = [];      // last highlights received from the parent
  var apiRanges = [];    // [{ id, range }] painted through the Custom Highlight API
  var painting = false;
  var observer = null;

  function unwrapMarks(sel) {
    var marks = document.querySelectorAll(sel);
    for (var i = 0; i < marks.length; i++) {
      var m = marks[i];
      var p = m.parentNode;
      if (!p) continue;
      while (m.firstChild) p.insertBefore(m.firstChild, m);
      p.removeChild(m);
      p.normalize();
    }
  }

  // Wrap the text nodes of a range in <mark>. Formulas are never entered:
  // they only get an attribute, so their tokens stay whole.
  function wrapRange(range, attrs) {
    var root = range.commonAncestorContainer;
    var segs = [];
    if (root.nodeType === 3) {
      segs.push({ node: root, s: range.startOffset, e: range.endOffset });
    } else {
      var walker = document.createTreeWalker(root, 4 /* SHOW_TEXT */, null);
      for (var n = walker.nextNode(); n; n = walker.nextNode()) {
        if (!range.intersectsNode(n)) continue;
        if (n.parentElement && n.parentElement.closest(NOT_TEXT)) continue;
        var s = n === range.startContainer ? range.startOffset : 0;
        var e = n === range.endContainer ? range.endOffset : n.length;
        if (e > s && /\S/.test(n.data.slice(s, e))) segs.push({ node: n, s: s, e: e });
      }
      var scope = root.nodeType === 1 ? root : root.parentElement;
      if (scope && attrs['data-color']) {
        var atoms = scope.querySelectorAll('mjx-container,math,.katex');
        for (var a = 0; a < atoms.length; a++) {
          if (range.intersectsNode(atoms[a])) atoms[a].setAttribute('data-syflo-hl-atom', attrs['data-color']);
        }
      }
    }
    // Last to first, so earlier offsets stay valid while nodes are split.
    for (var i = segs.length - 1; i >= 0; i--) {
      var seg = segs[i];
      var target = seg.node;
      if (seg.e < target.length) target.splitText(seg.e);
      if (seg.s > 0) target = target.splitText(seg.s);
      var mark = document.createElement('mark');
      for (var k in attrs) mark.setAttribute(k, attrs[k]);
      target.parentNode.insertBefore(mark, target);
      mark.appendChild(target);
    }
  }

  function clearPaint() {
    apiRanges = [];
    if (useApi()) Object.keys(COLORS).forEach(function (c) { window.CSS.highlights.delete('syflo-hl-' + c); });
    unwrapMarks('mark[data-syflo-hl]');
    var atoms = document.querySelectorAll('[data-syflo-hl-atom]');
    for (var i = 0; i < atoms.length; i++) atoms[i].removeAttribute('data-syflo-hl-atom');
  }

  function paint() {
    painting = true;
    try {
      ensureStyle();
      clearPaint();
      var resolved = [];
      var missing = [];
      var byColor = {};
      var model = useApi() ? A.textModel(document.body) : null;
      current.forEach(function (h) {
        if (!COLORS[h.color]) { missing.push(h.id); return; }
        // Fallback painting mutates the DOM, so it re-resolves against a fresh model.
        var range = A.resolveAnchor(document.body, h.anchor, model);
        if (!range) { missing.push(h.id); return; }
        resolved.push(h.id);
        if (model) {
          (byColor[h.color] = byColor[h.color] || []).push(range);
          apiRanges.push({ id: h.id, range: range });
        } else {
          wrapRange(range, { 'data-syflo-hl': String(h.id), 'data-color': h.color });
        }
      });
      if (model) {
        Object.keys(byColor).forEach(function (c) {
          window.CSS.highlights.set('syflo-hl-' + c, new (Function.prototype.bind.apply(window.Highlight, [null].concat(byColor[c])))());
        });
      }
      if (observer) observer.takeRecords();
      post('highlights-painted', { resolved: resolved, missing: missing });
    } finally {
      painting = false;
    }
  }

  function flash(range) {
    painting = true;
    try {
      ensureStyle();
      if (useApi()) {
        window.CSS.highlights.set('syflo-flash', new window.Highlight(range));
        setTimeout(function () { window.CSS.highlights.delete('syflo-flash'); }, 1400);
      } else {
        wrapRange(range, { 'data-syflo-flash': '1' });
        setTimeout(function () {
          painting = true;
          unwrapMarks('mark[data-syflo-flash]');
          if (observer) observer.takeRecords();
          painting = false;
        }, 1400);
      }
      if (observer) observer.takeRecords();
    } finally {
      painting = false;
    }
  }

  // ---- outline and current section ------------------------------------------
  function headings() {
    var out = [];
    var all = document.querySelectorAll('h1,h2,h3');
    for (var i = 0; i < all.length; i++) {
      var h = all[i];
      if (h.closest('script,style,noscript,template')) continue;
      var text = A.textModel(h).text;
      if (text) out.push({ el: h, level: Number(h.tagName.charAt(1)), heading: text });
    }
    return out;
  }

  // The heading a node sits under: the last heading that comes before it in the
  // document ('' above the first heading).
  function sectionOf(node) {
    var name = '';
    var hs = headings();
    for (var i = 0; i < hs.length; i++) {
      var rel = hs[i].el.compareDocumentPosition(node);
      // DOCUMENT_POSITION_FOLLOWING (4) or contained (16): the heading is before the node.
      if ((rel & 4) || (rel & 16)) name = hs[i].heading; else break;
    }
    return name;
  }

  function sendOutline() {
    post('outline', { sections: headings().map(function (h) { return { level: h.level, heading: h.heading }; }) });
  }

  var lastSection = -2;
  function checkSection(force) {
    var hs = headings();
    var threshold = Math.max(40, (window.innerHeight || 0) * 0.25);
    var idx = -1;
    for (var i = 0; i < hs.length; i++) {
      if (hs[i].el.getBoundingClientRect().top <= threshold) idx = i; else break;
    }
    if (idx === lastSection && !force) return;
    lastSection = idx;
    post('section', { heading: idx >= 0 ? hs[idx].heading : '', index: idx });
  }

  var sectionTimer = null;
  window.addEventListener('scroll', function () {
    if (sectionTimer) return;
    sectionTimer = setTimeout(function () { sectionTimer = null; checkSection(false); }, 100);
  }, { passive: true });

  // ---- selection -------------------------------------------------------------
  var hadSelection = false;
  function reportSelection() {
    var sel = window.getSelection && window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
      if (hadSelection) { hadSelection = false; post('selection-cleared', {}); }
      return;
    }
    var range = sel.getRangeAt(0);
    var anchor = A.createAnchor(range);
    if (!anchor.exact) return;
    hadSelection = true;
    post('selection', { text: anchor.exact, anchor: anchor, rect: rectOf(range), section: sectionOf(range.startContainer) });
  }
  // A mousedown inside the page never reaches the parent document, so the
  // parent's own click-outside listeners (the selection popup) stay blind to
  // it; this message is their substitute (user report 2026-12-02).
  document.addEventListener('mousedown', function () { post('pointer-down', {}); }, true);
  document.addEventListener('mouseup', function () { setTimeout(reportSelection, 0); }, true);
  document.addEventListener('keyup', function (e) {
    if (e.shiftKey || /^Arrow|^Home$|^End$|^Page/.test(e.key || '')) setTimeout(reportSelection, 0);
  }, true);
  document.addEventListener('selectionchange', function () {
    var sel = window.getSelection && window.getSelection();
    if (hadSelection && sel && sel.isCollapsed) { hadSelection = false; post('selection-cleared', {}); }
  });

  // ---- links ------------------------------------------------------------------
  // The snapshot is ONE page (ADR-0013 decision 3): a link to anywhere else
  // must not navigate the frame - the bridge, the marks and the chat's source
  // would be gone, and most sites refuse to be framed anyway (a blank error
  // page with no way back). In-page anchors (#...) keep scrolling; everything
  // else is handed to Syflo, which opens it in the system browser.
  function linkDestination(a) {
    var raw = a.getAttribute('href') || '';
    if (/^\s*#/.test(raw) || /^\s*javascript:/i.test(raw)) return null; // the page's own business
    if (/^[a-z][a-z0-9+.-]*:/i.test(raw.trim())) return raw.trim(); // absolute
    if (!sourceUrl) return ''; // relative link of an uploaded file: nowhere to go
    try { return new URL(raw, sourceUrl).href; } catch (err) { return ''; }
  }
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0) return;
    var a = e.target && e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var dest = linkDestination(a);
    if (dest === null) return;
    e.preventDefault();
    if (dest) post('open-link', { url: dest });
  }, true);

  // ---- highlight clicks -----------------------------------------------------
  document.addEventListener('click', function (e) {
    var sel = window.getSelection && window.getSelection();
    if (sel && !sel.isCollapsed) return; // a drag-select, not a click
    var mark = e.target && e.target.closest && e.target.closest('mark[data-syflo-hl]');
    if (mark) {
      var r = mark.getBoundingClientRect();
      post('highlight-click', { id: mark.getAttribute('data-syflo-hl'),
        rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height } });
      return;
    }
    if (!apiRanges.length) return;
    var pos = document.caretPositionFromPoint && document.caretPositionFromPoint(e.clientX, e.clientY);
    var node = pos ? pos.offsetNode : null;
    var off = pos ? pos.offset : 0;
    if (!pos && document.caretRangeFromPoint) {
      var cr = document.caretRangeFromPoint(e.clientX, e.clientY);
      if (cr) { node = cr.startContainer; off = cr.startOffset; }
    }
    if (!node) return;
    for (var i = apiRanges.length - 1; i >= 0; i--) {
      if (apiRanges[i].range.isPointInRange(node, off)) {
        post('highlight-click', { id: apiRanges[i].id, rect: rectOf(apiRanges[i].range) });
        return;
      }
    }
  }, true);

  // ---- jump: scroll, stand still, report the quote's boxes -------------------
  // The hand-off from the chat (the thread, jumpThread.ts) and the glow
  // (flashGlow.ts) are drawn by Syflo OVER the frame, the same way the PDF
  // and the chat get them — a cross-origin page cannot be measured from
  // outside, so the page scrolls, waits until it stands still and reports
  // the quote's text boxes in its own viewport coordinates. The page itself
  // paints no flash: the old in-page tint (`scroll-to-anchor`) was a flat
  // yellow block, unlike every other source (user report 2026-12-02).
  var FORMULA = 'mjx-container,math,.katex';

  // One box per text node of the range, cut at the range's ends and to the
  // viewport. Range.getClientRects would also list the block boxes of fully
  // contained elements (a whole <p> as one page-wide box). A formula is one
  // box: its glyphs are SVG paths or many tiny spans, not text.
  function textRects(range) {
    var out = [];
    var W = window.innerWidth || 0, H = window.innerHeight || 0;
    function push(rects) {
      for (var i = 0; i < rects.length; i++) {
        var r = rects[i];
        var left = Math.max(0, r.left), top = Math.max(0, r.top);
        var right = Math.min(W, r.right), bottom = Math.min(H, r.bottom);
        if (right - left > 0.5 && bottom - top > 0.5) out.push({ left: left, top: top, width: right - left, height: bottom - top });
      }
    }
    var root = range.commonAncestorContainer;
    var walker = document.createTreeWalker(root, 5 /* SHOW_ELEMENT | SHOW_TEXT */, null);
    var node = walker.currentNode;
    var skip = null;
    for (; node; node = walker.nextNode()) {
      if (skip && skip.contains(node)) continue;
      if (!range.intersectsNode(node)) continue;
      if (node.nodeType === 1) {
        if (node.matches && node.matches(FORMULA)) {
          skip = node;
          if (node.getClientRects) push(node.getClientRects());
        }
        continue;
      }
      if (node.nodeType !== 3) continue;
      var sub = document.createRange();
      sub.selectNodeContents(node);
      if (node === range.startContainer) sub.setStart(node, range.startOffset);
      if (node === range.endContainer) sub.setEnd(node, range.endOffset);
      if (!sub.collapsed && typeof sub.getClientRects === 'function') push(sub.getClientRects());
    }
    return out;
  }

  // Three frames without the quote moving, or 2 s at most — the same rule
  // PdfView and the chat use: no `scrollend`, which never fires when the
  // quote was in view already and nothing scrolled. Never before 100 ms: a
  // smooth scroll eases in and stands still for its first two frames
  // (measured 2026-12-02: 0, 0, 2, 9, 22 px).
  function whenSettled(range, fn) {
    var raf = window.requestAnimationFrame
      ? function (cb) { window.requestAnimationFrame(cb); }
      : function (cb) { setTimeout(cb, 16); };
    var started = Date.now();
    var last = NaN, stable = 0;
    function tick() {
      var top = rectOf(range).top;
      var elapsed = Date.now() - started;
      if (top === last) stable++; else { stable = 0; last = top; }
      if ((stable >= 3 && elapsed >= 100) || elapsed > 2000) fn(); else raf(tick);
    }
    raf(tick);
  }
  var jumpSeq = 0;

  // Reveal, scroll, settle — and aim again while the quote is still out of
  // view: the page grows under the scroll when a fold just opened and
  // MathJax typesets the formulas in it (measured 2026-12-02: the quote
  // ended 840 px below the viewport after one shot). `live` says whether
  // this jump is still the latest; an abandoned one stops aiming.
  function jumpTo(range, live, done) {
    var c = range.startContainer;
    var el = c.nodeType === 1 ? c : c.parentElement;
    if (!el) { done(); return; }
    reveal(el);
    var attempts = 0;
    function aim() {
      if (!live()) return;
      var scroller = scrollRectToCenter(el, rectOf(range));
      whenSettled(range, function () {
        if (!live()) return;
        if (!inView(rectOf(range), scroller) && ++attempts < 4) aim(); else done();
      });
    }
    aim();
  }

  // The halo Syflo draws over the frame runs 1.35 s after `anchor-in-view`
  // (longer with the thread before it). Its boxes are viewport coords of
  // THAT moment: a scroll during the glow moved the text away under a halo
  // that stayed put (user report 2026-12-15, "das Ausglühen hat sich mit dem
  // Scrollen bewegt"). So the quote's boxes are reported again
  // (`anchor-rects`) on every scroll and resize while the glow can still be
  // running — once per frame, for GLOW_FOLLOW_MS after the arrival.
  var GLOW_FOLLOW_MS = 4000;
  var glowFollow = null; // { id, range, until }
  var glowFollowQueued = false;
  function reportGlowRects() {
    if (!glowFollow || glowFollowQueued) return;
    if (Date.now() > glowFollow.until) { glowFollow = null; return; }
    glowFollowQueued = true;
    var next = window.requestAnimationFrame
      ? function (cb) { window.requestAnimationFrame(cb); }
      : function (cb) { setTimeout(cb, 16); };
    next(function () {
      glowFollowQueued = false;
      if (!glowFollow) return;
      post('anchor-rects', { id: glowFollow.id, rects: textRects(glowFollow.range) });
    });
  }
  window.addEventListener('scroll', reportGlowRects, { passive: true, capture: true });
  window.addEventListener('resize', reportGlowRects);

  // ---- bookmark (ADR-0022) ----------------------------------------------------
  // The learner's place in the page: the gap BEFORE or AFTER a block, kept as
  // a quote anchor on that block's text (`side` says which edge). The page
  // paints nothing — Syflo draws the mark, the note and the card over the
  // frame at the rect reported here, and asks again on every scroll.
  var BLOCK = 'p,li,h1,h2,h3,h4,h5,h6,pre,blockquote,table,figure,dd,dt';
  var BOOKMARK_EXACT = 120;
  var bookmark = null; // { anchor: {exact,prefix,suffix}, side: 'before'|'after' }

  function blockOf(node) {
    var el = node && node.nodeType === 1 ? node : node ? node.parentElement : null;
    if (!el) return null;
    if (el.closest(NOT_TEXT)) return null;
    return el.closest(BLOCK) || el;
  }
  // The block at the point, else the block nearest to it (the pointer sits in
  // a margin or in the gap between two blocks).
  function blockAt(x, y) {
    var el = document.elementFromPoint ? document.elementFromPoint(x, y) : null;
    var hit = el ? blockOf(el) : null;
    if (hit && hit !== document.body && hit !== document.documentElement) return hit;
    var all = document.querySelectorAll(BLOCK);
    var best = null, bestD = Infinity;
    for (var i = 0; i < all.length; i++) {
      var b = all[i];
      if (b.closest(NOT_TEXT)) continue;
      var r = b.getBoundingClientRect();
      var d = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
      if (d < bestD) { bestD = d; best = b; }
    }
    return best;
  }
  function anchorOfBlock(block) {
    var range = document.createRange();
    range.selectNodeContents(block);
    var a = A.createAnchor(range);
    if (!a.exact) return null;
    // A short quote resolves as well as the whole paragraph and stores small.
    if (a.exact.length > BOOKMARK_EXACT) {
      var rest = a.exact.slice(BOOKMARK_EXACT);
      a = { exact: a.exact.slice(0, BOOKMARK_EXACT), prefix: a.prefix, suffix: (rest + a.suffix).slice(0, a.prefix.length || 32) };
    }
    return a;
  }
  function lineRect(block, side) {
    var r = block.getBoundingClientRect();
    return { left: r.left, top: side === 'before' ? r.top : r.bottom, width: r.width, height: 0 };
  }
  function bookmarkBlock() {
    if (!bookmark) return null;
    var range = A.resolveAnchor(document.body, bookmark.anchor);
    return range ? blockOf(range.startContainer) : null;
  }
  function bookmarkRect() {
    var b = bookmarkBlock();
    return b ? lineRect(b, bookmark.side) : null;
  }
  var rectTimer = null;
  function reportBookmarkRect() {
    if (!bookmark) return;
    if (rectTimer) return;
    rectTimer = setTimeout(function () {
      rectTimer = null;
      if (!bookmark) return;
      post('bookmark-rect', { rect: bookmarkRect() });
    }, 50);
  }
  window.addEventListener('scroll', reportBookmarkRect, { passive: true, capture: true });
  window.addEventListener('resize', reportBookmarkRect);

  // ---- commands ---------------------------------------------------------------
  // The nearest ancestor that scrolls, else the document. `scrollIntoView`
  // is NOT used: in the sandboxed cross-origin frame it is a no-op in
  // Chromium (measured 2026-12-02: scrollY stayed 0 after instant and smooth
  // calls, while scrollTo moved the page) — so the jump never arrived and
  // the quote glowed off-screen.
  function scrollerOf(el) {
    for (var e = el; e && e !== document.body; e = e.parentElement) {
      var o = getComputedStyle(e).overflowY;
      if ((o === 'auto' || o === 'scroll') && e.scrollHeight > e.clientHeight) return e;
    }
    return document.scrollingElement || document.documentElement;
  }
  function scrollTo(scroller, top) {
    top = Math.max(0, top);
    if (typeof scroller.scrollTo === 'function') scroller.scrollTo({ top: top, behavior: 'smooth' });
    else scroller.scrollTop = top;
  }
  // The scroller's window, in viewport coordinates.
  function viewOf(scroller) {
    if (scroller === document.scrollingElement || scroller === document.documentElement) {
      var h = window.innerHeight || 0;
      return { top: 0, bottom: h, height: h };
    }
    var b = scroller.getBoundingClientRect();
    return { top: b.top, bottom: b.top + scroller.clientHeight, height: scroller.clientHeight };
  }
  // `block: 'center'` — the box's middle at the scroller's middle.
  function scrollRectToCenter(el, rect) {
    var scroller = scrollerOf(el);
    var v = viewOf(scroller);
    scrollTo(scroller, scroller.scrollTop + (rect.top - v.top) - (v.height - rect.height) / 2);
    return scroller;
  }
  function inView(rect, scroller) {
    var v = viewOf(scroller);
    // A quote taller than the window counts once its top is at the top.
    return rect.top >= v.top - 1 && (rect.bottom <= v.bottom + 1 || rect.top <= v.top + 1);
  }
  function scrollEl(el) {
    if (el) scrollRectToCenter(el, el.getBoundingClientRect());
  }
  // A quote inside a closed <details> (or a `hidden="until-found"` block)
  // has boxes but no pixels: the lecture pages fold their levels that way
  // ("Tiefe: Nur Überblick"), and a jump there measured and glowed a spot
  // that showed another section (2026-12-02). Open the fold first — the
  // same thing the browser's find-in-page does.
  function reveal(el) {
    for (var e = el; e; e = e.parentElement) {
      if (e.tagName === 'DETAILS' && !e.open) e.open = true;
      if (e.getAttribute && e.getAttribute('hidden') === 'until-found') e.removeAttribute('hidden');
    }
  }
  function scrollRange(range) {
    var c = range.startContainer;
    var el = c.nodeType === 1 ? c : c.parentElement;
    if (!el) return;
    reveal(el);
    scrollRectToCenter(el, rectOf(range));
  }

  var commands = {
    'set-highlights': function (d) {
      current = Array.isArray(d.highlights) ? d.highlights : [];
      paint();
    },
    'scroll-to-anchor': function (d) {
      var range = A.resolveAnchor(document.body, d.anchor);
      if (!range) { post('anchor-not-found', { anchor: d.anchor }); return; }
      scrollRange(range);
      flash(range);
    },
    'jump-to-anchor': function (d) {
      var range = A.resolveAnchor(document.body, d.anchor);
      if (!range) { post('anchor-not-found', { anchor: d.anchor }); return; }
      var seq = ++jumpSeq;
      glowFollow = null;
      // A newer jump takes over while this one is still scrolling.
      var live = function () { return seq === jumpSeq; };
      jumpTo(range, live, function () {
        var id = String(d.id || '');
        glowFollow = { id: id, range: range, until: Date.now() + GLOW_FOLLOW_MS };
        post('anchor-in-view', { id: id, rects: textRects(range) });
      });
    },
    'scroll-to-section': function (d) {
      var h = headings()[d.index];
      if (h) {
        var scroller = scrollerOf(h.el);
        scrollTo(scroller, scroller.scrollTop + h.el.getBoundingClientRect().top - viewOf(scroller).top);
      }
    },
    'clear-selection': function () {
      if (window.getSelection) window.getSelection().removeAllRanges();
      hadSelection = false;
    },
    // Where would the bookmark land at this point (iframe viewport coords)?
    'probe-bookmark': function (d) {
      var x = Number(d.x) || 0, y = Number(d.y) || 0;
      var block = blockAt(x, y);
      var anchor = block ? anchorOfBlock(block) : null;
      if (!block || !anchor) { post('bookmark-probe', { x: x, y: y, anchor: null, rect: null }); return; }
      var r = block.getBoundingClientRect();
      var side = y < (r.top + r.bottom) / 2 ? 'before' : 'after';
      post('bookmark-probe', { x: x, y: y, anchor: { anchor: anchor, side: side }, rect: lineRect(block, side) });
    },
    'set-bookmark': function (d) {
      var a = d.anchor && typeof d.anchor === 'object' ? d.anchor : null;
      bookmark = a && a.anchor ? { anchor: a.anchor, side: a.side === 'before' ? 'before' : 'after' } : null;
      post('bookmark-rect', { rect: bookmark ? bookmarkRect() : null });
    },
    'jump-to-bookmark': function (d) {
      var block = bookmarkBlock();
      if (!block) { post('bookmark-not-found', {}); return; }
      var range = document.createRange();
      range.selectNodeContents(block);
      var seq = ++jumpSeq;
      var live = function () { return seq === jumpSeq; };
      jumpTo(range, live, function () {
        post('bookmark-in-view', { id: String(d.id || ''), rect: lineRect(block, bookmark ? bookmark.side : 'after') });
      });
    },
    hello: function () { announce(); },
  };

  window.addEventListener('message', function (ev) {
    var d = ev.data;
    if (!token || ev.source !== window.parent) return;
    if (parentOrigin && ev.origin !== parentOrigin) return;
    if (!d || typeof d !== 'object' || d.token !== token) return;
    if (Object.prototype.hasOwnProperty.call(commands, d.type)) commands[d.type](d);
  });

  // ---- late DOM changes (MathJax typesets after load) ---------------------
  var repaintTimer = null;
  function watchDom() {
    if (typeof MutationObserver !== 'function') return;
    observer = new MutationObserver(function () {
      if (painting) return;
      // The page grew or moved under the bookmark (MathJax, a fold): say where it is now.
      reportBookmarkRect();
      if (!current.length) return;
      clearTimeout(repaintTimer);
      repaintTimer = setTimeout(paint, 250);
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  // ---- start ---------------------------------------------------------------
  function announce() {
    post('ready', {});
    sendOutline();
    checkSection(true);
  }
  function start() {
    watchDom();
    announce();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
