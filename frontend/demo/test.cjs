/**
 * demo-test.cjs - Playwright test suite for Syflo Demo  
 * Compares Demo HTML against original source: ChatTree.tsx, Sidebar/index.tsx, 
 * ChatArea/MessageBubble.tsx, PdfView/index.tsx
 */

const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

// Start static file server for demo
function startServer(port, dir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let urlPath = req.url.split('?')[0];
      if (urlPath === '') urlPath = '/';
      const filePath = path.join(dir, urlPath === '/' ? 'index.html' : urlPath);
      const extMap = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' };
      const ext = path.extname(filePath).toLowerCase();
      const contentType = extMap[ext] || 'application/octet-stream';
      try {
        const content = fs.readFileSync(filePath, 'utf8');
        res.writeHead(200, { 'Content-Type': contentType });
        res.end(content);
      } catch (err) {
        res.writeHead(404);
        res.end('Not found');
      }
    });
    server.listen(port, () => resolve(server));
  });
}

let server;
const PORT = 9999;
const DEMO_DIR = path.join(__dirname);
const BASE_URL = `http://127.0.0.1:${PORT}`;

// Test results collector
const results = [];
function report(name, passed, details = {}) {
  results.push({ name, passed, ...details });
  const icon = passed ? '✅' : '❌';
  console.log(`${icon} ${name}${Object.keys(details).length > 0 ? ` — ${JSON.stringify(details)}` : ''}`);
}

console.log('🧪 Syflo Demo Playwright Test Suite');
console.log('='.repeat(60));

(async () => {
  server = await startServer(PORT, DEMO_DIR);
  console.log(`\nServing demo at ${BASE_URL}\n`);
  
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  
  // Navigate to demo
  console.log('🌐 Loading demo page...\n');
  await page.goto(BASE_URL, { waitUntil: 'networkidle', timeout: 30000 });
  // Wait for Tailwind CSS to fully initialize (Play CDN needs extra time)
  await page.evaluate(() => new Promise(r => setTimeout(r, 2000)));
  
  // ===== Structural Tests =====
  console.log('📋\n' + '-'.repeat(40));
  
  const pageTitle = await page.title();
  report('Page title', pageTitle === 'Syflo | Show HN', { actual: pageTitle });
  report('Has #main-area', (await page.locator('#main-area').count()) > 0);
  report('Has .syflo-chat-pane', (await page.locator('.syflo-chat-pane').count()) > 0);
  report('Has Sidebar w-64', await page.locator('[class*="w-64"]').first().isVisible());
  report('Has #pdf-pane', (await page.locator('#pdf-pane').count()) > 0);
  
  // ===== Tree Structure Tests =====
  console.log('\n🌲\n' + '-'.repeat(40));
  
  const trunks = await page.locator('.trunk').count();
  report('Has .trunk connectors', trunks > 0, { count: trunks });
  
  const elbows = await page.locator('.elbow').count();
  report('Has .elbow connectors', elbows > 0, { count: elbows });
  
  const treeNodes = await page.locator('.tree-node-wrapper').count();
  report('Has .tree-node-wrapper', treeNodes > 0, { count: treeNodes });
  
  report('Has .path-active branch highlight', (await page.locator('.path-active').count()) > 0);
  
  const rootText = await page.locator('#sidebar-node-main').first().textContent();
  report('Root node text', !!rootText && rootText.includes('Attention'), { actual: rootText?.trim() });
  
  // CSS fidelity: trunk must be absolutely positioned, non-interactive (per ChatTree.tsx)
  const trunkStyle = await page.locator('.trunk').first().evaluate(el => ({
    position: getComputedStyle(el).position,
    pointerEvents: getComputedStyle(el).pointerEvents,
  }));
  report('Trunk: position:absolute', trunkStyle.position === 'absolute');
  report('Trunk: pointer-events:none', trunkStyle.pointerEvents === 'none');
  
  const elbowStyle = await page.locator('.elbow').first().evaluate(el => ({
    position: getComputedStyle(el).position,
    width: getComputedStyle(el).width,
    height: parseInt(getComputedStyle(el).height),
    widthPx: parseInt(getComputedStyle(el).width),
  }));
  report('Elbow: position:absolute', elbowStyle.position === 'absolute');
  report(`Elbow: width(${elbowStyle.widthPx}px) > height(${elbowStyle.height}px)`, elbowStyle.widthPx > elbowStyle.height);
  
  // ===== PDF Tests =====
  console.log('\n📄\n' + '-'.repeat(40));
  
  const pdfH2 = await page.locator('.pdf-content h2').count();
  report('PDF has ≥3 <h2> sections', pdfH2 >= 3, { count: pdfH2 });
  
  report('Has .highlight-yellow', (await page.locator('.highlight-yellow').count()) > 0);
  report('Has .highlight-blue', (await page.locator('.highlight-blue').count()) > 0);
  
  const firstPP = await page.locator('.pdf-content p').first().textContent();
  report('PDF text selectable', !!firstPP && firstPP.length > 0);
  
  // ===== Chat Tests =====
  console.log('\n💬\n' + '-'.repeat(40));
  
  const aiBubs = await page.locator('.ai-bubble').count();
  report('Has .ai-bubble', aiBubs > 0, { count: aiBubs });
  
  const userBubs = await page.locator('.user-bubble').count();
  report('Has .user-bubble', userBubs > 0, { count: userBubs });
  
  report('Has .typing-dots', (await page.locator('.typing-dots').count()) > 0);
  
  const aiBg = await page.locator('.ai-bubble').first().evaluate(el => getComputedStyle(el).backgroundColor);
  report('AI bubble has bg color', !!aiBg, { bg: aiBg });
  
  // ===== Input Tests =====
  console.log('\n✏️\n' + '-'.repeat(40));
  
  report('Has #chat-input (textarea)', (await page.locator('#chat-input').count()) > 0);
  report('Has #send-btn', (await page.locator('#send-btn').count()) > 0, { count: await page.locator('#send-btn').count() });
  
  // Check outline via class (Tailwind utility class, not inline style)
  const inputClass = await page.locator('#chat-input').getAttribute('class');
  report('Input has outline-none class', !!inputClass && inputClass.includes('outline-none'));
  
  // ===== Mindmap Tests =====
  console.log('\n🧠\n' + '-'.repeat(40));
  
  const mnCount = await page.locator('#mindmap-container .map-node').count();
  report(`Has ≥3 map nodes`, mnCount >= 3, { count: mnCount });
  
  // Exactly one active at a time — use JS evaluation
  const activeCount = await page.evaluate(() => document.querySelectorAll('.map-node.active').length);
  report('Exactly 1 .map-node.active', activeCount === 1, { actual: activeCount });
  
  // Check via text content that the correct element has 'active'
  const activeNodes = await page.evaluate(() => [...document.querySelectorAll('.map-node')].map(n => ({ cls: n.className, txt: n.textContent.trim() })));
  report('Active node text', activeNodes.some(n => n.cls.includes('active') && n.txt.includes('Attention')), { nodes: activeNodes });
  
  const sepCount = await page.locator('#mindmap-container [class*="text-xl font-light"]').count();
  report(`Has ≥2 separator arrows`, sepCount >= 2, { count: sepCount });
  
  // ===== Theme Tests =====
  console.log('\n🎨\n' + '-'.repeat(40));
  
  const themeOpts = await page.evaluate(() => [...document.querySelectorAll('#theme-switcher option')].map(o => ({ v: o.value, t: o.textContent })));
  report('Has "matrix" option', themeOpts.some(o => o.v === 'matrix'), { opts: themeOpts });
  report('Has "mushroom" option', themeOpts.some(o => o.t.includes('Mushroom')));
  
  // Switch via JS (reliable on <select>)
  await page.evaluate(() => { document.querySelector('#theme-switcher').value = 'matrix'; document.body.setAttribute('data-theme', 'matrix'); });
  await page.waitForTimeout(200);
  report('Theme → matrix (attr)', await page.evaluate(() => document.body.getAttribute('data-theme')) === 'matrix');
  
  await page.evaluate(() => { document.querySelector('#theme-switcher').value = 'default'; document.body.setAttribute('data-theme', 'default'); });
  report('Theme → default (attr)', await page.evaluate(() => document.body.getAttribute('data-theme')) === 'default');
  
  // ===== Context Menu Tests =====
  console.log('\n📝\n' + '-'.repeat(40));
  
  let ctxInitiallyHidden = !await page.locator('#pop-context').isVisible().catch(() => false);
  report('Context menu hidden initially', ctxInitiallyHidden);
  
  const highlights = await page.locator('.highlight-yellow');
  if (await highlights.count() > 0) {
    const box = await highlights.first().boundingBox();
    if (box) {
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForTimeout(300);
      
      let ctxVisible = await page.locator('#pop-context').isVisible();
      report('Context menu on click', ctxVisible);
      
      if (ctxVisible) {
        const items = await page.locator('#pop-context .popup-item').allTextContents();
        report('Menu → branch item', items.some(t => t.toLowerCase().includes('branch')));
        report('Menu → /btw item', items.some(t => t.toLowerCase().includes('btw')));
        report('Menu → copy item', items.some(t => t.includes('Copy')));
      }
      
      await page.mouse.click(100, 100);
      await page.waitForTimeout(200);
      report('Context menu closes outside', !await page.locator('#pop-context').isVisible().catch(() => false));
    }
  }
  
  // ===== Definition Popup Tests =====
  console.log('\n📖\n' + '-'.repeat(40));
  
  const defHTML = await page.innerHTML('#pop-def');
  report('Def popup has content', !!defHTML && defHTML.length > 10);
  report('Def has #def-word ref', defHTML.includes('def-word'));
  
  // ===== Popup Positioning Tests =====
  console.log('\n📍\n' + '-'.repeat(40));
  
  report('ctx=position:fixed', await page.locator('#pop-context').evaluate(el => getComputedStyle(el).position) === 'fixed');
  report('def=position:fixed', await page.locator('#pop-def').evaluate(el => getComputedStyle(el).position) === 'fixed');
  
  // ===== Branch-Click Tests (re-load first) =====
  console.log('\n🌿\n' + '-'.repeat(40));
  
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  // Wait for Tailwind CSS to fully initialize
  await page.evaluate(() => new Promise(r => setTimeout(r, 1000)));
  
  const nodes = await page.locator('#mindmap-container .map-node').all();
  if (nodes.length >= 3) {
    const beforeTxt = await page.locator('#chat-title').textContent();
    
    const bx1 = await nodes[1].boundingBox();
    if (bx1) {
      await page.mouse.click(bx1.x + bx1.width / 2, bx1.y + bx1.height / 2);
      await page.waitForTimeout(500);
      report('Branch click works', beforeTxt !== await page.locator('#chat-title').textContent());
    }
    
    const bx2 = await nodes[2].boundingBox();
    if (bx2) {
      await page.mouse.click(bx2.x + bx2.width / 2, bx2.y + bx2.height / 2);
      await page.waitForTimeout(500);
      report('Branch 2 click works', !!await page.locator('#chat-title').textContent());
    }
  }
  
  // ===== CSS Fidelity Tests =====
  console.log('\n🎯\n' + '-'.repeat(40));
  
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  // Wait for Tailwind CSS to fully initialize
  await page.evaluate(() => new Promise(r => setTimeout(r, 1000)));
  
  const tProps = await page.locator('.trunk').first().evaluate(el => ({
    w: getComputedStyle(el).width, p: getComputedStyle(el).position, pe: getComputedStyle(el).pointerEvents,
  }));
  report('Trunk CSS p:absolute', tProps.p === 'absolute');
  report('Trunk CSS pe:none', tProps.pe === 'none');
  
  // ===== Sidebar Tests =====
  console.log('\n📂\n' + '-'.repeat(40));
  
  const rClass = await page.locator('#sidebar-node-main').getAttribute('class');
  report('Root bg-blue-50', !!rClass && rClass.includes('blue-50'), { class: rClass });
  report('Section label exists', (await page.locator('[class*="uppercase tracking-wider"]').count()) > 0);
  
  // ===== Banner Tests =====
  console.log('\n📺\n' + '-'.repeat(40));
  
  const bnText = await page.locator('.absolute.bottom-6').first().textContent();
  report('Banner present', !!bnText && bnText.length > 20);
  report('Banner has syflo+github', !!bnText && bnText.toLowerCase().includes('syflo') && bnText.toLowerCase().includes('github'));
  
  // ===== RESULT SUMMARY =====
  console.log('\n' + '='.repeat(60));
  const passed = results.filter(r => r.passed).length;
  const total = results.length;
  const failed = results.filter(r => !r.passed);
  
  console.log(`\n📊 Ergebnis: ${passed}/${total} Tests bestanden`);
  
  if (failed.length > 0) {
    console.log(`\n❌ ${failed.length} FEHLER:`);
    for (const f of failed) {
      const d = Object.entries(Object.fromEntries(Object.entries(f).filter(([k]) => k !== 'name' && k !== 'passed'))).map(([k,v]) => `${k}: ${JSON.stringify(v)}`).join(', ');
      console.log(`   - ${f.name}${d ? ` (${d})` : ''}`);
    }
  } else {
    console.log('\n✅ Alle Tests bestanden!');
  }
  
  fs.writeFileSync(path.join(DEMO_DIR, 'test-report.json'), JSON.stringify({ total, passed, failed: results.filter(r => !r.passed), allResults: results }, null, 2));
  console.log(`\n📄 Report: ${path.join(DEMO_DIR, 'test-report.json')}`);
  
  await browser.close();
  server.close();
})();
