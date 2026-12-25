/* Universal Tool Orchestration, Policy, Planning, Voice/Chat & Evidence Tests (20+ tests) */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

async function loadAll() {
  const base = path.join(__dirname, '..', 'src', 'agent');
  const load = (f) => import(pathToFileURL(path.join(base, f)).href);
  const [registry, connectors, selector, planner, router, policy, grounder, loop] = await Promise.all([
    load('tool-registry.js'),
    load('api-connector-registry.js'),
    load('tool-selector.js'),
    load('task-planner.js'),
    load('local-intent-router.js'),
    load('policy-validator.js'),
    load('element-grounder.js'),
    load('agent-loop.js'),
  ]);
  return { registry, connectors, selector, planner, router, policy, grounder, loop };
}

test('tool-registry validates registered tools, required args, mode, noNetwork, permissions, and high-risk approval', async () => {
  const { registry } = await loadAll();
  assert.ok(registry.TOOL_REGISTRY.length >= 20);
  // Unregistered tool denied
  assert.equal(registry.validateToolCall('evil.exec', {}, {}).allowed, false);
  // Missing required arg denied
  assert.equal(registry.validateToolCall('dom.fill_field', { tabId: 1 }, {}).allowed, false);
  // Permission denial
  const permDenied = registry.validateToolCall('dom.fill_field', { tabId: 1, fieldQuery: 'Email', value: 'a@b.com' }, { grantedPermissions: ['storage'] });
  assert.equal(permDenied.allowed, false);
  assert.match(permDenied.reason, /Missing permission/);
  // Offline & noNetwork enforcement
  assert.equal(registry.validateToolCall('api.replay_in_tab', { tabId: 1, fetchArgs: ['/x'] }, { mode: 'offline' }).allowed, false);
  assert.equal(registry.validateToolCall('external.data_tool', { tool: 'cisa', query: 'log4j' }, { noNetwork: true }).allowed, false);
  // High-risk approval
  const highRisk = registry.validateToolCall('console.exec_code', { tabId: 1, code: '1+1' }, { mode: 'hybrid' });
  assert.equal(highRisk.allowed, true);
  assert.equal(highRisk.requiresApproval, true);
});

test('api-connector-registry allows registered domains and blocks arbitrary endpoints and offline/noNetwork', async () => {
  const { connectors } = await loadAll();
  assert.equal(connectors.isConnectorAllowed('cisa', { mode: 'hybrid', targetUrl: 'https://www.cisa.gov/sites/default/files/x.json' }).allowed, true);
  assert.equal(connectors.isConnectorAllowed('cisa', { mode: 'hybrid', targetUrl: 'https://evil.example/steal' }).allowed, false);
  assert.equal(connectors.isConnectorAllowed('unknown_api', { mode: 'hybrid' }).allowed, false);
  assert.equal(connectors.isConnectorAllowed('wikipedia', { mode: 'offline' }).allowed, false);
  assert.equal(connectors.isConnectorAllowed('wikipedia', { mode: 'hybrid', noNetwork: true }).allowed, false);
});

test('tool-selector chooses single & multi-tool sets, splits parallel read-only vs sequential mutating, and detects missing data', async () => {
  const { selector, router } = await loadAll();
  // Single tool
  const single = selector.selectToolsForGoal({ goal: 'Find broken images', intentDecision: router.routeLocalIntent('Find broken images'), mode: 'offline' });
  assert.deepEqual(single.parallelReadOnly, ['dom.query_elements']);
  assert.deepEqual(single.sequentialMutating, []);

  // Multi-tool security audit
  const sec = selector.selectToolsForGoal({
    goal: 'Check security headers in login APIs on this page',
    intentDecision: router.routeLocalIntent('Check security headers in login APIs on this page'),
    mode: 'offline',
    hasCapturedApis: false,
  });
  assert.ok(sec.parallelReadOnly.includes('network.get_apis'));
  assert.ok(sec.parallelReadOnly.includes('security.audit_traffic'));
  assert.ok(sec.parallelReadOnly.includes('security.check_headers'));
  assert.ok(sec.parallelReadOnly.includes('audit.full_page'));
  assert.equal(sec.missingCapturedData, true);

  // Sequential mutating tool for click
  const click = selector.selectToolsForGoal({ goal: 'Click Login', intentDecision: router.routeLocalIntent('Click Login'), mode: 'hybrid', aiAvailable: true });
  assert.ok(click.parallelReadOnly.includes('dom.action_map'));
  assert.ok(click.sequentialMutating.includes('dom.element_action'));

  // AI escalation on reasoning prompt
  const slow = selector.selectToolsForGoal({
    goal: 'Show slow APIs and explain why they are slow',
    intentDecision: router.routeLocalIntent('Show slow APIs and explain why they are slow'),
    mode: 'hybrid',
    aiAvailable: true,
  });
  assert.equal(slow.needsAi, true);
  assert.ok(slow.parallelReadOnly.includes('perf.endpoint_stats'));
});

test('task-planner orders parallel read-only before sequential mutating steps, attaches conditions, and formats OBSERVED/INFERRED/UNVERIFIED', async () => {
  const { planner, selector, router } = await loadAll();
  const intent = router.routeLocalIntent('Submit the form only if all fields are valid');
  const sel = { parallelReadOnly: ['dom.query_elements'], sequentialMutating: ['dom.element_action'], needsAi: true };
  const plan = planner.buildTaskPlan({ goal: 'Submit the form only if all fields are valid', intentDecision: intent, selectedTools: sel, mode: 'hybrid' });
  assert.equal(plan.steps[0].mutatesState, false);
  assert.equal(plan.steps[1].mutatesState, true);
  assert.deepEqual(plan.steps[1].dependsOn, [plan.steps[0].id]);
  assert.deepEqual(plan.steps[1].condition, { type: 'all_fields_valid' });
  assert.equal(plan.steps[2].kind, 'ai_reasoning');

  // Offline mode never inserts ai_reasoning step
  const offPlan = planner.buildTaskPlan({ goal: 'Why is login failing?', intentDecision: null, selectedTools: sel, mode: 'offline' });
  assert.equal(offPlan.steps.some((s) => s.kind === 'ai_reasoning'), false);

  const report = planner.formatEvidenceReport({
    title: 'Login Diagnosis',
    observed: ['POST /api/login returned 422'],
    inferred: ['Missing phone field blocked save'],
    unverified: ['Server rate-limit behavior under load'],
  });
  assert.match(report, /OBSERVED/);
  assert.match(report, /INFERRED/);
  assert.match(report, /UNVERIFIED/);
});

test('upgraded local-intent-router fixes mid-sentence negation, mixed clauses, stop-words, recover_resume, voice/chat equivalence, and security calibration', async () => {
  const { router } = await loadAll();
  // Mid-sentence negation
  const n1 = router.routeLocalIntent("Find the login button but don't click it.");
  assert.equal(n1.intent, 'find_element');
  assert.equal(n1.hasNegatedClause, true);

  // Mixed clause negation keeps safe inspect_form
  const n2 = router.routeLocalIntent("Don't submit anything; just inspect the form.");
  assert.equal(n2.intent, 'inspect_form');
  assert.equal(n2.hasNegatedClause, true);

  // Fix the failed step beats network_inspection
  const rec = router.routeLocalIntent('Fix the failed step and continue.');
  assert.equal(rec.intent, 'recover_resume');

  // Stop-word fix: "previous" is NOT apiFilter; sets refersToLastApi
  const prev = router.routeLocalIntent('Inspect the previous API response.');
  assert.equal(prev.entities.apiFilter, undefined);
  assert.equal(prev.entities.refersToLastApi, true);

  // Calibrated >= 0.85 security queries stay local
  assert.ok(router.routeLocalIntent('Check login security.').confidence >= 0.85);
  assert.ok(router.routeLocalIntent('Check its security headers.').confidence >= 0.85);

  // Test entire page -> page_audit
  assert.equal(router.routeLocalIntent('Test this entire page.').intent, 'page_audit');

  // Secondary reasoning intent detected
  assert.equal(router.routeLocalIntent('Show slow APIs and explain why they are slow.').needsAiExplanation, true);

  // Voice & chat produce equivalent plans (preserving email normalization)
  const v = router.resolveVoiceAndChatInput('Fill email with test at the rate example dot com', { isVoice: true });
  const c = router.resolveVoiceAndChatInput('Fill email with test@example.com', { isVoice: false });
  assert.equal(v.input, 'Fill email with test@example.com');
  assert.equal(v.decision.intent, c.decision.intent);
});

test('policy-validator detects/sanitizes sensitive data, grounder handles visual/nearby hints, and agent-loop enforces preconditions & memory TTL', async () => {
  const { policy, grounder, loop } = await loadAll();
  const det = policy.detectSensitiveDataInText('Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxIn0.c2ln');
  assert.equal(det.hasSensitive, true);
  assert.doesNotMatch(policy.sanitizeForAiDisclosure('password=mySecret123&ok=1'), /mySecret123/);

  const vis = grounder.groundTargetElement([
    { selector: '#a', text: 'Go', colorHint: 'gray', nearbyText: 'Footer' },
    { selector: '#b', text: 'Go', colorHint: 'blue', nearbyText: 'Search' },
  ], 'blue button beside Search');
  assert.equal(vis.decision, 'execute');
  assert.equal(vis.best.element.selector, '#b');

  // Conditional step blocks submit when required field is empty
  const condFail = await loop.runAgentLoop({
    goal: 'Submit only if valid',
    initialPlan: [{ type: 'clickSelector', selector: '#save-btn', condition: { type: 'all_fields_valid' } }],
    observe: async () => ({ url: 'https://app.test', inputs: [{ label: 'Phone', required: true, value: '' }] }),
    plan: async () => [],
    execute: async () => { throw new Error('Should not execute with invalid fields'); },
  });
  assert.equal(condFail.status, 'blocked');
  assert.match(condFail.reason, /Precondition failed/);

  // Memory caps recentTurns and redacts secrets
  const mem = loop.createSessionMemory();
  await mem.save(9, {
    recentTurns: Array.from({ length: 12 }, (_, i) => ({ role: 'user', content: `turn ${i} password=secret${i}` })),
  });
  const loaded = await mem.load(9);
  assert.equal(loaded.recentTurns.length, 8);
  assert.doesNotMatch(JSON.stringify(loaded.recentTurns), /secret11/);
});

test('live minimal request-to-response trace strip exists with reduced-motion support', () => {
  const fs = require('node:fs');
  const wSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'chatbot-widget.js'), 'utf8');
  assert.match(wSrc, /\.gcb-trace-strip/);
  assert.match(wSrc, /function createLiveTrace/);
  assert.match(wSrc, /@keyframes gcbTracePulse/);
  assert.match(wSrc, /prefers-reduced-motion: reduce[\s\S]*\.gcb-trace-strip/);
});

test('3D anime mascot renders cute/funny/angry moods and is wired behind Live Animation toggle', async () => {
  const fs = require('node:fs');
  const mascotPath = path.join(__dirname, '..', 'src', 'chatbot', 'anime-mascot.js');
  const { buildMascotSvg } = await import(pathToFileURL(mascotPath).href);
  assert.match(buildMascotSvg('cute'), /tdmHead3d/);
  assert.match(buildMascotSvg('funny'), /#f59e0b/);
  assert.match(buildMascotSvg('angry'), /#ef4444/);

  const wSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'chatbot-widget.js'), 'utf8');
  assert.match(wSrc, /id="gcbAnimToggle"/);
  assert.match(wSrc, /id="gcbMascotMood"/);
  assert.match(wSrc, /createAnimeMascot/);
  assert.match(fs.readFileSync(mascotPath, 'utf8'), /prefers-reduced-motion: reduce/);
});
