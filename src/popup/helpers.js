/* ── Pure helper utilities for popup.js ── */
/**
 * @param {unknown} v
 * @param {number} [max]
 */
export function limitAiValue(v, max = 500) {
  if (v == null) return null;
  const s = typeof v === 'string' ? v : (() => { try { return JSON.stringify(v); } catch (_) { return String(v); } })();
  return s.length > max ? s.slice(0, max) + '…[truncated]' : s;
}
