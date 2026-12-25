'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const L = require('../tdm-lib.js');
const AI_OP = require('../ai-operator.js');

test('escHtml and escAttr escape all HTML metacharacters and handle nullish values', () => {
  assert.equal(L.escHtml(null), '');
  assert.equal(L.escHtml(undefined), '');
  assert.equal(
    L.escHtml(`<script>alert("x" & 'y')</script>`),
    '&lt;script&gt;alert(&quot;x&quot; &amp; &#39;y&#39;)&lt;/script&gt;'
  );
  assert.equal(L.escAttr(`"onload='bad()'`), '&quot;onload=&#39;bad()&#39;');
});

test('injected.js locks rule updates to a one-time MessagePort and ignores spoofed window.postMessage', () => {
  const code = fs.readFileSync(path.join(__dirname, '..', 'injected.js'), 'utf8');
  const listeners = [];
  const win = {
    location: { origin: 'https://example.com', href: 'https://example.com/' },
    addEventListener(type, fn) { listeners.push({ type, fn }); },
    removeEventListener(type, fn) {
      const i = listeners.findIndex((l) => l.type === type && l.fn === fn);
      if (i >= 0) listeners.splice(i, 1);
    },
    fetch: async () => ({ status: 200, clone: () => ({ text: async () => '' }), headers: new Map() }),
  };
  const doc = {
    addEventListener() {},
  };
  function FakeXHR() {}
  FakeXHR.prototype = { open() {}, send() {}, setRequestHeader() {}, addEventListener() {} };

  const sandbox = {
    window: win,
    document: doc,
    location: win.location,
    XMLHttpRequest: FakeXHR,
    WebSocket: function () {},
    EventSource: function () {},
    URL,
    Headers: Map,
    Response: function () {},
    setTimeout,
    clearTimeout,
    Date,
    Math,
    Object,
    Array,
    String,
    RegExp,
    Error,
    JSON,
    Promise,
  };
  vm.runInNewContext(code, sandbox);

  // Page script spoofing window.postMessage before or after port init must NOT set rules
  const msgListener = listeners.find((l) => l.type === 'message')?.fn;
  assert.ok(msgListener, 'injected.js registers initial message listener');
  msgListener({ source: win, data: { __apiMockRules: true, mocks: [{ id: 'evil' }] } });
  assert.equal(win.__API_MOCK_RULES__.length, 0);

  // Establish the one-time MessagePort from content.js
  const fakePort = { onmessage: null };
  msgListener({ source: win, data: { __tdmRulePort: true }, ports: [fakePort] });
  assert.equal(typeof fakePort.onmessage, 'function');
  // Listener is removed once port is locked
  assert.equal(listeners.some((l) => l.type === 'message'), false);

  // Rules sent over the locked port take effect
  fakePort.onmessage({ data: { __apiMockRules: true, mocks: [{ id: 'legit', enabled: true, pattern: '/api' }] } });
  assert.equal(win.__API_MOCK_RULES__.length, 1);
  assert.equal(win.__API_MOCK_RULES__[0].id, 'legit');
});

test('jsonToYaml and yamlToJson round-trip objects, arrays, and scalars', () => {
  const obj = { service: 'api', port: 8080, enabled: true, tags: ['v1', 'prod'] };
  const yml = L.jsonToYaml(obj);
  assert.match(yml, /service: api/);
  assert.match(yml, /- v1/);
  const parsed = L.yamlToJson(yml);
  assert.deepEqual(parsed, obj);
});

test('csvToJson parses quoted commas and custom delimiters', () => {
  const rows = L.csvToJson('name,note\nAlice,"hello, world"\nBob,ok');
  assert.deepEqual(rows, [
    { name: 'Alice', note: 'hello, world' },
    { name: 'Bob', note: 'ok' },
  ]);
});

test('formatXml pretty-prints nested XML tags and parseCidr computes subnet info', () => {
  const xml = L.formatXml('<root><item id="1">hi</item></root>');
  assert.equal(xml, '<root>\n  <item id="1">hi</item>\n</root>');
  const c = L.parseCidr('192.168.1.0/24', '192.168.1.42');
  assert.equal(c.network, '192.168.1.0');
  assert.equal(c.broadcast, '192.168.1.255');
  assert.equal(c.usableHosts, 254);
  assert.equal(c.contains, true);
  assert.equal(L.parseCidr('192.168.1.0/24', '10.0.0.1').contains, false);
});

test('ai-operator.js splits chained commands and parses multi-field fills and profiles', () => {
  const steps = AI_OP.splitChainedCommands('open https://qa-nexus.nivaran.ai/ and login as qa-user, then check for Reports; inspect summary div');
  assert.deepEqual(steps, [
    'open https://qa-nexus.nivaran.ai/ and login as qa-user',
    'check for Reports',
    'inspect summary div',
  ]);

  const fill1 = AI_OP.parseFillCommand('open https://qa-nexus.nivaran.ai/ and fill the username and passwork as annie@x.com,P@ss1');
  assert.equal(fill1.fillUrl, 'https://qa-nexus.nivaran.ai/');
  assert.deepEqual(fill1.pairs, [
    { fq: 'username', fv: 'annie@x.com' },
    { fq: 'passwork', fv: 'P@ss1' },
  ]);

  const fill2 = AI_OP.parseFillCommand('fill username with alice and password with secret and submit');
  assert.equal(fill2.shouldSubmit, true);
  assert.deepEqual(fill2.pairs, [
    { fq: 'username', fv: 'alice' },
    { fq: 'password', fv: 'secret' },
  ]);

  const prof = AI_OP.parseProfileLoginCommand('open https://qa-nexus.nivaran.ai/ and login as qa-user');
  assert.deepEqual(prof, { url: 'https://qa-nexus.nivaran.ai/', profileName: 'qa-user', shouldSubmit: true });

  const pick = AI_OP.parseAiActionSuggestion('Click {"click": 2} for pricing', [{ idx: 1 }, { idx: 2, text: 'Pricing' }]);
  assert.equal(pick.text, 'Pricing');

  const ver = AI_OP.parseVerifyCommand('verify Dashboard appears and no errors');
  assert.deepEqual(ver, { text: 'Dashboard', checkErrors: true });

  const shortUrl = AI_OP.compactUrl('https://qa-identity.nivaran.ai/Account/Login?returnUrl=%2Fconnect%2Fauthorize%3Fstate%3Dabcdef123456');
  assert.equal(shortUrl, 'https://qa-identity.nivaran.ai/Account/Login');

  const chainDate = AI_OP.splitChainedCommands('change the fromdate to 10-12-2026 and click on apply');
  assert.deepEqual(chainDate, ['change the fromdate to 10-12-2026', 'click on apply']);
  const parsedChange = AI_OP.parseFillCommand(chainDate[0]);
  assert.deepEqual(parsedChange, { fillUrl: null, pairs: [{ fq: 'fromdate', fv: '10-12-2026' }], shouldSubmit: false });
});

test('manifest.json uses MV3 and valid PNG icons on disk', () => {
  const manifestPath = path.join(__dirname, '..', 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  for (const [size, relPath] of Object.entries(manifest.icons || {})) {
    assert.ok(relPath.endsWith('.png'), `icon ${size} should be PNG, got ${relPath}`);
    assert.ok(fs.existsSync(path.join(__dirname, '..', relPath)), `missing icon ${relPath}`);
  }
});

test('stripTypeScriptTypes strips interfaces, type annotations, and as-casts while preserving strings', async () => {
  const { stripTypeScriptTypes } = await import('../src/console/ts-strip.js');
  const tsCode = [
    "interface User { id: number; name: string }",
    "type Role = 'admin' | 'user';",
    "const label: string = 'id: number';",
    "function greet(name: string, count: number = 1): string {",
    "  return (name as string) + ':' + count;",
    "}",
    "greet('TDM', 2);",
  ].join('\n');
  const jsCode = stripTypeScriptTypes(tsCode);
  assert.doesNotMatch(jsCode, /\binterface\s+User\b/);
  assert.doesNotMatch(jsCode, /\btype\s+Role\b/);
  assert.doesNotMatch(jsCode, /\bas\s+string\b/);
  assert.match(jsCode, /'id: number'/);
  const out = new Function(`${jsCode}; return greet('TDM', 2);`)();
  assert.equal(out, 'TDM:2');
});

test('chatbot markdown inlineFmt blocks javascript: links and escapes inline code', async () => {
  const { inlineFmt } = await import('../src/chatbot/markdown.js');
  const bad = inlineFmt('[click](javascript:alert(1)) and `<script>`');
  assert.doesNotMatch(bad, /javascript:/i);
  assert.match(bad, /&lt;script&gt;/);
  const good = inlineFmt('[docs](https://example.com)');
  assert.match(good, /href="https:\/\/example\.com"/);
  assert.match(good, /rel="noopener noreferrer"/);
  const img = inlineFmt('![A cute fluffy cat](https://image.pollinations.ai/prompt/cat?width=800&amp;height=600&amp;nologo=true)');
  assert.match(img, /class="gcb-image-card"/);
  assert.match(img, /<img src="https:\/\/image\.pollinations\.ai\/prompt\/cat\?width=800&amp;height=600&amp;nologo=true"/);
  assert.match(img, /data-act="download-img"/);
  assert.match(img, /data-act="zoom-img"/);
  const badImg = inlineFmt('![xss](javascript:alert(1))');
  assert.doesNotMatch(badImg, /<img/i);
  assert.doesNotMatch(badImg, /javascript:/i);
});

test('pageExecConsole returns last expression across multi-statement code and captures logs', async () => {
  const { pageExecConsole } = await import('../src/bg/operator-actions.js');
  const prevDoc = globalThis.document;
  globalThis.document = /** @type {any} */ ({ querySelector: () => null, querySelectorAll: () => [] });
  try {
    const res = await pageExecConsole('const a = 6;\nconst b = 7;\nconsole.log("hi", a);\na * b', { url: 'https://api.test/v1' });
    assert.equal(res.ok, true);
    assert.equal(res.value, 42);
    assert.equal(res.logs.length, 1);
    assert.match(res.logs[0].args, /hi 6/);
    const resApi = await pageExecConsole('$lastApi.url', { url: 'https://api.test/v1' });
    assert.equal(resApi.ok, true);
    assert.equal(resApi.value, 'https://api.test/v1');
  } finally {
    globalThis.document = prevDoc;
  }
});

test('chatbot-widget.js keeps .gcb-lightbox hidden by default and hides bars when minimized', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'chatbot-widget.js'), 'utf8');
  assert.doesNotMatch(src, /\.gcb-lightbox\s*\{\s*display:\s*flex;\s*\}/);
  assert.match(src, /\.gcb-lightbox\.open\s*\{\s*display:\s*flex;\s*\}/);
  assert.match(src, /\.gcb-panel\.minimized\s+\.gcb-tab-bar/);
  assert.match(src, /\.gcb-panel\.minimized\s+\.gcb-context-chips/);
  assert.match(src, /id="gcbMicBtn"/);
  assert.match(src, /\.gcb-mic-btn\.listening/);
  assert.match(src, /rec\.continuous\s*=\s*(?:true|voiceUseContinuous)/);
  assert.match(src, /rec\.maxAlternatives\s*=\s*3/);
});

test('chatbot font size presets cover smallest through largest and chatbot.html exists', async () => {
  const { FONT_SIZE_PRESETS, resolveFontSizePx } = await import('../src/chatbot/ui.js');
  const keys = ['smallest', 'small', 'normal', 'medium', 'large', 'largest'];
  assert.deepEqual(Object.keys(FONT_SIZE_PRESETS), keys);
  for (let i = 1; i < keys.length; i++) {
    assert.ok(resolveFontSizePx(keys[i]) > resolveFontSizePx(keys[i - 1]));
  }
  assert.equal(resolveFontSizePx('unknown'), FONT_SIZE_PRESETS.normal.sizePx);
  const htmlPath = path.join(__dirname, '..', 'chatbot.html');
  assert.ok(fs.existsSync(htmlPath));
  assert.match(fs.readFileSync(htmlPath, 'utf8'), /chatbot-widget\.js/);
});

test('smartSampleValue generates context-aware values for email, phone, search, and textarea fields', async () => {
  const { smartSampleValue } = await import('../src/chatbot/operator-ui.js');
  assert.match(smartSampleValue({ tag: 'input', type: 'email', label: 'Work Email' }), /@/);
  assert.match(smartSampleValue({ tag: 'input', type: 'tel', label: 'Phone Number' }), /\d{3}/);
  assert.equal(smartSampleValue({ tag: 'input', type: 'search', label: 'Search' }), 'dashboard');
  assert.match(smartSampleValue({ tag: 'textarea', label: 'Comments' }), /STARAGENT/);
});

test('parseGraphqlInfo extracts GraphQL operation type and name from requestBody', async () => {
  const { parseGraphqlInfo } = await import('../src/chatbot/operator-ui.js');
  const gql = parseGraphqlInfo({ requestBody: JSON.stringify({ operationName: 'GetUsers', query: 'query GetUsers { users { id } }' }) });
  assert.deepEqual(gql, { opType: 'query', opName: 'GetUsers' });
  const mut = parseGraphqlInfo({ requestBody: { query: 'mutation CreateOrder { createOrder { id } }' } });
  assert.deepEqual(mut, { opType: 'mutation', opName: 'CreateOrder' });
  assert.equal(parseGraphqlInfo({ requestBody: '{"hello":"world"}' }), null);
});

test('operator-actions supports checkboxes, brokenimages, and toggle actions cleanly', async () => {
  const { pageQueryElements, pageElementAction } = await import('../src/bg/operator-actions.js');
  const qSrc = pageQueryElements.toString();
  const aSrc = pageElementAction.toString();
  assert.match(qSrc, /checkboxes:/);
  assert.match(qSrc, /kind === 'brokenimages'/);
  assert.match(aSrc, /op === 'toggle'/);
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'manifest.json'), 'utf8'));
  assert.ok(manifest.commands?.['toggle-staragent-dock']);
});

test('ai-operator handles fuzzy date normalization, typo range fills, and JSON action plans', () => {
  const op = require('../src/ai-operator.js');
  assert.equal(op.normalizeDateInput('12 -12-2026', true), '2026-12-12');
  assert.equal(op.normalizeDateInput('12 dec 2026 in calender', true), '2026-12-12');
  assert.equal(op.normalizeDateInput('10/12/2026', true), '2026-12-10');

  const p1 = op.parseFillCommand('now change the calander form data form 11-12-2026 to 10-12-2026');
  assert.ok(p1);
  assert.equal(p1.pairs[0].fq, 'from date');
  assert.equal(p1.pairs[0].fv, '10-12-2026');

  const p2 = op.parseFillCommand('change the from date to 12 dec 2026 in calender');
  assert.ok(p2);
  assert.equal(p2.pairs[0].fq, 'from date');
  assert.equal(p2.pairs[0].fv, '12 dec 2026');

  const p3 = op.parseFillCommand('chge the calender from date from 14-12-2026 to 10-12-2026');
  assert.ok(p3);
  assert.equal(p3.pairs[0].fq, 'from date');
  assert.equal(p3.pairs[0].fv, '10-12-2026');

  const p4 = op.parseFillCommand('change the calender fromdate to 10-12-2026');
  assert.ok(p4);
  assert.equal(p4.pairs[0].fq, 'fromdate');
  assert.equal(p4.pairs[0].fv, '10-12-2026');

  const p5 = op.parseFillCommand('date range is from date 10-12-2026 to date 14-12-2026');
  assert.ok(p5);
  assert.deepEqual(p5.pairs, [
    { fq: 'from date', fv: '10-12-2026' },
    { fq: 'to date', fv: '14-12-2026' },
  ]);

  const p6 = op.parseFillCommand('make the date range from 14-12-2026 to 14-12-2026');
  assert.ok(p6);
  assert.deepEqual(p6.pairs, [
    { fq: 'from date', fv: '14-12-2026' },
    { fq: 'to date', fv: '14-12-2026' },
  ]);

  const sysChain = op.splitChainedCommands('start date 14-12-2026 and end date as 14-12-2026 and click on search');
  assert.deepEqual(sysChain, ['start date 14-12-2026 and end date as 14-12-2026', 'click on search']);
  const p7 = op.parseFillCommand(sysChain[0]);
  assert.deepEqual(p7.pairs, [
    { fq: 'start date', fv: '14-12-2026' },
    { fq: 'end date', fv: '14-12-2026' },
  ]);

  const plan = op.parseAiActionPlan('{"fill":"From Date","value":"2026-12-10"}\n{"click":1}', [{ idx: 1, tag: 'button', text: 'Apply', selector: '#apply' }]);
  assert.equal(plan.length, 2);
  assert.deepEqual(plan[0], { type: 'fill', fieldQuery: 'From Date', value: '2026-12-10' });
  assert.equal(plan[1].type, 'click');

  const fencedPlan = op.parseAiActionPlan('```json\n{"steps":[{"fill":"#audit-filter-from","value":"2026-12-10"},{"clickText":"Apply"}]}\n```', []);
  assert.deepEqual(fencedPlan, [
    { type: 'fill', fieldQuery: '#audit-filter-from', value: '2026-12-10' },
    { type: 'clickText', query: 'Apply' },
  ]);

  assert.equal(op.normalizeUrlInput('localhost:7002/service/patient-registration'), 'http://localhost:7002/service/patient-registration');
  assert.equal(op.normalizeUrlInput('127.0.0.1:3000'), 'http://127.0.0.1:3000');
  assert.equal(op.normalizeUrlInput('example.com/app'), 'https://example.com/app');
  const pLocal = op.parseFillCommand('open localhost:7002/login and fill email with a@b.com');
  assert.equal(pLocal.fillUrl, 'http://localhost:7002/login');
});

test('pageRunFullAudit symbol is exported from operator-actions for full extension audits', async () => {
  const { pageRunFullAudit, pageAttachFile, pageQueryElements, pageFillField } = await import('../src/bg/operator-actions.js');
  assert.equal(typeof pageRunFullAudit, 'function');
  assert.match(pageRunFullAudit.toString(), /a11yIssues/);
  assert.equal(typeof pageAttachFile, 'function');
  assert.match(pageAttachFile.toString(), /DataTransfer/);
  assert.match(pageQueryElements.toString(), /visible:\s*rect\.width > 0 && rect\.height > 0/);
  assert.match(pageFillField.toString(), /replace\(\/\[\.…\?!:\]\+\$\/g/);
});

test('ai-operator computes audit deltas, infers JSON schemas, and generates QA reports', () => {
  const op = require('../src/ai-operator.js');
  const deltas = op.computeAuditDelta(
    { loadMs: 1000, a11yCount: 2, secCount: 1, errCount: 0 },
    { loadMs: 1250, a11yCount: 1, secCount: 1, errCount: 2 }
  );
  assert.deepEqual(deltas, ['Load +250ms slower', 'A11y -1 resolved', 'Errors +2 new']);

  const schema = op.inferJsonSchema({ id: 42, name: 'Alice', active: true, tags: ['qa'] });
  assert.equal(schema.type, 'object');
  assert.equal(schema.properties.id.type, 'integer');
  assert.equal(schema.properties.tags.items.type, 'string');

  const qa = { url: 'http://localhost:7002/app', title: 'App', passedAll: false, assertions: [{ name: 'No 5xx', passed: false, detail: '1 error' }] };
  assert.match(op.buildQaMarkdownReport(qa), /# STARAGENT QA Report — FAIL/);
  assert.match(op.buildQaJunitXml(qa), /<failure message="1 error"\/>/);

  assert.equal(op.normalizeVoiceCommand('slash qa'), '/qa');
  assert.equal(op.normalizeVoiceCommand('open local host 7002 and change calender from data to 10 dash 12 dash 2026'), 'open localhost:7002 and change calendar from date to 10-12-2026');
  assert.equal(op.normalizeVoiceCommand('analyze example dot com'), 'analyze example.com');
  assert.equal(
    op.pickBestVoiceTranscript([
      { transcript: 'click on apple pie', confidence: 0.8 },
      { transcript: 'click on apply', confidence: 0.78 },
    ]),
    'click on apply'
  );
});

test('build-sync integrity: HTML scripts match root JS and src UMD libs stay synced', () => {
  const rootDir = path.join(__dirname, '..');
  for (const file of ['ai-operator.js', 'tdm-lib.js']) {
    const srcText = fs.readFileSync(path.join(rootDir, 'src', file), 'utf8');
    const rootText = fs.readFileSync(path.join(rootDir, file), 'utf8');
    assert.equal(rootText, srcText, `${file} is out of sync with src/${file} — run npm run build`);
  }
  const esbuildSrc = fs.readFileSync(path.join(rootDir, 'esbuild.config.mjs'), 'utf8');
  for (const htmlFile of ['popup.html', 'chatbot.html']) {
    const html = fs.readFileSync(path.join(rootDir, htmlFile), 'utf8');
    const scripts = [...html.matchAll(/<script\s+src="([^"]+\.js)"/g)].map((m) => m[1]);
    for (const s of scripts) {
      assert.ok(fs.existsSync(path.join(rootDir, s)), `missing built script ${s} referenced by ${htmlFile}`);
      assert.ok(esbuildSrc.includes(s), `${s} referenced in ${htmlFile} is not managed by esbuild.config.mjs`);
    }
  }
});

test('ai-operator developer query parsers, JSONPath evaluator, and request/table filters work accurately', () => {
  const op = require('../src/ai-operator.js');

  const sample = {
    meta: { count: 2 },
    data: {
      items: [
        { id: 1, status: 'COMPLETED', user: { email: 'a@example.com' } },
        { id: 2, status: 'FAILED', user: { email: 'b@example.com' } },
      ],
    },
  };
  assert.deepEqual(op.evalJsonPath(sample, '$.data.items[*].user.email'), ['a@example.com', 'b@example.com']);
  assert.deepEqual(op.evalJsonPath(sample, '$..status'), ['COMPLETED', 'FAILED']);
  assert.deepEqual(op.evalJsonPath(sample, '$.data.items[1].id'), [2]);

  const qList = op.parseTrafficQueryCommand('show POST apis for patient');
  assert.equal(qList.action, 'list');
  assert.equal(qList.method, 'POST');
  assert.equal(qList.keyword, 'patient');

  const qStatus = op.parseTrafficQueryCommand('list 500 failed requests');
  assert.equal(qStatus.action, 'list');
  assert.equal(qStatus.statusFilter, '500');
  assert.equal(qStatus.onlyErr, true);

  const qJson = op.parseTrafficQueryCommand('query json $.data.items[*].id from /patient-audit');
  assert.equal(qJson.action, 'jsonpath');
  assert.equal(qJson.jsonPath, '$.data.items[*].id');
  assert.equal(qJson.keyword, '/patient-audit');

  const qRerun = op.parseTrafficQueryCommand('rerun last POST api');
  assert.equal(qRerun.action, 'rerun');
  assert.equal(qRerun.method, 'POST');
  assert.equal(qRerun.keyword, '');

  const qDetail = op.parseTrafficQueryCommand('show payload and response of /audit-logs');
  assert.equal(qDetail.action, 'detail');
  assert.equal(qDetail.keyword, '/audit-logs');

  assert.equal(op.parseTrafficQueryCommand('get details of the Login section'), null);

  const reqs = [
    { id: '1', type: 'xhr', method: 'POST', url: 'https://app.test/api/patient', statusCode: 200, requestBody: '{"name":"Annie"}', responseBody: '{"ok":true}' },
    { id: '2', type: 'fetch', method: 'GET', url: 'https://app.test/api/audit', statusCode: 500, error: 'Server Error' },
    { id: '3', type: 'websocket', url: 'wss://app.test/ws/events' },
    { id: '4', type: 'dom-event', url: 'https://app.test/' },
  ];
  assert.deepEqual(op.filterRequestsByCriteria(reqs, qList).map((r) => r.id), ['1']);
  assert.deepEqual(op.filterRequestsByCriteria(reqs, { onlyErr: true, statusFilter: '500' }).map((r) => r.id), ['2']);
  assert.deepEqual(op.filterRequestsByCriteria(reqs, { onlyWs: true }).map((r) => r.id), ['3']);

  const tblRule = op.parseTableFilterCommand('filter table where status is COMPLETED as json');
  assert.deepEqual(tblRule, { colHint: 'status', op: 'equals', value: 'COMPLETED', format: 'json' });
  const tables = [
    {
      kind: 'table',
      rows: [
        ['ID', 'Hospital', 'Status'],
        ['10', 'Upstate', 'COMPLETED'],
        ['11', 'Ocala', 'FAILED'],
      ],
    },
  ];
  const filteredTables = op.filterTableRows(tables, tblRule);
  assert.equal(filteredTables.length, 1);
  assert.deepEqual(filteredTables[0].rows, [
    ['ID', 'Hospital', 'Status'],
    ['10', 'Upstate', 'COMPLETED'],
  ]);

  assert.deepEqual(op.parseInspectElementCommand('extract page json'), { mode: 'web-data', query: 'extract page json' });
  assert.deepEqual(op.parseInspectElementCommand('inspect element #audit-filter-from'), { mode: 'element', query: '#audit-filter-from' });

  const { pageInspectElementDetail, pageExtractWebData } = require('../src/bg/operator-actions.js');
  assert.match(pageInspectElementDetail.toString(), /getComputedStyle/);
  assert.match(pageExtractWebData.toString(), /application\/ld\+json/);
});

test('chatbot-widget has no undefined AI_OP references, binds operatorMessagesEl clicks, and resolves cross-window http tabs', () => {
  const rootDir = path.join(__dirname, '..');
  const widgetSrc = fs.readFileSync(path.join(rootDir, 'src', 'chatbot-widget.js'), 'utf8');
  assert.equal(/\bAI_OP\b/.test(widgetSrc), false, 'chatbot-widget.js must use local aiOp, never undefined AI_OP');
  assert.match(widgetSrc, /operatorMessagesEl\?\.addEventListener\("click",\s*handleMessageStreamClick\)/);
  assert.match(widgetSrc, /const opEl = operatorMessagesEl\?\.querySelector/);
  const bgSrc = fs.readFileSync(path.join(rootDir, 'src', 'background.js'), 'utf8');
  assert.match(bgSrc, /const allTabs = await chrome\.tabs\.query\(\{\}\)/);
  assert.match(bgSrc, /msg\.action === 'aiZoomPage'/);
  assert.match(bgSrc, /msg\.action === 'aiCopyPageText'/);
  assert.match(bgSrc, /msg\.action === 'aiHighlightPage'/);
  assert.match(bgSrc, /msg\.action === 'aiSelectPageText'/);
  assert.match(bgSrc, /canScroll\(root,\s*dir\)/);
  assert.match(widgetSrc, /id="gcbQuickOpsDock"/);
  assert.match(widgetSrc, /id="gcbOpsPrev"/);
  assert.match(widgetSrc, /id="gcbOpsNext"/);
  assert.match(widgetSrc, /id="gcbOpsDrawer"/);
  assert.match(widgetSrc, /addEventListener\("wheel"/);
  assert.match(widgetSrc, /function showProcessHud/);
  assert.match(widgetSrc, /gcbDataBeam/);
  assert.match(widgetSrc, /gcb-eq/);
  assert.match(widgetSrc, /id="gcbVoicePauseRange"/);
  assert.match(widgetSrc, /id="gcbSend"[^>]*>➤<\/button>/);

  const op = require('../src/ai-operator.js');
  assert.deepEqual(op.resolveVoicePauseMs(0.1, false), { seconds: 0.1, delayMs: 100 });
  assert.deepEqual(op.resolveVoicePauseMs(2.0, false), { seconds: 2.0, delayMs: 2000 });
  assert.deepEqual(op.resolveVoicePauseMs(5.5, true), { seconds: 2.0, delayMs: 2000 });
  assert.deepEqual(op.resolveVoicePauseMs(-1, false), { seconds: 0.1, delayMs: 100 });
  assert.deepEqual(op.resolveVoicePauseMs('invalid', false), { seconds: 0.7, delayMs: 700 });
  assert.match(widgetSrc, /<option value="copilot">Microsoft Copilot \/ Azure AI<\/option>/);
  assert.match(widgetSrc, /id="gcbKeySectionCopilot"/);
});

test('providers module resolves Microsoft Copilot GitHub Models and Azure OpenAI headers cleanly', async () => {
  const { PROVIDER_MODELS, DEFAULT_COPILOT_ENDPOINT, resolveCopilotRequestConfig, resolveCustomEndpointRequestConfig } = await import('../src/chatbot/providers.js');
  assert.ok(Array.isArray(PROVIDER_MODELS.copilot) && PROVIDER_MODELS.copilot.length >= 4);
  assert.ok(Array.isArray(PROVIDER_MODELS.custom) && PROVIDER_MODELS.custom.length >= 1);

  const customCfg = resolveCustomEndpointRequestConfig('sk-custom-1', 'deepseek-chat', 'https://api.deepseek.com/v1');
  assert.equal(customCfg.endpoint, 'https://api.deepseek.com/v1/chat/completions');
  assert.equal(customCfg.model, 'deepseek-chat');
  assert.equal(customCfg.headers.Authorization, 'Bearer sk-custom-1');

  const localCustom = resolveCustomEndpointRequestConfig('', 'local-qwen', 'http://localhost:8000/v1/chat/completions');
  assert.equal(localCustom.endpoint, 'http://localhost:8000/v1/chat/completions');
  assert.equal(localCustom.headers.Authorization, undefined);

  const ghCfg = resolveCopilotRequestConfig('github_pat_123', 'gpt-4o', '');
  assert.equal(ghCfg.endpoint, DEFAULT_COPILOT_ENDPOINT);
  assert.equal(ghCfg.isAzureOpenAi, false);
  assert.equal(ghCfg.headers.Authorization, 'Bearer github_pat_123');
  assert.equal(ghCfg.headers['api-key'], undefined);

  const azUrl = 'https://my-res.openai.azure.com/openai/deployments/gpt4o/chat/completions?api-version=2024-08-01-preview';
  const azCfg = resolveCopilotRequestConfig('az_secret_456', 'gpt-4o', azUrl);
  assert.equal(azCfg.endpoint, azUrl);
  assert.equal(azCfg.isAzureOpenAi, true);
  assert.equal(azCfg.headers['api-key'], 'az_secret_456');
  assert.equal(azCfg.headers.Authorization, undefined);
});

test('data-tools live news topic extractor handles typos and parses RSS items cleanly', async () => {
  const { extractNewsQueryTopic, parseRssHeadlines } = await import('../src/bg/data-tools.js');
  assert.equal(extractNewsQueryTopic('TODAYS NEW RELATED TO SPROT'), 'sports');
  assert.equal(extractNewsQueryTopic('TODAYS NEWS RELATED TO SPROT'), 'sports');
  assert.equal(extractNewsQueryTopic('/news artificial intelligence'), 'artificial intelligence');
  assert.equal(extractNewsQueryTopic('latest headlines'), 'top headlines');

  const sampleRss = `<rss><channel><item><title><![CDATA[Finals Tonight]]></title><link>https://example.com/finals</link><pubDate>Tue, 15 Dec 2026 05:00:00 GMT</pubDate><source>ESPN</source></item></channel></rss>`;
  const items = parseRssHeadlines(sampleRss, 5);
  assert.equal(items.length, 1);
  assert.deepEqual(items[0], {
    title: 'Finals Tonight',
    link: 'https://example.com/finals',
    pubDate: 'Tue, 15 Dec 2026 05:00:00 GMT',
    source: 'ESPN',
  });

  const widgetSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'chatbot-widget.js'), 'utf8');
  assert.match(widgetSrc, /headM = line\.match\(\/\^\(#\{1,6\}\)/);
  assert.match(widgetSrc, /\.gcb-h4,\s*\.gcb-h5,\s*\.gcb-h6/);
  assert.match(widgetSrc, /liveToolRawText/);

  const op = require('../src/ai-operator.js');
  assert.deepEqual(op.parseInspectElementCommand('check for payload text and find the element'), {
    mode: 'find-text',
    query: 'payload',
    autoClick: false,
  });
  assert.deepEqual(op.parseInspectElementCommand('find payload text and expand'), {
    mode: 'find-text',
    query: 'payload',
    autoClick: true,
  });

  const bgSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'background.js'), 'utf8');
  assert.match(bgSrc, /args:\s*\[String\(msg\.op \|\| ''\),\s*String\(msg\.selector \|\| ''\),\s*msg\.value \?\? null\]/);

  const { pageElementAction, pageFindTextElements, pageFillField } = require('../src/bg/operator-actions.js');
  assert.match(pageElementAction.toString(), /revealedText/);
  assert.match(pageElementAction.toString(), /revealedJson/);
  assert.equal(typeof pageFindTextElements, 'function');
  assert.match(pageFillField.toString(), /collectInputsDeep/);

  assert.deepEqual(op.parseFillCommand('make the strat date and end date both to 15-12-2026'), {
    fillUrl: null,
    pairs: [
      { fq: 'start date', fv: '15-12-2026' },
      { fq: 'end date', fv: '15-12-2026' },
    ],
    shouldSubmit: false,
  });
  assert.deepEqual(op.parseFillCommand('change the start date 15-12-2026'), {
    fillUrl: null,
    pairs: [{ fq: 'start date', fv: '15-12-2026' }],
    shouldSubmit: false,
  });
  assert.deepEqual(op.parseFillCommand('fill the endate to 15-12-2026'), {
    fillUrl: null,
    pairs: [{ fq: 'enddate', fv: '15-12-2026' }],
    shouldSubmit: false,
  });
  assert.deepEqual(op.parseFillCommand('i wan to to change the end date to 12-12-2026'), {
    fillUrl: null,
    pairs: [{ fq: 'end date', fv: '12-12-2026' }],
    shouldSubmit: false,
  });
  assert.deepEqual(op.parseFillCommand('fill the 2nd calender date to 12-12-2026'), {
    fillUrl: null,
    pairs: [{ fq: '2nd date', fv: '12-12-2026' }],
    shouldSubmit: false,
  });
  assert.match(pageFillField.toString(), /wantEnd/);
  assert.match(pageFillField.toString(), /ordMap/);
});
