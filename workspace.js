(() => {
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

  // src/workspace.js
  (function() {
    "use strict";
    const T = window.TDM;
    const L = window.TDMLib;
    if (!T || !L) {
      console.error("[TDM] workspace: bridge or lib missing");
      return;
    }
    const { state, $, escHtml, escAttr, showToast, on, emit } = T;
    const modules = /* @__PURE__ */ new Map();
    const commands = [];
    let activeModule = "network";
    const host = $("moduleHost");
    const networkModule = $("networkModule");
    const WS = window.TDMWS = {
      registerModule(id, def) {
        modules.set(id, def);
      },
      registerCommand(cmd) {
        commands.push(cmd);
      },
      switchModule,
      activeModule: () => activeModule,
      h,
      table,
      download,
      fmtMs,
      pct,
      storageGet,
      storageSet,
      send,
      sparkline,
      gauge,
      sortable,
      confirmBox
    };
    function h(strings, ...vals) {
      return strings.reduce((acc, s, i) => acc + s + (i < vals.length ? vals[i] == null ? "" : vals[i] : ""), "");
    }
    function fmtMs(v) {
      return v == null ? "\u2014" : Math.round(v) + " ms";
    }
    function pct(a, b) {
      return b ? Math.round(a / b * 100) : 0;
    }
    function download(name, text, type = "text/plain") {
      T.dl(new Blob([text], { type }), name);
    }
    function storageGet(keys) {
      return new Promise((res) => chrome.storage.local.get(keys, (d) => res(d || {})));
    }
    function storageSet(obj) {
      return new Promise((res) => chrome.storage.local.set(obj, res));
    }
    function send(msg) {
      return new Promise((res) => {
        try {
          chrome.runtime.sendMessage(msg, (r) => {
            void chrome.runtime.lastError;
            res(r || null);
          });
        } catch (_) {
          res(null);
        }
      });
    }
    function confirmBox(msg) {
      return Promise.resolve(window.confirm(msg));
    }
    function table(cols, rows, opts = {}) {
      const head = cols.map((c, i) => `<th data-col="${i}" class="${c.num ? "num" : ""}${opts.sortCol === i ? " sorted" + (opts.sortAsc ? " asc" : "") : ""}">${escHtml(c.label)}</th>`).join("");
      const body = rows.length ? rows.map((r) => `<tr${r.id != null ? ` data-id="${escAttr(String(r.id))}" class="clickable"` : ""}>${r.cells.map((cell, i) => `<td class="${cols[i].num ? "num" : ""}${cols[i].mono ? " mono" : ""}">${cell}</td>`).join("")}</tr>`).join("") : `<tr><td colspan="${cols.length}" class="ws-empty">${escHtml(opts.empty || "Nothing to show yet")}</td></tr>`;
      return `<table class="ws-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
    }
    function sortable(tableEl, rerender, current) {
      tableEl.querySelectorAll("th").forEach((th) => {
        th.addEventListener("click", () => {
          const col = Number(th.dataset.col);
          const asc = current.col === col ? !current.asc : false;
          rerender(col, asc);
        });
      });
    }
    function sparkline(values, { width = 300, height = 44, color = "var(--accent)" } = {}) {
      if (!values.length) return "";
      const max = Math.max(1, ...values);
      const step = width / Math.max(1, values.length - 1);
      const pts = values.map((v, i) => `${(i * step).toFixed(1)},${(height - v / max * (height - 4) - 2).toFixed(1)}`);
      return `<svg class="sparkline" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none"><polyline fill="none" stroke="${color}" stroke-width="1.5" points="${pts.join(" ")}"/><polyline fill="${color}" fill-opacity=".12" stroke="none" points="0,${height} ${pts.join(" ")} ${width},${height}"/></svg>`;
    }
    function gauge(score, label) {
      const r = 26;
      const c = 2 * Math.PI * r;
      const v = Math.max(0, Math.min(100, score));
      const color = v >= 80 ? "var(--green)" : v >= 50 ? "var(--orange)" : "var(--red)";
      return `<div class="gauge"><svg width="64" height="64" viewBox="0 0 64 64"><circle cx="32" cy="32" r="${r}" stroke="var(--bg-3)" stroke-width="7" fill="none"/><circle class="gauge-arc" cx="32" cy="32" r="${r}" stroke="${color}" stroke-width="7" fill="none" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - v / 100)}" transform="rotate(-90 32 32)"/><text x="32" y="36" text-anchor="middle" font-size="14" font-weight="700" fill="var(--text)">${v}</text></svg><div><div class="stat-big" style="font-size:16px">${escHtml(label)}</div><div class="stat-sub">${v >= 80 ? "Healthy" : v >= 50 ? "Needs attention" : "At risk"}</div></div></div>`;
    }
    const TITLES = { home: "Home", network: "Network Explorer", api: "API Workspace", perf: "Performance Lab", security: "Security Center", agent: "STARAGENT", automation: "Automation Studio", toolbox: "Developer Toolbox", console: "JS/TS Console", data: "Data & Settings" };
    const ORDER = ["home", "network", "api", "perf", "security", "agent", "automation", "toolbox", "console", "data"];
    function switchModule(id) {
      if (!TITLES[id]) id = "network";
      const prev = modules.get(activeModule);
      if (prev && prev.onHide && activeModule !== id) {
        try {
          prev.onHide();
        } catch (_) {
        }
      }
      activeModule = id;
      document.body.className = document.body.className.replace(/\bmod-\S+/g, "").trim() + " mod-" + id;
      $("sidebarNav").querySelectorAll(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.module === id));
      $("moduleTitle").textContent = TITLES[id];
      const isNetwork = id === "network";
      networkModule.hidden = !isNetwork;
      host.hidden = isNetwork;
      document.querySelectorAll(".app-header .actions > *").forEach((el2) => {
        const keep = ["aiBtn", "kbHelpBtn", "envVarsBtn", "sessionsBtn", "alertRulesBtn", "pauseBtn", "mocksBtn", "headerRulesBtn", "harFileInput"];
        el2.hidden = !isNetwork && !keep.includes(el2.id);
      });
      if (!isNetwork) {
        const def = modules.get(id);
        clearEl(host);
        if (def) {
          try {
            def.render(host);
            if (def.onShow) def.onShow(host);
          } catch (err) {
            console.error("[TDM] module", id, err);
            host.appendChild(el("div", { class: "ws" }, [el("div", { class: "error-banner", text: `Module failed to render: ${String(err?.message || err)}` })]));
          }
        } else {
          host.appendChild(el("div", { class: "ws" }, [el("div", { class: "ws-empty", text: `Module "${id}" is not available.` })]));
        }
      } else {
        state.listHash = "";
        T.renderList();
      }
      try {
        localStorage.setItem("__tdm_module", id);
      } catch (_) {
      }
      emit("moduleChanged", id);
    }
    function refreshActiveModule() {
      if (activeModule === "network") return;
      const def = modules.get(activeModule);
      if (def && def.onRefresh) {
        try {
          def.onRefresh(host);
        } catch (err) {
          console.error("[TDM] onRefresh", activeModule, err);
        }
      }
    }
    let _storeTimer = null;
    function updateStatusBar() {
      const sbCapture = $("sbCapture");
      if (sbCapture) {
        sbCapture.textContent = state.paused ? "\u23F8 paused" : "\u25CF capturing";
        sbCapture.className = state.paused ? "sb-off" : "sb-on";
      }
      const sbTab = $("sbTab");
      if (sbTab) {
        let host2 = "\u2014";
        try {
          host2 = state.tabUrl ? new URL(state.tabUrl).host : "\u2014";
        } catch (_) {
        }
        sbTab.textContent = `tab: ${host2}`;
        sbTab.title = state.tabUrl || "";
        const lbl = $("tabSwitchLabel");
        if (lbl) lbl.textContent = host2;
      }
      const sbEnv = $("sbEnv");
      if (sbEnv) sbEnv.textContent = `env: ${state.envVars?.active || "Default"}`;
      const sbMocks = $("sbMocks");
      if (sbMocks) sbMocks.textContent = `mocks: ${(state.mocks || []).filter((m) => m.enabled).length}`;
      const sbAlerts = $("sbAlerts");
      if (sbAlerts) {
        const n = state.alertHistory.filter((a) => Date.now() - a.ts < 36e5).length;
        sbAlerts.textContent = `alerts: ${n}`;
        sbAlerts.className = n ? "sb-bad" : "";
      }
      const badge = $("navNetworkBadge");
      if (badge) {
        const errs = state.all.filter(L.isError).length;
        badge.textContent = state.all.length ? String(state.all.length) : "";
        badge.classList.toggle("bad", errs > 0);
        badge.title = errs ? `${errs} failed` : "";
      }
      const sbadge = $("navSecurityBadge");
      if (sbadge && state.all.length) {
        try {
          const a = L.securityAudit(state.all.filter(L.isApi).slice(0, 300), pageOrigin());
          const n = a.summary.critical + a.summary.high;
          sbadge.textContent = n ? String(n) : "";
          sbadge.classList.toggle("bad", n > 0);
        } catch (_) {
        }
      }
      if (!_storeTimer) {
        _storeTimer = setTimeout(async () => {
          _storeTimer = null;
          const res = await send({ action: "getSettings" });
          const sbStore = $("sbStorage");
          if (sbStore && res?.ok) sbStore.textContent = `store: ${res.storage?.records ?? 0} rec \xB7 ${res.tabsTracked} tab${res.tabsTracked === 1 ? "" : "s"}`;
        }, 5e3);
      }
    }
    function pageOrigin() {
      try {
        return state.tabUrl ? new URL(state.tabUrl).origin : null;
      } catch (_) {
        return null;
      }
    }
    let paletteIdx = 0;
    let paletteItems = [];
    function openPalette() {
      $("paletteBackdrop").classList.remove("hidden");
      const input = $("paletteInput");
      input.value = "";
      renderPalette("");
      setTimeout(() => input.focus(), 0);
    }
    function closePalette() {
      $("paletteBackdrop").classList.add("hidden");
      $("paletteInput").blur();
    }
    function paletteCandidates(q) {
      const items = [];
      for (const id of ORDER) items.push({ id: "mod:" + id, label: `Go to ${TITLES[id]}`, icon: $("sidebarNav").querySelector(`[data-module="${id}"] .nav-icon`)?.textContent || "\u25B8", group: "Modules", hint: `Alt+${ORDER.indexOf(id) + 1}`, run: () => switchModule(id) });
      for (const c of commands) {
        if (!c.when || c.when()) items.push({ ...c, group: c.group || "Actions" });
      }
      if (q.length >= 2) {
        const ql2 = q.toLowerCase();
        state.all.filter((r) => (r.url || "").toLowerCase().includes(ql2)).slice(0, 12).forEach((r) => items.push({ id: "req:" + r.id, label: `${r.method} ${T.shortUrl(r.url, 70)}`, icon: "\u2197", group: "Requests", hint: r.statusCode || "\u2026", run: () => {
          switchModule("network");
          T.selectRequest(r.id);
        } }));
      }
      if (!q) return items;
      const ql = q.toLowerCase();
      const score = (s) => {
        const l = s.toLowerCase();
        if (l.startsWith(ql)) return 3;
        if (l.includes(ql)) return 2;
        let i = 0;
        for (const ch of l) {
          if (ch === ql[i]) i++;
          if (i === ql.length) return 1;
        }
        return 0;
      };
      return items.map((it) => ({ it, s: score(it.label) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).map((x) => x.it);
    }
    function renderPalette(q) {
      paletteItems = paletteCandidates(q);
      paletteIdx = 0;
      const list = $("paletteList");
      let lastGroup = null;
      list.innerHTML = paletteItems.length ? paletteItems.map((it, i) => {
        const g = it.group !== lastGroup && !q ? `<div class="palette-group">${escHtml(it.group)}</div>` : "";
        lastGroup = it.group;
        return g + `<div class="palette-item${i === 0 ? " active" : ""}" data-idx="${i}"><span class="p-icon">${it.icon || "\u2022"}</span><span class="p-label">${escHtml(it.label)}</span><span class="p-hint">${escHtml(String(it.hint || ""))}</span></div>`;
      }).join("") : '<div class="ws-empty">No matching command</div>';
    }
    function runPalette(i) {
      const it = paletteItems[i];
      if (!it) return;
      closePalette();
      try {
        it.run();
      } catch (err) {
        showToast("Command failed: " + (err.message || err));
      }
    }
    function initPalette() {
      const input = $("paletteInput");
      input.addEventListener("input", () => renderPalette(input.value.trim()));
      input.addEventListener("keydown", (e) => {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          paletteIdx = Math.min(paletteItems.length - 1, paletteIdx + 1);
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          paletteIdx = Math.max(0, paletteIdx - 1);
        } else if (e.key === "Enter") {
          e.preventDefault();
          runPalette(paletteIdx);
          return;
        } else if (e.key === "Escape") {
          closePalette();
          return;
        } else return;
        $("paletteList").querySelectorAll(".palette-item").forEach((el2) => el2.classList.toggle("active", Number(el2.dataset.idx) === paletteIdx));
        $("paletteList").querySelector(".palette-item.active")?.scrollIntoView({ block: "nearest" });
      });
      $("paletteList").addEventListener("click", (e) => {
        const it = e.target.closest(".palette-item");
        if (it) runPalette(Number(it.dataset.idx));
      });
      $("paletteBackdrop").addEventListener("click", (e) => {
        if (e.target === $("paletteBackdrop")) closePalette();
      });
      $("paletteBtn")?.addEventListener("click", openPalette);
      on("commandPalette", openPalette);
      on("escape", closePalette);
      const cmd = (id, label, icon, run, extra = {}) => WS.registerCommand({ id, label, icon, run, ...extra });
      cmd("pause", "Pause / resume capture", "\u23EF", () => T.togglePause(), { hint: "K" });
      cmd("clear", "Clear captured requests", "\u{1F9F9}", () => T.clearAll(), { hint: "C" });
      cmd("export-json", "Export all as JSON", "\u{1F4C4}", () => T.exportJson());
      cmd("export-har", "Export all as HAR", "\u{1F5C2}\uFE0F", () => T.exportHar());
      cmd("export-postman", "Export Postman collection", "\u{1F4EE}", () => T.exportPostman());
      cmd("export-openapi", "Export OpenAPI 3.0 spec", "\u{1F4DC}", () => T.exportOpenApiSpec());
      cmd("export-debug", "Download one-click debug report", "\u{1F41E}", () => download(`tdm-debug-report-${Date.now()}.md`, L.debugReport(state.all, state.tabUrl), "text/markdown"));
      cmd("mocks", "Open mock rules", "\u26A1", () => T.openMocksModal());
      cmd("headers", "Open header rewriter", "\u26A1", () => T.openHeaderRulesModal());
      cmd("env", "Open environment variables", "\u{1F527}", () => T.openEnvModal());
      cmd("sessions", "Open capture sessions", "\u{1F4BE}", () => T.openSessionsModal());
      cmd("alerts", "Open alert rules", "\u{1F514}", () => T.openAlertRulesModal());
      cmd("audit", "Run AI security audit", "\u{1F6E1}\uFE0F", () => T.openAuditModal());
      cmd("diff", "Compare two requests", "\u21C4", () => T.openDiffModal());
      cmd("mask", "Toggle secret masking", "\u{1F441}", () => $("maskToggleBtn")?.click(), { hint: "M" });
      cmd("group", "Toggle group by domain", "\u229E", () => $("groupByDomainBtn")?.click());
      cmd("layout", "Toggle stacked / side-by-side layout", "\u2B12", () => $("layoutBtn")?.click());
      cmd("onboarding", "Show the welcome tour", "\u{1F44B}", () => openOnboarding(0));
      cmd("shortcuts", "Keyboard shortcuts", "\u2328\uFE0F", () => $("kbHelpModal")?.classList.remove("hidden"));
      cmd("sidebar", "Collapse / expand sidebar", "\u27E8", () => $("sidebarCollapseBtn")?.click());
      cmd("switch-tab", "Attach inspector to another tab\u2026", "\u{1F517}", () => openTabSwitcher());
    }
    async function openTabSwitcher() {
      const existing = $("tdmTabSwitchMenu");
      if (existing) {
        existing.remove();
        return;
      }
      const res = await send({ action: "listTabs" });
      if (!res?.ok) return showToast("Could not list tabs");
      const tabs = res.tabs || [];
      const btn = $("tabSwitchBtn");
      const rect = btn ? btn.getBoundingClientRect() : { left: 180, bottom: 40 };
      const menuW = Math.min(340, window.innerWidth - 16);
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - menuW - 8));
      const top = Math.min(rect.bottom + 4, window.innerHeight - 120);
      const menu = document.createElement("div");
      menu.id = "tdmTabSwitchMenu";
      menu.className = "dropdown-menu";
      menu.style.cssText = `position:fixed;left:${Math.round(left)}px;top:${Math.round(top)}px;width:${Math.round(menuW)}px;max-height:60vh;overflow:auto;z-index:4000`;
      menu.innerHTML = tabs.length ? tabs.map((t) => `<button class="dropdown-item" data-tab="${t.id}" title="${escAttr(t.url)}" style="display:flex;gap:8px;align-items:center"><span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${t.id === state.tabId ? "\u25CF " : ""}${escHtml(t.title || t.url)}</span><span class="nav-badge">${t.captured}</span></button>`).join("") : '<div class="ws-empty">No http(s) tabs open</div>';
      document.body.appendChild(menu);
      const close = () => {
        menu.remove();
        document.removeEventListener("click", close);
      };
      setTimeout(() => document.addEventListener("click", close), 0);
      menu.addEventListener("click", (e) => {
        const b = e.target.closest("[data-tab]");
        if (!b) return;
        const id = Number(b.dataset.tab);
        if (id === state.tabId) return close();
        const u = new URL(location.href);
        u.searchParams.set("tabId", String(id));
        location.href = u.toString();
      });
    }
    const STEPS = [
      { title: "Welcome to the 2.0 workspace", body: "The inspector is now organised into nine workspaces in the left sidebar. The Network Explorer you know is still the default \u2014 everything else is additive.", list: ["<b>Ctrl+K</b> opens the command palette for any action", "<b>Alt+1\u20269</b> jumps between workspaces", "The status bar at the bottom shows capture state, environment, mocks and alerts"] },
      { title: "Network Explorer upgrades", body: "The request list now virtualises thousands of rows, supports multi-select and has richer filters.", list: ["<b>Ctrl+click</b> / <b>Shift+click</b> to multi-select \u2192 bulk export, delete, compare", "New filter chips: 3rd-party, Auth, Redirects, Noted; content-type and size filters", "New detail tabs: <b>Timing</b> (DNS/TLS/TTFB, cache, initiator) and <b>Security</b>", "<b>Ctrl+F</b> finds inside the detail panel \xB7 <b>M</b> masks secrets"] },
      { title: "API Workspace", body: "Build collections from captured traffic or import cURL / Postman / OpenAPI / Insomnia, then run them with assertions, variable extraction and chaining.", list: ["Sequential or parallel runs with pass/fail reports (JUnit / JSON / Markdown export)", "Mock engine: conditional rules, response sequences, offline & timeout simulation, fixtures", "Contract testing: validate live responses against an OpenAPI spec"] },
      { title: "Performance & Security", body: "Performance Lab profiles endpoints (P50/P90/P95/P99), spots regressions against a saved baseline and analyses page resources. Security Center runs an instant rule-based audit with severity, suppression and HTML reports.", list: ["Dependency graph shows page \u2192 script \u2192 API relationships", "Session comparison diffs two saved captures"] },
      { title: "Automation, Toolbox & STARAGENT", body: "Automation Studio adds a DOM element picker, workflow recorder/player, screenshots and page data extraction. The Toolbox bundles 20+ developer utilities. STARAGENT gains streaming, PII redaction and specialised agents.", list: ["Everything stays local \u2014 captures live in IndexedDB, keys in chrome.storage", "Tune capture limits, retention and masking in Data & Settings"] }
    ];
    let stepIdx = 0;
    function openOnboarding(i) {
      stepIdx = i || 0;
      renderOnboarding();
      $("onboardingModal").classList.remove("hidden");
    }
    function renderOnboarding() {
      const s = STEPS[stepIdx];
      $("onboardingBody").innerHTML = `<div class="onboard-step"><h3>${escHtml(s.title)}</h3><p>${escHtml(s.body)}</p><ul>${s.list.map((l) => `<li>${l}</li>`).join("")}</ul><div class="onboard-dots">${STEPS.map((_, i) => `<span class="${i === stepIdx ? "on" : ""}"></span>`).join("")}</div></div>`;
      $("onboardingPrev").disabled = stepIdx === 0;
      $("onboardingNext").textContent = stepIdx === STEPS.length - 1 ? "Get started \u2713" : "Next \u203A";
    }
    function closeOnboarding() {
      $("onboardingModal").classList.add("hidden");
      if ($("onboardingDontShow").checked) send({ action: "setSettings", settings: { onboardingDone: true } });
    }
    function initOnboarding() {
      $("onboardingClose").addEventListener("click", closeOnboarding);
      $("onboardingPrev").addEventListener("click", () => {
        stepIdx = Math.max(0, stepIdx - 1);
        renderOnboarding();
      });
      $("onboardingNext").addEventListener("click", () => {
        if (stepIdx >= STEPS.length - 1) closeOnboarding();
        else {
          stepIdx++;
          renderOnboarding();
        }
      });
      let shown = false;
      on("settings", (s) => {
        if (!shown && s && s.onboardingDone === false) {
          shown = true;
          setTimeout(() => openOnboarding(0), 600);
        }
      });
    }
    WS.registerModule("home", {
      render(el2) {
        const api = state.all.filter(L.isApi);
        const errs = api.filter(L.isError);
        const p = L.percentiles(api.map((r) => r.responseTime));
        const stats = L.endpointStats(api).slice(0, 6);
        const sec = api.length ? L.securityAudit(api.slice(0, 300), pageOrigin()) : { score: 100, summary: { critical: 0, high: 0 }, findings: [] };
        const jsErrors = state.all.filter((r) => r.type === "error");
        const buckets = [];
        if (api.length) {
          const ts = api.map((r) => r.timestamp || 0).filter(Boolean);
          const min = Math.min(...ts);
          const max = Math.max(...ts);
          const n = Math.max(8, Math.min(60, Math.ceil((max - min) / 5e3) + 1));
          for (let i = 0; i < n; i++) buckets.push(0);
          ts.forEach((t) => {
            const i = Math.min(n - 1, Math.floor((t - min) / 5e3));
            buckets[i]++;
          });
        }
        const recentAlerts = state.alertHistory.slice(0, 5);
        el2.innerHTML = `<div class="ws">
        <div class="ws-head"><div><h1>Home</h1><p>${escHtml(state.tabUrl || "No tab attached \u2014 open a page and reopen the inspector, or use the \u{1F517} tab switcher.")}</p></div>
          <div class="ws-actions"><button class="btn" data-act="tab">\u{1F517} Attach tab</button><button class="btn" data-act="pause">${state.paused ? "\u25B6 Resume" : "\u23F8 Pause"}</button><button class="btn danger" data-act="clear">Clear</button><button class="btn accent" data-act="debug">\u{1F41E} Debug report</button></div></div>
        <div class="ws-grid">
          <div class="ws-card clickable" data-go="network"><h3>Requests</h3><div class="stat-big">${api.length}</div><div class="stat-sub">${state.all.length - api.length} events/errors \xB7 ${state.paused ? "capture paused" : "live"}</div>${sparkline(buckets)}</div>
          <div class="ws-card clickable" data-go="network" data-chip="err"><h3>Error rate</h3><div class="stat-big ${errs.length ? pct(errs.length, api.length) > 10 ? "stat-bad2" : "stat-warn" : "stat-good"}">${pct(errs.length, api.length)}%</div><div class="stat-sub">${errs.length} failed \xB7 ${jsErrors.length} JS error${jsErrors.length === 1 ? "" : "s"}</div></div>
          <div class="ws-card clickable" data-go="perf"><h3>Latency</h3><div class="stat-big ${p.p95 > 1500 ? "stat-bad2" : p.p95 > 600 ? "stat-warn" : "stat-good"}">${fmtMs(p.p95)}</div><div class="stat-sub">P95 \xB7 avg ${fmtMs(p.avg)} \xB7 P99 ${fmtMs(p.p99)}</div></div>
          <div class="ws-card clickable" data-go="security"><h3>Security score</h3>${gauge(sec.score, `${sec.summary.critical} critical \xB7 ${sec.summary.high} high`)}</div>
          <div class="ws-card clickable" data-go="api"><h3>Mocks & env</h3><div class="stat-big">${(state.mocks || []).filter((m) => m.enabled).length}</div><div class="stat-sub">active mocks \xB7 env \u201C${escHtml(state.envVars?.active || "Default")}\u201D</div></div>
          <div class="ws-card clickable" data-act="alerts"><h3>Alerts (1h)</h3><div class="stat-big ${recentAlerts.length ? "stat-warn" : ""}">${state.alertHistory.filter((a) => Date.now() - a.ts < 36e5).length}</div><div class="stat-sub">${state.alertRules.length} rule${state.alertRules.length === 1 ? "" : "s"} configured</div></div>
        </div>
        <div class="two-col">
          <div class="ws-section"><h2>Slowest endpoints <span class="hint">by P95</span></h2>${table([{ label: "Endpoint", mono: true }, { label: "Calls", num: true }, { label: "P95", num: true }, { label: "Err %", num: true }], stats.map((s) => ({ id: s.key, cells: [`${escHtml(s.method)} ${escHtml(s.endpoint.replace(/^https?:\/\//, ""))}`, s.count, fmtMs(s.p95), `${s.errorRate}%`] })), { empty: "No API traffic captured yet" })}</div>
          <div class="ws-section"><h2>Recent alerts & findings</h2>${recentAlerts.length ? `<div class="ws-list">${recentAlerts.map((a) => `<div class="ws-list-item" data-req="${escAttr(a.requestId || "")}"><span class="sev sev-${a.severity}">${a.severity}</span><span class="grow">${escHtml(a.msg)}</span><span class="stat-sub">${new Date(a.ts).toLocaleTimeString()}</span></div>`).join("")}</div>` : ""}${sec.findings.slice(0, 5).length ? `<div class="ws-list" style="margin-top:8px">${sec.findings.slice(0, 5).map((f) => `<div class="ws-list-item" data-req="${escAttr(String(f.requestId ?? ""))}"><span class="sev sev-${f.severity}">${f.severity}</span><span class="grow" title="${escAttr(f.detail)}">${escHtml(f.title)}</span></div>`).join("")}</div>` : !recentAlerts.length ? '<div class="ws-empty">No alerts or findings yet</div>' : ""}</div>
        </div>
        <div class="ws-section"><h2>Quick actions</h2><div class="tool-grid">
          <div class="tool-card" data-go="api"><span class="t-icon">\u{1F680}</span>Build a collection</div>
          <div class="tool-card" data-act="mocks"><span class="t-icon">\u26A1</span>Mock an endpoint</div>
          <div class="tool-card" data-go="security"><span class="t-icon">\u{1F6E1}\uFE0F</span>Run security audit</div>
          <div class="tool-card" data-go="perf"><span class="t-icon">\u{1F4C9}</span>Profile performance</div>
          <div class="tool-card" data-go="automation"><span class="t-icon">\u{1F3AF}</span>Pick a DOM element</div>
          <div class="tool-card" data-go="toolbox"><span class="t-icon">\u{1F9F0}</span>Open toolbox</div>
          <div class="tool-card" data-act="sessions"><span class="t-icon">\u{1F4BE}</span>Save this session</div>
          <div class="tool-card" data-act="tour"><span class="t-icon">\u{1F44B}</span>Take the tour</div>
        </div></div>
      </div>`;
        el2.querySelectorAll("[data-go]").forEach((c) => c.addEventListener("click", () => {
          if (c.dataset.chip) {
            state.activeFilterChip = c.dataset.chip;
            $("filterChips")?.querySelectorAll(".chip[data-filter]").forEach((ch) => ch.classList.toggle("active", ch.dataset.filter === c.dataset.chip));
            state.listHash = "";
          }
          switchModule(c.dataset.go);
        }));
        el2.querySelectorAll("[data-act]").forEach((c) => c.addEventListener("click", () => {
          const a = c.dataset.act;
          if (a === "pause") {
            T.togglePause();
            setTimeout(() => this.render(el2), 200);
          } else if (a === "clear") {
            T.clearAll();
          } else if (a === "debug") download(`tdm-debug-report-${Date.now()}.md`, L.debugReport(state.all, state.tabUrl), "text/markdown");
          else if (a === "alerts") T.openAlertRulesModal();
          else if (a === "mocks") T.openMocksModal();
          else if (a === "sessions") T.openSessionsModal();
          else if (a === "tour") openOnboarding(0);
          else if (a === "tab") openTabSwitcher();
        }));
        el2.querySelectorAll(".ws-table tr[data-id]").forEach((tr) => tr.addEventListener("click", () => {
          switchModule("perf");
        }));
        el2.querySelectorAll("[data-req]").forEach((li) => li.addEventListener("click", () => {
          const id = li.dataset.req;
          if (id && state.all.some((r) => String(r.id) === id)) {
            switchModule("network");
            T.selectRequest(id);
          }
        }));
      },
      onRefresh(el2) {
        const grid = el2.querySelector(".ws-grid");
        if (!grid) {
          this.render(el2);
          return;
        }
        const api = state.all.filter(L.isApi);
        const errs = api.filter(L.isError);
        const p = L.percentiles(api.map((r) => r.responseTime));
        const sec = api.length ? L.securityAudit(api.slice(0, 300), pageOrigin()) : { score: 100, summary: { critical: 0, high: 0 } };
        const jsErrors = state.all.filter((r) => r.type === "error");
        const cards = grid.querySelectorAll(".ws-card");
        if (cards[0]) {
          const big = cards[0].querySelector(".stat-big");
          if (big) big.textContent = String(api.length);
          const sub = cards[0].querySelector(".stat-sub");
          if (sub) sub.textContent = `${state.all.length - api.length} events/errors \xB7 ${state.paused ? "capture paused" : "live"}`;
        }
        if (cards[1]) {
          const er = pct(errs.length, api.length);
          const big = cards[1].querySelector(".stat-big");
          if (big) {
            big.textContent = `${er}%`;
            big.className = `stat-big ${errs.length ? er > 10 ? "stat-bad2" : "stat-warn" : "stat-good"}`;
          }
          const sub = cards[1].querySelector(".stat-sub");
          if (sub) sub.textContent = `${errs.length} failed \xB7 ${jsErrors.length} JS error${jsErrors.length === 1 ? "" : "s"}`;
        }
        if (cards[2]) {
          const big = cards[2].querySelector(".stat-big");
          if (big) {
            big.textContent = fmtMs(p.p95);
            big.className = `stat-big ${p.p95 > 1500 ? "stat-bad2" : p.p95 > 600 ? "stat-warn" : "stat-good"}`;
          }
          const sub = cards[2].querySelector(".stat-sub");
          if (sub) sub.textContent = `P95 \xB7 avg ${fmtMs(p.avg)} \xB7 P99 ${fmtMs(p.p99)}`;
        }
        if (cards[3]) {
          const v = Math.max(0, Math.min(100, sec.score));
          const r = 26, c = 2 * Math.PI * r;
          const arc = cards[3].querySelector(".gauge-arc");
          if (arc) {
            arc.setAttribute("stroke-dashoffset", String(c * (1 - v / 100)));
            arc.setAttribute("stroke", v >= 80 ? "var(--green)" : v >= 50 ? "var(--orange)" : "var(--red)");
          }
          const txt = cards[3].querySelector("svg text");
          if (txt) txt.textContent = String(v);
          const lbl = cards[3].querySelector(".stat-big");
          if (lbl) lbl.textContent = `${sec.summary.critical} critical \xB7 ${sec.summary.high} high`;
        }
        if (cards[4]) {
          const big = cards[4].querySelector(".stat-big");
          if (big) big.textContent = String((state.mocks || []).filter((m) => m.enabled).length);
        }
        if (cards[5]) {
          const recent1h = state.alertHistory.filter((a) => Date.now() - a.ts < 36e5).length;
          const big = cards[5].querySelector(".stat-big");
          if (big) big.textContent = String(recent1h);
        }
      }
    });
    const SETTING_ROWS = [
      { key: "maxRequests", label: "Max requests per tab", small: "Oldest are dropped beyond this (50\u201310000)", type: "number", min: 50, max: 1e4 },
      { key: "maxBodyBytes", label: "Max body size captured", small: "Bytes kept per request/response body", type: "number", min: 1e3, max: 2e6 },
      { key: "retentionMinutes", label: "Auto-clear after (minutes)", small: "0 = keep until cleared", type: "number", min: 0, max: 1e5 },
      { key: "captureDomEvents", label: "Capture DOM events", small: "Page load / click events in the list", type: "bool" },
      { key: "captureErrors", label: "Capture JS errors", small: "window.onerror & unhandled rejections", type: "bool" },
      { key: "captureInitiator", label: "Capture initiator stack", small: "Shows which script issued each request (small overhead)", type: "bool" },
      { key: "includeDomains", label: "Only capture domains", small: "Comma separated substrings; empty = all", type: "list" },
      { key: "excludeDomains", label: "Never capture domains", small: "e.g. google-analytics.com, sentry.io", type: "list" },
      { key: "maskSensitive", label: "Mask secrets by default", small: "Tokens, keys, cards, emails in the detail pane", type: "bool" },
      { key: "aiRedactPII", label: "Redact PII before sending to AI", small: "Applies to STARAGENT prompts built from traffic", type: "bool" },
      { key: "aiStreaming", label: "Stream AI responses", small: "Token-by-token output in STARAGENT", type: "bool" },
      { key: "theme", label: "Theme", small: "System follows your OS / DevTools theme", type: "select", options: ["system", "light", "dark"] },
      { key: "showInfoHints", label: 'Show feature info ("i")', small: 'Display hoverable "i" usage & how-to guides next to features', type: "bool" }
    ];
    WS.registerModule("data", {
      async render(el2) {
        el2.innerHTML = '<div class="ws"><div class="ws-empty">Loading settings\u2026</div></div>';
        const res = await send({ action: "getSettings" });
        const s = res?.settings || state.settings || {};
        const bytes = await new Promise((r) => {
          try {
            chrome.storage.local.getBytesInUse(null, (b) => r(b || 0));
          } catch (_) {
            r(0);
          }
        });
        const row = (d) => {
          let ctl = "";
          const v = s[d.key];
          if (d.type === "bool") ctl = `<label class="switch"><input type="checkbox" data-key="${d.key}" ${v ? "checked" : ""}/><span class="track"></span></label>`;
          else if (d.type === "number") ctl = `<input type="number" class="field-input" data-key="${d.key}" value="${escAttr(String(v ?? ""))}" min="${d.min}" max="${d.max}"/>`;
          else if (d.type === "list") ctl = `<input type="text" class="field-input" data-key="${d.key}" value="${escAttr((v || []).join(", "))}" placeholder="a.com, b.net"/>`;
          else if (d.type === "select") ctl = `<select class="filter" data-key="${d.key}">${d.options.map((o) => `<option value="${o}" ${v === o ? "selected" : ""}>${o}</option>`).join("")}</select>`;
          return `<div class="settings-row"><label>${escHtml(d.label)}<small>${escHtml(d.small)}</small></label>${ctl}</div>`;
        };
        el2.innerHTML = `<div class="ws">
        <div class="ws-head"><div><h1>Data & Settings</h1><p>Capture limits, privacy, storage and backups. Changes apply immediately to all tabs.</p></div><div class="ws-actions"><button class="btn accent" id="dsSave">Save settings</button><button class="btn" id="dsReset">Reset defaults</button></div></div>
        <div class="ws-kpis">
          <div class="ws-kpi"><div class="k">IndexedDB records</div><div class="v">${res?.storage?.records ?? 0}</div></div>
          <div class="ws-kpi"><div class="k">Tabs tracked</div><div class="v">${res?.tabsTracked ?? 0}</div></div>
          <div class="ws-kpi"><div class="k">chrome.storage used</div><div class="v">${L.fmtBytes(bytes)}</div></div>
          <div class="ws-kpi"><div class="k">Saved sessions</div><div class="v">${state.sessions.length}</div></div>
          <div class="ws-kpi"><div class="k">This capture</div><div class="v">${state.all.length}</div></div>
        </div>
        <div class="settings-grid">
          <div class="ws-card"><h3>Capture</h3>${SETTING_ROWS.slice(0, 8).map(row).join("")}</div>
          <div class="ws-card"><h3>Privacy & AI</h3>${SETTING_ROWS.slice(8).map(row).join("")}
            <div class="settings-row"><label>Privacy model<small>Captures live in IndexedDB on this machine. AI calls go only to the provider you configure. No telemetry.</small></label></div></div>
          <div class="ws-card"><h3>Backup & restore</h3>
            <div class="settings-row"><label>Export configuration<small>Mocks, header rules, environments, collections, alert rules, settings</small></label><button class="btn" id="dsExportCfg">\u2B07 Export</button></div>
            <div class="settings-row"><label>Import configuration<small>Merges a previously exported backup</small></label><button class="btn" id="dsImportCfg">\u2B06 Import</button><input type="file" id="dsImportFile" accept=".json" hidden/></div>
            <div class="settings-row"><label>Export all sessions<small>Every saved capture session as one JSON</small></label><button class="btn" id="dsExportSessions">\u2B07 Sessions</button></div>
            <div class="settings-row"><label>Clear this tab's capture<small>Removes in-memory and IndexedDB records</small></label><button class="btn danger" id="dsClearTab">Clear</button></div>
            <div class="settings-row"><label>Factory reset<small>Deletes all captures, sessions, mocks, rules, collections and keys</small></label><button class="btn danger" id="dsWipe">Wipe everything</button></div>
          </div>
          <div class="ws-card"><h3>Permissions & attachment</h3>
            <div class="settings-row"><label>Inspected tab<small>${escHtml(state.tabUrl || "none")}</small></label><button class="btn" id="dsSwitchTab">\u{1F517} Switch</button></div>
            <div class="settings-row"><label>Permissions<small>storage \xB7 activeTab \xB7 scripting \xB7 contextMenus \xB7 cookies \xB7 host: &lt;all_urls&gt;</small></label></div>
            <div class="settings-row"><label>Welcome tour<small>Re-run the onboarding walkthrough</small></label><button class="btn" id="dsTour">\u{1F44B} Tour</button></div>
            <div class="settings-row"><label>Version<small>TDM Web Dev Inspector ${escHtml(chrome.runtime?.getManifest?.().version || "2.0")}</small></label></div>
          </div>
        </div></div>`;
        const collect = () => {
          const out = {};
          for (const d of SETTING_ROWS) {
            const ctl = el2.querySelector(`[data-key="${d.key}"]`);
            if (!ctl) continue;
            if (d.type === "bool") out[d.key] = ctl.checked;
            else if (d.type === "number") out[d.key] = Math.max(d.min, Math.min(d.max, parseInt(ctl.value, 10) || 0));
            else if (d.type === "list") out[d.key] = ctl.value.split(",").map((x) => x.trim()).filter(Boolean);
            else out[d.key] = ctl.value;
          }
          return out;
        };
        el2.querySelector("#dsSave").addEventListener("click", async () => {
          const cfg = collect();
          const r = await send({ action: "setSettings", settings: cfg });
          if (r?.ok) {
            applyInfoHintsVisibility(cfg.showInfoHints !== false);
            showToast("Settings saved");
            state.seq = 0;
            T.refresh();
          }
        });
        el2.querySelector("#dsReset").addEventListener("click", async () => {
          if (!await confirmBox("Reset all settings to defaults?")) return;
          await send({ action: "setSettings", settings: res?.defaults || {} });
          applyInfoHintsVisibility(true);
          showToast("Defaults restored");
          this.render(el2);
        });
        el2.querySelector('[data-key="showInfoHints"]')?.addEventListener("change", (e) => {
          applyInfoHintsVisibility(e.target.checked);
        });
        el2.querySelector("#dsExportCfg").addEventListener("click", async () => {
          const d = await storageGet(["mocks", "headerRules", "__envVars", "__collections", "__alertRules", "tdm_settings", "__annotations", "__openapiSpec", "__secSuppressed", "__perfBaseline"]);
          download(`tdm-config-${Date.now()}.json`, JSON.stringify({ exportedAt: (/* @__PURE__ */ new Date()).toISOString(), version: 2, config: d }, null, 2), "application/json");
        });
        el2.querySelector("#dsImportCfg").addEventListener("click", () => el2.querySelector("#dsImportFile").click());
        el2.querySelector("#dsImportFile").addEventListener("change", (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          const rd = new FileReader();
          rd.onload = async () => {
            try {
              const j = JSON.parse(rd.result);
              const cfg = j.config || j;
              const allowed = ["mocks", "headerRules", "__envVars", "__collections", "__alertRules", "tdm_settings", "__annotations", "__openapiSpec", "__secSuppressed", "__perfBaseline"];
              const toSet = {};
              for (const k of allowed) if (cfg[k] !== void 0) toSet[k] = cfg[k];
              await storageSet(toSet);
              showToast(`Imported ${Object.keys(toSet).length} config section(s) \u2014 reloading`);
              setTimeout(() => location.reload(), 600);
            } catch (err) {
              showToast("Invalid backup file: " + err.message);
            }
          };
          rd.readAsText(f);
          e.target.value = "";
        });
        el2.querySelector("#dsExportSessions").addEventListener("click", () => download(`tdm-sessions-${Date.now()}.json`, JSON.stringify({ exportedAt: (/* @__PURE__ */ new Date()).toISOString(), sessions: state.sessions }, null, 2), "application/json"));
        el2.querySelector("#dsClearTab").addEventListener("click", () => T.clearAll());
        el2.querySelector("#dsWipe").addEventListener("click", async () => {
          if (!await confirmBox("This deletes ALL captures, sessions, mocks, rules, collections and saved API keys. Continue?")) return;
          await send({ action: "clearAPIs", tabId: state.tabId });
          await new Promise((r) => chrome.storage.local.clear(r));
          try {
            await new Promise((r) => chrome.storage.session.clear(r));
          } catch (_) {
          }
          try {
            localStorage.clear();
          } catch (_) {
          }
          showToast("Everything wiped \u2014 reloading");
          setTimeout(() => location.reload(), 500);
        });
        el2.querySelector("#dsSwitchTab").addEventListener("click", openTabSwitcher);
        el2.querySelector("#dsTour").addEventListener("click", () => openOnboarding(0));
      }
    });
    const FEATURE_HINTS = {
      "mod:home": { title: "Home Dashboard", usage: "Live overview of requests, error rate, P95 latency, security score, active mocks, and recent alerts.", how: "Click any KPI card to jump straight to that workspace, or use Quick Actions below." },
      "mod:network": { title: "Network Explorer", usage: "Captures fetch, XHR, WebSocket, SSE, DOM clicks, and JS errors in real time.", how: "Click a row to inspect Request/Response/Timing/JWT/GraphQL. Ctrl+click 2 rows to diff." },
      "mod:api": { title: "API Workspace", usage: "Organize collections, run assertions with {{variables}}, manage mocks, and test OpenAPI contracts.", how: "Import cURL/Postman/HAR or right-click captured requests to add them to a collection." },
      "mod:perf": { title: "Performance Lab", usage: "Profiles endpoint P50/P95/P99 latency, detects regressions, and maps API dependencies.", how: "Save a baseline on a healthy build, then compare later captures to spot slowdowns." },
      "mod:security": { title: "Security Center", usage: "Audits headers (HSTS, CSP, CORS), cookies, JWTs, and exposed PII/secrets in traffic.", how: "Review findings by severity, inspect decoded JWTs/cookies, or run an AI OWASP audit." },
      "mod:agent": { title: "STARAGENT AI", usage: "AI assistant grounded in your live network capture with automatic PII/secret redaction.", how: "Pick an agent template (Debug, Security, Performance, Code Gen) or chat directly." },
      "mod:automation": { title: "Automation Studio", usage: "Inspect DOM elements, record/replay browser workflows, and capture screenshots or page data.", how: "Click Record, interact with the target tab, then replay or export to Playwright/Puppeteer." },
      "mod:toolbox": { title: "Developer Toolbox", usage: "22 offline utilities: JSON/TS/Zod, JWT, Regex, Base64, Hash/HMAC, Cron, SQL, Diff, and more.", how: "Select any tool from the grid; all processing runs locally in your browser." },
      "mod:data": { title: "Data & Settings", usage: "Configure capture limits, domain filters, privacy/redaction, theme, and info hints.", how: "Adjust settings and click Save, or export/import your full extension configuration." },
      "btn:tabSwitchBtn": { title: "Tab Attachment & Live Status", usage: "Shows which browser tab is being inspected; pulsing green dot means live capture is active.", how: "Click to attach the inspector to any other open browser tab." },
      "btn:autoScrollBtn": { title: "Auto-Scroll", usage: "Automatically scrolls the Network list to the newest incoming request.", how: "Toggle on while monitoring live traffic; toggle off to freeze your scroll position." },
      "btn:pauseBtn": { title: "Pause / Resume Capture (K)", usage: "Temporarily stops recording new requests and events for the attached tab.", how: "Press K or click Pause while inspecting a busy page without losing current rows." },
      "btn:mocksBtn": { title: "API Mocks", usage: "Intercept matching fetch/XHR calls and return custom status, JSON, delays, or failures.", how: "Click Mocks to add rules by URL pattern, or right-click any captured request to mock it." },
      "btn:headerRulesBtn": { title: "Header Rewriter", usage: "Dynamically add, override, or remove HTTP request headers (ModHeader alternative).", how: "Add a rule with a URL match pattern, header name, and value." },
      "btn:auditBtn": { title: "AI Security Audit", usage: "Sends redacted API traffic summaries to your configured AI provider for an OWASP review.", how: "Capture a few API calls first, then click AI Audit (requires an AI key or local Ollama)." },
      "btn:aiBtn": { title: "STARAGENT Chat", usage: "Opens the floating AI assistant pre-loaded with context from the current page and traffic.", how: "Click to ask questions, generate code, or debug errors from the current capture." },
      "btn:layoutBtn": { title: "Split Layout", usage: "Switches the Network Explorer between Side-by-Side and Stacked (top/bottom) panes.", how: "Click to toggle; drag the divider bar between list and detail to resize." },
      "btn:importHarBtn": { title: "Import HAR / JSON", usage: "Loads saved HAR or JSON network traces into the inspector for offline analysis.", how: "Click Import and select a .har or .json trace file." },
      "btn:exportDropdownBtn": { title: "Export Traffic", usage: "Exports captured requests to JSON, HAR, Postman, OpenAPI 3.0, CSV, Markdown, cURL, or Debug Report.", how: "Click Export and choose a format, or Ctrl+click rows to export only a selection." },
      "btn:diffBtn": { title: "Request Diff", usage: "Compares headers, status, and JSON bodies of two requests side by side.", how: "Ctrl+click 2 requests in the Network list, then click Diff." },
      "btn:envVarsBtn": { title: "Environment Variables", usage: "Define {{key}} placeholders (e.g. {{baseUrl}}, {{token}}) for replay and API runner.", how: "Click Env to add profiles/variables; use {{name}} in URLs, headers, or bodies." },
      "btn:sessionsBtn": { title: "Capture Sessions", usage: "Save snapshots of your current captured traffic and reload or compare them later.", how: "Click Sessions to save the current tab capture under a name." },
      "btn:alertRulesBtn": { title: "Live Alert Rules", usage: "Triggers a banner and live HUD pill when requests match 4xx, 5xx, slow, CORS, or body rules.", how: "Click Alerts to add a rule; matching requests will highlight in real time." },
      "btn:groupByDomainBtn": { title: "Group by Domain", usage: "Groups captured Network rows under collapsible domain headers with error/latency summaries.", how: "Click Group to toggle between flat chronological list and domain groups." },
      "btn:maskToggleBtn": { title: "Mask Secrets (M)", usage: "Redacts tokens, API keys, emails, and card numbers in the detail panel.", how: "Press M or click Mask before sharing screenshots or screen-recording." }
    };
    function applyInfoHintsVisibility(show) {
      document.body.classList.toggle("hide-info-hints", show === false);
    }
    function initInfoHints() {
      let pop = $("tdmInfoPopover");
      if (!pop) {
        pop = document.createElement("div");
        pop.id = "tdmInfoPopover";
        pop.className = "tdm-info-popover";
        pop.setAttribute("role", "tooltip");
        document.body.appendChild(pop);
      }
      const showPop = (icon) => {
        const key = icon.dataset.hintKey;
        const info = FEATURE_HINTS[key];
        if (!info) return;
        pop.innerHTML = `<div class="tdm-info-popover-title">${escHtml(info.title)}</div><div class="tdm-info-popover-usage">${escHtml(info.usage)}</div><div class="tdm-info-popover-how"><strong>How to use:</strong> ${escHtml(info.how)}</div>`;
        pop.classList.add("visible");
        const rect = icon.getBoundingClientRect();
        const pw = pop.offsetWidth || 280;
        const ph = pop.offsetHeight || 100;
        let left = rect.right + 8;
        if (left + pw > window.innerWidth - 10) left = Math.max(10, rect.left - pw - 8);
        if (left + pw > window.innerWidth - 10) left = Math.max(10, window.innerWidth - pw - 10);
        let top = rect.top - 6;
        if (top + ph > window.innerHeight - 10) top = Math.max(10, window.innerHeight - ph - 10);
        pop.style.left = `${Math.round(left)}px`;
        pop.style.top = `${Math.round(top)}px`;
      };
      const hidePop = () => pop.classList.remove("visible");
      const attachHint = (target, key) => {
        if (!target || !FEATURE_HINTS[key] || target.querySelector(`.info-hint-icon[data-hint-key="${key}"]`)) return;
        const icon = document.createElement("span");
        icon.className = "info-hint-icon";
        icon.tabIndex = 0;
        icon.dataset.hintKey = key;
        icon.setAttribute("aria-label", `${FEATURE_HINTS[key].title} info`);
        icon.textContent = "i";
        icon.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          showPop(icon);
        });
        icon.addEventListener("mouseenter", () => showPop(icon));
        icon.addEventListener("mouseleave", hidePop);
        icon.addEventListener("focus", () => showPop(icon));
        icon.addEventListener("blur", hidePop);
        target.appendChild(icon);
      };
      const decorateAll = () => {
        document.querySelectorAll("#sidebarNav .nav-item[data-module]").forEach((btn) => {
          const key = "mod:" + btn.dataset.module;
          const badge = btn.querySelector(".nav-badge");
          if (badge && !btn.querySelector(`.info-hint-icon[data-hint-key="${key}"]`)) {
            const icon = document.createElement("span");
            icon.className = "info-hint-icon";
            icon.tabIndex = 0;
            icon.dataset.hintKey = key;
            icon.setAttribute("aria-label", `${FEATURE_HINTS[key]?.title || key} info`);
            icon.textContent = "i";
            icon.addEventListener("click", (e) => {
              e.preventDefault();
              e.stopPropagation();
              showPop(icon);
            });
            icon.addEventListener("mouseenter", () => showPop(icon));
            icon.addEventListener("mouseleave", hidePop);
            icon.addEventListener("focus", () => showPop(icon));
            icon.addEventListener("blur", hidePop);
            btn.insertBefore(icon, badge);
          } else {
            attachHint(btn, key);
          }
        });
        Object.keys(FEATURE_HINTS).forEach((k) => {
          if (k.startsWith("btn:")) attachHint($(k.slice(4)), k);
        });
        const modHead = $("moduleHost")?.querySelector(".ws-head h1");
        if (modHead) attachHint(modHead, "mod:" + activeModule);
      };
      decorateAll();
      const host2 = $("moduleHost");
      if (host2 && typeof MutationObserver !== "undefined") {
        new MutationObserver(() => {
          const h1 = host2.querySelector(".ws-head h1");
          if (h1) attachHint(h1, "mod:" + activeModule);
        }).observe(host2, { childList: true });
      }
    }
    document.addEventListener("DOMContentLoaded", () => {
      $("sidebarNav").addEventListener("click", (e) => {
        const b = e.target.closest(".nav-item");
        if (b?.dataset.module) switchModule(b.dataset.module);
      });
      const sidebar = $("sidebar");
      const collapse = $("sidebarCollapseBtn");
      const applyCollapsed = (c) => {
        sidebar.classList.toggle("collapsed", c);
        const svg = collapse.querySelector(".nav-icon svg");
        if (svg) svg.style.transform = c ? "rotate(180deg)" : "";
        try {
          localStorage.setItem("__tdm_sidebar", c ? "1" : "0");
        } catch (_) {
        }
      };
      collapse.addEventListener("click", () => applyCollapsed(!sidebar.classList.contains("collapsed")));
      try {
        if (localStorage.getItem("__tdm_sidebar") === "1") applyCollapsed(true);
      } catch (_) {
      }
      $("tabSwitchBtn")?.addEventListener("click", (e) => {
        e.stopPropagation();
        openTabSwitcher();
      });
      initPalette();
      initOnboarding();
      initInfoHints();
      applyInfoHintsVisibility(state.settings?.showInfoHints !== false);
      on("switchModule", switchModule);
      on("switchModuleIndex", (i) => {
        if (ORDER[i]) switchModule(ORDER[i]);
      });
      on("refresh", () => {
        updateStatusBar();
        refreshActiveModule();
      });
      on("settings", () => {
        updateStatusBar();
        applyInfoHintsVisibility(state.settings?.showInfoHints !== false);
      });
      on("alert", updateStatusBar);
      on("mocksChanged", updateStatusBar);
      on("persistedLoaded", () => {
        updateStatusBar();
        applyInfoHintsVisibility(state.settings?.showInfoHints !== false);
      });
      updateStatusBar();
      const qs = new URLSearchParams(location.search);
      const wanted = qs.get("module") || (qs.get("prompt") ? "network" : null) || (() => {
        try {
          return localStorage.getItem("__tdm_module");
        } catch (_) {
          return null;
        }
      })();
      if (wanted && wanted !== "network" && TITLES[wanted]) setTimeout(() => switchModule(wanted), 50);
    });
  })();
})();
