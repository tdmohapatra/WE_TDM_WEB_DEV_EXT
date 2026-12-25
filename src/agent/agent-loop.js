/* ── Star Agent V2: Closed-Loop Execution Engine & Scoped MV3 Session Memory ── */
import { validateAction, redactSecretValue, sanitizeForAiDisclosure } from './policy-validator.js';

const MEM_PREFIX = 'tdm_agent_mem_';
const DEFAULT_MEM_TTL_MS = 30 * 60 * 1000;

/**
 * Evaluate an optional step precondition before executing a state-changing step.
 * @param {any} condition
 * @param {any} observation
 * @returns {{ ok: boolean, reason?: string }}
 */
export function evaluateStepCondition(condition, observation) {
  if (!condition || typeof condition !== 'object') return { ok: true };
  if (condition.type === 'all_fields_valid') {
    const inputs = Array.isArray(observation?.inputs) ? observation.inputs : [];
    const invalid = inputs.filter((/** @type {any} */ f) => f && (f.invalid || (f.required && !String(f.value || '').trim())));
    if (invalid.length > 0) {
      return { ok: false, reason: `Precondition failed: ${invalid.length} required/invalid field(s) remain` };
    }
    return { ok: true };
  }
  if (condition.type === 'text_present' && condition.text) {
    const body = String(observation?.summary || '').toLowerCase();
    const ok = body.includes(String(condition.text).toLowerCase());
    return ok ? { ok: true } : { ok: false, reason: `Expected text "${condition.text}" not visible` };
  }
  if (condition.type === 'api_status' && typeof condition.status === 'number') {
    const failed = observation?.apiSummary?.recentFailed || [];
    const ok = failed.length === 0 || failed.every((/** @type {any} */ a) => Number(a.statusCode) === condition.status);
    return ok ? { ok: true } : { ok: false, reason: `Expected API status ${condition.status}` };
  }
  return { ok: true };
}

/**
 * Strip query secrets, tokens, emails, cards, and full response bodies before sending a failed API
 * record to an LLM replanner.
 * @param {any} api
 */
export function sanitizeFailedApiForReplan(api) {
  if (!api || typeof api !== 'object') return null;
  let compactUrl = '';
  try {
    const u = new URL(String(api.url || ''));
    compactUrl = u.origin + u.pathname;
  } catch (_) {
    compactUrl = String(api.url || '').split('?')[0].slice(0, 120);
  }
  const rawErr =
    api.error ||
    (api.responseBody && typeof api.responseBody === 'object' ? api.responseBody.error || api.responseBody.message || '' : '');
  const safeErr = redactSecretValue(String(rawErr || ''))
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]')
    .replace(/\b(?:\d[ -]*?){13,19}\b/g, '[card]')
    .slice(0, 200);
  return {
    method: String(api.method || 'GET').toUpperCase(),
    url: compactUrl.slice(0, 120),
    statusCode: typeof api.statusCode === 'number' ? api.statusCode : null,
    error: safeErr,
  };
}

/**
 * Determine whether a failed step is safe to automatically replan/retry.
 * Blocks auto-retry for high-risk actions and uncertain outcomes (network errors / 5xx on mutating actions).
 * @param {Record<string, any>} step
 * @param {'low'|'medium'|'high'} risk
 * @param {{ failedApis?: any[], reason?: string }} check
 * @returns {boolean}
 */
export function isSafeToReplan(step, risk, check) {
  if (risk === 'high') return false;
  if (step?.type === 'replay_api' || step?.type === 'navigate') return false;
  const failed = Array.isArray(check?.failedApis) ? check.failedApis : [];
  if (failed.length > 0) {
    // Only allow auto-recovery on deterministic client validation errors (400 / 404 / 409 / 422),
    // never on uncertain 5xx / timeout / network errors after a mutating action.
    const allDeterministic4xx = failed.every((a) => {
      const code = Number(a?.statusCode);
      return code === 400 || code === 404 || code === 409 || code === 422;
    });
    if (!allDeterministic4xx) return false;
  }
  return true;
}

/** @param {Record<string, any>} step */
function stepFingerprint(step) {
  return JSON.stringify({
    t: step?.type || '',
    f: step?.fieldQuery || step?.target || '',
    v: step?.value ?? '',
    q: step?.query || '',
    s: step?.selector || step?.item?.selector || '',
  });
}

/**
 * Create an MV3-safe scoped session memory store (uses `chrome.storage.session` when available,
 * with an in-memory Map fallback for Node unit tests or non-extension contexts).
 * @param {{ get?: Function, set?: Function, remove?: Function } | null} [storageArea]
 */
export function createSessionMemory(storageArea = null) {
  const g = /** @type {any} */ (globalThis);
  const area =
    storageArea ||
    (g.chrome?.storage?.session ? g.chrome.storage.session : null);
  /** @type {Map<string, any>} */
  const memFallback = new Map();

  /** @param {number | string} tabId */
  const keyFor = (tabId) => `${MEM_PREFIX}${tabId}`;

  /** @param {number | string} tabId @param {string} [expectedOrigin] */
  async function load(tabId, expectedOrigin = '') {
    const key = keyFor(tabId);
    let rec = null;
    if (area?.get) {
      try {
        const res = await area.get(key);
        rec = res?.[key] || null;
      } catch (_) {
        rec = memFallback.get(key) || null;
      }
    } else {
      rec = memFallback.get(key) || null;
    }
    if (!rec) return null;
    if (typeof rec.updatedAt === 'number' && Date.now() - rec.updatedAt > DEFAULT_MEM_TTL_MS) {
      await clear(tabId);
      return null;
    }
    if (expectedOrigin && rec.origin && rec.origin.toLowerCase() !== expectedOrigin.toLowerCase()) {
      return null;
    }
    return rec;
  }

  /** @param {number | string} tabId @param {Record<string, any>} patch */
  async function save(tabId, patch) {
    const key = keyFor(tabId);
    const existing = (await load(tabId)) || {};
    const safePatch = { ...patch };
    if (Array.isArray(safePatch.recentTurns)) {
      safePatch.recentTurns = safePatch.recentTurns.slice(-8).map((t) => ({
        role: t.role === 'assistant' ? 'assistant' : 'user',
        content: sanitizeForAiDisclosure(t.content, 400),
      }));
    }
    if (Array.isArray(safePatch.toolHistory)) {
      safePatch.toolHistory = safePatch.toolHistory.slice(-20);
    }
    const next = {
      ...existing,
      ...safePatch,
      updatedAt: Date.now(),
    };
    memFallback.set(key, next);
    if (area?.set) {
      try {
        await area.set({ [key]: next });
      } catch (_) {}
    }
    return next;
  }

  /** @param {number | string} tabId */
  async function clear(tabId) {
    const key = keyFor(tabId);
    memFallback.delete(key);
    if (area?.remove) {
      try {
        await area.remove(key);
      } catch (_) {}
    }
  }

  return { load, save, clear };
}

/**
 * Verify an executed action at two levels:
 * 1. Action-level result (`ok`, DOM read-back `verified` for fills).
 * 2. Network-level evidence (any new `4xx`/`5xx` or network error triggered during the step).
 * @param {Record<string, any>} step
 * @param {any} execResult
 * @param {{ apisBefore?: any[], apisAfter?: any[] }} [netCtx]
 */
export function verifyStepResult(step, execResult, netCtx = {}) {
  if (!execResult || !execResult.ok) {
    return {
      ok: false,
      reason: execResult?.error || `Action "${step?.type || 'unknown'}" failed`,
      failedApis: [],
    };
  }

  if (step?.type === 'fill' && execResult.filled && execResult.filled.verified === false) {
    return {
      ok: false,
      reason: `DOM read-back mismatch for "${step.fieldQuery || step.target || 'field'}": got "${execResult.filled.actualValue ?? ''}"`,
      failedApis: [],
    };
  }

  const beforeIds = new Set((netCtx.apisBefore || []).map((a) => a?.id).filter(Boolean));
  const newFailedApis = (netCtx.apisAfter || []).filter(
    (a) => a && (!beforeIds.has(a.id) || !a.id) && (Number(a.statusCode) >= 400 || Boolean(a.error))
  );

  if (newFailedApis.length > 0 && (step?.type === 'click' || step?.type === 'clickText' || step?.type === 'clickSelector' || step?.submit)) {
    const first = newFailedApis[0];
    return {
      ok: false,
      reason: `API error after action: ${first.method || 'REQ'} ${first.url || ''} → ${first.statusCode ?? first.error}`,
      failedApis: newFailedApis,
    };
  }

  return { ok: true, failedApis: newFailedApis };
}

/**
 * Stateful Observe → Validate → Approve → Act → Wait → Verify → Replan execution loop.
 * Reuses existing extension primitives via injected callbacks so it runs cleanly in both MV3 and Node tests.
 * @param {{
 *   goal: string,
 *   tabId?: number | string,
 *   initialPlan?: Array<Record<string, any>>,
 *   observe: (ctx: { stepCount: number }) => Promise<any>,
 *   plan: (goal: string, observation: any, history: any[]) => Promise<Array<Record<string, any>>>,
 *   execute: (step: Record<string, any>, observation: any) => Promise<any>,
 *   waitReady?: (step: Record<string, any>) => Promise<any>,
 *   verifyGoal?: (goal: string, observation: any, history: any[]) => Promise<{ ok: boolean, reason?: string }>,
 *   requestApproval?: (step: Record<string, any>, validation: any, observation: any) => Promise<boolean>,
 *   replan?: (goal: string, remaining: any[], failure: any, observation: any, history: any[]) => Promise<Array<Record<string, any>>>,
 *   getApis?: () => Promise<any[]>,
 *   onProgress?: (event: Record<string, any>) => void,
 *   memory?: ReturnType<typeof createSessionMemory> | null,
 *   policyOpts?: { allowedOrigins?: string[], requireApprovalForMedium?: boolean, autoApproveHighRisk?: boolean },
 *   signal?: AbortSignal | null,
 *   maxSteps?: number,
 *   maxReplans?: number,
 * }} cfg
 */
export async function runAgentLoop(cfg) {
  const maxSteps = Math.max(1, cfg.maxSteps ?? 15);
  const maxReplans = Math.max(0, cfg.maxReplans ?? 3);
  const taskId = `task_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const emit = cfg.onProgress || (() => {});
  /** @type {Array<Record<string, any>>} */
  const history = [];
  let replans = 0;
  /** @type {Set<string>} */
  const failedFingerprints = new Set();

  let observation = await cfg.observe({ stepCount: 0 });
  let queue = Array.isArray(cfg.initialPlan) && cfg.initialPlan.length
    ? [...cfg.initialPlan]
    : [...((await cfg.plan(cfg.goal, observation, history)) || [])];

  if (cfg.memory && cfg.tabId != null) {
    await cfg.memory.save(cfg.tabId, {
      origin: observation?.url ? safeOrigin(observation.url) : '',
      currentTask: { goal: cfg.goal, status: 'running', totalSteps: queue.length },
    });
  }

  for (let stepCount = 0; stepCount < maxSteps; stepCount++) {
    if (cfg.signal?.aborted) {
      return finish('cancelled', false, 'Cancelled by user', observation);
    }

    if (cfg.verifyGoal && stepCount > 0) {
      const gCheck = await cfg.verifyGoal(cfg.goal, observation, history);
      if (gCheck?.ok) {
        return finish('completed', true, '', observation);
      }
    }

    if (!queue.length) {
      if (cfg.verifyGoal) {
        const gCheck = await cfg.verifyGoal(cfg.goal, observation, history);
        if (gCheck?.ok) return finish('completed', true, '', observation);
        return finish('incomplete', false, gCheck?.reason || 'Plan finished before goal was verified', observation);
      }
      return finish('completed', true, '', observation);
    }

    const rawStep = queue.shift();
    if (!rawStep) continue;

    const validation = validateAction(rawStep, cfg.policyOpts);
    if (!validation.ok || !validation.allowed || !validation.action) {
      history.push({ step: rawStep, status: 'blocked', reason: validation.reason });
      emit({ type: 'blocked', step: rawStep, reason: validation.reason, stepCount });
      return finish('blocked', false, validation.reason || 'Action blocked by policy', observation);
    }

    const step = validation.action;
    if (step.condition) {
      const condCheck = evaluateStepCondition(step.condition, observation);
      if (!condCheck.ok) {
        history.push({ step, status: 'skipped_condition', reason: condCheck.reason });
        emit({ type: 'condition_failed', step, reason: condCheck.reason, stepCount });
        return finish('blocked', false, condCheck.reason || 'Step precondition failed', observation);
      }
    }
    if (validation.requiresApproval) {
      if (!cfg.requestApproval) {
        history.push({ step, status: 'approval_required', reason: validation.reason });
        emit({ type: 'approval_required', step, reason: validation.reason, risk: validation.risk, stepCount });
        return finish('approval_required', false, validation.reason || 'User approval required', observation);
      }
      const approved = await cfg.requestApproval(step, validation, observation);
      if (!approved) {
        history.push({ step, status: 'denied', reason: 'User denied approval' });
        return finish('denied', false, 'User denied approval for high-risk action', observation);
      }
    }

    const stepId = `step_${stepCount + 1}`;
    const apisBefore = cfg.getApis ? await cfg.getApis() : [];
    emit({ type: 'executing', taskId, stepId, step, stepCount, risk: validation.risk });

    let execResult;
    try {
      execResult = await cfg.execute(step, observation);
    } catch (err) {
      execResult = { ok: false, error: /** @type {any} */ (err)?.message || String(err) };
    }

    if (cfg.waitReady) {
      try {
        await cfg.waitReady(step);
      } catch (_) {}
    }

    const apisAfter = cfg.getApis ? await cfg.getApis() : [];
    const check = verifyStepResult(step, execResult, { apisBefore, apisAfter });

    history.push({
      step,
      status: check.ok ? 'ok' : 'failed',
      reason: check.ok ? '' : check.reason,
      failedApiCount: check.failedApis.length,
    });

    if (cfg.memory && cfg.tabId != null) {
      await cfg.memory.save(cfg.tabId, {
        origin: observation?.url ? safeOrigin(observation.url) : '',
        lastAction: { type: step.type, ok: check.ok, at: Date.now() },
        ...(check.failedApis.length ? { lastFailedApi: check.failedApis[0] } : {}),
      });
    }

    observation = await cfg.observe({ stepCount: stepCount + 1 });

    if (!check.ok) {
      const fp = stepFingerprint(step);
      const isRepeatFailure = failedFingerprints.has(fp);
      failedFingerprints.add(fp);

      emit({ type: 'step_failed', taskId, stepId, step, reason: check.reason, stepCount, verified: false, execResult });

      if (isRepeatFailure) {
        return finish('failed', false, `Aborted to prevent retry loop on repeated failure: ${check.reason}`, observation);
      }
      if (!isSafeToReplan(step, validation.risk, check)) {
        return finish('failed', false, `Unsafe to auto-retry (${validation.risk} risk or uncertain outcome): ${check.reason}`, observation);
      }
      if (!cfg.replan || replans >= maxReplans) {
        return finish('failed', false, check.reason || 'Recovery limit exceeded', observation);
      }
      replans++;
      const sanitizedFailure = {
        ...check,
        failedStep: { type: step.type, target: step.fieldQuery || step.query || step.selector || step.item?.selector || '' },
        failedApis: check.failedApis.map((a) => sanitizeFailedApiForReplan(a)).filter(Boolean),
      };
      emit({ type: 'replanning', taskId, stepId, replan: replans, maxReplans, reason: check.reason });
      const nextPlan = await cfg.replan(cfg.goal, queue, sanitizedFailure, observation, history);
      if (!Array.isArray(nextPlan) || !nextPlan.length) {
        return finish('failed', false, check.reason || 'Replanner returned no further actions', observation);
      }
      const nextFp = stepFingerprint(nextPlan[0]);
      if (nextFp === fp) {
        return finish('failed', false, `Replanner proposed the same failed action again: ${check.reason}`, observation);
      }
      queue = [...nextPlan];
    } else {
      emit({ type: 'step_ok', taskId, stepId, step, stepCount, verified: true, execResult });
    }
  }

  return finish('incomplete', false, `Step limit (${maxSteps}) exceeded`, observation);

  /**
   * @param {string} status
   * @param {boolean} ok
   * @param {string} reason
   * @param {any} lastObservation
   */
  async function finish(status, ok, reason, lastObservation) {
    if (cfg.memory && cfg.tabId != null) {
      await cfg.memory.save(cfg.tabId, {
        currentTask: { goal: cfg.goal, status, reason, stepsExecuted: history.length, replans },
      });
    }
    emit({ type: 'done', taskId, status, ok, verified: ok, reason, stepsExecuted: history.length, replans });
    return { ok, taskId, status, reason, stepsExecuted: history.length, replans, history, observation: lastObservation };
  }
}

/** @param {string} rawUrl */
function safeOrigin(rawUrl) {
  try {
    return new URL(rawUrl).origin;
  } catch (_) {
    return '';
  }
}
