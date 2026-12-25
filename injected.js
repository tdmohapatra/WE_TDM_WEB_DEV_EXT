(() => {
  // src/injected.js
  (function() {
    if (window.__API_INSPECTOR__) return;
    window.__API_INSPECTOR__ = true;
    let _globalReqSeq = 0;
    function nextReqId(prefix = "req") {
      return prefix + "_" + Date.now().toString(36) + "_" + ++_globalReqSeq + "_" + Math.random().toString(36).slice(2, 6);
    }
    const CFG = window.__API_CAPTURE_CFG__ = Object.assign({
      maxBodyBytes: 32e3,
      captureInitiator: true,
      captureDomEvents: true,
      captureErrors: true
    }, window.__API_CAPTURE_CFG__ || {});
    const maxBody = () => Math.max(1e3, parseInt(CFG.maxBodyBytes, 10) || 32e3);
    if (!window.__API_MOCK_RULES__) window.__API_MOCK_RULES__ = [];
    if (!window.__API_HEADER_RULES__) window.__API_HEADER_RULES__ = [];
    const mockHits = {};
    let _rulePort = null;
    function compileRules(rules) {
      if (!Array.isArray(rules)) return [];
      return rules.map((r) => {
        if (r && r.matchType === "regex" && r.pattern) {
          try {
            return { ...r, _re: new RegExp(r.pattern, "i") };
          } catch (_) {
          }
        }
        return r;
      });
    }
    function applyRuleMessage(data) {
      if (!data) return;
      if (data.__apiMockRules) window.__API_MOCK_RULES__ = compileRules(data.mocks);
      if (data.__apiHeaderRules) window.__API_HEADER_RULES__ = compileRules(data.headerRules);
      if (data.__apiCaptureCfg && data.cfg) Object.assign(CFG, data.cfg);
    }
    function onInitRulePort(e) {
      if (e.source !== window || _rulePort) return;
      if (e.data?.__tdmRulePort && e.ports?.[0]) {
        _rulePort = e.ports[0];
        window.removeEventListener("message", onInitRulePort);
        _rulePort.onmessage = (ev) => applyRuleMessage(ev.data);
      }
    }
    window.addEventListener("message", onInitRulePort);
    function normalizeUrlForMatch(url) {
      try {
        const u = new URL(url);
        return u.origin + u.pathname;
      } catch (_) {
        return url;
      }
    }
    function urlMatches(rule, url, norm) {
      const n = norm !== void 0 ? norm : normalizeUrlForMatch(url);
      const matchType = rule.matchType || "contains";
      if (matchType === "exact") return rule.pattern === n || rule.pattern === url;
      if (matchType === "regex") {
        if (rule._re) return rule._re.test(url);
        try {
          return new RegExp(rule.pattern, "i").test(url);
        } catch (_) {
          return url.includes(rule.pattern);
        }
      }
      return url.includes(rule.pattern) || n.includes(rule.pattern);
    }
    function applyHeaderRules(url, method = "GET", headers = {}) {
      const rules = window.__API_HEADER_RULES__;
      if (!rules || !rules.length) return headers;
      const reqMethod = String(method).toUpperCase();
      const norm = normalizeUrlForMatch(url);
      const result = { ...headers };
      for (const r of rules) {
        if (!r.enabled) continue;
        if (r.method && r.method !== "ALL" && r.method !== reqMethod) continue;
        if (!urlMatches(r, url, norm)) continue;
        if (!r.headerName) continue;
        if (r.action === "remove") {
          const targetKey = Object.keys(result).find((k) => k.toLowerCase() === r.headerName.toLowerCase());
          if (targetKey) delete result[targetKey];
        } else {
          const targetKey = Object.keys(result).find((k) => k.toLowerCase() === r.headerName.toLowerCase()) || r.headerName;
          result[targetKey] = r.headerValue || "";
        }
      }
      return result;
    }
    function mockConditionsPass(m, headers, body) {
      if (m.headerMatch) {
        const i = m.headerMatch.indexOf(":");
        const name = (i > 0 ? m.headerMatch.slice(0, i) : m.headerMatch).trim().toLowerCase();
        const want = i > 0 ? m.headerMatch.slice(i + 1).trim().toLowerCase() : "";
        const key = Object.keys(headers || {}).find((k) => k.toLowerCase() === name);
        if (!key) return false;
        if (want && !String(headers[key]).toLowerCase().includes(want)) return false;
      }
      if (m.bodyContains) {
        const text = body == null ? "" : typeof body === "string" ? body : (() => {
          try {
            return JSON.stringify(body);
          } catch (_) {
            return String(body);
          }
        })();
        if (!text.includes(m.bodyContains)) return false;
      }
      return true;
    }
    function findMock(url, method = "GET", headers = {}, body = null) {
      const rules = window.__API_MOCK_RULES__;
      if (!rules.length) return null;
      const reqMethod = String(method).toUpperCase();
      const norm = normalizeUrlForMatch(url);
      return rules.find((m) => {
        if (!m.enabled) return false;
        if (m.method && m.method !== "ALL" && m.method !== reqMethod) return false;
        if (!urlMatches(m, url, norm)) return false;
        return mockConditionsPass(m, headers, body);
      }) || null;
    }
    function resolveMock(mock) {
      const key = String(mock.id);
      const hit = mockHits[key] = (mockHits[key] || 0) + 1;
      let variant = mock;
      if (Array.isArray(mock.sequence) && mock.sequence.length) {
        const idx = mock.loopSequence === false ? Math.min(hit - 1, mock.sequence.length - 1) : (hit - 1) % mock.sequence.length;
        variant = { ...mock, ...mock.sequence[idx] };
      }
      return {
        mode: variant.mode || "response",
        status: parseInt(variant.status, 10) || 200,
        statusText: variant.statusText || "OK",
        body: variant.body || "",
        headers: variant.headers || { "content-type": "application/json" },
        delay: Math.max(0, parseInt(variant.delayMs, 10) || 0),
        hit,
        id: mock.id
      };
    }
    const _postOrigin = (() => {
      try {
        return window.location.origin || "*";
      } catch (_) {
        return "*";
      }
    })();
    const post = (payload) => {
      try {
        window.postMessage({ __apiInspector: true, payload }, _postOrigin);
      } catch (_) {
      }
    };
    const truncate = (s, n) => {
      const lim = n || maxBody();
      return typeof s === "string" && s.length > lim ? s.slice(0, lim) + `
\u2026 [${s.length - lim} chars truncated]` : s;
    };
    const tryJson = (text) => {
      if (typeof text !== "string") return text;
      const t = text.trim();
      if (!t) return "";
      if (t[0] === "{" && t.endsWith("}") || t[0] === "[" && t.endsWith("]")) {
        try {
          return JSON.parse(t);
        } catch (_) {
        }
      }
      return truncate(text);
    };
    const serializeBody = (body) => {
      if (body == null) return null;
      if (typeof body === "string") return truncate(body, Math.min(maxBody(), 2e4));
      if (body instanceof FormData) {
        const o = {};
        for (const [k, v] of body.entries()) o[k] = v instanceof File ? `[File: ${v.name}]` : v;
        return o;
      }
      if (body instanceof URLSearchParams) return Object.fromEntries(body.entries());
      if (body instanceof Blob) return `[Blob: ${body.type || "binary"}, ${body.size}B]`;
      if (body instanceof ArrayBuffer) return `[ArrayBuffer: ${body.byteLength}B]`;
      try {
        return JSON.parse(JSON.stringify(body));
      } catch (_) {
        return String(body);
      }
    };
    const headersToObject = (h) => {
      if (!h) return {};
      if (h instanceof Headers) {
        const o = {};
        h.forEach((v, k) => o[k] = v);
        return o;
      }
      if (Array.isArray(h)) return Object.fromEntries(h);
      return { ...h };
    };
    function captureInitiator() {
      if (!CFG.captureInitiator) return null;
      try {
        const stack = String(new Error().stack || "");
        const frames = stack.split("\n").slice(1).map((l) => l.trim()).filter((l) => l && !/injected\.js|chrome-extension:\/\//.test(l)).slice(0, 4);
        if (!frames.length) return null;
        const top = frames[0];
        const m = top.match(/(?:at\s+)?(?:(.*?)\s+\()?(.*?):(\d+):(\d+)\)?$/);
        return {
          fn: m && m[1] ? m[1] : "(anonymous)",
          file: m ? m[2] : top,
          line: m ? Number(m[3]) : null,
          col: m ? Number(m[4]) : null,
          stack: frames.join("\n")
        };
      } catch (_) {
        return null;
      }
    }
    function resourceTiming(url) {
      try {
        const entries = performance.getEntriesByName(url);
        const e = entries[entries.length - 1];
        if (!e) return null;
        const t = {
          dns: Math.max(0, Math.round(e.domainLookupEnd - e.domainLookupStart)),
          tcp: Math.max(0, Math.round(e.connectEnd - e.connectStart)),
          tls: e.secureConnectionStart ? Math.max(0, Math.round(e.connectEnd - e.secureConnectionStart)) : 0,
          ttfb: Math.max(0, Math.round(e.responseStart - e.requestStart)),
          download: Math.max(0, Math.round(e.responseEnd - e.responseStart)),
          total: Math.max(0, Math.round(e.duration)),
          transferSize: e.transferSize || 0,
          encodedBodySize: e.encodedBodySize || 0,
          decodedBodySize: e.decodedBodySize || 0,
          protocol: e.nextHopProtocol || ""
        };
        t.fromCache = t.transferSize === 0 && t.decodedBodySize > 0;
        t.compressed = t.encodedBodySize > 0 && t.decodedBodySize > t.encodedBodySize;
        return t;
      } catch (_) {
        return null;
      }
    }
    function mockedRecord(base, resolved) {
      return {
        ...base,
        statusCode: resolved.status,
        statusText: resolved.statusText + " [MOCK]",
        responseTime: resolved.delay || 1,
        responseHeaders: resolved.headers,
        responseBody: tryJson(resolved.body),
        error: null,
        mocked: true,
        mockId: resolved.id,
        mockHit: resolved.hit,
        mockMode: resolved.mode
      };
    }
    const _fetch = window.fetch;
    if (_fetch) {
      window.fetch = function(input, init) {
        const rid = nextReqId("f");
        const start = performance.now();
        let url = "", method = "GET", headers = {}, body = null;
        try {
          if (input instanceof Request) {
            url = input.url;
            method = init && init.method || input.method || "GET";
            headers = headersToObject(input.headers);
            if (init && init.headers) Object.assign(headers, headersToObject(init.headers));
            body = init && init.body != null ? init.body : null;
          } else {
            url = typeof input === "string" ? input : String(input || "");
            method = init && init.method || "GET";
            headers = init && init.headers ? headersToObject(init.headers) : {};
            body = init && init.body != null ? init.body : null;
          }
        } catch (_) {
          url = String(input || "");
        }
        const rewrittenHeaders = applyHeaderRules(url, method, headers);
        const headersChanged = JSON.stringify(rewrittenHeaders) !== JSON.stringify(headers);
        const initiator = captureInitiator();
        const serializedBody = serializeBody(body);
        const mock = findMock(url, method, headersChanged ? rewrittenHeaders : headers, serializedBody);
        if (mock) {
          const resolved = resolveMock(mock);
          const base = {
            id: rid,
            type: "fetch",
            method: String(method).toUpperCase(),
            url,
            requestHeaders: headersChanged ? rewrittenHeaders : headers,
            requestBody: serializedBody,
            timestamp: Date.now(),
            initiator
          };
          if (resolved.mode === "error" || resolved.mode === "timeout") {
            const rec = { ...mockedRecord(base, resolved), statusCode: 0, statusText: (resolved.mode === "timeout" ? "Timeout" : "Failed") + " [MOCK]", error: resolved.mode === "timeout" ? "Simulated timeout (mock)" : "Simulated network failure (mock)", responseBody: null };
            post({ ...rec });
            return new Promise((_, reject) => setTimeout(() => reject(new TypeError("Failed to fetch")), resolved.mode === "timeout" ? Math.max(resolved.delay, 5e3) : resolved.delay));
          }
          post({ ...mockedRecord(base, resolved) });
          return new Promise((resolve) => {
            setTimeout(() => {
              resolve(new Response(resolved.body, {
                status: resolved.status,
                statusText: resolved.statusText,
                headers: resolved.headers
              }));
            }, resolved.delay);
          });
        }
        const req = {
          id: rid,
          type: "fetch",
          method: String(method).toUpperCase(),
          url,
          requestHeaders: headersChanged ? rewrittenHeaders : headers,
          requestBody: serializedBody,
          timestamp: Date.now(),
          initiator,
          statusCode: null,
          statusText: null,
          responseTime: null,
          responseHeaders: {},
          responseBody: null,
          error: null
        };
        post({ ...req });
        let fetchPromise;
        if (headersChanged) {
          fetchPromise = _fetch.call(this, input, { ...init || {}, headers: rewrittenHeaders });
        } else {
          fetchPromise = _fetch.apply(this, arguments);
        }
        return fetchPromise.then(
          (res) => {
            req.statusCode = res.status;
            req.statusText = res.statusText || (res.status >= 200 && res.status < 300 ? "OK" : "HTTP " + res.status);
            req.responseTime = Math.round(performance.now() - start);
            req.redirected = !!res.redirected;
            req.finalUrl = res.redirected ? res.url : void 0;
            req.responseType = res.type || void 0;
            const rh = {};
            try {
              res.headers.forEach((v, k) => rh[k] = v);
            } catch (_) {
            }
            req.responseHeaders = rh;
            post({ ...req });
            try {
              const clone = res.clone();
              clone.text().then((t) => {
                req.responseBody = tryJson(t);
                req.bodySize = t.length;
                req.timing = resourceTiming(url) || resourceTiming(res.url);
                post({ ...req });
              }).catch(() => {
              });
            } catch (_) {
            }
            return res;
          },
          (err) => {
            req.error = err?.message || String(err);
            req.statusCode = 0;
            req.statusText = "Failed";
            req.responseTime = Math.round(performance.now() - start);
            post({ ...req });
            throw err;
          }
        );
      };
    }
    const _open = XMLHttpRequest.prototype.open;
    const _send = XMLHttpRequest.prototype.send;
    const _setHeader = XMLHttpRequest.prototype.setRequestHeader;
    XMLHttpRequest.prototype.open = function(method, url) {
      this.__api = {
        id: nextReqId("x"),
        type: "xhr",
        method: String(method).toUpperCase(),
        url: String(url),
        requestHeaders: {},
        requestBody: null,
        timestamp: Date.now(),
        _start: performance.now(),
        initiator: captureInitiator(),
        statusCode: null,
        statusText: null,
        responseTime: null,
        responseHeaders: {},
        responseBody: null,
        error: null
      };
      return _open.apply(this, arguments);
    };
    XMLHttpRequest.prototype.setRequestHeader = function(name, value) {
      if (this.__api) {
        const rules = window.__API_HEADER_RULES__ || [];
        const shouldRemove = rules.some((r) => r.enabled && r.action === "remove" && r.headerName?.toLowerCase() === String(name).toLowerCase());
        if (shouldRemove) return;
        this.__api.requestHeaders[name] = value;
      }
      return _setHeader.apply(this, arguments);
    };
    XMLHttpRequest.prototype.send = function(body) {
      const req = this.__api;
      if (!req) return _send.apply(this, arguments);
      if (req.url) {
        const rewritten = applyHeaderRules(req.url, req.method, req.requestHeaders);
        for (const [k, v] of Object.entries(rewritten)) {
          if (req.requestHeaders[k] !== v) {
            try {
              _setHeader.call(this, k, v);
            } catch (_) {
            }
            req.requestHeaders[k] = v;
          }
        }
      }
      req.requestBody = serializeBody(body);
      const { _start, ...publicReq } = req;
      post({ ...publicReq });
      const mock = findMock(req.url, req.method, req.requestHeaders, req.requestBody);
      if (mock) {
        const self = this;
        const resolved = resolveMock(mock);
        const mockBody = resolved.body;
        const mockStatus = resolved.status;
        const mockStatusText = resolved.statusText;
        const failing = resolved.mode === "error" || resolved.mode === "timeout";
        Object.assign(req, mockedRecord(req, resolved));
        if (failing) {
          req.statusCode = 0;
          req.statusText = (resolved.mode === "timeout" ? "Timeout" : "Failed") + " [MOCK]";
          req.error = resolved.mode === "timeout" ? "Simulated timeout (mock)" : "Simulated network failure (mock)";
          req.responseBody = null;
        }
        setTimeout(() => {
          try {
            Object.defineProperty(self, "readyState", { get: () => 4, configurable: true });
            Object.defineProperty(self, "status", { get: () => failing ? 0 : mockStatus, configurable: true });
            Object.defineProperty(self, "statusText", { get: () => failing ? "" : mockStatusText, configurable: true });
            Object.defineProperty(self, "responseText", { get: () => failing ? "" : mockBody, configurable: true });
            Object.defineProperty(self, "response", {
              get: () => failing ? null : self.responseType === "json" ? tryJson(mockBody) : mockBody,
              configurable: true
            });
          } catch (_) {
          }
          const { _start: _s, ...pub } = req;
          post({ ...pub });
          if (failing) {
            self.dispatchEvent(new ProgressEvent(resolved.mode === "timeout" ? "timeout" : "error"));
            if (typeof self.onerror === "function") self.onerror(new ProgressEvent("error"));
            self.dispatchEvent(new ProgressEvent("loadend"));
            return;
          }
          self.dispatchEvent(new ProgressEvent("loadend"));
          if (typeof self.onreadystatechange === "function") self.onreadystatechange();
          if (typeof self.onload === "function") self.onload(new ProgressEvent("load"));
        }, failing && resolved.mode === "timeout" ? Math.max(resolved.delay, 5e3) : resolved.delay);
        return;
      }
      this.addEventListener("loadend", () => {
        req.statusCode = this.status;
        req.statusText = this.statusText || (this.status >= 200 && this.status < 400 ? "OK" : this.status ? "Error" : "Failed");
        req.responseTime = Math.round(performance.now() - (req._start || performance.now()));
        try {
          (this.getAllResponseHeaders() || "").trim().split(/[\r\n]+/).forEach((line) => {
            const i = line.indexOf(":");
            if (i > 0) req.responseHeaders[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
          });
        } catch (_) {
        }
        try {
          if (!this.responseType || this.responseType === "text") {
            req.responseBody = tryJson(this.responseText);
            req.bodySize = (this.responseText || "").length;
          } else if (this.responseType === "json") req.responseBody = this.response;
          else req.responseBody = `[${this.responseType}]`;
        } catch (_) {
        }
        try {
          const requested = new URL(req.url, location.href).href;
          if (this.responseURL && this.responseURL !== requested) {
            req.redirected = true;
            req.finalUrl = this.responseURL;
          }
        } catch (_) {
        }
        req.timing = resourceTiming(req.url);
        const { _start: _s, ...pub } = req;
        post({ ...pub });
      }, { once: true });
      this.addEventListener("error", () => {
        req.statusCode = 0;
        req.statusText = "Failed";
        req.error = "Network error";
        req.responseTime = Math.round(performance.now() - (req._start || performance.now()));
        const { _start: _s, ...pub } = req;
        post({ ...pub });
      }, { once: true });
      this.addEventListener("abort", () => {
        req.statusCode = 0;
        req.statusText = "Aborted";
        req.error = "Request aborted";
        req.responseTime = Math.round(performance.now() - (req._start || performance.now()));
        const { _start: _s, ...pub } = req;
        post({ ...pub });
      }, { once: true });
      return _send.apply(this, arguments);
    };
    const _WS = window.WebSocket;
    const _wsSockets = /* @__PURE__ */ new Map();
    window.__API_INSPECTOR_REPLAY_WS__ = (rid, data) => {
      const ws = _wsSockets.get(rid);
      if (!ws || ws.readyState !== 1) return false;
      ws.send(typeof data === "string" ? data : JSON.stringify(data));
      return true;
    };
    if (_WS) {
      window.WebSocket = new Proxy(_WS, {
        construct(Target, args) {
          const ws = new Target(...args);
          const rid = nextReqId("ws");
          _wsSockets.set(rid, ws);
          const req = {
            id: rid,
            type: "websocket",
            method: "WS",
            url: String(args[0]),
            requestHeaders: {},
            requestBody: null,
            timestamp: Date.now(),
            initiator: captureInitiator(),
            statusCode: null,
            statusText: "connecting",
            responseTime: null,
            responseHeaders: {},
            responseBody: null,
            error: null,
            messages: []
          };
          post({ ...req });
          const t0 = performance.now();
          ws.addEventListener("open", () => {
            req.statusCode = 101;
            req.statusText = "open";
            req.responseTime = performance.now() - t0;
            post({ ...req });
          });
          ws.addEventListener("message", (e) => {
            req.messages.push({ dir: "in", data: typeof e.data === "string" ? truncate(e.data, 800) : "[binary]", ts: Date.now() });
            if (req.messages.length > 500) req.messages.shift();
            post({ ...req });
          });
          ws.addEventListener("close", (e) => {
            _wsSockets.delete(rid);
            req.statusText = `closed (${e.code})`;
            post({ ...req });
          });
          ws.addEventListener("error", () => {
            req.error = "WebSocket error";
            post({ ...req });
          });
          const _wsSend = ws.send.bind(ws);
          ws.send = function(data) {
            req.messages.push({ dir: "out", data: typeof data === "string" ? truncate(data, 800) : "[binary]", ts: Date.now() });
            if (req.messages.length > 500) req.messages.shift();
            post({ ...req });
            return _wsSend(data);
          };
          return ws;
        },
        get: (T, p) => p === "prototype" ? T.prototype : T[p]
      });
    }
    const _EventSource = window.EventSource;
    if (_EventSource) {
      window.EventSource = new Proxy(_EventSource, {
        construct(Target, args) {
          const es = new Target(...args);
          const rid = nextReqId("sse");
          const url = String(args[0]);
          const req = {
            id: rid,
            type: "sse",
            method: "SSE",
            url,
            requestHeaders: {},
            requestBody: null,
            timestamp: Date.now(),
            initiator: captureInitiator(),
            statusCode: null,
            statusText: "connecting",
            responseTime: null,
            responseHeaders: { "content-type": "text/event-stream" },
            responseBody: null,
            error: null,
            messages: []
          };
          post({ ...req });
          const t0 = performance.now();
          es.addEventListener("open", () => {
            req.statusCode = 200;
            req.statusText = "streaming";
            req.responseTime = performance.now() - t0;
            post({ ...req });
          });
          es.addEventListener("message", (e) => {
            req.messages.push({
              dir: "in",
              data: typeof e.data === "string" ? truncate(e.data, 1200) : "[data]",
              event: e.type || "message",
              id: e.lastEventId || "",
              ts: Date.now()
            });
            if (req.messages.length > 500) req.messages.shift();
            req.responseBody = req.messages.map((m) => m.data).join("\n---\n");
            post({ ...req });
          });
          es.addEventListener("error", () => {
            req.statusText = es.readyState === 2 ? "closed" : "error";
            if (es.readyState === 2) req.statusCode = 200;
            post({ ...req });
          });
          return es;
        },
        get: (T, p) => p === "prototype" ? T.prototype : T[p]
      });
    }
    const domEvent = (evtName, method, target, detail) => {
      if (CFG.captureDomEvents === false) return;
      post({
        id: nextReqId("dom"),
        type: "dom-event",
        method,
        event: evtName,
        url: location.href,
        target,
        detail,
        timestamp: Date.now(),
        statusCode: null,
        statusText: evtName,
        responseTime: null,
        requestHeaders: {},
        requestBody: null,
        responseHeaders: {},
        responseBody: null,
        error: null
      });
    };
    window.addEventListener("DOMContentLoaded", () => {
      domEvent("DOMContentLoaded", "LOAD", "document", {
        readyState: document.readyState,
        title: document.title,
        href: location.href
      });
    });
    window.addEventListener("load", () => {
      domEvent("load", "LOAD", "window", {
        readyState: document.readyState,
        title: document.title,
        href: location.href
      });
    });
    window.addEventListener("beforeunload", () => {
      domEvent("beforeunload", "LOAD", "window", { href: location.href });
    });
    document.addEventListener("click", (e) => {
      if (CFG.captureDomEvents === false) return;
      const el = e.target;
      if (!el || el.nodeType !== 1) return;
      const tag = el.tagName ? el.tagName.toLowerCase() : "";
      const elId = el.id || "";
      const cls = typeof el.className === "string" ? el.className.trim() : "";
      const rawText = el.children && el.children.length > 10 ? el.getAttribute && (el.getAttribute("aria-label") || el.getAttribute("title")) || "" : el.textContent || el.value || "";
      const text = String(rawText).trim().replace(/\s+/g, " ").slice(0, 80);
      const label = elId ? `#${elId}` : cls ? `.${cls.split(" ")[0]}` : tag;
      domEvent("click", "CLICK", label, {
        tag,
        id: elId || "(none)",
        class: cls || "(none)",
        text: text || "(none)",
        x: e.clientX,
        y: e.clientY
      });
    }, { capture: true, passive: true });
    window.addEventListener("error", (e) => {
      if (CFG.captureErrors === false) return;
      post({
        id: nextReqId("err"),
        type: "error",
        method: "ERR",
        event: "error",
        url: e.filename || location.href,
        target: e.filename || location.href,
        detail: {
          message: e.message || "Unknown error",
          source: e.filename || "(inline)",
          line: e.lineno,
          column: e.colno
        },
        error: e.message || "Unknown error",
        stack: e.error?.stack || "(no stack)",
        timestamp: Date.now(),
        statusCode: null,
        statusText: "error",
        responseTime: null,
        requestHeaders: {},
        requestBody: null,
        responseHeaders: {},
        responseBody: null
      });
    });
    window.addEventListener("unhandledrejection", (e) => {
      if (CFG.captureErrors === false) return;
      const reason = e.reason;
      const msg = reason instanceof Error ? reason.message : String(reason ?? "Unhandled rejection");
      const stack = reason instanceof Error ? reason.stack || "(no stack)" : "(no stack)";
      post({
        id: nextReqId("err"),
        type: "error",
        method: "ERR",
        event: "unhandledrejection",
        url: location.href,
        target: "Promise",
        detail: { message: msg, reason: String(reason ?? "") },
        error: msg,
        stack,
        timestamp: Date.now(),
        statusCode: null,
        statusText: "unhandled rejection",
        responseTime: null,
        requestHeaders: {},
        requestBody: null,
        responseHeaders: {},
        responseBody: null
      });
    });
  })();
})();
