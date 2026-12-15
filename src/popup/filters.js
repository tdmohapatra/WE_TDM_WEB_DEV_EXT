/* ── Pure Request Filtering Helpers ── */

/** @param {any} r */
export function contentTypeClass(r) {
  const ct = String(r?.responseHeaders?.['content-type'] || '').toLowerCase();
  if (!ct) return '';
  if (ct.includes('json')) return 'json';
  if (ct.includes('html')) return 'html';
  if (ct.includes('xml')) return 'xml';
  if (ct.includes('image/')) return 'image';
  if (ct.includes('javascript')) return 'js';
  if (ct.includes('text/')) return 'text';
  return 'other';
}

/**
 * Filter captured requests based on active UI criteria.
 * @param {Array<any>} all
 * @param {{
 *   q: string, regexSearch: boolean, method: string, status: string, type: string,
 *   ctype: string, size: number, chip: string, extras: Set<string>, pageOrigin: string,
 *   pinnedIds: Set<string>, annotations: Record<string, string>,
 *   bodySizeFn: (r: any) => number, statusClassFn: (r: any) => string
 * }} opts
 */
export function applyRequestFilters(all, opts) {
  let regexObj = null;
  if (opts.regexSearch && opts.q) {
    try {
      regexObj = new RegExp(opts.q, 'i');
    } catch (_) {}
  }
  const qLower = opts.regexSearch ? '' : opts.q.toLowerCase();

  return all.filter((r) => {
    if (opts.chip === '2xx') {
      if (!r.statusCode || r.statusCode < 200 || r.statusCode >= 300) return false;
    } else if (opts.chip === 'err') {
      if (!((r.statusCode && r.statusCode >= 400) || r.error || r.type === 'error')) return false;
    } else if (opts.chip === 'slow') {
      if (!r.responseTime || r.responseTime <= 500) return false;
    } else if (opts.chip === 'mocked') {
      if (!r.mocked) return false;
    } else if (opts.chip === 'ws') {
      if (r.type !== 'websocket' && r.type !== 'sse') return false;
    } else if (opts.chip === 'pinned') {
      if (!opts.pinnedIds.has(String(r.id))) return false;
    }

    if (opts.extras.size) {
      if (opts.extras.has('thirdparty')) {
        let o = '';
        try { o = new URL(r.url).origin; } catch (_) {}
        if (!o || !opts.pageOrigin || o === opts.pageOrigin) return false;
      }
      if (opts.extras.has('auth')) {
        const h = r.requestHeaders || {};
        if (!Object.keys(h).some((k) => k.toLowerCase() === 'authorization' || k.toLowerCase() === 'cookie')) {
          return false;
        }
      }
      if (opts.extras.has('redirect') && !r.redirected) return false;
      if (opts.extras.has('noted') && !opts.annotations[String(r.id)]) return false;
    }

    if (opts.ctype && contentTypeClass(r) !== opts.ctype) return false;
    if (opts.size && opts.bodySizeFn(r) < opts.size) return false;

    if (opts.q) {
      const hay = [
        r.url, r.method, r.statusCode || '', r.target || '',
        r.event || '', r.error || '', opts.annotations[String(r.id)] || '',
        r.initiator?.file || '',
      ].join(' ');
      if (regexObj) {
        if (!regexObj.test(hay)) return false;
      } else if (!hay.toLowerCase().includes(qLower)) {
        return false;
      }
    }

    if (opts.method && r.method !== opts.method) return false;
    if (opts.type && r.type !== opts.type) return false;
    if (opts.status) {
      const c = opts.statusClassFn(r);
      if (opts.status === 'pending') {
        if (c !== 'pending') return false;
      } else if (c !== 's' + opts.status) {
        return false;
      }
    }
    return true;
  });
}
