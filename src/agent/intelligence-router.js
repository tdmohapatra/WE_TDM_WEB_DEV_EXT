/* ── Star Agent V2: Intelligent Execution Mode Router (Auto/Hybrid | Offline | AI) ── */

/** @typedef {'hybrid' | 'offline' | 'ai'} UserExecMode */
/** @typedef {'offline' | 'ai' | 'offline_fallback' | 'unavailable' | 'clarify'} SelectedPath */

/**
 * Normalize user-facing mode string to a canonical execution mode (default: 'hybrid' / Auto).
 * @param {any} raw
 * @returns {UserExecMode}
 */
export function normalizeExecMode(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'offline' || s === 'local' || s === 'offline_only') return 'offline';
  if (s === 'ai' || s === 'ai_only' || s === 'ai_assisted') return 'ai';
  return 'hybrid';
}

/**
 * Decide which intelligence path should handle a command.
 * Invariants:
 *  - 'offline' (Offline Only) NEVER routes to an external AI provider.
 *  - Exact commands & pending confirmations always run locally regardless of mode.
 *  - Negated commands always halt safely ('clarify').
 *  - Sensitive data stays local unless the user explicitly chose 'ai' mode.
 * @param {{
 *   userMode?: string,
 *   localIntent?: { intent?: string, confidence?: number, action?: string, source?: string, negated?: boolean, ambiguous?: boolean } | null,
 *   aiAvailable?: boolean,
 *   hasSensitiveData?: boolean,
 * }} ctx
 * @returns {{ path: SelectedPath, reason: string, allowExternalAi: boolean }}
 */
export function selectExecutionMode(ctx = {}) {
  const mode = normalizeExecMode(ctx.userMode);
  const li = ctx.localIntent || null;
  const aiAvailable = Boolean(ctx.aiAvailable);
  const conf = Number(li?.confidence ?? 0);

  // Layer 0: exact slash commands & confirmation replies always execute locally
  if (li?.source === 'exact' && li?.action === 'execute_local') {
    return { path: 'offline', reason: 'Exact local command', allowExternalAi: false };
  }
  if (li?.negated) {
    return { path: 'clarify', reason: 'Negated command requires clarification', allowExternalAi: false };
  }

  // User explicitly selected Offline Only -> strictly zero external AI calls
  if (mode === 'offline') {
    if (li?.action === 'execute_local' && conf >= 0.85 && !li?.ambiguous) {
      return { path: 'offline', reason: 'Supported offline intent', allowExternalAi: false };
    }
    return { path: 'clarify', reason: 'Offline Only mode — no supported local intent matched', allowExternalAi: false };
  }

  // User explicitly selected AI Assisted -> use AI when available
  if (mode === 'ai') {
    if (!aiAvailable) {
      return { path: 'unavailable', reason: 'AI Assisted mode selected, but no AI provider is configured', allowExternalAi: false };
    }
    return { path: 'ai', reason: 'AI Assisted mode selected by user', allowExternalAi: true };
  }

  // Default: Smart Hybrid (Auto) — local first, AI only when needed
  if (li?.action === 'execute_local' && conf >= 0.85 && !li?.ambiguous) {
    return { path: 'offline', reason: `High-confidence local intent (${li.intent || 'local'})`, allowExternalAi: false };
  }
  if (ctx.hasSensitiveData) {
    return { path: 'clarify', reason: 'Sensitive data detected — keeping processing local', allowExternalAi: false };
  }
  if (aiAvailable) {
    return { path: 'ai', reason: li?.ambiguous ? 'Ambiguous command — escalating to AI' : 'Escalating to AI assistance', allowExternalAi: true };
  }
  return {
    path: li?.action === 'execute_local' ? 'offline_fallback' : 'clarify',
    reason: 'AI unavailable — staying in local mode',
    allowExternalAi: false,
  };
}
