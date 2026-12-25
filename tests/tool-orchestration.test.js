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
  assert.doesNotMatch(wSrc, /createAnimeMascot\(shadow\)/, 'mascot must NOT render inside Star Agent screen');
  assert.match(wSrc, /action:\s*"mascotRelay"/);
  assert.match(fs.readFileSync(mascotPath, 'utf8'), /prefers-reduced-motion: reduce/);
});

test('mascot voice supports Mute default, Speak/Mute immediate cancel, priority, debounce, mouth sync, STT pause, hidden-tab, and missing-TTS safety', async () => {
  const fs = require('node:fs');
  const mascotPath = path.join(__dirname, '..', 'src', 'chatbot', 'anime-mascot.js');
  const { SPEECH_PRIORITY, normalizeMascotVoiceConfig, createAnimeMascot } = await import(pathToFileURL(mascotPath).href);

  // Priority ordering & settings clamping
  assert.ok(SPEECH_PRIORITY.approval > SPEECH_PRIORITY.error);
  assert.ok(SPEECH_PRIORITY.error > SPEECH_PRIORITY.complete);
  assert.ok(SPEECH_PRIORITY.complete > SPEECH_PRIORITY.recovery);
  assert.ok(SPEECH_PRIORITY.recovery > SPEECH_PRIORITY.action);
  assert.ok(SPEECH_PRIORITY.action > SPEECH_PRIORITY.decorative);
  assert.deepEqual(normalizeMascotVoiceConfig({}), { speak: false, volume: 60, rate: 1.0, voiceName: '' });
  assert.deepEqual(normalizeMascotVoiceConfig({ speak: true, volume: 0, rate: 0.2, voiceName: 'Test' }), { speak: true, volume: 0, rate: 0.75, voiceName: 'Test' });
  assert.deepEqual(normalizeMascotVoiceConfig({ speak: 1, volume: 180, rate: 2.5 }), { speak: true, volume: 100, rate: 1.5, voiceName: '' });

  // Minimal DOM + SpeechSynthesis mock
  const makeClassList = () => {
    const set = new Set();
    return {
      add: (...cs) => cs.forEach((c) => set.add(c)),
      remove: (...cs) => cs.forEach((c) => set.delete(c)),
      toggle: (c, force) => {
        const on = force === undefined ? !set.has(c) : Boolean(force);
        if (on) set.add(c); else set.delete(c);
        return on;
      },
      contains: (c) => set.has(c),
    };
  };
  const makeEl = (tag) => ({
    tag,
    className: '',
    textContent: '',
    innerHTML: '',
    children: [],
    classList: makeClassList(),
    setAttribute() {},
    appendChild(child) { this.children.push(child); return child; },
    get offsetWidth() { return 64; },
  });

  const prevDoc = global.document;
  const prevWin = global.window;
  const docListeners = new Map();
  const mockDoc = {
    hidden: false,
    createElement: makeEl,
    addEventListener: (ev, fn) => { docListeners.set(ev, fn); },
  };
  const spoken = [];
  let cancelCount = 0;
  const voices = [{ name: 'MockLocal', voiceURI: 'mock-local', lang: 'en-US' }];
  class MockUtterance {
    constructor(text) {
      this.text = text;
      this.volume = 1;
      this.rate = 1;
      this.voice = null;
      this.onstart = null;
      this.onend = null;
      this.onerror = null;
    }
  }
  const synth = {
    speaking: false,
    getVoices: () => voices,
    cancel: () => { cancelCount += 1; synth.speaking = false; },
    speak: (utt) => { spoken.push(utt); synth.speaking = true; },
  };

  try {
    global.document = mockDoc;
    global.window = { speechSynthesis: synth, SpeechSynthesisUtterance: MockUtterance };
    const shadowRoot = { children: [], appendChild(el) { this.children.push(el); return el; } };
    const mascot = createAnimeMascot(shadowRoot);
    const wrap = shadowRoot.children[1];
    const bubble = wrap.children[0];
    const stage = wrap.children[1];

    // Default Mute -> zero speech even when mascot is enabled
    mascot.setEnabled(true);
    mascot.react('found');
    assert.equal(spoken.length, 0);
    assert.equal(bubble.textContent, 'Found it!');

    // Speak enabled + voice/volume/rate + mouth sync
    mascot.setVoiceConfig({ speak: true, volume: 40, rate: 1.25, voiceName: 'MockLocal' });
    assert.equal(mascot.speak('Found it!', SPEECH_PRIORITY.action), true);
    assert.equal(spoken.length, 1);
    assert.equal(spoken[0].volume, 0.4);
    assert.equal(spoken[0].rate, 1.25);
    assert.equal(spoken[0].voice.name, 'MockLocal');
    spoken[0].onstart();
    assert.equal(stage.classList.contains('speaking'), true);

    // Debounce repeated text within 700ms
    assert.equal(mascot.speak('Found it!', SPEECH_PRIORITY.action), false);
    assert.equal(spoken.length, 1);

    // Higher priority preempts; stale onend does not wipe new utterance mouth animation
    assert.equal(mascot.speak('Please confirm.', SPEECH_PRIORITY.approval), true);
    const oldUtt = spoken[0];
    const newUtt = spoken[1];
    newUtt.onstart();
    oldUtt.onend();
    assert.equal(stage.classList.contains('speaking'), true);

    // Lower priority blocked while approval is speaking
    assert.equal(mascot.speak('Boop!', SPEECH_PRIORITY.decorative), false);
    assert.equal(spoken.length, 2);

    // onerror clears mouth sync
    newUtt.onerror();
    assert.equal(stage.classList.contains('speaking'), false);

    // Pause for STT blocks speech and resumes after
    mascot.setPausedForInput(true);
    assert.equal(mascot.speak('Working on it.', SPEECH_PRIORITY.action), false);
    mascot.setPausedForInput(false);

    // Hidden tab skips speech and visibilitychange cancels active speech
    mockDoc.hidden = true;
    assert.equal(mascot.speak('All done!', SPEECH_PRIORITY.complete), false);
    mockDoc.hidden = false;
    assert.equal(mascot.speak('All done!', SPEECH_PRIORITY.complete), true);
    const cancelsBeforeHide = cancelCount;
    mockDoc.hidden = true;
    docListeners.get('visibilitychange')();
    assert.ok(cancelCount > cancelsBeforeHide);
    mockDoc.hidden = false;

    // Immediate Mute cancels speech while visual reactions keep working
    assert.equal(mascot.speak('Done!', SPEECH_PRIORITY.action), true);
    spoken[spoken.length - 1].onstart();
    const cancelsBeforeMute = cancelCount;
    mascot.setVoiceConfig({ speak: false });
    assert.ok(cancelCount > cancelsBeforeMute);
    assert.equal(stage.classList.contains('speaking'), false);
    mascot.react('click', 'Still animated!');
    assert.equal(bubble.textContent, 'Still animated!');
    assert.equal(mascot.speak('Blocked', SPEECH_PRIORITY.approval), false);

    // Disable cancels speech
    mascot.setVoiceConfig({ speak: true });
    assert.equal(mascot.speak('Stopped.', SPEECH_PRIORITY.action), true);
    const cancelsBeforeDisable = cancelCount;
    mascot.setEnabled(false);
    assert.ok(cancelCount > cancelsBeforeDisable);
    assert.equal(mascot.speak('After disable', SPEECH_PRIORITY.approval), false);

    // Missing SpeechSynthesis degrades safely without throwing
    global.window = {};
    const shadowNoTts = { children: [], appendChild(el) { this.children.push(el); return el; } };
    const safeMascot = createAnimeMascot(shadowNoTts);
    safeMascot.setEnabled(true);
    safeMascot.setVoiceConfig({ speak: true });
    assert.equal(safeMascot.speak('No synth', SPEECH_PRIORITY.action), false);
    safeMascot.react('success', 'Visual OK');
    assert.equal(shadowNoTts.children[1].children[0].textContent, 'Visual OK');
  } finally {
    global.document = prevDoc;
    global.window = prevWin;
  }

  // Verify zero external AI / mic usage in mascot module + UI/STT wiring in widget
  const mascotSrc = fs.readFileSync(mascotPath, 'utf8');
  assert.doesNotMatch(mascotSrc, /\bfetch\s*\(|getUserMedia|SpeechRecognition|aiCompletion/);
  const wSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'chatbot-widget.js'), 'utf8');
  assert.match(wSrc, /id="gcbMascotSpeakToggle"[^>]*aria-pressed="false"/);
  assert.match(wSrc, /id="gcbMascotVolume"/);
  assert.match(wSrc, /id="gcbMascotRate"/);
  assert.match(wSrc, /id="gcbMascotVoiceSelect"/);
  assert.match(wSrc, /voiceschanged/);
  assert.match(wSrc, /animeMascot\.setPausedForInput\(Boolean\(active\)\)/);
  assert.match(wSrc, /mascotVoice:\s*normalizeMascotVoiceConfig\(cfg\.mascotVoice\)/);
  assert.match(wSrc, /updateVoicePauseUI\(\);\s*syncMascotUi\(\);/);
});

test('voice command pipeline avoids stuck-TTS drop, honors stt.lang, auto-reuses AI keys, passes isVoice for API STT, and keeps single-word commands', () => {
  const fs = require('node:fs');
  const wSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'chatbot-widget.js'), 'utf8');
  const bgSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'background.js'), 'utf8');

  // Deep-merge stt in loadAllState
  assert.match(wSrc, /stt:\s*\{\s*\.\.\.DEFAULT_CONFIG\.stt,\s*\.\.\.\(cfg\.stt\s*\|\|\s*\{\}\)\s*\}/);
  // Auto-reuse STT-capable configured AI keys (activeProvider / groq / openai / gemini) in widget and SW
  assert.match(wSrc, /const order = \[String\(config\.activeProvider \|\| ""\)\.toLowerCase\(\), "groq", "openai", "gemini"\]/);
  assert.match(bgSrc, /const order = \[String\(cfg\?\.activeProvider \|\| ''\)\.toLowerCase\(\), 'groq', 'openai', 'gemini'\]/);
  // Browser STT honors configured language and does not silently swallow results when speechSynthesis.speaking is stuck
  assert.match(wSrc, /rec\.lang = getSttCfg\(\)\.lang \|\| navigator\.language \|\| "en-US";/);
  assert.doesNotMatch(wSrc, /if \(typeof speechSynthesis !== "undefined" && speechSynthesis\.speaking\) return;/);
  assert.match(wSrc, /if \(active && typeof window !== "undefined" && typeof window\.speechSynthesis !== "undefined"\)/);
  // API STT timeslice, onerror cleanup, empty-blob check, and isVoice forwarding
  assert.match(wSrc, /mr\.start\(250\)/);
  assert.match(wSrc, /mr\.onerror = \(ev\) =>/);
  assert.match(wSrc, /blob\.size < 256/);
  assert.match(wSrc, /await sendMessage\(false, \{ isVoice: true \}\)/);
  // Narrow singleWordKnown filter removed so commands like "login" or "submit" execute
  assert.doesNotMatch(wSrc, /const singleWordKnown =/);
  // Immediate auto fallback to API STT on network error
  assert.match(wSrc, /if \(code === "network" && stt\.mode === "auto" && stt\.hasApiCreds\)/);
});

test('anime mascot supports articulated SVG, target movement, highlight ripples, eye tracking, auto-dodge, corner drag, and content/bg bridge', async () => {
  const fs = require('node:fs');
  const mascotPath = path.join(__dirname, '..', 'src', 'chatbot', 'anime-mascot.js');
  const {
    buildMascotSvg,
    clampMascotPosition,
    computeTargetSpot,
    cornerToPosition,
    normalizeMascotCorner,
    rectsOverlap,
    createAnimeMascot,
  } = await import(pathToFileURL(mascotPath).href);

  // Articulated SVG layers: blinking eyes, tracking pupils, arms
  const svg = buildMascotSvg('cute');
  assert.match(svg, /tdm-mascot-eyes/);
  assert.match(svg, /tdm-mascot-pupils/);
  assert.match(svg, /tdm-mascot-arm-l/);
  assert.match(svg, /tdm-mascot-arm-r/);

  // Geometry & corner helpers
  assert.equal(normalizeMascotCorner('top-left'), 'top-left');
  assert.equal(normalizeMascotCorner('invalid'), 'bottom-right');
  assert.deepEqual(clampMascotPosition(-50, 9999, 800, 600), { x: 8, y: 508 });
  const spot = computeTargetSpot({ x: 200, y: 200, width: 100, height: 40 }, 1280, 720);
  assert.ok(spot.x >= 300, 'mascot sits beside target rect without covering it');
  assert.equal(rectsOverlap({ x: 0, y: 0, width: 100, height: 100 }, { x: 50, y: 50, width: 80, height: 80 }), true);
  assert.equal(rectsOverlap({ x: 0, y: 0, width: 40, height: 40 }, { x: 100, y: 100, width: 40, height: 40 }), false);
  assert.deepEqual(cornerToPosition('top-left', 1280, 720), { x: 18, y: 18 });

  // Mock DOM to verify moveToRect, ripple/sparkles, pupil tracking, auto-dodge, and Live Movement toggle
  const makeClassList = () => {
    const set = new Set();
    return {
      add: (...cs) => cs.forEach((c) => set.add(c)),
      remove: (...cs) => cs.forEach((c) => set.delete(c)),
      toggle: (c, force) => {
        const on = force === undefined ? !set.has(c) : Boolean(force);
        if (on) set.add(c); else set.delete(c);
        return on;
      },
      contains: (c) => set.has(c),
    };
  };
  const makeStyle = () => ({
    transform: '',
    left: '',
    top: '',
    width: '',
    height: '',
    setProperty(k, v) { this[k] = v; },
  });
  const pupilsMock = { style: makeStyle() };
  const makeEl = (tag) => ({
    tag,
    className: '',
    textContent: '',
    innerHTML: '',
    children: [],
    style: makeStyle(),
    classList: makeClassList(),
    setAttribute() {},
    appendChild(child) { this.children.push(child); return child; },
    querySelector(sel) { return sel === '.tdm-mascot-pupils' ? pupilsMock : null; },
    remove() {},
    get offsetWidth() { return 64; },
  });

  const prevDoc = global.document;
  const prevWin = global.window;
  try {
    global.document = { hidden: false, createElement: makeEl, addEventListener() {} };
    global.window = { innerWidth: 1280, innerHeight: 720 };
    const shadow = { children: [], appendChild(el) { this.children.push(el); return el; } };
    const m = createAnimeMascot(shadow);
    m.setEnabled(true);
    m.setCorner('bottom-right');
    const homePos = m.getPosition();

    // Auto-dodge away from bottom-right panel rect
    m.setAvoidRect({ x: 900, y: 300, width: 380, height: 420 });
    assert.notDeepEqual(m.getPosition(), homePos);
    m.setAvoidRect(null);

    // Move to target rect spawns ripple + sparkles + updates transform + tracks pupils
    m.setMovementEnabled(true);
    m.moveToRect({ x: 200, y: 180, width: 120, height: 42 }, 'typed', 'Filled!');
    assert.ok(m.getPosition().x >= 320 && m.getPosition().x <= 400);
    assert.ok(shadow.children.some((c) => /tdm-mascot-ripple/.test(c.className)));
    assert.ok(shadow.children.some((c) => /tdm-mascot-spark/.test(c.className)));
    assert.match(pupilsMock.style.transform, /^translate\(/);

    // Pinned mode keeps mascot at home corner even during target effects
    m.setMovementEnabled(false);
    const pinnedPos = m.getPosition();
    m.moveToRect({ x: 100, y: 100, width: 90, height: 30 }, 'click');
    assert.deepEqual(m.getPosition(), pinnedPos);
  } finally {
    global.document = prevDoc;
    global.window = prevWin;
  }

  // Bridge wiring checks across operator-actions, content, background, and widget
  const opSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'bg', 'operator-actions.js'), 'utf8');
  const contentSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'content.js'), 'utf8');
  const bgSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'background.js'), 'utf8');
  const wSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'chatbot-widget.js'), 'utf8');
  assert.match(opSrc, /return \{ ok: true, op, rect,[^\n]*value: input\.value/);
  assert.match(opSrc, /rect: fillRect,/);
  assert.match(contentSrc, /tdm-live-mascot-host/);
  assert.match(contentSrc, /case 'tdmMascotEvent':/);
  assert.match(bgSrc, /function emitMascotEvent/);
  assert.match(bgSrc, /chrome\.tabs\?\.onActivated\?\.addListener/);
  assert.match(wSrc, /id="gcbMascotMoveToggle"/);
  assert.match(wSrc, /action:\s*"mascotRelay"/);
});

test('mascot-events enforces verified-only success, cancellation fences, decorative silence, and dropdown pointing', async () => {
  const { createMascotEventController, mapEventToMascotAction, MASCOT_EVENT_TYPES } = await import(
    pathToFileURL(path.join(__dirname, '..', 'src', 'agent', 'mascot-events.js')).href
  );
  assert.equal(MASCOT_EVENT_TYPES.length, 7);

  // Unverified action:verified -> error (never success!)
  assert.equal(mapEventToMascotAction({ event: 'action:verified', verified: false, action: 'fill' }).mascotAction, 'error');
  assert.equal(mapEventToMascotAction({ event: 'task:completed', verified: false }).mascotAction, 'idle');
  // Dropdown maps to distinct pointing animation
  assert.equal(mapEventToMascotAction({ event: 'action:target-found', action: 'select' }).mascotAction, 'point');
  // Checkbox maps to distinct hop animation
  assert.equal(mapEventToMascotAction({ event: 'action:verified', action: 'checkbox', verified: true }).mascotAction, 'hop');
  // Decorative events never speak
  assert.equal(mapEventToMascotAction({ event: 'task:completed', verified: true, decorative: true }).speak, false);

  const calls = [];
  const fakeMascot = {
    isEnabled: () => true,
    stop: () => calls.push(['stop']),
    react: (a, t, o) => calls.push(['react', a, t, o]),
    moveToRect: (r, a, t, o) => calls.push(['move', r, a, t, o]),
  };
  const ctrl = createMascotEventController({ getMascot: () => fakeMascot });
  assert.equal(ctrl.emit('action:started', { taskId: 't1', stepId: 's1', action: 'fill' }), true);
  assert.equal(ctrl.emit('action:verified', { taskId: 't1', stepId: 's1', action: 'fill', verified: true, rect: { x: 10, y: 20, width: 80, height: 30 } }), true);
  assert.equal(calls[1][0], 'move');
  assert.equal(calls[1][2], 'typed');

  // Cancellation calls stop() and blocks stale late events for that task
  assert.equal(ctrl.cancelTask('t1'), true);
  assert.equal(calls[2][0], 'stop');
  assert.equal(ctrl.emit('task:completed', { taskId: 't1', verified: true }), false);
  // New task still works normally
  assert.equal(ctrl.emit('task:completed', { taskId: 't2', verified: true }), true);
});

test('anime-mascot preserves .speaking across reactions, avoids innerHTML rebuild & offsetWidth reflow, supports stop()/destroy(), and classifies walk/glide/run', async () => {
  const fs = require('node:fs');
  const mascotPath = path.join(__dirname, '..', 'src', 'chatbot', 'anime-mascot.js');
  const { classifyMoveMode, createAnimeMascot } = await import(pathToFileURL(mascotPath).href);

  assert.equal(classifyMoveMode({ x: 0, y: 0 }, { x: 100, y: 100 }), 'move-walk');
  assert.equal(classifyMoveMode({ x: 0, y: 0 }, { x: 400, y: 0 }), 'move-glide');
  assert.equal(classifyMoveMode({ x: 0, y: 0 }, { x: 800, y: 0 }), 'move-run');

  // Verify source no longer uses forced offsetWidth reflow or innerHTML rebuild inside react()
  const mSrc = fs.readFileSync(mascotPath, 'utf8');
  assert.doesNotMatch(mSrc, /void\s+\w+\.offsetWidth/);
  assert.doesNotMatch(mSrc, /stage\.innerHTML\s*=\s*buildMascotSvg\(mood\)/);
  const reactBody = mSrc.slice(mSrc.indexOf('function react('));
  assert.doesNotMatch(reactBody, /stage\.className\s*=/);

  // Full lifecycle mock verifying .speaking preservation, decorative silence, stop(), and destroy()
  const makeClassList = () => {
    const set = new Set();
    return {
      add: (...cs) => cs.forEach((c) => set.add(c)),
      remove: (...cs) => cs.forEach((c) => set.delete(c)),
      toggle: (c, f) => { const on = f === undefined ? !set.has(c) : Boolean(f); if (on) set.add(c); else set.delete(c); return on; },
      contains: (c) => set.has(c),
    };
  };
  const removedListeners = [];
  const makeEl = (tag) => {
    let htmlCount = 0;
    const listeners = new Map();
    return {
      tag,
      className: '',
      textContent: '',
      children: [],
      removed: false,
      attrs: {},
      style: { transform: '', setProperty(k, v) { this[k] = v; } },
      classList: makeClassList(),
      get innerHTML() { return ''; },
      set innerHTML(_v) { htmlCount++; },
      get htmlWrites() { return htmlCount; },
      setAttribute(k, v) { this.attrs[k] = v; },
      addEventListener(e, fn) { listeners.set(e, fn); },
      removeEventListener(e, fn) { if (listeners.get(e) === fn) removedListeners.push(e); },
      appendChild(c) { this.children.push(c); return c; },
      querySelector() { return null; },
      remove() { this.removed = true; },
    };
  };

  const prevDoc = global.document;
  const prevWin = global.window;
  let cancelCount = 0;
  class MockUtt { constructor(t) { this.text = t; } }
  const synth = { speaking: false, getVoices: () => [], cancel: () => { cancelCount++; synth.speaking = false; }, speak: (u) => { synth.speaking = true; u.onstart?.(); } };

  try {
    global.document = {
      hidden: false,
      createElement: makeEl,
      addEventListener() {},
      removeEventListener(e) { removedListeners.push(`doc:${e}`); },
    };
    global.window = { innerWidth: 1280, innerHeight: 720, speechSynthesis: synth, SpeechSynthesisUtterance: MockUtt };
    const shadow = { children: [], appendChild(c) { this.children.push(c); return c; } };
    const m = createAnimeMascot(shadow);
    const wrap = shadow.children[1];
    const bubble = wrap.children[0];
    const stage = wrap.children[1];

    // Accessible status bubble lives outside aria-hidden stage
    assert.equal(bubble.attrs.role, 'status');
    assert.equal(bubble.attrs['aria-live'], 'polite');
    assert.equal(stage.attrs['aria-hidden'], 'true');
    assert.equal(stage.htmlWrites, 1, 'SVG built exactly once');

    m.setEnabled(true);
    m.setVoiceConfig({ speak: true });
    m.speak('Working on it.', 2);
    assert.equal(stage.classList.contains('speaking'), true);

    // Overlapping reaction preserves .speaking and does NOT rewrite SVG innerHTML
    m.react('click', 'Boop!', { decorative: true });
    assert.equal(stage.classList.contains('speaking'), true);
    assert.equal(stage.htmlWrites, 1);

    // Decorative react never triggers speech
    const beforeDec = cancelCount;
    m.react('success', 'UI toggle', { decorative: true });
    assert.equal(cancelCount, beforeDec);

    // moveToRect creates effects and stop() clears them + speech immediately
    m.moveToRect({ x: 100, y: 100, width: 80, height: 30 }, 'point', 'Dropdown');
    assert.ok(m.getActiveEffectsCount() >= 4);
    m.stop();
    assert.equal(m.getActiveEffectsCount(), 0);
    assert.equal(stage.classList.contains('speaking'), false);
    assert.ok(cancelCount >= 1);

    // destroy() removes all listeners and DOM nodes
    m.destroy();
    assert.equal(m.isDestroyed(), true);
    assert.equal(wrap.removed, true);
    assert.ok(removedListeners.includes('doc:visibilitychange'));
    assert.ok(removedListeners.includes('pointerdown'));
    assert.ok(removedListeners.includes('pointerup'));
  } finally {
    global.document = prevDoc;
    global.window = prevWin;
  }

  // Verify operator-actions supports nested iframe offset conversion, smooth-scroll settle, and shortLabelOf
  const opSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'bg', 'operator-actions.js'), 'utf8');
  assert.match(opSrc, /export async function pageElementAction/);
  assert.match(opSrc, /findDeepWithOffset/);
  assert.match(opSrc, /waitScrollStable/);
  assert.match(opSrc, /topViewportRect/);
  assert.match(opSrc, /shortLabelOf/);

  // Verify background awaits mascotFlagReady and content destroys host on disable
  const bgSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'background.js'), 'utf8');
  assert.match(bgSrc, /await mascotFlagReady/);
  assert.match(bgSrc, /\{\s*\.\.\.payload,\s*action:\s*'tdmMascotEvent'/);
  const contentSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'content.js'), 'utf8');
  assert.match(contentSrc, /function destroyLiveMascot/);
  assert.match(contentSrc, /unbindLiveMascotPageListeners/);
});
