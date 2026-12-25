/* ── Star Agent V2: Scored Local Intent Router (0-Token, Hybrid/Offline Aware) ──
   Evaluates all candidate intents with deterministic scoring instead of relying on
   the first matching regex in a waterfall. Supports clause-level negation, multi-intent
   detection, conditionals, pronoun/context flags, and shared voice/chat normalization. */

const EXACT_CMD_RE = /^(?:\/(?:clear|qa|upload|help|audit|crawl|diff|export|playbooks?)\b|clear\s+(?:this\s+|current\s+)?chat$)/i;
const NEGATION_CLAUSE_RE = /^(?:please\s+|just\s+|but\s+)?(?:don'?t|do\s+not|never|avoid|skip|without|stop\s+before)\s+(?:click(?:ing)?|press(?:ing)?|tap(?:ping)?|submit(?:ting)?|delet(?:e|ing)|remov(?:e|ing)|check(?:ing)?|uncheck(?:ing)?|toggl(?:e|ing)|fill(?:ing)?|set(?:ting)?|open(?:ing)?|navigat(?:e|ing)|run(?:ning)?|send(?:ing)?)\b/i;

const CHECKBOX_EXPLICIT_RE = /\b(?:checkbox|check\s*box|radio|switch|tick\s*box|option)\b/i;
const SECURITY_RE = /\b(?:security|securty|vulnerabilit(?:y|ies)|vulnerabilty|vuln|owasp|xss|csrf|sqli?|sql\s+injection|cors|csp|hsts|headers?|cookie\s+flags?|jwt|exposed|secret|secrets|leak|leaked|token\s+leak|pii|insecure|weakness(?:es)?|risks?|pen\s*test)\b/i;
const SECURITY_ISSUE_RE = /\b(?:security\s+issue|security\s+issues|security\s+check|security\s+audit|security\s+scan|security\s+risk|security\s+headers?|login\s+security|for\s+vulnerabilit)/i;
const NETWORK_RE = /\b(?:api|apis|endpoint|endpoints|request|requests|traffic|network|fetch|xhr|websocket|ws|sse|4xx|5xx|400|401|403|404|422|500|502|503|failed|failing|slow|latency|status\s*code|errors?)\b/i;
const VERIFY_RE = /\b(?:whether|verify|assert|confirm\s+that|test\s+if|make\s+sure|works?|working|is\s+visible|appears?|exists?|loaded|succeeded?|saved)\b/i;
const PAGE_AUDIT_RE = /\b(?:audit\s+(?:this|the)\s+(?:page|site|app|tab)|full\s+(?:extension\s+)?audit|page\s+audit|run\s+audit|health\s+check|test\s+(?:this|the)\s+(?:entire\s+|whole\s+|current\s+)?page)\b/i;
const RECOVER_RE = /\b(?:fix|retry|resume|recover|continue)\s+(?:the\s+)?(?:failed\s+)?(?:step|task|action)\b|\b(?:fix\s+the\s+failed\s+step(?:\s+and\s+continue)?|continue\s+from\s+(?:last\s+)?failure)\b/i;
const INSPECT_FORM_RE = /\b(?:inspect|read|check|show|list)\s+(?:the\s+|this\s+)?form\b/i;
const CONDITIONAL_VALID_RE = /\bonly\s+if\s+(?:all\s+)?(?:the\s+)?(?:required\s+)?fields?\s+(?:are\s+)?valid\b|\bif\s+(?:all\s+)?(?:required\s+)?fields?\s+(?:are\s+)?valid\b/i;
const NAV_RE = /^(?:please\s+)?(?:re?fresh|re?load|go\s+back|back|previous\s+page|go\s+forward|forward|next\s+page|open|visit|go\s+to|navigate\s+to)\b/i;
const FILL_RE = /\b(?:fill|set|update|change|modify|type|enter|write|input|put)\b/i;
const EXTRACT_RE = /\b(?:extract|export|dump|grab|scrape|download|copy)\s+(?:all\s+)?(?:the\s+)?(?:tables?|links?|images?|contacts?|text|data|json|csv|har|cookies?|storage)\b/i;
const SCREENSHOT_RE = /\b(?:take\s+(?:a\s+)?)?(?:screenshot|screen\s*shot|capture\s+(?:tab|page|screen|full\s*page))\b/i;
const BROKEN_IMG_RE = /\bbroken\s+(?:images?|imgs?|pictures?)\b/i;
const STORAGE_RE = /\b(?:local\s*storage|session\s*storage|indexed\s*db|cookies?|storage)\b/i;
const CLICK_VERB_RE = /^(?:please\s+)?(?:click|press|tap|hit)\b|\bopen\s+the\s+.+\s+button\b/i;
const FIND_RE = /^(?:please\s+)?(?:find|locate|look\s+for|highlight|show\s+me)\s+(?:the\s+)?(.+)$/i;
const SCROLL_RE = /^(?:please\s+)?scroll\s+(?:up|down|top|bottom|left|right)\b/i;
const EXPLAIN_REASON_RE = /\b(?:and\s+)?(?:explain|tell\s+me)\s+why\b|\banalyze\s+why\b|\broot\s*cause\b/i;

const API_STOP_WORDS = new Set([
  'the', 'this', 'that', 'my', 'our', 'all', 'any', 'me', 'a', 'an', 'and', 'or', 'is', 'are', 'to',
  'failed', 'failing', 'slow', 'error', 'errors', 'security', 'issue', 'issues', 'captured', 'recent',
  'last', 'previous', 'prev', 'prior', 'current', 'its', 'their', 'his', 'her', 'some', 'page', 'site',
  'tab', 'app', 'step', 'response', 'headers', 'header',
]);

/**
 * Preserve quoted literals, URLs, emails, and CSS selectors while normalizing surrounding prose.
 * Shared by both voice and chat pipelines.
 * @param {string} raw
 * @returns {{ raw: string, normalized: string, tokens: string[], preserved: string[] }}
 */
export function normalizeCommand(raw) {
  const original = String(raw ?? '').trim();
  if (!original) return { raw: '', normalized: '', tokens: [], preserved: [] };

  /** @type {string[]} */
  const preserved = [];
  const masked = original.replace(
    /("[^"]*"|'[^']*'|https?:\/\/[^\s]+|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|#[A-Za-z_][\w-]*|\[[^\]]+\])/g,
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

  cleaned = cleaned.replace(/__keep_(\d+)__/gi, (_, i) => preserved[Number(i)] ?? '');
  const tokens = cleaned
    .toLowerCase()
    .replace(/[^\w\s/-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  return { raw: original, normalized: cleaned, tokens, preserved };
}

/**
 * Split a compound instruction into clauses and flag negated clauses individually
 * so `"Don't submit anything; just inspect the form"` safely runs the non-negated part.
 * @param {string} raw
 * @returns {Array<{ text: string, negated: boolean }>}
 */
export function splitClausesWithNegation(raw) {
  const parts = String(raw || '')
    .replace(/[.]$/, '')
    .split(/\s*(?:;\s*|\s+\bbut\b\s+|,\s*(?=(?:just\s+|don'?t\b|do\s+not\b|never\b|then\b|and\b)))/i)
    .map((p) => p.replace(/^(?:just|then)\s+/i, '').trim())
    .filter(Boolean);
  return parts.map((text) => ({
    text,
    negated: NEGATION_CLAUSE_RE.test(text),
  }));
}

/**
 * Shared entry normalization for both Voice STT transcripts and Chat text inputs.
 * Preserves names, numbers, emails, URLs, field values, negation, and command order.
 * @param {string} raw
 * @param {{ isVoice?: boolean, mode?: 'hybrid' | 'offline' | 'ai', hasPendingConfirm?: boolean }} [opts]
 */
export function resolveVoiceAndChatInput(raw, opts = {}) {
  let text = String(raw ?? '').trim();
  if (opts.isVoice && text) {
    text = text
      .replace(/\s+at\s+the\s+rate\s+/gi, '@')
      .replace(/\b(\w+)\s+dot\s+(com|org|net|io|ai|dev|in)\b/gi, '$1.$2')
      .replace(/\s+/g, ' ')
      .trim();
  }
  const decision = routeLocalIntent(text, {
    mode: opts.mode === 'offline' ? 'offline' : 'hybrid',
    hasPendingConfirm: opts.hasPendingConfirm,
  });
  return { input: text, isVoice: Boolean(opts.isVoice), decision };
}

/**
 * Extract domain-specific entities and contextual pronoun flags.
 * @param {string} normalized
 * @param {string} original
 */
export function extractEntities(normalized, original) {
  const lower = normalized.toLowerCase();
  /** @type {Record<string, any>} */
  const entities = {};

  const statusMatches = lower.match(/\b(?:[2-5]xx|[2-5]\d\d)\b/g);
  if (statusMatches?.length) entities.statusCodes = [...new Set(statusMatches)];

  const apiTopicM = lower.match(/\b(?:for|on|of|with|in|about)\s+(?:the\s+)?([a-z0-9._/-]+)(?:\s+(?:api|apis|endpoint|endpoints|requests?|calls?|flow))?\b/i);
  const preApiM = lower.match(/\b([a-z0-9._/-]+)\s+(?:api|apis|endpoint|endpoints|requests?|calls?)\b/i);
  const candA = apiTopicM?.[1] || '';
  const candB = preApiM?.[1] || '';
  if (candB && !API_STOP_WORDS.has(candB)) entities.apiFilter = candB;
  else if (candA && !API_STOP_WORDS.has(candA)) entities.apiFilter = candA;

  if (/\b(?:errors?|failed|failing|4xx|5xx|broken)\b/.test(lower)) entities.errorsOnly = true;
  if (/\b(?:slow|latency|timeout|p95|p99)\b/.test(lower)) entities.slowOnly = true;
  if (/\b(?:page|site|app|tab|headers?|cookies?)\b/.test(lower)) entities.includePageAudit = true;

  // Contextual coreference flags
  if (/\b(?:click|press|tap|open)\s+(?:it|that|that\s+one|this\s+one)\b/i.test(lower)) entities.refersToLastElement = true;
  if (/\b(?:his|her|their)\s+\w+/i.test(lower)) entities.refersToLastEntity = true;
  if (/\b(?:previous|last|prior)\s+(?:api|request|response)|(?:its)\s+(?:security\s+)?(?:headers?|body|status|response)/i.test(lower)) {
    entities.refersToLastApi = true;
    entities.useLastApi = true;
  }

  // Checkbox target & desired state
  const chkVerbM = original.replace(/[.]$/, '').match(/^(?:please\s+)?(check|uncheck|toggle)\s+(?:the\s+)?(?:checkbox\s+|check\s*box\s+|radio\s+|box\s+|switch\s+|option\s+)?["']?(.+?)["']?$/i);
  if (chkVerbM) {
    entities.checkboxVerb = chkVerbM[1].toLowerCase();
    entities.checkboxDesired = chkVerbM[1].toLowerCase() === 'check' ? true : chkVerbM[1].toLowerCase() === 'uncheck' ? false : null;
    entities.target = chkVerbM[2].trim();
  }

  // Ordinal / color / positional descriptors
  const ordM = lower.match(/\b(1st|first|2nd|second|3rd|third|4th|fourth|last)\b/);
  if (ordM) entities.ordinal = ordM[1];
  const colorM = lower.match(/\b(blue|red|green|yellow|orange|purple|dark|light|primary|secondary|black|white)\b/);
  if (colorM) entities.color = colorM[1];
  const nearM = lower.match(/\b(?:beside|next\s+to|near|below|above)\s+(?:the\s+)?([a-z0-9_-]+)/i);
  if (nearM) entities.nearbyText = nearM[1];

  const urlM = original.match(/https?:\/\/[^\s]+/i);
  if (urlM) entities.url = urlM[0];

  return entities;
}

/**
 * Evaluate all candidate intents with deterministic scoring (no early greedy return).
 * @param {string} raw
 * @param {{ mode?: 'hybrid' | 'offline', hasPendingConfirm?: boolean }} [opts]
 */
export function routeLocalIntent(raw, opts = {}) {
  const mode = opts.mode === 'offline' ? 'offline' : 'hybrid';
  const norm = normalizeCommand(raw);
  const original = norm.raw;
  const fullText = norm.normalized;
  const entities = extractEntities(fullText, original);

  if (!original) {
    return {
      intent: 'empty',
      confidence: 0,
      action: 'clarify',
      source: 'exact',
      mode,
      negated: false,
      ambiguous: false,
      entities,
      clauses: [],
      secondaryIntents: [],
      condition: null,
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
      ambiguous: false,
      entities,
      clauses: [{ text: original, negated: false }],
      secondaryIntents: [],
      condition: null,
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
      ambiguous: false,
      entities,
      clauses: [{ text: original, negated: false }],
      secondaryIntents: [],
      condition: null,
      candidates: [{ intent: 'exact_command', score: 1.0 }],
    };
  }

  // Clause-level negation analysis
  const clauses = splitClausesWithNegation(original);
  const negatedClauses = clauses.filter((c) => c.negated);
  const safeClauses = clauses.filter((c) => !c.negated);

  // If ALL clauses are negated, halt safely
  if (negatedClauses.length > 0 && safeClauses.length === 0) {
    return {
      intent: 'negated_action',
      confidence: 0.95,
      action: 'clarify',
      source: 'policy',
      mode,
      negated: true,
      ambiguous: false,
      reason: 'Command contains negation — skipping automatic execution.',
      entities,
      clauses,
      secondaryIntents: [],
      condition: null,
      candidates: [{ intent: 'negated_action', score: 0.95 }],
    };
  }

  // Score the safe (non-negated) text when mixed negation exists
  const activeText = negatedClauses.length > 0 ? normalizeCommand(safeClauses.map((c) => c.text).join('; ')).normalized : fullText;
  const condition = CONDITIONAL_VALID_RE.test(activeText) ? { type: 'all_fields_valid' } : null;
  const needsAiExplanation = EXPLAIN_REASON_RE.test(activeText);

  /** @type {Array<{ intent: string, score: number }>} */
  const candidates = [];
  const add = (/** @type {string} */ intent, /** @type {number} */ score) => {
    const clamped = Math.max(0, Math.min(0.99, Math.round(score * 100) / 100));
    if (clamped > 0) candidates.push({ intent, score: clamped });
  };

  const hasRecover = RECOVER_RE.test(activeText);
  const hasSecurity = SECURITY_RE.test(activeText);
  const hasSecurityPhrase = SECURITY_ISSUE_RE.test(activeText);
  const hasNetwork = NETWORK_RE.test(activeText);
  const hasVerify = VERIFY_RE.test(activeText);
  const hasPageAudit = PAGE_AUDIT_RE.test(activeText);
  const hasInspectForm = INSPECT_FORM_RE.test(activeText);
  const hasCheckboxExplicit = CHECKBOX_EXPLICIT_RE.test(activeText);
  const hasFill = FILL_RE.test(activeText);
  const hasNav = NAV_RE.test(activeText);
  const hasExtract = EXTRACT_RE.test(activeText);
  const hasScreenshot = SCREENSHOT_RE.test(activeText);
  const hasBrokenImg = BROKEN_IMG_RE.test(activeText);
  const hasStorage = STORAGE_RE.test(activeText);
  const hasClick = CLICK_VERB_RE.test(activeText);
  const hasFind = FIND_RE.test(activeText);
  const hasScroll = SCROLL_RE.test(activeText);

  // 0. Recovery / resume ("Fix the failed step and continue.") — must beat network_inspection
  if (hasRecover) {
    add('recover_resume', 0.94);
  }

  // 1. Security audit (calibrated so "Check login security." / "Check its security headers." stay local >= 0.85)
  if (hasSecurity || hasSecurityPhrase) {
    let s = 0.82;
    if (hasSecurityPhrase) s += 0.12;
    if (hasNetwork) s += 0.05;
    if (entities.apiFilter) s += 0.04;
    if (/^(?:check|scan|find|audit|inspect|analyze|review|show|list)\b/.test(activeText)) s += 0.04;
    add('security_audit', s);
  }

  // 2. Network / API inspection (non-security, non-recover)
  if (hasNetwork && !hasSecurity && !hasSecurityPhrase && !hasRecover) {
    let s = 0.72;
    if (entities.errorsOnly || entities.slowOnly || entities.statusCodes?.length) s += 0.16;
    if (/^(?:show|get|list|find|check|inspect|filter|see)\b/.test(activeText)) s += 0.08;
    if (hasVerify) s -= 0.18;
    add('network_inspection', s);
  }

  // 3. Functional verification ("Check whether login works")
  if (hasVerify) {
    let s = 0.76;
    if (/^(?:check\s+whether|check\s+if|verify|assert|confirm\s+that|test\s+if|make\s+sure)\b/.test(activeText)) s += 0.16;
    add('functional_verification', s);
  }

  // 4. Full page audit ("Audit this page", "Test this entire page")
  if (hasPageAudit && !hasSecurityPhrase) {
    add('page_audit', 0.92);
  }

  // 5. Inspect form (especially from "Don't submit anything; just inspect the form")
  if (hasInspectForm && !hasFill && !hasSecurity) {
    add('inspect_form', 0.91);
  }

  // 6. Checkbox / switch toggle
  if (entities.checkboxVerb && negatedClauses.length === 0) {
    if (entities.checkboxVerb === 'uncheck' || entities.checkboxVerb === 'toggle') {
      add('toggle_check', 0.94);
    } else if (hasCheckboxExplicit) {
      add('toggle_check', 0.95);
    } else {
      let s = 0.88;
      if (hasSecurity || hasSecurityPhrase) s -= 0.75;
      if (hasNetwork) s -= 0.65;
      if (hasVerify) s -= 0.7;
      if (hasPageAudit || hasBrokenImg || hasStorage || hasInspectForm) s -= 0.6;
      if (/^(?:for|that|this|if|whether|why|how|what|when|where|who|out|all)\b/i.test(entities.target || '')) s -= 0.7;
      if ((entities.target || '').split(/\s+/).length > 4) s -= 0.3;
      add('toggle_check', s);
    }
  }

  // 7. Action intents
  if (hasBrokenImg) add('broken_images', 0.93);
  if (hasScreenshot) add('screenshot', 0.93);
  if (hasStorage && !hasSecurity) add('storage_inspection', 0.89);
  if (hasExtract) add('extraction', 0.90);
  if (hasScroll) add('scroll', 0.92);
  if (hasClick) add('click_element', entities.refersToLastElement ? 0.88 : 0.91);
  if (hasFind && !hasBrokenImg && !hasSecurity && !hasNetwork && negatedClauses.length > 0) {
    add('find_element', 0.90);
  } else if (hasFind && !hasBrokenImg && !hasSecurity && !hasNetwork && !hasClick) {
    add('find_element', 0.86);
  }
  if (hasFill && !hasSecurity) {
    add('form_fill', /\b(?:with|to|as|into|in)\b/.test(activeText) ? 0.90 : 0.72);
  }
  if (hasNav && !hasFill && !hasClick) {
    add('navigation', /^(?:re?fresh|re?load|go\s+back|back|go\s+forward|forward)\b/.test(activeText) || Boolean(entities.url) ? 0.91 : 0.75);
  }

  // Conditional submit
  if (condition && /\bsubmit\b/i.test(activeText)) {
    add('conditional_submit', 0.90);
  }

  candidates.sort((a, b) => b.score - a.score);
  const top = candidates[0] || { intent: 'unknown', score: 0 };
  const runnerUp = candidates[1] || null;
  const ambiguous = runnerUp !== null && top.score - runnerUp.score < 0.12 && runnerUp.score >= 0.65;

  /** @type {string[]} */
  const secondaryIntents = [];
  if (needsAiExplanation) secondaryIntents.push('ai_explain');

  /** @type {'execute_local' | 'ai_fallback' | 'clarify'} */
  let action;
  if (ambiguous) {
    action = mode === 'offline' ? 'clarify' : 'ai_fallback';
  } else if (top.score >= 0.85) {
    action = 'execute_local';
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
    hasNegatedClause: negatedClauses.length > 0,
    ambiguous,
    entities,
    clauses,
    secondaryIntents,
    needsAiExplanation,
    condition,
    candidates: candidates.slice(0, 5),
    normalized: activeText,
  };
}
