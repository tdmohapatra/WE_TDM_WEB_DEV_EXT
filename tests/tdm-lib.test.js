/* Unit tests for tdm-lib.js — run with: node --test tests/ */
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../tdm-lib.js');

test('percentiles computes p50/p95/p99 and handles empty input', () => {
  const p = L.percentiles([10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
  assert.equal(p.count, 10);
  assert.equal(p.min, 10);
  assert.equal(p.max, 100);
  assert.equal(p.avg, 55);
  assert.equal(p.p50, 50);
  assert.equal(p.p95, 100);
  assert.equal(p.p99, 100);
  assert.equal(L.percentiles([]).count, 0);
  assert.equal(L.percentiles([null, 'x', 5]).count, 1);
});

test('normalizeEndpoint collapses ids, uuids and hashes', () => {
  assert.equal(L.normalizeEndpoint('https://api.x.com/users/123/orders/456?x=1'), 'https://api.x.com/users/:id/orders/:id');
  assert.equal(L.normalizeEndpoint('https://api.x.com/items/550e8400-e29b-41d4-a716-446655440000'), 'https://api.x.com/items/:uuid');
  assert.equal(L.normalizeEndpoint('https://api.x.com/blob/deadbeefdeadbeefdeadbeef'), 'https://api.x.com/blob/:hash');
  assert.equal(L.normalizeEndpoint('not a url /x/12'), 'not a url /x/:id');
});

test('endpointStats groups by method + normalized path', () => {
  const reqs = [
    { type: 'fetch', method: 'GET', url: 'https://a.com/u/1', responseTime: 100, statusCode: 200 },
    { type: 'fetch', method: 'GET', url: 'https://a.com/u/2', responseTime: 300, statusCode: 500 },
    { type: 'xhr', method: 'POST', url: 'https://a.com/u', responseTime: 50, statusCode: 201 },
    { type: 'dom-event', method: 'CLICK', url: 'https://a.com' },
  ];
  const s = L.endpointStats(reqs);
  assert.equal(s.length, 2);
  const get = s.find((x) => x.method === 'GET');
  assert.equal(get.count, 2);
  assert.equal(get.errors, 1);
  assert.equal(get.errorRate, 50);
  assert.equal(get.endpoint, 'https://a.com/u/:id');
});

test('detectRegressions flags slower endpoints over threshold', () => {
  const base = [{ key: 'GET https://a/x', p50: 100 }];
  const cur = [{ key: 'GET https://a/x', p50: 160 }, { key: 'GET https://a/y', p50: 10 }];
  const r = L.detectRegressions(cur, base, 30);
  assert.equal(r.length, 1);
  assert.equal(r[0].deltaPct, 60);
});

test('jsonPath supports keys, indexes, wildcards, slices, unions and descent', () => {
  const doc = { store: { book: [{ title: 'A', price: 1 }, { title: 'B', price: 2 }, { title: 'C', price: 3 }], bicycle: { color: 'red' } }, 'odd key': 7 };
  assert.deepEqual(L.jsonPath(doc, '$.store.book[0].title'), ['A']);
  assert.deepEqual(L.jsonPath(doc, '$.store.book[*].price'), [1, 2, 3]);
  assert.deepEqual(L.jsonPath(doc, '$.store.book[-1].title'), ['C']);
  assert.deepEqual(L.jsonPath(doc, '$.store.book[0:2].title'), ['A', 'B']);
  assert.deepEqual(L.jsonPath(doc, "$['odd key']"), [7]);
  assert.deepEqual(L.jsonPath(doc, '$..color'), ['red']);
  assert.deepEqual(L.jsonPath(doc, '$..price').sort(), [1, 2, 3]);
  assert.deepEqual(L.jsonPath(doc, "$.store.book[0]['title','price']"), ['A', 1]);
  assert.deepEqual(L.jsonPath(doc, '$'), [doc]);
  assert.deepEqual(L.jsonPath(doc, '$.missing.deep'), []);
  assert.deepEqual(L.jsonPath([1, 2], '$[1]'), [2]);
});

test('validateSchema reports type, required, enum, nested and array errors', () => {
  const schema = { type: 'object', required: ['id', 'name'], properties: { id: { type: 'integer' }, name: { type: 'string', minLength: 2 }, tags: { type: 'array', items: { type: 'string' } }, status: { enum: ['on', 'off'] } } };
  assert.equal(L.validateSchema({ id: 1, name: 'ok', tags: ['a'], status: 'on' }, schema).length, 0);
  const errs = L.validateSchema({ id: 'x', tags: ['a', 2], status: 'maybe' }, schema);
  const msgs = errs.map((e) => e.path + ' ' + e.message);
  assert.ok(msgs.some((m) => m.startsWith('$.id expected integer')));
  assert.ok(msgs.some((m) => m.startsWith('$.name required')));
  assert.ok(msgs.some((m) => m.startsWith('$.tags[1] expected string')));
  assert.ok(msgs.some((m) => m.includes('enum')));
});

test('contractValidate matches templated paths and validates response schema', () => {
  const spec = {
    openapi: '3.0.0',
    servers: [{ url: 'https://api.example.com/v1' }],
    paths: { '/users/{id}': { get: { responses: { 200: { content: { 'application/json': { schema: { $ref: '#/components/schemas/User' } } } } } } } },
    components: { schemas: { User: { type: 'object', required: ['id'], properties: { id: { type: 'integer' } } } } },
  };
  const ok = L.contractValidate(spec, { method: 'GET', url: 'https://api.example.com/v1/users/42', statusCode: 200, responseBody: { id: 42 } });
  assert.equal(ok.matched, true);
  assert.equal(ok.errors.length, 0);
  const bad = L.contractValidate(spec, { method: 'GET', url: 'https://api.example.com/v1/users/42', statusCode: 200, responseBody: '{"id":"nope"}' });
  assert.equal(bad.errors.length, 1);
  const nomatch = L.contractValidate(spec, { method: 'GET', url: 'https://api.example.com/v1/other', statusCode: 200, responseBody: {} });
  assert.equal(nomatch.matched, false);
  const nostatus = L.contractValidate(spec, { method: 'GET', url: 'https://api.example.com/v1/users/1', statusCode: 404, responseBody: {} });
  assert.ok(nostatus.errors[0].message.includes('404'));
});

test('parseCurl handles headers, data, methods, quoting and line continuations', () => {
  const r = L.parseCurl(`curl -X POST 'https://api.x.com/login?x=1' \\
  -H 'Content-Type: application/json' \\
  -H "Authorization: Bearer abc" \\
  --data-raw '{"user":"a b","pw":"it'\\''s"}' --compressed`);
  assert.equal(r.method, 'POST');
  assert.equal(r.url, 'https://api.x.com/login?x=1');
  assert.equal(r.headers['Content-Type'], 'application/json');
  assert.equal(r.headers.Authorization, 'Bearer abc');
  assert.equal(r.body, '{"user":"a b","pw":"it\'s"}');
  const g = L.parseCurl('curl https://x.com/a -d foo=bar -u me:pw');
  assert.equal(g.method, 'POST');
  assert.equal(g.body, 'foo=bar');
  assert.equal(g.headers.Authorization, 'Basic ' + Buffer.from('me:pw').toString('base64'));
  assert.throws(() => L.parseCurl('wget http://x'));
});

test('importPostman flattens folders and converts url objects', () => {
  const col = { info: { name: 'C' }, variable: [{ key: 'base', value: 'https://x' }], item: [
    { name: 'F', item: [{ name: 'r1', request: { method: 'post', url: { raw: '{{base}}/a', host: ['{{base}}'], path: ['a'] }, header: [{ key: 'X-A', value: '1' }, { key: 'X-B', value: '2', disabled: true }], body: { mode: 'raw', raw: '{"k":1}' } } }] },
    { name: 'r2', request: 'https://x/b' },
  ] };
  const out = L.importPostman(col);
  assert.equal(out.name, 'C');
  assert.equal(out.requests.length, 2);
  assert.equal(out.requests[0].folder, 'F');
  assert.equal(out.requests[0].method, 'POST');
  assert.deepEqual(out.requests[0].headers, { 'X-A': '1' });
  assert.equal(out.requests[0].body, '{"k":1}');
  assert.equal(out.requests[1].url, 'https://x/b');
  assert.equal(out.variables.base, 'https://x');
});

test('importOpenApi expands paths into requests with example bodies', () => {
  const spec = { openapi: '3.0.0', info: { title: 'T' }, servers: [{ url: 'https://api/v1/' }], paths: { '/pets/{id}': { get: { summary: 'Get pet' }, post: { operationId: 'addPet', requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { name: { type: 'string' }, age: { type: 'integer' } } } } } } } } } };
  const out = L.importOpenApi(spec);
  assert.equal(out.requests.length, 2);
  assert.equal(out.requests[0].url, 'https://api/v1/pets/{{id}}');
  assert.equal(out.requests[1].method, 'POST');
  assert.deepEqual(JSON.parse(out.requests[1].body), { name: 'string', age: 0 });
});

test('importInsomnia reads request resources', () => {
  const doc = { _type: 'export', resources: [{ _id: 'g', _type: 'request_group', name: 'G' }, { _id: 'r', _type: 'request', parentId: 'g', name: 'R', method: 'get', url: 'https://x', headers: [{ name: 'A', value: 'b' }], body: { text: 'hi' } }] };
  const out = L.importInsomnia(doc);
  assert.equal(out.requests[0].folder, 'G');
  assert.equal(out.requests[0].method, 'GET');
  assert.equal(out.requests[0].body, 'hi');
});

test('detectImportFormat recognises known formats', () => {
  assert.equal(L.detectImportFormat('curl https://x'), 'curl');
  assert.equal(L.detectImportFormat('{"log":{"entries":[]}}'), 'har');
  assert.equal(L.detectImportFormat('{"info":{},"item":[]}'), 'postman');
  assert.equal(L.detectImportFormat('{"openapi":"3.0.0"}'), 'openapi');
  assert.equal(L.detectImportFormat('{"_type":"export","resources":[]}'), 'insomnia');
  assert.equal(L.detectImportFormat('nope'), 'unknown');
});

test('toCsv escapes commas and quotes; toMarkdown and toJUnit produce valid output', () => {
  const csv = L.toCsv([{ type: 'fetch', method: 'GET', url: 'https://x/a?b=1,2', statusCode: 200, responseBody: 'x"y', timestamp: 0 }]);
  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[1].includes('"https://x/a?b=1,2"'));
  const md = L.toMarkdown([{ type: 'fetch', method: 'GET', url: 'https://x/a|b', statusCode: 200, responseTime: 10 }], 'T');
  assert.ok(md.startsWith('# T'));
  assert.ok(md.includes('a\\|b'));
  const xml = L.toJUnit([{ name: 'a<b', passed: true, timeMs: 10 }, { name: 'c', passed: false, message: 'bad "x"' }]);
  assert.ok(xml.includes('tests="2" failures="1"'));
  assert.ok(xml.includes('a&lt;b'));
  assert.ok(xml.includes('message="bad &quot;x&quot;"'));
});

test('detectSensitiveData finds tokens and masks them; luhn validates cards', () => {
  const text = 'token eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U key AKIAIOSFODNN7EXAMPLE card 4111111111111111 bad 4111111111111112 mail a@b.co';
  const f = L.detectSensitiveData(text);
  const types = f.map((x) => x.type);
  assert.ok(types.includes('JWT'));
  assert.ok(types.includes('AWS Access Key'));
  assert.ok(types.includes('Credit Card'));
  assert.ok(types.includes('Email'));
  assert.equal(f.filter((x) => x.type === 'Credit Card').length, 1);
  assert.ok(f.find((x) => x.type === 'JWT').masked.includes('•'));
  const masked = L.maskSensitiveText(text);
  assert.ok(!masked.includes('AKIAIOSFODNN7EXAMPLE'));
  assert.ok(L.redactPII('mail a@b.co').includes('[REDACTED EMAIL]'));
  assert.equal(L.luhn('4111111111111111'), true);
  assert.equal(L.luhn('4111111111111112'), false);
});

test('checkSecurityHeaders flags missing headers, cookie flags and CORS misconfig', () => {
  const f = L.checkSecurityHeaders({ 'content-type': 'text/html', 'set-cookie': 'sid=1; Path=/', 'access-control-allow-origin': '*', 'access-control-allow-credentials': 'true', 'x-powered-by': 'Express' }, 'https://x.com/');
  const ids = f.map((x) => x.id);
  for (const id of ['hsts', 'csp', 'xfo', 'xcto', 'cors-cred', 'cookie-secure', 'cookie-httponly', 'cookie-samesite', 'powered-by']) assert.ok(ids.includes(id), 'missing ' + id);
  const ok = L.checkSecurityHeaders({ 'content-type': 'application/json', 'strict-transport-security': 'max-age=1', 'x-content-type-options': 'nosniff' }, 'https://x.com/api');
  assert.equal(ok.length, 0);
});

test('securityAudit scores and sorts findings by severity', () => {
  const reqs = [
    { id: 1, type: 'fetch', method: 'GET', url: 'http://api.x.com/data?api_key=supersecret123', requestHeaders: {}, responseHeaders: {}, responseBody: { password: 'hunter22' }, statusCode: 200 },
    { id: 2, type: 'fetch', method: 'GET', url: 'https://api.x.com/ok', requestHeaders: { Authorization: 'Bearer eyJhbGciOiJub25lIn0.eyJleHAiOjF9.' }, responseHeaders: { 'strict-transport-security': 'x', 'x-content-type-options': 'nosniff' }, responseBody: {}, statusCode: 200 },
  ];
  const a = L.securityAudit(reqs, 'https://app.x.com');
  assert.ok(a.findings.length >= 4);
  assert.ok(a.score < 100);
  assert.ok(L.severityRank(a.findings[0].severity) >= L.severityRank(a.findings[a.findings.length - 1].severity));
  assert.ok(a.findings.some((f) => f.title.includes('alg=none')));
  assert.ok(a.findings.some((f) => f.title.includes('Expired JWT')));
  assert.ok(a.findings.some((f) => f.title.includes('plain HTTP')));
  assert.ok(a.findings.some((f) => f.title.includes('passed in URL query')));
});

test('lineDiff and jsonDiff produce minimal edits', () => {
  const d = L.lineDiff('a\nb\nc', 'a\nx\nc');
  assert.deepEqual(d.map((x) => x.type), ['eq', 'del', 'add', 'eq']);
  const j = L.jsonDiff({ a: 1, b: { c: 2 }, d: [1, 2] }, { a: 1, b: { c: 3 }, d: [1], e: 5 });
  const paths = j.map((x) => x.path + ':' + x.type).sort();
  assert.deepEqual(paths, ['$.b.c:changed', '$.d[1]:removed', '$.e:added']);
});

test('evalAssertions evaluates every assertion type', () => {
  const res = { status: 200, timeMs: 120, headers: { 'Content-Type': 'application/json' }, body: '{"items":[1,2,3],"user":{"name":"Ann"}}' };
  const out = L.evalAssertions(res, [
    { type: 'status', value: 200 }, { type: 'statusRange', min: 200, max: 299 }, { type: 'timeBelow', value: 500 },
    { type: 'bodyContains', value: 'Ann' }, { type: 'headerExists', name: 'content-type' }, { type: 'headerEquals', name: 'content-type', value: 'application/json' },
    { type: 'jsonPathExists', path: '$.user.name' }, { type: 'jsonPathEquals', path: '$.user.name', value: 'Ann' }, { type: 'jsonPathType', path: '$.items', value: 'array' },
    { type: 'jsonPathCount', path: '$.items', value: 3 }, { type: 'isJson' }, { type: 'schema', schema: { type: 'object', required: ['items'] } },
    { type: 'status', value: 404 }, { type: 'jsonPathEquals', path: '$.user.name', value: 'Bob' },
  ]);
  assert.equal(out.filter((a) => a.passed).length, 12);
  assert.equal(out.filter((a) => !a.passed).length, 2);
  assert.equal(L.describeAssertion({ type: 'timeBelow', value: 5 }), 'time < 5 ms');
});

test('extractVars, substituteVars and findMissingVars chain requests', () => {
  const vars = L.extractVars({ status: 201, headers: { 'X-Id': '9' }, body: '{"token":"abc","nested":{"id":5}}' }, [
    { name: 'tok', source: 'json', path: '$.token' }, { name: 'xid', source: 'header', path: 'x-id' }, { name: 'st', source: 'status' }, { name: 'nid', source: 'json', path: '$.nested.id' }, { name: 'rx', source: 'regex', path: '"token":"(\\w+)"' },
  ]);
  assert.deepEqual(vars, { tok: 'abc', xid: '9', st: '201', nid: '5', rx: 'abc' });
  assert.equal(L.substituteVars('Bearer {{tok}} / {{ missing }}', vars), 'Bearer abc / {{ missing }}');
  assert.ok(/^\d+$/.test(L.substituteVars('{{$timestamp}}', {})));
  assert.deepEqual(L.findMissingVars('{{a}} {{b}} {{$guid}} {{a}}', { a: 1 }), ['b']);
});

test('buildDependencyGraph links page → script → domain', () => {
  const g = L.buildDependencyGraph([
    { type: 'fetch', method: 'GET', url: 'https://api.x.com/a', requestHeaders: { authorization: 'Bearer t' }, initiator: { file: 'https://app.x.com/static/app.js?v=1' }, responseTime: 10, statusCode: 200 },
    { type: 'fetch', method: 'POST', url: 'https://cdn.y.com/b', requestHeaders: {}, responseTime: 20, statusCode: 500 },
  ], 'https://app.x.com');
  const ids = g.nodes.map((n) => n.id);
  assert.ok(ids.includes('https://api.x.com') && ids.includes('file:app.js') && ids.includes('https://cdn.y.com'));
  assert.equal(g.nodes.find((n) => n.id === 'https://api.x.com').auth, true);
  assert.equal(g.nodes.find((n) => n.id === 'https://cdn.y.com').type, 'third-party');
  assert.ok(g.edges.some((e) => e.from === 'file:app.js' && e.to === 'https://api.x.com'));
  assert.equal(g.edges.find((e) => e.to === 'https://cdn.y.com').errors, 1);
});

test('developer utilities: base64, uuid, cron, sql, color, status, timestamp, regex', () => {
  assert.equal(L.base64Decode(L.base64Encode('héllo ✓')), 'héllo ✓');
  assert.match(L.uuidv4(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(L.cronExplain('0 9 * * 1-5'), 'At 09:00, on Mon through Fri.');
  assert.equal(L.cronExplain('*/15 * * * *'), 'At every 15 minutes.');
  assert.equal(L.cronExplain('@daily'), 'At 00:00.');
  assert.throws(() => L.cronExplain('bad'));
  const sql = L.formatSql('select a, b from t where x=1 and y=2 order by a');
  assert.equal(sql.split('\n')[0], 'SELECT a,');
  assert.ok(sql.includes('\nWHERE'));
  assert.ok(sql.includes('\n  AND'));
  const c = L.colorConvert('#ff0000');
  assert.equal(c.rgb, 'rgb(255, 0, 0)');
  assert.equal(c.hsl, 'hsl(0, 100%, 50%)');
  assert.equal(L.colorConvert('hsl(120, 100%, 50%)').hex, '#00ff00');
  assert.equal(L.colorConvert('rgba(0,0,0,0.5)').hexa, '#00000080');
  assert.equal(L.colorConvert('nope'), null);
  assert.equal(L.httpStatusRef(404).text, 'Not Found');
  assert.equal(L.httpStatusRef(999), null);
  const t = L.timestampInfo('1700000000');
  assert.equal(t.iso, '2023-11-14T22:13:20.000Z');
  assert.equal(L.timestampInfo('garbage'), null);
  const r = L.regexTest('(\\d+)-(\\d+)', 'g', '1-2 and 30-40');
  assert.equal(r.count, 2);
  assert.deepEqual(r.matches[1].groups, ['30', '40']);
  assert.ok(L.regexTest('(', '', 'x').error);
});

test('markdownToHtml renders headings, lists, tables, code and escapes HTML', () => {
  const html = L.markdownToHtml('# T\n\n- a **b**\n- <script>x</script>\n\n| h1 | h2 |\n|---|---|\n| 1 | 2 |\n\n```js\nlet a = 1 < 2;\n```');
  assert.ok(html.includes('<h3 class="md-h">T</h3>'));
  assert.ok(html.includes('<ul>') && html.includes('<strong>b</strong>'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes('<table class="md-table">') && html.includes('<td>2</td>'));
  assert.ok(html.includes('<pre class="md-code"><code>let a = 1 &lt; 2;</code></pre>'));
});

test('debugReport and sessionCompare summarise captures', () => {
  const a = [{ id: 1, type: 'fetch', method: 'GET', url: 'https://x/u/1', responseTime: 1500, statusCode: 500, error: 'boom', requestHeaders: {}, responseHeaders: {} }];
  const md = L.debugReport(a, 'https://x');
  assert.ok(md.includes('## Failed requests') && md.includes('## Slow requests') && md.includes('Server errors'));
  const cmp = L.sessionCompare(a, [{ id: 2, type: 'fetch', method: 'GET', url: 'https://x/u/2', responseTime: 100, statusCode: 200 }]);
  assert.equal(cmp.rows.length, 1);
  assert.equal(cmp.rows[0].deltaP50, -1400);
  assert.equal(cmp.totals.errorsA, 1);
});

test('decodeJwtPayload returns claims plus alg', () => {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ sub: '1', exp: 2 })).toString('base64url');
  const p = L.decodeJwtPayload(`${header}.${payload}.sig`);
  assert.equal(p.sub, '1');
  assert.equal(p.alg, 'HS256');
  assert.equal(L.decodeJwtPayload('nope'), null);
});

test('exportHar and importHar round-trip HAR 1.2 entries', () => {
  const reqs = [
    { id: 'r1', method: 'POST', url: 'https://api.example.com/items', requestHeaders: { 'content-type': 'application/json' }, requestBody: '{"a":1}', statusCode: 201, statusText: 'Created', responseHeaders: { 'x-id': '42' }, responseBody: '{"ok":true}', responseTime: 120, timestamp: 1700000000000 },
  ];
  const har = L.exportHar(reqs);
  assert.equal(har.log.version, '1.2');
  assert.equal(L.detectImportFormat(JSON.stringify(har)), 'har');
  const imported = L.importHar(har);
  assert.equal(imported.length, 1);
  assert.equal(imported[0].method, 'POST');
  assert.equal(imported[0].url, 'https://api.example.com/items');
  assert.equal(imported[0].statusCode, 201);
  assert.equal(imported[0].responseTime, 120);
});

test('compareRequests detects status, latency regressions, and JSON body diffs', () => {
  const a = { statusCode: 200, responseTime: 100, responseBody: { ok: true, count: 1 } };
  const b = { statusCode: 500, responseTime: 250, responseBody: { ok: false, count: 2 } };
  const diff = L.compareRequests(a, b);
  assert.equal(diff.statusChanged, true);
  assert.equal(diff.statusRegression, true);
  assert.equal(diff.latencyRegression, true);
  assert.equal(diff.latencyDeltaMs, 150);
  assert.equal(diff.bodyDiff.kind, 'json');
  assert.ok(diff.bodyDiff.changes.length > 0);
});
