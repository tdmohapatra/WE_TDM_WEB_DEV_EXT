/* ── Star Agent V2: Snapshot-Versioned Semantic Page Observer ── */
import { isDestructiveTarget, redactSecretValue, wrapUntrustedPageData } from './policy-validator.js';

let _snapshotSeq = 0;

/**
 * Merge all-frame `executeScript` action-map results preserving real `frameId` values.
 * @param {Array<{ frameId?: number, result?: { url?: string, title?: string, items?: any[], summary?: string } }>} execResults
 * @param {number} [maxItems=50]
 */
export function mergeActionMapFrames(execResults, maxItems = 50) {
  const list = Array.isArray(execResults) ? execResults : [];
  const top = list.find((e) => e && e.frameId === 0 && e.result) || list.find((e) => e && e.result) || null;
  /** @type {Array<Record<string, any>>} */
  const merged = [];
  const summaries = [];

  for (const entry of list) {
    const res = entry?.result;
    if (!res) continue;
    const frameId = typeof entry.frameId === 'number' ? entry.frameId : 0;
    if (res.summary) {
      summaries.push(frameId === 0 ? res.summary : `[iframe:${frameId}] ${res.summary.slice(0, 300)}`);
    }
    if (!Array.isArray(res.items)) continue;
    for (const it of res.items) {
      if (!it) continue;
      merged.push({
        ...it,
        frameId,
        isDestructive: Boolean(it.isDestructive) || isDestructiveTarget(it.text || '', it.selector || '', it.href || ''),
      });
    }
  }

  // Prefer actionable buttons/controls in top frame first, then iframes, then nav links
  merged.sort((a, b) => {
    const aLink = a.tag === 'a' || a.role === 'link' ? 1 : 0;
    const bLink = b.tag === 'a' || b.role === 'link' ? 1 : 0;
    if (aLink !== bLink) return aLink - bLink;
    return (a.frameId || 0) - (b.frameId || 0);
  });

  const items = merged.slice(0, maxItems).map((it, idx) => ({ ...it, idx: idx + 1 }));
  return {
    url: top?.result?.url || '',
    title: top?.result?.title || '',
    frameCount: list.filter((e) => e && e.result).length,
    items,
    summary: summaries.join('\n').slice(0, 1200),
  };
}

/**
 * Merge all-frame `aiVerifyPage` results so text present in any frame counts as found.
 * @param {Array<{ frameId?: number, result?: { found?: boolean, title?: string, url?: string } }>} execResults
 */
export function mergeVerifyFrames(execResults) {
  const list = Array.isArray(execResults) ? execResults : [];
  const hit = list.find((e) => e?.result?.found);
  const top = list.find((e) => e?.frameId === 0 && e?.result) || list.find((e) => e?.result);
  if (hit && hit.result) {
    return {
      found: true,
      frameId: typeof hit.frameId === 'number' ? hit.frameId : 0,
      title: top?.result?.title || hit.result.title || '',
      url: top?.result?.url || hit.result.url || '',
    };
  }
  return {
    found: false,
    frameId: typeof top?.frameId === 'number' ? top.frameId : 0,
    title: top?.result?.title || '',
    url: top?.result?.url || '',
  };
}

/**
 * Build a versioned semantic page snapshot combining DOM elements, redacted inputs, and API/error telemetry.
 * @param {{
 *   url?: string,
 *   title?: string,
 *   elements?: any[],
 *   inputs?: any[],
 *   apis?: any[],
 *   consoleErrors?: any[],
 *   summary?: string,
 *   snapshotId?: string,
 *   timestamp?: number,
 *   maxAgeMs?: number,
 * }} data
 */
export function buildSemanticSnapshot(data = {}) {
  const timestamp = typeof data.timestamp === 'number' ? data.timestamp : Date.now();
  const snapshotId = data.snapshotId || `snap_${timestamp.toString(36)}_${++_snapshotSeq}`;
  const rawEls = Array.isArray(data.elements) ? data.elements : [];
  const rawInps = Array.isArray(data.inputs) ? data.inputs : [];
  const rawApis = Array.isArray(data.apis) ? data.apis : [];
  const rawErrs = Array.isArray(data.consoleErrors) ? data.consoleErrors : [];

  const elements = rawEls.slice(0, 40).map((it, idx) => ({
    id: `e${idx + 1}`,
    idx: it.idx ?? idx + 1,
    snapshotId,
    tag: String(it.tag || '').toLowerCase(),
    role: it.role || (it.tag === 'a' ? 'link' : it.tag === 'button' ? 'button' : 'interactive'),
    name: String(it.text || it.ariaLabel || it.name || '').trim().slice(0, 80),
    selector: String(it.selector || ''),
    frameId: typeof it.frameId === 'number' ? it.frameId : 0,
    href: it.href || '',
    visible: it.visible !== false,
    enabled: it.enabled !== false && !it.disabled,
    isDestructive: Boolean(it.isDestructive) || isDestructiveTarget(it.text || '', it.selector || '', it.href || ''),
  }));

  const inputs = rawInps
    .filter((it) => it && it.visible !== false)
    .slice(0, 20)
    .map((it, idx) => ({
      id: `f${idx + 1}`,
      snapshotId,
      tag: String(it.tag || 'input').toLowerCase(),
      type: String(it.type || '').toLowerCase(),
      role: it.role || (it.tag === 'select' ? 'combobox' : 'textbox'),
      label: String(it.label || it.name || it.placeholder || it.selector || '').trim().slice(0, 80),
      selector: String(it.selector || ''),
      frameId: typeof it.frameId === 'number' ? it.frameId : 0,
      required: Boolean(it.required),
      invalid: Boolean(it.invalid || it.ariaInvalid === 'true'),
      errorText: it.errorText ? String(it.errorText).slice(0, 120) : '',
      value: redactSecretValue(it.value, it),
    }));

  const failedApis = rawApis
    .filter((r) => r && ((Number(r.statusCode) >= 400) || r.error))
    .slice(0, 5)
    .map((r) => ({
      id: r.id,
      method: r.method || 'GET',
      url: String(r.url || '').slice(0, 120),
      statusCode: r.statusCode ?? null,
      error: r.error ? String(r.error).slice(0, 100) : '',
      responseTime: r.responseTime ?? null,
    }));

  return {
    snapshotId,
    url: String(data.url || ''),
    title: String(data.title || ''),
    timestamp,
    maxAgeMs: typeof data.maxAgeMs === 'number' ? data.maxAgeMs : 15000,
    elements,
    inputs,
    summary: String(data.summary || '').slice(0, 1200),
    apiSummary: {
      total: rawApis.length,
      failedCount: failedApis.length,
      recentFailed: failedApis,
    },
    errorCount: rawErrs.length,
  };
}

/**
 * Determine whether an observation snapshot has expired or no longer matches the current URL.
 * @param {{ timestamp?: number, maxAgeMs?: number, url?: string } | null | undefined} snapshot
 * @param {string} [currentUrl]
 * @param {number} [now]
 * @returns {boolean}
 */
export function isSnapshotStale(snapshot, currentUrl = '', now = Date.now()) {
  if (!snapshot || typeof snapshot.timestamp !== 'number') return true;
  if (now - snapshot.timestamp > (snapshot.maxAgeMs || 15000)) return true;
  if (currentUrl && snapshot.url && currentUrl !== snapshot.url) return true;
  return false;
}

/**
 * Format a semantic snapshot into compact, prompt-injection-safe context blocks for an LLM.
 * @param {ReturnType<typeof buildSemanticSnapshot>} snapshot
 * @returns {string}
 */
export function formatSnapshotForPrompt(snapshot) {
  if (!snapshot) return '';
  const blocks = [];

  if (snapshot.elements.length) {
    const lines = snapshot.elements.slice(0, 35).map(
      (e) =>
        `[${e.idx}] ${e.tag.toUpperCase()}${e.frameId ? `@f${e.frameId}` : ''} "${e.name}" (${e.selector})${e.isDestructive ? ' [DESTRUCTIVE]' : ''}`
    );
    blocks.push(wrapUntrustedPageData(`clickable_elements:${snapshot.snapshotId}`, lines.join('\n'), 3200));
  }

  if (snapshot.inputs.length) {
    const lines = snapshot.inputs.slice(0, 15).map(
      (f) =>
        `- <${f.tag}${f.type ? ` type="${f.type}"` : ''}${f.required ? ' required' : ''}${f.invalid ? ' invalid' : ''}> label="${f.label}" selector="${f.selector}" value="${f.value}"${f.errorText ? ` error="${f.errorText}"` : ''}`
    );
    blocks.push(wrapUntrustedPageData(`visible_inputs:${snapshot.snapshotId}`, lines.join('\n'), 2400));
  }

  if (snapshot.apiSummary?.recentFailed?.length) {
    const lines = snapshot.apiSummary.recentFailed.map(
      (a) => `- ${a.method} ${a.url} → ${a.statusCode ?? 'ERR'}${a.error ? ` (${a.error})` : ''}`
    );
    blocks.push(`[RECENT FAILED APIS (${snapshot.apiSummary.failedCount})]:\n${lines.join('\n')}`);
  }

  return blocks.join('\n\n');
}
