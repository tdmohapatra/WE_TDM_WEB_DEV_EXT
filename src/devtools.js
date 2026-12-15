/* ============================================================
   DevTools Panel Registration & Native DevTools Network Bridge
   Directly captures all network traffic populated in DevTools (F12)
   ============================================================ */

const tabId = chrome.devtools.inspectedWindow.tabId;

// Register the DevTools panel
chrome.devtools.panels.create(
  "TDM Inspector",
  "anime_icon.ico",
  "popup.html?tabId=" + tabId,
  function (panel) {
    if (panel && panel.onShown) {
      panel.onShown.addListener(() => {
        backfillHar();
      });
    }
  }
);

function normalizeHeaders(headersArray) {
  if (!headersArray || !Array.isArray(headersArray)) return {};
  const obj = {};
  for (const h of headersArray) {
    if (h && h.name) obj[h.name.toLowerCase()] = h.value;
  }
  return obj;
}

function processHarEntry(entry) {
  if (!entry || !entry.request) return;
  const req = entry.request;
  const res = entry.response || {};
  const url = req.url || '';
  if (!url || url.startsWith('data:') || url.startsWith('chrome-extension:')) return;

  const method = (req.method || 'GET').toUpperCase();
  const reqHeaders = normalizeHeaders(req.headers);
  const resHeaders = normalizeHeaders(res.headers);
  const resourceType = entry._resourceType || (reqHeaders['x-requested-with'] ? 'xhr' : 'fetch');

  let reqBody = req.postData?.text || null;
  if (reqBody && (reqBody[0] === '{' || reqBody[0] === '[')) {
    try { reqBody = JSON.parse(reqBody); } catch (_) {}
  }

  const payload = {
    id: 'dt_' + (entry._requestId || (Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8))),
    type: resourceType,
    method,
    url,
    requestHeaders: reqHeaders,
    requestBody: reqBody,
    timestamp: entry.startedDateTime ? new Date(entry.startedDateTime).getTime() : Date.now(),
    statusCode: (typeof res.status === 'number') ? res.status : 0,
    statusText: res.statusText || (res.status === 0 ? 'Failed' : 'OK'),
    responseTime: Math.round(entry.time || 1),
    responseHeaders: resHeaders,
    responseBody: null,
    error: (res.status >= 400 || res.status === 0) ? (res.statusText || (res.status === 0 ? 'Network Failed' : 'HTTP ' + res.status)) : null,
    fromDevTools: true
  };

  // Asynchronously retrieve response body content from DevTools
  if (typeof entry.getContent === 'function') {
    try {
      entry.getContent((content, _encoding) => {
        if (content != null) {
          if (typeof content === 'string' && (content[0] === '{' || content[0] === '[')) {
            try { payload.responseBody = JSON.parse(content); } catch (_) { payload.responseBody = content; }
          } else {
            payload.responseBody = content;
          }
        }
        chrome.runtime.sendMessage({
          action: 'captureAPI',
          request: payload,
          tabId: tabId
        }, () => {
          if (chrome.runtime.lastError) {}
        });
      });
      return;
    } catch (_) {}
  }

  chrome.runtime.sendMessage({
    action: 'captureAPI',
    request: payload,
    tabId: tabId
  }, () => {
    if (chrome.runtime.lastError) {}
  });
}

function backfillHar() {
  if (chrome.devtools.network && chrome.devtools.network.getHAR) {
    try {
      chrome.devtools.network.getHAR((harLog) => {
        if (harLog && harLog.entries && Array.isArray(harLog.entries)) {
          harLog.entries.forEach(processHarEntry);
        }
      });
    } catch (_) {}
  }
}

// Initial capture of all already populated network requests in inspect mode
backfillHar();

// Real-time stream of all finished requests in inspect mode
if (chrome.devtools.network && chrome.devtools.network.onRequestFinished) {
  chrome.devtools.network.onRequestFinished.addListener(processHarEntry);
}

// Clear on page navigation if appropriate
if (chrome.devtools.network && chrome.devtools.network.onNavigated) {
  chrome.devtools.network.onNavigated.addListener(() => {
    setTimeout(backfillHar, 300);
  });
}
