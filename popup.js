(() => {
  // src/popup/helpers.js
  function limitAiValue(v, max = 500) {
    if (v == null) return null;
    const s = typeof v === "string" ? v : (() => {
      try {
        return JSON.stringify(v);
      } catch (_) {
        return String(v);
      }
    })();
    return s.length > max ? s.slice(0, max) + "\u2026[truncated]" : s;
  }

  // src/popup/export.js
  function dl(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  }
  function exportJsonData(allReqs, showToast) {
    if (!allReqs.length) return showToast("Nothing to export.");
    const blob = new Blob(
      [JSON.stringify({ exportedAt: (/* @__PURE__ */ new Date()).toISOString(), count: allReqs.length, requests: allReqs }, null, 2)],
      { type: "application/json" }
    );
    dl(blob, `tdm-inspector-${Date.now()}.json`);
  }
  function exportHarData(reqs, tryUrl, showToast) {
    const apiReqs = reqs.filter((r) => r.type === "fetch" || r.type === "xhr");
    if (!apiReqs.length) return showToast("No fetch/XHR requests to export.");
    const entries = apiReqs.map((r) => {
      const urlObj = tryUrl(r.url);
      const reqHeaders = Object.entries(r.requestHeaders || {}).map(([k, v]) => ({ name: k, value: String(v) }));
      const resHeaders = Object.entries(r.responseHeaders || {}).map(([k, v]) => ({ name: k, value: String(v) }));
      const bodyText = r.requestBody != null ? typeof r.requestBody === "string" ? r.requestBody : JSON.stringify(r.requestBody) : "";
      const resBodyText = r.responseBody != null ? typeof r.responseBody === "string" ? r.responseBody : JSON.stringify(r.responseBody) : "";
      const mimeType = r.requestHeaders?.["content-type"] || "application/octet-stream";
      const resMimeType = r.responseHeaders?.["content-type"] || "application/octet-stream";
      const elapsed = r.responseTime != null ? Math.round(r.responseTime) : -1;
      return {
        startedDateTime: new Date(r.timestamp || Date.now()).toISOString(),
        time: elapsed,
        request: {
          method: r.method,
          url: r.url,
          httpVersion: "HTTP/1.1",
          headers: reqHeaders,
          queryString: urlObj ? [...urlObj.searchParams.entries()].map(([k, v]) => ({ name: k, value: v })) : [],
          ...bodyText ? { postData: { mimeType, text: bodyText } } : {},
          headersSize: -1,
          bodySize: bodyText ? bodyText.length : -1
        },
        response: {
          status: r.statusCode || 0,
          statusText: r.statusText || "",
          httpVersion: "HTTP/1.1",
          headers: resHeaders,
          content: { size: resBodyText.length, mimeType: resMimeType, text: resBodyText },
          redirectURL: "",
          headersSize: -1,
          bodySize: resBodyText.length
        },
        cache: {},
        timings: { send: 0, wait: elapsed, receive: 0 }
      };
    });
    const har = { log: { version: "1.2", creator: { name: "TDM_WEB_DEV_EXT", version: "2.0" }, entries } };
    dl(new Blob([JSON.stringify(har, null, 2)], { type: "application/json" }), `network-${Date.now()}.har`);
    showToast(`Exported ${entries.length} request${entries.length !== 1 ? "s" : ""} as HAR`);
  }
  function exportPostmanData(reqs, tryUrl, showToast) {
    const apiReqs = reqs.filter((r) => r.type === "fetch" || r.type === "xhr");
    if (!apiReqs.length) return showToast("No fetch/XHR requests to export.");
    const items = apiReqs.map((r) => {
      const urlObj = tryUrl(r.url);
      const rawUrl = {
        raw: r.url,
        protocol: urlObj?.protocol?.replace(":", "") || "https",
        host: urlObj ? urlObj.hostname.split(".") : [r.url],
        path: urlObj ? urlObj.pathname.replace(/^\//, "").split("/") : [],
        query: urlObj ? [...urlObj.searchParams.entries()].map(([k, v]) => ({ key: k, value: v })) : []
      };
      const headers = Object.entries(r.requestHeaders || {}).filter(([k]) => !/^(content-length|host|connection)$/i.test(k)).map(([k, v]) => ({ key: k, value: String(v) }));
      const body = r.requestBody != null && !["GET", "HEAD"].includes(r.method) ? {
        mode: "raw",
        raw: typeof r.requestBody === "string" ? r.requestBody : JSON.stringify(r.requestBody, null, 2),
        options: { raw: { language: "json" } }
      } : { mode: "none" };
      return {
        name: (urlObj ? urlObj.pathname || "/" : r.url).slice(0, 80),
        request: { method: r.method, header: headers, url: rawUrl, body }
      };
    });
    const collection = {
      info: {
        name: `TDM_WEB_DEV_EXT \u2014 ${(/* @__PURE__ */ new Date()).toLocaleDateString()}`,
        schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
      },
      item: items
    };
    dl(new Blob([JSON.stringify(collection, null, 2)], { type: "application/json" }), `postman-collection-${Date.now()}.json`);
    showToast(`Exported ${items.length} request${items.length !== 1 ? "s" : ""} as Postman collection`);
  }

  // src/popup/filters.js
  function contentTypeClass(r) {
    const ct = String(r?.responseHeaders?.["content-type"] || "").toLowerCase();
    if (!ct) return "";
    if (ct.includes("json")) return "json";
    if (ct.includes("html")) return "html";
    if (ct.includes("xml")) return "xml";
    if (ct.includes("image/")) return "image";
    if (ct.includes("javascript")) return "js";
    if (ct.includes("text/")) return "text";
    return "other";
  }
  function applyRequestFilters(all, opts) {
    let regexObj = null;
    if (opts.regexSearch && opts.q) {
      try {
        regexObj = new RegExp(opts.q, "i");
      } catch (_) {
      }
    }
    const qLower = opts.regexSearch ? "" : opts.q.toLowerCase();
    return all.filter((r) => {
      if (opts.chip === "2xx") {
        if (!r.statusCode || r.statusCode < 200 || r.statusCode >= 300) return false;
      } else if (opts.chip === "err") {
        if (!(r.statusCode && r.statusCode >= 400 || r.error || r.type === "error")) return false;
      } else if (opts.chip === "slow") {
        if (!r.responseTime || r.responseTime <= 500) return false;
      } else if (opts.chip === "mocked") {
        if (!r.mocked) return false;
      } else if (opts.chip === "ws") {
        if (r.type !== "websocket" && r.type !== "sse") return false;
      } else if (opts.chip === "pinned") {
        if (!opts.pinnedIds.has(String(r.id))) return false;
      }
      if (opts.extras.size) {
        if (opts.extras.has("thirdparty")) {
          let o = "";
          try {
            o = new URL(r.url).origin;
          } catch (_) {
          }
          if (!o || !opts.pageOrigin || o === opts.pageOrigin) return false;
        }
        if (opts.extras.has("auth")) {
          const h = r.requestHeaders || {};
          if (!Object.keys(h).some((k) => k.toLowerCase() === "authorization" || k.toLowerCase() === "cookie")) {
            return false;
          }
        }
        if (opts.extras.has("redirect") && !r.redirected) return false;
        if (opts.extras.has("noted") && !opts.annotations[String(r.id)]) return false;
      }
      if (opts.ctype && contentTypeClass(r) !== opts.ctype) return false;
      if (opts.size && opts.bodySizeFn(r) < opts.size) return false;
      if (opts.q) {
        const hay = [
          r.url,
          r.method,
          r.statusCode || "",
          r.target || "",
          r.event || "",
          r.error || "",
          opts.annotations[String(r.id)] || "",
          r.initiator?.file || ""
        ].join(" ");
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
        if (opts.status === "pending") {
          if (c !== "pending") return false;
        } else if (c !== "s" + opts.status) {
          return false;
        }
      }
      return true;
    });
  }

  // src/popup/dom.js
  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "className" || k === "class") node.className = String(v);
      else if (k === "textContent" || k === "text") node.textContent = String(v);
      else if (k === "dataset" && typeof v === "object") {
        for (const [dk, dv] of Object.entries(v)) {
          if (dv != null) node.dataset[dk] = String(dv);
        }
      } else if (k.startsWith("on") && typeof v === "function") {
        node.addEventListener(k.slice(2).toLowerCase(), v);
      } else if (v === true) {
        node.setAttribute(k, "");
      } else {
        node.setAttribute(k, String(v));
      }
    }
    for (const child of children || []) {
      if (child == null) continue;
      node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
    }
    return node;
  }
  function clearEl(node) {
    if (!node) return;
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  // src/popup.js
  (function() {
    const $ = (id) => document.getElementById(id);
    const els = {
      list: $("requestsList"),
      count: $("countBadge"),
      search: $("searchBox"),
      method: $("methodFilter"),
      status: $("statusFilter"),
      type: $("typeFilter"),
      export: null,
      /* removed — now a dropdown */
      clear: $("clearBtn"),
      postman: null,
      /* merged into export dropdown */
      pause: $("pauseBtn"),
      har: null,
      /* merged into export dropdown */
      mocks: $("mocksBtn"),
      diff: $("diffBtn"),
      pausedChip: $("pausedChip"),
      mocksChip: $("mocksChip"),
      autoScroll: $("autoScrollBtn"),
      ai: $("aiBtn"),
      detailEmpty: $("detailEmpty"),
      detailView: $("detailView"),
      detailMethod: $("detailMethod"),
      detailUrl: $("detailUrl"),
      detailActions: $("detailActions"),
      tabs: $("tabs"),
      tabPanels: $("tabPanels"),
      editModal: $("editModal"),
      modalTitle: $("modalTitle"),
      modalClose: $("modalClose"),
      modalCancel: $("modalCancel"),
      modalSend: $("modalSend"),
      replayResult: $("replayResult"),
      editMethod: $("editMethod"),
      editUrl: $("editUrl"),
      editHeaders: $("editHeaders"),
      editBody: $("editBody"),
      editInTab: $("editInTab"),
      mocksModal: $("mocksModal"),
      mocksClose: $("mocksClose"),
      mocksCancel: $("mocksCancel"),
      mockSave: $("mockSave"),
      mocksList: $("mocksList"),
      mockPattern: $("mockPattern"),
      mockMethod: $("mockMethod"),
      mockMatchType: $("mockMatchType"),
      mockStatus: $("mockStatus"),
      mockStatusText: $("mockStatusText"),
      mockDelay: $("mockDelay"),
      mockHeaders: $("mockHeaders"),
      mockBody: $("mockBody"),
      diffModal: $("diffModal"),
      diffClose: $("diffClose"),
      diffCloseBtn: $("diffCloseBtn"),
      diffReqA: $("diffReqA"),
      diffReqB: $("diffReqB"),
      diffPaneA: $("diffPaneA"),
      diffPaneB: $("diffPaneB"),
      headerRulesBtn: $("headerRulesBtn"),
      headerRulesModal: $("headerRulesModal"),
      headerRulesClose: $("headerRulesClose"),
      headerRulesCancel: $("headerRulesCancel"),
      headerRuleSave: $("headerRuleSave"),
      headerRulesList: $("headerRulesList"),
      headerRuleAction: $("headerRuleAction"),
      headerRuleMethod: $("headerRuleMethod"),
      headerRuleMatchType: $("headerRuleMatchType"),
      headerRulePattern: $("headerRulePattern"),
      headerRuleName: $("headerRuleName"),
      headerRuleValue: $("headerRuleValue"),
      auditBtn: $("auditBtn"),
      auditModal: $("auditModal"),
      auditClose: $("auditClose"),
      auditCloseBtn: $("auditCloseBtn"),
      startAuditBtn: $("startAuditBtn"),
      auditContent: $("auditContent"),
      layoutBtn: $("layoutBtn"),
      importHarBtn: $("importHarBtn"),
      harFileInput: $("harFileInput"),
      openapiBtn: null,
      filterChips: $("filterChips"),
      filterStats: $("filterStats"),
      toast: $("toast")
    };
    const _urlTabId = parseInt(new URLSearchParams(location.search).get("tabId") || "0", 10) || null;
    let _pendingReqId = new URLSearchParams(location.search).get("reqId") || null;
    const state = {
      all: [],
      selectedId: null,
      tab: "request",
      tabId: _urlTabId,
      paused: false,
      blockedUrls: [],
      mocks: [],
      autoScroll: false,
      listHash: "",
      tabUrl: null,
      activeFilterChip: "all",
      isVerticalLayout: localStorage.getItem("__api_layout_vert") === "true",
      snippetLang: "curl",
      responseSubView: "pretty",
      storageSubTab: "cookies",
      customJwtToken: "",
      pinnedIds: /* @__PURE__ */ new Set(),
      regexSearch: false,
      groupByDomain: false,
      annotations: {},
      /* { reqId: 'note text' } — persisted to chrome.storage.local */
      envVars: { active: "Default", envs: { Default: {} } },
      sessions: [],
      /* [{ name, timestamp, requests[] }] */
      alertRules: [],
      /* [{ id, urlContains, condition, bodyText, severity }] */
      alertFiredIds: /* @__PURE__ */ new Set(),
      /* request ids already alerted to avoid repeat */
      alertHistory: [],
      /* [{ ts, severity, msg, requestId }] — last 100 */
      seq: 0,
      /* last background change counter (incremental sync) */
      settings: {},
      /* mirror of background tdm_settings */
      masking: false,
      /* mask secrets/PII in the detail pane */
      multiSelected: /* @__PURE__ */ new Set(),
      chipFilters: /* @__PURE__ */ new Set(),
      /* extra toggle chips: thirdparty, auth, redirect */
      jsonPathQuery: "",
      panelFind: "",
      _vlist: [],
      /* last filtered list (virtual scroller source) */
      _vwin: [0, 0],
      openapiSpec: null
    };
    const ROW_H = 48;
    const VIRTUAL_MIN = 120;
    const _listeners = {};
    function on(evt, fn) {
      (_listeners[evt] = _listeners[evt] || []).push(fn);
    }
    function emit(evt, data) {
      (_listeners[evt] || []).forEach((fn) => {
        try {
          fn(data);
        } catch (err2) {
          console.error("[TDM]", evt, err2);
        }
      });
    }
    const Lib = window.TDMLib || null;
    let _toastTimer = null;
    function showToast(msg, duration = 1800) {
      els.toast.textContent = msg;
      els.toast.classList.remove("hidden");
      clearTimeout(_toastTimer);
      _toastTimer = setTimeout(() => els.toast.classList.add("hidden"), duration);
    }
    document.addEventListener("DOMContentLoaded", async () => {
      initResizer();
      try {
        if (window.chrome?.devtools?.panels?.themeName) {
          const th = window.chrome.devtools.panels.themeName;
          document.documentElement.setAttribute("data-theme", th === "dark" ? "dark" : "light");
        }
      } catch (_) {
      }
      if (state.isVerticalLayout) {
        document.querySelector(".content")?.classList.add("vertical");
      }
      if (els.layoutBtn) {
        els.layoutBtn.addEventListener("click", () => {
          state.isVerticalLayout = !state.isVerticalLayout;
          localStorage.setItem("__api_layout_vert", String(state.isVerticalLayout));
          document.querySelector(".content")?.classList.toggle("vertical", state.isVerticalLayout);
          showToast(state.isVerticalLayout ? "Layout: Stacked (Top/Bottom)" : "Layout: Side-by-Side");
        });
      }
      if (els.importHarBtn && els.harFileInput) {
        els.importHarBtn.addEventListener("click", () => els.harFileInput.click());
        els.harFileInput.addEventListener("change", handleHarImport);
      }
      const exportDropdownBtn = $("exportDropdownBtn");
      const exportDropdownMenu = $("exportDropdownMenu");
      if (exportDropdownBtn && exportDropdownMenu) {
        exportDropdownBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          exportDropdownMenu.classList.toggle("hidden");
        });
        document.addEventListener("click", () => exportDropdownMenu.classList.add("hidden"));
        $("exportJsonItem")?.addEventListener("click", () => {
          exportJson();
          exportDropdownMenu.classList.add("hidden");
        });
        $("exportHarItem")?.addEventListener("click", () => {
          exportHar();
          exportDropdownMenu.classList.add("hidden");
        });
        $("exportPostmanItem")?.addEventListener("click", () => {
          exportPostman();
          exportDropdownMenu.classList.add("hidden");
        });
        $("exportOpenapiItem")?.addEventListener("click", () => {
          exportOpenApiSpec();
          exportDropdownMenu.classList.add("hidden");
        });
        exportDropdownMenu.addEventListener("click", (e) => {
          const item = e.target.closest("[data-export]");
          if (!item) return;
          exportDropdownMenu.classList.add("hidden");
          const fmt = item.dataset.export;
          if (!state.all.length) return showToast("Nothing to export.");
          const stamp = Date.now();
          if (fmt === "csv") dl(new Blob([Lib.toCsv(state.all)], { type: "text/csv" }), `tdm-requests-${stamp}.csv`);
          else if (fmt === "md") dl(new Blob([Lib.toMarkdown(state.all, "Network capture \u2014 " + (state.tabUrl || ""))], { type: "text/markdown" }), `tdm-report-${stamp}.md`);
          else if (fmt === "insomnia") dl(new Blob([JSON.stringify(Lib.toInsomnia(state.all), null, 2)], { type: "application/json" }), `insomnia-${stamp}.json`);
          else if (fmt === "curl") dl(new Blob([state.all.filter((r) => r.type === "fetch" || r.type === "xhr").map(buildCurl).join("\n\n")], { type: "text/plain" }), `tdm-curl-${stamp}.sh`);
          else if (fmt === "debug") dl(new Blob([Lib.debugReport(state.all, state.tabUrl)], { type: "text/markdown" }), `tdm-debug-report-${stamp}.md`);
          showToast("Export ready");
        });
      }
      $("groupByDomainBtn")?.addEventListener("click", () => {
        state.groupByDomain = !state.groupByDomain;
        $("groupByDomainBtn").classList.toggle("active", state.groupByDomain);
        state.listHash = "";
        renderList();
      });
      $("envVarsBtn")?.addEventListener("click", openEnvModal);
      $("sessionsBtn")?.addEventListener("click", openSessionsModal);
      $("alertRulesBtn")?.addEventListener("click", openAlertRulesModal);
      $("alertBannerClose")?.addEventListener("click", () => $("alertBanner")?.classList.add("hidden"));
      loadPersistedData();
      if (els.filterChips) {
        els.filterChips.addEventListener("click", (e) => {
          const chip = e.target.closest(".chip");
          if (!chip) return;
          if (chip.dataset.toggle) {
            const key = chip.dataset.toggle;
            if (state.chipFilters.has(key)) state.chipFilters.delete(key);
            else state.chipFilters.add(key);
            chip.classList.toggle("active", state.chipFilters.has(key));
            state.listHash = "";
            renderList();
            return;
          }
          state.activeFilterChip = chip.dataset.filter || "all";
          els.filterChips.querySelectorAll(".chip[data-filter]").forEach((c) => c.classList.toggle("active", c === chip));
          state.listHash = "";
          renderList();
        });
      }
      let searchTimer = null;
      els.search.addEventListener("input", () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(renderList, 150);
      });
      els.method.addEventListener("change", renderList);
      els.status.addEventListener("change", renderList);
      els.type.addEventListener("change", renderList);
      els.clear.addEventListener("click", clearAll);
      els.pause.addEventListener("click", togglePause);
      els.autoScroll.addEventListener("click", toggleAutoScroll);
      els.mocks.addEventListener("click", () => openMocksModal());
      els.headerRulesBtn.addEventListener("click", () => openHeaderRulesModal());
      els.auditBtn.addEventListener("click", () => openAuditModal());
      els.diff.addEventListener("click", () => openDiffModal());
      document.querySelectorAll('input[name="diffMode"]').forEach((rb) => rb.addEventListener("change", renderDiff));
      $("diffSwapBtn")?.addEventListener("click", () => {
        const a = els.diffReqA.value;
        els.diffReqA.value = els.diffReqB.value;
        els.diffReqB.value = a;
        renderDiff();
      });
      els.ai.addEventListener("click", () => {
        const host = document.getElementById("groq-chat-widget-host");
        if (host && host.shadowRoot) {
          const p = host.shadowRoot.getElementById("gcbPanel");
          if (p) {
            const isOpen = p.classList.contains("open") && !p.classList.contains("minimized");
            p.classList.add("open");
            p.classList.toggle("minimized", isOpen);
          }
        } else {
          askAiAboutPage();
        }
      });
      els.diffClose.addEventListener("click", closeDiffModal);
      els.diffCloseBtn.addEventListener("click", closeDiffModal);
      els.diffReqA.addEventListener("change", renderDiff);
      els.diffReqB.addEventListener("change", renderDiff);
      els.headerRulesClose.addEventListener("click", closeHeaderRulesModal);
      els.headerRulesCancel.addEventListener("click", closeHeaderRulesModal);
      els.headerRuleSave.addEventListener("click", saveHeaderRule);
      els.auditClose.addEventListener("click", closeAuditModal);
      els.auditCloseBtn.addEventListener("click", closeAuditModal);
      els.startAuditBtn.addEventListener("click", runAiSecurityAudit);
      els.tabs.addEventListener("click", (e) => {
        const t = e.target.closest(".tab");
        if (!t || t.hidden) return;
        state.tab = t.dataset.tab;
        els.tabs.querySelectorAll(".tab").forEach((x) => x.classList.toggle("active", x === t));
        renderDetail();
      });
      els.tabPanels.addEventListener("click", (e) => {
        const subBtn = e.target.closest(".subview-btn");
        if (subBtn) {
          state.responseSubView = subBtn.dataset.subview || "pretty";
          renderDetail();
          return;
        }
        const snipBtn = e.target.closest(".snippet-btn");
        if (snipBtn) {
          state.snippetLang = snipBtn.dataset.lang || "curl";
          renderDetail();
          return;
        }
        const storeTab = e.target.closest(".storage-tab-btn");
        if (storeTab) {
          state.storageSubTab = storeTab.dataset.subtab || "cookies";
          renderDetail();
          return;
        }
        const deleteStoreBtn = e.target.closest(".storage-delete-btn");
        if (deleteStoreBtn) {
          const type = deleteStoreBtn.dataset.type;
          const key = deleteStoreBtn.dataset.key;
          if (type === "cookie") {
            const domain = deleteStoreBtn.dataset.domain;
            const path = deleteStoreBtn.dataset.path || "/";
            const secure = deleteStoreBtn.dataset.secure === "true";
            const url = (secure ? "https://" : "http://") + domain + path;
            chrome.cookies.remove({ url, name: key }, () => {
              showToast(`Deleted cookie ${key}`);
              refreshStorageView();
            });
          } else {
            chrome.runtime.sendMessage({ action: "removeTabStorage", tabId: state.tabId, storageType: type, key }, () => {
              showToast(`Deleted ${type}Storage key: ${key}`);
              refreshStorageView();
            });
          }
          return;
        }
        const addLocalBtn = e.target.closest("#addLocalStorageBtn");
        if (addLocalBtn) {
          const k = prompt("Enter LocalStorage key:");
          if (k) {
            const v = prompt(`Enter value for "${k}":`) || "";
            chrome.runtime.sendMessage({ action: "setTabStorage", tabId: state.tabId, storageType: "local", key: k, value: v }, () => {
              showToast(`Saved LocalStorage "${k}"`);
              refreshStorageView();
            });
          }
          return;
        }
        const addSessionBtn = e.target.closest("#addSessionStorageBtn");
        if (addSessionBtn) {
          const k = prompt("Enter SessionStorage key:");
          if (k) {
            const v = prompt(`Enter value for "${k}":`) || "";
            chrome.runtime.sendMessage({ action: "setTabStorage", tabId: state.tabId, storageType: "session", key: k, value: v }, () => {
              showToast(`Saved SessionStorage "${k}"`);
              refreshStorageView();
            });
          }
          return;
        }
        const clearLocalBtn = e.target.closest("#clearLocalStorageBtn");
        if (clearLocalBtn) {
          if (confirm("Clear all LocalStorage for this page?")) {
            chrome.runtime.sendMessage({ action: "clearTabStorage", tabId: state.tabId, storageType: "local" }, () => {
              showToast("Cleared LocalStorage");
              refreshStorageView();
            });
          }
          return;
        }
        const clearSessionBtn = e.target.closest("#clearSessionStorageBtn");
        if (clearSessionBtn) {
          if (confirm("Clear all SessionStorage for this page?")) {
            chrome.runtime.sendMessage({ action: "clearTabStorage", tabId: state.tabId, storageType: "session" }, () => {
              showToast("Cleared SessionStorage");
              refreshStorageView();
            });
          }
          return;
        }
        const dlRawBtn = e.target.closest(".download-raw-btn");
        if (dlRawBtn) {
          const req = state.all.find((r) => String(r.id) === String(state.selectedId));
          if (req) {
            const raw = typeof req.responseBody === "object" ? JSON.stringify(req.responseBody, null, 2) : String(req.responseBody || "");
            dl(new Blob([raw], { type: "text/plain" }), `response-${req.id}.txt`);
            showToast("Downloaded raw response body");
          }
          return;
        }
        const jwtDecBtn = e.target.closest("#jwtDecodeCustomBtn");
        if (jwtDecBtn) {
          const input = document.getElementById("jwtCustomInput");
          if (input && input.value.trim()) {
            state.customJwtToken = input.value.trim();
            renderDetail();
          }
          return;
        }
        const toggle = e.target.closest(".json-toggle");
        if (toggle) {
          const p = toggle.parentElement;
          if (p) {
            p.classList.toggle("json-collapsed");
            p.classList.toggle("json-expanded");
          }
          return;
        }
        const keyEl = e.target.closest(".json-key[data-path]");
        if (keyEl) {
          const path = keyEl.dataset.path;
          if (path) {
            navigator.clipboard.writeText(path).then(() => {
              showToast("Copied JSON path: " + path);
            }).catch(() => {
            });
          }
        }
      });
      els.modalClose.addEventListener("click", closeEditModal);
      els.modalCancel.addEventListener("click", closeEditModal);
      els.editModal.addEventListener("click", (e) => {
        if (e.target === els.editModal) closeEditModal();
      });
      els.modalSend.addEventListener("click", sendEditedRequest);
      els.mocksClose.addEventListener("click", closeMocksModal);
      els.mocksCancel.addEventListener("click", closeMocksModal);
      els.mocksModal.addEventListener("click", (e) => {
        if (e.target === els.mocksModal) closeMocksModal();
      });
      els.mockSave.addEventListener("click", saveMock);
      els.list.addEventListener("error", (e) => {
        if (e.target && e.target.classList?.contains("favicon")) e.target.style.display = "none";
      }, true);
      els.list.addEventListener("scroll", () => {
        if (state.groupByDomain || state._vlist.length <= VIRTUAL_MIN) return;
        const [s, e] = visibleWindow(state._vlist.length);
        if (s !== state._vwin[0] || e !== state._vwin[1]) paintList(state._vlist);
      }, { passive: true });
      $("ctypeFilter")?.addEventListener("change", renderList);
      $("sizeFilter")?.addEventListener("change", renderList);
      $("bulkClearBtn")?.addEventListener("click", () => {
        state.multiSelected.clear();
        state.listHash = "";
        renderList();
      });
      $("bulkDeleteBtn")?.addEventListener("click", bulkDelete);
      $("bulkCompareBtn")?.addEventListener("click", () => {
        const ids = [...state.multiSelected];
        if (ids.length !== 2) return showToast("Select exactly 2 requests to compare");
        openDiffModal(ids[0], ids[1]);
      });
      $("bulkExportBtn")?.addEventListener("click", (e) => {
        e.stopPropagation();
        $("bulkExportMenu")?.classList.toggle("hidden");
      });
      document.addEventListener("click", () => $("bulkExportMenu")?.classList.add("hidden"));
      $("bulkExportMenu")?.addEventListener("click", (e) => {
        const b = e.target.closest("[data-fmt]");
        if (!b) return;
        exportSelection(b.dataset.fmt);
        $("bulkExportMenu").classList.add("hidden");
      });
      $("bulkCollectionBtn")?.addEventListener("click", () => emit("addToCollection", selectedRequests()));
      $("bulkSelectAllBtn")?.addEventListener("click", () => {
        state._vlist.forEach((r) => state.multiSelected.add(String(r.id)));
        state.listHash = "";
        renderList();
      });
      $("maskToggleBtn")?.addEventListener("click", () => {
        state.masking = !state.masking;
        $("maskToggleBtn").classList.toggle("active", state.masking);
        _lastDetailKey = "";
        renderDetail();
      });
      const findInput = $("panelFindInput");
      if (findInput) {
        let findTimer = null;
        findInput.addEventListener("input", () => {
          clearTimeout(findTimer);
          findTimer = setTimeout(() => {
            state.panelFind = findInput.value;
            applyPanelFind();
          }, 120);
        });
        findInput.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            nextPanelFind(e.shiftKey ? -1 : 1);
          }
          if (e.key === "Escape") {
            findInput.value = "";
            state.panelFind = "";
            applyPanelFind();
            findInput.blur();
          }
        });
      }
      chrome.runtime.onMessage.addListener((msg) => {
        if (!msg || typeof msg !== "object") return;
        if (msg.action === "tdmUpdated" && (!state.tabId || msg.tabId === state.tabId)) scheduleRefresh();
        if (msg.action === "tdmPageEvent") emit("pageEvent", msg);
        if (msg.action === "tdmPlayProgress") emit("playProgress", msg);
      });
      els.list.addEventListener("click", (e) => {
        const pinBtn = e.target.closest(".pin-btn");
        if (pinBtn) {
          e.stopPropagation();
          togglePin(pinBtn.dataset.id);
          return;
        }
        const selBox = e.target.closest(".sel-box");
        if (selBox) {
          e.stopPropagation();
          toggleMultiSelect(selBox.dataset.id, e.shiftKey);
          return;
        }
        const noteBtn = e.target.closest(".note-btn");
        if (noteBtn) {
          e.stopPropagation();
          const id = noteBtn.dataset.id;
          const existing = state.annotations[id] || "";
          const note = prompt("Annotation for this request (leave blank to remove):", existing);
          if (note === null) return;
          if (note.trim()) state.annotations[id] = note.trim();
          else delete state.annotations[id];
          chrome.storage.local.set({ __annotations: state.annotations }).catch(() => {
          });
          state.listHash = "";
          renderList();
          return;
        }
        const groupHeader = e.target.closest(".group-header");
        if (groupHeader) {
          const domain = groupHeader.dataset.group;
          const collapsed = state._collapsedGroups || (state._collapsedGroups = /* @__PURE__ */ new Set());
          if (collapsed.has(domain)) collapsed.delete(domain);
          else collapsed.add(domain);
          state.listHash = "";
          renderList();
          return;
        }
        const item = e.target.closest(".request-item");
        if (!item) return;
        if (e.ctrlKey || e.metaKey || e.shiftKey) {
          toggleMultiSelect(item.dataset.id, e.shiftKey);
          return;
        }
        state.selectedId = item.dataset.id;
        renderList();
        renderDetail();
      });
      await refresh();
      setInterval(scheduleRefresh, 2500);
      document.addEventListener("keydown", (e) => {
        const tag = e.target.tagName;
        const inInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target.isContentEditable;
        if ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K")) {
          e.preventDefault();
          emit("commandPalette");
          return;
        }
        if ((e.ctrlKey || e.metaKey) && (e.key === "f" || e.key === "F")) {
          const fi = $("panelFindInput");
          if (fi && !els.detailView.classList.contains("hidden") && document.body.classList.contains("mod-network")) {
            e.preventDefault();
            fi.focus();
            fi.select();
            return;
          }
          if (document.body.classList.contains("mod-network")) {
            e.preventDefault();
            els.search.focus();
            return;
          }
          return;
        }
        if (e.altKey && /^[1-9]$/.test(e.key)) {
          emit("switchModuleIndex", Number(e.key) - 1);
          e.preventDefault();
          return;
        }
        if (inInput) {
          if (e.key === "Escape") e.target.blur();
          return;
        }
        if (!document.body.classList.contains("mod-network")) {
          if (e.key === "Escape") emit("escape");
          return;
        }
        switch (e.key) {
          case "k":
          case "K":
            togglePause();
            break;
          case "c":
          case "C":
            clearAll();
            break;
          case "f":
          case "F":
            els.search.focus();
            e.preventDefault();
            break;
          case "m":
          case "M":
            $("maskToggleBtn")?.click();
            break;
          case "a":
          case "A":
            if (e.ctrlKey || e.metaKey) {
              e.preventDefault();
              $("bulkSelectAllBtn")?.click();
            }
            break;
          case "Delete":
          case "Backspace":
            if (state.multiSelected.size) bulkDelete();
            break;
          case "p":
          case "P":
            togglePin(state.selectedId);
            break;
          case "r":
          case "R": {
            const req = state.all.find((r) => String(r.id) === String(state.selectedId));
            if (req && typeof openEditModal === "function") openEditModal(req);
            break;
          }
          case "Escape": {
            const openModal = document.querySelector(".modal-backdrop:not(.hidden)");
            if (openModal) {
              openModal.classList.add("hidden");
              break;
            }
            state.selectedId = null;
            renderList();
            renderDetail();
            break;
          }
          case "ArrowDown":
            navigateList(1);
            e.preventDefault();
            break;
          case "ArrowUp":
            navigateList(-1);
            e.preventDefault();
            break;
        }
      });
      const regexToggleBtn = document.getElementById("regexToggleBtn");
      if (regexToggleBtn) {
        regexToggleBtn.addEventListener("click", () => {
          state.regexSearch = !state.regexSearch;
          regexToggleBtn.classList.toggle("active", state.regexSearch);
          state.listHash = "";
          renderList();
        });
      }
      const kbHelpBtn = document.getElementById("kbHelpBtn");
      const kbHelpModal = document.getElementById("kbHelpModal");
      const kbHelpClose = document.getElementById("kbHelpClose");
      if (kbHelpBtn && kbHelpModal) {
        kbHelpBtn.addEventListener("click", () => kbHelpModal.classList.toggle("hidden"));
        kbHelpClose?.addEventListener("click", () => kbHelpModal.classList.add("hidden"));
        kbHelpModal.addEventListener("click", (e) => {
          if (e.target === kbHelpModal) kbHelpModal.classList.add("hidden");
        });
      }
    });
    function togglePin(id) {
      if (!id) return;
      const sid = String(id);
      if (state.pinnedIds.has(sid)) state.pinnedIds.delete(sid);
      else state.pinnedIds.add(sid);
      chrome.storage.local.set({ __pinned: [...state.pinnedIds].slice(-500) }).catch(() => {
      });
      state.listHash = "";
      renderList();
    }
    function navigateList(dir) {
      const list = state._vlist.length ? state._vlist : filterRequests();
      if (!list.length) return;
      const idx = list.findIndex((r) => String(r.id) === String(state.selectedId));
      const next = idx === -1 ? 0 : Math.max(0, Math.min(list.length - 1, idx + dir));
      state.selectedId = String(list[next].id);
      if (!state.groupByDomain && list.length > VIRTUAL_MIN) {
        const top = next * ROW_H;
        const viewH = els.list.clientHeight || 400;
        if (top < els.list.scrollTop || top + ROW_H > els.list.scrollTop + viewH) els.list.scrollTop = Math.max(0, top - viewH / 2);
      }
      state.listHash = "";
      renderList();
      renderDetail();
      const item = els.list.querySelector(`.request-item[data-id="${state.selectedId}"]`);
      if (item) item.scrollIntoView({ block: "nearest" });
    }
    function toggleMultiSelect(id, range) {
      const sid = String(id);
      const list = state._vlist;
      if (range && state.selectedId && list.length) {
        const a = list.findIndex((r) => String(r.id) === String(state.selectedId));
        const b = list.findIndex((r) => String(r.id) === sid);
        if (a >= 0 && b >= 0) {
          for (let i = Math.min(a, b); i <= Math.max(a, b); i++) state.multiSelected.add(String(list[i].id));
          state.listHash = "";
          renderList();
          return;
        }
      }
      if (state.multiSelected.has(sid)) state.multiSelected.delete(sid);
      else state.multiSelected.add(sid);
      state.selectedId = sid;
      state.listHash = "";
      renderList();
      renderDetail();
    }
    function selectedRequests() {
      const ids = state.multiSelected.size ? state.multiSelected : new Set(state.selectedId ? [String(state.selectedId)] : []);
      return state.all.filter((r) => ids.has(String(r.id)));
    }
    function bulkDelete() {
      const ids = [...state.multiSelected];
      if (!ids.length) return;
      if (!confirm(`Delete ${ids.length} selected request${ids.length > 1 ? "s" : ""} from this capture?`)) return;
      chrome.runtime.sendMessage({ action: "deleteAPIs", tabId: state.tabId, ids }, () => {
        const set = new Set(ids);
        state.all = state.all.filter((r) => !set.has(String(r.id)));
        if (set.has(String(state.selectedId))) state.selectedId = null;
        state.multiSelected.clear();
        state.listHash = "";
        renderList();
        renderDetail();
        showToast(`Deleted ${ids.length} request${ids.length > 1 ? "s" : ""}`);
      });
    }
    function exportSelection(fmt) {
      const reqs = selectedRequests();
      if (!reqs.length) return showToast("Nothing selected");
      const stamp = Date.now();
      if (fmt === "json") dl(new Blob([JSON.stringify({ exportedAt: (/* @__PURE__ */ new Date()).toISOString(), count: reqs.length, requests: reqs }, null, 2)], { type: "application/json" }), `tdm-selection-${stamp}.json`);
      else if (fmt === "csv") dl(new Blob([Lib.toCsv(reqs)], { type: "text/csv" }), `tdm-selection-${stamp}.csv`);
      else if (fmt === "md") dl(new Blob([Lib.toMarkdown(reqs, "Selected requests")], { type: "text/markdown" }), `tdm-selection-${stamp}.md`);
      else if (fmt === "curl") dl(new Blob([reqs.filter((r) => r.type === "fetch" || r.type === "xhr").map(buildCurl).join("\n\n")], { type: "text/plain" }), `tdm-selection-${stamp}.sh`);
      else if (fmt === "har") exportHar(reqs);
      else if (fmt === "postman") exportPostman(reqs);
      else if (fmt === "insomnia") dl(new Blob([JSON.stringify(Lib.toInsomnia(reqs), null, 2)], { type: "application/json" }), `insomnia-${stamp}.json`);
      showToast(`Exported ${reqs.length} request${reqs.length > 1 ? "s" : ""}`);
    }
    let _findMarks = [];
    let _findIdx = -1;
    function applyPanelFind() {
      els.tabPanels.querySelectorAll("mark.find-hit").forEach((m) => {
        m.replaceWith(document.createTextNode(m.textContent));
      });
      els.tabPanels.querySelectorAll(".code, .kv .v, .json-string").forEach((el2) => el2.normalize());
      _findMarks = [];
      _findIdx = -1;
      const q = (state.panelFind || "").trim();
      const counter = $("panelFindCount");
      if (!q) {
        if (counter) counter.textContent = "";
        return;
      }
      const lower = q.toLowerCase();
      const walker = document.createTreeWalker(els.tabPanels, NodeFilter.SHOW_TEXT);
      const nodes = [];
      while (walker.nextNode()) {
        const n = walker.currentNode;
        if (n.nodeValue && n.nodeValue.toLowerCase().includes(lower) && !n.parentElement.closest("button,select,input,textarea")) nodes.push(n);
      }
      for (const n of nodes) {
        if (_findMarks.length > 2e3) break;
        const text = n.nodeValue;
        const frag = document.createDocumentFragment();
        let i = 0;
        let pos;
        while ((pos = text.toLowerCase().indexOf(lower, i)) >= 0) {
          frag.appendChild(document.createTextNode(text.slice(i, pos)));
          const mark = document.createElement("mark");
          mark.className = "find-hit";
          mark.textContent = text.slice(pos, pos + q.length);
          frag.appendChild(mark);
          _findMarks.push(mark);
          i = pos + q.length;
        }
        frag.appendChild(document.createTextNode(text.slice(i)));
        n.replaceWith(frag);
      }
      if (counter) counter.textContent = _findMarks.length ? `${_findMarks.length} match${_findMarks.length === 1 ? "" : "es"}` : "no matches";
      if (_findMarks.length) nextPanelFind(1);
    }
    function nextPanelFind(dir) {
      if (!_findMarks.length) return;
      if (_findIdx >= 0) _findMarks[_findIdx].classList.remove("current");
      _findIdx = (_findIdx + dir + _findMarks.length) % _findMarks.length;
      const m = _findMarks[_findIdx];
      m.classList.add("current");
      m.closest("details")?.setAttribute("open", "");
      m.scrollIntoView({ block: "center" });
      const counter = $("panelFindCount");
      if (counter) counter.textContent = `${_findIdx + 1} / ${_findMarks.length}`;
    }
    function maybeMask(text) {
      if (!state.masking || !Lib) return text;
      return Lib.maskSensitiveText(text);
    }
    function renderMarkdown(text) {
      return Lib ? Lib.markdownToHtml(text) : `<pre>${escHtml(text || "")}</pre>`;
    }
    let _rafPending = false;
    function scheduleRefresh() {
      if (_rafPending) return;
      _rafPending = true;
      requestAnimationFrame(() => {
        _rafPending = false;
        refresh();
      });
    }
    function togglePause() {
      const action = state.paused ? "resumeCapture" : "pauseCapture";
      chrome.runtime.sendMessage({ action }, () => {
        state.paused = !state.paused;
        updatePauseUI();
        showToast(state.paused ? "Capture paused" : "Capture resumed");
      });
    }
    function updatePauseUI() {
      if (state.paused) {
        els.pause.innerHTML = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="5,3 19,12 5,21 5,3"/></svg> Resume`;
        els.pause.classList.add("active");
        els.pausedChip.classList.remove("hidden");
      } else {
        els.pause.innerHTML = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg> Pause`;
        els.pause.classList.remove("active");
        els.pausedChip.classList.add("hidden");
      }
    }
    function toggleAutoScroll() {
      state.autoScroll = !state.autoScroll;
      els.autoScroll.classList.toggle("active", state.autoScroll);
      showToast(state.autoScroll ? "Auto-scroll on" : "Auto-scroll off");
    }
    function initResizer() {
      const resizer = $("resizer");
      const listPane = $("listPane");
      const content = document.querySelector(".content");
      let dragging = false, startX = 0, startW = 0;
      try {
        const saved = parseFloat(localStorage.getItem("__api_split_pct") || "");
        if (saved >= 20 && saved <= 65) listPane.style.width = saved + "%";
      } catch (_) {
      }
      resizer.addEventListener("mousedown", (e) => {
        dragging = true;
        startX = e.clientX;
        startW = listPane.getBoundingClientRect().width;
        resizer.classList.add("dragging");
        document.body.style.cursor = "col-resize";
        document.body.style.userSelect = "none";
        e.preventDefault();
      });
      document.addEventListener("mousemove", (e) => {
        if (!dragging) return;
        const contentW = content.getBoundingClientRect().width;
        const newW = startW + (e.clientX - startX);
        const pct = Math.min(Math.max(newW / contentW * 100, 20), 65);
        listPane.style.width = pct + "%";
      });
      document.addEventListener("mouseup", () => {
        if (!dragging) return;
        dragging = false;
        resizer.classList.remove("dragging");
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
        try {
          const pct = parseFloat(listPane.style.width);
          if (!isNaN(pct)) localStorage.setItem("__api_split_pct", String(pct));
        } catch (_) {
        }
      });
    }
    let _refreshInFlight = false;
    function refresh() {
      if (_refreshInFlight) return Promise.resolve();
      _refreshInFlight = true;
      return new Promise((resolve) => {
        let done = false;
        const finish = () => {
          if (!done) {
            done = true;
            _refreshInFlight = false;
            resolve();
          }
        };
        const timeout = setTimeout(finish, 4e3);
        chrome.runtime.sendMessage({ action: "getAPIs", tabId: state.tabId, sinceSeq: state.seq || 0 }, (res) => {
          clearTimeout(timeout);
          if (chrome.runtime.lastError || !res) return finish();
          if (!state.tabId && res.tabId) state.tabId = res.tabId;
          if (res.tabUrl) state.tabUrl = res.tabUrl;
          state.paused = res.paused || false;
          state.blockedUrls = res.blockedUrls || [];
          state.mocks = res.mocks || [];
          if (res.settings) applySettings(res.settings);
          let changed = false;
          if (res.unchanged) {
          } else if (res.delta) {
            const byId = new Map(state.all.map((r) => [String(r.id), r]));
            for (const r of res.changed || []) byId.set(String(r.id), r);
            state.all = (res.ids || []).map((id) => byId.get(String(id))).filter(Boolean);
            changed = true;
          } else {
            state.all = res.requests || [];
            changed = true;
          }
          state.seq = res.seq || 0;
          if (state.selectedId && !state.all.some((r) => String(r.id) === String(state.selectedId))) {
            state.selectedId = null;
          }
          if (_pendingReqId && state.all.some((r) => String(r.id) === String(_pendingReqId))) {
            state.selectedId = _pendingReqId;
            _pendingReqId = null;
            window.TDMWS?.switchModule?.("network");
          }
          els.count.textContent = state.all.length;
          updatePauseUI();
          updateMocksChip();
          if (changed) {
            checkAlertRules(state.all);
            renderList();
            renderDetail();
            emit("refresh", state.all);
          }
          finish();
        });
      });
    }
    function applySettings(s) {
      const prev = state.settings || {};
      if (!s || JSON.stringify(prev) === JSON.stringify(s)) return;
      state.settings = s;
      if (prev.maskSensitive !== s.maskSensitive) {
        state.masking = !!s.maskSensitive;
        $("maskToggleBtn")?.classList.toggle("active", state.masking);
        _lastDetailKey = "";
      }
      if (prev.theme !== s.theme) {
        if (s.theme === "dark" || s.theme === "light") document.documentElement.setAttribute("data-theme", s.theme);
        else if (!window.chrome?.devtools?.panels?.themeName) document.documentElement.removeAttribute("data-theme");
      }
      emit("settings", state.settings);
    }
    function clearAll(skipConfirm) {
      if (!skipConfirm && !confirm("Clear all captured requests?")) return;
      chrome.runtime.sendMessage({ action: "clearAPIs", tabId: state.tabId }, () => {
        state.all = [];
        state.selectedId = null;
        state.multiSelected.clear();
        state.alertFiredIds.clear();
        els.count.textContent = "0";
        state.listHash = "";
        renderList();
        renderDetail();
        emit("refresh", state.all);
      });
    }
    function importRequests(reqs, replace) {
      return new Promise((resolve) => {
        const send = () => chrome.runtime.sendMessage({ action: "importAPIs", tabId: state.tabId, requests: reqs }, (res) => {
          state.seq = 0;
          refresh().then(() => resolve(res));
        });
        if (replace) chrome.runtime.sendMessage({ action: "clearAPIs", tabId: state.tabId }, send);
        else send();
      });
    }
    function exportJson() {
      exportJsonData(state.all, showToast);
    }
    function exportHar(subset) {
      exportHarData(Array.isArray(subset) ? subset : state.all, tryUrl, showToast);
    }
    function exportPostman(subset) {
      exportPostmanData(Array.isArray(subset) ? subset : state.all, tryUrl, showToast);
    }
    function updateMocksChip() {
      const active = state.mocks.filter((m) => m.enabled).length;
      if (active > 0) {
        els.mocksChip.textContent = `${active} MOCK${active !== 1 ? "S" : ""}`;
        els.mocksChip.classList.remove("hidden");
      } else {
        els.mocksChip.classList.add("hidden");
      }
    }
    function openMocksModal(prefillPattern) {
      renderMocksList();
      if (prefillPattern) els.mockPattern.value = prefillPattern;
      els.mocksModal.classList.remove("hidden");
    }
    function closeMocksModal() {
      els.mocksModal.classList.add("hidden");
    }
    function renderMocksList() {
      if (!state.mocks.length) {
        els.mocksList.innerHTML = `<div class="mocks-empty">No mock rules yet. Add one below.</div>`;
        return;
      }
      const hits = {};
      state.all.forEach((r) => {
        if (r.mocked && r.mockId != null) hits[String(r.mockId)] = (hits[String(r.mockId)] || 0) + 1;
      });
      els.mocksList.innerHTML = state.mocks.map((m) => {
        const mode = m.mode && m.mode !== "response" ? `<span class="mock-mode-chip">${m.mode === "error" ? "\u26D4 network error" : "\u23F3 timeout"}</span>` : "";
        const cond = [m.headerMatch ? `header ${escHtml(m.headerMatch)}` : "", m.bodyContains ? `body \u220B "${escHtml(m.bodyContains)}"` : ""].filter(Boolean).join(" \xB7 ");
        const seq = Array.isArray(m.sequence) && m.sequence.length ? `<span class="mock-mode-chip">\u21BB ${m.sequence.length}-step sequence</span>` : "";
        const hit = hits[String(m.id)] ? `<span class="mock-hits" title="Hits in this capture">${hits[String(m.id)]}\xD7</span>` : "";
        return `
    <div class="mock-item${m.enabled ? "" : " disabled"}">
      <label class="mock-toggle-wrap" title="${m.enabled ? "Disable" : "Enable"}">
        <input type="checkbox" class="mock-toggle-input" data-id="${m.id}" ${m.enabled ? "checked" : ""} />
        <span class="mock-toggle-track"></span>
      </label>
      <div class="mock-info">
        <div class="mock-pattern" title="${escAttr(m.pattern)}">${escHtml(m.method && m.method !== "ALL" ? m.method + " " : "")}${escHtml(m.pattern)} ${mode}${seq}${hit}</div>
        <div class="mock-meta">${m.status} ${escHtml(m.statusText || "")}${m.delayMs ? ` \xB7 ${m.delayMs}ms` : ""}${cond ? " \xB7 " + cond : ""} \xB7 ${escHtml((m.body || "(empty)").slice(0, 60))}${(m.body || "").length > 60 ? "\u2026" : ""}</div>
      </div>
      <button class="mock-delete" data-id="${m.id}" title="Remove">\xD7</button>
    </div>`;
      }).join("");
      els.mocksList.querySelectorAll(".mock-toggle-input").forEach((cb) => {
        cb.addEventListener("change", () => {
          chrome.runtime.sendMessage({ action: "toggleMock", id: Number(cb.dataset.id), tabId: state.tabId }, (res) => {
            state.mocks = res?.mocks || state.mocks;
            updateMocksChip();
            renderMocksList();
          });
        });
      });
      els.mocksList.querySelectorAll(".mock-delete").forEach((btn) => {
        btn.addEventListener("click", () => {
          chrome.runtime.sendMessage({ action: "removeMock", id: Number(btn.dataset.id), tabId: state.tabId }, (res) => {
            state.mocks = res?.mocks || state.mocks;
            updateMocksChip();
            renderMocksList();
            showToast("Mock removed");
          });
        });
      });
    }
    function saveMock() {
      const pattern = els.mockPattern.value.trim();
      if (!pattern) {
        showToast("URL pattern is required");
        return;
      }
      const method = els.mockMethod.value || "ALL";
      const matchType = els.mockMatchType.value || "contains";
      const status = parseInt(els.mockStatus.value, 10) || 200;
      const statusText = els.mockStatusText.value.trim() || "OK";
      const delayMs = parseInt(els.mockDelay.value, 10) || 0;
      const body = els.mockBody.value.trim();
      let headers = null;
      try {
        const rawH = els.mockHeaders.value.trim();
        if (rawH) headers = JSON.parse(rawH);
      } catch (_) {
        showToast("Headers must be valid JSON");
        return;
      }
      const mode = $("mockMode")?.value || "response";
      const headerMatch = $("mockHeaderMatch")?.value.trim() || "";
      const bodyContains = $("mockBodyContains")?.value.trim() || "";
      let sequence = null;
      try {
        const rawSeq = $("mockSequence")?.value.trim();
        if (rawSeq) {
          sequence = JSON.parse(rawSeq);
          if (!Array.isArray(sequence)) throw new Error("Sequence must be a JSON array");
          sequence = sequence.map((s) => typeof s === "object" && s ? { status: s.status, statusText: s.statusText, body: typeof s.body === "string" ? s.body : JSON.stringify(s.body ?? ""), headers: s.headers, delayMs: s.delayMs, mode: s.mode } : { body: String(s) });
        }
      } catch (_err) {
        showToast("Sequence must be a JSON array of {status, body} steps");
        return;
      }
      chrome.runtime.sendMessage({
        action: "addMock",
        tabId: state.tabId,
        mock: { method, matchType, pattern, status, statusText, delayMs, headers, body, mode, headerMatch, bodyContains, sequence }
      }, (res) => {
        state.mocks = res?.mocks || state.mocks;
        updateMocksChip();
        els.mockPattern.value = "";
        els.mockStatus.value = "200";
        els.mockStatusText.value = "OK";
        els.mockDelay.value = "0";
        els.mockHeaders.value = "";
        els.mockBody.value = "";
        if ($("mockHeaderMatch")) $("mockHeaderMatch").value = "";
        if ($("mockBodyContains")) $("mockBodyContains").value = "";
        if ($("mockSequence")) $("mockSequence").value = "";
        if ($("mockMode")) $("mockMode").value = "response";
        renderMocksList();
        showToast("Mock rule added \u2014 active on matching requests");
        emit("mocksChanged", state.mocks);
      });
    }
    function mockFromRequest(req) {
      if (!req) return;
      const body = req.responseBody == null ? "" : typeof req.responseBody === "string" ? req.responseBody : JSON.stringify(req.responseBody, null, 2);
      const headers = {};
      const ct = req.responseHeaders?.["content-type"];
      if (ct) headers["content-type"] = ct;
      chrome.runtime.sendMessage({
        action: "addMock",
        tabId: state.tabId,
        mock: { method: req.method || "ALL", matchType: "exact", pattern: normUrl(req.url), status: req.statusCode || 200, statusText: req.statusText?.replace(" [MOCK]", "") || "OK", delayMs: 0, headers, body, mode: "response", headerMatch: "", bodyContains: "", sequence: null, fromRequestId: String(req.id) }
      }, (res) => {
        state.mocks = res?.mocks || state.mocks;
        updateMocksChip();
        showToast("Mock created from captured response");
        emit("mocksChanged", state.mocks);
      });
    }
    function visibleWindow(n) {
      const viewH = els.list.clientHeight || 600;
      const top = els.list.scrollTop;
      const start = Math.max(0, Math.floor(top / ROW_H) - 8);
      const end = Math.min(n, Math.ceil((top + viewH) / ROW_H) + 8);
      return [start, end];
    }
    let _countMap = {};
    const _seenReqIds = /* @__PURE__ */ new Set();
    let _seenInitialized = false;
    function renderLiveSparkline() {
      const pulse = $("livePulseDot");
      if (pulse) pulse.classList.toggle("paused", !!state.paused);
      const svg = $("netLiveSpark");
      if (!svg) return;
      const N = 30;
      const BUCKET_SEC = 2;
      const WINDOW_SEC = N * BUCKET_SEC;
      const now = Date.now();
      const okBuckets = new Array(N).fill(0);
      const errBuckets = new Array(N).fill(0);
      for (let i = 0; i < state.all.length; i++) {
        const r = state.all[i];
        if (!r.timestamp) continue;
        const ageSec = Math.floor((now - r.timestamp) / 1e3);
        if (ageSec < 0 || ageSec >= WINDOW_SEC) continue;
        const idx = N - 1 - Math.floor(ageSec / BUCKET_SEC);
        if (r.statusCode >= 400 || r.error) errBuckets[idx]++;
        else okBuckets[idx]++;
      }
      const totals = okBuckets.map((v, i) => v + errBuckets[i]);
      const max = Math.max(1, ...totals);
      const W = 96, H = 20, barW = 2.2, gap = (W - N * barW) / (N - 1);
      let html = "";
      for (let i = 0; i < N; i++) {
        const tot = totals[i];
        const secAgo = (N - 1 - i) * BUCKET_SEC;
        const tip = `${tot} req${tot === 1 ? "" : "s"}${errBuckets[i] ? ` (${errBuckets[i]} err)` : ""} \xB7 ${secAgo === 0 ? "now" : secAgo + "s ago"}`;
        const x = (i * (barW + gap)).toFixed(1);
        if (tot === 0) {
          html += `<rect x="${x}" y="${H - 2}" width="${barW}" height="1.5" rx="0.7" fill="var(--border-strong)" opacity="0.45"><title>${tip}</title></rect>`;
        } else {
          const h = Math.max(2, Math.round(tot / max * (H - 3)));
          const fill = errBuckets[i] > 0 ? "var(--red)" : "var(--accent)";
          html += `<rect x="${x}" y="${H - h}" width="${barW}" height="${h}" rx="1" fill="${fill}" opacity="0.88"><title>${tip}</title></rect>`;
        }
      }
      svg.innerHTML = html;
      const rateEl = $("netLiveRate");
      if (rateEl) {
        const winOk = okBuckets.reduce((a, b) => a + b, 0);
        const winErr = errBuckets.reduce((a, b) => a + b, 0);
        const total60 = winOk + winErr;
        const rps = (total60 / WINDOW_SEC).toFixed(1).replace(/\.0$/, "");
        rateEl.title = `Live throughput (last 1 min): ${total60} req (${rps}/s)${winErr ? `, ${winErr} err` : ""}`;
        rateEl.innerHTML = `${total60}/m${winErr ? ` \xB7 <span class="rate-err">${winErr} err</span>` : ""}`;
      }
    }
    function updatePendingTimers() {
      const nodes = document.querySelectorAll("[data-pending-ts]");
      if (!nodes.length) return;
      const now = Date.now();
      nodes.forEach((el2) => {
        const ts = Number(el2.dataset.pendingTs);
        if (!ts) return;
        const ms = Math.max(0, now - ts);
        el2.textContent = ms >= 1e3 ? `${(ms / 1e3).toFixed(1)}s\u2026` : `${Math.round(ms)}ms\u2026`;
      });
    }
    function pushLiveHud(kind, msg, requestId) {
      const hud = $("liveEventHud");
      if (!hud) return;
      while (hud.children.length >= 3) hud.firstElementChild?.remove();
      const pill = document.createElement("div");
      pill.className = `live-pill ${kind === "alert" ? "alert" : "mock"}`;
      const span = document.createElement("span");
      span.className = "live-pill-msg";
      span.textContent = msg;
      span.title = msg;
      pill.appendChild(span);
      if (requestId != null) {
        const btn = document.createElement("button");
        btn.className = "live-pill-btn";
        btn.textContent = "View";
        btn.onclick = () => {
          if (window.TDMWS?.switchModule) window.TDMWS.switchModule("network");
          state.selectedId = String(requestId);
          state.listHash = "";
          renderList();
          renderDetail();
          pill.remove();
        };
        pill.appendChild(btn);
      }
      hud.appendChild(pill);
      setTimeout(() => pill.remove(), 4200);
    }
    setInterval(() => {
      if (document.visibilityState === "hidden") return;
      if (!state.paused) renderLiveSparkline();
      updatePendingTimers();
    }, 300);
    function renderList() {
      renderLiveSparkline();
      const list = filterRequests();
      state._vlist = list;
      const newHash = list.map(
        (r) => `${r.id}:${r.statusCode ?? ""}:${r.statusText ?? ""}:${r.responseTime ?? ""}:${r.mocked ? 1 : 0}:${isUrlBlocked(r.url) ? 1 : 0}:${state.pinnedIds.has(String(r.id)) ? 1 : 0}:${state.multiSelected.has(String(r.id)) ? 1 : 0}:${state.annotations[String(r.id)] ? 1 : 0}`
      ).join("|") + "|" + state.selectedId + "|" + state.blockedUrls.join(",") + "|" + list.length + "|" + state.all.length + "|" + (state.groupByDomain ? "g" : "f");
      updateBulkBar();
      if (newHash === state.listHash) return;
      state.listHash = newHash;
      _countMap = {};
      state.all.forEach((r) => {
        if (r.type !== "fetch" && r.type !== "xhr") return;
        const key = r.method + "|" + normUrl(r.url);
        _countMap[key] = (_countMap[key] || 0) + 1;
      });
      if (!list.length) {
        if (state.all.length) {
          els.list.innerHTML = `<div class="empty" style="height:auto;padding:48px 20px;">
        <p>No matches</p>
        <small>None of the ${state.all.length} captured items match your active filters.</small>
        <div class="empty-actions"><button class="btn" id="emptyClearFiltersBtn">Reset filters</button></div>
      </div>`;
          $("emptyClearFiltersBtn")?.addEventListener("click", () => {
            if ($("searchBox")) $("searchBox").value = "";
            if ($("methodFilter")) $("methodFilter").value = "";
            if ($("statusFilter")) $("statusFilter").value = "";
            if ($("typeFilter")) $("typeFilter").value = "";
            if ($("ctypeFilter")) $("ctypeFilter").value = "";
            if ($("sizeFilter")) $("sizeFilter").value = "0";
            state.activeFilterChip = "all";
            state.filterToggles?.clear?.();
            $("filterChips")?.querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c.dataset.filter === "all"));
            renderList();
          });
        } else {
          els.list.innerHTML = `<div class="empty" style="height:auto;padding:48px 20px;">
        <p>Waiting for traffic\u2026</p>
        <small>Interact with the inspected page or reload it to capture requests.</small>
        <div class="empty-actions">
          <button class="btn accent" id="emptyReloadTabBtn">\u21BB Reload tab</button>
          <button class="btn" id="emptySwitchTabBtn">Switch tab</button>
          <button class="btn" id="emptyImportHarBtn">Import HAR</button>
        </div>
      </div>`;
          $("emptyReloadTabBtn")?.addEventListener("click", () => {
            if (state.tabId && chrome.tabs?.reload) chrome.tabs.reload(state.tabId);
          });
          $("emptySwitchTabBtn")?.addEventListener("click", () => $("tabSwitchBtn")?.click());
          $("emptyImportHarBtn")?.addEventListener("click", () => $("importHarBtn")?.click());
        }
        return;
      }
      paintList(list);
      if (!_seenInitialized && state.all.length) {
        state.all.forEach((r) => _seenReqIds.add(String(r.id)));
        _seenInitialized = true;
      }
    }
    function updateBulkBar() {
      const bar = $("bulkBar");
      if (!bar) return;
      const n = state.multiSelected.size;
      bar.classList.toggle("hidden", n === 0);
      const label = $("bulkCount");
      if (label) label.textContent = `${n} selected`;
    }
    function paintList(list) {
      const scrollTop = els.list.scrollTop;
      const n = list.length;
      const virtual = !state.groupByDomain && n > VIRTUAL_MIN;
      if (state.groupByDomain) {
        const groups = {};
        list.forEach((r) => {
          const domain = (() => {
            try {
              return new URL(r.url).hostname || "other";
            } catch (_) {
              return r.type || "other";
            }
          })();
          (groups[domain] = groups[domain] || []).push(r);
        });
        const collapsed = state._collapsedGroups || (state._collapsedGroups = /* @__PURE__ */ new Set());
        els.list.innerHTML = Object.entries(groups).map(([domain, items]) => {
          const isCollapsed = collapsed.has(domain);
          const errCount = items.filter((r) => r.statusCode >= 400 || r.error).length;
          const times = items.map((r) => r.responseTime).filter(Boolean);
          const avg = times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : null;
          const header = `<div class="group-header" data-group="${escAttr(domain)}"><span class="group-toggle">${isCollapsed ? "\u25B6" : "\u25BC"}</span><strong>${escHtml(domain)}</strong><span class="group-meta">${items.length} req${errCount ? ` \xB7 <span style="color:var(--s4xx)">\u26A0 ${errCount} err</span>` : ""}${avg != null ? ` \xB7 ${avg}ms avg` : ""}</span></div>`;
          const body = isCollapsed ? "" : items.map(buildItem).join("");
          return header + body;
        }).join("");
        state._vwin = [0, n];
      } else if (virtual) {
        const [start, end] = visibleWindow(n);
        state._vwin = [start, end];
        els.list.innerHTML = `<div class="v-spacer" style="height:${start * ROW_H}px"></div>` + list.slice(start, end).map(buildItem).join("") + `<div class="v-spacer" style="height:${Math.max(0, n - end) * ROW_H}px"></div>`;
      } else {
        els.list.innerHTML = list.map(buildItem).join("");
        state._vwin = [0, n];
      }
      if (state.autoScroll) {
        els.list.scrollTop = els.list.scrollHeight;
      } else {
        els.list.scrollTop = scrollTop;
      }
    }
    function buildItem(r) {
      const countMap = _countMap;
      const sid = String(r.id);
      const isNew = _seenInitialized && !_seenReqIds.has(sid);
      if (isNew) {
        _seenReqIds.add(sid);
        if (r.mocked) pushLiveHud("mock", `\u26A1 Mock hit: ${r.method} ${shortUrl(r.url)}`, sid);
      }
      const active = sid === String(state.selectedId) ? " active" : "";
      const isBlocked = isUrlBlocked(r.url);
      const blocked = isBlocked ? " blocked" : "";
      const pinned = state.pinnedIds.has(sid) ? " pinned" : "";
      const multi = state.multiSelected.has(sid);
      const selBox = `<span class="sel-box${multi ? " checked" : ""}" data-id="${sid}" title="Select (Shift for range)">${multi ? "\u2611" : "\u2610"}</span>`;
      const sClass = statusClassOf(r);
      const sText = statusLabel(r);
      const tMs = r.responseTime != null ? Math.round(r.responseTime) : null;
      const isPending = r.statusCode == null && !r.error && (r.type === "fetch" || r.type === "xhr") && r.timestamp;
      const tClass = tMs == null ? "" : tMs < 100 ? " time-fast" : tMs < 500 ? " time-medium" : " time-slow";
      const tText = tMs != null ? tMs + " ms" : "";
      const pendingBadge = isPending ? `<span class="time-pending" data-pending-ts="${r.timestamp}">${Math.max(0, Date.now() - r.timestamp)}ms\u2026</span>` : "";
      let wsFramesBadge = "";
      if ((r.type === "websocket" || r.type === "sse") && Array.isArray(r.messages) && r.messages.length) {
        const sent = r.messages.filter((m) => m.dir === "out").length;
        const recv = r.messages.length - sent;
        wsFramesBadge = `<span class="ws-frame-badge" title="WebSocket/SSE frames">${sent ? `\u2191${sent} ` : ""}\u2193${recv}</span>`;
      }
      const isDOM = r.type === "dom-event" || r.type === "error";
      const display = isDOM ? escHtml(r.target || r.event || r.url) : escHtml(shortUrl(r.url));
      const titleAttr = escAttr(r.url);
      const key = r.method + "|" + normUrl(r.url);
      const cnt = !isDOM && countMap[key] > 1 ? `<span class="call-count">\xD7${countMap[key]}</span>` : "";
      const blockedChip = isBlocked ? `<span class="blocked-chip">BLOCKED</span>` : "";
      const mockedChip = r.mocked ? `<span class="mocked-chip">MOCK</span>` : "";
      const isCors = isCorsError(r);
      const corsChip = isCors ? `<span class="cors-chip" title="CORS error detected">CORS</span>` : "";
      const pinStar = state.pinnedIds.has(sid) ? "\u2605" : "\u2606";
      const pinBtn = `<button class="pin-btn${state.pinnedIds.has(sid) ? " pinned" : ""}" data-id="${sid}" title="Pin this request">${pinStar}</button>`;
      const bodyLen = typeof r.responseBody === "string" ? r.responseBody.length : r.responseBody != null ? JSON.stringify(r.responseBody).length : 0;
      const sizeText = bodyLen > 1048576 ? (bodyLen / 1048576).toFixed(1) + "MB" : bodyLen > 1024 ? (bodyLen / 1024).toFixed(1) + "KB" : bodyLen > 0 ? bodyLen + "B" : "";
      const note = state.annotations[sid];
      const noteIcon = note ? `<button class="note-btn" data-id="${sid}" title="${escAttr(note)}">\u{1F4DD}</button>` : `<button class="note-btn note-empty" data-id="${sid}" title="Add note">\u270E</button>`;
      const domain = (() => {
        try {
          return new URL(r.url).hostname;
        } catch (_) {
          return "";
        }
      })();
      const favicon = !isDOM && domain && !/^(localhost|127\.0\.0\.1|\[::1\])/.test(domain) ? `<img class="favicon" src="https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=16" width="12" height="12" alt="" loading="lazy" />` : "";
      const redirChip = r.redirected ? `<span class="redir-chip" title="Redirected to ${escAttr(r.finalUrl || "")}">\u21AA 3xx</span>` : "";
      const cacheChip = r.timing?.fromCache ? `<span class="cache-chip" title="Served from browser cache">cache</span>` : "";
      const initName = r.initiator?.file ? r.initiator.file.split("?")[0].split("#")[0].split("/").filter(Boolean).pop() || "" : "";
      const initChip = r.initiator?.file ? `<span class="init-chip" title="${escAttr(r.initiator.stack || r.initiator.file)}">\u27F5 ${escHtml((/\.(m?js|ts|jsx|tsx)$/i.test(initName) ? initName : r.initiator.fn && r.initiator.fn !== "(anonymous)" ? r.initiator.fn + "()" : "inline script").slice(0, 22))}</span>` : "";
      return `<div class="request-item${active}${blocked}${pinned}${multi ? " multi" : ""}${isNew ? " is-new" : ""}" data-id="${sid}">${selBox}${pinBtn}<div class="request-item-body"><div class="request-row">${favicon}<span class="method-badge ${r.method}">${r.method}</span><span class="url-display" title="${titleAttr}">${display}</span>${cnt}<span class="status-badge ${sClass}">${sText}</span>${noteIcon}</div><div class="request-meta"><span>${r.type}</span>${r.event ? `<span>${escHtml(r.event)}</span>` : ""}${tText ? `<span class="${tClass.trim()}">${tText}</span>` : pendingBadge}${wsFramesBadge}${sizeText ? `<span class="size-badge">${sizeText}</span>` : ""}${mockedChip}${blockedChip}${corsChip}${redirChip}${cacheChip}${initChip}</div></div></div>`;
    }
    function pageOriginOf() {
      try {
        return state.tabUrl ? new URL(state.tabUrl).origin : "";
      } catch (_) {
        return "";
      }
    }
    function filterRequests() {
      const rawQ = els.search.value.trim();
      const filtered = applyRequestFilters(state.all, {
        q: rawQ,
        regexSearch: state.regexSearch,
        method: els.method.value,
        status: els.status.value,
        type: els.type.value,
        ctype: $("ctypeFilter")?.value || "",
        size: parseInt($("sizeFilter")?.value || "0", 10) || 0,
        chip: state.activeFilterChip || "all",
        extras: state.chipFilters,
        pageOrigin: pageOriginOf(),
        pinnedIds: state.pinnedIds,
        annotations: state.annotations,
        bodySizeFn: (r) => Lib ? Lib.bodySize(r) : 0,
        statusClassFn: statusClassOf
      });
      if (els.filterStats) {
        els.filterStats.textContent = `${filtered.length} / ${state.all.length} requests`;
      }
      const statsBar = document.getElementById("statsBar");
      if (statsBar && filtered.length) {
        const errCount = filtered.filter((r) => r.statusCode >= 400 || r.error || r.type === "error").length;
        const times = filtered.map((r) => r.responseTime).filter((v) => v != null && v > 0);
        const p = Lib ? Lib.percentiles(times) : { avg: null, p50: null, p90: null, p95: null, p99: null };
        const totalBytes = filtered.reduce((sum, r) => sum + (Lib ? Lib.bodySize(r) : 0), 0);
        const fmtBytes = totalBytes > 1048576 ? (totalBytes / 1048576).toFixed(1) + " MB" : totalBytes > 1024 ? (totalBytes / 1024).toFixed(1) + " KB" : totalBytes > 0 ? totalBytes + " B" : "\u2014";
        const errPct = filtered.length ? Math.round(errCount / filtered.length * 100) : 0;
        const ms = (v) => v != null ? v + "ms" : "\u2014";
        statsBar.innerHTML = `<span>${filtered.length} req</span><span class="${errCount ? "stat-bad" : ""}">Errors ${errCount} (${errPct}%)</span><span>Avg ${ms(p.avg)}</span><span>P50 ${ms(p.p50)}</span><span>P90 ${ms(p.p90)}</span><span>P95 ${ms(p.p95)}</span><span>P99 ${ms(p.p99)}</span><span>Size ${fmtBytes}</span>`;
        statsBar.style.display = "";
      } else if (statsBar) {
        statsBar.style.display = "none";
      }
      return filtered;
    }
    let _lastDetailKey = "";
    function renderDetail() {
      const req = state.all.find((r) => String(r.id) === String(state.selectedId));
      if (!req) {
        els.detailEmpty.style.display = "flex";
        els.detailView.classList.add("hidden");
        _lastDetailKey = "";
        return;
      }
      els.detailEmpty.style.display = "none";
      els.detailView.classList.remove("hidden");
      const bodySig = typeof req.responseBody === "string" ? req.responseBody.length : JSON.stringify(req.responseBody || "").length;
      const detailKey = `${req.id}_${state.tab}_${req.timestamp}_${req.responseTime}_${req.statusCode}_${bodySig}_${state.masking ? 1 : 0}_${state.responseSubView}_${state.snippetLang}_${state.storageSubTab}_${req._seq || 0}`;
      if (_lastDetailKey === detailKey && els.tabPanels.children.length > 0) {
        return;
      }
      const savedPanelScrollTop = els.tabPanels.scrollTop;
      const savedCodeScrollTop = els.tabPanels.querySelector(".code")?.scrollTop || 0;
      _lastDetailKey = detailKey;
      els.detailMethod.textContent = req.method;
      els.detailMethod.className = "method-badge " + req.method;
      els.detailUrl.textContent = req.url;
      els.detailUrl.title = req.url;
      const isNetwork = req.type === "fetch" || req.type === "xhr";
      const isBlocked = isUrlBlocked(req.url);
      if (isNetwork) {
        const blockLabel = isBlocked ? "Unblock URL" : "Block URL";
        const blockClass = isBlocked ? "unblock" : "block";
        const normPattern = normUrl(req.url);
        els.detailActions.innerHTML = `
      <button class="action-btn copy-curl-btn" data-action="copyCurl" title="Copy ready-to-run cURL command for Postman">\u{1F4CB} Copy cURL</button>
      <button class="action-btn recall" data-action="recall">\u25B6 Recall</button>
      <button class="action-btn edit" data-action="edit">\u270E Edit</button>
      <button class="action-btn" data-action="mock">\u26A1 Mock</button>
      <button class="action-btn" data-action="mockFixture" title="Create a mock rule that replays this exact response">\u{1F4E6} Mock from response</button>
      <button class="action-btn" data-action="collection" title="Save into an API Workspace collection">\u2795 Collection</button>
      <button class="action-btn ai-action" data-action="ai" title="Ask STARAGENT with compact RAG & Web context">\u26A1 Ask STARAGENT</button>
      <button class="action-btn ai-action" data-action="aiMock">\u2726 AI Mock</button>
      <button class="action-btn ${blockClass}" data-action="${isBlocked ? "unblock" : "block"}" data-url="${escAttr(req.url)}">${blockLabel}</button>`;
        els.detailActions.dataset.normPattern = normPattern;
        els.detailActions.querySelectorAll(".action-btn").forEach((btn) => {
          btn.addEventListener("click", () => handleAction(btn.dataset.action, req));
        });
      } else {
        els.detailActions.innerHTML = '<button class="action-btn ai-action" data-action="ai" title="Ask STARAGENT with compact RAG & Web context">\u26A1 Ask STARAGENT</button>';
        els.detailActions.querySelector('[data-action="ai"]').addEventListener("click", () => askAiAboutRequest(req));
      }
      const isWS = req.type === "websocket" || req.type === "sse";
      const isDOM = req.type === "dom-event" || req.type === "error";
      const isGQL = isGraphQL(req);
      els.tabs.querySelectorAll(".tab").forEach((t) => {
        const name = t.dataset.tab;
        if (isWS) t.hidden = name === "snippets" || name === "graphql" || name === "timing" || name === "security";
        else if (isDOM) t.hidden = name === "response" || name === "snippets" || name === "messages" || name === "graphql" || name === "jwt" || name === "types" || name === "timing" || name === "security";
        else t.hidden = name === "messages" || name === "graphql" && !isGQL;
      });
      const current = els.tabs.querySelector(`.tab[data-tab="${state.tab}"]`);
      if (!current || current.hidden) {
        state.tab = "request";
        els.tabs.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.dataset.tab === "request"));
      }
      let html = "";
      if (state.tab === "request") html = tabRequest(req);
      else if (state.tab === "response") html = tabResponse(req);
      else if (state.tab === "jwt") html = tabJwt(req);
      else if (state.tab === "types") html = tabTypes(req);
      else if (state.tab === "graphql") html = tabGraphQL(req);
      else if (state.tab === "snippets") html = tabSnippets(req);
      else if (state.tab === "waterfall") html = tabWaterfall();
      else if (state.tab === "runner") html = tabRunner();
      else if (state.tab === "storage") html = tabStorage();
      else if (state.tab === "messages") html = tabMessages(req);
      else if (state.tab === "aiChat") html = tabAiChat();
      else if (state.tab === "timing") html = tabTiming(req);
      else if (state.tab === "security") html = tabSecurity(req);
      els.tabPanels.innerHTML = html;
      bindCopyButtons();
      bindTabEvents();
      if (state.panelFind) applyPanelFind();
      els.tabPanels.scrollTop = savedPanelScrollTop;
      const codeEl = els.tabPanels.querySelector(".code");
      if (codeEl) codeEl.scrollTop = savedCodeScrollTop;
      emit("detail", req);
    }
    function tabTiming(r) {
      const t = r.timing;
      let bars = "";
      if (t) {
        const phases = [["DNS", t.dns, "#2565cc"], ["TCP", t.tcp, "#0f766e"], ["TLS", t.tls, "#7330e8"], ["Waiting (TTFB)", t.ttfb, "#c97f10"], ["Download", t.download, "#1e9e57"]];
        const total = Math.max(1, phases.reduce((a, p) => a + (p[1] || 0), 0));
        bars = `<div class="timing-bars">${phases.map(([name, v, color]) => `<div class="timing-row"><span class="timing-name">${name}</span><div class="timing-track"><div class="timing-bar" style="width:${Math.max(1, (v || 0) / total * 100).toFixed(1)}%;background:${color}"></div></div><span class="timing-val">${v != null ? v + " ms" : "\u2014"}</span></div>`).join("")}</div>`;
      }
      const summary = kvBlock({
        "Total (hook)": r.responseTime != null ? Math.round(r.responseTime) + " ms" : "\u2014",
        "Total (resource timing)": t ? t.total + " ms" : "n/a (cross-origin without Timing-Allow-Origin, or not yet available)",
        Protocol: t?.protocol || "",
        "Transfer size": t ? Lib.fmtBytes(t.transferSize) : "",
        "Encoded body": t ? Lib.fmtBytes(t.encodedBodySize) : "",
        "Decoded body": t ? Lib.fmtBytes(t.decodedBodySize) : "",
        Compression: t ? t.compressed ? `yes (${Math.round((1 - t.encodedBodySize / Math.max(1, t.decodedBodySize)) * 100)}% saved, ${r.responseHeaders?.["content-encoding"] || "encoding unknown"})` : "no" : r.responseHeaders?.["content-encoding"] || "",
        "From cache": t ? t.fromCache ? "yes" : "no" : r.responseHeaders?.["x-cache"] || r.responseHeaders?.["cf-cache-status"] || "",
        "Cache-Control": r.responseHeaders?.["cache-control"] || "",
        ETag: r.responseHeaders?.etag || ""
      });
      const redirect = r.redirected ? kvBlock({ "Redirected": "yes", "Final URL": r.finalUrl || "", "Response type": r.responseType || "" }) : `<div class="code">No redirect (response.redirected = false)</div>`;
      const init = r.initiator ? `${kvBlock({ Function: r.initiator.fn, File: r.initiator.file, Line: r.initiator.line != null ? `${r.initiator.line}:${r.initiator.col}` : "" })}<div class="code" style="margin-top:6px">${escHtml(r.initiator.stack || "")}</div>` : `<div class="code">(initiator not captured \u2014 enable "Capture initiator" in Settings, or the call came from native code)</div>`;
      return section("Timing Breakdown", (bars || '<div class="code">Resource timing not available for this request.</div>') + summary) + section("Redirect Chain", redirect) + section("Initiator (call site)", init);
    }
    function tabSecurity(r) {
      if (!Lib) return section("Security", '<div class="code">Library not loaded</div>');
      const findings = Lib.checkSecurityHeaders(r.responseHeaders, r.url);
      const headerHtml = findings.length ? `<table class="sec-table"><thead><tr><th>Severity</th><th>Finding</th><th>Fix</th></tr></thead><tbody>${findings.map((f) => `<tr><td><span class="sev sev-${f.severity}">${f.severity}</span></td><td><strong>${escHtml(f.title)}</strong><div class="sec-detail">${escHtml(f.detail)}</div></td><td><code>${escHtml(f.fix)}</code></td></tr>`).join("")}</tbody></table>` : '<div class="code">\u2713 No header issues detected</div>';
      const bodyText = typeof r.responseBody === "string" ? r.responseBody : r.responseBody != null ? JSON.stringify(r.responseBody) : "";
      const reqText = [JSON.stringify(r.requestHeaders || {}), typeof r.requestBody === "string" ? r.requestBody : JSON.stringify(r.requestBody || ""), r.url].join("\n");
      const sens = [...Lib.detectSensitiveData(reqText).map((s) => ({ ...s, where: "request" })), ...Lib.detectSensitiveData(bodyText).map((s) => ({ ...s, where: "response" }))].filter((s) => s.severity !== "info");
      const sensHtml = sens.length ? `<table class="sec-table"><thead><tr><th>Severity</th><th>Type</th><th>Where</th><th>Value</th></tr></thead><tbody>${sens.slice(0, 50).map((s) => `<tr><td><span class="sev sev-${s.severity}">${s.severity}</span></td><td>${escHtml(s.type)}</td><td>${s.where}</td><td><code>${escHtml(s.masked)}</code></td></tr>`).join("")}</tbody></table>` : '<div class="code">\u2713 No secrets / PII patterns detected</div>';
      let contractHtml = '<div class="code">Load an OpenAPI spec in API Workspace \u2192 Contract to validate this response against it.</div>';
      if (state.openapiSpec) {
        const v = Lib.contractValidate(state.openapiSpec, r);
        contractHtml = v.matched ? v.errors.length ? `<div class="error-banner">${v.errors.length} schema violation${v.errors.length > 1 ? "s" : ""} for ${escHtml(v.template)}</div><ul class="plain-list">${v.errors.slice(0, 40).map((e) => `<li><code>${escHtml(e.path)}</code> \u2014 ${escHtml(e.message)}</li>`).join("")}</ul>` : `<div class="code">\u2713 Matches ${escHtml(v.template)}${v.note ? " \u2014 " + escHtml(v.note) : ""}</div>` : `<div class="code">${escHtml(v.errors[0]?.message || "No match")}</div>`;
      }
      return section("Security Headers", headerHtml) + section("Sensitive Data Scan", sensHtml) + section("OpenAPI Contract", contractHtml);
    }
    function bindCopyButtons() {
      els.tabPanels.querySelectorAll(".copy-float").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const text = btn.dataset.copy || btn.parentElement?.querySelector(".code")?.innerText || "";
          if (text) {
            navigator.clipboard.writeText(text).then(() => {
              btn.textContent = "\u2713 Copied!";
              btn.classList.add("copied");
              setTimeout(() => {
                btn.textContent = "Copy";
                btn.classList.remove("copied");
              }, 1500);
            }).catch(() => {
              showToast("Copy failed");
            });
          }
        });
      });
    }
    function fallbackCopyText(text) {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
      } catch (_) {
      }
      document.body.removeChild(ta);
    }
    function handleAction(action, req) {
      if (action === "copyCurl") {
        const curl = buildCurl(req);
        const notify = () => showToast("\u2713 cURL copied to clipboard! (Ready for Postman Import)");
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(curl).then(notify).catch(() => {
            fallbackCopyText(curl);
            notify();
          });
        } else {
          fallbackCopyText(curl);
          notify();
        }
      } else if (action === "recall") {
        openEditModal(req, false);
      } else if (action === "edit") {
        openEditModal(req, true);
      } else if (action === "mock") {
        openMocksModal(normUrl(req.url));
      } else if (action === "mockFixture") {
        mockFromRequest(req);
      } else if (action === "collection") {
        emit("addToCollection", [req]);
      } else if (action === "ai") {
        askAiAboutRequest(req);
      } else if (action === "aiMock") {
        askAiAboutRequest(req, "mock");
      } else if (action === "block") {
        chrome.runtime.sendMessage({ action: "blockUrl", url: req.url }, (res) => {
          state.blockedUrls = res?.blockedUrls || state.blockedUrls;
          showToast("URL blocked \u2014 future requests suppressed");
          state.listHash = "";
          renderList();
          renderDetail();
        });
      } else if (action === "unblock") {
        chrome.runtime.sendMessage({ action: "unblockUrl", url: req.url }, (res) => {
          state.blockedUrls = res?.blockedUrls || state.blockedUrls;
          showToast("URL unblocked");
          state.listHash = "";
          renderList();
          renderDetail();
        });
      }
    }
    function redactHeaders(headers) {
      const keep = ["content-type", "status", "accept", "x-request-id", "content-length"];
      const safe = {};
      Object.entries(headers || {}).forEach(([key, value]) => {
        const lk = key.toLowerCase();
        if (/authorization|cookie|set-cookie|proxy-authorization|x-api-key/i.test(key)) {
          safe[key] = "[redacted]";
        } else if (keep.includes(lk) || lk.startsWith("x-")) {
          safe[key] = value;
        }
      });
      return safe;
    }
    function prunePayloadForAi(payload, maxLen = 800) {
      if (payload == null) return null;
      if (typeof payload === "string") {
        try {
          const parsed = JSON.parse(payload);
          return prunePayloadForAi(parsed, maxLen);
        } catch (_) {
          return payload.length > maxLen ? payload.slice(0, maxLen) + "...[truncated]" : payload;
        }
      }
      if (Array.isArray(payload)) {
        if (payload.length <= 2) {
          return payload.map((item) => prunePayloadForAi(item, Math.floor(maxLen / 2)));
        }
        const sample = prunePayloadForAi(payload[0], 250);
        return {
          _type: `Array(${payload.length} items)`,
          sample_item: sample
        };
      }
      if (typeof payload === "object") {
        const pruned = {};
        const priorityKeys = ["error", "message", "code", "status", "statusCode", "errors", "detail", "reason"];
        for (const key of priorityKeys) {
          if (key in payload) pruned[key] = payload[key];
        }
        for (const [k, v] of Object.entries(payload)) {
          if (k in pruned) continue;
          if (Array.isArray(v)) {
            pruned[k] = `[Array(${v.length})]`;
          } else if (typeof v === "object" && v !== null) {
            const subKeys = Object.keys(v);
            pruned[k] = subKeys.length > 4 ? `{${subKeys.slice(0, 4).join(", ")}, ...}` : v;
          } else {
            pruned[k] = v;
          }
        }
        const jsonStr = JSON.stringify(pruned);
        if (jsonStr.length > maxLen) {
          return jsonStr.slice(0, maxLen) + "...[truncated]";
        }
        return pruned;
      }
      return payload;
    }
    function aiRequestData(req) {
      return {
        method: req.method,
        url: req.url,
        statusCode: req.statusCode,
        statusText: req.statusText,
        responseTime: req.responseTime ? `${req.responseTime}ms` : void 0,
        error: req.error || void 0,
        requestHeaders: redactHeaders(req.requestHeaders),
        requestBody: prunePayloadForAi(req.requestBody, 500),
        responseBody: prunePayloadForAi(req.responseBody, 700)
      };
    }
    function redactForAi(text) {
      if (state.settings?.aiRedactPII === false || !Lib) return text;
      return Lib.redactPII(text);
    }
    function askAiAboutRequest(req, mode = "explain") {
      const task = mode === "mock" ? "Create a realistic mock response for this captured request. Return valid JSON first, then briefly explain the shape and any assumptions." : "Explain what this captured event is doing, identify bugs or suspicious behavior, and suggest concrete debugging or improvement steps.";
      const prompt2 = task + "\n\nCaptured Request Evidence (Pruned < 300 tokens):\n" + redactForAi(JSON.stringify(aiRequestData(req), null, 2));
      chrome.runtime.sendMessage({ action: "openAiContext", tabId: state.tabId, prompt: prompt2 }, (res) => {
        if (chrome.runtime.lastError || !res?.ok) showToast("Open the target page before using AI");
      });
    }
    function askAiAboutPage() {
      const prompt2 = "Help me analyze the current page and its captured network activity. Explain the most important behavior, errors, and useful next debugging steps. Current page URL: " + (state.tabUrl || "(unknown)");
      chrome.runtime.sendMessage({ action: "openAiContext", tabId: state.tabId, prompt: prompt2, includePageContext: true }, (res) => {
        if (chrome.runtime.lastError || !res?.ok) showToast("Open the target page before using AI");
      });
    }
    function openEditModal(req, editMode) {
      els.modalTitle.textContent = editMode ? "Edit & Replay" : "Replay Request";
      els.editMethod.value = req.method;
      els.editUrl.value = applyEnvVars(req.url);
      try {
        const rawHeaders = req.requestHeaders && Object.keys(req.requestHeaders).length ? JSON.stringify(req.requestHeaders, null, 2) : "";
        els.editHeaders.value = applyEnvVars(rawHeaders);
      } catch (_) {
        els.editHeaders.value = "";
      }
      try {
        const rawBody = req.requestBody != null ? typeof req.requestBody === "string" ? req.requestBody : JSON.stringify(req.requestBody, null, 2) : "";
        els.editBody.value = applyEnvVars(rawBody);
      } catch (_) {
        els.editBody.value = "";
      }
      const ro = !editMode;
      els.editMethod.disabled = ro;
      els.editUrl.disabled = ro;
      els.editHeaders.disabled = ro;
      els.editBody.disabled = ro;
      els.replayResult.classList.add("hidden");
      els.replayResult.innerHTML = "";
      els.editModal.classList.remove("hidden");
    }
    function closeEditModal() {
      els.editModal.classList.add("hidden");
    }
    async function sendEditedRequest() {
      const method = els.editMethod.value.trim().toUpperCase();
      let url = els.editUrl.value.trim();
      if (!url) {
        showToast("URL is required");
        return;
      }
      if (!/^https?:\/\//i.test(url)) {
        const base = state.tabUrl || null;
        if (!base) {
          showToast("Cannot resolve relative URL \u2014 no page origin known");
          return;
        }
        try {
          url = new URL(url, base).href;
        } catch (_) {
          showToast("Invalid URL");
          return;
        }
      }
      let headers = {};
      try {
        const raw = els.editHeaders.value.trim();
        if (raw) headers = JSON.parse(raw);
      } catch (_) {
        showToast("Headers must be valid JSON");
        return;
      }
      const bodyRaw = els.editBody.value.trim();
      const opts = { method };
      if (Object.keys(headers).length) opts.headers = headers;
      if (bodyRaw && !["GET", "HEAD"].includes(method)) opts.body = bodyRaw;
      els.modalSend.textContent = "Sending\u2026";
      els.modalSend.disabled = true;
      els.replayResult.classList.add("hidden");
      if (els.editInTab.checked && state.tabId) {
        chrome.runtime.sendMessage({
          action: "executeInTab",
          tabId: state.tabId,
          fetchArgs: [url, opts]
        }, (res) => {
          els.modalSend.innerHTML = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22,2 15,22 11,13 2,9"/></svg> Send`;
          els.modalSend.disabled = false;
          if (!res?.ok || !res.result) {
            els.replayResult.innerHTML = `<div class="replay-status fail">Tab Execution Error: ${escHtml(res?.error || "Failed")}</div>`;
          } else {
            const r = res.result;
            const statusClass = r.ok ? "ok" : "fail";
            let pretty = r.text;
            try {
              const t = r.text.trim();
              if (t[0] === "{" && t.endsWith("}") || t[0] === "[" && t.endsWith("]"))
                pretty = JSON.stringify(JSON.parse(t), null, 2);
            } catch (_) {
            }
            els.replayResult.innerHTML = `<div class="replay-status ${statusClass}">${r.status} ${r.statusText} \u2014 ${r.elapsed} ms (Executed in Tab Context)</div>${escHtml(pretty)}`;
          }
          els.replayResult.classList.remove("hidden");
        });
        return;
      }
      try {
        const t0 = performance.now();
        const res = await fetch(url, opts);
        const elapsed = Math.round(performance.now() - t0);
        const text = await res.text();
        let pretty = text;
        try {
          const t = text.trim();
          if (t[0] === "{" && t.endsWith("}") || t[0] === "[" && t.endsWith("]"))
            pretty = JSON.stringify(JSON.parse(t), null, 2);
        } catch (_) {
        }
        const statusClass = res.ok ? "ok" : "fail";
        els.replayResult.innerHTML = `<div class="replay-status ${statusClass}">${res.status} ${res.statusText} \u2014 ${elapsed} ms</div>${escHtml(pretty)}`;
        els.replayResult.classList.remove("hidden");
      } catch (_err) {
        els.replayResult.innerHTML = `<div class="replay-status fail">Error: ${escHtml(String(err))}</div>`;
        els.replayResult.classList.remove("hidden");
      } finally {
        els.modalSend.innerHTML = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22,2 15,22 11,13 2,9"/></svg> Send`;
        els.modalSend.disabled = false;
      }
    }
    function tabRequest(r) {
      if (r.type === "dom-event") return tabDomEvent(r);
      if (r.type === "error") return tabError(r);
      const head = kvBlock({
        URL: r.url,
        Method: r.method,
        Type: r.type,
        ...r.mocked ? { Mocked: "yes" } : {},
        Time: r.timestamp ? new Date(r.timestamp).toLocaleTimeString() : ""
      });
      const headers = kvBlock(r.requestHeaders || {});
      const body = r.requestBody != null ? maybeMask(fmtBody(r.requestBody)) : "(none)";
      const urlObj = tryUrl(r.url);
      const query = urlObj && [...urlObj.searchParams.keys()].length ? kvBlock(Object.fromEntries([...urlObj.searchParams.entries()].map(([k, v]) => [k, maybeMask(v)]))) : "";
      return section("General", head) + (query ? section("Query Parameters", query) : "") + section("Request Headers", headers) + section("Request Body", `<div class="code-wrap"><button class="copy-float" data-copy="${escAttr(body)}">Copy</button><div class="code">${escHtml(body)}</div></div>`);
    }
    function tabDomEvent(r) {
      const head = kvBlock({
        Event: r.event,
        Target: r.target,
        Page: r.url,
        Time: r.timestamp ? new Date(r.timestamp).toLocaleTimeString() : ""
      });
      return section("Event", head) + section("Detail", kvBlock(r.detail || {}));
    }
    function tabError(r) {
      const errorHtml = `<div class="error-banner">${escHtml(r.error || "Unknown error")}</div>`;
      const head = kvBlock({
        Event: r.event,
        Page: r.url,
        Time: r.timestamp ? new Date(r.timestamp).toLocaleTimeString() : ""
      });
      return section("Error", errorHtml) + section("Context", head) + section("Detail", kvBlock(r.detail || {})) + section("Stack Trace", `<div class="code">${escHtml(r.stack || "(no stack trace)")}</div>`);
    }
    function tabResponse(r) {
      const corsPanel = buildCorsPanel(r);
      const subview = state.responseSubView || "pretty";
      const tMs = r.responseTime != null ? Math.round(r.responseTime) : null;
      const tClass = tMs == null ? "" : tMs < 100 ? "time-fast" : tMs < 500 ? "time-medium" : "time-slow";
      const tLabel = tMs != null ? `<span class="${tClass}">${tMs} ms</span>` : "\u2014";
      const head = kvBlock({
        Status: r.statusCode ? `${r.statusCode} ${r.statusText || ""}` : r.error ? "Error" : "Pending",
        ...r.error ? { Error: r.error } : {}
      }).replace("</div>", `<span class="k">Time:</span><span class="v">${tLabel}</span></div>`);
      const headers = kvBlock(r.responseHeaders || {});
      const subviewBar = `
    <div class="subview-bar">
      <button class="subview-btn ${subview === "pretty" ? "active" : ""}" data-subview="pretty">Pretty</button>
      <button class="subview-btn ${subview === "raw" ? "active" : ""}" data-subview="raw">Raw</button>
      <button class="subview-btn ${subview === "tree" ? "active" : ""}" data-subview="tree">JSON Tree</button>
      <button class="subview-btn ${subview === "xml" ? "active" : ""}" data-subview="xml">XML</button>
      <button class="subview-btn ${subview === "preview" ? "active" : ""}" data-subview="preview">Visual Preview</button>
      <button class="btn download-raw-btn" style="margin-left:auto; height:22px; font-size:10px;">\u{1F4BE} Download Raw</button>
    </div>
  `;
      let bodyContent = "";
      const rawBody = maybeMask(r.responseBody != null ? typeof r.responseBody === "object" ? JSON.stringify(r.responseBody, null, 2) : String(r.responseBody) : r.statusCode != null ? "(empty)" : "(pending\u2026)");
      if (subview === "tree") {
        bodyContent = tabJsonTree(r);
      } else if (subview === "xml") {
        bodyContent = `<div class="code-wrap"><button class="copy-float" data-copy="${escAttr(rawBody)}">Copy</button><div class="code">${escHtml(prettyXml(rawBody))}</div></div>`;
      } else if (subview === "raw") {
        bodyContent = `<div class="code-wrap"><button class="copy-float" data-copy="${escAttr(rawBody)}">Copy</button><div class="code" style="white-space:pre-wrap;">${escHtml(rawBody)}</div></div>`;
      } else if (subview === "preview") {
        const ct = String(r.responseHeaders?.["content-type"] || "").toLowerCase();
        const isSvg = ct.includes("svg") || typeof r.responseBody === "string" && r.responseBody.trim().startsWith("<svg");
        const isImg = ct.includes("image/") || /\.(png|jpe?g|gif|webp|svg|ico)$/i.test(r.url);
        const isHtml = ct.includes("text/html") || typeof r.responseBody === "string" && /<(!doctype|html|body)/i.test(r.responseBody);
        if (isSvg && typeof r.responseBody === "string") {
          bodyContent = `<div class="visual-preview-container"><div style="width:100%; max-width:480px;">${r.responseBody}</div></div>`;
        } else if (isImg) {
          bodyContent = `<div class="visual-preview-container"><img class="visual-preview-img" src="${escAttr(r.url)}" alt="Preview" /></div>`;
        } else if (isHtml && typeof r.responseBody === "string") {
          bodyContent = `<div class="visual-preview-container" style="padding:0; overflow:hidden;"><iframe sandbox="allow-same-origin" srcdoc="${escAttr(r.responseBody)}" style="width:100%; height:320px; border:none;"></iframe></div>`;
        } else {
          bodyContent = `<div class="empty" style="padding:24px;"><p>No visual preview available for Content-Type: ${escHtml(ct || "unknown")}</p><small>Switch to Pretty, Raw, or JSON Tree above.</small></div>`;
        }
      } else {
        bodyContent = `<div class="code-wrap"><button class="copy-float" data-copy="${escAttr(rawBody)}">Copy</button><div class="code">${escHtml(rawBody)}</div></div>`;
      }
      return (corsPanel ? corsPanel : "") + section("Summary", head) + section("Response Headers", headers) + section("Response Body", subviewBar + bodyContent);
    }
    function decodeJwt(tokenStr) {
      if (!tokenStr || typeof tokenStr !== "string") return null;
      const clean = tokenStr.replace(/^Bearer\s+/i, "").trim();
      const parts = clean.split(".");
      if (parts.length < 2) return null;
      try {
        const b64Decode = (str) => {
          let b64 = str.replace(/-/g, "+").replace(/_/g, "/");
          while (b64.length % 4) b64 += "=";
          return decodeURIComponent(atob(b64).split("").map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2)).join(""));
        };
        const header = JSON.parse(b64Decode(parts[0]));
        const payload = JSON.parse(b64Decode(parts[1]));
        return { token: clean, header, payload };
      } catch (_) {
        return null;
      }
    }
    function findJwtInRequest(req) {
      if (!req) return null;
      const authHeader = req.requestHeaders?.["authorization"] || req.requestHeaders?.["Authorization"];
      if (authHeader && authHeader.includes(".")) {
        const d = decodeJwt(authHeader);
        if (d) return { ...d, source: "Request Header (Authorization)" };
      }
      for (const [k, v] of Object.entries(req.requestHeaders || {})) {
        if (/token|jwt|auth/i.test(k) && typeof v === "string" && v.includes(".")) {
          const d = decodeJwt(v);
          if (d) return { ...d, source: `Request Header (${k})` };
        }
      }
      for (const [k, v] of Object.entries(req.responseHeaders || {})) {
        if (/token|jwt|auth/i.test(k) && typeof v === "string" && v.includes(".")) {
          const d = decodeJwt(v);
          if (d) return { ...d, source: `Response Header (${k})` };
        }
      }
      if (req.responseBody && typeof req.responseBody === "object") {
        const keys = ["token", "access_token", "accessToken", "id_token", "idToken", "jwt", "refreshToken"];
        for (const k of keys) {
          if (typeof req.responseBody[k] === "string" && req.responseBody[k].includes(".")) {
            const d = decodeJwt(req.responseBody[k]);
            if (d) return { ...d, source: `Response Body JSON (${k})` };
          }
        }
      }
      return null;
    }
    function tabJwt(r) {
      let detected = findJwtInRequest(r);
      if (!detected && state.customJwtToken) {
        const d = decodeJwt(state.customJwtToken);
        if (d) detected = { ...d, source: "Manually Entered Token" };
      }
      let html = `
    <div style="margin-bottom:12px; display:flex; gap:8px;">
      <input type="text" id="jwtCustomInput" class="field-input" placeholder="Paste any JWT (eyJhbGciOi...) here to inspect" style="flex:1;" value="${escAttr(detected?.token || "")}" />
      <button class="btn accent" id="jwtDecodeCustomBtn">Decode Token</button>
    </div>
  `;
      if (!detected) {
        html += `<div class="empty" style="padding:32px;"><p>No JWT Token detected in this request</p><small>Paste a JWT in the box above to inspect its headers, claims, and expiry status.</small></div>`;
        return section("JSON Web Token (JWT) Inspector", html);
      }
      const p = detected.payload || {};
      const h = detected.header || {};
      let statusBanner = "";
      if (p.exp) {
        const expDate = new Date(p.exp * 1e3);
        const now = Date.now();
        const diffMs = expDate.getTime() - now;
        if (diffMs > 0) {
          const mins = Math.floor(diffMs / 6e4);
          const hrs = Math.floor(mins / 60);
          const rem = hrs > 0 ? `${hrs}h ${mins % 60}m` : `${mins}m`;
          statusBanner = `<div class="jwt-status-banner valid">
        <span>\u{1F7E2} <strong>TOKEN VALID</strong> (Expires in ${rem})</span>
        <span>${expDate.toLocaleString()}</span>
      </div>`;
        } else {
          const pastMins = Math.floor(Math.abs(diffMs) / 6e4);
          statusBanner = `<div class="jwt-status-banner expired">
        <span>\u{1F534} <strong>TOKEN EXPIRED</strong> (${pastMins}m ago)</span>
        <span>${expDate.toLocaleString()}</span>
      </div>`;
        }
      } else {
        statusBanner = `<div class="jwt-status-banner valid"><span>\u26AA <strong>NO EXPIRATION CLAIM</strong> (Never expires)</span></div>`;
      }
      const standardClaims = [
        { key: "sub", desc: "Subject (User ID)", val: p.sub },
        { key: "iss", desc: "Issuer", val: p.iss },
        { key: "aud", desc: "Audience", val: p.aud },
        { key: "iat", desc: "Issued At", val: p.iat ? new Date(p.iat * 1e3).toLocaleString() : null },
        { key: "exp", desc: "Expiration Time", val: p.exp ? new Date(p.exp * 1e3).toLocaleString() : null },
        { key: "email", desc: "Email", val: p.email },
        { key: "roles", desc: "Roles / Scopes", val: p.roles || p.role || p.scope }
      ].filter((c) => c.val != null);
      const claimsTable = standardClaims.length ? `
    <table class="jwt-claims-table">
      <thead><tr><th>Claim</th><th>Description</th><th>Value</th></tr></thead>
      <tbody>
        ${standardClaims.map((c) => `<tr><td class="jwt-claim-key">${escHtml(c.key)}</td><td>${escHtml(c.desc)}</td><td><strong>${escHtml(String(c.val))}</strong></td></tr>`).join("")}
      </tbody>
    </table>
  ` : "";
      html += `
    <div class="jwt-card">
      <div style="margin-bottom:8px; font-size:10.5px; color:var(--text-3);">Detected in: <strong>${escHtml(detected.source)}</strong></div>
      ${statusBanner}
      ${claimsTable}
    </div>
    <div style="margin-top:10px;">
      <details class="section" open>
        <summary><span class="section-chevron">\u25BC</span>Decoded Payload (Claims)</summary>
        <div class="code-wrap"><button class="copy-float" data-copy="${escAttr(JSON.stringify(p, null, 2))}">Copy</button><div class="code">${escHtml(JSON.stringify(p, null, 2))}</div></div>
      </details>
      <details class="section">
        <summary><span class="section-chevron">\u25B6</span>Decoded Header</summary>
        <div class="code-wrap"><button class="copy-float" data-copy="${escAttr(JSON.stringify(h, null, 2))}">Copy</button><div class="code">${escHtml(JSON.stringify(h, null, 2))}</div></div>
      </details>
    </div>
  `;
      return section("JSON Web Token (JWT) Inspector", html);
    }
    function generateTypeScript(val, rootName = "RootResponse") {
      const interfaces = [];
      function toInterface(obj, name) {
        if (obj === null || typeof obj !== "object") return "any";
        if (Array.isArray(obj)) {
          if (!obj.length) return "any[]";
          const itemType = toInterface(obj[0], name + "Item");
          return itemType.includes(" ") ? `(${itemType})[]` : `${itemType}[]`;
        }
        const lines = [];
        for (const [k, v] of Object.entries(obj)) {
          const safeKey = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? k : JSON.stringify(k);
          const subName = name + k.charAt(0).toUpperCase() + k.slice(1).replace(/[^a-zA-Z0-9_$]/g, "");
          if (v === null) {
            lines.push(`  ${safeKey}?: any;`);
          } else if (Array.isArray(v)) {
            if (!v.length) {
              lines.push(`  ${safeKey}: any[];`);
            } else if (typeof v[0] === "object" && v[0] !== null) {
              toInterface(v[0], subName + "Item");
              lines.push(`  ${safeKey}: ${subName}Item[];`);
            } else {
              lines.push(`  ${safeKey}: ${typeof v[0]}[];`);
            }
          } else if (typeof v === "object") {
            toInterface(v, subName);
            lines.push(`  ${safeKey}: ${subName};`);
          } else {
            lines.push(`  ${safeKey}: ${typeof v};`);
          }
        }
        const def = `export interface ${name} {
${lines.join("\n")}
}`;
        if (!interfaces.some((i) => i.startsWith(`export interface ${name} `))) {
          interfaces.push(def);
        }
        return name;
      }
      toInterface(val, rootName);
      return interfaces.join("\n\n");
    }
    function generateZodSchema(val, rootName = "RootSchema") {
      function toZod(obj) {
        if (obj === null) return "z.null()";
        if (typeof obj === "string") return "z.string()";
        if (typeof obj === "number") return "z.number()";
        if (typeof obj === "boolean") return "z.boolean()";
        if (Array.isArray(obj)) {
          if (!obj.length) return "z.array(z.any())";
          return `z.array(${toZod(obj[0])})`;
        }
        if (typeof obj === "object" && obj !== null) {
          const lines = [];
          for (const [k, v] of Object.entries(obj)) {
            const safeKey = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? k : JSON.stringify(k);
            lines.push(`  ${safeKey}: ${toZod(v)}`);
          }
          return `z.object({
${lines.join(",\n")}
})`;
        }
        return "z.any()";
      }
      const body = toZod(val);
      return `import { z } from "zod";

export const ${rootName} = ${body};
export type ${rootName.replace(/Schema$/, "")} = z.infer<typeof ${rootName}>;`;
    }
    function tabTypes(r) {
      const body = r.responseBody || r.requestBody;
      if (!body) {
        return section("TypeScript & Zod Schema Generator", '<div class="empty"><p>No JSON payload captured to generate types</p></div>');
      }
      let obj = body;
      if (typeof body === "string") {
        try {
          obj = JSON.parse(body);
        } catch (_) {
          return section("TypeScript & Zod Schema Generator", '<div class="empty"><p>Payload is not valid JSON</p></div>');
        }
      }
      const tsCode = generateTypeScript(obj, "ApiResponse");
      const zodCode = generateZodSchema(obj, "ApiResponseSchema");
      const html = `
    <details class="section" open>
      <summary><span class="section-chevron">\u25BC</span>TypeScript Interface Definitions</summary>
      <div class="code-wrap"><button class="copy-float" data-copy="${escAttr(tsCode)}">Copy TypeScript</button><div class="code">${escHtml(tsCode)}</div></div>
    </details>
    <details class="section" open style="margin-top:12px;">
      <summary><span class="section-chevron">\u25BC</span>Zod Runtime Validation Schema</summary>
      <div class="code-wrap"><button class="copy-float" data-copy="${escAttr(zodCode)}">Copy Zod Schema</button><div class="code">${escHtml(zodCode)}</div></div>
    </details>
  `;
      return section("TypeScript & Zod Schema Studio", html);
    }
    function tabSnippets(r) {
      const currentLang = state.snippetLang || "curl";
      const langs = [
        { id: "curl", name: "cURL" },
        { id: "fetch", name: "Fetch" },
        { id: "python", name: "Python requests" },
        { id: "httpx", name: "Python httpx async" },
        { id: "node", name: "Node.js axios" },
        { id: "go", name: "Go net/http" },
        { id: "rust", name: "Rust reqwest" },
        { id: "ts", name: "TypeScript" },
        { id: "php", name: "PHP cURL" },
        { id: "powershell", name: "PowerShell" }
      ];
      const bar = `<div class="snippet-bar">${langs.map(
        (l) => `<button class="snippet-btn ${l.id === currentLang ? "active" : ""}" data-lang="${l.id}">${l.name}</button>`
      ).join("")}</div>`;
      let code = "";
      if (currentLang === "curl") code = buildCurl(r);
      else if (currentLang === "fetch") code = buildFetch(r);
      else if (currentLang === "python") code = buildPythonCode(r);
      else if (currentLang === "httpx") code = buildHttpxCode(r);
      else if (currentLang === "node") code = buildNodeCode(r);
      else if (currentLang === "go") code = buildGoCode(r);
      else if (currentLang === "rust") code = buildRustCode(r);
      else if (currentLang === "ts") code = buildTypeScript(r);
      else if (currentLang === "php") code = buildPhp(r);
      else if (currentLang === "powershell") code = buildPowerShellCode(r);
      return section(
        "Multi-Language Code Snippet Studio",
        bar + `<div class="code-wrap"><button class="copy-float" data-copy="${escAttr(code)}">Copy Code</button><div class="code">${escHtml(code)}</div></div>`
      );
    }
    function buildTypeScript(r) {
      const hasBody = r.requestBody && !["GET", "HEAD"].includes(r.method);
      return `interface RequestOptions {
  method: string;
  headers?: Record<string, string>;
  body?: string;
}

async function executeRequest(): Promise<any> {
  const url = ${JSON.stringify(r.url)};
  const options: RequestOptions = {
    method: ${JSON.stringify(r.method)},
    headers: ${JSON.stringify(r.requestHeaders || {}, null, 2)},
    ${hasBody ? `body: JSON.stringify(${JSON.stringify(r.requestBody, null, 2)}),` : ""}
  };

  const response = await fetch(url, options);
  if (!response.ok) {
    throw new Error(\`HTTP error! status: \${response.status}\`);
  }
  const data = await response.json();
  return data;
}

executeRequest().then(console.log).catch(console.error);`;
    }
    function buildPhp(r) {
      const hasBody = r.requestBody && !["GET", "HEAD"].includes(r.method);
      const bodyStr = typeof r.requestBody === "object" ? JSON.stringify(r.requestBody) : String(r.requestBody || "");
      const headers = Object.entries(r.requestHeaders || {}).map(([k, v]) => `    "${k}: ${v}",`).join("\n");
      return `<?php
$curl = curl_init();

curl_setopt_array($curl, [
  CURLOPT_URL => "${r.url}",
  CURLOPT_RETURNTRANSFER => true,
  CURLOPT_ENCODING => "",
  CURLOPT_MAXREDIRS => 10,
  CURLOPT_TIMEOUT => 30,
  CURLOPT_HTTP_VERSION => CURL_HTTP_VERSION_1_1,
  CURLOPT_CUSTOMREQUEST => "${r.method}",
  ${hasBody ? `CURLOPT_POSTFIELDS => '${bodyStr.replace(/'/g, "\\'")}',` : ""}
  CURLOPT_HTTPHEADER => [
${headers}
  ],
]);

$response = curl_exec($curl);
$err = curl_error($curl);

curl_close($curl);

if ($err) {
  echo "cURL Error #:" . $err;
} else {
  echo $response;
}`;
    }
    function buildPythonCode(r) {
      const headers = JSON.stringify(r.requestHeaders || {}, null, 4);
      const body = r.requestBody ? JSON.stringify(r.requestBody, null, 4) : "None";
      return `import requests

url = "${r.url}"
headers = ${headers}
data = ${body}

response = requests.${r.method.toLowerCase()}(url, headers=headers, json=data if isinstance(data, dict) else None, data=data if isinstance(data, str) else None)
print(response.status_code)
print(response.text)
`;
    }
    function buildNodeCode(r) {
      const opts = {
        method: r.method,
        url: r.url,
        headers: r.requestHeaders || {},
        ...r.requestBody ? { data: r.requestBody } : {}
      };
      return `const axios = require('axios');

const config = ${JSON.stringify(opts, null, 2)};

axios(config)
  .then(response => console.log(JSON.stringify(response.data)))
  .catch(error => console.error(error));
`;
    }
    function buildGoCode(r) {
      const hasBody = r.requestBody && !["GET", "HEAD"].includes(r.method);
      const bodyStr = hasBody ? typeof r.requestBody === "string" ? r.requestBody : JSON.stringify(r.requestBody) : "";
      return `package main

import (
	"fmt"
	"io"
	"net/http"
	${hasBody ? '"strings"' : ""}
)

func main() {
	url := "${r.url}"
	${hasBody ? `payload := strings.NewReader(\`${bodyStr}\`)` : "var payload io.Reader = nil"}
	req, _ := http.NewRequest("${r.method}", url, payload)

${Object.entries(r.requestHeaders || {}).map(([k, v]) => `	req.Header.Add("${k}", "${v}")`).join("\n")}

	res, err := http.DefaultClient.Do(req)
	if err != nil {
		fmt.Println(err)
		return
	}
	defer res.Body.Close()
	body, _ := io.ReadAll(res.Body)
	fmt.Println(string(body))
}
`;
    }
    function buildRustCode(r) {
      const hasBody = r.requestBody && !["GET", "HEAD"].includes(r.method);
      const bodyStr = hasBody ? typeof r.requestBody === "string" ? r.requestBody : JSON.stringify(r.requestBody) : "";
      return `use reqwest::header::HeaderMap;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std.error.Error>> {
    let client = reqwest::Client::new();
    let mut headers = HeaderMap::new();
${Object.entries(r.requestHeaders || {}).map(([k, v]) => `    headers.insert("${k}", "${v}".parse()?);`).join("\n")}

    let res = client.${r.method.toLowerCase()}("${r.url}")
        .headers(headers)
        ${hasBody ? `.body(\`${bodyStr}\`)` : ""}
        .send()
        .await?;

    println!("Status: {}", res.status());
    println!("Body: {}", res.text().await?);
    Ok(())
}
`;
    }
    function isGraphQL(r) {
      if (r.type !== "fetch" && r.type !== "xhr") return false;
      if (!r.requestBody) return false;
      const body = typeof r.requestBody === "object" ? r.requestBody : (() => {
        try {
          return JSON.parse(r.requestBody);
        } catch (_) {
          return null;
        }
      })();
      return body && typeof body.query === "string";
    }
    function tabGraphQL(r) {
      const body = typeof r.requestBody === "object" ? r.requestBody : (() => {
        try {
          return JSON.parse(r.requestBody || "{}");
        } catch (_) {
          return {};
        }
      })();
      const query = body.query || "";
      const vars = body.variables || null;
      const opName = body.operationName || null;
      let html = section(
        "Query",
        `<div class="code-wrap"><button class="copy-float" data-copy="${escAttr(query)}">Copy</button><div class="gql-query">${escHtml(query)}</div></div>`
      );
      if (opName) html += section("Operation Name", `<div class="code">${escHtml(String(opName))}</div>`);
      if (vars) html += section(
        "Variables",
        `<div class="code-wrap"><button class="copy-float" data-copy="${escAttr(JSON.stringify(vars, null, 2))}">Copy</button><div class="code">${escHtml(JSON.stringify(vars, null, 2))}</div></div>`
      );
      const resBody = (() => {
        if (!r.responseBody) return null;
        if (typeof r.responseBody === "object") return r.responseBody;
        try {
          return JSON.parse(r.responseBody);
        } catch (_) {
          return null;
        }
      })();
      if (resBody) {
        if (resBody.errors) {
          html += section(
            "Errors",
            `<div class="gql-errors">${escHtml(JSON.stringify(resBody.errors, null, 2))}</div>`
          );
        }
        if (resBody.data != null) {
          const d = JSON.stringify(resBody.data, null, 2);
          html += section(
            "Response Data",
            `<div class="code-wrap"><button class="copy-float" data-copy="${escAttr(d)}">Copy</button><div class="code">${escHtml(d)}</div></div>`
          );
        }
      }
      return html;
    }
    function tabMessages(r) {
      const msgs = r.messages || [];
      if (!msgs.length) {
        return `<div class="empty" style="height:auto;padding:40px 20px;">
      <p>No messages yet</p><small>WebSocket frames will appear as they arrive</small>
    </div>`;
      }
      const rows = msgs.map((m) => {
        const dir = m.dir === "out" ? "out" : "in";
        const data = typeof m.data === "string" ? m.data : JSON.stringify(m.data, null, 2);
        return `<div class="ws-msg ws-${dir}">
      <span class="ws-dir">${dir === "out" ? "\u2191" : "\u2193"}</span>
      <span class="ws-data">${escHtml(data)}</span>
      <span class="ws-time">${new Date(m.ts).toLocaleTimeString()}</span>
    </div>`;
      }).join("");
      return section(`Messages (${msgs.length})`, `<div class="ws-messages">${rows}</div>`);
    }
    function section(title, bodyHtml) {
      const chevron = `<span class="section-chevron"><svg width="7" height="7" viewBox="0 0 8 8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="1,2 4,5 7,2"/></svg></span>`;
      return `<details class="section" open>
    <summary>${chevron}${escHtml(title)}</summary>
    <div class="section-body">${bodyHtml}</div>
  </details>`;
    }
    function normUrl(url) {
      try {
        const u = new URL(url);
        return u.origin + u.pathname;
      } catch (_) {
        return url;
      }
    }
    function tryUrl(url) {
      try {
        return new URL(url);
      } catch (_) {
        return null;
      }
    }
    function isUrlBlocked(url) {
      return state.blockedUrls.includes(normUrl(url));
    }
    function statusClassOf(r) {
      if (r.type === "dom-event") return "dom";
      if (r.type === "error") return "err";
      if (r.type === "sse") return "s2";
      if (r.error) return "s5";
      if (!r.statusCode) return "pending";
      const c = Math.floor(r.statusCode / 100);
      return c >= 2 && c <= 5 ? "s" + c : "pending";
    }
    function statusLabel(r) {
      if (r.type === "dom-event") return r.event ? r.event.slice(0, 4).toUpperCase() : "EVT";
      if (r.type === "error") return "ERR";
      if (r.type === "sse") return r.statusText ? r.statusText.slice(0, 5).toUpperCase() : "SSE";
      return r.statusCode || (r.error ? "ERR" : "\u2026");
    }
    function shortUrl(url, n = 80) {
      try {
        const u = new URL(url);
        const s = u.host + u.pathname + u.search;
        return s.length > n ? s.slice(0, n) + "\u2026" : s;
      } catch (_) {
        return url.length > n ? url.slice(0, n) + "\u2026" : url;
      }
    }
    function escHtml(s) {
      if (typeof window !== "undefined" && window.TDM_LIB && typeof window.TDM_LIB.escHtml === "function") {
        return window.TDM_LIB.escHtml(s);
      }
      return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
    }
    function escAttr(s) {
      return escHtml(s);
    }
    function fmtBody(v) {
      if (v == null) return "";
      if (typeof v === "string") {
        const t = v.trim();
        if (!t) return "";
        if (t[0] === "{" && t.endsWith("}") || t[0] === "[" && t.endsWith("]")) {
          try {
            return JSON.stringify(JSON.parse(t), null, 2);
          } catch (_) {
          }
        }
        return v;
      }
      try {
        return JSON.stringify(v, null, 2);
      } catch (_) {
        return String(v);
      }
    }
    function kvBlock(obj) {
      const keys = Object.keys(obj || {}).filter((k) => obj[k] !== "" && obj[k] != null);
      if (!keys.length) return `<div class="code">(none)</div>`;
      return `<div class="kv">${keys.map(
        (k) => `<span class="k">${escHtml(k)}:</span><span class="v">${escHtml(maybeMask(String(obj[k])))}</span>`
      ).join("")}</div>`;
    }
    function prettyXml(xml) {
      const src = String(xml || "").trim();
      if (!src.startsWith("<")) return src;
      let out = "";
      let depth = 0;
      const tokens = src.replace(/>\s*</g, "><").split(/(?=<)|(?<=>)/g).filter(Boolean);
      for (const t of tokens) {
        if (/^<\/.+>$/.test(t)) depth = Math.max(0, depth - 1);
        const isText = !t.startsWith("<");
        out += (isText ? "" : "  ".repeat(depth)) + t + (isText ? "" : "\n");
        if (/^<[^!?/][^>]*[^/]>$/.test(t)) depth++;
      }
      return out.replace(/\n(\s*)([^<\n]+)\n\s*(<\/)/g, "$2$3").trim();
    }
    const SHELL_QUOTE = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;
    function buildCurl(r) {
      const lines = [`curl -X ${r.method}`];
      for (const [k, v] of Object.entries(r.requestHeaders || {})) {
        if (/^(content-length|host|connection)$/i.test(k)) continue;
        lines.push(`  -H ${SHELL_QUOTE(`${k}: ${v}`)}`);
      }
      if (r.requestBody != null && !["GET", "HEAD"].includes(r.method)) {
        const body = typeof r.requestBody === "string" ? r.requestBody : JSON.stringify(r.requestBody);
        lines.push(`  --data-raw ${SHELL_QUOTE(body)}`);
      }
      lines.push(`  ${SHELL_QUOTE(r.url)}`);
      return lines.join(" \\\n");
    }
    function buildFetch(r) {
      const opts = { method: r.method };
      if (r.requestHeaders && Object.keys(r.requestHeaders).length) opts.headers = r.requestHeaders;
      if (r.requestBody != null && !["GET", "HEAD"].includes(r.method)) {
        opts.body = typeof r.requestBody === "string" ? r.requestBody : JSON.stringify(r.requestBody);
      }
      return `const res = await fetch(${JSON.stringify(r.url)}, ${JSON.stringify(opts, null, 2)});
const data = await res.json();
console.log(data);`;
    }
    function tabJsonTree(r) {
      const body = r.responseBody || r.requestBody;
      if (!body) return section("Interactive JSON Tree", '<div class="code">(no response or request body)</div>');
      let obj = body;
      if (typeof body === "string") {
        try {
          obj = JSON.parse(body);
        } catch (_) {
          return section("Interactive JSON Tree", '<div class="code">(body is not valid JSON)</div>');
        }
      }
      let resultHtml = "";
      const q = (state.jsonPathQuery || "").trim();
      if (q && Lib) {
        try {
          const res = Lib.jsonPath(obj, q);
          resultHtml = `<div class="jsonpath-result"><div class="jsonpath-count">${res.length} result${res.length === 1 ? "" : "s"}</div><div class="code">${escHtml(maybeMask(JSON.stringify(res.length === 1 ? res[0] : res, null, 2)))}</div></div>`;
        } catch (_err) {
          resultHtml = `<div class="jsonpath-result"><div class="error-banner">${escHtml(String(err.message || err))}</div></div>`;
        }
      }
      const bar = `<div class="jsonpath-bar"><span class="jsonpath-label">JSONPath</span><input id="jsonPathInput" class="field-input" type="text" placeholder="$.data.items[*].id   \xB7   $..email   \xB7   $.items[0:3]" value="${escAttr(state.jsonPathQuery || "")}" autocomplete="off" /><button class="btn" id="jsonPathCopyBtn" title="Copy result JSON">Copy</button></div>${resultHtml}`;
      const treeHtml = `<div class="json-tree">${buildJsonTreeHtml(obj, "$")}</div>`;
      return section("Interactive JSON Tree", bar + treeHtml);
    }
    function buildJsonTreeHtml(val, keyPath) {
      if (val === null) return `<span class="json-null">null</span>`;
      if (typeof val === "boolean") return `<span class="json-boolean">${val}</span>`;
      if (typeof val === "number") return `<span class="json-number">${val}</span>`;
      if (typeof val === "string") return `<span class="json-string">"${escHtml(maybeMask(val))}"</span>`;
      const isArr = Array.isArray(val);
      const keys = Object.keys(val);
      if (!keys.length) return isArr ? "[]" : "{}";
      let html = `<div class="json-expanded"><span class="json-toggle"></span> ${isArr ? "[" : "{"}`;
      for (const k of keys) {
        const subPath = isArr ? `${keyPath}[${k}]` : `${keyPath}.${k}`;
        html += `<div class="json-tree-node"><span class="json-key" title="Click to copy path: ${escAttr(subPath)}" data-path="${escAttr(subPath)}">${escHtml(k)}</span>: ${buildJsonTreeHtml(val[k], subPath)}</div>`;
      }
      html += `<div>${isArr ? "]" : "}"}</div></div>`;
      return html;
    }
    function openDiffModal(idA, idB) {
      const reqs = state.all.filter((r) => r.type === "fetch" || r.type === "xhr");
      if (reqs.length < 2) {
        showToast("Need at least 2 captured requests to compare");
        return;
      }
      const opts = reqs.map((r, idx) => `<option value="${escAttr(String(r.id))}">${idx + 1}. [${r.method}] ${escHtml(shortUrl(r.url, 60))} (${r.statusCode || "pending"})</option>`).join("");
      els.diffReqA.innerHTML = opts;
      els.diffReqB.innerHTML = opts;
      if (idA != null && idB != null) {
        els.diffReqA.value = String(idA);
        els.diffReqB.value = String(idB);
      } else {
        const sel = state.multiSelected.size === 2 ? [...state.multiSelected] : null;
        if (sel) {
          els.diffReqA.value = sel[0];
          els.diffReqB.value = sel[1];
        } else {
          const cur = reqs.findIndex((r) => String(r.id) === String(state.selectedId));
          const base = cur >= 0 ? reqs[cur] : reqs[0];
          const twin = reqs.find((r) => r !== base && r.method === base.method && normUrl(r.url) === normUrl(base.url)) || reqs.find((r) => r !== base);
          els.diffReqA.value = String(twin?.id ?? reqs[1].id);
          els.diffReqB.value = String(base.id);
        }
      }
      renderDiff();
      els.diffModal.classList.remove("hidden");
    }
    function closeDiffModal() {
      els.diffModal.classList.add("hidden");
    }
    function renderDiff() {
      const reqA = state.all.find((r) => String(r.id) === els.diffReqA.value);
      const reqB = state.all.find((r) => String(r.id) === els.diffReqB.value);
      if (!reqA || !reqB) return;
      const mode = document.querySelector('input[name="diffMode"]:checked')?.value || "response";
      const bodyOf = (r) => mode === "request" ? r.requestBody : r.responseBody;
      const headersOf = (r) => mode === "request" ? r.requestHeaders : r.responseHeaders;
      const meta = (r) => `<div class="diff-meta"><span class="method-badge ${r.method}">${r.method}</span> <span title="${escAttr(r.url)}">${escHtml(shortUrl(r.url, 70))}</span><div class="mock-meta">${r.statusCode ?? "\u2026"} ${escHtml(r.statusText || "")} \xB7 ${r.responseTime != null ? Math.round(r.responseTime) + " ms" : "\u2014"} \xB7 ${Lib ? Lib.fmtBytes(Lib.bodySize(r)) : ""}</div></div>`;
      const hA = headersOf(reqA) || {};
      const hB = headersOf(reqB) || {};
      const keys = [.../* @__PURE__ */ new Set([...Object.keys(hA), ...Object.keys(hB)])].sort();
      let headerHtml = "";
      for (const k of keys) {
        const a = hA[k];
        const b = hB[k];
        if (a === b) headerHtml += `<div class="diff-line equal">${escHtml(k)}: ${escHtml(maybeMask(String(a)))}</div>`;
        else {
          if (a != null) headerHtml += `<div class="diff-line removed">\u2212 ${escHtml(k)}: ${escHtml(maybeMask(String(a)))}</div>`;
          if (b != null) headerHtml += `<div class="diff-line added">+ ${escHtml(k)}: ${escHtml(maybeMask(String(b)))}</div>`;
        }
      }
      if (!keys.length) headerHtml = '<div class="diff-line equal">(no headers)</div>';
      const toText = (b) => b == null ? "" : typeof b === "object" ? JSON.stringify(b, null, 2) : String(b);
      const parse = (b) => {
        if (b && typeof b === "object") return b;
        try {
          return JSON.parse(String(b));
        } catch (_) {
          return void 0;
        }
      };
      const jA = parse(bodyOf(reqA));
      const jB = parse(bodyOf(reqB));
      let bodyHtml = "";
      let changes = 0;
      if (Lib && jA !== void 0 && jB !== void 0 && typeof jA === "object" && typeof jB === "object") {
        const d = Lib.jsonDiff(jA, jB);
        changes = d.length;
        bodyHtml = d.length ? d.slice(0, 400).map((c) => `<div class="diff-line ${c.type === "added" ? "added" : c.type === "removed" ? "removed" : "changed"}"><code>${escHtml(c.path)}</code> <span class="diff-kind">${c.type}</span> ${c.before !== void 0 ? `<span class="diff-before">${escHtml(maybeMask(JSON.stringify(c.before)).slice(0, 160))}</span>` : ""}${c.before !== void 0 && c.after !== void 0 ? " \u2192 " : ""}${c.after !== void 0 ? `<span class="diff-after">${escHtml(maybeMask(JSON.stringify(c.after)).slice(0, 160))}</span>` : ""}</div>`).join("") : '<div class="diff-line equal">\u2713 JSON bodies are identical</div>';
      } else {
        const lines = Lib ? Lib.lineDiff(maybeMask(toText(bodyOf(reqA))), maybeMask(toText(bodyOf(reqB)))) : [];
        changes = lines.filter((l) => l.type !== "eq").length;
        bodyHtml = lines.length ? lines.slice(0, 1500).map((l) => `<div class="diff-line ${l.type === "add" ? "added" : l.type === "del" ? "removed" : "equal"}">${l.type === "add" ? "+ " : l.type === "del" ? "\u2212 " : "  "}${escHtml(l.text)}</div>`).join("") : '<div class="diff-line equal">(empty)</div>';
      }
      els.diffPaneA.innerHTML = `<h4>A (base)</h4>${meta(reqA)}<h4 style="margin-top:10px">Headers (${mode})</h4><div class="diff-block">${headerHtml}</div>`;
      els.diffPaneB.innerHTML = `<h4>B (compare)</h4>${meta(reqB)}<h4 style="margin-top:10px">Body (${mode}) \u2014 ${changes} change${changes === 1 ? "" : "s"}</h4><div class="diff-block">${bodyHtml}</div>`;
    }
    function tabWaterfall() {
      const apiReqs = state.all.filter((r) => r.type === "fetch" || r.type === "xhr");
      if (!apiReqs.length) return section("Network Waterfall & Performance Studio", '<div class="empty"><p>No fetch/XHR traffic captured yet</p></div>');
      const minTs = Math.min(...apiReqs.map((r) => r.timestamp || Date.now()));
      const maxTs = Math.max(...apiReqs.map((r) => (r.timestamp || Date.now()) + (r.responseTime || 1)));
      const totalDuration = Math.max(1, maxTs - minTs);
      let totalBytes = 0;
      let totalTime = 0;
      let errorCount = 0;
      apiReqs.forEach((r) => {
        const resText = typeof r.responseBody === "string" ? r.responseBody : JSON.stringify(r.responseBody || "");
        totalBytes += resText.length || 0;
        totalTime += r.responseTime || 0;
        if (r.statusCode && r.statusCode >= 400 || r.error) errorCount++;
      });
      const avgLatency = Math.round(totalTime / apiReqs.length);
      const errorPct = Math.round(errorCount / apiReqs.length * 100);
      const mbTransferred = (totalBytes / (1024 * 1024)).toFixed(2);
      let html = `
    <div class="waterfall-summary">
      <div class="stat-card"><span class="stat-val">${apiReqs.length}</span><span class="stat-lbl">Requests</span></div>
      <div class="stat-card"><span class="stat-val">${mbTransferred} MB</span><span class="stat-lbl">Transferred</span></div>
      <div class="stat-card"><span class="stat-val">${avgLatency} ms</span><span class="stat-lbl">Avg Latency</span></div>
      <div class="stat-card"><span class="stat-val" style="color:${errorCount > 0 ? "#ef4444" : "#22c55e"}">${errorPct}%</span><span class="stat-lbl">Error Rate</span></div>
    </div>
    <div class="waterfall-list">
  `;
      function getApiOrEventName(r) {
        if (r.type === "dom-event") return `[Event] ${r.name || r.target || "DOM Event"}`;
        if (!r.url) return r.name || "Unknown Endpoint";
        try {
          const u = new URL(r.url);
          let path = u.pathname;
          if (path.length > 24) path = "..." + path.slice(-21);
          if (u.search && u.search.length > 1) {
            const q = u.searchParams.get("op") || u.searchParams.get("operationName") || u.searchParams.get("action");
            if (q) path += ` (${q})`;
          }
          return path || u.hostname;
        } catch (_) {
          return r.url.slice(0, 25);
        }
      }
      apiReqs.forEach((r) => {
        const startOffset = Math.max(0, (r.timestamp || minTs) - minTs);
        const leftPct = Math.min(95, startOffset / totalDuration * 100);
        const dur = Math.max(1, r.responseTime || 1);
        const widthPct = Math.min(100 - leftPct, Math.max(2, dur / totalDuration * 100));
        const speedClass = dur < 100 ? "fast" : dur < 500 ? "medium" : "slow";
        const apiName = getApiOrEventName(r);
        html += `
      <div class="waterfall-item">
        <span class="method-badge ${r.method}">${r.method}</span>
        <span class="waterfall-api-name" title="${escAttr(r.url)}">${escHtml(apiName)}</span>
        <div class="waterfall-track">
          <div class="waterfall-bar ${speedClass}" style="left:${leftPct.toFixed(1)}%; width:${widthPct.toFixed(1)}%;" title="${dur} ms"></div>
        </div>
        <span class="url-display" style="text-align:right;">${Math.round(dur)} ms</span>
      </div>
    `;
      });
      html += `</div>`;
      return section("Network Waterfall & Performance Studio", html);
    }
    function tabAiChat() {
      const host = document.getElementById("groq-chat-widget-host");
      if (host && host.shadowRoot) {
        const p = host.shadowRoot.getElementById("gcbPanel");
        if (p) {
          p.classList.add("open");
          p.classList.remove("minimized");
        }
      }
      return section("STARAGENT Chat", '<div class="empty" style="padding:24px;"><p>\u26A1 STARAGENT is active in this Extension window.</p><small>Use the STARAGENT drawer on the right to prompt Gemini, Groq, or ChatGPT models, switch date-filtered memory, and audit captured traffic.</small></div>');
    }
    function tabRunner() {
      const apiReqs = state.all.filter((r) => r.type === "fetch" || r.type === "xhr");
      if (!apiReqs.length) return section("API Test Suite Runner", '<div class="empty"><p>No fetch/XHR traffic captured to run</p></div>');
      let html = `
    <div style="margin-bottom:12px; display:flex; gap:8px; flex-wrap:wrap;">
      <button class="btn accent" id="runAllTestsBtn">\u25B6 Quick Smoke Run (${apiReqs.length} endpoints)</button>
      <button class="btn" id="exportK6Btn">\u26A1 Export as K6 Load Test Script</button>
      <button class="btn" id="addToCollectionBtn">\u2795 Add selected to Collection</button>
      <button class="btn" id="openApiWorkspaceBtn">\u{1F680} Open API Workspace (assertions, chaining, reports)</button>
    </div>
    <div id="runnerResults" class="runner-results" style="display:flex; flex-direction:column; gap:6px;">
      <div class="empty"><p>Click 'Run Test Suite' to execute automated assertions.</p></div>
    </div>
  `;
      return section("API Test Suite Runner & Assertions", html);
    }
    function runTestSuite() {
      const container = document.getElementById("runnerResults");
      if (!container) return;
      const apiReqs = state.all.filter((r) => r.type === "fetch" || r.type === "xhr");
      container.innerHTML = apiReqs.map((r, idx) => {
        const isOk = !r.error && (r.statusCode ? r.statusCode < 400 : true);
        const badge = isOk ? '<span class="status-badge s2">PASS</span>' : '<span class="status-badge s5">FAIL</span>';
        return `
      <div class="header-rule-item">
        ${badge}
        <div class="header-rule-info">
          <strong>#${idx + 1} [${r.method}]</strong> ${escHtml(r.url)}
          <div class="mock-meta">Status: ${r.statusCode || "200"} \xB7 Time: ${r.responseTime ? Math.round(r.responseTime) + "ms" : "1ms"}</div>
        </div>
      </div>
    `;
      }).join("");
      showToast(`Ran ${apiReqs.length} test assertions`);
    }
    function exportK6Script() {
      const apiReqs = state.all.filter((r) => r.type === "fetch" || r.type === "xhr");
      if (!apiReqs.length) return showToast("No requests to export");
      const k6 = `import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: 10,
  duration: '30s',
};

export default function () {
${apiReqs.map((r) => `  {
    const res = http.${r.method.toLowerCase()}('${r.url}');
    check(res, { 'status is 200': (r) => r.status === 200 });
  }`).join("\n")}
  sleep(1);
}`;
      dl(new Blob([k6], { type: "text/javascript" }), `k6-test-${Date.now()}.js`);
      showToast("Exported K6 load test script");
    }
    function tabStorage() {
      const currentSub = state.storageSubTab || "cookies";
      const subBar = `
    <div class="storage-subtabs">
      <button class="storage-tab-btn ${currentSub === "cookies" ? "active" : ""}" data-subtab="cookies">\u{1F36A} Cookies</button>
      <button class="storage-tab-btn ${currentSub === "local" ? "active" : ""}" data-subtab="local">\u{1F4E6} LocalStorage</button>
      <button class="storage-tab-btn ${currentSub === "session" ? "active" : ""}" data-subtab="session">\u{1F4D1} SessionStorage</button>
      <button class="btn" id="refreshStorageBtn" style="margin-left:auto;">\u{1F504} Refresh</button>
    </div>
  `;
      let actionBtns = "";
      if (currentSub === "cookies") {
        actionBtns = `<button class="btn danger" id="clearCookiesBtn" style="margin-bottom:8px;">\u{1F5D1}\uFE0F Clear Domain Cookies</button>`;
      } else if (currentSub === "local") {
        actionBtns = `<div style="display:flex; gap:8px; margin-bottom:8px;">
      <button class="btn accent" id="addLocalStorageBtn">\u2795 Add Item</button>
      <button class="btn danger" id="clearLocalStorageBtn">\u{1F5D1}\uFE0F Clear All LocalStorage</button>
    </div>`;
      } else {
        actionBtns = `<div style="display:flex; gap:8px; margin-bottom:8px;">
      <button class="btn accent" id="addSessionStorageBtn">\u2795 Add Item</button>
      <button class="btn danger" id="clearSessionStorageBtn">\u{1F5D1}\uFE0F Clear All SessionStorage</button>
    </div>`;
      }
      return section("Domain Storage & State Manager", subBar + actionBtns + `<div id="storageViewContent"><div class="code">Loading storage...</div></div>`);
    }
    function refreshStorageView() {
      const container = document.getElementById("storageViewContent");
      if (!container) return;
      const currentSub = state.storageSubTab || "cookies";
      if (currentSub === "cookies") {
        if (chrome.cookies && state.tabUrl) {
          try {
            const u = new URL(state.tabUrl);
            chrome.cookies.getAll({ domain: u.hostname }, (cookies) => {
              if (!cookies || !cookies.length) {
                container.innerHTML = `<div class="empty"><p>No cookies found for domain ${escHtml(u.hostname)}</p></div>`;
                return;
              }
              container.innerHTML = `
            <table class="storage-table">
              <thead><tr><th>Name</th><th>Value</th><th>Domain</th><th>Path</th><th>Secure</th><th>Action</th></tr></thead>
              <tbody>
                ${cookies.map((c) => `
                  <tr>
                    <td class="storage-key">${escHtml(c.name)}</td>
                    <td class="storage-val">${escHtml(c.value)}</td>
                    <td>${escHtml(c.domain)}</td>
                    <td>${escHtml(c.path)}</td>
                    <td>${c.secure ? "\u{1F512} Yes" : "No"}</td>
                    <td class="storage-actions"><button class="btn danger storage-delete-btn" data-type="cookie" data-key="${escAttr(c.name)}" data-domain="${escAttr(c.domain)}" data-path="${escAttr(c.path)}" data-secure="${c.secure}">\xD7</button></td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          `;
            });
          } catch (_) {
            container.innerHTML = `<div class="code">Domain storage loaded.</div>`;
          }
        } else {
          container.innerHTML = `<div class="code">No active domain detected.</div>`;
        }
      } else {
        chrome.runtime.sendMessage({ action: "getTabStorage", tabId: state.tabId }, (res) => {
          if (chrome.runtime.lastError || !res?.ok) {
            container.innerHTML = `<div class="empty"><p>Cannot access tab storage on this page (browser restricted URL)</p></div>`;
            return;
          }
          const data = currentSub === "local" ? res.data?.localStorage || {} : res.data?.sessionStorage || {};
          const keys = Object.keys(data);
          if (!keys.length) {
            clearEl(container);
            container.appendChild(el("div", { class: "empty" }, [el("p", { text: `No ${currentSub}Storage items found on this page` })]));
            return;
          }
          container.innerHTML = `
        <table class="storage-table">
          <thead><tr><th>Key</th><th>Value</th><th>Size</th><th>Action</th></tr></thead>
          <tbody>
            ${keys.map((k) => {
            const val = data[k] || "";
            const sizeKb = (new Blob([k + val]).size / 1024).toFixed(2);
            return `
                <tr>
                  <td class="storage-key">${escHtml(k)}</td>
                  <td class="storage-val">${escHtml(val)}</td>
                  <td style="white-space:nowrap;">${sizeKb} KB</td>
                  <td class="storage-actions"><button class="btn danger storage-delete-btn" data-type="${currentSub}" data-key="${escAttr(k)}">\xD7</button></td>
                </tr>
              `;
          }).join("")}
          </tbody>
        </table>
      `;
        });
      }
    }
    function clearDomainCookies() {
      if (!state.tabUrl || !chrome.cookies) return showToast("Cannot inspect domain cookies");
      try {
        const u = new URL(state.tabUrl);
        chrome.cookies.getAll({ domain: u.hostname }, (cookies) => {
          (cookies || []).forEach((c) => {
            const url = (c.secure ? "https://" : "http://") + c.domain + c.path;
            chrome.cookies.remove({ url, name: c.name });
          });
          showToast(`Cleared ${cookies?.length || 0} cookies for ${u.hostname}`);
          refreshStorageView();
        });
      } catch (_) {
      }
    }
    function exportOpenApiSpec() {
      const apiReqs = state.all.filter((r) => r.type === "fetch" || r.type === "xhr");
      if (!apiReqs.length) return showToast("No captured HTTP requests to export");
      let serverOrigin = "https://api.example.com";
      try {
        if (state.tabUrl) serverOrigin = new URL(state.tabUrl).origin;
        else if (apiReqs[0]?.url) serverOrigin = new URL(apiReqs[0].url).origin;
      } catch (_) {
      }
      const paths = {};
      apiReqs.forEach((r) => {
        let pathname = "/";
        let queryParams = [];
        try {
          const u = new URL(r.url);
          pathname = u.pathname;
          u.searchParams.forEach((v, k) => {
            queryParams.push({
              name: k,
              in: "query",
              required: false,
              schema: { type: "string", example: v }
            });
          });
        } catch (_) {
          pathname = r.url;
        }
        if (!paths[pathname]) paths[pathname] = {};
        const method = (r.method || "GET").toLowerCase();
        function jsonToSchema(val) {
          if (val === null) return { type: "string", nullable: true };
          if (typeof val === "string") return { type: "string", example: val.slice(0, 50) };
          if (typeof val === "number") return { type: "number", example: val };
          if (typeof val === "boolean") return { type: "boolean", example: val };
          if (Array.isArray(val)) {
            return {
              type: "array",
              items: val.length ? jsonToSchema(val[0]) : { type: "string" }
            };
          }
          if (typeof val === "object") {
            const props = {};
            for (const [k, v] of Object.entries(val)) {
              props[k] = jsonToSchema(v);
            }
            return { type: "object", properties: props };
          }
          return { type: "string" };
        }
        const responses = {
          [r.statusCode || 200]: {
            description: r.statusText || "Response",
            content: {
              "application/json": {
                schema: r.responseBody && typeof r.responseBody === "object" ? jsonToSchema(r.responseBody) : { type: "object" }
              }
            }
          }
        };
        paths[pathname][method] = {
          summary: `${r.method.toUpperCase()} ${pathname}`,
          parameters: queryParams,
          ...r.requestBody ? {
            requestBody: {
              required: true,
              content: {
                "application/json": {
                  schema: typeof r.requestBody === "object" ? jsonToSchema(r.requestBody) : { type: "string" }
                }
              }
            }
          } : {},
          responses
        };
      });
      const spec = {
        openapi: "3.0.3",
        info: {
          title: "TDM Inspector Captured API Specification",
          version: "1.0.0",
          description: `Auto-generated by TDM Web Dev Inspector. Captured ${apiReqs.length} endpoints.`
        },
        servers: [{ url: serverOrigin, description: "Target Server Origin" }],
        paths
      };
      dl(new Blob([JSON.stringify(spec, null, 2)], { type: "application/json" }), `openapi-spec-${Date.now()}.json`);
      showToast(`Exported OpenAPI 3.0 specification (${Object.keys(paths).length} paths)`);
    }
    let _importedIdCounter = 1e4;
    function handleHarImport(e) {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const har = JSON.parse(reader.result);
          const entries = har.log?.entries || [];
          if (!entries.length) {
            showToast("No entries found in HAR file");
            return;
          }
          const importedReqs = entries.map((entry) => {
            const req = entry.request || {};
            const res = entry.response || {};
            const rh = {};
            (req.headers || []).forEach((h) => rh[h.name.toLowerCase()] = h.value);
            const resh = {};
            (res.headers || []).forEach((h) => resh[h.name.toLowerCase()] = h.value);
            let resBody = null;
            if (res.content?.text) {
              try {
                resBody = JSON.parse(res.content.text);
              } catch (_) {
                resBody = res.content.text;
              }
            }
            return {
              id: ++_importedIdCounter,
              type: "fetch",
              method: (req.method || "GET").toUpperCase(),
              url: req.url || "",
              requestHeaders: rh,
              requestBody: req.postData?.text || null,
              timestamp: new Date(entry.startedDateTime || Date.now()).getTime(),
              statusCode: res.status || 200,
              statusText: res.statusText || "OK",
              responseTime: Math.round(entry.time || 1),
              responseHeaders: resh,
              responseBody: resBody,
              error: null,
              imported: true
            };
          });
          importRequests(importedReqs.map((r) => ({ ...r, id: "har_" + r.id + "_" + Date.now().toString(36) }))).then(() => {
            showToast(`Imported ${importedReqs.length} requests from HAR`);
          });
        } catch (_err) {
          showToast("Invalid HAR file: " + err.message);
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    }
    function openHeaderRulesModal() {
      chrome.runtime.sendMessage({ action: "getHeaderRules" }, (res) => {
        state.headerRules = res?.headerRules || [];
        renderHeaderRulesList();
        els.headerRulesModal.classList.remove("hidden");
      });
    }
    function closeHeaderRulesModal() {
      els.headerRulesModal.classList.add("hidden");
    }
    function renderHeaderRulesList() {
      if (!state.headerRules.length) {
        els.headerRulesList.innerHTML = `<div class="mocks-empty">No header rewriter rules. Add one below.</div>`;
        return;
      }
      els.headerRulesList.innerHTML = state.headerRules.map((r) => `
    <div class="header-rule-item${r.enabled ? "" : " disabled"}">
      <label class="mock-toggle-wrap">
        <input type="checkbox" class="header-toggle-input" data-id="${r.id}" ${r.enabled ? "checked" : ""} />
        <span class="mock-toggle-track"></span>
      </label>
      <div class="header-rule-info">
        <span class="header-rule-action">${r.action}</span> <strong>${escHtml(r.headerName)}</strong>: ${escHtml(r.headerValue || "(removed)")}
        <div class="header-rule-pattern">Pattern: ${escHtml(r.pattern)} [${r.method}]</div>
      </div>
      <button class="mock-delete header-rule-delete" data-id="${r.id}">\xD7</button>
    </div>
  `).join("");
      els.headerRulesList.querySelectorAll(".header-toggle-input").forEach((cb) => {
        cb.addEventListener("change", () => {
          chrome.runtime.sendMessage({ action: "toggleHeaderRule", id: Number(cb.dataset.id) }, (res) => {
            state.headerRules = res?.headerRules || state.headerRules;
            renderHeaderRulesList();
          });
        });
      });
      els.headerRulesList.querySelectorAll(".header-rule-delete").forEach((btn) => {
        btn.addEventListener("click", () => {
          chrome.runtime.sendMessage({ action: "removeHeaderRule", id: Number(btn.dataset.id) }, (res) => {
            state.headerRules = res?.headerRules || state.headerRules;
            renderHeaderRulesList();
            showToast("Header rule removed");
          });
        });
      });
    }
    function saveHeaderRule() {
      const pattern = els.headerRulePattern.value.trim();
      const name = els.headerRuleName.value.trim();
      if (!pattern || !name) return showToast("Pattern and Header Name required");
      const action = els.headerRuleAction.value;
      const method = els.headerRuleMethod.value;
      const matchType = els.headerRuleMatchType.value;
      const value = els.headerRuleValue.value.trim();
      chrome.runtime.sendMessage({
        action: "addHeaderRule",
        rule: { action, method, matchType, pattern, headerName: name, headerValue: value }
      }, (res) => {
        state.headerRules = res?.headerRules || state.headerRules;
        els.headerRulePattern.value = "";
        els.headerRuleName.value = "";
        els.headerRuleValue.value = "";
        renderHeaderRulesList();
        showToast("Header rule saved & active");
      });
    }
    function openAuditModal() {
      els.auditModal.classList.remove("hidden");
    }
    function closeAuditModal() {
      els.auditModal.classList.add("hidden");
    }
    async function runAiSecurityAudit() {
      const apiReqs = state.all.filter((r) => r.type === "fetch" || r.type === "xhr");
      if (!apiReqs.length) return showToast("No captured requests to scan");
      clearEl(els.auditContent);
      els.auditContent.appendChild(el("div", { class: "empty" }, [el("p", { text: `\u26A1 Scanning ${apiReqs.length} captured network endpoints for OWASP vulnerabilities & secret leaks...` })]));
      els.startAuditBtn.disabled = true;
      const sampleData = apiReqs.slice(0, 15).map((r) => ({
        method: r.method,
        url: r.url,
        statusCode: r.statusCode,
        requestHeaders: redactHeaders(r.requestHeaders),
        responseHeaders: redactHeaders(r.responseHeaders),
        responseSnippet: limitAiValue(r.responseBody, 500)
      }));
      const prompt2 = `Perform a thorough Network Security & OWASP Vulnerability Audit on these captured HTTP endpoints.
Analyze for:
1. Exposed Secrets & Tokens (JWTs, API Keys, Passwords)
2. Missing Security Headers (CSP, HSTS, CORS Access-Control-Allow-Origin: *)
3. PII & Sensitive Data Leaks
4. OWASP API Security Top 10 vulnerabilities

Format your findings clearly using Markdown with severity badges:
### \u{1F6A8} Critical Vulnerabilities
### \u26A0\uFE0F Warnings & Insecure Configurations
### \u{1F4A1} Security Hardening Tips

Captured Traffic Data:
` + redactForAi(JSON.stringify(sampleData, null, 2));
      chrome.runtime.sendMessage({
        action: "aiCompletion",
        provider: "gemini",
        apiKey: "",
        model: "gemini-3.8-flash",
        messages: [{ role: "user", content: prompt2 }]
      }, (res) => {
        els.startAuditBtn.disabled = false;
        if (chrome.runtime.lastError || !res?.ok) {
          els.auditContent.innerHTML = `<div class="error-banner">Audit Error: ${escHtml(res?.error || "Failed to complete security audit. Ensure API key is configured in Settings.")}</div>`;
          return;
        }
        els.auditContent.innerHTML = renderMarkdown(res.result.reply);
      });
    }
    function bindTabEvents() {
      const runBtn = document.getElementById("runAllTestsBtn");
      if (runBtn) runBtn.addEventListener("click", runTestSuite);
      const k6Btn = document.getElementById("exportK6Btn");
      if (k6Btn) k6Btn.addEventListener("click", exportK6Script);
      const addColBtn = document.getElementById("addToCollectionBtn");
      if (addColBtn) addColBtn.addEventListener("click", () => emit("addToCollection", selectedRequests()));
      const openWsBtn = document.getElementById("openApiWorkspaceBtn");
      if (openWsBtn) openWsBtn.addEventListener("click", () => emit("switchModule", "api"));
      const jp = document.getElementById("jsonPathInput");
      if (jp) {
        let timer = null;
        jp.addEventListener("input", () => {
          clearTimeout(timer);
          timer = setTimeout(() => {
            state.jsonPathQuery = jp.value;
            const req = state.all.find((r) => String(r.id) === String(state.selectedId));
            if (!req) return;
            let obj = req.responseBody || req.requestBody;
            if (typeof obj === "string") {
              try {
                obj = JSON.parse(obj);
              } catch (_) {
                return;
              }
            }
            let html = "";
            const q = jp.value.trim();
            if (q && Lib) {
              try {
                const res = Lib.jsonPath(obj, q);
                html = `<div class="jsonpath-count">${res.length} result${res.length === 1 ? "" : "s"}</div><div class="code">${escHtml(maybeMask(JSON.stringify(res.length === 1 ? res[0] : res, null, 2)))}</div>`;
              } catch (err2) {
                html = `<div class="error-banner">${escHtml(String(err2.message || err2))}</div>`;
              }
            }
            let box = els.tabPanels.querySelector(".jsonpath-result");
            if (!html) {
              if (box) box.remove();
              return;
            }
            if (!box) {
              box = document.createElement("div");
              box.className = "jsonpath-result";
              jp.closest(".jsonpath-bar").insertAdjacentElement("afterend", box);
            }
            box.innerHTML = html;
          }, 120);
        });
        document.getElementById("jsonPathCopyBtn")?.addEventListener("click", () => {
          const txt = els.tabPanels.querySelector(".jsonpath-result .code")?.textContent || "";
          if (!txt) return showToast("Run a JSONPath query first");
          navigator.clipboard.writeText(txt).then(() => showToast("Result copied")).catch(() => fallbackCopyText(txt));
        });
      }
      const refStore = document.getElementById("refreshStorageBtn");
      if (refStore) refStore.addEventListener("click", refreshStorageView);
      const clrCook = document.getElementById("clearCookiesBtn");
      if (clrCook) clrCook.addEventListener("click", clearDomainCookies);
      if (state.tab === "storage") {
        refreshStorageView();
      }
    }
    function isCorsError(r) {
      if (!r || r.type !== "fetch" && r.type !== "xhr") return false;
      const errStr = String(r.error || "").toLowerCase();
      if (errStr.includes("cors") || errStr.includes("access-control")) return true;
      const origin = (() => {
        try {
          return new URL(r.url, state.tabUrl || void 0).origin;
        } catch (_) {
          return "";
        }
      })();
      const pageOrigin = pageOriginOf();
      if (!origin || !pageOrigin || origin === pageOrigin) return false;
      if (r.mocked) return false;
      if (r.statusCode === 0 && (errStr.includes("failed to fetch") || errStr.includes("network error"))) return true;
      const acao = r.responseHeaders?.["access-control-allow-origin"];
      if (r.statusCode && Object.keys(r.responseHeaders || {}).length && !acao && r.responseType !== "opaque") return true;
      return false;
    }
    function buildCorsPanel(r) {
      if (!isCorsError(r)) return "";
      const acao = r.responseHeaders?.["access-control-allow-origin"];
      const acam = r.responseHeaders?.["access-control-allow-methods"];
      const acah = r.responseHeaders?.["access-control-allow-headers"];
      const missing = [];
      if (!acao) missing.push("Access-Control-Allow-Origin");
      if (!acam) missing.push("Access-Control-Allow-Methods");
      if (!acah) missing.push("Access-Control-Allow-Headers");
      return `<div class="cors-panel">
    <h4>\u26A0\uFE0F CORS Issue Detected</h4>
    ${missing.length ? `<p><strong>Missing response headers:</strong> ${missing.map((h) => `<code>${h}</code>`).join(", ")}</p>` : ""}
    <p><strong>Fix (server-side):</strong></p>
    <pre class="cors-fix">Access-Control-Allow-Origin: *
Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS
Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With</pre>
    <p style="font-size:11px;color:var(--text-2)">If you control the server, add these headers to your response (or to the OPTIONS preflight response). For development, consider a CORS proxy or browser extension.</p>
  </div>`;
    }
    async function loadPersistedData() {
      try {
        const d = await chrome.storage.local.get(["__annotations", "__envVars", "__sessions", "__alertRules", "__alertHistory", "__pinned", "__openapiSpec"]);
        if (d.__annotations) state.annotations = d.__annotations;
        if (d.__envVars) state.envVars = d.__envVars;
        if (Array.isArray(d.__sessions)) state.sessions = d.__sessions;
        if (Array.isArray(d.__alertRules)) state.alertRules = d.__alertRules;
        if (Array.isArray(d.__alertHistory)) state.alertHistory = d.__alertHistory;
        if (Array.isArray(d.__pinned)) d.__pinned.forEach((id) => state.pinnedIds.add(String(id)));
        if (d.__openapiSpec) state.openapiSpec = d.__openapiSpec;
        state.listHash = "";
        renderList();
        emit("persistedLoaded");
      } catch (_) {
      }
    }
    function applyEnvVars(text) {
      if (!text || typeof text !== "string") return text;
      const vars = state.envVars.envs?.[state.envVars.active] || {};
      return text.replace(/\{\{([^}]+)\}\}/g, (_, key) => vars[key.trim()] ?? `{{${key}}}`);
    }
    function openEnvModal() {
      renderEnvModal();
      $("envModal")?.classList.remove("hidden");
    }
    function closeEnvModal() {
      $("envModal")?.classList.add("hidden");
    }
    function renderEnvModal() {
      const { active, envs } = state.envVars;
      const sel = $("envActiveSelect");
      if (sel) {
        sel.innerHTML = Object.keys(envs).map((e) => `<option${e === active ? " selected" : ""}>${escHtml(e)}</option>`).join("");
        sel.onchange = () => {
          state.envVars.active = sel.value;
          renderEnvVarsTable();
        };
      }
      renderEnvVarsTable();
    }
    function renderEnvVarsTable() {
      const tbody = $("envVarsBody");
      if (!tbody) return;
      const vars = state.envVars.envs?.[state.envVars.active] || {};
      const isSecret = (k) => /secret|token|key|password|passwd|auth|credential/i.test(k);
      tbody.innerHTML = Object.entries(vars).map(([k, v]) => `
    <tr>
      <td><input class="env-key-input field-input" type="text" value="${escAttr(k)}" data-orig="${escAttr(k)}" /></td>
      <td><input class="env-val-input field-input" type="${isSecret(k) ? "password" : "text"}" value="${escAttr(v)}" title="${isSecret(k) ? "Secret \u2014 masked" : ""}" /></td>
      <td><button class="btn danger env-del-btn" data-key="${escAttr(k)}">\xD7</button></td>
    </tr>`).join("");
      tbody.querySelectorAll(".env-del-btn").forEach((btn) => {
        btn.onclick = () => {
          delete state.envVars.envs[state.envVars.active][btn.dataset.key];
          renderEnvVarsTable();
        };
      });
    }
    document.addEventListener("DOMContentLoaded", () => {
      $("envModalClose")?.addEventListener("click", closeEnvModal);
      $("envModalCancel")?.addEventListener("click", closeEnvModal);
      $("envModal")?.addEventListener("click", (e) => {
        if (e.target === $("envModal")) closeEnvModal();
      });
      $("envAddBtn")?.addEventListener("click", () => {
        const name = $("envNewName")?.value.trim();
        if (!name) return showToast("Enter environment name");
        state.envVars.envs[name] = {};
        state.envVars.active = name;
        $("envNewName").value = "";
        renderEnvModal();
      });
      $("envDeleteEnvBtn")?.addEventListener("click", () => {
        const { active, envs } = state.envVars;
        if (Object.keys(envs).length <= 1) return showToast("Cannot delete the only environment");
        delete envs[active];
        state.envVars.active = Object.keys(envs)[0];
        renderEnvModal();
      });
      $("envAddVarBtn")?.addEventListener("click", () => {
        if (!state.envVars.envs[state.envVars.active]) state.envVars.envs[state.envVars.active] = {};
        state.envVars.envs[state.envVars.active]["new_variable"] = "";
        renderEnvVarsTable();
      });
      $("envSaveBtn")?.addEventListener("click", () => {
        const tbody = $("envVarsBody");
        const newVars = {};
        tbody?.querySelectorAll("tr").forEach((tr) => {
          const k = tr.querySelector(".env-key-input")?.value.trim();
          const v = tr.querySelector(".env-val-input")?.value ?? "";
          if (k) newVars[k] = v;
        });
        state.envVars.envs[state.envVars.active] = newVars;
        chrome.storage.local.set({ __envVars: state.envVars }).catch(() => {
        });
        showToast("Environment saved");
        closeEnvModal();
      });
    });
    function openSessionsModal() {
      renderSessionsList();
      $("sessionsModal")?.classList.remove("hidden");
    }
    function closeSessionsModal() {
      $("sessionsModal")?.classList.add("hidden");
    }
    function renderSessionsList() {
      const container = $("sessionsList");
      if (!container) return;
      if (!state.sessions.length) {
        container.innerHTML = `<div class="empty" style="padding:20px;height:auto"><p>No saved sessions</p><small>Capture requests then click "Save Current"</small></div>`;
        return;
      }
      container.innerHTML = state.sessions.map((s, i) => `
    <div class="session-item">
      <div class="session-info">
        <strong>${escHtml(s.name)}</strong>
        <span>${s.requests.length} req \xB7 ${new Date(s.timestamp).toLocaleString()}</span>
      </div>
      <div style="display:flex;gap:4px">
        <button class="btn" data-session-load="${i}">Load</button>
        <button class="btn" data-session-export="${i}" title="Download as JSON">\u2B07</button>
        <button class="btn danger" data-session-del="${i}">\xD7</button>
      </div>
    </div>`).join("");
      container.querySelectorAll("[data-session-load]").forEach((btn) => {
        btn.onclick = () => {
          const idx = parseInt(btn.dataset.sessionLoad, 10);
          const sess = state.sessions[idx];
          const replace = state.all.length ? confirm(`Replace the current ${state.all.length} captured requests with session "${sess.name}"?

Cancel = merge instead.`) : true;
          importRequests(sess.requests.map((r) => ({ ...r, _seq: 0 })), replace).then(() => {
            showToast(`Loaded: ${sess.name}`);
            closeSessionsModal();
          });
        };
      });
      container.querySelectorAll("[data-session-export]").forEach((btn) => {
        btn.onclick = () => {
          const s = state.sessions[parseInt(btn.dataset.sessionExport, 10)];
          dl(new Blob([JSON.stringify({ exportedAt: (/* @__PURE__ */ new Date()).toISOString(), session: s.name, count: s.requests.length, requests: s.requests }, null, 2)], { type: "application/json" }), `session-${s.name.replace(/[^\w-]+/g, "_")}.json`);
        };
      });
      container.querySelectorAll("[data-session-del]").forEach((btn) => {
        btn.onclick = () => {
          const idx = parseInt(btn.dataset.sessionDel, 10);
          state.sessions.splice(idx, 1);
          chrome.storage.local.set({ __sessions: state.sessions }).catch(() => {
          });
          renderSessionsList();
          showToast("Session deleted");
        };
      });
    }
    document.addEventListener("DOMContentLoaded", () => {
      $("sessionsModalClose")?.addEventListener("click", closeSessionsModal);
      $("sessionsModalClose2")?.addEventListener("click", closeSessionsModal);
      $("sessionsModal")?.addEventListener("click", (e) => {
        if (e.target === $("sessionsModal")) closeSessionsModal();
      });
      $("saveSessionBtn")?.addEventListener("click", () => {
        const name = $("sessionNameInput")?.value.trim() || `Session \u2013 ${(/* @__PURE__ */ new Date()).toLocaleString()}`;
        if (!state.all.length) return showToast("Nothing to save \u2014 capture some requests first");
        const session = { name, timestamp: Date.now(), pageUrl: state.tabUrl || "", env: state.envVars.active, requests: [...state.all] };
        state.sessions.unshift(session);
        if (state.sessions.length > 20) state.sessions.length = 20;
        chrome.storage.local.set({ __sessions: state.sessions }).catch(() => {
        });
        if ($("sessionNameInput")) $("sessionNameInput").value = "";
        showToast(`Saved: ${name}`);
        renderSessionsList();
      });
    });
    function openAlertRulesModal() {
      renderAlertRulesList();
      $("alertRulesModal")?.classList.remove("hidden");
    }
    function closeAlertRulesModal() {
      $("alertRulesModal")?.classList.add("hidden");
    }
    function renderAlertRulesList() {
      const container = $("alertRulesList");
      if (!container) return;
      if (!state.alertRules.length) {
        container.innerHTML = `<div class="mocks-empty">No rules yet. Add one above.</div>`;
        return;
      }
      container.innerHTML = state.alertRules.map((r) => `
    <div class="alert-rule-item">
      <span class="sev sev-${r.severity || "medium"}">${r.severity || "medium"}</span>
      <div style="flex:1;min-width:0">
        <strong>${r.condition}</strong>${r.urlContains ? ` \xB7 URL contains "${escHtml(r.urlContains)}"` : ""}
        ${r.bodyText ? ` \xB7 body contains "${escHtml(r.bodyText)}"` : ""}
      </div>
      <button class="btn danger" data-alert-del="${r.id}">\xD7</button>
    </div>`).join("");
      renderAlertHistory();
      container.querySelectorAll("[data-alert-del]").forEach((btn) => {
        btn.onclick = () => {
          state.alertRules = state.alertRules.filter((r) => r.id !== btn.dataset.alertDel);
          chrome.storage.local.set({ __alertRules: state.alertRules }).catch(() => {
          });
          renderAlertRulesList();
        };
      });
    }
    document.addEventListener("DOMContentLoaded", () => {
      $("alertRulesModalClose")?.addEventListener("click", closeAlertRulesModal);
      $("alertRulesModalClose2")?.addEventListener("click", closeAlertRulesModal);
      $("alertRulesModal")?.addEventListener("click", (e) => {
        if (e.target === $("alertRulesModal")) closeAlertRulesModal();
      });
      const condSel = $("alertRuleCondition");
      const bodyInput = $("alertRuleBodyText");
      condSel?.addEventListener("change", () => {
        if (bodyInput) bodyInput.style.display = condSel.value === "bodyContains" ? "" : "none";
      });
      $("alertAddRuleBtn")?.addEventListener("click", () => {
        const urlContains = $("alertRuleUrl")?.value.trim() || "";
        const condition = $("alertRuleCondition")?.value || "4xx";
        const bodyText = condition === "bodyContains" ? $("alertRuleBodyText")?.value.trim() || "" : "";
        const severity = $("alertRuleSeverity")?.value || "medium";
        const rule = { id: String(Date.now()), urlContains, condition, bodyText, severity };
        state.alertRules.push(rule);
        chrome.storage.local.set({ __alertRules: state.alertRules }).catch(() => {
        });
        if ($("alertRuleUrl")) $("alertRuleUrl").value = "";
        renderAlertRulesList();
        showToast("Alert rule added");
      });
    });
    function checkAlertRules(requests) {
      if (!state.alertRules.length) return;
      for (const r of requests) {
        if (state.alertFiredIds.has(String(r.id))) continue;
        for (const rule of state.alertRules) {
          if (rule.urlContains && !r.url?.toLowerCase().includes(rule.urlContains.toLowerCase())) continue;
          let matched = false;
          if (rule.condition === "4xx") matched = r.statusCode >= 400 && r.statusCode < 500;
          else if (rule.condition === "5xx") matched = r.statusCode >= 500;
          else if (rule.condition === "slow") matched = r.responseTime > 2e3;
          else if (rule.condition === "cors") matched = isCorsError(r);
          else if (rule.condition === "bodyContains" && rule.bodyText) {
            const body = typeof r.responseBody === "string" ? r.responseBody : JSON.stringify(r.responseBody || "");
            matched = body.toLowerCase().includes(rule.bodyText.toLowerCase());
          }
          if (matched) {
            state.alertFiredIds.add(String(r.id));
            const path = (() => {
              try {
                return new URL(r.url).pathname;
              } catch (_) {
                return r.url || "";
              }
            })();
            const sev = rule.severity || "medium";
            const msg = `${rule.condition.toUpperCase()} matched \u2014 ${path}`;
            fireAlertBanner(`\u{1F514} [${sev.toUpperCase()}] ${msg}`, sev);
            pushLiveHud("alert", `\u{1F514} ${msg}`, r.id);
            state.alertHistory.unshift({ ts: Date.now(), severity: sev, msg, requestId: String(r.id), url: r.url });
            if (state.alertHistory.length > 100) state.alertHistory.length = 100;
            chrome.storage.local.set({ __alertHistory: state.alertHistory }).catch(() => {
            });
            emit("alert", state.alertHistory[0]);
            break;
          }
        }
      }
    }
    function fireAlertBanner(msg, severity = "medium") {
      const banner = $("alertBanner");
      const text = $("alertBannerText");
      if (!banner || !text) return;
      text.textContent = msg;
      banner.className = "alert-banner sev-bg-" + severity;
      clearTimeout(banner._timer);
      banner._timer = setTimeout(() => banner.classList.add("hidden"), severity === "critical" ? 15e3 : 8e3);
    }
    function renderAlertHistory() {
      const box = $("alertHistoryList");
      if (!box) return;
      if (!state.alertHistory.length) {
        box.innerHTML = '<div class="mocks-empty">No alerts fired yet.</div>';
        return;
      }
      box.innerHTML = state.alertHistory.slice(0, 40).map((h) => `<div class="alert-hist-item" data-req="${escAttr(h.requestId || "")}"><span class="sev sev-${h.severity}">${h.severity}</span><span class="alert-hist-time">${new Date(h.ts).toLocaleTimeString()}</span><span class="alert-hist-msg" title="${escAttr(h.url || "")}">${escHtml(h.msg)}</span></div>`).join("");
      box.querySelectorAll(".alert-hist-item").forEach((el2) => {
        el2.onclick = () => {
          const id = el2.dataset.req;
          if (id && state.all.some((r) => String(r.id) === id)) {
            state.selectedId = id;
            state.listHash = "";
            closeAlertRulesModal();
            emit("switchModule", "network");
            renderList();
            renderDetail();
          }
        };
      });
    }
    function buildPowerShellCode(r) {
      const hasBody = r.requestBody && !["GET", "HEAD"].includes(r.method);
      const bodyStr = hasBody ? typeof r.requestBody === "string" ? r.requestBody : JSON.stringify(r.requestBody) : "";
      const headers = Object.entries(r.requestHeaders || {}).map(([k, v]) => `  "${k}" = "${v}"`).join("\n");
      return `$headers = @{
${headers}
}
${hasBody ? `$body = @'
${bodyStr}
'@
` : ""}$response = Invoke-RestMethod -Uri "${r.url}" \\
  -Method ${r.method} \\
  -Headers $headers${hasBody ? ' \\\n  -Body $body -ContentType "application/json"' : ""}

$response | ConvertTo-Json -Depth 10`;
    }
    function buildHttpxCode(r) {
      const hasBody = r.requestBody && !["GET", "HEAD"].includes(r.method);
      const headers = Object.entries(r.requestHeaders || {}).map(([k, v]) => `    "${k}": "${v}",`).join("\n");
      const bodyStr = hasBody ? typeof r.requestBody === "string" ? r.requestBody : JSON.stringify(r.requestBody, null, 4) : "";
      return `import httpx
import asyncio

async def main():
    headers = {
${headers}
    }
    ${hasBody ? `payload = ${bodyStr}
    ` : ""}async with httpx.AsyncClient() as client:
        response = await client.${r.method.toLowerCase()}(
            "${r.url}",
            headers=headers,${hasBody ? "\n            json=payload," : ""}
        )
        print(response.status_code)
        print(response.text)

asyncio.run(main())`;
    }
    window.TDM = {
      state,
      els,
      $,
      on,
      emit,
      showToast,
      renderList,
      renderDetail,
      refresh,
      scheduleRefresh,
      filterRequests,
      clearAll,
      togglePause,
      importRequests,
      escHtml,
      escAttr,
      section,
      kvBlock,
      fmtBody,
      normUrl,
      tryUrl,
      shortUrl,
      statusClassOf,
      statusLabel,
      maybeMask,
      applyEnvVars,
      dl,
      buildCurl,
      buildFetch,
      buildPythonCode,
      buildNodeCode,
      buildGoCode,
      buildRustCode,
      buildTypeScript,
      buildPhp,
      buildPowerShellCode,
      buildHttpxCode,
      generateTypeScript,
      generateZodSchema,
      decodeJwt,
      isCorsError,
      redactHeaders,
      prunePayloadForAi,
      aiRequestData,
      openEditModal,
      openMocksModal,
      mockFromRequest,
      openDiffModal,
      openEnvModal,
      openSessionsModal,
      openAlertRulesModal,
      openAuditModal,
      openHeaderRulesModal,
      exportJson,
      exportHar,
      exportPostman,
      exportOpenApiSpec,
      exportSelection,
      selectedRequests,
      fireAlertBanner,
      renderMarkdown,
      limitAiValue,
      updateMocksChip,
      selectRequest(id) {
        state.selectedId = id == null ? null : String(id);
        state.listHash = "";
        renderList();
        renderDetail();
        const item = els.list.querySelector(`.request-item[data-id="${CSS.escape(String(id))}"]`);
        if (item) item.scrollIntoView({ block: "nearest" });
      },
      setOpenApiSpec(spec) {
        state.openapiSpec = spec || null;
        chrome.storage.local.set({ __openapiSpec: spec || null }).catch(() => {
        });
        _lastDetailKey = "";
        renderDetail();
      },
      setEnvVar(key, value) {
        const env = state.envVars.envs[state.envVars.active] || (state.envVars.envs[state.envVars.active] = {});
        env[key] = value;
        chrome.storage.local.set({ __envVars: state.envVars }).catch(() => {
        });
      },
      setInspectedTab(tabId, tabUrl = "") {
        if (!tabId) return;
        state.tabId = Number(tabId);
        if (tabUrl) state.tabUrl = String(tabUrl);
        state.seq = 0;
        state.all = [];
        state.selectedId = null;
        state.listHash = "";
        refresh().then(() => emit("refresh"));
      },
      activeEnv() {
        return state.envVars.envs?.[state.envVars.active] || {};
      }
    };
  })();
})();
