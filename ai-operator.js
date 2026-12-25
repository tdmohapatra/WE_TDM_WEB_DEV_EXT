/* ============================================================
   TDM Inspector — AI Browser Operator (Intent Parser, Chaining,
   Profile Vault & Action-Map Helpers)
   Loaded in popup.html before chatbot-widget.js and testable in Node.
   ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TDM_AI_OP = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const PROFILE_KEY = 'tdm_login_profiles_v1';
  const TAB_CTX_KEY = 'tdm_auto_tab_ctx_v1';

  /**
   * Strip noisy OIDC/query strings from URLs before sending to AI (~90% token savings).
   */
  function compactUrl(rawUrl) {
    const s = String(rawUrl || '').trim();
    if (!s) return '';
    try {
      const u = new URL(s);
      const base = u.origin + u.pathname;
      return base.length > 100 ? base.slice(0, 97) + '…' : base;
    } catch (_) {
      return s.split('?')[0].slice(0, 100);
    }
  }

  /**
   * Split a chained natural-language instruction into sequential sub-commands.
   * Preserves "open <url> and fill ..." as a single combined fill step when appropriate,
   * while splitting "..., then ...", " -> ", or "; " into ordered steps.
   */
  function splitChainedCommands(input) {
    const raw = String(input || '').trim();
    if (!raw) return [];
    // Split on explicit chain delimiters: ", then ", " then ", " -> ", "; ", or " and click/press/close/verify/extract/wait "
    const parts = raw
      .split(/\s*(?:,\s*then\s+|\bthen\b\s+|;\s*|\s+->\s+|\s+and\s+(?=(?:click|press|tap|do|close|dismiss|verify|assert|extract|wait|refresh|reload|go\s+back|go\s+forward|enable|disable|check|uncheck|toggle|open|select|fill|type)\b))\s*/i)
      .map((s) => s.trim())
      .filter(Boolean);
    return parts.length ? parts : [raw];
  }

  /**
   * Normalize fuzzy natural-language dates (e.g. "12 -12-2026", "12 dec 2026 in calender",
   * "10/12/2026") to ISO YYYY-MM-DD for native <input type="date">, or clean calendar phrases.
   */
  function normalizeDateInput(rawVal, isNativeDate = false) {
    let s = String(rawVal ?? '').trim()
      .replace(/\s+(?:in|on|from)\s+(?:the\s+)?(?:cal[ae]nd[ae]r|date\s*picker)\b/gi, '')
      .replace(/\s*([-/.])\s*/g, '$1')
      .trim();
    if (!isNativeDate) return s;

    const months = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12' };
    const iso = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(s);
    if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;

    const dmy = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(s);
    if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;

    const dMonY = /^(\d{1,2})\s+([a-z]{3,9})[,\s]+(\d{4})$/i.exec(s);
    if (dMonY && months[dMonY[2].slice(0, 3).toLowerCase()]) {
      return `${dMonY[3]}-${months[dMonY[2].slice(0, 3).toLowerCase()]}-${dMonY[1].padStart(2, '0')}`;
    }

    const monDY = /^([a-z]{3,9})\s+(\d{1,2})[,\s]+(\d{4})$/i.exec(s);
    if (monDY && months[monDY[1].slice(0, 3).toLowerCase()]) {
      return `${monDY[3]}-${months[monDY[1].slice(0, 3).toLowerCase()]}-${monDY[2].padStart(2, '0')}`;
    }
    return s;
  }

  /**
   * Parse single or multi-field fill commands with optional leading "open <url> and".
   * Supports:
   * - "open https://x.com and fill username and password as a,b"
   * - "fill username with a and password with b and submit"
   * - "type hello in search and submit"
   * - "now change the calander form date from 11-12-2026 to 10-12-2026"
   */
  /**
   * Normalize a user-supplied URL or host:port token into full http(s):// URL.
   * Defaults to http:// for localhost / loopback IPs and https:// for domains.
   */
  function normalizeUrlInput(raw) {
    const s = String(raw || '').trim();
    if (!s) return null;
    if (/^https?:\/\//i.test(s)) return s;
    if (/^(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\d{1,3}(?:\.\d{1,3}){3})(?::\d+)?(?:\/.*)?$/i.test(s)) {
      return `http://${s}`;
    }
    if (/^[a-z0-9.-]+\.[a-z]{2,}(?::\d+)?(?:\/.*)?$/i.test(s)) {
      return `https://${s}`;
    }
    return null;
  }

  const URL_TOKEN_RE = /(?:https?:\/\/[^\s]+|(?:localhost|127\.0\.0\.1|\d{1,3}(?:\.\d{1,3}){3})(?::\d+)?(?:\/[^\s]*)?|[a-z0-9.-]+\.[a-z]{2,}(?::\d+)?(?:\/[^\s]*)?)/i;

  function parseFillCommand(rawMsg) {
    const text = String(rawMsg || '').trim()
      .replace(/^(?:task:\s*|now\s+|please\s+|can\s+you\s+|i\s+wan[t]?\s+to\s+(?:to\s+)?)+/i, '');
    if (!text) return null;
    const openPrefixM = text.match(new RegExp(`^(?:open|run|visit|go\\s+to|load)\\s+(${URL_TOKEN_RE.source})\\s+(?:and|,)\\s+(.+)$`, 'i'));
    let fillBody = (openPrefixM ? openPrefixM[2] : text).trim()
      .replace(/^(?:now|please)\s+/i, '');
    const fillUrl = openPrefixM ? normalizeUrlInput(openPrefixM[1]) : null;

    // Normalize common voice/typing typos for date fields & "from <old> to <new>" syntax
    fillBody = fillBody
      .replace(/^(?:chge|chg|chng)\b/i, 'change')
      .replace(/\bcal[ae]nd[ae]r\b/gi, 'calendar')
      .replace(/\b(?:strat|strt)\b/gi, 'start')
      .replace(/\bfrm\b/gi, 'from')
      .replace(/\bendate\b/gi, 'enddate')
      .replace(/\b(?:startate|stadate)\b/gi, 'startdate')
      .replace(/\b(from|to|start|end)\s+data\b/gi, '$1 date')
      .replace(/\bform\s+(date|data)\b/gi, 'from date')
      .replace(/\bform\s+(\d{1,4}\s*[-/]\s*\d{1,2}\s*[-/]\s*\d{1,4}\s+to\s+)/gi, 'from $1');

    // Support direct dual-date range commands:
    // - "date range is from date 10-12-2026 to date 14-12-2026"
    // - "make the date range from 14-12-2026 to 14-12-2026"
    const dualRangeM = fillBody.match(/^(?:(?:make|set|update|change)\s+)?(?:the\s+)?date\s*range(?:\s+is)?\s+(?:from(?:\s+date)?\s+)?(\S*\d\S*)\s+to(?:\s+date)?\s+(\S*\d\S*)(\s+and\s+(?:submit|apply|enter|search))?$/i);
    if (dualRangeM) {
      return {
        fillUrl,
        pairs: [
          { fq: 'from date', fv: dualRangeM[1].trim() },
          { fq: 'to date', fv: dualRangeM[2].trim() },
        ],
        shouldSubmit: Boolean(dualRangeM[3]),
      };
    }

    // Support verb-less multi-field pairs for common fields:
    // - "start date 14-12-2026 and end date as 14-12-2026"
    const verblessPairM = fillBody.match(/^((?:from|to|start|end)\s*date|fromdate|todate|startdate|enddate|search|email|username)\s+(?:(?:with|to|=|as)\s+)?([^\s,]+)\s+and\s+((?:from|to|start|end)\s*date|fromdate|todate|startdate|enddate|search|email|username)\s+(?:(?:with|to|=|as)\s+)?([^\s,]+)(\s+and\s+(?:submit|apply|enter|search))?$/i);
    if (verblessPairM) {
      return {
        fillUrl,
        pairs: [
          { fq: verblessPairM[1].trim(), fv: verblessPairM[2].trim() },
          { fq: verblessPairM[3].trim(), fv: verblessPairM[4].trim() },
        ],
        shouldSubmit: Boolean(verblessPairM[5]),
      };
    }

    const submitTailRe = /(\s+and\s+(?:submit|enter|send|search|login|sign\s*in))?$/i;
    let shouldSubmit = false;
    let fillMatch = null;
    const rangeM = fillBody.match(/^(?:fill|set|update|change|modify|make)\s+(?:the\s+)?(?:fields?\s+|inputs?\s+)?(.+?)\s+from\s+(\S*\d\S*|"[^"]+"|'[^']+')\s+to\s+(.+?)(\s+and\s+(?:submit|enter|send|search|login|sign\s*in))?$/i);
    if (rangeM) {
      shouldSubmit = Boolean(rangeM[4]);
      fillMatch = [rangeM[0], rangeM[1], rangeM[3], rangeM[4]];
    } else {
      fillMatch =
        fillBody.match(/^(?:fill|set|update|change|modify|make)\s+(?:the\s+)?(?:fields?\s+|inputs?\s+)?(.+?)\s+(?:with|to|=|as)\s+(.+?)(\s+and\s+(?:submit|enter|send|search|login|sign\s*in))?$/i)
        || fillBody.match(/^(?:fill|set|update|change|modify|make)\s+(?:the\s+)?(?:fields?\s+|inputs?\s+)?(.+?)\s+(\d{1,4}[-/]\d{1,2}[-/]\d{1,4}|"[^"]+"|'[^']+')(\s+and\s+(?:submit|enter|send|search|login|sign\s*in))?$/i)
        || fillBody.match(/^(?:type|enter|write|input|select|choose)\s+["']?(.+?)["']?\s+(?:in|into)\s+(?:the\s+)?(?:field\s+|input\s+|box\s+)?(.+?)(\s+and\s+(?:submit|enter|send|search))?$/i);
      if (fillMatch) shouldSubmit = Boolean(fillMatch[3]);
    }
    void submitTailRe;

    if (!fillMatch) return null;
    const isTypeFirst = /^(?:type|enter|write|input|select|choose)\b/i.test(fillBody);
    const pairs = [];
    const multiClauses = !isTypeFirst && !rangeM && /\s+(?:with|to|=|as)\s+.+?\s+and\s+.+?\s+(?:with|to|=|as)\s+/i.test(fillBody);
    if (multiClauses) {
      const cleanBody = fillBody
        .replace(/^(?:fill|set|update|change|modify)\s+/i, '')
        .replace(/\s+and\s+(?:submit|enter|send|search|login|sign\s*in)$/i, '');
      for (const part of cleanBody.split(/\s+and\s+(?=[^,]+?\s+(?:with|to|=|as)\s+)/i)) {
        const pm = part.match(/^(?:the\s+)?(?:fields?\s+|inputs?\s+)?(.+?)\s+(?:with|to|=|as)\s+(.+)$/i);
        if (pm) pairs.push({ fq: pm[1].trim(), fv: pm[2].trim().replace(/^["']|["']$/g, '') });
      }
    } else {
      const rawFieldPart = (isTypeFirst ? fillMatch[2] : fillMatch[1]).trim()
        .replace(/^(?:the|this|that)\s+/i, '')
        .replace(/\b(?:calendar|calender|both)\b/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
      const rawValuePart = (isTypeFirst ? fillMatch[1] : fillMatch[2]).trim()
        .replace(/^["']|["']$/g, '')
        .replace(/\s+(?:in|on)\s+(?:the\s+)?(?:calendar|calender|date\s*picker)\b/gi, '')
        .trim();
      const fieldNames = isTypeFirst
        ? [rawFieldPart]
        : rawFieldPart.split(/\s+(?:and|&)\s+|,\s*/i).map((s) => s.replace(/^(?:the\s+)?(?:field\s+|input\s+)?/i, '').trim()).filter(Boolean);
      const fieldValues = fieldNames.length > 1
        ? rawValuePart.split(/\s*,\s*/).map((s) => s.replace(/^["']|["']$/g, '').trim())
        : [rawValuePart];
      fieldNames.forEach((fq, idx) => pairs.push({ fq, fv: fieldValues[idx] ?? fieldValues[fieldValues.length - 1] ?? '' }));
    }
    if (!pairs.length) return null;
    return { fillUrl, pairs, shouldSubmit };
  }

  /**
   * Parse login-with-profile commands:
   * - "open https://qa-nexus.nivaran.ai/ and login as qa-user"
   * - "login as qa-user" / "use profile qa-user"
   */
  function parseProfileLoginCommand(rawMsg) {
    const text = String(rawMsg || '').trim();
    if (!text) return null;
    const openPrefixM = text.match(new RegExp(`^(?:open|run|visit|go\\s+to|load)\\s+(${URL_TOKEN_RE.source})\\s+(?:and|,)\\s+(.+)$`, 'i'));
    const body = openPrefixM ? openPrefixM[2].trim() : text;
    const url = openPrefixM ? normalizeUrlInput(openPrefixM[1]) : null;
    const m = body.match(/^(?:login|sign\s*in|fill\s+profile|use\s+profile)\s+(?:with\s+|as\s+|using\s+)?([a-z0-9._-]+)(\s+and\s+(?:submit|login|sign\s*in|enter))?$/i);
    if (!m) return null;
    return { url, profileName: m[1].trim(), shouldSubmit: Boolean(m[2]) || /^login|sign\s*in/i.test(body) };
  }

  /**
   * Parse verify commands:
   * - "verify Dashboard"
   * - "verify Welcome appears and no errors"
   */
  function parseVerifyCommand(rawMsg) {
    const text = String(rawMsg || '').trim();
    if (!text) return null;
    const m = text.match(/^(?:verify|assert|check\s+that)\s+(?:that\s+)?["']?(.+?)["']?(\s+(?:appears?|is\s+visible|loaded|exists?))?(\s+and\s+no\s+(?:api\s+|network\s+)?errors?)?$/i);
    if (!m) return null;
    const target = m[1].replace(/\s+and\s+no\s+(?:api\s+|network\s+)?errors?$/i, '').trim();
    const checkErrors = Boolean(m[3]) || /\bno\s+(?:api\s+|network\s+)?errors?\b/i.test(text);
    if (!target) return null;
    return { text: target, checkErrors };
  }

  /**
   * Parse AI structured action suggestion like {"click": 2} or [CLICK:2]
   */
  function parseAiActionSuggestion(aiText, actionMap) {
    const text = String(aiText || '');
    const m = text.match(/\{\s*"click"\s*:\s*(\d+)\s*\}/i) || text.match(/\[CLICK\s*:\s*(\d+)\]/i);
    if (!m || !Array.isArray(actionMap)) return null;
    const idx = Number(m[1]) - 1;
    return actionMap[idx] || null;
  }

  /**
   * Extract one or more Operator JSON actions embedded in an AI response:
   *   {"fill": "From Date", "value": "2026-12-10"}
   *   {"click": 3} | {"clickText": "Apply"} | {"clickSelector": "#apply-btn"}
   * Supports line-by-line objects, JSON arrays [...], and {"steps":[...]} payloads.
   */
  function parseAiActionPlan(aiText, actionMap = []) {
    const text = String(aiText || '');
    const actions = [];
    const collectObj = (obj) => {
      if (!obj || typeof obj !== 'object') return;
      if (Array.isArray(obj)) {
        obj.forEach(collectObj);
        return;
      }
      if (Array.isArray(obj.steps)) {
        obj.steps.forEach(collectObj);
        return;
      }
      const act = String(obj.action || obj.type || '').toLowerCase();
      if (typeof obj.fill === 'string' && obj.value != null) {
        actions.push({ type: 'fill', fieldQuery: obj.fill, value: String(obj.value) });
      } else if (act === 'fill' && (obj.field || obj.fieldQuery || obj.target || obj.selector) && obj.value != null) {
        actions.push({ type: 'fill', fieldQuery: String(obj.field || obj.fieldQuery || obj.target || obj.selector), value: String(obj.value) });
      } else if (obj.click != null && Number.isFinite(Number(obj.click))) {
        const item = Array.isArray(actionMap) ? actionMap[Number(obj.click) - 1] : null;
        if (item) actions.push({ type: 'click', item });
      } else if (typeof obj.clickText === 'string' && obj.clickText.trim()) {
        actions.push({ type: 'clickText', query: obj.clickText.trim() });
      } else if (act === 'click' && (obj.text || obj.label || obj.target)) {
        actions.push({ type: 'clickText', query: String(obj.text || obj.label || obj.target).trim() });
      } else if (typeof obj.clickSelector === 'string' && obj.clickSelector.trim()) {
        actions.push({ type: 'clickSelector', selector: obj.clickSelector.trim() });
      }
    };

    const candidates = text.match(/```(?:json)?\s*([\s\S]*?)```/gi) || [];
    for (const block of candidates) {
      const inner = block.replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim();
      try { collectObj(JSON.parse(inner)); } catch (_) {}
    }
    if (!actions.length) {
      const jsonMatches = text.match(/\{[^{}]+\}/g) || [];
      for (const chunk of jsonMatches) {
        try { collectObj(JSON.parse(chunk)); } catch (_) {}
      }
    }
    return actions;
  }

  function loadProfiles() {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get(PROFILE_KEY, (d) => resolve(Array.isArray(d?.[PROFILE_KEY]) ? d[PROFILE_KEY] : []));
      } catch (_) { resolve([]); }
    });
  }

  async function saveProfile(name, username, password) {
    const list = await loadProfiles();
    const clean = String(name || '').trim();
    if (!clean) return null;
    const idx = list.findIndex((p) => p.name.toLowerCase() === clean.toLowerCase());
    const entry = { name: clean, username: String(username || ''), password: String(password || ''), updatedAt: Date.now() };
    if (idx >= 0) list[idx] = entry;
    else list.unshift(entry);
    await new Promise((resolve) => {
      try { chrome.storage.local.set({ [PROFILE_KEY]: list.slice(0, 30) }, resolve); } catch (_) { resolve(); }
    });
    return entry;
  }

  async function deleteProfile(name) {
    const list = await loadProfiles();
    const next = list.filter((p) => p.name.toLowerCase() !== String(name || '').toLowerCase());
    await new Promise((resolve) => {
      try { chrome.storage.local.set({ [PROFILE_KEY]: next }, resolve); } catch (_) { resolve(); }
    });
    return list.length - next.length;
  }

  async function loadTabContext(tabId) {
    if (!tabId) return { tabId: null, url: '', title: '', trail: [], lastDigest: '', updatedAt: 0 };
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get(TAB_CTX_KEY, (d) => {
          const map = d?.[TAB_CTX_KEY] && typeof d[TAB_CTX_KEY] === 'object' ? d[TAB_CTX_KEY] : {};
          resolve(map[String(tabId)] || { tabId, url: '', title: '', trail: [], lastDigest: '', updatedAt: 0 });
        });
      } catch (_) { resolve({ tabId, url: '', title: '', trail: [], lastDigest: '', updatedAt: 0 }); }
    });
  }

  async function saveTabContext(tabId, patch) {
    if (!tabId) return null;
    const key = String(tabId);
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get(TAB_CTX_KEY, (d) => {
          const map = d?.[TAB_CTX_KEY] && typeof d[TAB_CTX_KEY] === 'object' ? d[TAB_CTX_KEY] : {};
          const prev = map[key] || { tabId, url: '', title: '', trail: [], lastDigest: '', updatedAt: 0 };
          const next = {
            ...prev,
            ...patch,
            url: patch.url ? compactUrl(patch.url) : prev.url,
            trail: Array.isArray(patch.trail) ? patch.trail.slice(-4) : (prev.trail || []).slice(-4),
            lastDigest: patch.lastDigest != null ? String(patch.lastDigest).slice(0, 600) : prev.lastDigest,
            updatedAt: Date.now(),
          };
          map[key] = next;
          // Keep at most 10 recent tabs in storage
          const entries = Object.entries(map).sort((a, b) => (b[1]?.updatedAt || 0) - (a[1]?.updatedAt || 0)).slice(0, 10);
          chrome.storage.local.set({ [TAB_CTX_KEY]: Object.fromEntries(entries) }, () => resolve(next));
        });
      } catch (_) { resolve(null); }
    });
  }

  /**
   * Compute human-readable regression deltas between previous and current audit snapshots.
   */
  function computeAuditDelta(prev, curr) {
    if (!prev || !curr) return [];
    const diffs = [];
    if (typeof prev.loadMs === 'number' && typeof curr.loadMs === 'number') {
      const d = Math.round(curr.loadMs - prev.loadMs);
      if (d !== 0) diffs.push(`Load ${d > 0 ? `+${d}ms slower` : `${d}ms faster`}`);
    }
    if (typeof prev.a11yCount === 'number' && typeof curr.a11yCount === 'number') {
      const d = curr.a11yCount - prev.a11yCount;
      if (d !== 0) diffs.push(`A11y ${d > 0 ? `+${d} new` : `${d} resolved`}`);
    }
    if (typeof prev.secCount === 'number' && typeof curr.secCount === 'number') {
      const d = curr.secCount - prev.secCount;
      if (d !== 0) diffs.push(`Security ${d > 0 ? `+${d} new` : `${d} resolved`}`);
    }
    if (typeof prev.errCount === 'number' && typeof curr.errCount === 'number') {
      const d = curr.errCount - prev.errCount;
      if (d !== 0) diffs.push(`Errors ${d > 0 ? `+${d} new` : `${d} fixed`}`);
    }
    return diffs;
  }

  /**
   * Infer a clean JSON Schema from a sample API payload for instant contract generation.
   */
  function inferJsonSchema(sample, depth = 0) {
    if (sample === null) return { type: 'null' };
    if (Array.isArray(sample)) {
      return {
        type: 'array',
        items: sample.length && depth < 4 ? inferJsonSchema(sample[0], depth + 1) : {},
      };
    }
    if (typeof sample === 'object') {
      const props = {};
      for (const [k, v] of Object.entries(sample).slice(0, 30)) {
        props[k] = depth < 4 ? inferJsonSchema(v, depth + 1) : { type: typeof v };
      }
      return { type: 'object', required: Object.keys(props), properties: props };
    }
    if (typeof sample === 'number') return { type: Number.isInteger(sample) ? 'integer' : 'number' };
    return { type: typeof sample };
  }

  /**
   * Render Markdown and JUnit XML QA reports for a combined QA pipeline run.
   */
  function buildQaMarkdownReport(qa) {
    const status = qa?.passedAll ? 'PASS' : 'FAIL';
    const lines = [
      `# STARAGENT QA Report — ${status}`,
      `- **URL:** ${qa?.url || '—'}`,
      `- **Title:** ${qa?.title || '—'}`,
      `- **Timestamp:** ${new Date().toISOString()}`,
      '',
      '## Assertions',
      ...(qa?.assertions || []).map((a) => `- ${a.passed ? '✅ PASS' : '❌ FAIL'} **${a.name}**: ${a.detail}`),
    ];
    return lines.join('\n');
  }

  function buildQaJunitXml(qa) {
    const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const tests = qa?.assertions || [];
    const fails = tests.filter((a) => !a.passed).length;
    const cases = tests
      .map((a) => `  <testcase classname="STARAGENT.QA" name="${esc(a.name)}">${a.passed ? '' : `<failure message="${esc(a.detail)}"/>`}</testcase>`)
      .join('\n');
    return `<?xml version="1.0" encoding="UTF-8"?>\n<testsuite name="${esc(qa?.url || 'STARAGENT')}" tests="${tests.length}" failures="${fails}">\n${cases}\n</testsuite>`;
  }

  const AUDIT_BASE_KEY = 'tdm_audit_baselines_v1';
  function compareAndSaveAuditBaseline(rawUrl, snap) {
    const key = compactUrl(rawUrl) || 'active';
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get(AUDIT_BASE_KEY, (d) => {
          const map = d?.[AUDIT_BASE_KEY] && typeof d[AUDIT_BASE_KEY] === 'object' ? d[AUDIT_BASE_KEY] : {};
          const prev = map[key] || null;
          const deltas = computeAuditDelta(prev, snap);
          map[key] = { ...snap, updatedAt: Date.now() };
          const entries = Object.entries(map).sort((a, b) => (b[1]?.updatedAt || 0) - (a[1]?.updatedAt || 0)).slice(0, 25);
          chrome.storage.local.set({ [AUDIT_BASE_KEY]: Object.fromEntries(entries) }, () => resolve({ prev, deltas }));
        });
      } catch (_) {
        resolve({ prev: null, deltas: [] });
      }
    });
  }

  /**
   * Score SpeechRecognition alternatives (maxAlternatives > 1) using recognition confidence
   * plus mild preference for known browser/QA operator vocabulary and numeric dates.
   */
  function pickBestVoiceTranscript(alternatives) {
    const list = Array.isArray(alternatives) ? alternatives : [];
    if (!list.length) return '';
    const domainRe = /\b(click|fill|set|change|update|date|from|to|start|end|apply|search|audit|qa|crawl|tables?|buttons?|links?|images?|dropdowns?|checkboxes|storage|screenshot|refresh|localhost|mobile|offline|online)\b|\d{1,4}[-/]\d{1,2}/gi;
    let bestText = String(list[0]?.transcript || '');
    let bestScore = -1;
    for (const alt of list) {
      const txt = String(alt?.transcript || '').trim();
      if (!txt) continue;
      const conf = typeof alt?.confidence === 'number' && Number.isFinite(alt.confidence) ? alt.confidence : 0.7;
      const hits = (txt.match(domainRe) || []).length;
      const score = conf + Math.min(0.35, hits * 0.08);
      if (score > bestScore) {
        bestScore = score;
        bestText = txt;
      }
    }
    return bestText;
  }

  /**
   * Clean spoken Speech-to-Text phrases (e.g. "slash qa", "local host 7002",
   * "10 dash 12 dash 2026", "example dot com") into crisp executable commands.
   */
  function normalizeVoiceCommand(rawText) {
    let s = String(rawText || '').trim();
    if (!s) return '';
    s = s
      .replace(/^slash\s+(qa|clear|upload|replay|record|stop|save|profiles?|search|audit|gold|weather|crypto|fx|cve|wiki)\b/i, '/$1')
      .replace(/\blocal\s+host(?:\s+colon|\s*:|\s+port)?\s*(\d{2,5})\b/gi, 'localhost:$1')
      .replace(/\blocalhost\s+(?:colon\s+|port\s+)?(\d{2,5})\b/gi, 'localhost:$1')
      .replace(/(\d{1,4})\s+(?:dash|hyphen|minus)\s+(\d{1,2})\s+(?:dash|hyphen|minus)\s+(\d{2,4})/gi, '$1-$2-$3')
      .replace(/(\d{1,2})\s+(?:slash|by)\s+(\d{1,2})\s+(?:slash|by)\s+(\d{2,4})/gi, '$1/$2/$3')
      .replace(/\b([a-z0-9-]+)\s+dot\s+(com|org|net|ai|io|dev|app|in|co|gov|edu)\b/gi, '$1.$2')
      .replace(/\bcal[ae]nd[ae]r\b/gi, 'calendar')
      .replace(/\b(from|to|start|end)\s+data\b/gi, '$1 date')
      .replace(/\s+/g, ' ')
      .trim();
    return s;
  }

  /**
   * Evaluate a JSONPath subset ($, .key, ['key'], [n], [*], [a:b], [a,b], ..key) against parsed JSON.
   * @param {any} obj
   * @param {string} path
   * @returns {any[]}
   */
  function evalJsonPath(obj, path) {
    if (obj == null) return [];
    let p = String(path || '$').trim();
    if (!p || p === '$') return [obj];
    if (p[0] === '$') p = p.slice(1);
    const tokens = [];
    let i = 0;
    while (i < p.length) {
      const c = p[i];
      if (c === '.') {
        if (p[i + 1] === '.') {
          i += 2;
          let name = '';
          while (i < p.length && /[^.[]/.test(p[i])) name += p[i++];
          tokens.push({ type: 'descend', name: name === '*' ? null : name });
        } else {
          i++;
          let name = '';
          while (i < p.length && /[^.[]/.test(p[i])) name += p[i++];
          tokens.push({ type: name === '*' ? 'wild' : 'key', name });
        }
      } else if (c === '[') {
        const end = p.indexOf(']', i);
        if (end < 0) throw new Error('Unterminated [ in JSONPath');
        const inner = p.slice(i + 1, end).trim();
        i = end + 1;
        if (inner === '*') tokens.push({ type: 'wild' });
        else if (/^-?\d+$/.test(inner)) tokens.push({ type: 'index', index: parseInt(inner, 10) });
        else if (/^-?\d*:-?\d*$/.test(inner)) {
          const [a, b] = inner.split(':');
          tokens.push({ type: 'slice', start: a === '' ? 0 : parseInt(a, 10), end: b === '' ? undefined : parseInt(b, 10) });
        } else if (inner.includes(',')) {
          tokens.push({ type: 'union', names: inner.split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, '')) });
        } else tokens.push({ type: 'key', name: inner.replace(/^['"]|['"]$/g, '') });
      } else {
        i++;
      }
    }
    let current = [obj];
    for (const t of tokens) {
      const next = [];
      for (const node of current) {
        if (node == null) continue;
        if (t.type === 'key') {
          if (Array.isArray(node) && /^-?\d+$/.test(t.name)) {
            const idx = parseInt(t.name, 10);
            const v = node[idx < 0 ? node.length + idx : idx];
            if (v !== undefined) next.push(v);
          } else if (typeof node === 'object' && t.name in node) {
            next.push(node[t.name]);
          }
        } else if (t.type === 'index') {
          if (Array.isArray(node)) {
            const v = node[t.index < 0 ? node.length + t.index : t.index];
            if (v !== undefined) next.push(v);
          }
        } else if (t.type === 'slice') {
          if (Array.isArray(node)) next.push(...node.slice(t.start, t.end));
        } else if (t.type === 'wild') {
          if (Array.isArray(node)) next.push(...node);
          else if (typeof node === 'object') next.push(...Object.values(node));
        } else if (t.type === 'union') {
          for (const n of t.names) {
            if (typeof node === 'object' && n in node) next.push(node[n]);
          }
        } else if (t.type === 'descend') {
          const walk = (n) => {
            if (n == null || typeof n !== 'object') return;
            if (t.name == null) {
              if (Array.isArray(n)) next.push(...n);
              else next.push(...Object.values(n));
            } else if (!Array.isArray(n) && t.name in n) {
              next.push(n[t.name]);
            }
            for (const v of Array.isArray(n) ? n : Object.values(n)) walk(v);
          };
          walk(node);
        }
      }
      current = next;
    }
    return current;
  }

  /**
   * Parse natural-language API, traffic, payload, response, JSONPath, or rerun commands.
   * @param {string} rawMsg
   */
  function parseTrafficQueryCommand(rawMsg) {
    const s = String(rawMsg || '').trim();
    if (!s) return null;

    // 1. JSONPath query against captured API response: "query json $.items[*].id from /users" or "get json $.data"
    const jpM = s.match(/^(?:query|filter|extract|get|show)\s+(?:the\s+)?(?:response\s+)?json(?:path)?\s+(\$[^\s]+)(?:\s+(?:from|for|of|in|on)\s+(?:the\s+)?(?:api\s+|endpoint\s+|request\s+)?(.+?))?$/i);
    if (jpM) {
      const target = (jpM[2] || '').replace(/\s+(?:api|endpoint|request)$/i, '').trim();
      const methodM = target.match(/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b\s*(.*)$/i);
      return {
        action: 'jsonpath',
        jsonPath: jpM[1].trim(),
        method: methodM ? methodM[1].toUpperCase() : '',
        keyword: methodM ? methodM[2].trim() : (/^(?:last|latest)$/i.test(target) ? '' : target),
        onlyErr: false,
        onlyWs: false,
        onlyGql: false,
        statusFilter: '',
      };
    }

    // 2. Natural-language API rerun/replay: "rerun last POST api", "replay /audit-logs api", "rerun patient registration request"
    const rerunM = s.match(/^(?:re-?run|replay|execute|call|trigger)\s+(?:the\s+)?(?:(last|latest)\s+)?(?:(GET|POST|PUT|PATCH|DELETE)\s+)?(.+?)(?:\s+(?:api|request|endpoint|call))?$/i);
    if (rerunM && /\b(?:api|request|endpoint|call|last|latest)\b|\/[a-z0-9_-]/i.test(s)) {
      const rawTarget = (rerunM[3] || '').replace(/\b(?:api|request|endpoint|call)\b/gi, '').trim();
      return {
        action: 'rerun',
        method: rerunM[2] ? rerunM[2].toUpperCase() : '',
        keyword: /^(?:last|latest|it|that|this)$/i.test(rawTarget) ? '' : rawTarget,
        onlyErr: false,
        onlyWs: false,
        onlyGql: false,
        statusFilter: '',
        jsonPath: '',
      };
    }

    // 3. Payload / Response detail query: "show payload and response of patient-registration api", "get response json of /users"
    const detailM = s.match(/^(?:show|get|view|inspect|extract)\s+(?:the\s+)?(?:request\s+)?(payload|body|headers?|response(?:\s+json)?|json(?:\s+response)?|payload\s+and\s+response|details)\s+(?:of|for|from)\s+(?:the\s+)?(?:(GET|POST|PUT|PATCH|DELETE)\s+)?(.+?)(?:\s+(?:api|request|endpoint|call))?$/i);
    if (detailM) {
      const noun = detailM[1].toLowerCase();
      const rawTarget = detailM[3].trim();
      const hasApiCue = /\b(?:api|request|endpoint|call|last|latest)\b|\/[a-z0-9_-]/i.test(s) || Boolean(detailM[2]);
      if (noun === 'details' && !hasApiCue) return null;
      if (/\b(?:div|section|card|panel|box|container|form|table|area)\s*$/i.test(rawTarget) && !hasApiCue) return null;
      const kw = rawTarget.replace(/\b(?:api|request|endpoint|call)\b/gi, '').trim();
      return {
        action: 'detail',
        method: detailM[2] ? detailM[2].toUpperCase() : '',
        keyword: /^(?:last|latest)$/i.test(kw) ? '' : kw,
        onlyErr: false,
        onlyWs: false,
        onlyGql: false,
        statusFilter: '',
        jsonPath: '',
      };
    }

    // 4. Filtered list query: "see traffic", "show POST apis for patient", "list 500 failed requests", "show graphql apis"
    const listM = s.match(/^(?:see|show|list|get|view|filter|find)\s+(?:all\s+)?(?:the\s+)?(?:related\s+|network\s+|captured\s+)?(?:(GET|POST|PUT|PATCH|DELETE)\s+)?((?:(?:failed|error|errors|[1-5]\d\d|[245]xx)\s+){0,2})(?:(websockets?|ws|graphql|gql)\s+)?(?:traffic|apis?|requests?|endpoints?|calls?|websockets?|ws)(?:\s+(?:with|for|by|matching|containing|on|status)\s+(.+?))?(?:\s+(?:list|captured|on\s+this\s+page))?$/i);
    if (listM) {
      let kw = (listM[4] || '').trim();
      const modTokens = (listM[2] || '').trim().toLowerCase();
      let statusFilter = (modTokens.match(/\b([1-5]\d\d|[245]xx)\b/)?.[1] || (modTokens.match(/\b(failed|error|errors)\b/)?.[1] || '')).toLowerCase();
      if (/^status\s+([1-5]\d\d|[245]xx)$/i.test(s) && !statusFilter) {
        statusFilter = s.match(/status\s+([1-5]\d\d|[245]xx)/i)[1].toLowerCase();
        kw = kw.replace(/^status\s+[1-5]\d\d|[245]xx\b/i, '').trim();
      }
      return {
        action: 'list',
        method: listM[1] ? listM[1].toUpperCase() : '',
        statusFilter,
        onlyErr: /\b(fail|failed|error|errors)\b/i.test(modTokens) || /\b(fail|failed|error|errors)\b/i.test(s),
        onlyWs: Boolean(listM[3] && /ws|websocket/i.test(listM[3])) || /\b(websockets?|ws)\b/i.test(s),
        onlyGql: Boolean(listM[3] && /graphql|gql/i.test(listM[3])) || /\b(graphql|gql)\b/i.test(s),
        keyword: kw.replace(/\b(?:list|captured|on\s+this\s+page)\b$/i, '').trim(),
        jsonPath: '',
      };
    }
    return null;
  }

  /**
   * Filter captured requests by parsed natural-language or toolbar criteria.
   * @param {Array<any>} requests
   * @param {{ method?: string, statusFilter?: string, onlyErr?: boolean, onlyWs?: boolean, onlyGql?: boolean, keyword?: string }} criteria
   */
  function filterRequestsByCriteria(requests, criteria = {}) {
    const list = Array.isArray(requests) ? requests : [];
    const wantMethod = String(criteria.method || '').toUpperCase();
    const wantStatus = String(criteria.statusFilter || '').toLowerCase();
    const kw = String(criteria.keyword || '').trim().toLowerCase();

    return list.filter((r) => {
      if (!r) return false;
      const isApi = r.type === 'fetch' || r.type === 'xhr' || r.type === 'websocket' || r.type === 'sse';
      if (!isApi) return false;
      if (criteria.onlyWs && r.type !== 'websocket' && r.type !== 'sse') return false;
      if (criteria.onlyErr && !(Number(r.statusCode) >= 400 || r.statusCode === 0 || !!r.error)) return false;
      if (wantMethod && String(r.method || '').toUpperCase() !== wantMethod) return false;
      if (wantStatus && !/^(fail|failed|error|errors)$/.test(wantStatus)) {
        const sc = Number(r.statusCode || 0);
        if (/^[1-5]xx$/.test(wantStatus)) {
          const base = Number(wantStatus[0]) * 100;
          if (sc < base || sc >= base + 100) return false;
        } else if (/^\d{3}$/.test(wantStatus)) {
          if (sc !== Number(wantStatus)) return false;
        }
      }
      if (criteria.onlyGql) {
        const bodyStr = typeof r.requestBody === 'string' ? r.requestBody : JSON.stringify(r.requestBody || '');
        if (!/graphql/i.test(r.url || '') && !/"query"\s*:/.test(bodyStr)) return false;
      }
      if (kw) {
        const hay = `${r.method || ''} ${r.url || ''} ${typeof r.requestBody === 'string' ? r.requestBody : JSON.stringify(r.requestBody || '')} ${typeof r.responseBody === 'string' ? r.responseBody : JSON.stringify(r.responseBody || '')}`.toLowerCase();
        const terms = kw.split(/\s+/).filter(Boolean);
        if (!terms.every((t) => hay.includes(t))) return false;
      }
      return true;
    });
  }

  /**
   * Parse natural-language table filtering commands:
   * e.g. "filter table where status is COMPLETED", "filter rows where hospital contains Upstate"
   * @param {string} rawMsg
   */
  function parseTableFilterCommand(rawMsg) {
    const s = String(rawMsg || '').trim();
    const m = s.match(/^(?:filter|show|search|get)\s+(?:the\s+)?(?:extracted\s+|page\s+)?(?:tables?|rows?|grid)\s+(?:where|with|matching)\s+(.+?)\s+(?:(is|equals|=|contains|includes|!=|not)\s+)?(.+?)(?:\s+(?:as|export|in)\s+(json|csv))?$/i);
    if (!m) return null;
    const rawCol = m[1].trim().replace(/^["']|["']$/g, '');
    const rawOp = (m[2] || 'contains').toLowerCase();
    const val = m[3].trim().replace(/^["']|["']$/g, '');
    const op = /^(?:is|equals|=)$/.test(rawOp) ? 'equals' : /^(?:!=|not)$/.test(rawOp) ? 'not' : 'contains';
    return { colHint: rawCol, op, value: val, format: (m[4] || 'table').toLowerCase() };
  }

  /**
   * Filter extracted table structures { kind, rows: string[][] } using a column hint + condition.
   * @param {Array<{ kind?: string, rows: string[][] }>} tables
   * @param {{ colHint?: string, op?: string, value: string }} rule
   */
  function filterTableRows(tables, rule) {
    const valLc = String(rule?.value || '').trim().toLowerCase();
    const colHint = String(rule?.colHint || '').trim().toLowerCase();
    const op = rule?.op || 'contains';
    if (!Array.isArray(tables) || !valLc) return [];

    const out = [];
    for (const tb of tables) {
      const rows = Array.isArray(tb?.rows) ? tb.rows : [];
      if (rows.length < 2) continue;
      const headers = rows[0].map((h) => String(h || '').trim());
      let colIdx = -1;
      if (colHint && colHint !== 'any' && colHint !== 'row') {
        colIdx = headers.findIndex((h) => h.toLowerCase() === colHint);
        if (colIdx < 0) colIdx = headers.findIndex((h) => h.toLowerCase().includes(colHint));
      }
      const matchedRows = rows.slice(1).filter((r) => {
        const cellTexts = colIdx >= 0 ? [String(r[colIdx] ?? '')] : r.map((c) => String(c ?? ''));
        const rowHit = cellTexts.some((txt) => {
          const t = txt.trim().toLowerCase();
          if (op === 'equals') return t === valLc;
          if (op === 'not') return t !== valLc && !t.includes(valLc);
          return t.includes(valLc);
        });
        return rowHit;
      });
      if (matchedRows.length) {
        out.push({ kind: tb.kind || 'table', rows: [rows[0], ...matchedRows] });
      }
    }
    return out;
  }

  /**
   * Parse deep element inspection or exposed page-data commands.
   * @param {string} rawMsg
   */
  function parseInspectElementCommand(rawMsg) {
    const s = String(rawMsg || '').trim();
    if (/^(?:extract|get|show|dump|inspect)\s+(?:all\s+)?(?:the\s+)?(?:exposed\s+)?(?:page\s+json|json-?ld|__?next_?data__?|embedded\s+json|meta(?:data)?|exposed\s+data|page\s+scripts?|structured\s+data)(?:\s+and\s+(?:meta|json-?ld|scripts?))?$/i.test(s)) {
      return { mode: 'web-data', query: s };
    }
    const elM = s.match(/^(?:deep\s+inspect|inspect\s+element|get\s+element\s+details(?:\s+(?:of|for))?|element\s+details(?:\s+(?:of|for))?|attributes?\s+(?:of|for)|styles?\s+(?:of|for))\s+(.+)$/i);
    if (elM) {
      return { mode: 'element', query: elM[1].trim().replace(/^["']|["']$/g, '') };
    }
    const findTxtM = s.match(/^(?:check\s+for|find|search|locate)\s+(?:the\s+)?(?:elements?\s+(?:with|containing|for|matching)\s+)?(?:text\s+)?["']?(.+?)["']?(?:\s+text)?(?:\s+and\s+(?:find|get|show|locate)(?:\s+(?:the|its))?\s+elements?)?(\s+and\s+(?:click|open|expand|reveal))?$/i);
    if (findTxtM && /\b(?:element|text)\b/i.test(s) && !/\b(?:traffic|apis?|requests?|tables?|images?|links?|buttons?|dropdowns?|checkboxes?|textboxes?|contacts?|emails?|errors?|storage)\b/i.test(findTxtM[1])) {
      const q = findTxtM[1].replace(/\b(?:the\s+)?(?:text|element)\b/gi, '').trim();
      if (q) {
        return { mode: 'find-text', query: q, autoClick: Boolean(findTxtM[2]) };
      }
    }
    return null;
  }

  /**
   * Clamp voice auto-send pause duration (0.1s to 2.0s) and return delay in ms.
   * @param {number | string} rawSec
   * @param {boolean} [isInterim]
   * @returns {{ seconds: number, delayMs: number }}
   */
  function resolveVoicePauseMs(rawSec, isInterim = false) {
    const num = Number(rawSec);
    const clamped = Number.isFinite(num) ? Math.min(2.0, Math.max(0.1, Math.round(num * 10) / 10)) : 0.7;
    const baseMs = Math.round(clamped * 1000);
    const delayMs = isInterim ? Math.min(2000, Math.max(200, Math.round(baseMs * 1.35))) : baseMs;
    return { seconds: clamped, delayMs };
  }

  const BUILTIN_PLAYBOOKS = [
    { id: 'pb_audit', name: 'Full Accessibility & Broken Images Audit', commands: ['audit page', 'check broken images'] },
    { id: 'pb_smoke', name: 'Smoke Test Forms & Submit', commands: ['fill all fields with sample data', 'click submit'] },
  ];

  function createPlaybookStore(storageObj) {
    const KEY = 'tdm_star_playbooks';
    const read = () => {
      try {
        const raw = storageObj?.getItem ? storageObj.getItem(KEY) : null;
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
      } catch (_) { return []; }
    };
    const write = (list) => {
      try { if (storageObj?.setItem) storageObj.setItem(KEY, JSON.stringify(list)); } catch (_) {}
    };
    return {
      list: () => [...BUILTIN_PLAYBOOKS, ...read()],
      save: (name, commands) => {
        const list = read();
        const item = { id: 'pb_' + Date.now().toString(36), name: String(name || 'Untitled'), commands: Array.isArray(commands) ? commands : [String(commands || '')] };
        list.push(item);
        write(list);
        return item;
      },
      remove: (id) => {
        const next = read().filter((p) => p.id !== id);
        write(next);
        return next;
      },
    };
  }

  return {
    PROFILE_KEY,
    TAB_CTX_KEY,
    compactUrl,
    normalizeUrlInput,
    normalizeDateInput,
    splitChainedCommands,
    parseFillCommand,
    parseProfileLoginCommand,
    parseVerifyCommand,
    parseAiActionSuggestion,
    parseAiActionPlan,
    computeAuditDelta,
    inferJsonSchema,
    buildQaMarkdownReport,
    buildQaJunitXml,
    compareAndSaveAuditBaseline,
    pickBestVoiceTranscript,
    normalizeVoiceCommand,
    resolveVoicePauseMs,
    evalJsonPath,
    parseTrafficQueryCommand,
    filterRequestsByCriteria,
    parseTableFilterCommand,
    filterTableRows,
    parseInspectElementCommand,
    loadProfiles,
    saveProfile,
    deleteProfile,
    loadTabContext,
    saveTabContext,
    BUILTIN_PLAYBOOKS,
    createPlaybookStore,
  };
});
