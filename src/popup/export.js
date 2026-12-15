/* ── Request Export Helpers (JSON, HAR 1.2, Postman 2.1) ── */

/**
 * @param {Blob} blob
 * @param {string} name
 */
export function dl(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

/**
 * @param {Array<any>} allReqs
 * @param {(msg: string) => void} showToast
 */
export function exportJsonData(allReqs, showToast) {
  if (!allReqs.length) return showToast('Nothing to export.');
  const blob = new Blob(
    [JSON.stringify({ exportedAt: new Date().toISOString(), count: allReqs.length, requests: allReqs }, null, 2)],
    { type: 'application/json' }
  );
  dl(blob, `tdm-inspector-${Date.now()}.json`);
}

/**
 * @param {Array<any>} reqs
 * @param {(url: string) => URL | null} tryUrl
 * @param {(msg: string) => void} showToast
 */
export function exportHarData(reqs, tryUrl, showToast) {
  const apiReqs = reqs.filter((r) => r.type === 'fetch' || r.type === 'xhr');
  if (!apiReqs.length) return showToast('No fetch/XHR requests to export.');

  const entries = apiReqs.map((r) => {
    const urlObj = tryUrl(r.url);
    const reqHeaders = Object.entries(r.requestHeaders || {}).map(([k, v]) => ({ name: k, value: String(v) }));
    const resHeaders = Object.entries(r.responseHeaders || {}).map(([k, v]) => ({ name: k, value: String(v) }));
    const bodyText =
      r.requestBody != null
        ? typeof r.requestBody === 'string'
          ? r.requestBody
          : JSON.stringify(r.requestBody)
        : '';
    const resBodyText =
      r.responseBody != null
        ? typeof r.responseBody === 'string'
          ? r.responseBody
          : JSON.stringify(r.responseBody)
        : '';
    const mimeType = r.requestHeaders?.['content-type'] || 'application/octet-stream';
    const resMimeType = r.responseHeaders?.['content-type'] || 'application/octet-stream';
    const elapsed = r.responseTime != null ? Math.round(r.responseTime) : -1;

    return {
      startedDateTime: new Date(r.timestamp || Date.now()).toISOString(),
      time: elapsed,
      request: {
        method: r.method,
        url: r.url,
        httpVersion: 'HTTP/1.1',
        headers: reqHeaders,
        queryString: urlObj ? [...urlObj.searchParams.entries()].map(([k, v]) => ({ name: k, value: v })) : [],
        ...(bodyText ? { postData: { mimeType, text: bodyText } } : {}),
        headersSize: -1,
        bodySize: bodyText ? bodyText.length : -1,
      },
      response: {
        status: r.statusCode || 0,
        statusText: r.statusText || '',
        httpVersion: 'HTTP/1.1',
        headers: resHeaders,
        content: { size: resBodyText.length, mimeType: resMimeType, text: resBodyText },
        redirectURL: '',
        headersSize: -1,
        bodySize: resBodyText.length,
      },
      cache: {},
      timings: { send: 0, wait: elapsed, receive: 0 },
    };
  });

  const har = { log: { version: '1.2', creator: { name: 'TDM_WEB_DEV_EXT', version: '2.0' }, entries } };
  dl(new Blob([JSON.stringify(har, null, 2)], { type: 'application/json' }), `network-${Date.now()}.har`);
  showToast(`Exported ${entries.length} request${entries.length !== 1 ? 's' : ''} as HAR`);
}

/**
 * @param {Array<any>} reqs
 * @param {(url: string) => URL | null} tryUrl
 * @param {(msg: string) => void} showToast
 */
export function exportPostmanData(reqs, tryUrl, showToast) {
  const apiReqs = reqs.filter((r) => r.type === 'fetch' || r.type === 'xhr');
  if (!apiReqs.length) return showToast('No fetch/XHR requests to export.');

  const items = apiReqs.map((r) => {
    const urlObj = tryUrl(r.url);
    const rawUrl = {
      raw: r.url,
      protocol: urlObj?.protocol?.replace(':', '') || 'https',
      host: urlObj ? urlObj.hostname.split('.') : [r.url],
      path: urlObj ? urlObj.pathname.replace(/^\//, '').split('/') : [],
      query: urlObj ? [...urlObj.searchParams.entries()].map(([k, v]) => ({ key: k, value: v })) : [],
    };
    const headers = Object.entries(r.requestHeaders || {})
      .filter(([k]) => !/^(content-length|host|connection)$/i.test(k))
      .map(([k, v]) => ({ key: k, value: String(v) }));
    const body =
      r.requestBody != null && !['GET', 'HEAD'].includes(r.method)
        ? {
            mode: 'raw',
            raw: typeof r.requestBody === 'string' ? r.requestBody : JSON.stringify(r.requestBody, null, 2),
            options: { raw: { language: 'json' } },
          }
        : { mode: 'none' };
    return {
      name: (urlObj ? urlObj.pathname || '/' : r.url).slice(0, 80),
      request: { method: r.method, header: headers, url: rawUrl, body },
    };
  });

  const collection = {
    info: {
      name: `TDM_WEB_DEV_EXT — ${new Date().toLocaleDateString()}`,
      schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    },
    item: items,
  };
  dl(new Blob([JSON.stringify(collection, null, 2)], { type: 'application/json' }), `postman-collection-${Date.now()}.json`);
  showToast(`Exported ${items.length} request${items.length !== 1 ? 's' : ''} as Postman collection`);
}
