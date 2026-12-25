/* ── Star Agent V2: Intelligent Capability-Based Tool Selector ──
   Selects single or multiple real registered tools based on goal, intent, context,
   available captured data, permissions, and Offline / noNetwork / Hybrid / AI mode. */
import { TOOL_REGISTRY, validateToolCall } from './tool-registry.js';

/**
 * Select the best ordered set of tools (partitioning read-only parallel vs sequential mutating).
 * Never returns unregistered tools or tools blocked by mode / noNetwork / permissions.
 * @param {{
 *   goal?: string,
 *   intentDecision?: { intent?: string, entities?: Record<string, any>, negated?: boolean } | null,
 *   mode?: 'offline' | 'hybrid' | 'ai',
 *   noNetwork?: boolean,
 *   hasCapturedApis?: boolean,
 *   aiAvailable?: boolean,
 *   grantedPermissions?: string[],
 * }} ctx
 */
export function selectToolsForGoal(ctx = {}) {
  const goal = String(ctx.goal || '').toLowerCase();
  const intent = ctx.intentDecision?.intent || 'unknown';
  const mode = ctx.mode || 'hybrid';
  const noNetwork = Boolean(ctx.noNetwork);

  /** @type {string[]} */
  let candidateIds = [];

  if (intent === 'security_audit' || /\b(?:security|vulnerabilit|owasp|xss|csrf|cors|header)\b/.test(goal)) {
    candidateIds = ['network.get_apis', 'security.audit_traffic'];
    if (/\b(?:headers?|cookies?|cors|csp|hsts)\b/.test(goal)) candidateIds.push('security.check_headers');
    if (/\b(?:page|site|app|tab)\b/.test(goal)) candidateIds.push('audit.full_page');
  } else if (/\bwhy\b.*\blogin\b.*\bfail|\blogin\b.*\bfailing\b/.test(goal)) {
    candidateIds = ['network.get_apis', 'dom.query_elements', 'network.compare_requests'];
  } else if (/\bwhy\b.*\bslow\b|\bperformance\b|\blatency\b|\bregression\b/.test(goal)) {
    candidateIds = ['network.get_apis', 'perf.endpoint_stats', 'perf.detect_regressions', 'audit.full_page'];
  } else if (intent === 'network_inspection') {
    candidateIds = ['network.get_apis'];
    if (/\b(?:slow|latency|p95|p99)\b/.test(goal)) candidateIds.push('perf.endpoint_stats');
    if (/\b(?:diff|compare)\b/.test(goal)) candidateIds.push('network.compare_requests');
  } else if (intent === 'page_audit') {
    candidateIds = ['audit.full_page', 'network.get_apis'];
  } else if (intent === 'broken_images') {
    candidateIds = ['dom.query_elements'];
  } else if (intent === 'screenshot') {
    candidateIds = ['media.screenshot'];
  } else if (intent === 'storage_inspection') {
    candidateIds = ['storage.get_tab'];
  } else if (intent === 'toggle_check') {
    candidateIds = ['dom.toggle_check'];
  } else if (intent === 'form_fill') {
    candidateIds = ['dom.query_elements', 'dom.fill_field'];
  } else if (intent === 'inspect_form') {
    candidateIds = ['dom.query_elements'];
  } else if (intent === 'functional_verification') {
    candidateIds = ['dom.verify_page', 'network.get_apis'];
  } else if (intent === 'navigation' && /\b(?:reload|refresh)\b/.test(goal)) {
    candidateIds = ['nav.reload'];
  } else if (/\b(?:har)\b/.test(goal)) {
    candidateIds = ['network.get_apis', 'network.export_har'];
  } else if (/\b(?:click|press|tap|open)\b/.test(goal)) {
    candidateIds = ['dom.action_map', 'dom.element_action'];
  } else if (/\bscroll\b/.test(goal)) {
    candidateIds = ['dom.scroll'];
  } else if (/\b(?:find|inspect)\b/.test(goal)) {
    candidateIds = ['dom.action_map', 'dom.inspect_element'];
  }

  /** @type {Array<any>} */
  const allowed = [];
  /** @type {Array<{ id: string, reason: string }>} */
  const denied = [];

  for (const id of [...new Set(candidateIds)]) {
    const tool = TOOL_REGISTRY.find((t) => t.id === id);
    if (!tool) {
      denied.push({ id, reason: 'Unregistered tool' });
      continue;
    }
    const stubArgs = Object.fromEntries(tool.requiredArgs.map((k) => [k, '__present__']));
    const check = validateToolCall(id, stubArgs, {
      mode,
      noNetwork,
      grantedPermissions: ctx.grantedPermissions,
    });
    if (check.allowed) allowed.push(tool);
    else denied.push({ id, reason: check.reason || 'Denied by policy' });
  }

  const readOnly = allowed.filter((t) => !t.mutatesState);
  const mutating = allowed.filter((t) => t.mutatesState);
  const needsAi =
    (mode !== 'offline' && Boolean(ctx.aiAvailable)) &&
    (allowed.length === 0 || Boolean(ctx.intentDecision?.intent === 'unknown') || /\bexplain\b|\bwhy\b|\bsuggest\b|\banalyze\b/.test(goal));

  return {
    tools: allowed,
    parallelReadOnly: readOnly.map((t) => t.id),
    sequentialMutating: mutating.map((t) => t.id),
    denied,
    needsAi,
    missingCapturedData: allowed.some((t) => t.id === 'network.get_apis') && ctx.hasCapturedApis === false,
  };
}
