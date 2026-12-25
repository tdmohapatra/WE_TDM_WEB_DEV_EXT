/* ── Star Agent V2: Scored Local Intent Router (0-Token, Hybrid/Offline Aware) ──
   Evaluates all candidate intents with deterministic scoring instead of relying on
   the first matching regex in a waterfall. Preserves quoted values, selectors, and URLs. */

const EXACT_CMD_RE = /^(?:\/(?:clear|qa|upload|help|audit|crawl|diff|export|playbooks?)\b|clear\s+(?:this\s+|current\s+)?chat$)/i;
const NEGATION_RE = /^(?:please\s+)?(?:don'?t|do\s+not|never|avoid|skip|stop\s+before)\s+(?:click(?:ing)?|press(?:ing)?|tap(?:ping)?|submit(?:ting)?|delet(?:e|ing)|remov(?:e|ing)|check(?:ing)?|uncheck(?:ing)?|toggl(?:e|ing)|fill(?:ing)?|set(?:ting)?|open(?:ing)?|navigat(?:e|ing)|run(?:ning)?|send(?:ing)?)\b/i;

const CHECKBOX_EXPLICIT_RE = /\b(?:checkbox|check\s*box|radio|switch|tick\s*box|option)\b/i;
const SECURITY_RE = /\b(?:security|securty|vulnerabilit(?:y|ies)|vulnerabilty|vuln|owasp|xss|csrf|sqli?|sql\s+injection|cors|csp|hsts|headers?|cookie\s+flags?|jwt|exposed|secret|secrets|leak|leaked|token\s+leak|pii|insecure|weakness(?:es)?|risks?|pen\s*test)\b/i;
const SECURITY_ISSUE_RE = /\b(?:security\s+issue|security\s+issues|security\s+check|security\s+audit|security\s+scan|security\s+risk|for\s+vulnerabilit)/i;
const NETWORK_RE = /\b(?:api|apis|endpoint|endpoints|request|requests|traffic|network|fetch|xhr|websocket|ws|sse|4xx|5xx|400|401|403|404|422|500|502|503|failed|failing|slow|latency|status\s*code|errors?)\b/i;
const VERIFY_RE = /\b(?:whether|verify|assert|confirm\s+that|test\s+if|make\s+sure|works?|working|is\s+visible|appears?|exists?|loaded|succeeded?)\b/i;
const PAGE_AUDIT_RE = /\b(?:audit\s+(?:this|the)\s+(?:page|site|app|tab)|full\s+(?:extension\s+)?audit|page\s+audit|run\s+audit|health\s+check)\b/i;
const NAV_RE = /^(?:please\s+)?(?:re?fresh|re?load|go\s+back|back|previous\s+page|go\s+forward|forward|next\s+page|open|visit|go\s+to|navigate\s+to)\b/i;
const FILL_RE = /\b(?:fill|set|update|change|modify|type|enter|write|input)\b/i;
const EXTRACT_RE = /\b(?:extract|export|dump|grab|scrape|download|copy)\s+(?:all\s+)?(?:the\s+)?(?:tables?|links?|images?|contacts?|text|data|json|csv|har|cookies?|storage)\b/i;
const SCREENSHOT_RE = /\b(?:take\s+(?:a\s+)?)?(?:screenshot|screen\s*shot|capture\s+(?:tab|page|screen|full\s*page))\b/i;
const BROKEN_IMG_RE = /\bbroken\s+(?:images?|imgs?|pictures?)\b/i;
const STORAGE_RE = /\b(?:local\s*storage|session\s*storage|indexed\s*db|cookies?|storage)\b/i;

/**
 * Preserve quoted literals, URLs, and CSS selectors while normalizing surrounding command prose
 * (lowercase filler removal + common voice typos).
 * @param {string} raw
 * @returns {{ raw: string, normalized: string, tokens: string[], preserved: string[] }}
 */
export function normalizeCommand(raw) {
  const original = String(raw ?? '').trim();
  if (!original) return { raw: '', normalized: '', tokens: [], preserved: [] };

  /** @type {string[]} */
  const preserved = [];
  // Stash quoted values, http(s) URLs, and CSS id/attribute selectors untouched
  const masked = original.replace(
    /("[^"]*"|'[^']*'|https?:\/\/[^\s]+|#[A-Za-z_][\w-]*|\[[^\]]+\])/g,
    (m) => {
      const idx = preserved.push(m) - 1;
      return `__KEEP_${idx}__`;
    }
  );

  let cleaned = masked
    .toLowerCase()
    .replace(/^(?:please|pls|plz|can\s+you|could\s+you|now|hey|ok(?:ay)?)\s+/i, '')
    .replace(/\bchech\b/g, 'check')
    .replace(/\bsecurty\b/g, 'security')
    .replace(/\bvulnerabilty\b/g, 'vulnerability')
    .replace(/\bisues?\b/g, (m) => (m.endsWith('s') ? 'issues' : 'issue'))
    .replace(/\breqests?\b/g, (m) => (m.endsWith('s') ? 'requests' : 'request'))
    .replace(/\s+/g, ' ')
    .trim();

  // Restore preserved segments verbatim
  cleaned = cleaned.replace(/__keep_(\d+)__/gi, (_, i) => preserved[Number(i)] ?? '');
  const tokens = cleaned
    .toLowerCase()
    .replace(/[^\w\s/-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  return { raw: original, normalized: cleaned, tokens, preserved };
}

/**
 * Extract domain-specific entities from a normalized command.
 * @param {string} normalized
 * @param {string} original
 */
export function extractEntities(normalized, original) {
  const lower = normalized.toLowerCase();
  /** @type {Record<string, any>} */
  const entities = {};

  // Status codes (e.g., 401, 404, 422, 500, 4xx, 5xx)
  const statusMatches = lower.match(/\b(?:[2-5]xx|[2-5]\d\d)\b/g);
  if (statusMatches?.length) entities.statusCodes = [...new Set(statusMatches)];

  // API filter keyword (e.g., "login", "auth", "checkout", "users", "payment")
  const apiTopicM = lower.match(/\b(?:for|on|of|with|in|about)\s+(?:the\s+)?([a-z0-9._/-]+)(?:\s+(?:api|apis|endpoint|endpoints|requests?|calls?|flow))?\b/i);
  const preApiM = lower.match(/\b([a-z0-9._/-]+)\s+(?:api|apis|endpoint|endpoints|requests?|calls?)\b/i);
  const stopWords = new Set(['the', 'this', 'that', 'my', 'our', 'all', 'any', 'me', 'a', 'an', 'and', 'or', 'is', 'are', 'to', 'failed', 'failing', 'slow', 'error', 'errors', 'security', 'issue', 'issues', 'captured', 'recent', 'last', 'some', 'page', 'site', 'tab', 'app']);
  const candA = apiTopicM?.[1] || '';
  const candB = preApiM?.[1] || '';
  if (candB && !stopWords.has(candB)) entities.apiFilter = candB;
  else if (candA && !stopWords.has(candA)) entities.apiFilter = candA;

  if (/\b(?:failed|failing|error|errors|4xx|5xx|broken)\b/.test(lower)) entities.errorsOnly = true;
  if (/\b(?:slow|latency|timeout|p95|p99)\b/.test(lower)) entities.slowOnly = true;
  if (/\b(?:page|site|app|tab|headers?|cookies?)\b/.test(lower)) entities.includePageAudit = true;

  // Checkbox target & desired state
  const chkVerbM = original.match(/^(?:please\s+)?(check|uncheck|toggle)\s+(?:the\s+)?(?:checkbox\s+|check\s*box\s+|radio\s+|box\s+|switch\s+|option\s+)?["']?(.+?)["']?$/i);
  if (chkVerbM) {
    entities.checkboxVerb = chkVerbM[1].toLowerCase();
    entities.checkboxDesired = chkVerbM[1].toLowerCase() === 'check' ? true : chkVerbM[1].toLowerCase() === 'uncheck' ? false : null;
    entities.target = chkVerbM[2].trim();
  }

  // URL entity
  const urlM = original.match(/https?:\/\/[^\s]+/i);
  if (urlM) entities.url = urlM[0];

  return entities;
}

/**
 * Evaluate all candidate intents with deterministic scoring (no early greedy return).
 * Provisional policy thresholds:
 *   >= 0.85 & clear margin (>= 0.12) -> execute_local
 *   0.65 - 0.84 or close tie         -> ai_fallback (hybrid) | clarify (offline)
 *   < 0.65                           -> ai_fallback (hybrid) | clarify (offline)
 * @param {string} raw
 * @param {{ mode?: 'hybrid' | 'offline', hasPendingConfirm?: boolean }} [opts]
 */
export function routeLocalIntent(raw, opts = {}) {
  const mode = opts.mode === 'offline' ? 'offline' : 'hybrid';
  const norm = normalizeCommand(raw);
  const original = norm.raw;
  const text = norm.normalized;
  const entities = extractEntities(text, original);

  if (!original) {
    return {
      intent: 'empty',
      confidence: 0,
      action: 'clarify',
      source: 'exact',
      mode,
      negated: false,
      entities,
      candidates: [],
    };
  }

  // Layer 0: Dedicated high-priority exact commands & pending confirmations
  if (opts.hasPendingConfirm && /^(?:yes|y|no|n|ok|cancel|stop|confirm|[1-9])$/i.test(original)) {
    return {
      intent: 'confirm_response',
      confidence: 1.0,
      action: 'execute_local',
      source: 'exact',
      mode,
      negated: false,
      entities,
      candidates: [{ intent: 'confirm_response', score: 1.0 }],
    };
  }
  if (EXACT_CMD_RE.test(original)) {
    return {
      intent: 'exact_command',
      confidence: 1.0,
      action: 'execute_local',
      source: 'exact',
      mode,
      negated: false,
      entities,
      candidates: [{ intent: 'exact_command', score: 1.0 }],
    };
  }

  // Safety negation guard ("don't click submit", "do not delete user", "never check remember me")
  if (NEGATION_RE.test(text)) {
    return {
      intent: 'negated_action',
      confidence: 0.95,
      action: 'clarify',
      source: 'policy',
      mode,
      negated: true,
      reason: 'Command contains negation — skipping automatic execution.',
      entities,
      candidates: [{ intent: 'negated_action', score: 0.95 }],
    };
  }

  /** @type {Array<{ intent: string, score: number }>} */
  const candidates = [];
  const add = (/** @type {string} */ intent, /** @type {number} */ score) => {
    const clamped = Math.max(0, Math.min(0.99, Math.round(score * 100) / 100));
    if (clamped > 0) candidates.push({ intent, score: clamped });
  };

  const hasSecurity = SECURITY_RE.test(text);
  const hasSecurityPhrase = SECURITY_ISSUE_RE.test(text);
  const hasNetwork = NETWORK_RE.test(text);
  const hasVerify = VERIFY_RE.test(text);
  const hasPageAudit = PAGE_AUDIT_RE.test(text);
  const hasCheckboxExplicit = CHECKBOX_EXPLICIT_RE.test(text);
  const hasFill = FILL_RE.test(text);
  const hasNav = NAV_RE.test(text);
  const hasExtract = EXTRACT_RE.test(text);
  const hasScreenshot = SCREENSHOT_RE.test(text);
  const hasBrokenImg = BROKEN_IMG_RE.test(text);
  const hasStorage = STORAGE_RE.test(text);

  // 1. Security audit (highest semantic specificity when security terms appear)
  if (hasSecurity || hasSecurityPhrase) {
    let s = 0.78;
    if (hasSecurityPhrase) s += 0.14;
    if (hasNetwork) s += 0.06;
    if (entities.apiFilter) s += 0.04;
    if (/^(?:check|scan|find|audit|inspect|analyze|review|show|list)\b/.test(text)) s += 0.04;
    add('security_audit', s);
  }

  // 2. Network / API inspection (non-security)
  if (hasNetwork && !hasSecurity && !hasSecurityPhrase) {
    let s = 0.72;
    if (entities.errorsOnly || entities.slowOnly || entities.statusCodes?.length) s += 0.16;
    if (/^(?:show|get|list|find|check|inspect|filter|see)\b/.test(text)) s += 0.08;
    if (hasVerify) s -= 0.18;
    add('network_inspection', s);
  }

  // 3. Functional verification ("Check whether login works", "verify Dashboard appears")
  if (hasVerify) {
    let s = 0.76;
    if (/^(?:check\s+whether|check\s+if|verify|assert|confirm\s+that|test\s+if|make\s+sure)\b/.test(text)) s += 0.16;
    add('functional_verification', s);
  }

  // 4. Full page audit ("Audit this page")
  if (hasPageAudit && !hasSecurityPhrase) {
    add('page_audit', 0.92);
  }

  // 5. Checkbox / switch toggle — strictly separated from "check <condition/issue>"
  if (entities.checkboxVerb) {
    if (entities.checkboxVerb === 'uncheck' || entities.checkboxVerb === 'toggle') {
      add('toggle_check', 0.94);
    } else if (hasCheckboxExplicit) {
      add('toggle_check', 0.95);
    } else {
      let s = 0.88;
      if (hasSecurity || hasSecurityPhrase) s -= 0.75;
      if (hasNetwork) s -= 0.65;
      if (hasVerify) s -= 0.7;
      if (hasPageAudit || hasBrokenImg || hasStorage) s -= 0.6;
      if (/^(?:for|that|this|if|whether|why|how|what|when|where|who|out|all)\b/i.test(entities.target || '')) s -= 0.7;
      if ((entities.target || '').split(/\s+/).length > 4) s -= 0.3;
      add('toggle_check', s);
    }
  }

  // 6. Other deterministic tool intents
  if (hasBrokenImg) add('broken_images', 0.93);
  if (hasScreenshot) add('screenshot', 0.93);
  if (hasStorage && !hasSecurity) add('storage_inspection', 0.89);
  if (hasExtract) add('extraction', 0.90);
  if (hasFill && !hasSecurity) {
    add('form_fill', /\b(?:with|to|as|into|in)\b/.test(text) ? 0.90 : 0.72);
  }
  if (hasNav && !hasFill) {
    add('navigation', /^(?:re?fresh|re?load|go\s+back|back|go\s+forward|forward)\b/.test(text) || Boolean(entities.url) ? 0.91 : 0.75);
  }

  candidates.sort((a, b) => b.score - a.score);
  const top = candidates[0] || { intent: 'unknown', score: 0 };
  const runnerUp = candidates[1] || null;
  const ambiguous = runnerUp !== null && top.score - runnerUp.score < 0.12 && runnerUp.score >= 0.65;

  /** @type {'execute_local' | 'ai_fallback' | 'clarify'} */
  let action;
  if (ambiguous) {
    action = mode === 'offline' ? 'clarify' : 'ai_fallback';
  } else if (top.score >= 0.85) {
    action = 'execute_local';
  } else if (top.score >= 0.65) {
    action = mode === 'offline' ? 'clarify' : 'ai_fallback';
  } else {
    action = mode === 'offline' ? 'clarify' : 'ai_fallback';
  }

  return {
    intent: top.intent,
    confidence: top.score,
    action,
    source: 'scored',
    mode,
    negated: false,
    ambiguous,
    entities,
    candidates: candidates.slice(0, 5),
    normalized: text,
  };
}
