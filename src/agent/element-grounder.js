/* ── Star Agent V2: Confidence-Ranked Element Grounder ──
   Mirrors src/content.js locator stability hierarchy (testid > id > aria > label > name > placeholder > text > css)
   and attaches calibrated starting confidence scores + execution policy bands. */

const STRATEGY_WEIGHTS = {
  explicitSelector: 0.99,
  testid: 0.96,
  id: 0.94,
  ariaExact: 0.93,
  labelExact: 0.91,
  nameExact: 0.88,
  placeholderExact: 0.85,
  textExact: 0.84,
  roleAndToken: 0.76,
  partial: 0.62,
  cssFallback: 0.55,
};

/** @param {string} s */
function norm(s) {
  return String(s || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

/**
 * Score a single semantic element candidate against a target query.
 * @param {Record<string, any>} el
 * @param {string} query
 * @param {{ preferredRole?: string, explicitSelector?: string }} [opts]
 * @returns {{ element: Record<string, any>, confidence: number, strategy: string }}
 */
export function scoreElementCandidate(el, query, opts = {}) {
  const q = norm(query);
  const sel = String(el.selector || '');
  if (opts.explicitSelector && sel === opts.explicitSelector) {
    return { element: el, confidence: STRATEGY_WEIGHTS.explicitSelector, strategy: 'explicitSelector' };
  }
  if (!q) return { element: el, confidence: 0, strategy: 'none' };

  const testId = norm(el.testId || el.dataTestId || '');
  const id = norm(el.domId || (sel.startsWith('#') ? sel.slice(1) : ''));
  const aria = norm(el.ariaLabel || '');
  const label = norm(el.label || el.name || el.text || '');
  const fieldName = norm(el.fieldName || '');
  const placeholder = norm(el.placeholder || '');
  const role = norm(el.role || el.tag || '');
  const colorHint = norm(el.colorHint || el.styleColor || '');
  const nearbyText = norm(el.nearbyText || '');

  let confidence = 0;
  let strategy = 'none';

  const consider = (/** @type {number} */ score, /** @type {string} */ strat) => {
    if (score > confidence) {
      confidence = score;
      strategy = strat;
    }
  };

  if (testId && testId === q) consider(STRATEGY_WEIGHTS.testid, 'testid');
  if (id && id === q) consider(STRATEGY_WEIGHTS.id, 'id');
  if (aria && aria === q) consider(STRATEGY_WEIGHTS.ariaExact, 'ariaExact');
  if (label && label === q) consider(STRATEGY_WEIGHTS.labelExact, 'labelExact');
  if (fieldName && fieldName === q) consider(STRATEGY_WEIGHTS.nameExact, 'nameExact');
  if (placeholder && placeholder === q) consider(STRATEGY_WEIGHTS.placeholderExact, 'placeholderExact');
  if (norm(el.text) === q && el.text) consider(STRATEGY_WEIGHTS.textExact, 'textExact');

  // Visual style + positional descriptors (e.g., "blue button beside Search")
  const visualColorM = q.match(/\b(blue|red|green|yellow|orange|purple|dark|light|primary|black|white)\b/);
  const visualNearM = q.match(/\b(?:beside|next\s+to|near)\s+(?:the\s+)?([a-z0-9_-]+)/);
  if (visualColorM && colorHint && colorHint.includes(visualColorM[1])) {
    consider(0.78, 'visualColor');
    if (visualNearM && nearbyText && nearbyText.includes(visualNearM[1])) {
      consider(0.92, 'visualColorAndNearby');
    }
  } else if (visualNearM && nearbyText && nearbyText.includes(visualNearM[1])) {
    consider(0.76, 'nearbyText');
  }

  const qTerms = q.split(' ').filter(Boolean);
  const haystack = [label, aria, fieldName, placeholder, testId, id, norm(el.text), nearbyText].filter(Boolean).join(' ');
  if (confidence === 0 && qTerms.length && haystack) {
    const hits = qTerms.filter((t) => haystack.includes(t)).length;
    if (hits === qTerms.length) {
      const roleBoost = opts.preferredRole && role === norm(opts.preferredRole) ? 0.06 : 0;
      consider(Math.min(0.92, STRATEGY_WEIGHTS.roleAndToken + roleBoost), 'roleAndToken');
    } else if (hits > 0) {
      consider(STRATEGY_WEIGHTS.partial * (hits / qTerms.length), 'partial');
    }
  }

  if (opts.preferredRole && role && role !== norm(opts.preferredRole) && confidence > 0) {
    confidence = Math.max(0.1, confidence - 0.12);
  }
  if (el.visible === false) confidence *= 0.6;
  if (el.enabled === false) confidence *= 0.7;

  return {
    element: el,
    confidence: Math.round(confidence * 100) / 100,
    strategy,
  };
}

/**
 * Rank all candidate elements and decide whether grounding is confident enough to execute,
 * should re-observe, or must ask the user for clarification.
 * Policy bands:
 *   >= 0.90  -> 'execute'
 *   0.70-0.89 -> 'reobserve' (or disambiguate if close runner-up)
 *   < 0.70   -> 'clarify'
 * @param {Array<Record<string, any>>} candidates
 * @param {string} query
 * @param {{ preferredRole?: string, explicitSelector?: string, limit?: number }} [opts]
 */
export function groundTargetElement(candidates, query, opts = {}) {
  const list = Array.isArray(candidates) ? candidates : [];
  const scored = list
    .map((el) => scoreElementCandidate(el, query, opts))
    .filter((c) => c.confidence > 0)
    .sort((a, b) => b.confidence - a.confidence);

  const top = scored.slice(0, opts.limit || 5);
  if (!top.length) {
    return { decision: 'clarify', best: null, candidates: [], reason: `No element matched "${query}"` };
  }

  const best = top[0];
  const runnerUp = top[1] || null;
  const ambiguous = runnerUp !== null && best.confidence - runnerUp.confidence < 0.08 && runnerUp.confidence >= 0.7;

  if (ambiguous) {
    return {
      decision: 'clarify',
      best,
      candidates: top,
      reason: `Multiple elements closely match "${query}" (${best.confidence} vs ${runnerUp.confidence})`,
    };
  }
  if (best.confidence >= 0.9) {
    return { decision: 'execute', best, candidates: top };
  }
  if (best.confidence >= 0.7) {
    return { decision: 'reobserve', best, candidates: top, reason: `Moderate match confidence (${best.confidence}) for "${query}"` };
  }
  return { decision: 'clarify', best, candidates: top, reason: `Low match confidence (${best.confidence}) for "${query}"` };
}
