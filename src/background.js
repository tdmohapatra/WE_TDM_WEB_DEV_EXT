import { fetchWebPageContent, performAgenticWebSearch } from './bg/web-search.js';
import { runZeroKeyDataTool } from './bg/data-tools.js';
import { callAiCompletion, callAiImageGeneration, callAiTranscribe, streamAiCompletion } from './bg/ai-providers.js';
import { DEFAULT_SETTINGS, hostOf } from './bg/settings.js';
import { idbPutMany, idbDeleteKeys, idbClearTab, idbLoadTab, idbStats } from './bg/indexeddb.js';
import { pageExecConsole, pageQueryElements, pageElementAction, pageAutoFillForms, pageFillField, pageRunFullAudit, pageAttachFile, pageInspectElementDetail, pageExtractWebData, pageFindTextElements } from './bg/operator-actions.js';
import { mergeActionMapFrames, mergeVerifyFrames } from './agent/semantic-observer.js';

/* ── Settings (persisted in chrome.storage.local under `tdm_settings`) ── */
let settings = { ...DEFAULT_SETTINGS };
let LIMIT = settings.maxRequests;

async function loadSettings() {
  try {
    const d = await chrome.storage.local.get('tdm_settings');
    settings = { ...DEFAULT_SETTINGS, ...(d.tdm_settings || {}) };
  } catch (_) { settings = { ...DEFAULT_SETTINGS }; }
  LIMIT = Math.max(50, Math.min(10000, parseInt(settings.maxRequests, 10) || 1000));
}
loadSettings();
let mascotLiveEnabled = false;
async function loadMascotFlag() {
  try {
    const d = await chrome.storage.local.get('app_ai_config_v3');
    mascotLiveEnabled = Boolean(d?.app_ai_config_v3?.liveAnimations);
  } catch (_) { mascotLiveEnabled = false; }
}
const mascotFlagReady = loadMascotFlag();
async function emitMascotEvent(tabId, payload) {
  await mascotFlagReady;
  if (!mascotLiveEnabled || !tabId) return;
  try {
    chrome.tabs.sendMessage(tabId, { ...payload, action: 'tdmMascotEvent', mascotAction: payload.action || '' }).catch(() => {});
  } catch (_) {}
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.tdm_settings) loadSettings();
  if (area === 'local' && changes.app_ai_config_v3) {
    mascotLiveEnabled = Boolean(changes.app_ai_config_v3.newValue?.liveAnimations);
  }
});

function captureAllowedByFilters(req) {
  if (!req) return false;
  if (req.type === 'dom-event' && settings.captureDomEvents === false) return false;
  if (req.type === 'error' && settings.captureErrors === false) return false;
  const host = hostOf(req.url || '');
  if (host) {
    const inc = settings.includeDomains || [];
    const exc = settings.excludeDomains || [];
    if (inc.length && !inc.some((d) => d && host.includes(d))) return false;
    if (exc.length && exc.some((d) => d && host.includes(d))) return false;
  }
  return true;
}

// In-memory atomic map with LRU eviction to cap service-worker RAM (IndexedDB is the backing store)
const MAX_CACHED_TABS = 15;
const tabRequestsMap = new Map();
const tabSeq = new Map();          /* monotonically increasing change counter per tab */
const dirtyIds = new Map();        /* tabId -> Set(ids) awaiting IDB flush */
const pendingSaves = new Map();
const diagErrors = [];
function recordDiagError(scope, err) {
  diagErrors.push({ at: Date.now(), scope, message: err?.message || String(err || 'Unknown error') });
  if (diagErrors.length > 50) diagErrors.shift();
}

function touchTabCache(tabId) {
  if (!tabRequestsMap.has(tabId)) return;
  const val = tabRequestsMap.get(tabId);
  tabRequestsMap.delete(tabId);
  tabRequestsMap.set(tabId, val);
  if (tabRequestsMap.size > MAX_CACHED_TABS) {
    for (const oldestTabId of tabRequestsMap.keys()) {
      if (oldestTabId === tabId) continue;
      if (!dirtyIds.has(oldestTabId) && !pendingSaves.has(oldestTabId)) {
        tabRequestsMap.delete(oldestTabId);
        break;
      }
    }
  }
}

function getTabListSync(tabId) {
  if (!tabRequestsMap.has(tabId)) {
    tabRequestsMap.set(tabId, []);
  }
  touchTabCache(tabId);
  return tabRequestsMap.get(tabId);
}
function nextSeq(tabId) {
  const s = (tabSeq.get(tabId) || 0) + 1;
  tabSeq.set(tabId, s);
  return s;
}

/* Notify open inspector windows that data changed (throttled per tab) */
const _notifyTimers = new Map();
function notifyUpdated(tabId) {
  if (_notifyTimers.has(tabId)) return;
  _notifyTimers.set(tabId, setTimeout(() => {
    _notifyTimers.delete(tabId);
    try { chrome.runtime.sendMessage({ action: 'tdmUpdated', tabId }).catch(() => {}); } catch (_) {}
  }, 120));
}

function markDirty(tabId, id) {
  if (!dirtyIds.has(tabId)) dirtyIds.set(tabId, new Set());
  dirtyIds.get(tabId).add(id);
}

function scheduleSaveToSession(tabId) {
  notifyUpdated(tabId);
  if (pendingSaves.has(tabId)) return;
  pendingSaves.set(tabId, setTimeout(async () => {
    pendingSaves.delete(tabId);
    try {
      const list = tabRequestsMap.get(tabId) || [];
      const dirty = dirtyIds.get(tabId);
      dirtyIds.delete(tabId);
      if (!dirty || !dirty.size) return;
      const toPut = [];
      const remaining = new Set(dirty);
      for (let i = 0; i < list.length && remaining.size > 0; i++) {
        const rec = list[i];
        if (remaining.has(rec.id)) {
          toPut.push(rec);
          remaining.delete(rec.id);
        }
      }
      const toDelete = Array.from(remaining);
      await idbPutMany(tabId, toPut);
      await idbDeleteKeys(tabId, toDelete);
    } catch (err) { recordDiagError('idbFlush', err); }
  }, 80));
}

async function ensureTabLoaded(tabId) {
  if (tabRequestsMap.has(tabId)) {
    touchTabCache(tabId);
    return tabRequestsMap.get(tabId);
  }
  try {
    const list = await idbLoadTab(tabId);
    if (!tabRequestsMap.has(tabId)) {
      tabRequestsMap.set(tabId, list);
      tabSeq.set(tabId, list.reduce((m, r) => Math.max(m, r._seq || 0), 0));
    }
  } catch (err) {
    recordDiagError('idbLoadTab', err);
    if (!tabRequestsMap.has(tabId)) tabRequestsMap.set(tabId, []);
  }
  touchTabCache(tabId);
  return tabRequestsMap.get(tabId);
}

/* Drop records older than the retention window and beyond the cap */
function applyRetention(tabId, list) {
  let removed = [];
  const mins = parseInt(settings.retentionMinutes, 10) || 0;
  if (mins > 0) {
    const cutoff = Date.now() - mins * 60000;
    const keep = [];
    for (const r of list) {
      if ((r.timestamp || 0) < cutoff) removed.push(r.id); else keep.push(r);
    }
    if (removed.length) list.splice(0, list.length, ...keep);
  }
  if (list.length > LIMIT) {
    removed = removed.concat(list.slice(LIMIT).map((r) => r.id));
    list.length = LIMIT;
  }
  if (removed.length) {
    removed.forEach((id) => markDirty(tabId, id));
    nextSeq(tabId);
    scheduleSaveToSession(tabId);
  }
  return removed.length;
}

const getMocks = () => new Promise(resolve =>
  chrome.storage.local.get('mocks', d => resolve(d.mocks || []))
);
const setMocks = (mocks) => new Promise(resolve =>
  chrome.storage.local.set({ mocks }, resolve)
);

async function pushMocksToTab(tabId, mocks) {
  if (!tabId) return;
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      func: (rules) => { window.__API_MOCK_RULES__ = rules; },
      args: [mocks],
    });
  } catch (_) {}
}

/* ── Capture control state ── */
let capturePaused = false;
const blockedUrls = new Set();
let _aiCallInFlight = false;

/* ── Persist & restore volatile SW state across restarts ── */
async function restoreState() {
  try {
    const d = await chrome.storage.session.get(['capturePaused', 'blockedUrls']);
    capturePaused = d.capturePaused ?? false;
    if (Array.isArray(d.blockedUrls)) d.blockedUrls.forEach(u => blockedUrls.add(u));
  } catch (_) {}
}
restoreState();

/* ── AI context menu ── */
function createAiContextMenus() {
  chrome.contextMenus.removeAll(() => {
    if (chrome.runtime.lastError) { /* ignore */ }
    const menus = [
      { id: 'ai-know-selection', title: 'Ask AI about selected text', contexts: ['selection'] },
      { id: 'ai-know-image', title: 'Ask AI about this image', contexts: ['image'] },
      { id: 'ai-know-page', title: 'Ask AI about this page', contexts: ['page'] }
    ];
    for (const item of menus) {
      chrome.contextMenus.create(item, () => {
        if (chrome.runtime.lastError) { /* ignore duplicate errors silently */ }
      });
    }
  });
}

async function getPageText(tabId) {
  try {
    const response = await chrome.tabs.sendMessage(tabId, { action: 'getPageContext' });
    return response?.text || '';
  } catch (_) {
    // Restricted pages do not expose content scripts; AI can still use the URL and captured data.
    return '';
  }
}

chrome.runtime.onInstalled.addListener(createAiContextMenus);

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab?.id) return;

  let prompt = '';
  if (info.menuItemId === 'ai-know-selection') {
    prompt = 'Explain and help me understand this selected text:\n\n' + (info.selectionText || '');
  } else if (info.menuItemId === 'ai-know-image') {
    prompt = 'Describe and explain this image.';
  } else if (info.menuItemId === 'ai-know-page') {
    const pageText = await getPageText(tab.id);
    prompt = 'Summarize and explain this page. Page title: ' + (tab.title || '') +
      '\nPage URL: ' + (info.pageUrl || tab.url || '') +
      (pageText ? '\n\nPage text:\n' + pageText.slice(0, 12000) : '');
  } else {
    return;
  }

  try {
    const url = chrome.runtime.getURL(`popup.html?tabId=${tab.id}&prompt=${encodeURIComponent(prompt)}`);
    openStandaloneWindow(url);
  } catch (_) {}
});

function normUrl(url) {
  try { const u = new URL(url); return u.origin + u.pathname; } catch (_) { return url; }
}

let _standaloneWinId = null;
async function openStandaloneWindow(url) {
  if (_standaloneWinId != null) {
    try {
      const win = await chrome.windows.get(_standaloneWinId);
      if (win) {
        const [tab] = await chrome.tabs.query({ windowId: _standaloneWinId });
        if (tab?.id) {
          await chrome.tabs.update(tab.id, { url, active: true });
        }
        await chrome.windows.update(_standaloneWinId, { focused: true });
        return;
      }
    } catch (_) {
      _standaloneWinId = null;
    }
  }

  const createdWin = await chrome.windows.create({
    url,
    type: 'popup',
    width: 1400,
    height: 900,
    focused: true
  });
  _standaloneWinId = createdWin.id;
}

chrome.action.onClicked.addListener(async (tab) => {
  const url = chrome.runtime.getURL(`popup.html?tabId=${tab?.id || ''}`);
  openStandaloneWindow(url);
});

/* ── Message handlers ── */
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {

  if (msg.action === 'openAiContext' && msg.prompt) {
    (async () => {
      try {
        let tabId = msg.tabId || null;
        if (!tabId) {
          const win = await chrome.windows.getLastFocused({ windowTypes: ['normal'] });
          const [tab] = await chrome.tabs.query({ active: true, windowId: win.id });
          tabId = tab?.id ?? null;
        }

        let prompt = String(msg.prompt);
        if (msg.includePageContext && tabId) {
          const pageText = await getPageText(tabId);
          if (pageText) prompt += '\n\nCurrent page text:\n' + pageText.slice(0, 12000);
        }

        const url = chrome.runtime.getURL(`popup.html?tabId=${tabId || ''}&prompt=${encodeURIComponent(prompt.slice(0, 24000))}`);
        openStandaloneWindow(url);
        sendResponse({ ok: true });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  function handleCaptureApi(tabId, req, list) {
    if (!req) return false;
    if (blockedUrls.has(normUrl(req.url || ''))) return false;
    if (!captureAllowedByFilters(req)) return false;

    // 1. Check by ID first
    let i = list.findIndex((r) => r.id === req.id);

    // 2. No exact ID match: correlate a DevTools HAR entry with the page-hook record of the
    //    same request (different ids, one side fromDevTools). Never merge two hook records —
    //    parallel or polling calls to the same URL are distinct requests.
    if (i < 0 && req.url) {
      const incomingDevtools = !!req.fromDevTools;
      i = list.findIndex((r) =>
        r.url === req.url &&
        r.method === req.method &&
        !!r.fromDevTools !== incomingDevtools &&
        Math.abs((r.timestamp || 0) - (req.timestamp || 0)) < 3500
      );
    }

    const seq = nextSeq(tabId);
    if (i >= 0) {
      const existing = list[i];
      list[i] = {
        ...existing,
        ...req,
        id: existing.id,
        requestHeaders: (req.requestHeaders && Object.keys(req.requestHeaders).length) ? req.requestHeaders : (existing.requestHeaders || {}),
        requestBody: req.requestBody != null ? req.requestBody : existing.requestBody,
        statusCode: req.statusCode != null ? req.statusCode : existing.statusCode,
        statusText: req.statusText != null ? req.statusText : existing.statusText,
        responseTime: req.responseTime != null ? req.responseTime : existing.responseTime,
        responseHeaders: (req.responseHeaders && Object.keys(req.responseHeaders).length) ? req.responseHeaders : (existing.responseHeaders || {}),
        responseBody: req.responseBody != null ? req.responseBody : existing.responseBody,
        error: req.error != null ? req.error : existing.error,
        initiator: req.initiator || existing.initiator || null,
        _seq: seq,
      };
      markDirty(tabId, list[i].id);
    } else {
      req._seq = seq;
      list.unshift(req);
      markDirty(tabId, req.id);
    }
    return true;
  }

  if (msg.action === 'captureAPIBatch' && Array.isArray(msg.requests)) {
    const tabId = msg.tabId || sender.tab?.id;
    if (!tabId) { sendResponse({ ok: false, error: 'No tab id' }); return true; }
    if (capturePaused) { sendResponse({ ok: true, skipped: 'paused' }); return true; }
    const list = getTabListSync(tabId);
    let captured = 0;
    for (const req of msg.requests) {
      if (handleCaptureApi(tabId, req, list)) captured++;
    }
    if (captured > 0) {
      applyRetention(tabId, list);
      scheduleSaveToSession(tabId);
    }
    sendResponse({ ok: true, captured });
    return true;
  }

  if (msg.action === 'captureAPI') {
    const tabId = msg.tabId || sender.tab?.id;
    if (!tabId) { sendResponse({ ok: false, error: 'No tab id' }); return true; }
    if (capturePaused) { sendResponse({ ok: true, skipped: 'paused' }); return true; }
    if (!msg.request) { sendResponse({ ok: false }); return true; }
    const list = getTabListSync(tabId);
    if (handleCaptureApi(tabId, msg.request, list)) {
      applyRetention(tabId, list);
      scheduleSaveToSession(tabId);
    }
    sendResponse({ ok: true });
    return true;
  }

  if (msg.action === 'getAPIs') {
    (async () => {
      let tabId = msg.tabId || null;
      let tabUrl = null;
      if (!tabId) {
        try {
          const win = await chrome.windows.getLastFocused({ windowTypes: ['normal'] });
          const [tab] = await chrome.tabs.query({ active: true, windowId: win.id });
          tabId = tab?.id ?? null;
          tabUrl = tab?.url ?? null;
        } catch (_) {}
      } else {
        try {
          const tab = await chrome.tabs.get(tabId);
          tabUrl = tab?.url ?? null;
        } catch (_) {}
      }
      const list = tabId ? await ensureTabLoaded(tabId) : [];
      if (tabId) applyRetention(tabId, list);
      const mocks = await getMocks();
      const seq = tabId ? (tabSeq.get(tabId) || 0) : 0;
      const base = {
        tabId, tabUrl, seq,
        paused: capturePaused,
        blockedUrls: [...blockedUrls],
        mocks,
        settings,
      };
      const since = Number(msg.sinceSeq);
      if (Number.isFinite(since) && since > 0 && since <= seq) {
        /* Incremental sync: only records that changed since the client's last seq */
        if (since === seq) { sendResponse({ ...base, unchanged: true }); return; }
        sendResponse({
          ...base,
          delta: true,
          ids: list.map((r) => r.id),
          changed: list.filter((r) => (r._seq || 0) > since),
        });
        return;
      }
      sendResponse({ ...base, requests: [...list] });
    })();
    return true;
  }

  if (msg.action === 'clearAPIs') {
    (async () => {
      let tabId = msg.tabId || null;
      if (!tabId) {
        try {
          const win = await chrome.windows.getLastFocused({ windowTypes: ['normal'] });
          const [tab] = await chrome.tabs.query({ active: true, windowId: win.id });
          tabId = tab?.id ?? null;
        } catch (_) {}
      }
      if (tabId) {
        tabRequestsMap.set(tabId, []);
        dirtyIds.delete(tabId);
        clearTimeout(pendingSaves.get(tabId));
        pendingSaves.delete(tabId);
        nextSeq(tabId);
        await idbClearTab(tabId).catch(() => {});
        notifyUpdated(tabId);
      }
      sendResponse({ ok: true });
    })();
    return true;
  }

  /* ── Bulk delete selected requests ── */
  if (msg.action === 'deleteAPIs') {
    (async () => {
      const tabId = msg.tabId;
      const ids = new Set((msg.ids || []).map(String));
      if (!tabId || !ids.size) { sendResponse({ ok: false }); return; }
      const list = await ensureTabLoaded(tabId);
      const keep = [];
      const removed = [];
      for (const r of list) { if (ids.has(String(r.id))) removed.push(r.id); else keep.push(r); }
      tabRequestsMap.set(tabId, keep);
      removed.forEach((id) => markDirty(tabId, id));
      nextSeq(tabId);
      scheduleSaveToSession(tabId);
      sendResponse({ ok: true, removed: removed.length });
    })();
    return true;
  }

  /* ── Import a batch of requests (HAR / JSON / session restore) into a tab's capture list ── */
  if (msg.action === 'importAPIs') {
    (async () => {
      const tabId = msg.tabId;
      const items = Array.isArray(msg.requests) ? msg.requests : [];
      if (!tabId || !items.length) { sendResponse({ ok: false }); return; }
      const list = await ensureTabLoaded(tabId);
      const existing = new Set(list.map((r) => String(r.id)));
      let added = 0;
      for (const r of items) {
        if (!r || existing.has(String(r.id))) continue;
        r._seq = nextSeq(tabId);
        list.unshift(r);
        markDirty(tabId, r.id);
        added++;
      }
      applyRetention(tabId, list);
      scheduleSaveToSession(tabId);
      sendResponse({ ok: true, added });
    })();
    return true;
  }

  /* ── Settings ── */
  if (msg.action === 'getSettings') {
    (async () => {
      const stats = await idbStats();
      sendResponse({ ok: true, settings, defaults: DEFAULT_SETTINGS, storage: stats, tabsTracked: tabRequestsMap.size, diagErrors: diagErrors.slice(-20) });
    })();
    return true;
  }
  if (msg.action === 'setSettings') {
    (async () => {
      const next = { ...settings, ...(msg.settings || {}) };
      await chrome.storage.local.set({ tdm_settings: next }).catch(() => {});
      await loadSettings();
      sendResponse({ ok: true, settings });
    })();
    return true;
  }

  /* ── Screenshot of the inspected tab ── */
  if (msg.action === 'captureScreenshot') {
    (async () => {
      try {
        let tab = null;
        if (msg.tabId) tab = await chrome.tabs.get(msg.tabId).catch(() => null);
        if (tab && !tab.active) await chrome.tabs.update(tab.id, { active: true }).catch(() => {});
        const windowId = tab?.windowId;
        const dataUrl = await chrome.tabs.captureVisibleTab(windowId, { format: 'png' });
        sendResponse({ ok: true, dataUrl, title: tab?.title || '', url: tab?.url || '' });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  /* ── DOM inspector / element picker / recorder bridge (content.js does the work) ── */
  if (msg.action === 'recorderQuery' && sender.tab?.id) {
    const rec = recordingTabs.get(sender.tab.id);
    sendResponse({ recording: !!rec, opts: rec || null });
    return true;
  }
  if (msg.action === 'tabCommand' && msg.tabId) {
    (async () => {
      if (msg.command === 'recorderStart') recordingTabs.set(msg.tabId, msg.payload || {});
      if (msg.command === 'recorderStop') recordingTabs.delete(msg.tabId);
      const call = () => chrome.tabs.sendMessage(msg.tabId, { action: msg.command, payload: msg.payload || null });
      try {
        sendResponse({ ok: true, result: await call() });
      } catch (_) {
        /* Tab was open before the extension loaded → inject the content script and retry once */
        try {
          await chrome.scripting.executeScript({ target: { tabId: msg.tabId, allFrames: true }, files: ['content.js'] });
          sendResponse({ ok: true, result: await call(), injected: true });
        } catch (err) {
          sendResponse({ ok: false, error: 'Page is not reachable (restricted page such as chrome:// or the Web Store): ' + String(err?.message || err) });
        }
      }
    })();
    return true;
  }
  if (msg.action === 'focusTab' && msg.tabId) {
    (async () => {
      try {
        const tab = await chrome.tabs.update(msg.tabId, { active: true });
        if (tab?.windowId != null) await chrome.windows.update(tab.windowId, { focused: true });
        sendResponse({ ok: true });
      } catch (err) { sendResponse({ ok: false, error: String(err?.message || err) }); }
    })();
    return true;
  }
  /* Full-page screenshot: scroll through the page and capture each viewport (stitched by the UI) */
  if (msg.action === 'captureFullPage' && msg.tabId) {
    (async () => {
      try {
        const tab = await chrome.tabs.get(msg.tabId);
        if (!tab.active) await chrome.tabs.update(tab.id, { active: true });
        const [{ result: m }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => ({ scrollH: Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight || 0), viewH: innerHeight, viewW: innerWidth, dpr: devicePixelRatio || 1, y: scrollY }) });
        const steps = Math.min(Math.max(1, Math.ceil(m.scrollH / m.viewH)), 25);
        const parts = [];
        for (let i = 0; i < steps; i++) {
          const y = Math.min(i * m.viewH, Math.max(0, m.scrollH - m.viewH));
          await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: (top) => { window.scrollTo(0, top); }, args: [y] });
          await new Promise((r) => setTimeout(r, i === 0 ? 350 : 600)); /* captureVisibleTab is rate-limited to ~2/s */
          const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
          parts.push({ y, dataUrl });
          if (y >= m.scrollH - m.viewH) break;
        }
        await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: (top) => { window.scrollTo(0, top); }, args: [m.y] });
        sendResponse({ ok: true, parts, metrics: m, title: tab.title, url: tab.url });
      } catch (err) { sendResponse({ ok: false, error: String(err?.message || err) }); }
    })();
    return true;
  }
  /* Events raised by content.js (picker result, recorder step) → broadcast to inspector windows */
  if (msg.action === 'tdmPageEvent' && sender.tab?.id) {
    try { chrome.runtime.sendMessage({ action: 'tdmPageEvent', tabId: sender.tab.id, event: msg.event, payload: msg.payload }).catch(() => {}); } catch (_) {}
    sendResponse({ ok: true });
    return true;
  }
  if (msg.action === 'tdmPageEventBatch' && sender.tab?.id && Array.isArray(msg.events)) {
    for (const ev of msg.events) {
      try { chrome.runtime.sendMessage({ action: 'tdmPageEvent', tabId: sender.tab.id, event: ev.event, payload: ev.payload }).catch(() => {}); } catch (_) {}
    }
    sendResponse({ ok: true });
    return true;
  }

  /* ── Replay a recorded workflow: one step at a time through content.js,
        surviving page navigations, targeting the frame each step was recorded in ── */
  if (msg.action === 'playRecording' && msg.tabId) {
    (async () => {
      try { sendResponse(await playRecording(msg.tabId, Array.isArray(msg.steps) ? msg.steps : [], msg.options || { stopOnFailure: msg.stopOnFailure })); }
      catch (err) { sendResponse({ ok: false, error: String(err?.message || err) }); }
    })();
    return true;
  }
  if (msg.action === 'stopPlayback' && msg.tabId) {
    const run = playRuns.get(msg.tabId);
    if (run) run.cancelled = true;
    sendResponse({ ok: true, wasRunning: !!run });
    return true;
  }
  if (msg.action === 'resolveSteps' && msg.tabId) {
    (async () => {
      const out = [];
      for (const step of (Array.isArray(msg.steps) ? msg.steps : [])) {
        if (!/^(click|dblclick|hover|input|select|keydown|scroll|assertSelector|waitFor|assertHidden|assertValue)$/.test(step.type) || !(step.selector || step.locators)) { out.push({ skipped: true }); continue; }
        try { out.push((await sendStepMessage(msg.tabId, { action: 'resolveStep', payload: { step } }, Date.now() + 4000)) || { ok: false, error: 'No frame answered' }); }
        catch (err) { out.push({ ok: false, error: String(err?.message || err) }); }
      }
      sendResponse({ ok: true, results: out });
    })();
    return true;
  }

  /* ── Helper: resolve a scriptable http(s) tab (never chrome://extensions) ── */
  async function resolveHttpTabId(preferredTabId) {
    if (preferredTabId) {
      const t = await chrome.tabs.get(preferredTabId).catch(() => null);
      if (t && /^https?:/i.test(t.url || '')) return t.id;
    }
    const winActive = await chrome.tabs.query({ active: true, currentWindow: true }).catch(() => []);
    if (winActive[0] && /^https?:/i.test(winActive[0].url || '')) return winActive[0].id;
    const allActive = await chrome.tabs.query({ active: true }).catch(() => []);
    const activeHttp = allActive.find((t) => /^https?:/i.test(t.url || ''));
    if (activeHttp?.id) return activeHttp.id;
    const allTabs = await chrome.tabs.query({}).catch(() => []);
    const httpTab = allTabs.find((t) => /^https?:/i.test(t.url || ''));
    return httpTab?.id || null;
  }

  /* ── Smart Wait: waits for in-flight fetch/XHR idle + DOM mutation settle (or target text) ── */
  async function waitForTabReady(targetTabId, { text = '', timeoutMs = 4500 } = {}) {
    const start = Date.now();
    const deadline = start + Math.min(10000, Math.max(800, timeoutMs));
    // 1. Wait briefly for any recent in-flight fetch/xhr to settle
    while (Date.now() < deadline - 600) {
      const list = tabRequestsMap.get(targetTabId) || [];
      const now = Date.now();
      const pending = list.some((r) => (r.type === 'fetch' || r.type === 'xhr') && r.statusCode == null && !r.error && r.timestamp && (now - r.timestamp < 10000));
      if (!pending) break;
      await new Promise((r) => setTimeout(r, 150));
    }
    // 2. Wait for DOM mutations to settle (350ms quiet) or target text to appear
    const remain = Math.max(500, deadline - Date.now());
    try {
      const res = await chrome.scripting.executeScript({
        target: { tabId: targetTabId },
        world: 'ISOLATED',
        func: (wantText, maxWait) => new Promise((resolve) => {
          const want = String(wantText || '').trim().toLowerCase();
          const hasText = () => !want || (document.body?.innerText || '').toLowerCase().includes(want);
          if (want && hasText()) { resolve({ settled: true, foundText: true }); return; }
          let settledTimer = null;
          let maxTimer = null;
          const finish = (found) => {
            if (settledTimer) clearTimeout(settledTimer);
            if (maxTimer) clearTimeout(maxTimer);
            try { obs.disconnect(); } catch (_) {}
            resolve({ settled: true, foundText: !!found });
          };
          const bump = () => {
            if (want && hasText()) { finish(true); return; }
            if (settledTimer) clearTimeout(settledTimer);
            if (!want) settledTimer = setTimeout(() => finish(true), 350);
          };
          const obs = new MutationObserver(bump);
          if (document.body) obs.observe(document.body, { childList: true, subtree: true, characterData: true });
          bump();
          maxTimer = setTimeout(() => finish(hasText()), maxWait);
        }),
        args: [text, remain],
      });
      return res?.[0]?.result || { settled: true, foundText: false };
    } catch (_) {
      return { settled: false, foundText: false };
    }
  }

  async function openOrFocusHttpTab(rawUrl, opts = {}) {
    let parsed;
    try { parsed = new URL(rawUrl); } catch (_) { parsed = null; }
    if (!parsed || !/^https?:$/i.test(parsed.protocol)) {
      throw new Error('Only http(s) URLs are supported');
    }
    const wantNorm = (parsed.origin + parsed.pathname).replace(/\/$/, '').toLowerCase();
    let tid = null;
    let reused = false;
    if (opts.reuseExisting !== false && !opts.forceNew) {
      const existing = await chrome.tabs.query({});
      const match = existing.find((t) => {
        if (!t.url || !/^https?:/i.test(t.url)) return false;
        try {
          const u = new URL(t.url);
          return (u.origin + u.pathname).replace(/\/$/, '').toLowerCase() === wantNorm && (!parsed.search || u.href === parsed.href);
        } catch (_) { return false; }
      });
      if (match?.id) {
        tid = match.id;
        reused = true;
        if (opts.focus !== false) {
          await chrome.tabs.update(tid, { active: true }).catch(() => {});
          if (match.windowId != null) await chrome.windows.update(match.windowId, { focused: true }).catch(() => {});
        }
      }
    }
    if (!tid) {
      const tab = await chrome.tabs.create({ url: parsed.href, active: opts.focus !== false });
      tid = tab.id;
      await new Promise((resolve) => {
        let done = false;
        let settleTimer = null;
        const finish = () => {
          if (done) return;
          done = true;
          if (settleTimer) clearTimeout(settleTimer);
          chrome.tabs.onUpdated.removeListener(onUpd);
          resolve();
        };
        const onUpd = (id, info) => {
          if (id !== tid) return;
          if (info.status === 'loading' && settleTimer) { clearTimeout(settleTimer); settleTimer = null; }
          if (info.status === 'complete') {
            if (settleTimer) clearTimeout(settleTimer);
            settleTimer = setTimeout(finish, 900);
          }
        };
        chrome.tabs.onUpdated.addListener(onUpd);
        setTimeout(finish, 15000);
      });
    }
    if (tid) await waitForTabReady(tid, { timeoutMs: reused ? 1800 : 3800 });
    return { tabId: tid, reused, url: parsed.href };
  }

  /* ── Open/focus a page and search/extract data for STARAGENT chat ── */
  if (msg.action === 'aiRunPageAndSearch') {
    (async () => {
      try {
        let targetTabId = msg.tabId || null;
        let reused = false;
        if (msg.url) {
          const opened = await openOrFocusHttpTab(msg.url, { focus: msg.focus !== false, reuseExisting: msg.reuseExisting !== false, forceNew: !!msg.forceNew });
          targetTabId = opened.tabId;
          reused = opened.reused;
        } else {
          targetTabId = await resolveHttpTabId(targetTabId);
        }
        if (!targetTabId) { sendResponse({ ok: false, error: 'No target tab available' }); return; }

        const exec = await chrome.scripting.executeScript({
          target: { tabId: targetTabId },
          world: 'ISOLATED',
          func: (q) => {
            const query = String(q || '').trim().toLowerCase();
            const terms = query ? query.split(/\s+/).filter(Boolean) : [];
            const rawText = (document.body?.innerText || '').trim();
            const lines = rawText.split(/\r?\n+/).map((l) => l.trim()).filter((l) => l.length > 2);
            const matches = terms.length
              ? lines.filter((l) => { const low = l.toLowerCase(); return terms.some((t) => low.includes(t)); }).slice(0, 20)
              : lines.slice(0, 15);
            const allLinks = Array.from(document.querySelectorAll('a[href]')).map((a) => ({
              text: (a.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 100),
              href: a.href,
            })).filter((l) => /^https?:/i.test(l.href));
            const matchingLinks = terms.length
              ? allLinks.filter((l) => terms.some((t) => l.text.toLowerCase().includes(t) || l.href.toLowerCase().includes(t))).slice(0, 15)
              : allLinks.slice(0, 12);
            const tables = Array.from(document.querySelectorAll('table')).slice(0, 3).map((tb) =>
              Array.from(tb.querySelectorAll('tr')).slice(0, 15).map((tr) =>
                Array.from(tr.children).map((c) => (c.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80))
              )
            );
            return {
              title: document.title || '',
              url: location.href,
              matches,
              matchingLinks,
              tables,
              visibleText: rawText.slice(0, 4000),
            };
          },
          args: [msg.query || ''],
        });
        sendResponse({ ok: true, tabId: targetTabId, reused, result: exec?.[0]?.result || null });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || String(err) });
      }
    })();
    return true;
  }

  async function collectTabAuditBundle(targetTabId) {
    const tab = await chrome.tabs.get(targetTabId).catch(() => null);
    const exec = await chrome.scripting.executeScript({
      target: { tabId: targetTabId },
      world: 'MAIN',
      func: pageRunFullAudit,
    });
    const domAudit = exec?.[0]?.result || { perf: {}, a11y: { issues: [] }, seo: {}, storage: { localStorage: {}, sessionStorage: {} } };
    let cookies = [];
    if (tab?.url && chrome.cookies?.getAll) {
      try { cookies = await chrome.cookies.getAll({ url: tab.url }); } catch (_) {}
    }
    let reqs = tabRequestsMap.get(targetTabId) || [];
    if (!reqs.length) {
      try { reqs = await idbLoadTab(targetTabId, LIMIT); } catch (_) {}
    }
    return {
      tabId: targetTabId,
      url: tab?.url || domAudit.seo?.url || '',
      title: tab?.title || domAudit.seo?.title || '',
      audit: {
        ...domAudit,
        cookies,
        requests: reqs.slice(-400),
      },
    };
  }

  /* ── Full-Stack Extension Page Audit (Perf + A11y + SEO + Security + Network) ── */
  if (msg.action === 'aiAuditPage') {
    (async () => {
      try {
        let targetTabId = msg.tabId || null;
        if (msg.url) {
          const opened = await openOrFocusHttpTab(msg.url, { focus: msg.focus !== false, reuseExisting: msg.reuseExisting !== false, forceNew: !!msg.forceNew });
          targetTabId = opened.tabId;
        } else {
          targetTabId = await resolveHttpTabId(targetTabId);
        }
        if (!targetTabId) throw new Error('No active http(s) tab found to analyze.');
        const bundle = await collectTabAuditBundle(targetTabId);
        sendResponse({ ok: true, ...bundle });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  /* ── Combined UI + API + Audit QA Pipeline ── */
  if (msg.action === 'aiRunQaPipeline') {
    (async () => {
      try {
        let targetTabId = msg.tabId || null;
        if (msg.url) {
          const opened = await openOrFocusHttpTab(msg.url, { focus: true, reuseExisting: msg.reuseExisting !== false, forceNew: !!msg.forceNew });
          targetTabId = opened.tabId;
        } else {
          targetTabId = await resolveHttpTabId(targetTabId);
        }
        if (!targetTabId) throw new Error('No active http(s) tab found for QA run.');

        let flowResult = null;
        if (Array.isArray(msg.steps) && msg.steps.length) {
          flowResult = await playRecording(targetTabId, msg.steps, { highlight: false });
          await waitForTabReady(targetTabId, { timeoutMs: 2500 });
        }

        const bundle = await collectTabAuditBundle(targetTabId);
        const reqs = bundle.audit.requests || [];
        const err5xx = reqs.filter((r) => r.statusCode >= 500);
        const err4xxOrJs = reqs.filter((r) => r.type === 'error' || (r.statusCode >= 400 && r.statusCode < 500) || r.statusCode === 0 || !!r.error);
        const highA11y = (bundle.audit.a11y?.issues || []).filter((i) => i.severity === 'high');
        const brokenImgs = Number(bundle.audit.seo?.brokenImages || 0);
        const flowFailed = flowResult?.results ? flowResult.results.filter((r) => !r.ok).length : 0;

        const assertions = [
          { name: 'Page Loaded & Settled', passed: Boolean(bundle.url), detail: bundle.title || bundle.url },
          ...(flowResult ? [{ name: `Automation Flow (${flowResult.results?.length || 0} steps)`, passed: flowFailed === 0, detail: flowFailed ? `${flowFailed} step(s) failed` : 'All steps passed' }] : []),
          { name: 'Zero 5xx Server Errors', passed: err5xx.length === 0, detail: `${err5xx.length} server error(s)` },
          { name: 'Zero 4xx / JS Runtime Errors', passed: err4xxOrJs.length === 0, detail: `${err4xxOrJs.length} error(s)` },
          { name: 'Zero Broken Images', passed: brokenImgs === 0, detail: `${brokenImgs} broken image(s)` },
          { name: 'Zero High A11y Blockers', passed: highA11y.length === 0, detail: `${highA11y.length} high a11y issue(s)` },
        ];
        const passedAll = assertions.every((a) => a.passed);
        sendResponse({ ok: true, passedAll, assertions, flowResult, ...bundle });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  /* ── Safe Same-Origin Route Health Crawler ── */
  if (msg.action === 'aiCrawlRoutes') {
    (async () => {
      let crawlerTabId = null;
      try {
        const sourceTabId = await resolveHttpTabId(msg.tabId || null);
        if (!sourceTabId) throw new Error('No active http(s) tab found to crawl.');
        const srcExec = await chrome.scripting.executeScript({
          target: { tabId: sourceTabId },
          world: 'ISOLATED',
          func: () => {
            const destructive = /\/(logout|log-out|signout|sign-out|delete|destroy|remove|unsubscribe|revoke)/i;
            const seen = new Set([location.href.split('#')[0]]);
            const urls = [location.href.split('#')[0]];
            const candidates = [
              ...document.querySelectorAll('nav a[href], aside a[href], header a[href]'),
              ...document.querySelectorAll('a[href]'),
            ];
            for (const a of candidates) {
              if (urls.length >= 7) break;
              try {
                const u = new URL(a.href, location.href);
                if (u.origin !== location.origin || !/^https?:$/i.test(u.protocol)) continue;
                const clean = u.href.split('#')[0];
                if (destructive.test(clean) || seen.has(clean)) continue;
                seen.add(clean);
                urls.push(clean);
              } catch (_) {}
            }
            return { origin: location.origin, urls };
          },
        });
        const plan = srcExec?.[0]?.result;
        if (!plan?.urls?.length) throw new Error('No crawlable same-origin routes found.');

        const tempTab = await chrome.tabs.create({ url: plan.urls[0], active: false });
        crawlerTabId = tempTab.id;
        const routeReports = [];
        for (const url of plan.urls) {
          tabRequestsMap.set(crawlerTabId, []);
          await chrome.tabs.update(crawlerTabId, { url });
          await new Promise((resolve) => {
            let done = false;
            const finish = () => { if (!done) { done = true; chrome.tabs.onUpdated.removeListener(onU); resolve(); } };
            const onU = (id, info) => { if (id === crawlerTabId && info.status === 'complete') setTimeout(finish, 600); };
            chrome.tabs.onUpdated.addListener(onU);
            setTimeout(finish, 9000);
          });
          await waitForTabReady(crawlerTabId, { timeoutMs: 2200 });
          const exec = await chrome.scripting.executeScript({
            target: { tabId: crawlerTabId },
            world: 'MAIN',
            func: () => {
              const nav = performance.getEntriesByType('navigation')[0];
              const brokenImgs = Array.from(document.images).filter((i) => !(i.currentSrc || i.getAttribute('src')) || (i.complete && i.naturalWidth === 0)).length;
              return {
                title: document.title || '',
                finalUrl: location.href,
                loadMs: nav ? Math.round(nav.loadEventEnd || nav.domComplete) : 0,
                brokenImgs,
              };
            },
          }).catch(() => []);
          const info = exec?.[0]?.result || { title: '', finalUrl: url, loadMs: 0, brokenImgs: 0 };
          const reqs = tabRequestsMap.get(crawlerTabId) || [];
          const errCount = reqs.filter((r) => r.type === 'error' || r.statusCode >= 400 || r.statusCode === 0 || !!r.error).length;
          const apiCount = reqs.filter((r) => r.type === 'fetch' || r.type === 'xhr').length;
          routeReports.push({ url: info.finalUrl || url, title: info.title, loadMs: info.loadMs, apiCount, errCount, brokenImgs: info.brokenImgs });
        }
        sendResponse({ ok: true, origin: plan.origin, routes: routeReports });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      } finally {
        if (crawlerTabId) {
          tabRequestsMap.delete(crawlerTabId);
          chrome.tabs.remove(crawlerTabId).catch(() => {});
        }
      }
    })();
    return true;
  }

  /* ── Responsive Viewport Presets & Horizontal Overflow Check ── */
  if (msg.action === 'aiSetViewport') {
    (async () => {
      try {
        const tid = await resolveHttpTabId(msg.tabId || null);
        if (!tid) throw new Error('No active http(s) browser tab found.');
        const tab = await chrome.tabs.get(tid);
        const presets = { mobile: { w: 390, h: 844 }, tablet: { w: 768, h: 1024 }, desktop: { w: 1366, h: 860 } };
        const p = presets[String(msg.preset || 'mobile').toLowerCase()] || { w: Number(msg.width) || 390, h: Number(msg.height) || 844 };
        await chrome.windows.update(tab.windowId, { width: p.w, height: p.h, state: 'normal' });
        await new Promise((r) => setTimeout(r, 350));
        const res = await chrome.scripting.executeScript({
          target: { tabId: tid },
          world: 'ISOLATED',
          func: () => ({
            innerWidth: window.innerWidth,
            innerHeight: window.innerHeight,
            scrollWidth: document.documentElement.scrollWidth,
            horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth + 2,
          }),
        });
        sendResponse({ ok: true, tabId: tid, preset: msg.preset || 'custom', ...(res?.[0]?.result || { innerWidth: p.w, innerHeight: p.h }) });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  /* ── Network Mode Presets (offline / timeout / online) via existing Mock Engine ── */
  if (msg.action === 'aiSetNetworkMode') {
    (async () => {
      try {
        const tid = await resolveHttpTabId(msg.tabId || null);
        if (!tid) throw new Error('No active http(s) browser tab found.');
        const mode = String(msg.mode || 'online').toLowerCase();
        let mocks = (await getMocks()).filter((m) => !m.isNetworkPreset);
        if (mode === 'offline' || mode === 'timeout') {
          mocks.unshift({
            id: Date.now(),
            enabled: true,
            isNetworkPreset: true,
            method: 'ALL',
            matchType: 'regex',
            pattern: '^https?://',
            status: 0,
            statusText: mode === 'timeout' ? 'Timeout' : 'Offline',
            delayMs: mode === 'timeout' ? 6000 : 0,
            headers: null,
            body: '',
            mode: mode === 'timeout' ? 'timeout' : 'error',
            headerMatch: '',
            bodyContains: '',
            sequence: null,
          });
        }
        await setMocks(mocks);
        await pushMocksToTab(tid, mocks);
        sendResponse({ ok: true, tabId: tid, mode });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  /* ── File Upload Injection via DataTransfer (no debugger permission required) ── */
  if (msg.action === 'operatorAttachFile') {
    (async () => {
      try {
        const tid = await resolveTargetTabId(msg.tabId);
        if (!tid) throw new Error('No active http(s) browser tab found.');
        const res = await chrome.scripting.executeScript({
          target: { tabId: tid },
          world: 'MAIN',
          func: pageAttachFile,
          args: [String(msg.selector || ''), String(msg.fileName || 'file.pdf'), String(msg.mimeType || 'application/pdf'), String(msg.base64 || '')],
        });
        sendResponse(res?.[0]?.result || { ok: false, error: 'File attach failed.' });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  /* ── Navigate tab forward and extract compact summary ── */
  if (msg.action === 'aiGoForward') {
    (async () => {
      try {
        let targetTabId = await resolveHttpTabId(msg.tabId || null);
        if (!targetTabId) { sendResponse({ ok: false, error: 'No target tab available' }); return; }
        await chrome.tabs.goForward(targetTabId);
        await new Promise((r) => setTimeout(r, 900));
        const exec = await chrome.scripting.executeScript({
          target: { tabId: targetTabId },
          world: 'ISOLATED',
          func: () => ({
            title: document.title || '',
            url: location.href,
          }),
        });
        sendResponse({ ok: true, tabId: targetTabId, result: exec?.[0]?.result || null });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || String(err) });
      }
    })();
    return true;
  }

  /* ── Find a matching clickable element (button/link) for confirmation before clicking ── */
  if (msg.action === 'aiFindElement') {
    (async () => {
      try {
        let targetTabId = await resolveHttpTabId(msg.tabId || null);
        if (!targetTabId) { sendResponse({ ok: false, error: 'No target tab available' }); return; }
        const exec = await chrome.scripting.executeScript({
          target: { tabId: targetTabId, allFrames: true },
          world: 'ISOLATED',
          func: (q) => {
            const query = String(q || '').trim().toLowerCase();
            if (!query) return { matches: [] };
            const terms = query.split(/\s+/).filter(Boolean);
            const queryDeepAll = (sel) => {
              const out = [];
              const walk = (root) => {
                try { out.push(...root.querySelectorAll(sel)); } catch (_) {}
                for (const el of root.querySelectorAll('*')) {
                  if (el.shadowRoot) walk(el.shadowRoot);
                }
              };
              walk(document);
              return out;
            };
            const buildSel = (el) => {
              if (el.id) return '#' + CSS.escape(el.id);
              const parts = [];
              let cur = el;
              while (cur && cur.nodeType === 1 && cur !== document.body && parts.length < 5) {
                let s = cur.tagName.toLowerCase();
                if (cur.id) { parts.unshift('#' + CSS.escape(cur.id)); break; }
                const sibs = cur.parentElement ? Array.from(cur.parentElement.children).filter((c) => c.tagName === cur.tagName) : [];
                if (sibs.length > 1) s += `:nth-of-type(${sibs.indexOf(cur) + 1})`;
                parts.unshift(s);
                cur = cur.parentElement;
              }
              return parts.join(' > ');
            };
            const stopWords = new Set(['to', 'the', 'a', 'an', 'on', 'in', 'of', 'for', 'and', 'or', 'click', 'button', 'link']);
            const meaningful = terms.filter((t) => !stopWords.has(t));
            const matchTerms = meaningful.length ? meaningful : terms;
            const candidates = queryDeepAll('a[href], button, [role="button"], [role="link"], input[type="submit"], input[type="button"], input[type="file"], label');
            const seen = new Set(candidates);
            const maxArea = Math.max(1, window.innerWidth * window.innerHeight * 0.5);
            for (const el of queryDeepAll('div, span').slice(0, 450)) {
              if (seen.has(el)) continue;
              const r = el.getBoundingClientRect();
              if (r.width <= 0 || r.height <= 0 || r.width * r.height > maxArea) continue;
              const isPointer = getComputedStyle(el).cursor === 'pointer' || typeof el.onclick === 'function' || el.hasAttribute('onclick');
              if (!isPointer) continue;
              const childHas = Array.from(el.children).some((c) => seen.has(c));
              if (!childHas) { seen.add(el); candidates.push(el); }
            }
            const scored = [];
            const destructiveRe = /\b(delete|remove|logout|log\s*out|sign\s*out|pay|checkout|purchase|unsubscribe|revoke|destroy|cancel\s+account)\b/i;
            for (const el of candidates) {
              const rect = el.getBoundingClientRect();
              const isFileInp = el.tagName === 'INPUT' && el.type === 'file';
              if (!isFileInp && rect.width === 0 && rect.height === 0) continue;
              const txt = (
                el.textContent || el.value || el.getAttribute('aria-label') || el.getAttribute('title') ||
                (isFileInp ? 'upload file input' : '')
              ).trim().replace(/\s+/g, ' ');
              const href = el.getAttribute('href') || '';
              const hay = `${txt} ${href}`.toLowerCase();
              const hits = matchTerms.filter((t) => hay.includes(t)).length;
              if (!hits) continue;
              if (matchTerms.length >= 2 && hits < Math.ceil(matchTerms.length / 2) && !hay.includes(query)) continue;
              const exact = txt.toLowerCase() === query || hay.includes(query) ? 10 : 0;
              const shortBonus = txt.length > 0 && txt.length <= 65 ? 1 : 0;
              scored.push({
                score: hits * 3 + exact + (el.tagName === 'BUTTON' || el.tagName === 'A' ? 2 : 0) + shortBonus,
                tag: el.tagName.toLowerCase(),
                text: txt.slice(0, 100) || href.slice(0, 80),
                href: el.href || href || '',
                selector: buildSel(el),
                isDestructive: destructiveRe.test(txt) || destructiveRe.test(href),
              });
            }
            scored.sort((a, b) => b.score - a.score);
            return { url: location.href, title: document.title, matches: scored.slice(0, 5) };
          },
          args: [msg.query || ''],
        });
        const merged = [];
        for (const frameRes of exec || []) {
          const list = frameRes?.result?.matches || [];
          for (const m of list) merged.push({ ...m, frameId: frameRes.frameId ?? 0 });
        }
        merged.sort((a, b) => b.score - a.score);
        sendResponse({ ok: true, tabId: targetTabId, result: { url: exec?.[0]?.result?.url || '', title: exec?.[0]?.result?.title || '', matches: merged.slice(0, 5) } });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || String(err) });
      }
    })();
    return true;
  }

  /* ── Click confirmed element, follow same-tab or target=_blank new tab, and return compact distilled page data ── */
  if (msg.action === 'aiClickAndResearch') {
    (async () => {
      try {
        let targetTabId = msg.tabId;
        if (!targetTabId || !msg.selector) { sendResponse({ ok: false, error: 'Missing tabId or selector' }); return; }
        const seqBefore = tabSeq.get(targetTabId) || 0;
        let navSeen = false;
        let spawnedTabId = null;
        const onCreated = (tab) => { if (tab.openerTabId === targetTabId && tab.id) spawnedTabId = tab.id; };
        chrome.tabs.onCreated.addListener(onCreated);
        const navPromise = new Promise((resolve) => {
          let done = false;
          const finish = () => { if (done) return; done = true; chrome.tabs.onUpdated.removeListener(onUpd); resolve(); };
          const onUpd = (id, info) => {
            const watchId = spawnedTabId || targetTabId;
            if (id === watchId && info.status === 'loading') navSeen = true;
            if (id === watchId && info.status === 'complete' && navSeen) finish();
          };
          chrome.tabs.onUpdated.addListener(onUpd);
          setTimeout(finish, 6500);
        });
        const clicked = await chrome.scripting.executeScript({
          target: { tabId: targetTabId, frameIds: [msg.frameId != null ? Number(msg.frameId) : 0] },
          world: 'ISOLATED',
          func: (sel) => {
            const findDeep = (s) => {
              let hit = null;
              try { hit = document.querySelector(s); } catch (_) {}
              if (hit) return hit;
              const walk = (root) => {
                for (const node of root.querySelectorAll('*')) {
                  if (node.shadowRoot) {
                    try { const h = node.shadowRoot.querySelector(s); if (h) return h; } catch (_) {}
                    const deeper = walk(node.shadowRoot);
                    if (deeper) return deeper;
                  }
                }
                return null;
              };
              return walk(document);
            };
            const el = findDeep(sel);
            if (!el) return { ok: false, error: 'Element no longer found on page' };
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            const rawR = el.getBoundingClientRect();
            const rect = rawR && rawR.width > 0 && rawR.height > 0
              ? { x: Math.round(rawR.left), y: Math.round(rawR.top), width: Math.round(rawR.width), height: Math.round(rawR.height) }
              : null;
            const prevOutline = el.style.outline;
            el.style.outline = '2px solid #5151d3';
            setTimeout(() => { try { el.style.outline = prevOutline; } catch (_) {} }, 800);
            el.click();
            return { ok: true, rect };
          },
          args: [String(msg.selector || '')],
        });
        if (!clicked?.[0]?.result?.ok) {
          chrome.tabs.onCreated.removeListener(onCreated);
          emitMascotEvent(targetTabId, { event: 'action:failed', action: 'click', frameId: msg.frameId != null ? Number(msg.frameId) : 0, verified: false, label: clicked?.[0]?.result?.error || 'Click failed' });
          sendResponse({ ok: false, error: clicked?.[0]?.result?.error || 'Click failed' });
          return;
        }
        emitMascotEvent(targetTabId, {
          event: 'action:verified',
          action: 'click',
          frameId: msg.frameId != null ? Number(msg.frameId) : 0,
          rect: clicked?.[0]?.result?.rect || null,
          verified: true,
          label: 'Done!',
        });
        await Promise.race([navPromise, new Promise((r) => setTimeout(r, 1600))]);
        chrome.tabs.onCreated.removeListener(onCreated);
        if (spawnedTabId) targetTabId = spawnedTabId;
        await waitForTabReady(targetTabId, { timeoutMs: 3500 });
        const exec = await chrome.scripting.executeScript({
          target: { tabId: targetTabId },
          world: 'ISOLATED',
          func: (q) => {
            const query = String(q || '').trim().toLowerCase();
            const terms = query ? query.split(/\s+/).filter(Boolean) : [];
            const rawText = (document.body?.innerText || '').trim();
            const lines = rawText.split(/\r?\n+/).map((l) => l.trim()).filter((l) => l.length > 2);
            const matches = terms.length
              ? lines.filter((l) => { const low = l.toLowerCase(); return terms.some((t) => low.includes(t)); }).slice(0, 12)
              : lines.slice(0, 10);
            const links = Array.from(document.querySelectorAll('a[href]')).slice(0, 10).map((a) => ({
              text: (a.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 70),
              href: a.href,
            })).filter((l) => /^https?:/i.test(l.href));
            const actionMap = Array.from(document.querySelectorAll('a[href], button, [role="button"]'))
              .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; })
              .slice(0, 12)
              .map((el, i) => `[${i + 1}] ${el.tagName} "${(el.textContent || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 45)}"`);
            return {
              title: document.title || '',
              url: location.href,
              matches,
              matchingLinks: links,
              actionMap,
              visibleText: rawText.slice(0, 1500),
            };
          },
          args: [msg.query || ''],
        });
        const deltaReqs = (tabRequestsMap.get(targetTabId) || []).filter((r) => (r.seq || 0) > seqBefore && (r.type === 'fetch' || r.type === 'xhr' || r.type === 'error'));
        const triggeredApis = {
          total: deltaReqs.length,
          errors: deltaReqs.filter((r) => r.type === 'error' || r.statusCode >= 400 || r.statusCode === 0 || !!r.error).length,
          endpoints: deltaReqs.slice(0, 5).map((r) => `${r.method || 'ERR'} ${r.statusCode ?? ''} ${String(r.url || '').slice(0, 70)}`.trim()),
        };
        sendResponse({ ok: true, tabId: targetTabId, spawnedNewTab: !!spawnedTabId, triggeredApis, result: exec?.[0]?.result || null });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || String(err) });
      }
    })();
    return true;
  }

  /* ── Fill a form field / input / select via chat (React/Vue-safe native setter) ── */
  if (msg.action === 'aiFillField') {
    (async () => {
      try {
        let targetTabId = await resolveHttpTabId(msg.tabId || null);
        if (!targetTabId) { sendResponse({ ok: false, error: 'No target tab available' }); return; }
        const runFill = (tid) => chrome.scripting.executeScript({
          target: { tabId: tid, allFrames: true },
          world: 'MAIN',
          func: pageFillField,
          args: [msg.fieldQuery || '', msg.value ?? '', !!msg.submit],
        });
        let exec;
        try {
          exec = await runFill(targetTabId);
        } catch (tabErr) {
          if (/No tab with id/i.test(String(tabErr?.message || tabErr))) {
            targetTabId = await resolveHttpTabId(null);
            if (!targetTabId) throw tabErr;
            exec = await runFill(targetTabId);
          } else {
            throw tabErr;
          }
        }
        const hitEntry = (exec || []).find((f) => f?.result?.ok);
        let hit = hitEntry?.result;
        let hitFrameId = Number.isInteger(hitEntry?.frameId) ? hitEntry.frameId : 0;
        if (!hit) {
          await new Promise((r) => setTimeout(r, 700));
          exec = await runFill(targetTabId);
          const retryEntry = (exec || []).find((f) => f?.result?.ok);
          hit = retryEntry?.result;
          hitFrameId = Number.isInteger(retryEntry?.frameId) ? retryEntry.frameId : 0;
        }
        const r = hit || exec?.[0]?.result;
        if (!r?.ok) {
          emitMascotEvent(targetTabId, { event: 'action:failed', action: 'fill', frameId: hitFrameId, label: r?.error || 'Fill failed', verified: false });
          sendResponse({ ok: false, error: r?.error || 'Fill failed' });
          return;
        }
        const shortLabel = String(r.filled?.label || '').trim().slice(0, 32);
        const isVerified = Boolean(r.filled?.verified);
        emitMascotEvent(targetTabId, {
          event: isVerified ? 'action:verified' : 'action:failed',
          action: r.filled?.isDropdown ? 'select' : 'fill',
          frameId: hitFrameId,
          rect: r.filled?.rect || null,
          verified: isVerified,
          label: isVerified ? (shortLabel ? `Filled ${shortLabel}` : '') : `Could not verify ${shortLabel || 'field'}`,
        });
        sendResponse({ ok: true, tabId: targetTabId, frameId: hitFrameId, filled: r.filled });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || String(err) });
      }
    })();
    return true;
  }

  /* ── Inspect & extract a specific div / section / card / form / table ── */
  if (msg.action === 'aiInspectSection') {
    (async () => {
      try {
        let targetTabId = await resolveHttpTabId(msg.tabId || null);
        if (!targetTabId) { sendResponse({ ok: false, error: 'No target tab available' }); return; }
        const exec = await chrome.scripting.executeScript({
          target: { tabId: targetTabId, allFrames: true },
          world: 'ISOLATED',
          func: (q) => {
            const query = String(q || '').trim().toLowerCase();
            if (!query) return { url: location.href, title: document.title, sections: [] };
            const terms = query.split(/\s+/).filter(Boolean);
            const buildSel = (el) => {
              if (el.id) return '#' + CSS.escape(el.id);
              const parts = [];
              let cur = el;
              while (cur && cur.nodeType === 1 && cur !== document.body && parts.length < 5) {
                let s = cur.tagName.toLowerCase();
                if (cur.id) { parts.unshift('#' + CSS.escape(cur.id)); break; }
                const sibs = cur.parentElement ? Array.from(cur.parentElement.children).filter((c) => c.tagName === cur.tagName) : [];
                if (sibs.length > 1) s += `:nth-of-type(${sibs.indexOf(cur) + 1})`;
                parts.unshift(s);
                cur = cur.parentElement;
              }
              return parts.join(' > ');
            };
            const containers = Array.from(document.querySelectorAll('section, article, form, table, aside, main, div'));
            const scored = [];
            for (const el of containers) {
              if (el === document.body || el === document.documentElement) continue;
              const r = el.getBoundingClientRect();
              if (r.width === 0 || r.height === 0) continue;
              const txt = (el.innerText || '').trim();
              if (!txt || txt.length > 8000) continue;
              const head = (el.querySelector('h1,h2,h3,h4')?.textContent || '').trim();
              const attrHay = `${el.id || ''} ${typeof el.className === 'string' ? el.className : ''} ${el.getAttribute('aria-label') || ''} ${head}`.toLowerCase();
              const textLow = txt.toLowerCase();
              const attrHits = terms.filter((t) => attrHay.includes(t)).length;
              const textHits = terms.filter((t) => textLow.includes(t)).length;
              if (!attrHits && !textHits) continue;
              // Prefer compact, specific containers over huge outer wrappers
              const specificity = Math.max(0, 4 - Math.floor(txt.length / 800));
              const score = attrHits * 4 + textHits * 2 + specificity;
              scored.push({ el, score, head, txt });
            }
            scored.sort((a, b) => b.score - a.score);
            // Deduplicate nested ancestors/descendants
            const picked = [];
            for (const item of scored) {
              if (picked.some((p) => p.el.contains(item.el) || item.el.contains(p.el))) continue;
              picked.push(item);
              if (picked.length >= 3) break;
            }
            const sections = picked.map(({ el, head, txt }) => ({
              tag: el.tagName.toLowerCase(),
              selector: buildSel(el),
              heading: head.slice(0, 100),
              text: txt.slice(0, 2000),
              links: Array.from(el.querySelectorAll('a[href]')).slice(0, 8).map((a) => ({
                text: (a.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60),
                href: a.href,
              })).filter((l) => /^https?:/i.test(l.href)),
              fields: Array.from(el.querySelectorAll('input, select, textarea')).slice(0, 12).map((f) => ({
                name: f.name || f.id || f.placeholder || f.type || f.tagName.toLowerCase(),
                type: f.type || f.tagName.toLowerCase(),
                value: f.type === 'password' ? '***' : String(f.value || '').slice(0, 60),
              })),
            }));
            return { url: location.href, title: document.title, sections };
          },
          args: [msg.query || ''],
        });
        sendResponse({ ok: true, tabId: targetTabId, result: exec?.[0]?.result || { sections: [] } });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || String(err) });
      }
    })();
    return true;
  }

  /* ── Wait for network-idle + DOM settle (or specific text) ── */
  if (msg.action === 'aiWaitForReady') {
    (async () => {
      try {
        let targetTabId = await resolveHttpTabId(msg.tabId || null);
        if (!targetTabId) { sendResponse({ ok: false, error: 'No target tab available' }); return; }
        const result = await waitForTabReady(targetTabId, { text: msg.text || '', timeoutMs: msg.timeoutMs || 6000 });
        const tab = await chrome.tabs.get(targetTabId).catch(() => null);
        sendResponse({ ok: true, tabId: targetTabId, url: tab?.url || '', title: tab?.title || '', ...result });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || String(err) });
      }
    })();
    return true;
  }

  /* ── Verify text visibility on page for combined UI + API assertions ── */
  if (msg.action === 'aiVerifyPage') {
    (async () => {
      try {
        let targetTabId = await resolveHttpTabId(msg.tabId || null);
        if (!targetTabId) { sendResponse({ ok: false, error: 'No target tab available' }); return; }
        const exec = await chrome.scripting.executeScript({
          target: { tabId: targetTabId, allFrames: true },
          world: 'ISOLATED',
          func: (want) => {
            const q = String(want || '').trim().toLowerCase();
            const txt = (document.body?.innerText || '').trim();
            return {
              found: q ? txt.toLowerCase().includes(q) : true,
              title: document.title || '',
              url: location.href,
            };
          },
          args: [msg.text || ''],
        });
        const vRes = mergeVerifyFrames(exec);
        emitMascotEvent(targetTabId, {
          event: vRes?.found ? 'action:verified' : 'action:failed',
          action: 'verify',
          frameId: Number.isInteger(vRes?.frameId) ? vRes.frameId : 0,
          verified: Boolean(vRes?.found),
          label: vRes?.found ? 'Verified!' : 'Not found',
          speak: false,
        });
        sendResponse({ ok: true, tabId: targetTabId, result: vRes });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || String(err) });
      }
    })();
    return true;
  }

  /* ── Smart Tabular Data Extractor (native <table> + ARIA [role="table"/"grid"] across frames) ── */
  if (msg.action === 'aiExtractTables') {
    (async () => {
      try {
        const targetTabId = await resolveHttpTabId(msg.tabId || null);
        if (!targetTabId) { sendResponse({ ok: false, error: 'No target tab available' }); return; }
        const exec = await chrome.scripting.executeScript({
          target: { tabId: targetTabId, allFrames: true },
          world: 'ISOLATED',
          func: () => {
            const tables = [];
            const clean = (s) => String(s || '').trim().replace(/\s+/g, ' ').slice(0, 120);
            // 1. Native <table>
            for (const tb of document.querySelectorAll('table')) {
              const r = tb.getBoundingClientRect();
              if (r.width === 0 && r.height === 0) continue;
              const rows = Array.from(tb.querySelectorAll('tr')).slice(0, 50).map((tr) =>
                Array.from(tr.querySelectorAll('th, td')).map((c) => clean(c.innerText || c.textContent))
              ).filter((row) => row.some(Boolean));
              if (rows.length >= 1) tables.push({ kind: 'table', rows });
              if (tables.length >= 5) break;
            }
            // 2. ARIA [role="table"] / [role="grid"] (MUI DataGrid, AG-Grid, AntD, Tailwind)
            if (tables.length < 5) {
              for (const grid of document.querySelectorAll('[role="table"], [role="grid"]')) {
                const r = grid.getBoundingClientRect();
                if (r.width === 0 && r.height === 0) continue;
                const rowEls = Array.from(grid.querySelectorAll('[role="row"]')).slice(0, 50);
                const rows = rowEls.map((rowEl) =>
                  Array.from(rowEl.querySelectorAll('[role="columnheader"], [role="rowheader"], [role="cell"], [role="gridcell"]'))
                    .map((c) => clean(c.innerText || c.textContent))
                ).filter((row) => row.some(Boolean));
                if (rows.length >= 1) tables.push({ kind: 'grid', rows });
                if (tables.length >= 5) break;
              }
            }
            return { url: location.href, title: document.title || '', tables };
          },
        });
        const allTables = [];
        for (const f of exec || []) {
          for (const t of f?.result?.tables || []) allTables.push(t);
        }
        sendResponse({
          ok: true,
          tabId: targetTabId,
          url: exec?.[0]?.result?.url || '',
          title: exec?.[0]?.result?.title || '',
          tables: allTables.slice(0, 5),
        });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || String(err) });
      }
    })();
    return true;
  }

  /* ── Scroll page or inner scrollable container (up/down/left/right/top/bottom/to text) ── */
  if (msg.action === 'aiScrollPage') {
    (async () => {
      try {
        const targetTabId = await resolveHttpTabId(msg.tabId || null);
        if (!targetTabId) { sendResponse({ ok: false, error: 'No target tab available' }); return; }
        const exec = await chrome.scripting.executeScript({
          target: { tabId: targetTabId },
          world: 'ISOLATED',
          func: (dir, targetText) => {
            if (targetText) {
              const q = targetText.toLowerCase();
              const candidates = Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,h6,section,article,main,button,a,label,tr,p,span,div'))
                .filter((n) => {
                  const r = n.getBoundingClientRect();
                  if (r.height <= 0 || r.width <= 0) return false;
                  const t = (n.innerText || '').trim().toLowerCase();
                  return t && t.includes(q);
                });
              candidates.sort((a, b) => (a.innerText?.length || 99999) - (b.innerText?.length || 99999));
              const el = candidates[0];
              if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
                return { ok: true, msg: `Scrolled to "${targetText}"` };
              }
              return { ok: false, error: `Could not find "${targetText}" to scroll to` };
            }

            const isHoriz = dir === 'left' || dir === 'right';
            const root = document.scrollingElement || document.documentElement;
            const canScroll = (el, d) => {
              if (!el) return false;
              if (d === 'down') return el.scrollHeight > el.clientHeight + 4 && el.scrollTop + el.clientHeight < el.scrollHeight - 2;
              if (d === 'up') return el.scrollHeight > el.clientHeight + 4 && el.scrollTop > 2;
              if (d === 'top') return el.scrollHeight > el.clientHeight + 4;
              if (d === 'bottom') return el.scrollHeight > el.clientHeight + 4;
              if (d === 'right') return el.scrollWidth > el.clientWidth + 4 && el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
              if (d === 'left') return el.scrollWidth > el.clientWidth + 4 && el.scrollLeft > 2;
              return false;
            };

            let target = canScroll(root, dir) ? root : null;
            if (!target) {
              const pool = Array.from(document.querySelectorAll('main, [role="main"], section, article, aside, div, ul, tbody, pre'))
                .filter((el) => {
                  const st = getComputedStyle(el);
                  const ov = isHoriz ? st.overflowX : st.overflowY;
                  if (!/(auto|scroll|overlay)/i.test(ov)) return false;
                  const r = el.getBoundingClientRect();
                  if (r.width < 100 || r.height < 80) return false;
                  return isHoriz ? el.scrollWidth > el.clientWidth + 8 : el.scrollHeight > el.clientHeight + 8;
                })
                .sort((a, b) => {
                  const ca = canScroll(a, dir) ? 1 : 0;
                  const cb = canScroll(b, dir) ? 1 : 0;
                  if (ca !== cb) return cb - ca;
                  const ra = a.getBoundingClientRect();
                  const rb = b.getBoundingClientRect();
                  return (rb.width * rb.height) - (ra.width * ra.height);
                });
              target = pool[0] || root;
            }

            const stepY = Math.max(200, Math.round((target === root ? window.innerHeight : target.clientHeight) * 0.75));
            const stepX = Math.max(200, Math.round((target === root ? window.innerWidth : target.clientWidth) * 0.65));
            if (target === root) {
              if (dir === 'top') window.scrollTo({ top: 0, behavior: 'smooth' });
              else if (dir === 'bottom') window.scrollTo({ top: root.scrollHeight, behavior: 'smooth' });
              else if (dir === 'up') window.scrollBy({ top: -stepY, behavior: 'smooth' });
              else if (dir === 'left') window.scrollBy({ left: -stepX, behavior: 'smooth' });
              else if (dir === 'right') window.scrollBy({ left: stepX, behavior: 'smooth' });
              else window.scrollBy({ top: stepY, behavior: 'smooth' });
            } else {
              if (dir === 'top') target.scrollTo({ top: 0, behavior: 'smooth' });
              else if (dir === 'bottom') target.scrollTo({ top: target.scrollHeight, behavior: 'smooth' });
              else if (dir === 'up') target.scrollBy({ top: -stepY, behavior: 'smooth' });
              else if (dir === 'left') target.scrollBy({ left: -stepX, behavior: 'smooth' });
              else if (dir === 'right') target.scrollBy({ left: stepX, behavior: 'smooth' });
              else target.scrollBy({ top: stepY, behavior: 'smooth' });
            }
            const tag = target === root ? 'page' : `${target.tagName.toLowerCase()}${target.id ? '#' + target.id : ''}`;
            return { ok: true, msg: `Scrolled ${dir} (${tag})` };
          },
          args: [msg.dir || 'down', msg.targetText || ''],
        });
        const r = exec?.[0]?.result;
        sendResponse(r?.ok ? { ok: true, msg: r.msg } : { ok: false, error: r?.error || 'Scroll failed' });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || String(err) });
      }
    })();
    return true;
  }

  /* ── Browser Tab Zoom (in / out / reset / explicit %) ── */
  if (msg.action === 'aiZoomPage') {
    (async () => {
      try {
        const targetTabId = await resolveHttpTabId(msg.tabId || null);
        if (!targetTabId) { sendResponse({ ok: false, error: 'No target tab available' }); return; }
        const cur = await chrome.tabs.getZoom(targetTabId);
        let next = cur;
        if (msg.mode === 'reset') next = 1.0;
        else if (msg.mode === 'in') next = Math.min(5.0, Math.round((cur + 0.15) * 100) / 100);
        else if (msg.mode === 'out') next = Math.max(0.25, Math.round((cur - 0.15) * 100) / 100);
        else if (typeof msg.factor === 'number' && Number.isFinite(msg.factor)) {
          next = Math.max(0.25, Math.min(5.0, Math.round(msg.factor * 100) / 100));
        }
        await chrome.tabs.setZoom(targetTabId, next);
        sendResponse({ ok: true, zoom: next, pct: Math.round(next * 100) });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || String(err) });
      }
    })();
    return true;
  }

  /* ── Copy selected text or matching element/section text from page ── */
  if (msg.action === 'aiCopyPageText') {
    (async () => {
      try {
        const targetTabId = await resolveHttpTabId(msg.tabId || null);
        if (!targetTabId) { sendResponse({ ok: false, error: 'No target tab available' }); return; }
        const exec = await chrome.scripting.executeScript({
          target: { tabId: targetTabId, allFrames: true },
          world: 'ISOLATED',
          func: (mode, query) => {
            const tryCopy = (t) => {
              try { navigator.clipboard?.writeText(t).catch(() => {}); } catch (_) {}
            };
            if (mode === 'selection') {
              const sel = window.getSelection()?.toString() || '';
              if (sel.trim()) {
                tryCopy(sel);
                return { ok: true, text: sel, label: 'Selected text' };
              }
              const ae = document.activeElement;
              if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) {
                const start = /** @type {HTMLInputElement} */ (ae).selectionStart ?? 0;
                const end = /** @type {HTMLInputElement} */ (ae).selectionEnd ?? 0;
                const sub = /** @type {HTMLInputElement} */ (ae).value?.slice(start, end) || '';
                if (sub.trim()) {
                  tryCopy(sub);
                  return { ok: true, text: sub, label: 'Selected input text' };
                }
              }
              return { ok: false, error: 'No text is currently selected on the page.' };
            }
            const q = String(query || '').trim();
            if (!q) return { ok: false, error: 'Specify what text or section to copy.' };
            let el = null;
            if (/^[#.\[]/.test(q)) {
              try { el = document.querySelector(q); } catch (_) {}
            }
            if (!el) {
              const ql = q.toLowerCase();
              const list = Array.from(document.querySelectorAll('section,article,main,aside,header,footer,nav,form,table,h1,h2,h3,h4,h5,h6,p,div,li,td,th,pre,code'))
                .filter((n) => {
                  const r = n.getBoundingClientRect();
                  if (r.height <= 0 || r.width <= 0) return false;
                  const txt = (n.innerText || '').trim().toLowerCase();
                  return txt && txt.includes(ql);
                })
                .sort((a, b) => (a.innerText?.length || 999999) - (b.innerText?.length || 999999));
              el = list[0] || null;
              if (el && /^H[1-6]$/.test(el.tagName) && el.parentElement && (el.parentElement.innerText || '').length < 8000) {
                el = el.parentElement;
              }
            }
            if (!el) return { ok: false, error: `Could not find section or element matching "${q}".` };
            const text = (/** @type {HTMLElement} */ (el).innerText || el.textContent || '').trim();
            if (!text) return { ok: false, error: `Matched element for "${q}" has no text.` };
            tryCopy(text);
            return { ok: true, text, label: `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}` };
          },
          args: [msg.mode || 'selection', msg.query || ''],
        });
        const hit = exec?.map((f) => f?.result).find((r) => r?.ok);
        if (hit) sendResponse(hit);
        else {
          const firstErr = exec?.map((f) => f?.result?.error).find(Boolean);
          sendResponse({ ok: false, error: firstErr || 'Could not copy text from page' });
        }
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || String(err) });
      }
    })();
    return true;
  }

  /* ── Highlight selected text, matching text/section, or clear highlights ── */
  if (msg.action === 'aiHighlightPage') {
    (async () => {
      try {
        const targetTabId = await resolveHttpTabId(msg.tabId || null);
        if (!targetTabId) { sendResponse({ ok: false, error: 'No target tab available' }); return; }
        const exec = await chrome.scripting.executeScript({
          target: { tabId: targetTabId, allFrames: true },
          world: 'ISOLATED',
          func: (mode, query) => {
            if (mode === 'clear') {
              let cleared = 0;
              document.querySelectorAll('mark.tdm-ai-hl').forEach((m) => {
                const parent = m.parentNode;
                if (parent) {
                  parent.replaceChild(document.createTextNode(m.textContent || ''), m);
                  parent.normalize();
                  cleared++;
                }
              });
              document.querySelectorAll('[data-tdm-hl]').forEach((el) => {
                const h = /** @type {HTMLElement} */ (el);
                h.style.outline = h.dataset.tdmPrevOutline || '';
                h.style.boxShadow = h.dataset.tdmPrevShadow || '';
                h.style.backgroundColor = h.dataset.tdmPrevBg || '';
                delete h.dataset.tdmHl;
                cleared++;
              });
              return { ok: true, count: cleared, msg: `Cleared ${cleared} highlight(s)` };
            }

            if (mode === 'selection') {
              const sel = window.getSelection();
              if (!sel || sel.rangeCount === 0 || !sel.toString().trim()) {
                return { ok: false, error: 'No text is currently selected on the page.' };
              }
              const range = sel.getRangeAt(0);
              const mark = document.createElement('mark');
              mark.className = 'tdm-ai-hl';
              mark.style.cssText = 'background:rgba(250,204,21,0.45);color:inherit;outline:2px solid #f59e0b;border-radius:3px;padding:0 2px;';
              try {
                range.surroundContents(mark);
                mark.scrollIntoView({ behavior: 'smooth', block: 'center' });
                return { ok: true, count: 1, msg: `Highlighted selected text ("${sel.toString().trim().slice(0, 60)}")` };
              } catch (_) {
                const anc = range.commonAncestorContainer.nodeType === 1
                  ? /** @type {HTMLElement} */ (range.commonAncestorContainer)
                  : range.commonAncestorContainer.parentElement;
                if (anc) {
                  anc.dataset.tdmPrevOutline = anc.style.outline || '';
                  anc.dataset.tdmPrevShadow = anc.style.boxShadow || '';
                  anc.dataset.tdmPrevBg = anc.style.backgroundColor || '';
                  anc.dataset.tdmHl = '1';
                  anc.style.outline = '3px solid #f59e0b';
                  anc.style.boxShadow = '0 0 0 6px rgba(245, 158, 11, 0.25)';
                  anc.style.backgroundColor = 'rgba(250, 204, 21, 0.14)';
                  anc.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  return { ok: true, count: 1, msg: 'Highlighted selected section' };
                }
                return { ok: false, error: 'Could not highlight selection' };
              }
            }

            const q = String(query || '').trim();
            if (!q) return { ok: false, error: 'Specify what text or section to highlight.' };
            const ql = q.toLowerCase();

            // 1. Try wrapping inline text matches first
            const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
            const matches = [];
            let node;
            while ((node = walker.nextNode())) {
              const p = node.parentElement;
              if (!p || /^(SCRIPT|STYLE|NOSCRIPT|MARK|TEXTAREA|INPUT)$/i.test(p.tagName)) continue;
              const r = p.getBoundingClientRect();
              if (r.height <= 0 || r.width <= 0) continue;
              const val = node.nodeValue || '';
              const idx = val.toLowerCase().indexOf(ql);
              if (idx >= 0) matches.push({ node, idx });
              if (matches.length >= 20) break;
            }
            if (matches.length > 0) {
              let firstMark = null;
              for (const { node: tn, idx } of matches) {
                try {
                  const range = document.createRange();
                  range.setStart(tn, idx);
                  range.setEnd(tn, idx + q.length);
                  const mark = document.createElement('mark');
                  mark.className = 'tdm-ai-hl';
                  mark.style.cssText = 'background:rgba(56,189,248,0.35);color:inherit;outline:2px solid #38bdf8;border-radius:3px;padding:0 2px;';
                  range.surroundContents(mark);
                  if (!firstMark) firstMark = mark;
                } catch (_) {}
              }
              if (firstMark) {
                firstMark.scrollIntoView({ behavior: 'smooth', block: 'center' });
                return { ok: true, count: matches.length, msg: `Highlighted ${matches.length} match(es) for "${q}"` };
              }
            }

            // 2. Fallback: highlight matching section/container element
            const el = Array.from(document.querySelectorAll('section,article,main,aside,form,table,h1,h2,h3,h4,p,div,button,a,label'))
              .filter((n) => {
                const r = n.getBoundingClientRect();
                return r.height > 0 && r.width > 0 && (n.innerText || '').toLowerCase().includes(ql);
              })
              .sort((a, b) => (a.innerText?.length || 999999) - (b.innerText?.length || 999999))[0];
            if (el) {
              const h = /** @type {HTMLElement} */ (el);
              h.dataset.tdmPrevOutline = h.style.outline || '';
              h.dataset.tdmPrevShadow = h.style.boxShadow || '';
              h.dataset.tdmPrevBg = h.style.backgroundColor || '';
              h.dataset.tdmHl = '1';
              h.style.outline = '3px solid #38bdf8';
              h.style.boxShadow = '0 0 0 6px rgba(56, 189, 248, 0.25)';
              h.scrollIntoView({ behavior: 'smooth', block: 'center' });
              return { ok: true, count: 1, msg: `Highlighted section matching "${q}"` };
            }
            return { ok: false, error: `Could not find "${q}" on the page to highlight.` };
          },
          args: [msg.mode || 'query', msg.query || ''],
        });
        const hit = exec?.map((f) => f?.result).find((r) => r?.ok);
        if (hit) sendResponse(hit);
        else {
          const firstErr = exec?.map((f) => f?.result?.error).find(Boolean);
          sendResponse({ ok: false, error: firstErr || 'Highlight failed' });
        }
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || String(err) });
      }
    })();
    return true;
  }

  /* ── Select matching text on the page ── */
  if (msg.action === 'aiSelectPageText') {
    (async () => {
      try {
        const targetTabId = await resolveHttpTabId(msg.tabId || null);
        if (!targetTabId) { sendResponse({ ok: false, error: 'No target tab available' }); return; }
        const exec = await chrome.scripting.executeScript({
          target: { tabId: targetTabId, allFrames: true },
          world: 'ISOLATED',
          func: (query) => {
            const q = String(query || '').trim();
            if (!q) return { ok: false, error: 'Specify the text to select.' };
            const ql = q.toLowerCase();
            const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
            let node;
            while ((node = walker.nextNode())) {
              const p = node.parentElement;
              if (!p || /^(SCRIPT|STYLE|NOSCRIPT)$/i.test(p.tagName)) continue;
              const r = p.getBoundingClientRect();
              if (r.height <= 0 || r.width <= 0) continue;
              const val = node.nodeValue || '';
              const idx = val.toLowerCase().indexOf(ql);
              if (idx >= 0) {
                const range = document.createRange();
                range.setStart(node, idx);
                range.setEnd(node, idx + q.length);
                const sel = window.getSelection();
                sel?.removeAllRanges();
                sel?.addRange(range);
                p.scrollIntoView({ behavior: 'smooth', block: 'center' });
                return { ok: true, text: val.slice(idx, idx + q.length) };
              }
            }
            return { ok: false, error: `Text "${q}" not found on page.` };
          },
          args: [msg.query || ''],
        });
        const hit = exec?.map((f) => f?.result).find((r) => r?.ok);
        sendResponse(hit || { ok: false, error: exec?.map((f) => f?.result?.error).find(Boolean) || 'Select failed' });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || String(err) });
      }
    })();
    return true;
  }

  /* ── Toggle checkbox / radio / switch by label ── */
  if (msg.action === 'aiToggleCheck') {
    (async () => {
      try {
        const targetTabId = await resolveHttpTabId(msg.tabId || null);
        if (!targetTabId) { sendResponse({ ok: false, error: 'No target tab available' }); return; }
        const exec = await chrome.scripting.executeScript({
          target: { tabId: targetTabId, allFrames: true },
          world: 'ISOLATED',
          func: (query, desired) => {
            const q = String(query || '').trim().toLowerCase();
            const els = Array.from(document.querySelectorAll('input[type="checkbox"], input[type="radio"], [role="checkbox"], [role="switch"]'));
            for (const el of els) {
              const r = el.getBoundingClientRect();
              if (r.width === 0 && r.height === 0) continue;
              const id = el.id;
              const lbl = (id && document.querySelector(`label[for="${CSS.escape(id)}"]`)) || el.closest('label') || el.parentElement;
              const txt = `${lbl?.textContent || ''} ${el.getAttribute('aria-label') || ''} ${el.name || ''} ${el.id || ''}`.toLowerCase();
              if (!txt.includes(q)) continue;
              const cur = el.tagName === 'INPUT' ? !!el.checked : el.getAttribute('aria-checked') === 'true';
              const rect = { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) };
              if (desired === null || cur !== desired) el.click();
              const next = el.tagName === 'INPUT' ? !!el.checked : el.getAttribute('aria-checked') === 'true';
              const verified = desired === null ? true : next === desired;
              return { ok: true, label: (lbl?.textContent || query).trim().slice(0, 60), checked: next, verified, rect };
            }
            return { ok: false, error: `No checkbox/switch matching "${query}"` };
          },
          args: [msg.query || '', msg.desired ?? null],
        });
        const hitEntry = (exec || []).find((f) => f?.result?.ok);
        const hit = hitEntry?.result;
        const hitFrameId = Number.isInteger(hitEntry?.frameId) ? hitEntry.frameId : 0;
        if (hit) {
          emitMascotEvent(targetTabId, {
            event: hit.verified !== false ? 'action:verified' : 'action:failed',
            action: 'checkbox',
            frameId: hitFrameId,
            rect: hit.rect || null,
            verified: hit.verified !== false,
            label: hit.verified !== false ? `${hit.label}: ${hit.checked ? 'on' : 'off'}` : `Could not toggle ${hit.label}`,
          });
          sendResponse({ ok: true, ...hit });
        } else {
          emitMascotEvent(targetTabId, { event: 'action:failed', action: 'checkbox', verified: false, label: exec?.[0]?.result?.error || 'Checkbox not found' });
          sendResponse({ ok: false, error: exec?.[0]?.result?.error || 'Checkbox not found' });
        }
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || String(err) });
      }
    })();
    return true;
  }

  /* ── Close visible popup / modal / dialog on target tab ── */
  if (msg.action === 'aiClosePopup') {
    (async () => {
      try {
        const targetTabId = await resolveHttpTabId(msg.tabId || null);
        if (!targetTabId) { sendResponse({ ok: false, error: 'No target tab available' }); return; }
        const exec = await chrome.scripting.executeScript({
          target: { tabId: targetTabId, allFrames: true },
          world: 'ISOLATED',
          func: () => {
            const sels = [
              '[role="dialog"] button[aria-label*="close" i]',
              '[role="dialog"] button[title*="close" i]',
              '[aria-modal="true"] button[aria-label*="close" i]',
              '.modal button.close, .modal .btn-close, .modal-close',
              '[data-dismiss="modal"], [data-bs-dismiss="modal"]',
              'button[aria-label="Close" i], button[title="Close" i]',
            ];
            for (const s of sels) {
              const btns = Array.from(document.querySelectorAll(s)).filter((b) => {
                const r = b.getBoundingClientRect();
                return r.width > 0 && r.height > 0;
              });
              if (btns.length) {
                const btn = btns[btns.length - 1];
                btn.click();
                return { ok: true, method: 'clicked close button' };
              }
            }
            const dialogs = Array.from(document.querySelectorAll('[role="dialog"], [aria-modal="true"], .modal.show, .modal.open')).filter((d) => {
              const r = d.getBoundingClientRect();
              return r.width > 0 && r.height > 0;
            });
            if (dialogs.length) {
              document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true }));
              return { ok: true, method: 'dispatched Escape' };
            }
            return { ok: false, error: 'No open popup/modal detected' };
          },
        });
        const hit = (exec || []).map((f) => f?.result).find((r) => r?.ok);
        if (!hit) {
          // Fallback: send Escape to main frame anyway
          await chrome.scripting.executeScript({
            target: { tabId: targetTabId },
            world: 'ISOLATED',
            func: () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true })),
          });
          sendResponse({ ok: true, method: 'Escape key sent' });
          return;
        }
        sendResponse({ ok: true, method: hit.method });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || String(err) });
      }
    })();
    return true;
  }

  /* ── Reload/refresh target tab and return updated title/url ── */
  if (msg.action === 'aiReloadTab') {
    (async () => {
      try {
        let targetTabId = await resolveHttpTabId(msg.tabId || null);
        if (!targetTabId) { sendResponse({ ok: false, error: 'No target tab available' }); return; }
        await chrome.tabs.reload(targetTabId);
        await new Promise((resolve) => {
          let done = false;
          const finish = () => { if (done) return; done = true; chrome.tabs.onUpdated.removeListener(onUpd); resolve(); };
          const onUpd = (id, info) => { if (id === targetTabId && info.status === 'complete') finish(); };
          chrome.tabs.onUpdated.addListener(onUpd);
          setTimeout(finish, 8000);
        });
        const tab = await chrome.tabs.get(targetTabId).catch(() => null);
        sendResponse({ ok: true, tabId: targetTabId, url: tab?.url || '', title: tab?.title || '' });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || String(err) });
      }
    })();
    return true;
  }

  /* ── Navigate tab back and extract compact summary ── */
  if (msg.action === 'aiGoBack') {
    (async () => {
      try {
        let targetTabId = await resolveHttpTabId(msg.tabId || null);
        if (!targetTabId) { sendResponse({ ok: false, error: 'No target tab available' }); return; }
        await chrome.tabs.goBack(targetTabId);
        await new Promise((r) => setTimeout(r, 900));
        const exec = await chrome.scripting.executeScript({
          target: { tabId: targetTabId },
          world: 'ISOLATED',
          func: () => ({
            title: document.title || '',
            url: location.href,
            visibleText: (document.body?.innerText || '').trim().slice(0, 1200),
          }),
        });
        sendResponse({ ok: true, tabId: targetTabId, result: exec?.[0]?.result || null });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || String(err) });
      }
    })();
    return true;
  }

  /* ── Distilled interactive Action Map (~300 tokens) for AI planner ── */
  if (msg.action === 'aiGetActionMap') {
    (async () => {
      try {
        let targetTabId = await resolveHttpTabId(msg.tabId || null);
        if (!targetTabId) { sendResponse({ ok: false, error: 'No target tab available' }); return; }
        const exec = await chrome.scripting.executeScript({
          target: { tabId: targetTabId, allFrames: true },
          world: 'ISOLATED',
          func: () => {
            const buildSel = (el) => {
              if (el.id) return '#' + CSS.escape(el.id);
              const parts = [];
              let cur = el;
              while (cur && cur.nodeType === 1 && cur !== document.body && parts.length < 5) {
                let s = cur.tagName.toLowerCase();
                if (cur.id) { parts.unshift('#' + CSS.escape(cur.id)); break; }
                const sibs = cur.parentElement ? Array.from(cur.parentElement.children).filter((c) => c.tagName === cur.tagName) : [];
                if (sibs.length > 1) s += `:nth-of-type(${sibs.indexOf(cur) + 1})`;
                parts.unshift(s);
                cur = cur.parentElement;
              }
              return parts.join(' > ');
            };
            const destructiveRe = /\b(delete|remove|logout|log\s*out|sign\s*out|pay|checkout|purchase|unsubscribe|revoke|destroy)\b/i;
            const rawEls = Array.from(document.querySelectorAll('button, input[type="submit"], input[type="button"], [role="button"], input[type="file"], a[href], [role="link"]'))
              .filter((el) => { const r = el.getBoundingClientRect(); return (el.tagName === 'INPUT' && el.type === 'file') || (r.width > 0 && r.height > 0); });
            const rawSet = new Set(rawEls);
            const maxArea = Math.max(1, window.innerWidth * window.innerHeight * 0.45);
            for (const el of Array.from(document.querySelectorAll('div, label')).slice(0, 300)) {
              if (rawSet.has(el)) continue;
              const r = el.getBoundingClientRect();
              if (r.width <= 0 || r.height <= 0 || r.width * r.height > maxArea) continue;
              if (getComputedStyle(el).cursor === 'pointer' && /upload|select.*file|drop.*file|choose/i.test(el.textContent || '')) {
                rawSet.add(el); rawEls.push(el);
              }
            }
            // Prioritize action buttons & upload dropzones ahead of sidebar/header nav links
            rawEls.sort((a, b) => {
              const score = (el) => (el.tagName === 'A' || el.getAttribute('role') === 'link') ? 1 : 0;
              return score(a) - score(b);
            });
            const items = rawEls
              .slice(0, 40)
              .map((el, i) => {
                const text = (el.textContent || el.value || el.getAttribute('aria-label') || el.getAttribute('title') || '').trim().replace(/\s+/g, ' ').slice(0, 60);
                const href = el.href || el.getAttribute('href') || '';
                return {
                  idx: i + 1,
                  tag: el.tagName.toLowerCase(),
                  text: text || href.slice(0, 40),
                  href,
                  selector: buildSel(el),
                  frameId: 0,
                  isDestructive: destructiveRe.test(text) || destructiveRe.test(href),
                };
              });
            return { url: location.href, title: document.title, items, summary: (document.body?.innerText || '').trim().slice(0, 900) };
          },
        });
        sendResponse({ ok: true, tabId: targetTabId, result: mergeActionMapFrames(exec, 50) });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || String(err) });
      }
    })();
    return true;
  }

  /* ── Page analysis helpers (run in page, return JSON) ── */
  if (msg.action === 'analyzePage' && msg.tabId) {
    (async () => {
      try {
        const targetTabId = await resolveHttpTabId(msg.tabId);
        if (!targetTabId) { sendResponse({ ok: false, error: 'No http(s) tab available' }); return; }
        const res = await chrome.scripting.executeScript({
          target: { tabId: targetTabId },
          world: 'MAIN',
          func: (kind) => {
            const abs = (u) => { try { return new URL(u, location.href).href; } catch (_) { return u; } };
            if (kind === 'links') {
              return [...document.querySelectorAll('a[href]')].slice(0, 2000).map((a) => ({ text: (a.textContent || '').trim().slice(0, 120), href: abs(a.getAttribute('href')), rel: a.rel || '', target: a.target || '' }));
            }
            if (kind === 'images') {
              return [...document.images].slice(0, 1000).map((i) => ({ src: i.currentSrc || abs(i.getAttribute('src') || ''), alt: i.alt || '', w: i.naturalWidth, h: i.naturalHeight, lazy: i.loading || '' }));
            }
            if (kind === 'forms') {
              return [...document.forms].slice(0, 200).map((f) => ({ name: f.name || f.id || '', action: abs(f.getAttribute('action') || ''), method: (f.method || 'get').toUpperCase(), fields: [...f.elements].slice(0, 100).map((e) => ({ name: e.name || e.id || '', type: e.type || e.tagName.toLowerCase(), required: !!e.required })) }));
            }
            if (kind === 'tables') {
              return [...document.querySelectorAll('table')].slice(0, 50).map((t) => [...t.rows].slice(0, 500).map((r) => [...r.cells].map((c) => (c.textContent || '').trim().slice(0, 200))));
            }
            if (kind === 'meta') {
              const m = {};
              document.querySelectorAll('meta[name],meta[property]').forEach((x) => { m[x.getAttribute('name') || x.getAttribute('property')] = x.getAttribute('content') || ''; });
              return { title: document.title, url: location.href, lang: document.documentElement.lang || '', charset: document.characterSet, meta: m, canonical: document.querySelector('link[rel=canonical]')?.href || '' };
            }
            if (kind === 'text') return (document.body?.innerText || '').slice(0, 200000);
            if (kind === 'headings') return [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].slice(0, 500).map((h) => ({ level: Number(h.tagName[1]), text: (h.textContent || '').trim().slice(0, 160), id: h.id || '' }));
            if (kind === 'scripts') return [...document.scripts].map((s) => ({ src: s.src ? abs(s.src) : '(inline)', type: s.type || 'text/javascript', async: s.async, defer: s.defer, module: s.type === 'module', inlineSize: s.src ? 0 : (s.textContent || '').length }));
            if (kind === 'storage') { const read = (st) => { const o = {}; try { for (let i = 0; i < st.length; i++) { const k = st.key(i); o[k] = String(st.getItem(k)).slice(0, 2000); } } catch (_) {} return o; }; return { localStorage: read(localStorage), sessionStorage: read(sessionStorage) }; }
            if (kind === 'a11y') {
              const sel = (el) => { if (el.id) return '#' + el.id; const p = []; let n = el; while (n && n.nodeType === 1 && p.length < 4) { let s = n.tagName.toLowerCase(); if (n.className && typeof n.className === 'string') s += '.' + n.className.trim().split(/\s+/).slice(0, 2).join('.'); p.unshift(s); n = n.parentElement; } return p.join(' > '); };
              const issues = [];
              [...document.images].filter((i) => !i.alt && !i.getAttribute('role')).slice(0, 50).forEach((i) => issues.push({ rule: 'img-alt', severity: 'high', msg: 'Image without alt text', selector: sel(i), detail: i.currentSrc || i.src }));
              [...document.querySelectorAll('input:not([type=hidden]):not([type=submit]):not([type=button]),select,textarea')].filter((e) => !e.labels?.length && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby') && !e.getAttribute('title') && !e.placeholder).slice(0, 50).forEach((e) => issues.push({ rule: 'form-label', severity: 'high', msg: 'Form control without a label', selector: sel(e), detail: e.name || e.type }));
              [...document.querySelectorAll('button,[role=button],a[href]')].filter((e) => !(e.innerText || '').trim() && !e.getAttribute('aria-label') && !e.getAttribute('title') && !e.querySelector('img[alt]')).slice(0, 50).forEach((e) => issues.push({ rule: 'control-name', severity: 'high', msg: 'Button/link without an accessible name', selector: sel(e), detail: e.tagName.toLowerCase() }));
              let last = 0; [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].forEach((h) => { const lvl = Number(h.tagName[1]); if (last && lvl > last + 1) issues.push({ rule: 'heading-order', severity: 'medium', msg: `Heading level skips from h${last} to h${lvl}`, selector: sel(h), detail: (h.textContent || '').trim().slice(0, 60) }); last = lvl; });
              if (!document.querySelector('h1')) issues.push({ rule: 'h1-missing', severity: 'medium', msg: 'Page has no <h1>', selector: 'html', detail: '' });
              if (document.querySelectorAll('h1').length > 1) issues.push({ rule: 'h1-multiple', severity: 'low', msg: `Page has ${document.querySelectorAll('h1').length} <h1> elements`, selector: 'h1', detail: '' });
              if (!document.documentElement.lang) issues.push({ rule: 'html-lang', severity: 'medium', msg: '<html> has no lang attribute', selector: 'html', detail: '' });
              if (!document.title) issues.push({ rule: 'title', severity: 'medium', msg: 'Document has no <title>', selector: 'head', detail: '' });
              if (!document.querySelector('meta[name=viewport]')) issues.push({ rule: 'viewport', severity: 'low', msg: 'No viewport meta tag (mobile scaling)', selector: 'head', detail: '' });
              [...document.querySelectorAll('iframe:not([title])')].slice(0, 20).forEach((f) => issues.push({ rule: 'iframe-title', severity: 'low', msg: 'iframe without title', selector: sel(f), detail: f.src || '' }));
              [...document.querySelectorAll('[tabindex]')].filter((e) => Number(e.getAttribute('tabindex')) > 0).slice(0, 20).forEach((e) => issues.push({ rule: 'tabindex', severity: 'low', msg: 'Positive tabindex disrupts focus order', selector: sel(e), detail: 'tabindex=' + e.getAttribute('tabindex') }));
              [...document.querySelectorAll('a[href^="http"]')].filter((a) => /^(click here|here|read more|more|link)$/i.test((a.textContent || '').trim())).slice(0, 20).forEach((a) => issues.push({ rule: 'link-text', severity: 'low', msg: 'Non-descriptive link text', selector: sel(a), detail: (a.textContent || '').trim() }));
              const landmarks = ['main', 'nav', 'header', 'footer', '[role=main]', '[role=navigation]'].filter((s) => document.querySelector(s));
              if (!landmarks.length) issues.push({ rule: 'landmarks', severity: 'low', msg: 'No landmark regions (main/nav/header/footer)', selector: 'body', detail: '' });
              return { issues, checked: { images: document.images.length, controls: document.querySelectorAll('input,select,textarea').length, buttons: document.querySelectorAll('button,[role=button]').length, links: document.links.length, headings: document.querySelectorAll('h1,h2,h3,h4,h5,h6').length, landmarks } };
            }
            if (kind === 'summary') {
              const tags = {};
              document.querySelectorAll('*').forEach((el) => { const t = el.tagName.toLowerCase(); tags[t] = (tags[t] || 0) + 1; });
              const headings = [...document.querySelectorAll('h1,h2,h3')].slice(0, 200).map((h) => ({ level: h.tagName, text: (h.textContent || '').trim().slice(0, 120) }));
              const scripts = [...document.scripts].map((s) => s.src ? abs(s.src) : '(inline)');
              const styles = [...document.querySelectorAll('link[rel=stylesheet]')].map((l) => l.href);
              const imgsNoAlt = [...document.images].filter((i) => !i.alt).length;
              const inputsNoLabel = [...document.querySelectorAll('input:not([type=hidden]),select,textarea')].filter((e) => !e.labels?.length && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby')).length;
              return { title: document.title, url: location.href, totalNodes: document.getElementsByTagName('*').length, tags, headings, scripts, styles, imgsNoAlt, inputsNoLabel, forms: document.forms.length, links: document.links.length, iframes: document.querySelectorAll('iframe').length, readyState: document.readyState };
            }
            if (kind === 'perf') {
              const nav = performance.getEntriesByType('navigation')[0];
              const res = performance.getEntriesByType('resource').map((r) => ({ name: r.name, type: r.initiatorType, dur: Math.round(r.duration), size: r.transferSize || 0, start: Math.round(r.startTime) }));
              const paints = {};
              performance.getEntriesByType('paint').forEach((p) => { paints[p.name] = Math.round(p.startTime); });
              const longTasks = (performance.getEntriesByType('longtask') || []).length;
              const mem = performance.memory ? { usedJSHeap: performance.memory.usedJSHeapSize, totalJSHeap: performance.memory.totalJSHeapSize, limit: performance.memory.jsHeapSizeLimit } : null;
              return {
                nav: nav ? { dns: Math.round(nav.domainLookupEnd - nav.domainLookupStart), tcp: Math.round(nav.connectEnd - nav.connectStart), tls: nav.secureConnectionStart ? Math.round(nav.connectEnd - nav.secureConnectionStart) : 0, ttfb: Math.round(nav.responseStart - nav.requestStart), download: Math.round(nav.responseEnd - nav.responseStart), domInteractive: Math.round(nav.domInteractive), domComplete: Math.round(nav.domComplete), load: Math.round(nav.loadEventEnd), transferSize: nav.transferSize || 0, protocol: nav.nextHopProtocol || '' } : null,
                paints, longTasks, mem, resources: res.slice(0, 1500),
              };
            }
            return null;
          },
          args: [msg.kind || 'summary'],
        });
        sendResponse({ ok: true, result: res[0]?.result ?? null });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  /* ── List tabs the user can attach the inspector to ── */
  if (msg.action === 'listTabs') {
    (async () => {
      try {
        const tabs = await chrome.tabs.query({});
        sendResponse({ ok: true, tabs: tabs.filter((t) => t.url && /^https?:/i.test(t.url)).map((t) => ({ id: t.id, title: t.title || '', url: t.url, active: t.active, windowId: t.windowId, captured: (tabRequestsMap.get(t.id) || []).length })) });
      } catch (err) { sendResponse({ ok: false, error: String(err?.message || err) }); }
    })();
    return true;
  }

  if (msg.action === 'pauseCapture')  {
    capturePaused = true;
    chrome.storage.session.set({ capturePaused: true }).catch(() => {});
    sendResponse({ ok: true }); return;
  }
  if (msg.action === 'resumeCapture') {
    capturePaused = false;
    chrome.storage.session.set({ capturePaused: false }).catch(() => {});
    sendResponse({ ok: true }); return;
  }

  if (msg.action === 'blockUrl') {
    blockedUrls.add(normUrl(msg.url));
    chrome.storage.session.set({ blockedUrls: [...blockedUrls] }).catch(() => {});
    sendResponse({ ok: true, blockedUrls: [...blockedUrls] });
    return;
  }
  if (msg.action === 'unblockUrl') {
    blockedUrls.delete(normUrl(msg.url));
    chrome.storage.session.set({ blockedUrls: [...blockedUrls] }).catch(() => {});
    sendResponse({ ok: true, blockedUrls: [...blockedUrls] });
    return;
  }

  /* ── AI Completion Unified Dispatcher ── */
  if (msg.action === 'aiCompletion') {
    if (_aiCallInFlight) {
      sendResponse({ ok: false, error: 'AI request already in progress, please wait.' });
      return true;
    }
    (async () => {
      _aiCallInFlight = true;
      try {
        let apiKey = msg.apiKey;
        let provider = msg.provider || 'gemini';
        let model = msg.model;
        let endpointUrl = msg.endpointUrl || '';

        /* Auto-fallback to saved credentials in storage if apiKey/endpointUrl not provided in msg */
        if ((provider !== 'ollama' && provider !== 'custom' && (!apiKey || !apiKey.trim())) || ((provider === 'copilot' || provider === 'custom') && !endpointUrl)) {
          const cfg = await new Promise((r) => chrome.storage.local.get('app_ai_config_v3', (d) => r(d.app_ai_config_v3 || null)));
          if (cfg) {
            provider = provider || cfg.activeProvider || 'gemini';
            apiKey = apiKey || cfg.keys?.[provider] || '';
            model = model || cfg.models?.[provider];
            endpointUrl = endpointUrl || cfg.endpoints?.[provider] || '';
          }
        }

        const result = await callAiCompletion({
          provider,
          apiKey,
          model,
          endpointUrl,
          messages: msg.messages,
          temperature: msg.temperature,
          webSearch: Boolean(msg.webSearch),
          clientContext: msg.clientContext || null,
          jsonMode: Boolean(msg.jsonMode),
          responseSchema: msg.responseSchema || null,
        });
        sendResponse({ ok: true, result });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      } finally {
        _aiCallInFlight = false;
      }
    })();
    return true;
  }

  /* ── Speech-to-Text API Transcription (Groq Whisper / OpenAI Whisper / Gemini / Custom) ── */
  if (msg.action === 'aiTranscribe') {
    (async () => {
      try {
        const cfg = await new Promise((r) => chrome.storage.local.get('app_ai_config_v3', (d) => r(d?.app_ai_config_v3 || null)));
        const sttCfg = cfg?.stt || {};
        let provider = String(msg.provider || sttCfg.provider || 'groq').toLowerCase();
        let apiKey = String(msg.apiKey || sttCfg.apiKey || cfg?.keys?.[provider] || '').trim();
        let model = String(msg.model || sttCfg.model || '').trim();
        const endpointUrl = String(msg.endpointUrl || sttCfg.endpointUrl || cfg?.endpoints?.[provider] || '').trim();
        const language = String(msg.language || sttCfg.lang || '').trim();
        if (!apiKey && !sttCfg.apiKey && provider !== 'custom') {
          const order = [String(cfg?.activeProvider || '').toLowerCase(), 'groq', 'openai', 'gemini'];
          const fallback = order.find((p) => (p === 'groq' || p === 'openai' || p === 'gemini') && String(cfg?.keys?.[p] || '').trim());
          if (fallback) {
            provider = fallback;
            apiKey = String(cfg.keys[fallback]).trim();
            model = '';
          }
        }

        const result = await callAiTranscribe({
          provider,
          apiKey,
          model,
          endpointUrl,
          audioBase64: msg.audioBase64 || '',
          mimeType: msg.mimeType || 'audio/webm',
          language,
        });
        sendResponse({ ok: true, result });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  /* ── Agentic Web Search Dispatcher ── */
  if (msg.action === 'agenticWebSearch') {
    (async () => {
      try {
        const results = await performAgenticWebSearch(msg.query || '', msg.clientContext || null);
        sendResponse({ ok: true, results });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  /* ── Live Web Page Text Extraction Dispatcher ── */
  if (msg.action === 'fetchWebPage') {
    (async () => {
      try {
        const pageData = await fetchWebPageContent(msg.url || '');
        sendResponse({ ok: true, pageData });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  /* ── Autonomous Zero-Key Data Tools Dispatcher ── */
  if (msg.action === 'executeDataTool') {
    (async () => {
      try {
        const result = await runZeroKeyDataTool(msg.tool, msg.query, msg.params, msg.clientContext || null);
        sendResponse({ ok: true, result });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  /* ── AI Image Generation Unified Dispatcher ── */
  if (msg.action === 'aiGenerateImage') {
    (async () => {
      try {
        let apiKey = msg.apiKey;
        let provider = msg.provider || 'gemini';
        let prompt = msg.prompt;

        if (!apiKey || !apiKey.trim()) {
          const cfg = await new Promise((r) => chrome.storage.local.get('app_ai_config_v3', (d) => r(d.app_ai_config_v3 || null)));
          if (cfg) {
            provider = provider || cfg.activeProvider || 'gemini';
            apiKey = cfg.keys?.[provider] || '';
          }
        }

        const result = await callAiImageGeneration({
          provider,
          apiKey,
          prompt,
          size: msg.size
        });
        sendResponse({ ok: true, result });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  /* ── Tab Context Code Execution ── */
  if (msg.action === 'executeInTab' && msg.tabId) {
    (async () => {
      try {
        const res = await chrome.scripting.executeScript({
          target: { tabId: msg.tabId },
          world: 'MAIN',
          func: (fetchArgs) => {
            const [url, opts] = fetchArgs;
            const t0 = performance.now();
            return fetch(url, opts).then(async (r) => {
              const elapsed = Math.round(performance.now() - t0);
              const text = await r.text();
              const rh = {};
              r.headers.forEach((v, k) => { rh[k] = v; });
              return { ok: true, status: r.status, statusText: r.statusText, elapsed, text, headers: rh };
            }).catch((e) => ({ ok: false, error: String(e) }));
          },
          args: [msg.fetchArgs],
        });
        sendResponse({ ok: true, result: res[0]?.result });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  /* ── Tab Storage CRUD (LocalStorage & SessionStorage) ── */
  if (msg.action === 'getTabStorage') {
    (async () => {
      try {
        const tid = await resolveTargetTabId(msg.tabId);
        if (!tid) throw new Error('No active http(s) browser tab found.');
        const tab = await chrome.tabs.get(tid).catch(() => null);
        const res = await chrome.scripting.executeScript({
          target: { tabId: tid },
          world: 'MAIN',
          func: () => {
            const ls = {};
            const ss = {};
            try {
              for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i);
                ls[k] = localStorage.getItem(k);
              }
            } catch (_) {}
            try {
              for (let i = 0; i < sessionStorage.length; i++) {
                const k = sessionStorage.key(i);
                ss[k] = sessionStorage.getItem(k);
              }
            } catch (_) {}
            return { localStorage: ls, sessionStorage: ss };
          }
        });
        let cookies = [];
        if (tab?.url && chrome.cookies?.getAll) {
          try { cookies = await chrome.cookies.getAll({ url: tab.url }); } catch (_) {}
        }
        const base = res?.[0]?.result || { localStorage: {}, sessionStorage: {} };
        sendResponse({ ok: true, tabId: tid, data: { ...base, cookies } });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  if (msg.action === 'setTabStorage' && msg.tabId) {
    (async () => {
      try {
        await chrome.scripting.executeScript({
          target: { tabId: msg.tabId },
          world: 'MAIN',
          func: (type, key, val) => {
            if (type === 'session') sessionStorage.setItem(key, val);
            else localStorage.setItem(key, val);
          },
          args: [String(msg.storageType || 'local'), String(msg.key || ''), String(msg.value ?? '')]
        });
        sendResponse({ ok: true });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  if (msg.action === 'removeTabStorage' && msg.tabId) {
    (async () => {
      try {
        await chrome.scripting.executeScript({
          target: { tabId: msg.tabId },
          world: 'MAIN',
          func: (type, key) => {
            if (type === 'session') sessionStorage.removeItem(key);
            else localStorage.removeItem(key);
          },
          args: [String(msg.storageType || 'local'), String(msg.key || '')]
        });
        sendResponse({ ok: true });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  if (msg.action === 'clearTabStorage' && msg.tabId) {
    (async () => {
      try {
        await chrome.scripting.executeScript({
          target: { tabId: msg.tabId },
          world: 'MAIN',
          func: (type) => {
            if (type === 'session') sessionStorage.clear();
            else localStorage.clear();
          },
          args: [String(msg.storageType || 'local')]
        });
        sendResponse({ ok: true });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  /* ── Header Rules CRUD ── */
  const getHeaderRules = () => new Promise(resolve => chrome.storage.local.get('headerRules', d => resolve(d.headerRules || [])));
  const setHeaderRules = (headerRules) => new Promise(resolve => chrome.storage.local.set({ headerRules }, resolve));

  if (msg.action === 'getHeaderRules') {
    getHeaderRules().then(headerRules => sendResponse({ headerRules }));
    return true;
  }

  if (msg.action === 'addHeaderRule') {
    (async () => {
      const rules = await getHeaderRules();
      const rule = { ...msg.rule, id: Date.now(), enabled: true };
      rules.push(rule);
      await setHeaderRules(rules);
      sendResponse({ ok: true, headerRules: rules });
    })();
    return true;
  }

  if (msg.action === 'removeHeaderRule') {
    (async () => {
      const rules = (await getHeaderRules()).filter(r => r.id !== msg.id);
      await setHeaderRules(rules);
      sendResponse({ ok: true, headerRules: rules });
    })();
    return true;
  }

  if (msg.action === 'toggleHeaderRule') {
    (async () => {
      const rules = (await getHeaderRules()).map(r => r.id === msg.id ? { ...r, enabled: !r.enabled } : r);
      await setHeaderRules(rules);
      sendResponse({ ok: true, headerRules: rules });
    })();
    return true;
  }

  /* ── Mock CRUD ── */
  if (msg.action === 'getMocks') {
    getMocks().then(mocks => sendResponse({ mocks }));
    return true;
  }

  if (msg.action === 'addMock') {
    (async () => {
      const mocks = await getMocks();
      const mock = { ...msg.mock, id: Date.now(), enabled: true };
      mocks.push(mock);
      await setMocks(mocks);
      if (msg.tabId) await pushMocksToTab(msg.tabId, mocks);
      sendResponse({ ok: true, mocks });
    })();
    return true;
  }

  if (msg.action === 'removeMock') {
    (async () => {
      const mocks = (await getMocks()).filter(m => m.id !== msg.id);
      await setMocks(mocks);
      if (msg.tabId) await pushMocksToTab(msg.tabId, mocks);
      sendResponse({ ok: true, mocks });
    })();
    return true;
  }

  if (msg.action === 'toggleMock') {
    (async () => {
      const mocks = (await getMocks()).map(m => m.id === msg.id ? { ...m, enabled: !m.enabled } : m);
      await setMocks(mocks);
      if (msg.tabId) await pushMocksToTab(msg.tabId, mocks);
      sendResponse({ ok: true, mocks });
    })();
    return true;
  }

  const resolveTargetTabId = async (preferredId) => {
    if (preferredId) {
      const existing = await chrome.tabs.get(preferredId).catch(() => null);
      if (existing?.url && /^https?:/i.test(existing.url)) return existing.id;
    }
    const active = await chrome.tabs.query({ active: true });
    const activeHttp = active.find((t) => t.url && /^https?:/i.test(t.url));
    if (activeHttp?.id) return activeHttp.id;
    const all = await chrome.tabs.query({});
    const anyHttp = all.find((t) => t.url && /^https?:/i.test(t.url));
    return anyHttp?.id || null;
  };

  /* ── Interactive JS/TS Console Execution ── */
  if (msg.action === 'execConsoleCode') {
    (async () => {
      try {
        const tid = await resolveTargetTabId(msg.tabId);
        if (!tid) throw new Error('No active http(s) browser tab found.');
        const res = await chrome.scripting.executeScript({
          target: { tabId: tid },
          world: 'MAIN',
          func: pageExecConsole,
          args: [String(msg.code || ''), msg.lastApi ?? null],
        });
        sendResponse(res?.[0]?.result || { ok: false, error: 'No result from tab.' });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  /* ── Mascot Relay (Star Agent UI -> live target webpage overlay only) ── */
  if (msg.action === 'mascotRelay') {
    (async () => {
      try {
        const targetTabId = await resolveHttpTabId(msg.tabId || null);
        if (targetTabId) {
          await mascotFlagReady;
          if (mascotLiveEnabled || msg.command === 'stop' || msg.command === 'cancelSpeech' || msg.command === 'setPausedForInput') {
            chrome.tabs.sendMessage(targetTabId, { ...msg, action: 'tdmMascotEvent' }).catch(() => {});
          }
        }
        sendResponse({ ok: true });
      } catch (_) {
        sendResponse({ ok: false });
      }
    })();
    return true;
  }

  /* ── Operator Mode: Tab Switch & Close ── */
  if (msg.action === 'switchTab') {
    (async () => {
      try {
        const tid = msg.tabId || await resolveTargetTabId(null);
        if (!tid) throw new Error('No tab specified.');
        const tab = await chrome.tabs.update(tid, { active: true });
        if (tab?.windowId != null) await chrome.windows.update(tab.windowId, { focused: true }).catch(() => {});
        emitMascotEvent(tid, { event: 'action:started', action: 'switchTab', label: 'Switched tab!', decorative: true, speak: false });
        sendResponse({ ok: true, tab });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  if (msg.action === 'closeTab') {
    (async () => {
      try {
        const tid = msg.tabId || await resolveTargetTabId(null);
        if (!tid) throw new Error('No tab specified.');
        await chrome.tabs.remove(tid);
        sendResponse({ ok: true });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  /* ── Operator Mode: Deep Element / Image / Table Query & Direct Action ── */
  if (msg.action === 'operatorQueryElements') {
    (async () => {
      try {
        const tid = await resolveTargetTabId(msg.tabId);
        if (!tid) throw new Error('No active http(s) browser tab found.');
        const res = await chrome.scripting.executeScript({
          target: { tabId: tid },
          world: 'MAIN',
          func: pageQueryElements,
          args: [String(msg.kind || 'inputs')],
        });
        sendResponse({ ok: true, tabId: tid, data: res?.[0]?.result || { kind: msg.kind, items: [] } });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  if (msg.action === 'operatorElementAction') {
    (async () => {
      try {
        const tid = await resolveTargetTabId(msg.tabId);
        if (!tid) throw new Error('No active http(s) browser tab found.');
        const res = await chrome.scripting.executeScript({
          target: { tabId: tid },
          world: 'MAIN',
          func: pageElementAction,
          args: [String(msg.op || ''), String(msg.selector || ''), msg.value ?? null],
        });
        const actRes = res?.[0]?.result || { ok: false, error: 'No action result.' };
        const opName = String(msg.op || '');
        if (actRes?.ok) {
          const isFillOp = opName === 'fill' || opName === 'select';
          const isHighlight = opName === 'highlight';
          const isVerified = isFillOp ? actRes.verified !== false : true;
          const actType = actRes.isDropdown ? 'select' : actRes.isCheckbox ? 'checkbox' : (opName || 'click');
          emitMascotEvent(tid, {
            event: isHighlight ? 'action:target-found' : (isVerified ? 'action:verified' : 'action:failed'),
            action: actType,
            frameId: Number.isInteger(actRes.frameDepth) ? actRes.frameDepth : 0,
            rect: actRes.rect || null,
            verified: isVerified,
            label: isHighlight ? 'Found it!' : (isVerified ? '' : 'Action unverified'),
          });
        } else {
          emitMascotEvent(tid, {
            event: 'action:failed',
            action: opName || 'click',
            verified: false,
            label: actRes?.error || 'Action failed',
          });
        }
        sendResponse(actRes);
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  if (msg.action === 'operatorFindTextElements') {
    (async () => {
      try {
        const tid = await resolveTargetTabId(msg.tabId);
        if (!tid) throw new Error('No active http(s) browser tab found.');
        const res = await chrome.scripting.executeScript({
          target: { tabId: tid },
          world: 'MAIN',
          func: pageFindTextElements,
          args: [String(msg.query || '')],
        });
        sendResponse(res?.[0]?.result || { ok: false, error: 'No search result.', items: [] });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err), items: [] });
      }
    })();
    return true;
  }

  if (msg.action === 'operatorInspectElement') {
    (async () => {
      try {
        const tid = await resolveTargetTabId(msg.tabId);
        if (!tid) throw new Error('No active http(s) browser tab found.');
        const res = await chrome.scripting.executeScript({
          target: { tabId: tid },
          world: 'MAIN',
          func: pageInspectElementDetail,
          args: [String(msg.query || '')],
        });
        sendResponse(res?.[0]?.result || { ok: false, error: 'No inspection result.' });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  if (msg.action === 'operatorExtractWebData') {
    (async () => {
      try {
        const tid = await resolveTargetTabId(msg.tabId);
        if (!tid) throw new Error('No active http(s) browser tab found.');
        const res = await chrome.scripting.executeScript({
          target: { tabId: tid },
          world: 'MAIN',
          func: pageExtractWebData,
        });
        sendResponse(res?.[0]?.result || { ok: false, error: 'No web data result.' });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  /* ── On-demand lazy injection / dock of STAR AGENT UI onto a browser tab ── */
  if (msg.action === 'injectChatbot') {
    (async () => {
      try {
        const tid = await dockChatbotToTab(msg.tabId, { focusTab: true });
        sendResponse({ ok: true, tabId: tid });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  if (msg.action === 'undockChatbot') {
    (async () => {
      try {
        if (msg.tabId) {
          dockedTabs.delete(msg.tabId);
          await persistDockedTabs();
        }
        sendResponse({ ok: true });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  /* ── Open STAR AGENT in its own standalone window outside the browser tab ── */
  if (msg.action === 'openChatPopout') {
    (async () => {
      try {
        const url = chrome.runtime.getURL(`chatbot.html?standalone=1&tabId=${msg.tabId || ''}`);
        const win = await chrome.windows.create({
          url,
          type: 'popup',
          width: Math.max(360, Math.min(1000, Number(msg.width) || 500)),
          height: Math.max(480, Math.min(1000, Number(msg.height) || 760)),
          focused: true,
        });
        sendResponse({ ok: true, windowId: win?.id });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  if (msg.action === 'autoFillForm') {
    (async () => {
      try {
        const tid = await resolveTargetTabId(msg.tabId);
        if (!tid) throw new Error('No active http(s) browser tab found.');
        const res = await chrome.scripting.executeScript({
          target: { tabId: tid },
          world: 'MAIN',
          func: pageAutoFillForms,
        });
        const autoRes = res?.[0]?.result || { ok: false, error: 'Auto-fill failed.' };
        if (autoRes?.ok && autoRes.count > 0) {
          emitMascotEvent(tid, {
            event: 'action:verified',
            action: 'fill',
            rect: autoRes.rect || null,
            verified: true,
            label: `Filled ${autoRes.count} fields!`,
          });
        }
        sendResponse(autoRes);
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  if (msg.action === 'openMainInspector') {
    (async () => {
      try {
        const qs = new URLSearchParams();
        if (msg.tabId) qs.set('tabId', String(msg.tabId));
        if (msg.reqId) qs.set('reqId', String(msg.reqId));
        if (msg.module) qs.set('module', String(msg.module));
        const url = chrome.runtime.getURL(`popup.html?${qs.toString()}`);
        await openStandaloneWindow(url);
        sendResponse({ ok: true });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  if (msg.action === 'reloadExtension') {
    sendResponse({ ok: true });
    setTimeout(() => { try { chrome.runtime.reload(); } catch (_) {} }, 120);
    return true;
  }
});

/* ── Docked tab persistence across reloads + global keyboard shortcut ── */
const dockedTabs = new Set();
const persistDockedTabs = async () => {
  try {
    if (chrome.storage?.session) {
      await chrome.storage.session.set({ tdmDockedTabs: [...dockedTabs] });
    }
  } catch (_) {}
};
const restoreDockedTabs = (async () => {
  try {
    if (chrome.storage?.session) {
      const r = await chrome.storage.session.get('tdmDockedTabs');
      if (Array.isArray(r?.tdmDockedTabs)) {
        for (const id of r.tdmDockedTabs) dockedTabs.add(id);
      }
    }
  } catch (_) {}
})();

async function dockChatbotToTab(preferredTabId, opts = {}) {
  await restoreDockedTabs;
  let tid = preferredTabId || null;
  let tabInfo = tid ? await chrome.tabs.get(tid).catch(() => null) : null;
  if (!tabInfo) {
    const active = await chrome.tabs.query({ active: true });
    const activeHttp = active.find((t) => t.url && /^https?:/i.test(t.url));
    if (activeHttp?.id) {
      tid = activeHttp.id;
      tabInfo = activeHttp;
    } else {
      const all = await chrome.tabs.query({});
      const anyHttp = all.find((t) => t.url && /^https?:/i.test(t.url)) || null;
      tid = anyHttp?.id || null;
      tabInfo = anyHttp;
    }
  }
  if (!tid || !tabInfo) throw new Error('No active http(s) browser tab found to dock onto.');
  if (!tabInfo?.url || !/^https?:/i.test(tabInfo.url)) {
    throw new Error(`Cannot dock to restricted URL (${tabInfo?.url || 'unknown'}). Switch to an http/https tab.`);
  }
  await chrome.scripting.executeScript({
    target: { tabId: tid },
    func: (tabIdVal) => {
      window.__tdmInjectedChatbot = true;
      window.__tdmInjectedTabId = tabIdVal;
    },
    args: [tid],
  });
  await chrome.scripting.executeScript({
    target: { tabId: tid },
    files: ['tdm-lib.js', 'ai-operator.js', 'chatbot-widget.js'],
  });
  dockedTabs.add(tid);
  await persistDockedTabs();
  if (opts.focusTab) {
    const tab = await chrome.tabs.update(tid, { active: true }).catch(() => null);
    if (tab?.windowId != null) await chrome.windows.update(tab.windowId, { focused: true }).catch(() => {});
  }
  return tid;
}

chrome.commands?.onCommand?.addListener((command) => {
  if (command === 'toggle-staragent-dock') {
    dockChatbotToTab(null, { focusTab: true }).catch(() => {});
  }
});

/* ── Broadcast tab list changes so Operator Mode stays in sync ── */
const _notifyTabsChanged = () => {
  try { chrome.runtime.sendMessage({ action: 'tdmTabsUpdated' }).catch(() => {}); } catch (_) {}
};
chrome.tabs?.onCreated?.addListener(_notifyTabsChanged);
chrome.tabs?.onRemoved?.addListener((tabId) => {
  if (dockedTabs.delete(tabId)) persistDockedTabs();
  _notifyTabsChanged();
});
chrome.tabs?.onActivated?.addListener((info) => {
  _notifyTabsChanged();
  if (info?.tabId != null) emitMascotEvent(info.tabId, { event: 'action:started', action: 'tab', label: 'Here I am!', decorative: true, speak: false });
});
chrome.tabs?.onUpdated?.addListener((tabId, info) => {
  if (info.status === 'complete' || info.title) _notifyTabsChanged();
  if (info.status === 'complete') {
    emitMascotEvent(tabId, { event: 'action:started', action: 'navigate', label: 'Page ready!', decorative: true, speak: false });
    restoreDockedTabs.then(() => {
      if (dockedTabs.has(tabId)) {
        dockChatbotToTab(tabId, { focusTab: false }).catch(() => {
          dockedTabs.delete(tabId);
          persistDockedTabs();
        });
      }
    });
  }
});

/* ════════════════════════════════════════════════════════════════
   Workflow playback orchestrator
   ════════════════════════════════════════════════════════════════ */
const recordingTabs = new Map();   /* tabId → recorder options (so content.js resumes after navigation) */
const playRuns = new Map();        /* tabId → { cancelled } */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* Send a message to the tab's frames, injecting content.js when the page predates the extension,
   and retrying while the page is mid-navigation. Resolves with the first frame's answer. */
async function sendStepMessage(tabId, message, deadline, navigatedSince = null) {
  let lastErr = '';
  let injected = false;
  while (true) {
    try {
      const mark = navigatedSince ? navigatedSince() : null;
      const r = await chrome.tabs.sendMessage(tabId, message);
      if (r !== undefined) return r;
      /* No answer: either no frame matched yet, or the answering frame unloaded (with several frames Chrome
         resolves undefined instead of rejecting). If the tab started navigating meanwhile, the step ran. */
      if (navigatedSince) {
        await sleep(300);
        let loading = false; try { loading = (await chrome.tabs.get(tabId)).status === 'loading'; } catch (_) {}
        if (navigatedSince() !== mark || loading) return { ok: true, navigating: true, note: 'page navigated during the step' };
      }
      lastErr = 'No frame handled the step' + (message.payload?.step?.frameUrl ? ' (frame not found: ' + message.payload.step.frameUrl + ')' : '');
    } catch (err) {
      lastErr = String(err?.message || err);
      /* The page received the step but unloaded before answering (the step triggered a navigation).
         Re-sending would execute the action again on the new page, so report it as done + navigating. */
      if (/message (port|channel) closed/i.test(lastErr) && message.action === 'playStep') return { ok: true, navigating: true, note: 'page navigated during the step' };
      if (/Receiving end does not exist|Could not establish connection/i.test(lastErr) && !injected) {
        injected = true;
        try { await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ['content.js'] }); }
        catch (e) { lastErr = 'Page is not reachable: ' + String(e?.message || e); if (/chrome:\/\/|Cannot access|extensions gallery|not permitted/i.test(lastErr)) throw new Error(lastErr); }
      }
    }
    if (Date.now() >= deadline) throw new Error(lastErr || 'Tab not reachable');
    await sleep(250);
  }
}
/* Wait for a navigation that has started (or is about to start) to finish loading. */
function waitForNavigation(tabId, { startTimeout = 1500, loadTimeout = 25000, expectStart = false } = {}) {
  return new Promise((resolve) => {
    let started = expectStart; let done = false; let timer = null;
    const finish = (res) => { if (done) return; done = true; clearTimeout(timer); chrome.tabs.onUpdated.removeListener(onUpd); resolve(res); };
    const onUpd = (id, info) => {
      if (id !== tabId) return;
      if (info.status === 'loading' || info.url) { if (!started) { started = true; clearTimeout(timer); timer = setTimeout(() => finish({ navigated: true, loaded: false, timedOut: true }), loadTimeout); } }
      if (info.status === 'complete' && started) finish({ navigated: true, loaded: true });
    };
    chrome.tabs.onUpdated.addListener(onUpd);
    timer = setTimeout(() => finish(started ? { navigated: true, loaded: false, timedOut: true } : { navigated: false }), started ? loadTimeout : startTimeout);
    if (started) chrome.tabs.get(tabId).then((t) => { if (t.status === 'complete') setTimeout(() => chrome.tabs.get(tabId).then((t2) => { if (t2.status === 'complete') finish({ navigated: true, loaded: true }); }).catch(() => finish({ navigated: false })), 300); }).catch(() => finish({ navigated: false }));
  });
}
const samePath = (a, b) => { try { const x = new URL(a); const y = new URL(b); return x.origin === y.origin && x.pathname.replace(/\/$/, '') === y.pathname.replace(/\/$/, ''); } catch (_) { return a === b; } };
async function captureTabImage(tabId) {
  try {
    const tab = await chrome.tabs.get(tabId);
    if (!tab.active) { await chrome.tabs.update(tabId, { active: true }); await sleep(250); }
    return await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: 60 });
  } catch (_) { return null; }
}
async function playRecording(tabId, allSteps, options = {}) {
  if (playRuns.has(tabId)) return { ok: false, error: 'A playback is already running on this tab' };
  const run = { cancelled: false };
  playRuns.set(tabId, run);
  const steps = allSteps.filter((s) => s && s.enabled !== false);
  const opts = { timeoutMs: Math.max(500, Number(options.timeoutMs) || 8000), typing: options.typing || 'natural', highlight: options.highlight !== false, vars: options.vars || {} };
  const results = [];
  let loading = false; let navSeq = 0;
  const trackLoad = (id, info) => { if (id !== tabId) return; if (info.status === 'loading') { loading = true; navSeq++; } if (info.status === 'complete') loading = false; };
  chrome.tabs.onUpdated.addListener(trackLoad);
  const progress = (payload) => { try { chrome.runtime.sendMessage({ action: 'tdmPlayProgress', tabId, ...payload }).catch(() => {}); } catch (_) {} };
  const t00 = Date.now();
  try {
    for (let i = 0; i < steps.length; i++) {
      if (run.cancelled) { results.push({ ok: false, cancelled: true, error: 'Stopped by user', step: steps[i], idx: steps[i].idx ?? i, ms: 0 }); break; }
      const step = steps[i];
      const idx = step.idx ?? i;
      progress({ status: 'running', idx, i, total: steps.length });
      const t0 = Date.now();
      let res;
      try {
        if (loading) await waitForNavigation(tabId, { expectStart: true, loadTimeout: 25000 });
        if (step.type === 'navigate') {
          const tab = await chrome.tabs.get(tabId);
          if (step.implicit && tab.url && samePath(tab.url, step.url)) res = { ok: true, note: 'already on ' + step.url, ms: Date.now() - t0, url: tab.url };
          else if (step.implicit) {
            /* the page was expected to navigate here by itself — give it a moment before forcing it */
            const nav = await waitForNavigation(tabId, { startTimeout: 1200 });
            const t2 = await chrome.tabs.get(tabId);
            if (nav.navigated && t2.url && samePath(t2.url, step.url)) res = { ok: true, note: 'arrived', ms: Date.now() - t0, url: t2.url };
            else { await chrome.tabs.update(tabId, { url: step.url }); const n2 = await waitForNavigation(tabId, { expectStart: true }); res = { ok: n2.loaded !== false, error: n2.loaded === false ? 'Page did not finish loading in time' : undefined, forced: true, ms: Date.now() - t0, url: step.url }; }
          } else {
            await chrome.tabs.update(tabId, { url: step.url });
            const nav = await waitForNavigation(tabId, { expectStart: true });
            res = { ok: nav.loaded !== false, error: nav.loaded === false ? 'Page did not finish loading in time' : undefined, ms: Date.now() - t0, url: step.url };
          }
          await sleep(150);
        } else if (step.type === 'wait') {
          await sleep(Math.min(60000, Number(step.delayMs) || 1000));
          res = { ok: true, ms: Date.now() - t0 };
        } else if (step.type === 'screenshot') {
          const dataUrl = await captureTabImage(tabId);
          res = dataUrl ? { ok: true, screenshot: dataUrl, ms: Date.now() - t0 } : { ok: false, error: 'Screenshot failed (tab must be visible)', ms: Date.now() - t0 };
        } else {
          const deadline = Date.now() + opts.timeoutMs + 25000;
          res = await sendStepMessage(tabId, { action: 'playStep', payload: { step, opts } }, deadline, () => navSeq);
          if (!res) res = { ok: false, error: 'No response from page', ms: Date.now() - t0 };
          if (res.ok && res.navigating) {
            const nav = await waitForNavigation(tabId, { startTimeout: 2500 });
            res.navigated = nav.navigated;
            res.ms = Date.now() - t0; /* include the page load in the step time */
            if (nav.navigated && nav.loaded === false) { res.ok = false; res.error = 'Navigation after this step did not finish loading in time'; }
          }
        }
      } catch (err) {
        res = { ok: false, error: String(err?.message || err), ms: Date.now() - t0 };
      }
      const r = { ...res, step, idx, i, ms: res.ms ?? (Date.now() - t0) };
      if (!r.ok && options.screenshotOnFail && !r.cancelled) r.screenshot = await captureTabImage(tabId);
      results.push(r);
      progress({ status: 'step', idx, i, total: steps.length, result: { ...r, step: undefined } });
      if (options.stopOnFailure !== false && !r.ok) break;
      await sleep(Math.min(10000, Number(step.delayMs) || 0) || 150);
    }
  } finally {
    chrome.tabs.onUpdated.removeListener(trackLoad);
    playRuns.delete(tabId);
  }
  const summary = { ok: true, results, passed: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length, total: steps.length, cancelled: run.cancelled, totalMs: Date.now() - t00 };
  progress({ status: 'done', summary: { ...summary, results: undefined } });
  return summary;
}

chrome.tabs.onRemoved.addListener((tabId) => {
  recordingTabs.delete(tabId);
  const run = playRuns.get(tabId); if (run) run.cancelled = true;
  tabRequestsMap.delete(tabId);
  tabSeq.delete(tabId);
  dirtyIds.delete(tabId);
  if (pendingSaves.has(tabId)) {
    clearTimeout(pendingSaves.get(tabId));
    pendingSaves.delete(tabId);
  }
  idbClearTab(tabId).catch(() => {});
  try {
    chrome.storage.local.get('tdm_auto_tab_ctx_v1', (d) => {
      const map = d?.tdm_auto_tab_ctx_v1;
      if (map && map[String(tabId)]) {
        delete map[String(tabId)];
        chrome.storage.local.set({ tdm_auto_tab_ctx_v1: map }).catch(() => {});
      }
    });
  } catch (_) {}
});

/* ═══════════════════════════════════════════════════════════
   Streaming AI completions over a long-lived port.
   Port name: 'tdm-ai-stream'. Client posts one request message;
   worker replies with {type:'delta',text} … {type:'done',usage} | {type:'error',error}
   ═══════════════════════════════════════════════════════════ */
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'tdm-ai-stream') return;
  const controller = new AbortController();
  let closed = false;
  port.onDisconnect.addListener(() => { closed = true; controller.abort(); });
  port.onMessage.addListener(async (msg) => {
    if (!msg || msg.action !== 'start') return;
    const safePost = (m) => { if (!closed) { try { port.postMessage(m); } catch (_) { closed = true; } } };
    try {
      let { provider = 'gemini', apiKey, model, endpointUrl = '' } = msg;
      if ((provider !== 'ollama' && provider !== 'custom' && (!apiKey || !apiKey.trim())) || ((provider === 'copilot' || provider === 'custom') && !endpointUrl)) {
        const cfg = await new Promise((r) => chrome.storage.local.get('app_ai_config_v3', (d) => r(d.app_ai_config_v3 || null)));
        if (cfg) {
          apiKey = apiKey || cfg.keys?.[provider] || '';
          model = model || cfg.models?.[provider];
          endpointUrl = endpointUrl || cfg.endpoints?.[provider] || '';
        }
      }
      const result = await streamAiCompletion({ provider, apiKey, model, endpointUrl, messages: msg.messages, temperature: msg.temperature }, (text) => safePost({ type: 'delta', text }), controller.signal);
      safePost({ type: 'done', usage: result.usage });
    } catch (err) {
      safePost({ type: 'error', error: String(err?.message || err) });
    }
  });
});

/* Keep the standalone inspector window reference valid across SW restarts */
chrome.windows.onRemoved.addListener((winId) => { if (winId === _standaloneWinId) _standaloneWinId = null; });

