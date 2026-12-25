/* End-to-end test: loads the unpacked extension into Chrome via Puppeteer,
   drives a fixture page, opens the inspector window and exercises every module.
   Usage: node tests/e2e.js  (needs puppeteer-core: set PUPPETEER_PATH to its node_modules dir) */
const path = require('node:path');
const fs = require('node:fs');
const { start } = require('./fixture-server');

const EXT_DIR = path.resolve(__dirname, '..');
const puppeteerPath = process.env.PUPPETEER_PATH || path.join(__dirname, '..', 'node_modules', 'puppeteer-core');
const puppeteer = require(puppeteerPath);
/* Branded Google Chrome >= 137 ignores --load-extension; point CHROME_PATH at Chrome for Testing or Chromium. */
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const HEADLESS = process.env.HEADFUL ? false : 'new';

const results = [];
let failures = 0;
function check(name, cond, detail) {
  results.push({ name, ok: !!cond, detail });
  if (!cond) failures++;
  console.log(`${cond ? '  ✔' : '  ✘'} ${name}${!cond && detail ? ' — ' + detail : ''}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, timeout = 15000, every = 150) {
  const t0 = Date.now();
  let last;
  while (Date.now() - t0 < timeout) { try { last = await fn(); if (last) return last; } catch (_) {} await sleep(every); }
  return last;
}

(async () => {
  const { server, port } = await start(0);
  const base = `http://127.0.0.1:${port}`;
  const userDataDir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'tdm-e2e-'));
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: HEADLESS, userDataDir,
    args: [`--disable-extensions-except=${EXT_DIR}`, `--load-extension=${EXT_DIR}`, '--no-first-run', '--no-default-browser-check', '--window-size=1500,950'],
    defaultViewport: null,
  });
  const errors = [];
  try {
    const swTarget = await browser.waitForTarget((t) => t.type() === 'service_worker' && t.url().includes('background.js'), { timeout: 20000 });
    const extId = new URL(swTarget.url()).host;
    const worker = await swTarget.worker();
    check('service worker started', !!worker, swTarget.url());

    /* 1. Fixture page produces traffic */
    const page = await browser.newPage();
    page.on('pageerror', (e) => errors.push('fixture pageerror: ' + e.message));
    await page.goto(base + '/', { waitUntil: 'load' });
    await waitFor(() => page.evaluate(() => window.__fixtureDone === true), 20000);
    check('fixture page finished its requests', await page.evaluate(() => window.__fixtureDone === true));
    const tabId = await worker.evaluate(async (u) => { const tabs = await chrome.tabs.query({ url: u + '/*' }); return tabs[0]?.id ?? null; }, base);
    check('fixture tab id resolved', tabId != null, String(tabId));
    /* background.js is bundled as an IIFE, so read the real persisted IndexedDB store */
    const swState = (id) => worker.evaluate((tid) => new Promise((res) => {
      const r = indexedDB.open('tdm_inspector');
      r.onsuccess = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains('requests')) { db.close(); return res({ requests: [], seq: 0 }); }
        const tx = db.transaction('requests', 'readonly');
        const idx = tx.objectStore('requests').index('tabId');
        const g = idx.getAll(IDBKeyRange.only(tid));
        g.onsuccess = () => {
          const requests = (g.result || []).map((row) => row.rec).filter(Boolean);
          const seq = requests.reduce((m, rec) => Math.max(m, rec._seq || 0), 0);
          db.close();
          res({ requests, seq });
        };
        g.onerror = () => { db.close(); res({ requests: [], seq: 0 }); };
      };
      r.onerror = () => res({ requests: [], seq: 0 });
    }), id);
    const captured = await waitFor(async () => { const n = (await swState(tabId)).requests.length; return n >= 10 ? n : null; }, 15000);
    check('service worker captured >= 10 records', captured >= 10, 'captured=' + captured);
    await sleep(800); /* let response bodies / timing land */
    const sw = await swState(tabId);
    const api = sw.requests.filter((r) => r.type === 'fetch' || r.type === 'xhr');
    check('captured fetch + xhr records', api.some((r) => r.type === 'fetch') && api.some((r) => r.type === 'xhr'));
    check('redirect tracked (redirected flag)', api.some((r) => r.url.includes('/api/redirect') && r.redirected === true));
    check('initiator captured', api.some((r) => r.initiator && r.initiator.file));
    check('resource timing attached', api.some((r) => r.timing && typeof r.timing.ttfb === 'number'));
    check('500 body captured', api.some((r) => r.url.includes('/api/boom') && r.statusCode === 500 && r.responseBody && r.responseBody.error === 'boom'));
    const idb = await waitFor(() => worker.evaluate(() => new Promise((res) => { const r = indexedDB.open('tdm_inspector'); r.onsuccess = () => { const db = r.result; const tx = db.transaction('requests', 'readonly'); const c = tx.objectStore('requests').count(); c.onsuccess = () => res(c.result >= 10 ? c.result : null); }; r.onerror = () => res(null); })), 8000);
    check('records persisted to IndexedDB', idb >= 10, 'idb=' + idb);

    /* 2. Inspector window (skip the first-run tour so it does not cover the UI) */
    await worker.evaluate(() => new Promise((res) => chrome.storage.local.set({ tdm_settings: { onboardingDone: true } }, res)));
    const popup = await browser.newPage();
    const viaPopup = (msg) => popup.evaluate((m) => new Promise((res) => chrome.runtime.sendMessage(m, (r) => res(r || null))), msg);
    popup.on('pageerror', (e) => errors.push('inspector pageerror: ' + e.message));
    popup.on('console', (m) => { if (m.type() === 'error' && !/favicon|net::ERR|chrome-extension:\/\/invalid|Failed to load resource/i.test(m.text())) errors.push('inspector console.error: ' + m.text()); });
    await popup.goto(`chrome-extension://${extId}/popup.html?tabId=${tabId}`, { waitUntil: 'load' });
    await waitFor(() => popup.$$eval('.request-item', (els) => els.length >= 5), 15000);
    const items = await popup.$$eval('.request-item', (els) => els.length);
    check('request list rendered', items >= 5, 'items=' + items);
    const seqNow = (await swState(tabId)).seq;
    check('incremental sync returns unchanged for current seq', (await viaPopup({ action: 'getAPIs', tabId, sinceSeq: seqNow }))?.unchanged === true);
    check('incremental sync returns delta for older seq', (await viaPopup({ action: 'getAPIs', tabId, sinceSeq: 1 }))?.delta === true);
    check('status bar shows tab host', await popup.$eval('#sbTab', (e) => e.textContent.includes('127.0.0.1')));
    /* visibility of class-toggled elements (export menu, alert banner, chips) */
    const visible = (sel) => popup.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return getComputedStyle(e).display !== 'none' && r.width > 0 && r.height > 0; });
    check('export menu is hidden until clicked', !(await visible('#exportDropdownMenu')));
    await popup.click('#exportDropdownBtn'); await sleep(100);
    check('export menu opens on click', await visible('#exportDropdownMenu'));
    await popup.click('#countBadge'); await sleep(100);
    check('export menu closes on outside click', !(await visible('#exportDropdownMenu')));
    check('alert banner hidden by default', !(await visible('#alertBanner')));
    check('PAUSED chip hidden while capturing', !(await visible('#pausedChip')));
    await popup.evaluate(() => window.TDM.fireAlertBanner('test alert', 'high')); await sleep(50);
    check('alert banner shows when an alert fires', await visible('#alertBanner'));
    await popup.click('#alertBannerClose'); await sleep(50);
    check('alert banner × dismisses it', !(await visible('#alertBanner')));
    check('stats bar shows percentiles', await popup.$eval('#statsBar', (e) => /P95/.test(e.textContent)));

    /* detail tabs */
    await popup.evaluate(() => { const it = [...document.querySelectorAll('.request-item')].find((x) => x.textContent.includes('/api/users/1')); it.click(); });
    await sleep(200);
    check('detail view opens', await popup.$eval('#detailView', (e) => !e.classList.contains('hidden')));
    for (const tab of ['response', 'timing', 'security', 'snippets', 'jwt', 'types', 'waterfall', 'runner', 'request']) {
      await popup.click(`.tab[data-tab="${tab}"]`);
      await sleep(120);
      const len = await popup.$eval('#tabPanels', (e) => e.innerHTML.length);
      check(`tab "${tab}" renders`, len > 50, 'len=' + len);
    }
    await popup.click('.tab[data-tab="response"]');
    await popup.click('.subview-btn[data-subview="tree"]');
    await sleep(100);
    await popup.type('#jsonPathInput', '$.tags[*]');
    await sleep(300);
    check('JSONPath explorer returns results', await popup.$eval('#tabPanels', (e) => /2 results/.test(e.textContent)));
    await popup.type('#panelFindInput', 'email');
    await sleep(300);
    check('find-in-panel highlights matches', await popup.$$eval('mark.find-hit', (m) => m.length > 0));
    await popup.click('#maskToggleBtn');
    await sleep(150);
    check('masking hides email in detail', await popup.$eval('#tabPanels', (e) => !/user@example\.com/.test(e.textContent)));
    await popup.click('#maskToggleBtn');

    /* multi-select + bulk bar */
    const clickBoxes = (n) => popup.evaluate((count) => { for (let i = 0; i < count; i++) document.querySelectorAll('.sel-box')[i]?.click(); }, n);
    await clickBoxes(2);
    await sleep(100);
    check('bulk bar appears with 2 selected', await popup.$eval('#bulkCount', (e) => e.textContent.startsWith('2')));
    await popup.click('#bulkCompareBtn');
    await sleep(150);
    check('diff modal opens from bulk bar', await popup.$eval('#diffModal', (e) => !e.classList.contains('hidden')));
    await popup.$eval('#diffCloseBtn', (b) => b.click());

    /* filters */
    const totalNow = await popup.$$eval('.request-item', (els) => els.length);
    await popup.click('.chip[data-filter="err"]');
    await sleep(150);
    const errItems = await popup.$$eval('.request-item', (els) => els.length);
    check('error chip filters list', errItems >= 2 && errItems < totalNow, `errItems=${errItems} total=${totalNow}`);
    await popup.click('.chip[data-filter="all"]');
    await popup.click('.chip[data-toggle="redirect"]');
    await sleep(150);
    check('redirect toggle chip filters to redirected request', await popup.$$eval('.request-item', (els) => els.length >= 1 && els.every((e) => e.textContent.includes('redirect'))), await popup.$$eval('.request-item', (els) => els.length + ': ' + els.map((e) => e.textContent.slice(0, 50)).join(' | ')));
    await popup.click('.chip[data-toggle="redirect"]');

    /* virtual scrolling with a large import */
    await popup.evaluate(() => { const reqs = []; for (let i = 0; i < 600; i++) reqs.push({ id: 'bulk_' + i, type: 'fetch', method: 'GET', url: 'https://bulk.example.com/items/' + i, requestHeaders: {}, requestBody: null, timestamp: Date.now() - i * 10, statusCode: 200, statusText: 'OK', responseTime: 10 + (i % 50), responseHeaders: { 'content-type': 'application/json' }, responseBody: { i }, error: null }); return window.TDM.importRequests(reqs); });
    await waitFor(() => popup.$eval('#countBadge', (e) => Number(e.textContent) >= 600), 10000);
    const domRows = await popup.$$eval('.request-item', (els) => els.length);
    const spacers = await popup.$$eval('.v-spacer', (els) => els.length);
    check('virtual scrolling keeps DOM small for 600+ rows', domRows < 80 && spacers === 2, `rows=${domRows} spacers=${spacers}`);
    await popup.evaluate(() => { const l = document.getElementById('requestsList'); l.scrollTop = 12000; });
    await sleep(200);
    check('virtual scroll repaints further rows', await popup.$$eval('.request-item', (els) => els.some((e) => /items\/[1-5]\d\d/.test(e.textContent))), await popup.$$eval('.request-item', (els) => els.slice(0, 3).map((e) => e.textContent.slice(0, 40)).join(' | ')));
    await popup.evaluate(() => { document.getElementById('requestsList').scrollTop = 0; });
    await popup.type('#searchBox', '127.0.0.1');
    await sleep(400);

    /* 3. Modules */
    const switchTo = async (id) => { await popup.click(`.nav-item[data-module="${id}"]`); await sleep(400); const len = await popup.$eval('#moduleHost', (e) => e.innerHTML.length); if (len <= 500) console.log(`    [${id}] host=`, await popup.$eval('#moduleHost', (e) => e.innerHTML.slice(0, 300)), 'active=', await popup.$eval('.nav-item.active', (e) => e.dataset.module)); return len; };
    check('home renders', (await switchTo('home')) > 500);
    check('home shows security gauge', await popup.$eval('#moduleHost', (e) => /Security score/.test(e.textContent)));

    check('performance renders endpoint table', (await switchTo('perf')) > 500 && await popup.$$eval('#moduleHost .ws-table tbody tr', (r) => r.length >= 5));
    await popup.click('#pfBaseline'); await sleep(200);
    await popup.click('.ws-tab[data-tab="regressions"]'); await sleep(200);
    check('performance regressions view with baseline', await popup.$eval('#moduleHost', (e) => /Baseline from/.test(e.textContent)));
    await popup.click('.ws-tab[data-tab="graph"]'); await sleep(300);
    check('dependency graph draws nodes', await popup.$$eval('#moduleHost .graph-node', (n) => n.length >= 2));
    await popup.click('.ws-tab[data-tab="resources"]'); await sleep(1200);
    check('page resources analysed from tab', await popup.$eval('#moduleHost', (e) => /Navigation timing|Resources/.test(e.textContent) && !/Could not read/.test(e.textContent)));

    check('security center renders', (await switchTo('security')) > 500);
    const findings = await popup.$$eval('#moduleHost .ws-table tbody tr', (r) => r.length);
    check('security findings detected (headers, URL secret, stack trace)', findings >= 3, 'findings=' + findings);
    check('security score computed', await popup.$eval('#moduleHost', (e) => /Security score/.test(e.textContent)));
    await popup.click('.ws-tab[data-tab="jwt"]'); await sleep(200);
    check('JWT inventory lists the bearer token', await popup.$eval('#moduleHost', (e) => /HS256/.test(e.textContent)));
    await popup.click('.ws-tab[data-tab="headers"]'); await sleep(200);
    check('header matrix renders', await popup.$$eval('#moduleHost .ws-table tbody tr', (r) => r.length >= 1));

    /* API workspace: collection from selection → run in tab */
    await switchTo('network');
    await popup.evaluate(() => { document.getElementById('searchBox').value = '/api/users'; document.getElementById('searchBox').dispatchEvent(new Event('input')); });
    await sleep(400);
    await popup.click('#bulkClearBtn').catch(() => {});
    await clickBoxes(3);
    await sleep(150);
    await popup.click('#bulkCollectionBtn');
    await sleep(600);
    check('API workspace opened with a collection', await popup.$eval('#moduleHost', (e) => /Collection 1/.test(e.textContent)));
    const colReqs = await popup.$$eval('#moduleHost [data-req]', (r) => r.length);
    check('collection holds the 3 selected requests', colReqs === 3, 'reqs=' + colReqs);
    await popup.click('#runBtn');
    await waitFor(() => popup.$eval('#moduleHost', (e) => /Pass rate/.test(e.textContent)), 15000);
    const passText = await popup.$eval('#moduleHost', (e) => (e.textContent.match(/(\d+) tests/) || [])[0] || '');
    check('collection run produced results', await popup.$$eval('#moduleHost .ws-table tbody tr', (r) => r.length === 3), passText);
    check('all runner assertions passed', await popup.$$eval('#moduleHost .ws-table .pass', (p) => p.length >= 3));
    /* editor + extraction + chaining */
    await popup.evaluate(() => document.querySelector('#moduleHost [data-req]').click());
    await sleep(200);
    await popup.click('#edAddExtract'); await sleep(100);
    await popup.evaluate(() => { const row = document.querySelector('#edExtracts [data-ei]'); row.querySelector('.e-name').value = 'uid'; row.querySelector('.e-path').value = '$.id'; });
    await popup.click('#edSend');
    await waitFor(() => popup.$eval('#edResult', (e) => /PASS|FAIL/.test(e.textContent)), 10000);
    check('single request send shows assertions', await popup.$eval('#edResult', (e) => /status in 200-299/.test(e.textContent)));
    check('variable extracted from response', await popup.$eval('#edResult', (e) => /uid=/.test(e.textContent)));
    /* import cURL */
    await popup.evaluate(() => document.getElementById('apiImportBtn').click());
    await sleep(150);
    await popup.type('#impText', `curl -X POST ${base}/api/echo -H 'Content-Type: application/json' -d '{"hello":"world"}'`);
    await popup.click('#impGo');
    await sleep(400);
    check('cURL import adds a request', await popup.$eval('#moduleHost', (e) => /\/api\/echo/.test(e.textContent)));
    /* mocks tab */
    await popup.click('.ws-tab[data-tab="mocks"]'); await sleep(200);
    check('mocks analytics renders', await popup.$eval('#moduleHost', (e) => /Mocked responses/.test(e.textContent)));
    /* contract tab */
    await popup.click('.ws-tab[data-tab="contract"]'); await sleep(200);
    await popup.evaluate((b) => { document.getElementById('ctText').value = JSON.stringify({ openapi: '3.0.0', info: { title: 'Fixture' }, servers: [{ url: b }], paths: { '/api/users/{id}': { get: { responses: { 200: { content: { 'application/json': { schema: { type: 'object', required: ['id', 'name', 'missingField'], properties: { id: { type: 'integer' } } } } } } } } } } }); }, base);
    await popup.click('#ctLoad'); await sleep(300);
    check('contract validation flags schema violations', await popup.$eval('#moduleHost', (e) => /violation/.test(e.textContent) && /undocumented/.test(e.textContent)));

    /* mock engine end-to-end: add a sequence mock, trigger from page, verify mocked record */
    await viaPopup({ action: 'addMock', tabId, mock: { method: 'GET', matchType: 'contains', pattern: '/api/click', status: 418, statusText: 'Teapot', delayMs: 0, headers: { 'content-type': 'application/json' }, body: '{"mocked":1}', mode: 'response', headerMatch: '', bodyContains: '', sequence: [{ status: 418, body: '{"step":1}' }, { mode: 'error' }] } });
    await sleep(500);
    const r1 = await page.evaluate(() => fetch('/api/click').then((r) => r.status).catch(() => -1));
    const r2 = await page.evaluate(() => fetch('/api/click').then((r) => r.status).catch(() => -1));
    check('sequence mock: step 1 returns 418, step 2 simulates network failure', r1 === 418 && r2 === -1, `r1=${r1} r2=${r2}`);
    const mocked = await waitFor(async () => { const d = await swState(tabId); const m = d.requests.filter((r) => r.mocked && r.url.includes('/api/click')); return m.length >= 2 ? m : null; }, 8000);
    check('mocked requests recorded with mockId/hit counters', !!mocked && mocked.some((m) => m.mockHit === 2 && m.mockMode === 'error'));

    /* automation */
    check('automation renders', (await switchTo('automation')) > 300);
    await sleep(500);
    check('automation tabs overview lists the fixture tab with capture count', await popup.$eval('#moduleHost', (e) => /127\.0\.0\.1/.test(e.textContent) && /Open http tabs/.test(e.textContent)));
    check('automation target tab selector populated', await popup.$eval('#auTab', (s) => s.options.length >= 1 && Number(s.value) > 0));
    await popup.click('.ws-tab[data-tab="dom"]'); await sleep(300);
    await popup.click('#auSummary');
    await waitFor(() => popup.$eval('#auSummaryBox', (e) => /DOM nodes|error-banner/.test(e.innerHTML)), 8000);
    check('DOM summary from tab', await popup.$eval('#moduleHost', (e) => /DOM nodes/.test(e.textContent) && /Heading outline/.test(e.textContent)), await popup.$eval('#auSummaryBox', (e) => e.textContent.slice(0, 120)));
    await popup.click('#auA11y');
    await waitFor(() => popup.$eval('#auA11yBox', (e) => /img-alt|error-banner/.test(e.innerHTML)), 8000);
    check('accessibility scan finds the alt-less image', await popup.$eval('#auA11yBox', (e) => /img-alt/.test(e.textContent)), await popup.$eval('#auA11yBox', (e) => e.textContent.slice(0, 120)));
    await popup.type('#auSel', '#go');
    await popup.click('#auSelRun');
    await waitFor(() => popup.$eval('#auSelResult', (e) => /match|error-banner/.test(e.innerHTML)), 8000);
    check('selector query finds the button', await popup.$eval('#auSelResult', (e) => /1 match/.test(e.textContent)), await popup.$eval('#auSelResult', (e) => e.textContent.slice(0, 120)));
    await popup.click('#auSelResult [data-pick]'); await sleep(300);
    check('inspecting a queried element shows box model + selector', await popup.$eval('#auPickedBox', (e) => !!e.querySelector('.bm-content') && /#go/.test(e.textContent)));
    await popup.click('.ws-tab[data-tab="extract"]'); await sleep(200);
    await popup.click('#exRun'); await sleep(600);
    check('link extraction works', await popup.$eval('#exOut', (e) => /row/.test(e.textContent)));
    await popup.select('#exKind', 'tables'); await sleep(100); await popup.click('#exRun'); await sleep(600);
    check('table extraction works', await popup.$eval('#exOut', (e) => /Table 1/.test(e.textContent)));
    await popup.select('#exKind', 'cookies'); await sleep(100); await popup.click('#exRun'); await sleep(600);
    check('cookie extraction works', await popup.$eval('#exOut', (e) => /sid/.test(e.textContent)));
    await popup.select('#exKind', 'storage'); await sleep(100); await popup.click('#exRun'); await sleep(600);
    check('storage extraction works', await popup.$eval('#exOut', (e) => /row/.test(e.textContent)));
    /* ── Recorder: a real multi-page flow with shadow DOM, a checkbox, a late element, Enter-to-submit and an iframe ── */
    await popup.click('.ws-tab[data-tab="recorder"]'); await sleep(200);
    await popup.click('#recStart'); await sleep(500);
    await page.bringToFront();
    await page.type('#name', 'hello');
    await page.select('#sel', 'b');
    await page.click('#go');
    await page.click('#agree');
    await page.click('pierce/#sbtn');
    await sleep(800);
    await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), page.click('#next')]);
    await sleep(700); /* content.js resumes recording on the new page */
    await page.type('#q', 'hi');
    await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), page.keyboard.press('Enter')]);
    await sleep(700);
    const childFrame = await waitFor(() => page.frames().find((f) => f.url().endsWith('/frame')), 5000);
    await childFrame.click('#fbtn');
    await sleep(900);
    await popup.bringToFront();
    await popup.click('#recStop'); await sleep(400);
    const steps = await popup.$$eval('#moduleHost .step-item', (s) => s.map((x) => x.textContent));
    const has = (re) => steps.some((s) => re.test(s));
    check('recorder captured input + select + click + checkbox + shadow + link + key steps', has(/input.*#name/) && has(/select.*#sel/) && has(/click.*#go/) && has(/#agree.*checked/) && has(/#sbtn.*◈/) && has(/click.*#next/) && has(/keydown.*#q.*Enter/), steps.join(' | ').slice(0, 500));
    check('recorder followed the navigation and the Enter submit (implicit navigate steps)', steps.filter((s) => /navigate.*⇢/.test(s)).length >= 2, steps.filter((s) => /navigate/.test(s)).join(' | '));
    check('recorder captured the click inside the iframe', has(/click.*#fbtn.*⧉/), steps.join(' | ').slice(0, 500));
    check('every element step carries fallback locators', await popup.evaluate(() => window.TDMAU.steps.filter((s) => /^(click|input|select|keydown)$/.test(s.type)).every((s) => Array.isArray(s.locators) && s.locators.length >= 3)));
    /* insert an assertion that only passes once the late element appears (tests waiting), break one selector (tests self-healing), add final assertions */
    await popup.evaluate(() => {
      const au = window.TDMAU;
      const i = au.steps.findIndex((s) => s.type === 'click' && s.selector === '#go');
      au.steps.splice(i + 1, 0, { enabled: true, type: 'assertText', text: 'Late content hello', ts: au.steps[i].ts + 1 });
      au.steps[i].selector = '#nope';
    });
    const addStep = async (type, a) => { await popup.select('#stType', type); await popup.$eval('#stA', (e, v) => { e.value = v; }, a); await popup.$eval('#stAdd', (b) => b.click()); await sleep(120); };
    await addStep('assertText', 'q=hi');
    await addStep('assertUrl', 'q=hi');
    check('manual assertion steps added', await popup.$$eval('.step-item', (s) => s.filter((x) => /assertText|assertUrl/.test(x.textContent)).length >= 3), await popup.$$eval('.step-item', (s) => s.map((x) => x.textContent.slice(0, 40)).join(' | ')));
    /* inline editor + selector test */
    await popup.click('.step-item[data-i="1"] .st-edit'); await sleep(150);
    check('inline step editor opens with selector + locator chips', await popup.$eval('#moduleHost', (e) => !!e.querySelector('.step-editor [data-k="selector"]') && e.querySelectorAll('.step-editor .loc-chip').length >= 3));
    await popup.click('#edCancel'); await sleep(100);
    /* replay the whole flow (the tab is on /page2?q=hi — the first step navigates back to the start) */
    await popup.click('#recPlay');
    await waitFor(() => popup.$eval('#moduleHost', (e) => /passed|failed|stopped/i.test(e.textContent) && !/Playing step/.test(e.textContent) && e.querySelector('#recResult table')), 90000);
    await popup.bringToFront(); /* a failure screenshot activates the target tab, which would hide the popup */
    const playText = await popup.$eval('#recResult', (e) => e.textContent);
    if (process.env.E2E_DEBUG) (await popup.evaluate(() => window.TDMAU.playResults.map((r) => ({ ...r, step: r.step.type + ' ' + (r.step.selector || r.step.url || ''), screenshot: r.screenshot ? 'yes' : undefined })))).forEach((r) => console.log('    DBG', JSON.stringify(r)));
    check('whole flow replays across pages, iframe and shadow DOM without failures', await popup.$$eval('#recResult .fail', (f) => f.length === 0) && await popup.$$eval('#recResult .pass', (p) => p.length >= 13), playText.slice(0, 600));
    check('broken selector self-healed through a fallback locator', /self-healed/.test(playText) && await popup.$eval('#recResult', (e) => !!e.querySelector('[data-apply]')));
    check('late element assertion waited for it', /Late content hello/.test(playText) && !/Text not found/.test(playText));
    check('replayed page ended on the submitted URL with the iframe click applied', /q=hi/.test(page.url()) && await page.$eval('#frameOut', (e) => e.textContent === 'frame:clicked'), page.url());
    await popup.click('#recResult [data-apply]'); await sleep(150);
    check('apply healed selector updates the step', await popup.evaluate(() => window.TDMAU.steps.some((s) => s.type === 'click' && s.selector === '#go')));
    await popup.click('#recValidate'); await sleep(1200);
    check('validate reports selector resolution on the target tab', await popup.$eval('#moduleHost', (e) => /selectors resolve/.test(e.textContent) && e.querySelectorAll('.st-status .pass, .st-status .fail, .st-status .warn').length >= 5));
    await popup.click('.ws-tab[data-tab="screenshot"]'); await sleep(200);
    await popup.click('#shotTake'); await sleep(1500);
    await popup.bringToFront();
    check('screenshot captured', await popup.$eval('#moduleHost', (e) => !!e.querySelector('img.screenshot-preview')));
    await popup.click('#shotFull');
    await waitFor(() => popup.$eval('#moduleHost', (e) => /full page/.test(e.textContent)), 20000);
    await popup.bringToFront();
    check('full-page screenshot stitched', await popup.$eval('#moduleHost', (e) => /full page \(\d+ capture/.test(e.textContent)));

    /* toolbox */
    check('toolbox renders', (await switchTo('toolbox')) > 500);
    await popup.type('#tbIn', '{"b":1,"a":[1,2]}');
    await sleep(200);
    check('JSON formatter output', await popup.$eval('#tbOut', (e) => /"a": \[/.test(e.textContent)));
    await popup.click('[data-tool="cron"]'); await sleep(100);
    await popup.type('#tbIn', '0 9 * * 1-5'); await sleep(150);
    check('cron explainer output', await popup.$eval('#tbOut', (e) => /09:00/.test(e.textContent)));
    await popup.click('[data-tool="hash"]'); await sleep(100);
    await popup.type('#tbIn', 'abc'); await sleep(400);
    check('SHA-256 via WebCrypto', await popup.$eval('#tbOut', (e) => /ba7816bf/.test(e.textContent)));
    await popup.click('[data-tool="regex"]'); await sleep(100);
    await popup.type('#tbRe', '\\d+'); await popup.type('#tbIn', 'a1 b22 c333'); await sleep(200);
    check('regex tester counts matches', await popup.$eval('#tbReInfo', (e) => /3 matches/.test(e.textContent)));

    /* STARAGENT workspace */
    check('STARAGENT workspace renders', (await switchTo('agent')) > 500);
    await popup.click('[data-agent="debug"]'); await sleep(400);
    check('debug agent builds a redacted prompt', await popup.$eval('#agPreview', (e) => /senior web debugging/.test(e.value) && !/ann@example\.com/.test(e.value)));

    /* Console tab (JS / TS execution & snippets) */
    check('Console module renders', (await switchTo('console')) > 200 && await popup.$eval('#conInput', () => true));
    await popup.click('.con-snip-btn'); await sleep(150);
    check('Console snippet populates editor', await popup.$eval('#conInput', (e) => e.value.trim().length > 0));
    await popup.evaluate(() => { const inp = document.getElementById('conInput'); inp.focus(); inp.value = 'document.title'; });
    await popup.keyboard.press('Enter'); await sleep(400);
    check('Console executes JS against controlled tab', await popup.$eval('.con-log, #moduleHost', (e) => /TDM|Console|=>/i.test(e.textContent)));

    /* STAR AGENT Operator Mode (Shadow DOM widget) */
    const starOk = await popup.evaluate(() => {
      const host = document.getElementById('groq-chat-widget-host');
      const sr = host?.shadowRoot;
      if (!sr) return false;
      sr.getElementById('gcbToggle')?.click();
      const opBtn = sr.querySelector('[data-gcb-mode="operator"]');
      opBtn?.click();
      const tabBar = sr.getElementById('gcbTabBar');
      const quickOps = sr.getElementById('gcbQuickOps');
      return Boolean(tabBar?.classList.contains('visible') && quickOps?.querySelector('[data-op-run="find broken images"]'));
    });
    check('STAR AGENT Operator Mode switches & shows tab bar + quick ops', starOk);

    /* React-like controlled date filter flow via Operator Mode */
    await page.goto(base + '/', { waitUntil: 'load' });
    await popup.evaluate(() => {
      const sr = document.getElementById('groq-chat-widget-host').shadowRoot;
      const inp = sr.getElementById('gcbInput');
      inp.value = 'change the calender fromdate to 10-12-2026 and click on apply';
      sr.getElementById('gcbSend').click();
    });
    await waitFor(() => page.$eval('#auditRows', (e) => /filtered:2026-12-10/.test(e.textContent)), 8000);
    check('Operator Mode updates controlled date input and clicks Apply', await page.$eval('#auditRows', (e) => /filtered:2026-12-10/.test(e.textContent)));

    /* Full Extension Page Audit from STAR AGENT */
    await popup.evaluate(() => {
      const sr = document.getElementById('groq-chat-widget-host').shadowRoot;
      const inp = sr.getElementById('gcbInput');
      inp.value = 'audit this page';
      sr.getElementById('gcbSend').click();
    });
    await waitFor(() => popup.evaluate(() => {
      const sr = document.getElementById('groq-chat-widget-host')?.shadowRoot;
      return Boolean(sr && /Full Extension Audit/.test(sr.textContent || ''));
    }), 8000);
    check('Operator Mode runs full extension audit scorecard card', await popup.evaluate(() => {
      const sr = document.getElementById('groq-chat-widget-host')?.shadowRoot;
      return Boolean(sr && /PERF|Performance/.test(sr.textContent || '') && /Open Perf Lab/.test(sr.textContent || ''));
    }));

    /* Combined QA Pipeline + Voice Input button check */
    await popup.evaluate(() => {
      const sr = document.getElementById('groq-chat-widget-host').shadowRoot;
      const inp = sr.getElementById('gcbInput');
      inp.value = '/qa';
      sr.getElementById('gcbSend').click();
    });
    await waitFor(() => popup.evaluate(() => {
      const sr = document.getElementById('groq-chat-widget-host')?.shadowRoot;
      return Boolean(sr && /QA Pipeline/.test(sr.textContent || ''));
    }), 40000);
    check('Operator Mode /qa pipeline renders assertions & reports', await popup.evaluate(() => {
      const sr = document.getElementById('groq-chat-widget-host')?.shadowRoot;
      return Boolean(sr && /QA Pipeline/.test(sr.textContent || '') && /QA Report \.md/.test(sr.textContent || '') && sr.getElementById('gcbMicBtn'));
    }));

    /* settings */
    check('settings renders', (await switchTo('data')) > 500);
    await popup.evaluate(() => { const i = document.querySelector('[data-key="maxRequests"]'); i.value = '777'; });
    await popup.click('#dsSave'); await sleep(500);
    const saved = await worker.evaluate(() => new Promise((res) => chrome.storage.local.get('tdm_settings', (d) => res(d.tdm_settings?.maxRequests))));
    check('settings persist via service worker', saved === 777, 'maxRequests=' + saved);

    /* command palette */
    await popup.keyboard.down('Control'); await popup.keyboard.press('k'); await popup.keyboard.up('Control');
    await sleep(150);
    check('command palette opens with Ctrl+K', await popup.$eval('#paletteBackdrop', (e) => !e.classList.contains('hidden')));
    await popup.type('#paletteInput', 'toolbox');
    await popup.keyboard.press('Enter'); await sleep(300);
    check('palette command navigates to toolbox', await popup.$eval('.nav-item.active', (e) => e.dataset.module === 'toolbox'));
    await popup.keyboard.down('Alt'); await popup.keyboard.press('2'); await popup.keyboard.up('Alt'); await sleep(200);
    check('Alt+2 returns to network', await popup.$eval('.nav-item.active', (e) => e.dataset.module === 'network'));

    /* Star Agent V2 live browser scenarios (/agent-v2) */
    await page.goto(base + '/agent-v2', { waitUntil: 'load' });
    await sleep(500);
    const v2Map = await viaPopup({ action: 'aiGetActionMap', tabId });
    const v2Items = v2Map?.result?.items || [];
    check('Star Agent V2 aiGetActionMap aggregates top frame + iframe with real frameId',
      v2Map?.ok && v2Map.result.frameCount >= 2 && v2Items.some((it) => it.frameId > 0 && /Frame button/i.test(it.text)),
      JSON.stringify({ frameCount: v2Map?.result?.frameCount, items: v2Items.map((i) => ({ f: i.frameId, t: i.text })) }).slice(0, 240));
    check('Star Agent V2 flags destructive Delete Employee button',
      v2Items.some((it) => /Delete Employee/i.test(it.text) && it.isDestructive === true));
    const v2VerifyFrame = await viaPopup({ action: 'aiVerifyPage', tabId, text: 'Frame button' });
    check('Star Agent V2 aiVerifyPage finds text inside iframe',
      v2VerifyFrame?.ok && v2VerifyFrame.result?.found === true && v2VerifyFrame.result?.frameId > 0,
      JSON.stringify(v2VerifyFrame?.result));
    const v2ShadowFill = await viaPopup({ action: 'aiFillField', tabId, fieldQuery: 'Employee Name', value: 'Asha Rao', submit: false });
    check('Star Agent V2 fills Shadow DOM labeled input with verified read-back',
      v2ShadowFill?.ok && v2ShadowFill.filled?.verified === true && v2ShadowFill.filled?.value === 'Asha Rao',
      JSON.stringify(v2ShadowFill));
    check('Star Agent V2 aiFillField returns target viewport rect for live mascot movement',
      v2ShadowFill?.filled?.rect && v2ShadowFill.filled.rect.width > 0 && v2ShadowFill.filled.rect.height > 0,
      JSON.stringify(v2ShadowFill?.filled?.rect));

    /* Live on-page 3D anime mascot overlay + target movement + reload persistence */
    await worker.evaluate(() => new Promise((res) => chrome.storage.local.set({
      app_ai_config_v3: {
        liveAnimations: true,
        liveMovement: true,
        mascotMood: 'auto',
        mascotCorner: 'bottom-right',
        mascotVoice: { speak: false, volume: 60, rate: 1.0, voiceName: '' },
      },
    }, res)));
    await sleep(300);
    const mascotMounted = await page.evaluate(() => {
      const h = document.getElementById('tdm-live-mascot-host');
      const w = h?.shadowRoot?.querySelector('.tdm-mascot-wrap.enabled');
      return Boolean(h && w && getComputedStyle(h).pointerEvents === 'none');
    });
    check('live mascot overlay mounts on target webpage with click-through host', mascotMounted);
    const homeTransform = await page.evaluate(() => document.getElementById('tdm-live-mascot-host')?.shadowRoot?.querySelector('.tdm-mascot-wrap')?.style?.transform || '');
    await viaPopup({ action: 'aiFillField', tabId, fieldQuery: 'Employee Name', value: 'Asha Rao', submit: false });
    await sleep(250);
    const mascotMoved = await page.evaluate((homeT) => {
      const sr = document.getElementById('tdm-live-mascot-host')?.shadowRoot;
      const curT = sr?.querySelector('.tdm-mascot-wrap')?.style?.transform || '';
      const hasRipple = Boolean(sr?.querySelector('.tdm-mascot-ripple'));
      return { curT, moved: curT !== homeT, hasRipple };
    }, homeTransform);
    check('live mascot moves toward target field and shows highlight ripple on action',
      mascotMoved.moved && mascotMoved.hasRipple,
      JSON.stringify(mascotMoved));
    await page.reload({ waitUntil: 'load' });
    await sleep(450);
    check('live mascot persists across full page reload',
      await page.evaluate(() => Boolean(document.getElementById('tdm-live-mascot-host')?.shadowRoot?.querySelector('.tdm-mascot-wrap.enabled'))));
    await worker.evaluate(() => new Promise((res) => chrome.storage.local.set({
      app_ai_config_v3: {
        liveAnimations: false,
        liveMovement: true,
        mascotMood: 'auto',
        mascotCorner: 'bottom-right',
        mascotVoice: { speak: false, volume: 60, rate: 1.0, voiceName: '' },
      },
    }, res)));
    await sleep(200);
    check('live mascot hides cleanly when disabled',
      await page.evaluate(() => !document.getElementById('tdm-live-mascot-host')));
    const v2ComboFill = await viaPopup({ action: 'aiFillField', tabId, fieldQuery: 'Department', value: 'Sales', submit: false });
    check('Star Agent V2 selects option in custom ARIA combobox/listbox',
      v2ComboFill?.ok && /Sales/i.test(await page.$eval('#deptCombo', (e) => e.textContent || '')),
      JSON.stringify(v2ComboFill));
    await page.$eval('#saveEmp', (b) => b.click());
    await waitFor(() => page.$eval('#saveStatus', (e) => /error:phone/i.test(e.textContent || '')), 5000);
    check('Star Agent V2 /agent-v2 triggers 422 validation error when phone is missing',
      /error:phone/i.test(await page.$eval('#saveStatus', (e) => e.textContent || '')));
    const v2PhoneFill = await viaPopup({ action: 'aiFillField', tabId, fieldQuery: 'Phone', value: '555-0100', submit: false });
    await page.$eval('#saveEmp', (b) => b.click());
    await waitFor(() => page.$eval('#saveStatus', (e) => /saved:Sales/i.test(e.textContent || '')), 5000);
    check('Star Agent V2 recovers by filling Phone and saving 200 OK (saved:Sales)',
      v2PhoneFill?.ok && /saved:Sales/i.test(await page.$eval('#saveStatus', (e) => e.textContent || '')));

    /* exports (download handlers must not throw) */
    const exportOk = await popup.evaluate(() => { try { const T = window.TDM; const L = window.TDMLib; const reqs = T.state.all; return [L.toCsv(reqs).length > 100, L.toMarkdown(reqs).includes('| Method |'), L.debugReport(reqs, T.state.tabUrl).includes('## Failed requests'), JSON.stringify(L.toInsomnia(reqs)).includes('"_type":"request"')].every(Boolean); } catch (e) { return String(e); } });
    check('export generators work on live data', exportOk === true, String(exportOk));

    /* session save / load round trip */
    await popup.evaluate(() => { document.getElementById('sessionNameInput').value = 'e2e'; document.getElementById('saveSessionBtn').click(); });
    await sleep(200);
    check('session saved', await popup.evaluate(() => window.TDM.state.sessions.some((s) => s.name === 'e2e')));

    /* clear via service worker and confirm IDB cleared */
    await viaPopup({ action: 'clearAPIs', tabId });
    await sleep(300);
    const idbAfter = await worker.evaluate((id) => new Promise((res) => { const r = indexedDB.open('tdm_inspector'); r.onsuccess = () => { const tx = r.result.transaction('requests', 'readonly'); const c = tx.objectStore('requests').index('tabId').count(IDBKeyRange.only(id)); c.onsuccess = () => res(c.result); }; }), tabId);
    check('clear removes IndexedDB records', idbAfter === 0, 'idb=' + idbAfter);

    check('no uncaught page errors or console errors in inspector', errors.length === 0, errors.slice(0, 5).join(' || '));
  } catch (err) {
    failures++;
    console.error('E2E crashed:', err);
  } finally {
    await browser.close().catch(() => {});
    server.close();
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (_) {}
  }
  const passed = results.filter((r) => r.ok).length;
  console.log(`\n${passed}/${results.length} checks passed${failures ? ` — ${failures} FAILED` : ''}`);
  if (errors.length) console.log('Errors:\n  ' + errors.join('\n  '));
  process.exit(failures ? 1 : 0);
})();
