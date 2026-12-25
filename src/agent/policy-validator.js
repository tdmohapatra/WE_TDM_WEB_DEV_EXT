/* ── Star Agent V2: Zero-Dependency Action Validator, Risk Policy & Secret Redaction ── */

export const ALLOWED_ACTIONS = Object.freeze([
  'observe',
  'search',
  'fill',
  'select',
  'click',
  'clickText',
  'clickSelector',
  'scroll',
  'extract',
  'wait',
  'verify',
  'navigate',
  'inspect_api',
  'run_audit',
  'replay_api',
  'ask_user',
]);

const ALLOWED_ACTION_SET = new Set(ALLOWED_ACTIONS);

export const DESTRUCTIVE_RE =
  /\b(delete|remove|logout|log\s*out|sign\s*out|pay|checkout|purchase|unsubscribe|revoke|destroy|transfer|wire|refund|cancel\s+account|drop\s+table|truncate|submit\s+order|place\s+order|deactivate|terminate|reset\s+password|format|erase)\b/i;

export const SECRET_FIELD_RE =
  /\b(passw(?:or)?d|pwd|secret|token|api[-_\s]?key|access[-_\s]?key|auth(?:orization)?|bearer|credential|card[-_\s]?num(?:ber)?|cc[-_\s]?num|cvv|cvc|ssn|otp|pin|private[-_\s]?key|client[-_\s]?secret)\b/i;

const SECRET_VALUE_RES = [
  /^Bearer\s+\S{12,}/i,
  /\bsk-[A-Za-z0-9_-]{16,}\b/,
  /\bAIza[A-Za-z0-9_-]{20,}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/,
];

/** @type {Record<string, 'low' | 'medium' | 'high'>} */
const BASE_RISK = {
  observe: 'low',
  search: 'low',
  scroll: 'low',
  extract: 'low',
  wait: 'low',
  verify: 'low',
  inspect_api: 'low',
  run_audit: 'low',
  ask_user: 'low',
  fill: 'medium',
  select: 'medium',
  click: 'medium',
  clickText: 'medium',
  clickSelector: 'medium',
  navigate: 'medium',
  replay_api: 'high',
};

/**
 * Determine whether a target looks destructive / irreversible.
 * Checks visible text, CSS selector, and href together so selector-only actions cannot bypass it.
 * @param {string} [text]
 * @param {string} [selector]
 * @param {string} [href]
 * @returns {boolean}
 */
export function isDestructiveTarget(text = '', selector = '', href = '') {
  return (
    DESTRUCTIVE_RE.test(String(text || '')) ||
    DESTRUCTIVE_RE.test(String(selector || '')) ||
    DESTRUCTIVE_RE.test(String(href || ''))
  );
}

/**
 * Detect whether a DOM field metadata object likely holds sensitive data.
 * @param {{ type?: string, label?: string, name?: string, id?: string, ariaLabel?: string, placeholder?: string, selector?: string, autocomplete?: string } | null | undefined} field
 * @returns {boolean}
 */
export function isSecretField(field) {
  if (!field || typeof field !== 'object') return false;
  const type = String(field.type || '').toLowerCase();
  if (type === 'password') return true;
  const ac = String(field.autocomplete || '').toLowerCase();
  if (ac.includes('password') || ac.startsWith('cc-') || ac === 'one-time-code') return true;
  const probe = [field.label, field.name, field.id, field.ariaLabel, field.placeholder, field.selector]
    .filter(Boolean)
    .join(' ');
  return SECRET_FIELD_RE.test(probe);
}

/**
 * Redact sensitive values before sending page state to LLMs or logs.
 * @param {any} value
 * @param {any} [fieldMeta]
 * @returns {string}
 */
export function redactSecretValue(value, fieldMeta = null) {
  const s = value == null ? '' : String(value);
  if (!s) return '';
  if (fieldMeta && isSecretField(fieldMeta)) return '[REDACTED]';
  for (const re of SECRET_VALUE_RES) {
    if (re.test(s)) return '[REDACTED]';
  }
  return s;
}

/**
 * Wrap untrusted webpage text inside explicit delimiter tags so LLMs treat it strictly as data.
 * Neutralizes embedded closing tags that attempt to escape the wrapper.
 * @param {string} sourceLabel
 * @param {any} content
 * @param {number} [maxChars=4200]
 * @returns {string}
 */
export function wrapUntrustedPageData(sourceLabel, content, maxChars = 4200) {
  const safeLabel = String(sourceLabel || 'page').replace(/["<>]/g, '').slice(0, 80);
  const raw = String(content ?? '').slice(0, Math.max(0, maxChars));
  const escaped = raw.replace(/<\/?\s*untrusted_page_data\b[^>]*>/gi, '[escaped_tag]');
  return `<untrusted_page_data source="${safeLabel}">\n${escaped}\n</untrusted_page_data>`;
}

/**
 * Validate whether a navigation URL is strictly http(s) and optionally within allowed origins.
 * @param {string} rawUrl
 * @param {string[]} [allowedOrigins]
 * @returns {{ ok: boolean, reason?: string, origin?: string }}
 */
export function validateNavUrl(rawUrl, allowedOrigins = []) {
  const s = String(rawUrl || '').trim();
  if (!s) return { ok: false, reason: 'Missing navigation URL' };
  let parsed;
  try {
    parsed = new URL(s);
  } catch (_) {
    return { ok: false, reason: `Invalid URL: ${s}` };
  }
  if (!/^https?:$/i.test(parsed.protocol)) {
    return { ok: false, reason: `Blocked non-http(s) URL scheme: ${parsed.protocol}` };
  }
  if (Array.isArray(allowedOrigins) && allowedOrigins.length > 0) {
    const allowed = allowedOrigins.some((o) => String(o || '').toLowerCase() === parsed.origin.toLowerCase());
    if (!allowed) {
      return { ok: false, reason: `Origin not in allowedOrigins: ${parsed.origin}` };
    }
  }
  return { ok: true, origin: parsed.origin };
}

/**
 * Validate a single structured operator action against the allowlist and risk policy.
 * @param {any} rawAction
 * @param {{ allowedOrigins?: string[], requireApprovalForMedium?: boolean, autoApproveHighRisk?: boolean }} [opts]
 * @returns {{ ok: boolean, allowed: boolean, requiresApproval: boolean, risk: 'low'|'medium'|'high', reason?: string, action?: Record<string, any> }}
 */
export function validateAction(rawAction, opts = {}) {
  if (!rawAction || typeof rawAction !== 'object' || Array.isArray(rawAction)) {
    return { ok: false, allowed: false, requiresApproval: false, risk: 'high', reason: 'Action must be an object' };
  }
  const type = String(rawAction.type || rawAction.action || '').trim();
  if (!ALLOWED_ACTION_SET.has(type)) {
    return { ok: false, allowed: false, requiresApproval: false, risk: 'high', reason: `Disallowed action type: "${type || '(empty)'}"` };
  }

  /** @type {'low' | 'medium' | 'high'} */
  let risk = BASE_RISK[type] || 'medium';
  let reason = '';

  if (type === 'fill') {
    const fq = String(rawAction.fieldQuery || rawAction.target || '').trim();
    if (!fq) return { ok: false, allowed: false, requiresApproval: false, risk: 'medium', reason: 'fill requires fieldQuery/target' };
    if (rawAction.value === undefined) {
      return { ok: false, allowed: false, requiresApproval: false, risk: 'medium', reason: 'fill requires value' };
    }
    if (isSecretField({ label: fq, selector: rawAction.selector || '' })) {
      risk = 'high';
      reason = `Filling sensitive field "${fq}" requires explicit confirmation`;
    }
  } else if (type === 'select') {
    if (!String(rawAction.fieldQuery || rawAction.target || rawAction.selector || '').trim()) {
      return { ok: false, allowed: false, requiresApproval: false, risk: 'medium', reason: 'select requires target or selector' };
    }
  } else if (type === 'click') {
    const item = rawAction.item || {};
    const dest = Boolean(item.isDestructive) || isDestructiveTarget(item.text || rawAction.text, item.selector || rawAction.selector, item.href || rawAction.href);
    if (dest) {
      risk = 'high';
      reason = `Destructive click target "${item.text || rawAction.text || item.selector || 'element'}" requires approval`;
    }
  } else if (type === 'clickText') {
    const q = String(rawAction.query || rawAction.text || '').trim();
    if (!q) return { ok: false, allowed: false, requiresApproval: false, risk: 'medium', reason: 'clickText requires query/text' };
    if (isDestructiveTarget(q, rawAction.selector || '', '')) {
      risk = 'high';
      reason = `Destructive action "${q}" requires approval`;
    }
  } else if (type === 'clickSelector') {
    const sel = String(rawAction.selector || '').trim();
    if (!sel) return { ok: false, allowed: false, requiresApproval: false, risk: 'medium', reason: 'clickSelector requires selector' };
    if (Boolean(rawAction.isDestructive) || isDestructiveTarget(rawAction.text || '', sel, rawAction.href || '')) {
      risk = 'high';
      reason = `Destructive selector "${sel}" requires approval`;
    }
  } else if (type === 'navigate') {
    const check = validateNavUrl(rawAction.url || rawAction.value || '', opts.allowedOrigins);
    if (!check.ok) {
      return { ok: false, allowed: false, requiresApproval: false, risk: 'high', reason: check.reason };
    }
  } else if (type === 'replay_api') {
    const method = String(rawAction.method || 'GET').toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      risk = 'low';
    } else {
      risk = 'high';
      reason = `Replaying mutating ${method} request requires approval`;
    }
  }

  const requiresApproval =
    (risk === 'high' && !opts.autoApproveHighRisk) ||
    (risk === 'medium' && Boolean(opts.requireApprovalForMedium));

  return {
    ok: true,
    allowed: true,
    requiresApproval,
    risk,
    ...(reason ? { reason } : {}),
    action: { ...rawAction, type },
  };
}

/**
 * Validate a sequence of operator actions and partition blocked / approval-gated entries.
 * @param {any[]} actions
 * @param {{ allowedOrigins?: string[], requireApprovalForMedium?: boolean, autoApproveHighRisk?: boolean }} [opts]
 */
export function validateActionPlan(actions, opts = {}) {
  /** @type {Array<Record<string, any>>} */
  const valid = [];
  /** @type {Array<{ action: any, reason: string }>} */
  const blocked = [];
  /** @type {Array<{ action: Record<string, any>, risk: 'low'|'medium'|'high', reason: string }>} */
  const needsApproval = [];

  for (const raw of Array.isArray(actions) ? actions : []) {
    const res = validateAction(raw, opts);
    if (!res.ok || !res.allowed || !res.action) {
      blocked.push({ action: raw, reason: res.reason || 'Blocked by policy' });
      continue;
    }
    valid.push(res.action);
    if (res.requiresApproval) {
      needsApproval.push({
        action: res.action,
        risk: res.risk,
        reason: res.reason || `${res.risk} risk action requires approval`,
      });
    }
  }

  return { valid, blocked, needsApproval };
}

/**
 * Detect whether freeform text (prompts, extracted snippets, API metadata, memory) contains
 * secrets, credentials, tokens, card numbers, SSNs, or personal email addresses.
 * @param {any} text
 * @returns {{ hasSensitive: boolean, kinds: string[] }}
 */
export function detectSensitiveDataInText(text) {
  const s = String(text ?? '');
  if (!s) return { hasSensitive: false, kinds: [] };
  /** @type {string[]} */
  const kinds = [];
  if (/(?:password|passwd|pwd|client_secret|api[_-]?key)\s*[:=]\s*["']?[^\s"']{4,}/i.test(s)) kinds.push('credential');
  if (SECRET_VALUE_RES.some((re) => re.test(s))) kinds.push('token');
  if (/\b(?:\d[ -]*?){13,19}\b/.test(s)) kinds.push('card');
  if (/\b\d{3}-\d{2}-\d{4}\b/.test(s)) kinds.push('ssn');
  if (/\b(?:cookie|set-cookie|authorization)\s*:/i.test(s)) kinds.push('auth_header');
  return { hasSensitive: kinds.length > 0, kinds };
}

/**
 * Redact detected tokens, credentials, cards, SSNs, and auth headers before AI disclosure or memory storage.
 * @param {any} text
 * @param {number} [maxChars=4200]
 * @returns {string}
 */
export function sanitizeForAiDisclosure(text, maxChars = 4200) {
  let s = String(text ?? '').slice(0, Math.max(0, maxChars));
  if (!s) return '';
  s = s.replace(/((?:password|passwd|pwd|client_secret|api[_-]?key)\s*[:=]\s*["']?)[^\s"',&]+/gi, '$1[REDACTED]');
  s = s.replace(/Bearer\s+\S{12,}/gi, 'Bearer [REDACTED]');
  s = s.replace(/\bsk-[A-Za-z0-9_-]{16,}\b/g, '[REDACTED_KEY]');
  s = s.replace(/\bAIza[A-Za-z0-9_-]{20,}\b/g, '[REDACTED_KEY]');
  s = s.replace(/\bgh[pousr]_[A-Za-z0-9]{20,}\b/g, '[REDACTED_KEY]');
  s = s.replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, '[REDACTED_JWT]');
  s = s.replace(/\b(?:\d[ -]*?){13,19}\b/g, '[REDACTED_CARD]');
  s = s.replace(/\b\d{3}-\d{2}-\d{4}\b/g, '[REDACTED_SSN]');
  return s;
}
