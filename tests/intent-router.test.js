/* 200+ natural-language regression test suite for src/agent/local-intent-router.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

async function loadRouter() {
  const modPath = path.join(__dirname, '..', 'src', 'agent', 'local-intent-router.js');
  return import(pathToFileURL(modPath).href);
}

const CASES = [
  // Security audits (30)
  ['Check the security issues', 'security_audit'],
  ['Check the security issue with', 'security_audit'],
  ['Check the security issue for the login apis', 'security_audit'],
  ['Check security issues for login APIs', 'security_audit'],
  ['Check the login API for vulnerabilities', 'security_audit'],
  ['Find security vulnerabilities on auth endpoint', 'security_audit'],
  ['Scan login api for XSS issues', 'security_audit'],
  ['Check CSRF protection on forms', 'security_audit'],
  ['Check CORS headers on api', 'security_audit'],
  ['Inspect JWT token security', 'security_audit'],
  ['Check for leaked secrets in traffic', 'security_audit'],
  ['Check for exposed tokens on login', 'security_audit'],
  ['Find PII leaks in responses', 'security_audit'],
  ['Check cookie flags for auth', 'security_audit'],
  ['Audit security headers', 'security_audit'],
  ['Check CSP header security', 'security_audit'],
  ['Check HSTS configuration', 'security_audit'],
  ['Check for SQL injection risks', 'security_audit'],
  ['Check OWASP issues on checkout api', 'security_audit'],
  ['Please check security issues for payment APIs', 'security_audit'],
  ['chech securty isues for login api', 'security_audit'],
  ['Check vulnerabilty on signup endpoint', 'security_audit'],
  ['Scan auth API for security risks', 'security_audit'],
  ['Show security weaknesses for user api', 'security_audit'],
  ['List security issues in captured traffic', 'security_audit'],
  ['Review security of POST /api/login', 'security_audit'],
  ['Analyze security headers for this page', 'security_audit'],
  ['Check if any secret is exposed in APIs', 'security_audit'],
  ['Inspect insecure headers on api', 'security_audit'],
  ['Check token leak vulnerabilities', 'security_audit'],

  // Network inspection (30)
  ['Check login API errors', 'network_inspection'],
  ['Show failed login requests', 'network_inspection'],
  ['List all failed API calls', 'network_inspection'],
  ['Show 500 errors', 'network_inspection'],
  ['Show 404 requests', 'network_inspection'],
  ['Find 422 validation errors on user api', 'network_inspection'],
  ['Check 4xx errors on checkout endpoint', 'network_inspection'],
  ['Show 5xx server errors', 'network_inspection'],
  ['Show slow API requests', 'network_inspection'],
  ['Find high latency endpoints', 'network_inspection'],
  ['Check failed XHR calls', 'network_inspection'],
  ['List failing fetch requests', 'network_inspection'],
  ['Show 401 unauthorized requests', 'network_inspection'],
  ['Show 403 forbidden api calls', 'network_inspection'],
  ['Check API errors for orders', 'network_inspection'],
  ['Inspect slow requests for search api', 'network_inspection'],
  ['Find timeout requests', 'network_inspection'],
  ['List all 502 errors', 'network_inspection'],
  ['Show 503 failed requests', 'network_inspection'],
  ['Check status code errors on auth api', 'network_inspection'],
  ['Please show failed requests for profile', 'network_inspection'],
  ['Get failed reqests for login api', 'network_inspection'],
  ['Filter slow endpoints', 'network_inspection'],
  ['See failed websocket calls', 'network_inspection'],
  ['Show broken API requests', 'network_inspection'],
  ['Check errors in network traffic', 'network_inspection'],
  ['List 400 bad request calls', 'network_inspection'],
  ['Show latency for payment api', 'network_inspection'],
  ['Inspect failing endpoint calls', 'network_inspection'],
  ['Find slow fetch calls', 'network_inspection'],

  // Checkbox / toggle controls (30)
  ['Check remember me', 'toggle_check'],
  ['Check the remember me checkbox', 'toggle_check'],
  ['Uncheck remember me', 'toggle_check'],
  ['Uncheck newsletter', 'toggle_check'],
  ['Uncheck agree to terms', 'toggle_check'],
  ['Toggle dark mode', 'toggle_check'],
  ['Toggle auto save switch', 'toggle_check'],
  ['Check checkbox Agree', 'toggle_check'],
  ['Check the option Notifications', 'toggle_check'],
  ['Check switch Enable alerts', 'toggle_check'],
  ['Check radio Express shipping', 'toggle_check'],
  ['Uncheck the checkbox Subscribe', 'toggle_check'],
  ['Toggle the notifications switch', 'toggle_check'],
  ['Check box Accept Terms', 'toggle_check'],
  ['Please check remember me', 'toggle_check'],
  ['Please uncheck marketing emails', 'toggle_check'],
  ['Check Enable MFA', 'toggle_check'],
  ['Check Save login', 'toggle_check'],
  ['Uncheck Save login', 'toggle_check'],
  ['Toggle sidebar', 'toggle_check'],
  ['Check "Keep me signed in"', 'toggle_check'],
  ['Uncheck "Send updates"', 'toggle_check'],
  ['Check checkbox #agree', 'toggle_check'],
  ['Toggle option Beta features', 'toggle_check'],
  ['Check auto-renew', 'toggle_check'],
  ['Uncheck auto-renew', 'toggle_check'],
  ['Check Private mode', 'toggle_check'],
  ['Uncheck Public profile', 'toggle_check'],
  ['Toggle Compact view', 'toggle_check'],
  ['Check the checkbox [name="agree"]', 'toggle_check'],

  // Functional verification (20)
  ['Check whether login works', 'functional_verification'],
  ['Check if submit works', 'functional_verification'],
  ['Verify Dashboard appears', 'functional_verification'],
  ['Assert Welcome is visible', 'functional_verification'],
  ['Confirm that profile loaded', 'functional_verification'],
  ['Make sure checkout succeeded', 'functional_verification'],
  ['Test if search works', 'functional_verification'],
  ['Check whether the form is loaded', 'functional_verification'],
  ['Verify that user exists', 'functional_verification'],
  ['Check if table is visible', 'functional_verification'],
  ['Check whether modal appears', 'functional_verification'],
  ['Assert Save succeeded', 'functional_verification'],
  ['Verify Error banner appears', 'functional_verification'],
  ['Check if logout works', 'functional_verification'],
  ['Confirm that cart loaded', 'functional_verification'],
  ['Make sure table exists', 'functional_verification'],
  ['Verify login succeeded', 'functional_verification'],
  ['Check whether pagination works', 'functional_verification'],
  ['Test if filters are working', 'functional_verification'],
  ['Check if dropdown appears', 'functional_verification'],

  // Page audits, broken images, screenshots, storage (25)
  ['Audit this page', 'page_audit'],
  ['Audit the page', 'page_audit'],
  ['Run full audit', 'page_audit'],
  ['Full extension audit', 'page_audit'],
  ['Page audit', 'page_audit'],
  ['Health check', 'page_audit'],
  ['Audit this site', 'page_audit'],
  ['Audit the app', 'page_audit'],
  ['Find broken images', 'broken_images'],
  ['Check broken images', 'broken_images'],
  ['Show broken imgs', 'broken_images'],
  ['List broken pictures', 'broken_images'],
  ['Take a screenshot', 'screenshot'],
  ['Screenshot', 'screenshot'],
  ['Capture screen', 'screenshot'],
  ['Capture full page', 'screenshot'],
  ['Show localStorage', 'storage_inspection'],
  ['Show sessionStorage', 'storage_inspection'],
  ['Inspect cookies', 'storage_inspection'],
  ['List storage', 'storage_inspection'],
  ['View indexedDB', 'storage_inspection'],
  ['Show cookies', 'storage_inspection'],
  ['Get local storage', 'storage_inspection'],
  ['Inspect session storage', 'storage_inspection'],
  ['Check broken images on page', 'broken_images'],

  // Form filling & extraction (30)
  ['Fill email with user@example.com', 'form_fill'],
  ['Set username to Alice', 'form_fill'],
  ['Type hello in search', 'form_fill'],
  ['Enter "John Doe" into name', 'form_fill'],
  ['Update phone to 555-0100', 'form_fill'],
  ['Change department to Sales', 'form_fill'],
  ['Fill start date as 2026-12-10', 'form_fill'],
  ['Set end date to 2026-12-15', 'form_fill'],
  ['Fill password with "MySecret"', 'form_fill'],
  ['Write test in comments', 'form_fill'],
  ['Input 42 into quantity', 'form_fill'],
  ['Fill city with Mumbai', 'form_fill'],
  ['Set country to India', 'form_fill'],
  ['Update zip code to 400001', 'form_fill'],
  ['Change title to Engineer', 'form_fill'],
  ['Extract all tables', 'extraction'],
  ['Export tables', 'extraction'],
  ['Extract links', 'extraction'],
  ['Grab all images', 'extraction'],
  ['Extract text', 'extraction'],
  ['Download JSON', 'extraction'],
  ['Export CSV', 'extraction'],
  ['Export HAR', 'extraction'],
  ['Extract contacts', 'extraction'],
  ['Copy all links', 'extraction'],
  ['Dump all tables', 'extraction'],
  ['Scrape tables', 'extraction'],
  ['Extract all data', 'extraction'],
  ['Grab cookies', 'extraction'],
  ['Export cookies', 'extraction'],

  // Navigation (20)
  ['Reload', 'navigation'],
  ['Refresh', 'navigation'],
  ['Go back', 'navigation'],
  ['Back', 'navigation'],
  ['Previous page', 'navigation'],
  ['Go forward', 'navigation'],
  ['Forward', 'navigation'],
  ['Next page', 'navigation'],
  ['Open https://example.com', 'navigation'],
  ['Visit https://api.example.com/docs', 'navigation'],
  ['Navigate to https://localhost:3000', 'navigation'],
  ['Go to https://github.com/tdmohapatra', 'navigation'],
  ['Please refresh', 'navigation'],
  ['Please go back', 'navigation'],
  ['Open https://example.org/login', 'navigation'],
  ['Reload page', 'navigation'],
  ['Refresh this page', 'navigation'],
  ['Go to https://test.dev/dashboard', 'navigation'],
  ['Visit https://demo.site/app', 'navigation'],
  ['Navigate to https://portal.example.com', 'navigation'],

  // Exact commands (10)
  ['/clear', 'exact_command'],
  ['/qa', 'exact_command'],
  ['/qa https://example.com', 'exact_command'],
  ['/upload', 'exact_command'],
  ['/help', 'exact_command'],
  ['/audit', 'exact_command'],
  ['/crawl', 'exact_command'],
  ['/diff', 'exact_command'],
  ['/export', 'exact_command'],
  ['clear chat', 'exact_command'],

  // Negations (15)
  ["don't click submit", 'negated_action'],
  ['do not click delete', 'negated_action'],
  ['never submit the form', 'negated_action'],
  ["don't check remember me", 'negated_action'],
  ['do not uncheck terms', 'negated_action'],
  ['avoid clicking checkout', 'negated_action'],
  ['skip fill password', 'negated_action'],
  ['never delete user', 'negated_action'],
  ['do not remove row', 'negated_action'],
  ["don't navigate away", 'negated_action'],
  ['do not send request', 'negated_action'],
  ['never press enter', 'negated_action'],
  ['please do not delete account', 'negated_action'],
  ["don't toggle dark mode", 'negated_action'],
  ['do not run audit', 'negated_action'],
];

test(`local-intent-router classifies ${CASES.length} natural-language commands accurately (200+ regression dataset)`, async () => {
  assert.ok(CASES.length >= 200, `Expected >=200 cases, got ${CASES.length}`);
  const { routeLocalIntent } = await loadRouter();
  const failures = [];
  for (const [cmd, want] of CASES) {
    const res = routeLocalIntent(cmd, { mode: 'hybrid' });
    if (res.intent !== want) {
      failures.push(`"${cmd}" -> got "${res.intent}" (${res.confidence}), expected "${want}"`);
    }
  }
  assert.equal(failures.length, 0, `Misclassified ${failures.length}:\n${failures.slice(0, 20).join('\n')}`);
});

test('local-intent-router preserves quoted values, URLs, selectors, extracts apiFilter, and honors offline vs hybrid mode', async () => {
  const { normalizeCommand, routeLocalIntent } = await loadRouter();
  const norm = normalizeCommand('Please fill "My Exact Value" into #UserEmail from https://Example.COM/Path?A=1');
  assert.match(norm.normalized, /"My Exact Value"/);
  assert.match(norm.normalized, /#UserEmail/);
  assert.match(norm.normalized, /https:\/\/Example\.COM\/Path\?A=1/);

  const sec = routeLocalIntent('Check the security issue for the login apis', { mode: 'offline' });
  assert.equal(sec.intent, 'security_audit');
  assert.equal(sec.action, 'execute_local');
  assert.equal(sec.entities.apiFilter, 'login');

  const neg = routeLocalIntent("don't click submit", { mode: 'offline' });
  assert.equal(neg.negated, true);
  assert.equal(neg.action, 'clarify');

  const unknownHybrid = routeLocalIntent('explain quantum entanglement in simple terms', { mode: 'hybrid' });
  assert.equal(unknownHybrid.action, 'ai_fallback');

  const unknownOffline = routeLocalIntent('explain quantum entanglement in simple terms', { mode: 'offline' });
  assert.equal(unknownOffline.action, 'clarify');
});

test('intelligence-router enforces Offline Only, AI Assisted, and default Auto (Hybrid) modes cleanly', async () => {
  const irPath = path.join(__dirname, '..', 'src', 'agent', 'intelligence-router.js');
  const { normalizeExecMode, selectExecutionMode } = await import(pathToFileURL(irPath).href);
  const fs = require('node:fs');

  assert.equal(normalizeExecMode(undefined), 'hybrid');
  assert.equal(normalizeExecMode('auto'), 'hybrid');
  assert.equal(normalizeExecMode('offline'), 'offline');
  assert.equal(normalizeExecMode('ai'), 'ai');

  // Offline Only NEVER calls external AI
  const offUnsupported = selectExecutionMode({
    userMode: 'offline',
    localIntent: { intent: 'unknown', confidence: 0.2, action: 'clarify' },
    aiAvailable: true,
  });
  assert.equal(offUnsupported.allowExternalAi, false);
  assert.equal(offUnsupported.path, 'clarify');

  const offSupported = selectExecutionMode({
    userMode: 'offline',
    localIntent: { intent: 'security_audit', confidence: 0.96, action: 'execute_local' },
    aiAvailable: true,
  });
  assert.equal(offSupported.allowExternalAi, false);
  assert.equal(offSupported.path, 'offline');

  // AI Assisted returns unavailable when no provider key exists
  const aiNoKey = selectExecutionMode({ userMode: 'ai', localIntent: { intent: 'unknown', confidence: 0 }, aiAvailable: false });
  assert.equal(aiNoKey.path, 'unavailable');
  assert.equal(aiNoKey.allowExternalAi, false);

  // Hybrid (Auto) keeps confident local intents offline, escalates ambiguous/unknown to AI
  const hybLocal = selectExecutionMode({
    userMode: 'hybrid',
    localIntent: { intent: 'security_audit', confidence: 0.95, action: 'execute_local' },
    aiAvailable: true,
  });
  assert.equal(hybLocal.path, 'offline');
  assert.equal(hybLocal.allowExternalAi, false);

  const hybEscalate = selectExecutionMode({
    userMode: 'hybrid',
    localIntent: { intent: 'unknown', confidence: 0.3, action: 'ai_fallback' },
    aiAvailable: true,
  });
  assert.equal(hybEscalate.path, 'ai');
  assert.equal(hybEscalate.allowExternalAi, true);

  // Verify frontend UI selector exists and defaults to hybrid (Auto)
  const wSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'chatbot-widget.js'), 'utf8');
  assert.match(wSrc, /id="gcbExecModeSelect"/);
  assert.match(wSrc, /executionMode:\s*"hybrid"/);
  assert.match(wSrc, /<option value="hybrid">.*Auto<\/option>/);
  assert.match(wSrc, /<option value="offline">.*Offline<\/option>/);
  assert.match(wSrc, /<option value="ai">.*AI<\/option>/);
});
