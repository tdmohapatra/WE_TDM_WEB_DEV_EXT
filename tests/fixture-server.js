/* Local HTTP fixture server used by the end-to-end test.
   Serves a page that fires a realistic mix of fetch / XHR traffic. */
const http = require('node:http');

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><title>TDM Fixture</title></head>
<body>
<h1>TDM fixture page</h1>
<p id="status">loading</p>
<form id="f"><input id="name" name="name" placeholder="name"/><select id="sel"><option>a</option><option>b</option></select><button id="go" type="button">Go</button></form>
<p><span id="late" hidden>Late content</span></p>
<div id="host"></div><p id="shadowOut">shadow:0</p>
<label><input type="checkbox" id="agree" name="agree"/> I agree</label>
<p><a id="next" href="/page2">Next page</a></p>
<img src="/img.png" alt=""/>
<table id="auditTable"><thead><tr><th>k</th><th>v</th></tr></thead><tbody id="auditRows"><tr><td>1</td><td>2</td></tr></tbody></table>
<div id="dateFilter">
  <label for="audit-filter-from">From Date</label><input type="date" id="audit-filter-from" value="2026-12-14"/>
  <label for="audit-filter-to">To Date</label><input type="date" id="audit-filter-to" value="2026-12-14"/>
  <button id="auditApply" type="button">Apply</button>
</div>
<script>
(() => {
  const fromEl = document.getElementById('audit-filter-from');
  const toEl = document.getElementById('audit-filter-to');
  const state = { from: fromEl.value, to: toEl.value };
  // Simulate React _valueTracker controlled input behavior
  [fromEl, toEl].forEach((inp) => {
    let tracked = inp.value;
    inp._valueTracker = { getValue: () => tracked, setValue: (v) => { tracked = String(v); } };
    inp.addEventListener('input', () => {
      if (tracked !== inp.value) {
        tracked = inp.value;
        state[inp.id.endsWith('from') ? 'from' : 'to'] = inp.value;
      }
    });
  });
  document.getElementById('auditApply').addEventListener('click', () => {
    document.getElementById('auditRows').innerHTML = '<tr><td>filtered:' + state.from + '</td><td>' + state.to + '</td></tr>';
  });
})();
</script>
<script>
/* shadow DOM component + late-appearing element for the automation tests */
const sr = document.getElementById('host').attachShadow({ mode: 'open' });
sr.innerHTML = '<button id="sbtn">Shadow button</button>';
let shadowClicks = 0;
sr.getElementById('sbtn').addEventListener('click', () => { document.getElementById('shadowOut').textContent = 'shadow:' + (++shadowClicks); });
document.getElementById('go').addEventListener('click', () => { setTimeout(() => { const l = document.getElementById('late'); l.hidden = false; l.textContent = 'Late content ' + document.getElementById('name').value; }, 600); });
</script>
<script>
(async () => {
  const results = [];
  const j = (u, o) => fetch(u, o).then(r => r.json().catch(() => null)).catch(e => ({ err: String(e) }));
  results.push(await j('/api/users/1'));
  results.push(await j('/api/users/2'));
  results.push(await j('/api/users', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI0MiIsImV4cCI6MTAwMDAwMDAwMH0.c2ln' }, body: JSON.stringify({ name: 'Ann', email: 'ann@example.com' }) }));
  results.push(await j('/api/missing'));
  results.push(await j('/api/boom'));
  results.push(await j('/api/slow'));
  results.push(await j('/api/redirect'));
  results.push(await j('/api/secret?api_key=supersecretvalue123'));
  await new Promise((res) => { const x = new XMLHttpRequest(); x.open('GET', '/api/xhr'); x.setRequestHeader('X-Test', '1'); x.onloadend = res; x.send(); });
  await new Promise((res) => { const x = new XMLHttpRequest(); x.open('PUT', '/api/users/7'); x.setRequestHeader('Content-Type', 'application/json'); x.onloadend = res; x.send(JSON.stringify({ a: 1 })); });
  document.getElementById('status').textContent = 'done:' + results.length;
  window.__fixtureDone = true;
})();
document.getElementById('go').addEventListener('click', () => { fetch('/api/click').catch(() => {}); });
</script></body></html>`;

const PAGE2 = (q) => `<!doctype html><html><head><meta charset="utf-8"><title>TDM Fixture 2</title></head>
<body><h1>Second page</h1>
<form id="f2" method="get" action="/page2"><input id="q" name="q" placeholder="search"/></form>
<p id="echo">q=${String(q || '').replace(/[<>&]/g, '')}</p>
<iframe id="fr" src="/frame" title="child frame" width="300" height="80"></iframe>
<p id="frameOut">frame:none</p>
<script>window.addEventListener('message', (e) => { if (e.data && e.data.fromFrame) document.getElementById('frameOut').textContent = 'frame:' + e.data.fromFrame; });</script>
</body></html>`;
const FRAME = `<!doctype html><html><body><button id="fbtn">Frame button</button><script>document.getElementById('fbtn').addEventListener('click', () => parent.postMessage({ fromFrame: 'clicked' }, '*'));</script></body></html>`;

function start(port = 0) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const send = (code, body, headers = {}) => { res.writeHead(code, { 'Content-Type': 'application/json', ...headers }); res.end(typeof body === 'string' ? body : JSON.stringify(body)); };
    if (url.pathname === '/') { res.writeHead(200, { 'Content-Type': 'text/html', 'Set-Cookie': 'sid=abc123; Path=/' }); return res.end(PAGE); }
    if (url.pathname === '/page2') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end(PAGE2(url.searchParams.get('q'))); }
    if (url.pathname === '/frame') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end(FRAME); }
    if (url.pathname === '/img.png') { res.writeHead(200, { 'Content-Type': 'image/png' }); return res.end(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')); }
    if (/^\/api\/users\/\d+$/.test(url.pathname)) return send(200, { id: Number(url.pathname.split('/').pop()), name: 'User', email: 'user@example.com', tags: ['a', 'b'], nested: { token: 'tok_123456789012345678' } }, { 'X-Content-Type-Options': 'nosniff' });
    if (url.pathname === '/api/users' && req.method === 'POST') { let b = ''; req.on('data', (c) => { b += c; }); req.on('end', () => send(201, { created: true, received: JSON.parse(b || '{}') })); return; }
    if (url.pathname === '/api/missing') return send(404, { error: 'not found' });
    if (url.pathname === '/api/boom') return send(500, { error: 'boom', stack: 'Error: boom\n    at handler (server.js:1:1)' });
    if (url.pathname === '/api/slow') return setTimeout(() => send(200, { slow: true }), 700);
    if (url.pathname === '/api/redirect') { res.writeHead(302, { Location: '/api/users/9' }); return res.end(); }
    if (url.pathname === '/api/secret') return send(200, { ok: true, card: '4111111111111111' }, { 'Server': 'nginx/1.2.3', 'X-Powered-By': 'Express' });
    if (url.pathname === '/api/xhr') return send(200, { xhr: true }, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Credentials': 'true' });
    if (url.pathname === '/api/click') return send(200, { clicked: true });
    if (url.pathname === '/api/echo') { let b = ''; req.on('data', (c) => { b += c; }); req.on('end', () => send(200, { method: req.method, body: b, headers: req.headers })); return; }
    send(404, { error: 'nope' });
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({ server, port: server.address().port })));
}

module.exports = { start };
if (require.main === module) start(Number(process.argv[2]) || 4567).then(({ port }) => console.log('fixture server on http://127.0.0.1:' + port));
