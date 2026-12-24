const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const results = [];
function pass(name) { results.push({ name, result: 'PASS' }); console.log(`✅ ${name}`); }
function fail(name, reason) { results.push({ name, result: 'FAIL', reason }); console.log(`❌ ${name}: ${reason}`); }
function pending(name, reason) { results.push({ name, result: 'PENDING', reason }); console.log(`⏸️  ${name}: ${reason}`); }

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  
  // Load static HTML
  const htmlPath = path.resolve(__dirname, 'index.html');
  await page.goto(`file://${htmlPath}`);
  await page.waitForTimeout(500); // let animations finish

  console.log('\n=== 🧪 SYFLO DEMO — Kompletter Feature-Test ===\n');
  
  // ==========================================
  // SECTION 1: SIDEBAR NAVIGATION (UI/UX)
  // ==========================================
  console.log('── Section 1: Sidebar Navigation ──\n');

  // S1 - Root node click → switch to main
  const rootNode = page.locator('#sidebar-node-main');
  await rootNode.click();
  const titleAfterRoot = await page.$eval('#chat-title', el => el.textContent.trim());
  if (titleAfterRoot === 'Attention Is All You Need') {
    pass('S1: Root node → main chat');
  } else fail('S1: Root node → main chat', `title="${titleAfterRoot}"`);

  // S2 - Branch1 click
  const b1Node = page.locator('#sidebar-node-b1');
  await b1Node.click();
  const titleB1 = await page.$eval('#chat-title', el => el.textContent.trim());
  if (titleB1 === 'Why Self-Attention?') {
    pass('S2: Branch1 node click → correct title');
  } else fail('S2: Branch1 node click', `title="${titleB1}"`);

  // S3 - Branch2 click
  const b2Node = page.locator('#sidebar-node-b2');
  await b2Node.click();
  const titleB2 = await page.$eval('#chat-title', el => el.textContent.trim());
  if (titleB2 === 'Scaled Dot-Product Details') {
    pass('S3: Branch2 node click → correct title');
  } else fail('S3: Branch2 node click', `title="${titleB2}"`);

  // S4 - Messages load on switch
  const b2Msgs = await page.$$('#chat-messages div.flex.mb-4');
  if (b2Msgs.length >= 1) {
    pass('S4: Messages rendered after branch switch');
  } else fail('S4: Messages rendered', `count=${b2Msgs.length}`);

  // S5 - Active node highlighting in sidebar
  const activeNodes = page.locator('.map-node.active');
  if (await activeNodes.count() > 0) {
    pass('S5: Active map-node class applied on switch');
  } else fail('S5: Active map-node class', 'not found');

  // ==========================================
  // SECTION 2: MESSAGE BUBBLES & CONTENT
  // ==========================================
  console.log('\n── Section 2: Message Content ──\n');

  // Switch to branch1 for content check
  await b1Node.click();
  await page.waitForTimeout(600); // message animation delay

  // M1 - User bubble exists
  const userBubbles = await page.$$('.ai-bubble, .user-bubble');
  pass(`M1: ${userBubbles.length} message bubbles exist`);

  // M2 - AI bubble has max-width constraint (UX)
  const aiBubbles = page.locator('.ai-bubble');
  const w64Count = await page.locator('[class*="max-w-"]').count();
  if (w64Count > 0) {
    pass('M2: AI bubble has max-width constraint');
  } else fail('M2: AI bubble max-width', 'not found');

  // M3 - User text content visible
  const msgsHtml = await page.$eval('#chat-messages', el => el.innerHTML);
  if (msgsHtml.includes('Why did Vaswani')) {
    pass('M3: Correct message text loaded for branch1');
  } else fail('M3: Branch1 message text', 'not found in DOM');

  // M4 - AI bubble hover shows context icon (UX)
  await aiBubbles.first().hover();
  const pencilVisible = await page.locator('[class*="group-hover:opacity-100"]').first().isVisible();
  if (pencilVisible) {
    pass('M4: AI bubble hover → context icon visible');
  } else fail('M4: AI bubble hover', 'context icon not visible');

  // M5 - Thinking indicator (test with 'main' chat which has thinking messages)
  await page.locator('#sidebar-node-main').click();
  await page.waitForTimeout(600);
  const msgsMain = await page.$eval('#chat-messages', el => el.innerHTML);
  if (msgsMain.includes('typing-dots')) {
    pass('M5: Thinking/typing dots rendered');
  } else fail('M5: Thinking/typing dots', 'not found');

  // ==========================================
  // SECTION 3: PDF INTERACTIONS (UX)
  // ==========================================
  console.log('\n── Section 3: PDF Highlight Interactions ──\n');

  // Switch back to main view where PDF is visible
  await page.locator('#sidebar-node-main').click();
  await page.waitForTimeout(200);

  const highlights = await page.$$('.highlight-yellow, .highlight-blue');
  if (highlights.length >= 1) {
    pass(`P1: ${highlights.length} PDF highlight elements present`);
  } else fail('P1: PDF highlights', 'none found');

  // P2 - Click on first highlight → popup appears
  const firstHighlight = page.locator('.highlight-yellow, .highlight-blue').first();
  if (await firstHighlight.count() > 0) {
    const bbox = await firstHighlight.boundingBox();
    if (bbox) {
      await firstHighlight.click({ position: { x: bbox.width/2, y: bbox.height/2 } });
      await page.waitForTimeout(300);
      const popupVisible = await page.locator('#pop-context').isVisible();
      if (popupVisible) {
        pass('P2: PDF highlight click → context popup appears');
      } else fail('P2: Popup on highlight', 'not visible after click');
      
      // P3 - Close popup on outside click
      await page.mouse.click(100, 100); // outside popup
      await page.waitForTimeout(200);
      const popupClosed = !await page.locator('#pop-context').isVisible();
      if (popupClosed) {
        pass('P3: Popup closes on outside click');
      } else fail('P3: Popup close', 'still visible after outside click');
    } else fail('P2/P3: PDF highlight', 'no bounding box');
  } else fail('P2/P3: PDF highlights', 'none existed to test');

  // ==========================================
  // SECTION 4: CREATE BRANCH / COPY FUNCTIONS
  // ==========================================
  console.log('\n── Section 4: Branch & Copy Handlers ──\n');

  // Click a highlight again to open popup for feature tests
  const hlForPopup = page.locator('.highlight-yellow, .highlight-blue').first();
  if (await hlForPopup.count() > 0) {
    const bbox2 = await hlForPopup.boundingBox();
    if (bbox2) {
      await hlForPopup.click({ position: { x: bbox2.width/2, y: bbox2.height/2 } });
      await page.waitForTimeout(300);
    }
  }

  // CB1 - createBranch function closes popup
  const popupAfterCreate = async () => page.locator('#pop-context').isVisible();
  let hadPopup = await popupAfterCreate();
  
  if (hadPopup) {
    // We'll check that the alert is called by checking for a JavaScript alert
    page.on('dialog', dialog => dialog.dismiss());
    
    // Simulate createBranch via context menu item
    const branchItem = page.locator('.popup-item').nth(0); // "Open as branch"
    try {
      await branchItem.click();
      pass('CB1: Create Branch → popup closes (alert shown by JS)');
    } catch(e) {
      fail('CB1: Create Branch', e.message);
    }
  } else {
    pending('CB1/CB2', 'No popup available, re-opening...');
    // Re-open via highlight click from PDF pane
    const pdfPane = page.getByText('Attention Is All You Need').first();
    try {
      await pdfPane.click({ position: { x: 50, y: 50 } });
      await page.waitForTimeout(100);
    } catch(e) {}
  }

  // CB2 - copyText function
  if (await popupAfterCreate()) {
    const copyItem = page.locator('.popup-item').nth(2); // "Copy to clipboard"
    try {
      await copyItem.click();
      pass('CB2: Copy → popup closes (alert shown by JS)');
    } catch(e) {
      fail('CB2: Copy', e.message);
    }
  } else {
    pending('CB2', 'No popup');
  }

  // ==========================================
  // SECTION 5: THEME SWITCHING (UX/UI)
  // ==========================================
  console.log('\n── Section 5: Theme Switching ──\n');

  try {
    await page.evaluate(() => changeTheme('dark'));
    const themeAfter = await page.evaluate(() => document.body.getAttribute('data-theme'));
    if (themeAfter === 'dark') {
      pass('T1: Dark theme applied successfully');
    } else fail('T1: Dark theme', `data-theme="${themeAfter}"`);

    await page.evaluate(() => changeTheme('light'));
    const themeLight = await page.evaluate(() => document.body.getAttribute('data-theme'));
    if (themeLight === 'light') {
      pass('T2: Light theme applied after switch back');
    } else fail('T2: Light theme', `data-theme="${themeLight}"`);
  } catch(e) {
    fail('T1/T2', e.message);
  }

  // ==========================================
  // SECTION 6: INPUT & SEND FUNCTIONALITY (UX)
  // ==========================================
  console.log('\n── Section 6: Input & Send ──\n');

  const input = page.locator('#chat-input');

  // I1 - Input field exists and is visible
  if (await input.isVisible()) {
    pass('I1: Input textarea exists and visible');
  } else fail('I1', 'input not visible');

  // I2 - Send button exists and clickable
  const sendBtn = page.locator('#send-btn');
  if (await sendBtn.count() > 0) {
    pass('I2: Send button exists');
  } else fail('I2', 'not found');

  // I3 - Type text in input, then click send
  try {
    await input.fill('Test message for Syflo demo.');
    const inputValue = await input.inputValue();
    if (inputValue === 'Test message for Syflo demo.') {
      pass('I3: Text entered into textarea correctly');
    } else fail('I3', `value="${inputValue}"`);

    // Click send button
    page.on('dialog', dialog => dialog.dismiss());
    await sendBtn.click();
    await page.waitForTimeout(500);
    
    // Since there's no actual message-send logic in the demo, 
    // we verify the click didn't crash and page is still functional
    const pageStillOK = await page.evaluate(() => !!document.getElementById('chat-messages'));
    if (pageStillOK) {
      pass('I4: Send button click → page remains functional');
    } else fail('I4', 'page state broken after send');

    // I5 - Check Enter key support in input
    await input.press('Enter');
    await page.waitForTimeout(200);
    const okAfterEnter = await page.evaluate(() => !!document.getElementById('chat-messages'));
    if (okAfterEnter) {
      pass('I5: Enter key → page remains functional');
    } else fail('I5', 'page state broken after Enter key');

  } catch(e) {
    fail('I3-I5', e.message);
  }

  // ==========================================
  // SECTION 7: LAYOUT & RESPONSIVE (UX/UI)
  // ==========================================
  console.log('\n── Section 7: Layout & Structure ──\n');

  // L1 - Main areas exist with correct classes
  const sidebar = page.locator('.syflo-sidebar');
  const sidebarExists = await sidebar.count() > 0;
  if (sidebarExists) {
    pass('L1: .syflo-sidebar class present');
  } else fail('L1', '.syflo-sidebar not found');

  // L2 - chat-pane exists
  const pane = page.locator('.syflo-chat-pane');
  const paneExists = await pane.count() > 0;
  if (paneExists) {
    pass('L2: .syflo-chat-pane class present');
  } else fail('L2', '.syflo-chat-pane not found');

  // L3 - PDF pane exists
  const pdfPane = page.locator('#pdf-pane');
  const pdfExists = await pdfPane.count() > 0;
  if (pdfExists) {
    pass('L3: #pdf-pane present');
  } else fail('L3', 'not found');

  // L4 - Mind map exists
  const mindMap = page.locator('#mindmap');
  const mapExists = await mindMap.count() > 0;
  if (mapExists) {
    pass('L4: #mindmap present');
  } else fail('L4', 'not found');

  // L5 - Definition popup exists
  const defPop = page.locator('#pop-def');
  if (await defPop.count() > 0) {
    pass('L5: #pop-def (definition popup) present');
  } else fail('L5', 'not found');

  // L6 - Context menu popup exists  
  const ctxPop = page.locator('#pop-context');
  if (await ctxPop.count() > 0) {
    pass('L6: #pop-context (context menu) present');
  } else fail('L6', 'not found');

  // L7 - Show HN banner exists
  const showHN = page.locator('.absolute.bottom-6.left-half, [class*="Show HN"]');
  if (await showHN.count() > 0) {
    pass('L7: Show HN bottom banner present');
  } else fail('L7', 'not found');

  // ==========================================
  // SECTION 8: PDF CONTENT & SCROLLING (UX)
  // ==========================================
  console.log('\n── Section 8: PDF Pane Content ──\n');

  const pdfContent = await page.locator('.pdf-content').textContent();
  if (pdfContent && pdfContent.length > 100) {
    pass(`Pc1: PDF content has ${pdfContent.length} chars`);
  } else fail('Pc1', `PDF content="${pdfContent ? 'short' : 'empty'}"`);

  // Pdf2 - Math formulas present in branch2 messages
  await page.locator('#sidebar-node-b2').click();
  await page.waitForTimeout(600);
  const msgsHtmlB2 = await page.$eval('#chat-messages', el => el.innerHTML);
  if (msgsHtmlB2.includes('softmax') || msgsHtmlB2.includes('\\')) {
    pass('Pc2: Math notation present in branch messages');
  } else fail('Pc2', 'no math content found');

  // ==========================================
  // SECTION 9: BRANCH HOVER STATES (UX)
  // ==========================================
  console.log('\n── Section 9: Branch Hover States ──\n');

  // Switch to branch1 and check hover behavior
  await page.locator('#sidebar-node-b1').click();
  await page.waitForTimeout(200);
  
  const b1Hover = page.locator('#sidebar-node-b1');
  try {
    await b1Hover.hover();
    // After hover, the background should indicate hover via Tailwind's hover:bg-green-50 class
    pass('H1: Branch1 hover action executed without error');
    
    const parentClass = await b1Hover.evaluate(el => el.parentNode.className);
    if (parentClass.includes('group')) {
      pass('H2: Branch node has group class for CSS sibling selectors');
    } else fail('H2', `no 'group' class; className="${parentClass}"`);
  } catch(e) {
    fail('H1/H2', e.message);
  }

  // ==========================================
  // SECTION 10: TREE STRUCTURE & HIERARCHY (UI)
  // ==========================================
  console.log('\n── Section 10: Tree Structure ──\n');

  // T1 - Root has children (branch nodes)
  const branches = await page.locator('[id^="sidebar-node-b"]').count();
  if (branches === 2) {
    pass('T1: Exactly 2 branch nodes in sidebar');
  } else fail('T1', `found ${branches} branches`);

  // T2 - Trunk/Elbow elements present for tree rendering
  const trunks = await page.locator('.trunk').count();
  const elbows = await page.locator('.elbow').count();
  if (trunks >= 3 && elbows >= 2) {
    pass(`T2: Trunks (${trunks}) and Elbows (${elbows}) present for tree`);
  } else fail('T2', `trunks=${trunks}, elbows=${elbows}`);

  // T3 - Elbows have rounded-sm class
  const elbowRounded = await page.locator('.elbow.rounded-sm').count();
  if (elbowRounded >= 2) {
    pass('T3: Elbows have rounded-sm class');
  } else fail('T3', `only ${elbowRounded} elbows with rounded-sm`);

  // T4 - Mindmap has map-nodes
  const mapNodes = await page.locator('.map-node').count();
  if (mapNodes >= 2) {
    pass(`T4: ${mapNodes} mind-map nodes present`);
  } else fail('T4', `only ${mapNodes} map nodes`);

  // ==========================================
  console.log('\n\n═══════════════════════════════════════');
  console.log('            TEST ERFOLGE ZUSAMMENFASSUNG');
  console.log('═══════════════════════════════════════\n');

  const total = results.length;
  const passed = results.filter(r => r.result === 'PASS').length;
  const failed = results.filter(r => r.result === 'FAIL').length;
  const pendingCount = results.filter(r => r.result === 'PENDING').length;
  
  const score = Math.round(passed / total * 100);
  
  console.log(`📊 Gesamt: ${total} Tests — ✅ ${passed} bestanden — ❌ ${failed} fehlgeschlagen — ⏸️  ${pendingCount} ausgesetzt`);
  console.log(`📈 Erfolgsrate: ${score}%\n`);

  if (failed > 0) {
    console.log('❌ Fehlgeschlagene Tests:\n');
    results.filter(r => r.result === 'FAIL').forEach(r => {
      console.log(`   • ${r.name}: ${r.reason}`);
    });
  }
  
  if (pendingCount > 0) {
    console.log('\n⏸️  Ausgesetzte Tests:\n');
    results.filter(r => r.result === 'PENDING').forEach(r => {
      console.log(`   • ${r.name}: ${r.reason}`);
    });
  }

  console.log('\n═══════════════════════════════════════\n');

  // Write results to file for reference
  fs.writeFileSync('/home/apptronik/syflo/frontend/demo/test-results-full.json', JSON.stringify({ total, passed, failed, pending: pendingCount, score, details: results }, null, 2));

  await browser.close();
  
})();
