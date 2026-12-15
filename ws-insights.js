(() => {
  // src/ws-insights.js
  (function() {
    "use strict";
    const T = window.TDM;
    const L = window.TDMLib;
    const WS = window.TDMWS;
    if (!T || !L || !WS) return;
    const { state, escHtml, escAttr, showToast } = T;
    const { table, download, fmtMs, storageGet, storageSet, send, gauge } = WS;
    const pageOrigin = () => {
      try {
        return state.tabUrl ? new URL(state.tabUrl).origin : null;
      } catch (_) {
        return null;
      }
    };
    const perf = { tab: "endpoints", sort: { col: 4, asc: false }, baseline: null, pageData: null, sessA: "", sessB: "", host: null };
    function perfRender(el) {
      perf.host = el;
      el.innerHTML = `<div class="ws"><div class="ws-head"><div><h1>Performance Lab</h1><p>Endpoint latency profiling, regression detection, page resource analysis, session comparison and the API dependency graph.</p></div>
      <div class="ws-actions"><button class="btn" id="pfBaseline" title="Store the current endpoint statistics as the comparison baseline">\u{1F4CC} Save baseline</button><button class="btn" id="pfExport">\u2B07 Export stats (CSV)</button></div></div>
      <div class="ws-tabs">${[["endpoints", "\u{1F4CA} Endpoints"], ["regressions", "\u{1F4C8} Regressions"], ["resources", "\u{1F9F1} Page resources"], ["sessions", "\u{1F5C2} Session compare"], ["graph", "\u{1F578} Dependency graph"]].map(([id, l]) => `<button class="ws-tab ${perf.tab === id ? "active" : ""}" data-tab="${id}">${l}</button>`).join("")}</div><div id="pfBody"></div></div>`;
      el.querySelectorAll(".ws-tab").forEach((b) => b.onclick = () => {
        perf.tab = b.dataset.tab;
        perfRender(el);
      });
      el.querySelector("#pfBaseline").onclick = async () => {
        const stats = L.endpointStats(state.all);
        if (!stats.length) return showToast("No API traffic to baseline");
        perf.baseline = { at: Date.now(), pageUrl: state.tabUrl, stats };
        await storageSet({ __perfBaseline: perf.baseline });
        showToast(`Baseline saved (${stats.length} endpoints)`);
        perfRender(el);
      };
      el.querySelector("#pfExport").onclick = () => {
        const s = L.endpointStats(state.all);
        download(`tdm-endpoint-stats-${Date.now()}.csv`, ["endpoint,method,count,errors,errorRate,avg,p50,p90,p95,p99,avgSize", ...s.map((x) => [x.endpoint, x.method, x.count, x.errors, x.errorRate, x.avg, x.p50, x.p90, x.p95, x.p99, x.avgSize].join(","))].join("\n"), "text/csv");
      };
      const body = el.querySelector("#pfBody");
      ({ endpoints: perfEndpoints, regressions: perfRegressions, resources: perfResources, sessions: perfSessions, graph: perfGraph })[perf.tab](body);
    }
    function perfEndpoints(body) {
      const api = state.all.filter(L.isApi);
      const p = L.percentiles(api.map((r) => r.responseTime));
      let stats = L.endpointStats(api);
      const cols = [{ label: "Endpoint", mono: true }, { label: "Calls", num: true }, { label: "Err %", num: true }, { label: "Avg", num: true }, { label: "P50", num: true }, { label: "P90", num: true }, { label: "P95", num: true }, { label: "P99", num: true }, { label: "Max", num: true }, { label: "Avg size", num: true }];
      const keys = ["endpoint", "count", "errorRate", "avg", "p50", "p90", "p95", "p99", "max", "avgSize"];
      const k = keys[perf.sort.col];
      stats.sort((a, b) => {
        const x = a[k] ?? -1;
        const y = b[k] ?? -1;
        return (typeof x === "string" ? x.localeCompare(y) : x - y) * (perf.sort.asc ? 1 : -1);
      });
      const slow = stats.filter((s) => (s.p95 || 0) > 1e3).length;
      const buckets = [0, 0, 0, 0, 0, 0];
      api.forEach((r) => {
        const t = r.responseTime || 0;
        buckets[t < 100 ? 0 : t < 300 ? 1 : t < 600 ? 2 : t < 1e3 ? 3 : t < 3e3 ? 4 : 5]++;
      });
      const labels = ["<100", "100-300", "300-600", "600-1k", "1k-3k", ">3k ms"];
      const maxB = Math.max(1, ...buckets);
      body.innerHTML = `<div class="ws-kpis"><div class="ws-kpi"><div class="k">API calls</div><div class="v">${api.length}</div></div><div class="ws-kpi"><div class="k">Endpoints</div><div class="v">${stats.length}</div></div><div class="ws-kpi"><div class="k">Avg</div><div class="v">${fmtMs(p.avg)}</div></div><div class="ws-kpi"><div class="k">P50</div><div class="v">${fmtMs(p.p50)}</div></div><div class="ws-kpi"><div class="k">P95</div><div class="v ${p.p95 > 1500 ? "stat-bad2" : p.p95 > 600 ? "stat-warn" : "stat-good"}">${fmtMs(p.p95)}</div></div><div class="ws-kpi"><div class="k">P99</div><div class="v">${fmtMs(p.p99)}</div></div><div class="ws-kpi"><div class="k">Slow endpoints</div><div class="v ${slow ? "stat-warn" : "stat-good"}">${slow}</div><div class="stat-sub">P95 &gt; 1 s</div></div></div>
      <div class="ws-card" style="margin-bottom:12px"><h3>Latency distribution</h3><div style="display:flex;gap:10px;align-items:flex-end;height:70px">${buckets.map((b, i) => `<div style="flex:1;text-align:center"><div style="height:${Math.round(b / maxB * 50)}px;background:${i < 2 ? "var(--green)" : i < 4 ? "var(--orange)" : "var(--red)"};border-radius:3px 3px 0 0;margin:0 auto;max-width:60px"></div><div class="stat-sub">${labels[i]}<br/>${b}</div></div>`).join("")}</div></div>
      ${table(cols, stats.map((s) => ({ id: s.key, cells: [`<span class="method-badge ${escAttr(s.method)}" style="min-width:36px">${escHtml(s.method)}</span> ${escHtml(s.endpoint.replace(/^https?:\/\//, ""))}`, s.count, `<span class="${s.errorRate > 10 ? "fail" : ""}">${s.errorRate}%</span>`, fmtMs(s.avg), fmtMs(s.p50), fmtMs(s.p90), `<span class="${(s.p95 || 0) > 1e3 ? "fail" : ""}">${fmtMs(s.p95)}</span>`, fmtMs(s.p99), fmtMs(s.max), L.fmtBytes(s.avgSize)] })), { sortCol: perf.sort.col, sortAsc: perf.sort.asc, empty: "No API traffic captured yet" })}`;
      WS.sortable(body.querySelector(".ws-table"), (col, asc) => {
        perf.sort = { col, asc };
        perfEndpoints(body);
      }, perf.sort);
      body.querySelectorAll("tr[data-id]").forEach((tr) => tr.onclick = () => {
        const s = stats.find((x) => x.key === tr.dataset.id);
        if (!s) return;
        WS.switchModule("network");
        T.els.search.value = s.endpoint.replace(/^https?:\/\/[^/]+/, "").replace(/:(id|uuid|hash|token)/g, "");
        state.listHash = "";
        T.renderList();
      });
    }
    function perfRegressions(body) {
      const cur = L.endpointStats(state.all);
      const base = perf.baseline;
      if (!base) {
        body.innerHTML = '<div class="ws-card"><div class="ws-empty">No baseline yet. Click \u201CSave baseline\u201D while a known-good capture is loaded, then compare later captures against it.</div></div>';
        return;
      }
      const regs = L.detectRegressions(cur, base.stats, 25);
      const improved = L.detectRegressions(base.stats, cur, 25);
      body.innerHTML = `<div class="ws-note" style="margin-bottom:10px">Baseline from ${new Date(base.at).toLocaleString()} (${base.stats.length} endpoints${base.pageUrl ? ", " + escHtml(base.pageUrl) : ""}) vs current capture (${cur.length} endpoints). Threshold \xB125 % on P50. <button class="btn" id="pfClearBase">Clear baseline</button></div>
      <div class="two-col"><div class="ws-section"><h2>Regressions <span class="hint">${regs.length} slower</span></h2>${table([{ label: "Endpoint", mono: true }, { label: "Before P50", num: true }, { label: "Now P50", num: true }, { label: "\u0394", num: true }], regs.map((r) => ({ cells: [escHtml(r.key.replace(/https?:\/\//, "")), fmtMs(r.before), fmtMs(r.after), `<span class="fail">+${r.deltaPct}%</span>`] })), { empty: "No regressions detected \u{1F389}" })}</div>
      <div class="ws-section"><h2>Improvements <span class="hint">${improved.length} faster</span></h2>${table([{ label: "Endpoint", mono: true }, { label: "Before P50", num: true }, { label: "Now P50", num: true }, { label: "\u0394", num: true }], improved.map((r) => ({ cells: [escHtml(r.key.replace(/https?:\/\//, "")), fmtMs(r.after), fmtMs(r.before), `<span class="pass">\u2212${Math.round((r.after - r.before) / r.after * 100)}%</span>`] })), { empty: "No improvements" })}</div></div>
      <div class="ws-section"><h2>New endpoints since baseline</h2>${table([{ label: "Endpoint", mono: true }, { label: "Calls", num: true }, { label: "P95", num: true }], cur.filter((c) => !base.stats.some((b) => b.key === c.key)).map((c) => ({ cells: [escHtml(c.key.replace(/https?:\/\//, "")), c.count, fmtMs(c.p95)] })), { empty: "None" })}</div>`;
      body.querySelector("#pfClearBase").onclick = async () => {
        perf.baseline = null;
        await storageSet({ __perfBaseline: null });
        perfRender(perf.host);
      };
    }
    async function perfResources(body) {
      body.innerHTML = '<div class="ws-empty">Collecting page timing\u2026</div>';
      const res = state.tabId ? await send({ action: "analyzePage", tabId: state.tabId, kind: "perf" }) : null;
      const d = res?.ok ? res.result : null;
      if (!d) {
        body.innerHTML = `<div class="ws-card"><div class="ws-empty">Could not read performance data from the tab${res?.error ? ": " + escHtml(res.error) : ""}. Reload the page and try again.</div></div>`;
        return;
      }
      perf.pageData = d;
      const byType = {};
      d.resources.forEach((r) => {
        const t = r.type || "other";
        byType[t] = byType[t] || { count: 0, size: 0, dur: 0 };
        byType[t].count++;
        byType[t].size += r.size;
        byType[t].dur += r.dur;
      });
      const page = pageOrigin();
      const third = d.resources.filter((r) => {
        try {
          return new URL(r.name).origin !== page;
        } catch (_) {
          return false;
        }
      });
      const largest = [...d.resources].sort((a, b) => b.size - a.size).slice(0, 12);
      const slowest = [...d.resources].sort((a, b) => b.dur - a.dur).slice(0, 12);
      const nav = d.nav;
      const phases = nav ? [["DNS", nav.dns], ["TCP", nav.tcp], ["TLS", nav.tls], ["TTFB", nav.ttfb], ["Download", nav.download]] : [];
      const tot = Math.max(1, phases.reduce((a, p) => a + p[1], 0));
      body.innerHTML = `<div class="ws-kpis"><div class="ws-kpi"><div class="k">Resources</div><div class="v">${d.resources.length}</div></div><div class="ws-kpi"><div class="k">Transferred</div><div class="v">${L.fmtBytes(d.resources.reduce((a, r) => a + r.size, 0))}</div></div><div class="ws-kpi"><div class="k">3rd-party</div><div class="v ${third.length > d.resources.length / 2 ? "stat-warn" : ""}">${third.length}</div></div><div class="ws-kpi"><div class="k">FCP</div><div class="v">${fmtMs(d.paints["first-contentful-paint"])}</div></div><div class="ws-kpi"><div class="k">DOM complete</div><div class="v">${fmtMs(nav?.domComplete)}</div></div><div class="ws-kpi"><div class="k">Load</div><div class="v">${fmtMs(nav?.load)}</div></div><div class="ws-kpi"><div class="k">Long tasks</div><div class="v ${d.longTasks > 5 ? "stat-warn" : ""}">${d.longTasks}</div></div><div class="ws-kpi"><div class="k">JS heap</div><div class="v">${d.mem ? L.fmtBytes(d.mem.usedJSHeap) : "n/a"}</div></div></div>
      <div class="two-col"><div class="ws-card"><h3>Navigation timing ${nav?.protocol ? "\xB7 " + escHtml(nav.protocol) : ""}</h3>${nav ? `<div class="timing-bars">${phases.map(([n, v], i) => `<div class="timing-row"><span class="timing-name">${n}</span><div class="timing-track"><div class="timing-bar" style="width:${Math.max(1, v / tot * 100).toFixed(1)}%;background:${["#2565cc", "#0f766e", "#7330e8", "#c97f10", "#1e9e57"][i]}"></div></div><span class="timing-val">${v} ms</span></div>`).join("")}</div>` : '<div class="ws-empty">Navigation timing unavailable</div>'}</div>
      <div class="ws-card"><h3>By type</h3>${table([{ label: "Type" }, { label: "Count", num: true }, { label: "Size", num: true }, { label: "\u03A3 time", num: true }], Object.entries(byType).sort((a, b) => b[1].size - a[1].size).map(([t, v]) => ({ cells: [escHtml(t), v.count, L.fmtBytes(v.size), fmtMs(v.dur)] })))}</div></div>
      <div class="two-col" style="margin-top:12px"><div class="ws-section"><h2>Largest assets</h2>${table([{ label: "Resource", mono: true }, { label: "Type" }, { label: "Size", num: true }], largest.map((r) => ({ cells: [`<span title="${escAttr(r.name)}">${escHtml(T.shortUrl(r.name, 60))}</span>`, escHtml(r.type), L.fmtBytes(r.size)] })))}</div>
      <div class="ws-section"><h2>Slowest resources</h2>${table([{ label: "Resource", mono: true }, { label: "Type" }, { label: "Time", num: true }], slowest.map((r) => ({ cells: [`<span title="${escAttr(r.name)}">${escHtml(T.shortUrl(r.name, 60))}</span>`, escHtml(r.type), fmtMs(r.dur)] })))}</div></div>
      <div class="ws-section"><h2>Third-party scripts & origins</h2>${table([{ label: "Origin", mono: true }, { label: "Requests", num: true }, { label: "Size", num: true }, { label: "\u03A3 time", num: true }], Object.entries(third.reduce((o, r) => {
        const k = new URL(r.name).origin;
        o[k] = o[k] || { c: 0, s: 0, d: 0 };
        o[k].c++;
        o[k].s += r.size;
        o[k].d += r.dur;
        return o;
      }, {})).sort((a, b) => b[1].s - a[1].s).map(([k, v]) => ({ cells: [escHtml(k), v.c, L.fmtBytes(v.s), fmtMs(v.d)] })), { empty: "No third-party resources" })}</div>
      <p class="ws-note">Sizes come from the Resource Timing API and are 0 for cross-origin resources that do not send <code>Timing-Allow-Origin</code>.</p>`;
    }
    function perfSessions(body) {
      const sess = state.sessions;
      const opts = (sel) => `<option value="">\u2014 current capture \u2014</option>` + sess.map((s, i) => `<option value="${i}" ${sel === String(i) ? "selected" : ""}>${escHtml(s.name)} (${s.requests.length})</option>`).join("");
      const pick = (v) => v === "" ? state.all : sess[Number(v)]?.requests || [];
      const a = pick(perf.sessA);
      const b = pick(perf.sessB);
      const cmp = L.sessionCompare(a, b);
      body.innerHTML = `<div class="ws-inline" style="margin-bottom:10px"><label>A <select class="filter" id="psA">${opts(perf.sessA)}</select></label><label>B <select class="filter" id="psB">${opts(perf.sessB)}</select></label><span class="ws-note">${sess.length ? "" : "Save sessions from \u{1F4BE} Sessions to compare them here."}</span></div>
      <div class="ws-kpis"><div class="ws-kpi"><div class="k">Requests A / B</div><div class="v">${a.filter(L.isApi).length} / ${b.filter(L.isApi).length}</div></div><div class="ws-kpi"><div class="k">Errors A / B</div><div class="v">${cmp.totals.errorsA} / ${cmp.totals.errorsB}</div></div><div class="ws-kpi"><div class="k">P50 A / B</div><div class="v">${fmtMs(cmp.totals.a.p50)} / ${fmtMs(cmp.totals.b.p50)}</div></div><div class="ws-kpi"><div class="k">P95 A / B</div><div class="v">${fmtMs(cmp.totals.a.p95)} / ${fmtMs(cmp.totals.b.p95)}</div></div></div>
      ${table([{ label: "Endpoint", mono: true }, { label: "Calls A", num: true }, { label: "Calls B", num: true }, { label: "P50 A", num: true }, { label: "P50 B", num: true }, { label: "\u0394 P50", num: true }, { label: "Err A", num: true }, { label: "Err B", num: true }], cmp.rows.sort((x, y) => Math.abs(y.deltaP50 || 0) - Math.abs(x.deltaP50 || 0)).map((r) => ({ cells: [escHtml(r.key.replace(/https?:\/\//, "")), r.a?.count ?? "\u2014", r.b?.count ?? "\u2014", fmtMs(r.a?.p50), fmtMs(r.b?.p50), r.deltaP50 == null ? "\u2014" : `<span class="${r.deltaP50 > 0 ? "fail" : "pass"}">${r.deltaP50 > 0 ? "+" : ""}${r.deltaP50} ms</span>`, r.a?.errors ?? "\u2014", r.b?.errors ?? "\u2014"] })), { empty: "Nothing to compare" })}`;
      body.querySelector("#psA").onchange = (e) => {
        perf.sessA = e.target.value;
        perfSessions(body);
      };
      body.querySelector("#psB").onchange = (e) => {
        perf.sessB = e.target.value;
        perfSessions(body);
      };
    }
    function perfGraph(body) {
      const g = L.buildDependencyGraph(state.all, pageOrigin() || "page");
      if (g.nodes.length <= 1) {
        body.innerHTML = '<div class="ws-card"><div class="ws-empty">No API traffic captured yet \u2014 the graph shows page \u2192 script \u2192 API domain relationships.</div></div>';
        return;
      }
      const W = Math.max(700, body.clientWidth - 20);
      const H = 520;
      const cx = W / 2;
      const cy = H / 2;
      const scripts = g.nodes.filter((n) => n.type === "script");
      const domains = g.nodes.filter((n) => n.type === "same-origin" || n.type === "third-party");
      const pos = /* @__PURE__ */ new Map();
      pos.set(g.nodes.find((n) => n.type === "page").id, { x: cx, y: cy });
      scripts.forEach((n, i) => {
        const a = i / Math.max(1, scripts.length) * Math.PI * 2;
        pos.set(n.id, { x: cx + Math.cos(a) * 120, y: cy + Math.sin(a) * 100 });
      });
      domains.forEach((n, i) => {
        const a = i / Math.max(1, domains.length) * Math.PI * 2 - Math.PI / 2;
        pos.set(n.id, { x: cx + Math.cos(a) * Math.min(cx - 90, 280), y: cy + Math.sin(a) * (cy - 40) });
      });
      const color = (n) => n.type === "page" ? "var(--accent)" : n.type === "script" ? "var(--purple)" : n.type === "same-origin" ? "var(--teal)" : "var(--orange)";
      const nowTs = Date.now();
      const hotDomains = /* @__PURE__ */ new Set();
      state.all.forEach((r) => {
        if (r.timestamp && nowTs - r.timestamp < 8e3) {
          try {
            hotDomains.add(new URL(r.url).hostname);
          } catch (_) {
          }
        }
      });
      const svg = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
      ${g.edges.map((e) => {
        const a = pos.get(e.from);
        const b = pos.get(e.to);
        if (!a || !b) return "";
        const isHot = hotDomains.has(e.to.replace(/^https?:\/\//, ""));
        return `<line class="graph-edge ${e.errors ? "err" : ""} ${isHot ? "live" : ""}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke-width="${Math.min(6, 1 + Math.log2(e.count + 1))}"><title>${escHtml(e.from)} \u2192 ${escHtml(e.to)}: ${e.count} req, ${e.errors} errors, avg ${e.avgTime} ms (${e.methods.join(", ")})</title></line>`;
      }).join("")}
      ${g.nodes.map((n) => {
        const p = pos.get(n.id);
        const r = n.type === "page" ? 22 : Math.min(26, 9 + Math.log2(n.count + 1) * 3);
        return `<g class="graph-node" data-node="${escAttr(n.id)}" data-type="${n.type}" transform="translate(${p.x},${p.y})"><circle r="${r}" fill="${color(n)}" fill-opacity=".85" stroke="${n.errors ? "var(--red)" : "var(--bg)"}" stroke-width="${n.errors ? 3 : 1.5}"><title>${escHtml(n.label)}
${n.count} requests, ${n.errors} errors${n.auth ? "\nauthenticated" : ""}</title></circle>${n.auth ? `<text y="4" text-anchor="middle" font-size="11">\u{1F512}</text>` : ""}<text y="${r + 12}" text-anchor="middle">${escHtml(n.label.length > 26 ? n.label.slice(0, 24) + "\u2026" : n.label)}</text></g>`;
      }).join("")}</svg>`;
      body.innerHTML = `<div class="ws-inline" style="margin-bottom:8px"><span class="ws-note">\u25CF page &nbsp; <span style="color:var(--purple)">\u25CF</span> initiating script &nbsp; <span style="color:var(--teal)">\u25CF</span> same-origin API &nbsp; <span style="color:var(--orange)">\u25CF</span> third-party \xB7 red ring = errors \xB7 \u{1F512} = sends credentials \xB7 click a domain to filter the Network list</span><button class="btn" id="pgExport" style="margin-left:auto">\u2B07 Export graph (JSON)</button><button class="btn" id="pgSvg">\u2B07 SVG</button></div><div class="graph-wrap">${svg}</div>
      <div class="ws-section" style="margin-top:12px"><h2>Edges</h2>${table([{ label: "From", mono: true }, { label: "To", mono: true }, { label: "Methods" }, { label: "Requests", num: true }, { label: "Errors", num: true }, { label: "Avg", num: true }], g.edges.sort((a, b) => b.count - a.count).map((e) => ({ cells: [escHtml(e.from.replace(/^file:/, "\u{1F4C4} ")), escHtml(e.to), escHtml(e.methods.join(", ")), e.count, `<span class="${e.errors ? "fail" : ""}">${e.errors}</span>`, fmtMs(e.avgTime)] })))}</div>`;
      body.querySelectorAll(".graph-node").forEach((n) => n.onclick = () => {
        const id = n.dataset.node;
        if (n.dataset.type === "page") return;
        WS.switchModule("network");
        T.els.search.value = id.replace(/^file:/, "").replace(/^https?:\/\//, "");
        state.listHash = "";
        T.renderList();
      });
      body.querySelector("#pgExport").onclick = () => download(`tdm-dependency-graph-${Date.now()}.json`, JSON.stringify(g, null, 2), "application/json");
      body.querySelector("#pgSvg").onclick = () => download(`tdm-dependency-graph-${Date.now()}.svg`, body.querySelector("svg").outerHTML.replace(/var\(--[a-z-]+\)/g, (m) => ({ "var(--accent)": "#7272e8", "var(--purple)": "#7330e8", "var(--teal)": "#14b8a6", "var(--orange)": "#d97706", "var(--red)": "#ef4444", "var(--bg)": "#ffffff", "var(--text)": "#111", "var(--text-3)": "#888" })[m] || "#888"), "image/svg+xml");
    }
    WS.registerModule("perf", {
      async render(el) {
        const d = await storageGet(["__perfBaseline"]);
        perf.baseline = d.__perfBaseline || null;
        perfRender(el);
      },
      onRefresh(el) {
        if (perf.tab === "endpoints" || perf.tab === "graph" || perf.tab === "regressions") perfRender(el);
      }
    });
    WS.registerCommand({ id: "perf-baseline", label: "Save performance baseline", icon: "\u{1F4CC}", group: "Performance", run: async () => {
      const stats = L.endpointStats(state.all);
      if (!stats.length) return showToast("No API traffic");
      await storageSet({ __perfBaseline: { at: Date.now(), pageUrl: state.tabUrl, stats } });
      showToast("Baseline saved");
    } });
    const sec = { sevFilter: "", catFilter: "", suppressed: /* @__PURE__ */ new Set(), host: null, tab: "findings", cookies: null };
    const fkey = (f) => `${f.title}|${f.detail}`;
    function secRender(el) {
      sec.host = el;
      const api = state.all.filter(L.isApi);
      const audit = L.securityAudit(api, pageOrigin());
      const visible = audit.findings.filter((f) => !sec.suppressed.has(fkey(f)));
      const summary = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
      visible.forEach((f) => summary[f.severity]++);
      const score = Math.max(0, 100 - summary.critical * 25 - summary.high * 10 - summary.medium * 4 - summary.low);
      const cats = [...new Set(visible.map((f) => f.category))];
      const rows = visible.filter((f) => (!sec.sevFilter || f.severity === sec.sevFilter) && (!sec.catFilter || f.category === sec.catFilter));
      const jwts = [];
      api.forEach((r) => {
        const h = Object.entries(r.requestHeaders || {}).find(([k]) => k.toLowerCase() === "authorization");
        const tok = h && /^bearer\s+eyJ/i.test(String(h[1])) ? String(h[1]).slice(7) : null;
        if (tok && !jwts.some((j) => j.token === tok)) {
          const p = L.decodeJwtPayload(tok);
          jwts.push({ token: tok, host: (() => {
            try {
              return new URL(r.url).host;
            } catch (_) {
              return "";
            }
          })(), claims: p, id: r.id });
        }
      });
      el.innerHTML = `<div class="ws"><div class="ws-head"><div><h1>Security Center</h1><p>Instant rule-based audit of captured traffic: transport, headers, cookies, tokens, secrets &amp; PII. Suppress false positives, export a report, or escalate to the AI auditor.</p></div>
      <div class="ws-actions"><button class="btn" id="scAi">\u{1F916} AI OWASP audit</button><button class="btn" id="scExport">\u2B07 HTML report</button><button class="btn" id="scJson">\u2B07 JSON</button>${sec.suppressed.size ? `<button class="btn" id="scUnsuppress">Show ${sec.suppressed.size} suppressed</button>` : ""}</div></div>
      <div class="ws-grid"><div class="ws-card">${gauge(score, `Security score`)}</div>${["critical", "high", "medium", "low", "info"].map((s) => `<div class="ws-card clickable" data-sev="${s}"><h3>${s}</h3><div class="stat-big ${summary[s] && (s === "critical" || s === "high") ? "stat-bad2" : summary[s] && s === "medium" ? "stat-warn" : ""}">${summary[s]}</div><div class="stat-sub">${sec.sevFilter === s ? "filtering \u2713" : "click to filter"}</div></div>`).join("")}</div>
      <div class="ws-tabs">${[["findings", `\u{1F50D} Findings (${visible.length})`], ["jwt", `\u{1F511} Tokens (${jwts.length})`], ["cookies", "\u{1F36A} Cookies"], ["headers", "\u{1F9FE} Header matrix"]].map(([id, l]) => `<button class="ws-tab ${sec.tab === id ? "active" : ""}" data-tab="${id}">${l}</button>`).join("")}</div><div id="scBody"></div></div>`;
      el.querySelectorAll("[data-sev]").forEach((c) => c.onclick = () => {
        sec.sevFilter = sec.sevFilter === c.dataset.sev ? "" : c.dataset.sev;
        secRender(el);
      });
      el.querySelectorAll(".ws-tab").forEach((b) => b.onclick = () => {
        sec.tab = b.dataset.tab;
        secRender(el);
      });
      el.querySelector("#scAi").onclick = () => T.openAuditModal();
      el.querySelector("#scUnsuppress")?.addEventListener("click", async () => {
        sec.suppressed.clear();
        await storageSet({ __secSuppressed: [] });
        secRender(el);
      });
      el.querySelector("#scJson").onclick = () => download(`tdm-security-${Date.now()}.json`, JSON.stringify({ generated: (/* @__PURE__ */ new Date()).toISOString(), page: state.tabUrl, score, summary, findings: visible }, null, 2), "application/json");
      el.querySelector("#scExport").onclick = () => download(`tdm-security-report-${Date.now()}.html`, secHtmlReport(score, summary, visible), "text/html");
      const body = el.querySelector("#scBody");
      if (sec.tab === "findings") {
        body.innerHTML = `<div class="ws-toolbar"><select class="filter" id="scCat"><option value="">All categories</option>${cats.map((c) => `<option ${sec.catFilter === c ? "selected" : ""}>${c}</option>`).join("")}</select><span class="ws-note">${rows.length} finding${rows.length === 1 ? "" : "s"} \xB7 click a row to open the request \xB7 \u2715 suppresses a false positive</span></div>
        ${table([{ label: "Severity" }, { label: "Category" }, { label: "Finding" }, { label: "Fix" }, { label: "" }], rows.map((f, i) => ({ id: f.requestId ?? "", cells: [`<span class="sev sev-${f.severity}">${f.severity}</span>`, escHtml(f.category), `<strong>${escHtml(f.title)}</strong><div class="sec-detail">${escHtml(f.detail)}</div>`, `<span class="ws-note">${escHtml(f.fix)}</span>`, `<button class="btn" data-sup="${i}" title="Suppress (false positive)">\u2715</button>`] })), { empty: api.length ? "No findings \u2014 nice!" : "No API traffic captured yet" })}`;
        body.querySelector("#scCat").onchange = (e) => {
          sec.catFilter = e.target.value;
          secRender(el);
        };
        body.querySelectorAll("tr[data-id]").forEach((tr) => tr.onclick = (e) => {
          if (e.target.closest("[data-sup]")) return;
          if (tr.dataset.id && state.all.some((r) => String(r.id) === tr.dataset.id)) {
            WS.switchModule("network");
            T.selectRequest(tr.dataset.id);
            state.tab = "security";
            T.renderDetail();
          }
        });
        body.querySelectorAll("[data-sup]").forEach((b) => b.onclick = async () => {
          sec.suppressed.add(fkey(rows[Number(b.dataset.sup)]));
          await storageSet({ __secSuppressed: [...sec.suppressed] });
          secRender(el);
        });
      } else if (sec.tab === "jwt") {
        body.innerHTML = table([{ label: "Host" }, { label: "alg" }, { label: "Subject" }, { label: "Issued" }, { label: "Expires" }, { label: "Scopes / roles" }, { label: "Token", mono: true }], jwts.map((j) => {
          const c = j.claims || {};
          const exp = c.exp ? new Date(c.exp * 1e3) : null;
          return { id: j.id, cells: [escHtml(j.host), `<span class="${c.alg === "none" ? "fail" : ""}">${escHtml(c.alg || "?")}</span>`, escHtml(c.sub || c.email || c.preferred_username || "\u2014"), c.iat ? new Date(c.iat * 1e3).toLocaleString() : "\u2014", exp ? `<span class="${exp < /* @__PURE__ */ new Date() ? "fail" : ""}">${exp.toLocaleString()}</span>` : "\u2014", escHtml([].concat(c.scope || c.scp || [], c.roles || c.role || []).join(" ").slice(0, 80) || "\u2014"), escHtml(L.maskValue(j.token))] };
        }), { empty: "No bearer JWTs observed in captured requests" });
        body.querySelectorAll("tr[data-id]").forEach((tr) => tr.onclick = () => {
          WS.switchModule("network");
          T.selectRequest(tr.dataset.id);
          state.tab = "jwt";
          T.renderDetail();
        });
      } else if (sec.tab === "cookies") {
        body.innerHTML = '<div class="ws-empty">Reading cookies\u2026</div>';
        const url = state.tabUrl;
        if (!url || !chrome.cookies) {
          body.innerHTML = '<div class="ws-empty">No inspected tab URL</div>';
          return;
        }
        chrome.cookies.getAll({ url }, (cookies) => {
          const list = cookies || [];
          body.innerHTML = `<div class="ws-note" style="margin-bottom:8px">${list.length} cookie${list.length === 1 ? "" : "s"} for ${escHtml(url)}</div>` + table([{ label: "Name" }, { label: "Domain" }, { label: "Secure" }, { label: "HttpOnly" }, { label: "SameSite" }, { label: "Expires" }, { label: "Size", num: true }, { label: "Issues" }], list.map((c) => {
            const issues = [];
            if (!c.secure) issues.push("no Secure");
            if (!c.httpOnly) issues.push("no HttpOnly");
            if (!c.sameSite || c.sameSite === "no_restriction" || c.sameSite === "unspecified") issues.push("weak SameSite");
            if (/sess|token|auth|jwt|sid/i.test(c.name) && (!c.httpOnly || !c.secure)) issues.push("session cookie exposed");
            return { cells: [escHtml(c.name), escHtml(c.domain), c.secure ? "\u2713" : '<span class="fail">\u2717</span>', c.httpOnly ? "\u2713" : '<span class="fail">\u2717</span>', escHtml(c.sameSite || "\u2014"), c.expirationDate ? new Date(c.expirationDate * 1e3).toLocaleDateString() : "session", (c.value || "").length, issues.length ? `<span class="fail">${escHtml(issues.join(", "))}</span>` : '<span class="pass">ok</span>'] };
          }), { empty: "No cookies" });
        });
      } else {
        const hosts = {};
        api.forEach((r) => {
          let hst;
          try {
            hst = new URL(r.url).host;
          } catch (_) {
            return;
          }
          const h = Object.fromEntries(Object.entries(r.responseHeaders || {}).map(([k, v]) => [k.toLowerCase(), v]));
          if (!hosts[hst]) hosts[hst] = { n: 0, h: {} };
          hosts[hst].n++;
          for (const k of ["strict-transport-security", "content-security-policy", "x-frame-options", "x-content-type-options", "referrer-policy", "access-control-allow-origin", "cache-control", "server"]) if (h[k] && !hosts[hst].h[k]) hosts[hst].h[k] = h[k];
        });
        const keys = ["strict-transport-security", "content-security-policy", "x-frame-options", "x-content-type-options", "referrer-policy", "access-control-allow-origin", "cache-control", "server"];
        body.innerHTML = table([{ label: "Host" }, { label: "Req", num: true }, ...keys.map((k) => ({ label: k.replace("strict-transport-security", "HSTS").replace("content-security-policy", "CSP").replace("x-frame-options", "XFO").replace("x-content-type-options", "XCTO").replace("referrer-policy", "Referrer").replace("access-control-allow-origin", "ACAO") }))], Object.entries(hosts).map(([hst, v]) => ({ cells: [escHtml(hst), v.n, ...keys.map((k) => v.h[k] ? `<span class="pass" title="${escAttr(v.h[k])}">\u2713</span> <span class="ws-note">${escHtml(String(v.h[k]).slice(0, 28))}</span>` : k === "access-control-allow-origin" || k === "cache-control" || k === "server" ? '<span class="ws-note">\u2014</span>' : '<span class="fail">\u2717</span>')] })), { empty: "No API traffic" });
      }
    }
    function secHtmlReport(score, summary, findings) {
      const esc = escHtml;
      return `<!doctype html><html><head><meta charset="utf-8"><title>TDM Security Report</title><style>body{font-family:Inter,system-ui,sans-serif;margin:32px;color:#1f2328;max-width:1000px}h1{margin:0 0 4px}table{border-collapse:collapse;width:100%;font-size:13px}th,td{border:1px solid #d0d7de;padding:6px 8px;text-align:left;vertical-align:top}th{background:#f6f8fa}.sev{font-weight:700;text-transform:uppercase;font-size:11px;padding:2px 6px;border-radius:4px;color:#fff}.critical{background:#7f1d1d}.high{background:#d93025}.medium{background:#b45309}.low{background:#2565cc}.info{background:#6b7280}.score{font-size:40px;font-weight:800}.muted{color:#656d76}@media print{body{margin:12px}}</style></head><body><h1>Security Report</h1><div class="muted">${esc(state.tabUrl || "")} \xB7 generated ${(/* @__PURE__ */ new Date()).toLocaleString()} \xB7 TDM Web Dev Inspector</div><p class="score">${score}<span style="font-size:16px">/100</span></p><p>${["critical", "high", "medium", "low", "info"].map((s) => `<span class="sev ${s}">${s}</span> ${summary[s]} &nbsp;`).join("")}</p><table><thead><tr><th>Severity</th><th>Category</th><th>Finding</th><th>Detail</th><th>Recommended fix</th></tr></thead><tbody>${findings.map((f) => `<tr><td><span class="sev ${f.severity}">${f.severity}</span></td><td>${esc(f.category)}</td><td><b>${esc(f.title)}</b></td><td>${esc(f.detail)}</td><td>${esc(f.fix)}</td></tr>`).join("") || '<tr><td colspan="5">No findings</td></tr>'}</tbody></table><p class="muted" style="margin-top:24px">Methodology: rule-based analysis of ${state.all.filter(L.isApi).length} captured requests \u2014 transport security, security headers, cookie attributes, JWT hygiene, credentials in URLs, secrets/PII in payloads, verbose error disclosure. Use the AI OWASP audit for deeper semantic review.</p></body></html>`;
    }
    WS.registerModule("security", {
      async render(el) {
        const d = await storageGet(["__secSuppressed"]);
        sec.suppressed = new Set(Array.isArray(d.__secSuppressed) ? d.__secSuppressed : []);
        secRender(el);
      },
      onRefresh(el) {
        if (sec.tab !== "cookies") secRender(el);
      }
    });
    WS.registerCommand({ id: "sec-report", label: "Download security HTML report", icon: "\u{1F6E1}\uFE0F", group: "Security", run: () => {
      const a = L.securityAudit(state.all.filter(L.isApi), pageOrigin());
      download(`tdm-security-report-${Date.now()}.html`, secHtmlReport(a.score, a.summary, a.findings), "text/html");
    } });
    const agent = { preview: "", agentId: null };
    const AGENTS = [
      { id: "debug", icon: "\u{1F41E}", name: "Debug Agent", desc: "Explains failed requests & JS errors, proposes fixes", build: () => {
        const errs = state.all.filter((r) => L.isError(r)).slice(0, 12);
        if (!errs.length) return null;
        return `You are a senior web debugging engineer. Analyse these failed network requests and JavaScript errors captured from ${state.tabUrl || "the page"}. For each: likely root cause, how to confirm it, and a concrete fix.

` + errs.map((r, i) => `${i + 1}. ${r.type === "error" ? `JS ERROR: ${r.error} at ${r.detail?.source || ""}:${r.detail?.line || ""}
${(r.stack || "").slice(0, 400)}` : `${r.method} ${r.url}
status: ${r.statusCode ?? 0} ${r.statusText || ""} ${r.error ? "error: " + r.error : ""}
request headers: ${JSON.stringify(T.redactHeaders(r.requestHeaders))}
response: ${JSON.stringify(T.prunePayloadForAi(r.responseBody, 400))}`}`).join("\n\n");
      } },
      { id: "security", icon: "\u{1F6E1}\uFE0F", name: "Security Agent", desc: "Reviews rule-based findings, prioritises remediation", build: () => {
        const a = L.securityAudit(state.all.filter(L.isApi), pageOrigin());
        if (!a.findings.length) return null;
        return `You are an application security engineer. Here are automated findings (score ${a.score}/100) from traffic captured on ${state.tabUrl || "the page"}. Group them, rank by real-world risk, flag likely false positives, and write a prioritised remediation plan with code/config examples.

` + a.findings.slice(0, 25).map((f) => `- [${f.severity}] ${f.title} \u2014 ${f.detail} (fix: ${f.fix})`).join("\n");
      } },
      { id: "perf", icon: "\u{1F4C9}", name: "Performance Agent", desc: "Finds bottlenecks from endpoint statistics", build: () => {
        const s = L.endpointStats(state.all).slice(0, 20);
        if (!s.length) return null;
        return `You are a performance engineer. Below are endpoint latency statistics captured from ${state.tabUrl || "the page"}. Identify bottlenecks, N+1 or chatty patterns, caching and batching opportunities, and give specific backend + frontend recommendations.

| endpoint | calls | errors | p50 | p95 | p99 | avg size |
|---|---|---|---|---|---|---|
` + s.map((x) => `| ${x.method} ${x.endpoint} | ${x.count} | ${x.errorRate}% | ${x.p50} | ${x.p95} | ${x.p99} | ${L.fmtBytes(x.avgSize)} |`).join("\n");
      } },
      { id: "codegen", icon: "\u{1F4BB}", name: "Code Gen Agent", desc: "Generates a typed client + tests for the selected request", build: () => {
        const r = T.selectedRequests()[0];
        if (!r || !L.isApi(r)) return null;
        return `Generate a production-quality TypeScript API client function and a Vitest test for this endpoint. Include request/response types inferred from the sample, error handling, retries for 5xx, and an example call.

${r.method} ${r.url}
request headers: ${JSON.stringify(T.redactHeaders(r.requestHeaders))}
request body: ${JSON.stringify(T.prunePayloadForAi(r.requestBody, 600))}
response (${r.statusCode}): ${JSON.stringify(T.prunePayloadForAi(r.responseBody, 900))}`;
      } },
      { id: "explain", icon: "\u{1F4A1}", name: "Explain Request", desc: "Plain-language explanation of the selected request", build: () => {
        const r = T.selectedRequests()[0];
        if (!r) return null;
        return `Explain what this captured ${r.type} does, what the response means, and anything suspicious or improvable:

${JSON.stringify(T.aiRequestData(r), null, 2)}`;
      } },
      { id: "docs", icon: "\u{1F4DC}", name: "API Docs Agent", desc: "Writes OpenAPI-style docs for captured endpoints", build: () => {
        const s = L.endpointStats(state.all).slice(0, 15);
        if (!s.length) return null;
        const samples = s.map((x) => state.all.find((r) => L.isApi(r) && r.method === x.method && L.normalizeEndpoint(r.url) === x.endpoint)).filter(Boolean);
        return `Write concise API documentation (markdown, OpenAPI-like) for these endpoints observed on ${state.tabUrl || "the page"}: purpose, parameters, request/response schema inferred from samples, status codes, auth.

` + samples.map((r) => `${r.method} ${L.normalizeEndpoint(r.url)}
req: ${JSON.stringify(T.prunePayloadForAi(r.requestBody, 300))}
res(${r.statusCode}): ${JSON.stringify(T.prunePayloadForAi(r.responseBody, 500))}`).join("\n\n");
      } },
      { id: "automation", icon: "\u{1F3AF}", name: "Page & Automation Agent", desc: "Pulls live DOM, forms, meta & API traffic for page-level AI insights", build: async () => {
        if (!state.tabId) return null;
        const [sumRes, formsRes, metaRes] = await Promise.all([
          send({ action: "analyzePage", tabId: state.tabId, kind: "summary" }).catch(() => null),
          send({ action: "analyzePage", tabId: state.tabId, kind: "forms" }).catch(() => null),
          send({ action: "analyzePage", tabId: state.tabId, kind: "meta" }).catch(() => null)
        ]);
        const sum = sumRes?.ok ? sumRes.result : null;
        const forms = formsRes?.ok ? formsRes.result : null;
        const meta = metaRes?.ok ? metaRes.result : null;
        const apis = L.endpointStats(state.all).slice(0, 10);
        if (!sum && !forms && !meta && !apis.length) return null;
        return `You are a full-stack web & automation engineer. Analyze the live page structure together with its API traffic from ${state.tabUrl || "the page"} and summarize what the page does, key data/forms, and any UX, SEO, or API issues.

` + (sum ? `PAGE SUMMARY: title=${sum.title}, nodes=${sum.totalNodes}, forms=${sum.forms}, links=${sum.links}, imgsNoAlt=${sum.imgsNoAlt}, inputsNoLabel=${sum.inputsNoLabel}
HEADINGS: ${JSON.stringify((sum.headings || []).slice(0, 15))}

` : "") + (meta ? `META/SEO: ${JSON.stringify(meta).slice(0, 1200)}

` : "") + (forms?.length ? `FORMS: ${JSON.stringify(forms.slice(0, 8)).slice(0, 1500)}

` : "") + (apis.length ? `TOP APIs:
${apis.map((a) => `- ${a.method} ${a.endpoint} (${a.count} calls, ${a.errorRate}% err, p95=${a.p95}ms)`).join("\n")}` : "");
      } }
    ];
    function widget() {
      const host = document.getElementById("groq-chat-widget-host");
      return host?.shadowRoot || null;
    }
    function sendToWidget(prompt, autoSend) {
      const sh = widget();
      if (!sh) {
        chrome.runtime.sendMessage({ action: "openAiContext", tabId: state.tabId, prompt });
        return;
      }
      sh.getElementById("gcbPanel")?.classList.add("open");
      sh.getElementById("gcbPanel")?.classList.remove("minimized");
      const input = sh.getElementById("gcbInput");
      if (input) {
        input.value = prompt;
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
      if (autoSend) setTimeout(() => sh.getElementById("gcbSend")?.click(), 50);
      else input?.focus();
    }
    async function agentRender(el) {
      const [cfg, usage, sessions, settings] = await Promise.all([storageGet(["app_ai_config_v3"]), storageGet(["app_ai_usage_v3"]), storageGet(["app_ai_sessions_v3"]), send({ action: "getSettings" })]);
      const c = cfg.app_ai_config_v3 || {};
      const s = settings?.settings || state.settings || {};
      const sess = Array.isArray(sessions.app_ai_sessions_v3) ? sessions.app_ai_sessions_v3 : [];
      const u = usage.app_ai_usage_v3 || {};
      const usageText = typeof u === "object" ? Object.entries(u).filter(([, v]) => typeof v === "number").slice(0, 6).map(([k, v]) => `${k}: ${v.toLocaleString()}`).join(" \xB7 ") : "";
      const redact = s.aiRedactPII !== false;
      const renderAutoMenu = () => {
        const btn = el.querySelector("#agAutoMenuBtn");
        const menu = el.querySelector("#agAutoMenu");
        if (!btn || !menu) return;
        const au = WS.automation;
        const st = au ? au.getState() : { recording: false, playing: false, stepsCount: 0, savedCount: 0, targetHost: "" };
        btn.innerHTML = st.recording ? `<span class="rec-dot"></span> Recording (${st.stepsCount}) \u25BE` : st.playing ? `<span class="spin"></span> Replaying\u2026 \u25BE` : `\u{1F3AF} Automation${st.stepsCount ? ` (${st.stepsCount})` : ""} \u25BE`;
        menu.innerHTML = `
        ${st.recording ? `<button class="dropdown-item" data-au="stop">\u23F9 Stop Recording (${st.stepsCount} steps)</button>` : `<button class="dropdown-item" data-au="record">\u23FA Start Recording</button>`}
        ${st.playing ? `<button class="dropdown-item" data-au="stop-play">\u23F9 Stop Replay</button>` : `<button class="dropdown-item" data-au="play" ${!st.stepsCount || st.recording ? "disabled" : ""}>\u25B6 Replay Flow (${st.stepsCount})</button>`}
        <button class="dropdown-item" data-au="save" ${!st.stepsCount || st.recording ? "disabled" : ""}>\u{1F4BE} Save Flow</button>
        <div class="dropdown-sep"></div>
        <button class="dropdown-item" data-au="pick">\u{1F3AF} Pick DOM Element</button>
        <button class="dropdown-item" data-au="extract">\u{1F4E4} Extract Page Data</button>
        <button class="dropdown-item" data-au="ask" ${!st.stepsCount ? "disabled" : ""}>\u2728 Ask AI about Flow</button>
        <button class="dropdown-item" data-au="open">\u2197 Open Automation Studio</button>
      `;
        menu.querySelectorAll("[data-au]").forEach((item) => item.onclick = async () => {
          menu.classList.add("hidden");
          const act = item.dataset.au;
          if (act === "record") {
            await au?.startRecording();
            renderAutoMenu();
          } else if (act === "stop") {
            await au?.stopRecording();
            renderAutoMenu();
          } else if (act === "play") {
            await au?.replay();
            renderAutoMenu();
          } else if (act === "stop-play") {
            await au?.stopPlayback();
            renderAutoMenu();
          } else if (act === "save") {
            await au?.saveRecording();
            renderAutoBarSafe();
          } else if (act === "pick") {
            WS.switchModule("automation");
            setTimeout(() => document.querySelector("#auPick")?.click(), 250);
          } else if (act === "extract") {
            WS.switchModule("automation");
            setTimeout(() => document.querySelector('[data-tab="extract"]')?.click(), 200);
          } else if (act === "ask") {
            au?.sendFlowToAi();
          } else if (act === "open") {
            WS.switchModule("automation");
          }
        });
      };
      const renderAutoBarSafe = () => renderAutoMenu();
      el.innerHTML = `<div class="ws"><div class="ws-head"><div><h1>STARAGENT</h1><p>Specialised agents build grounded prompts from captured traffic. ${redact ? "PII/secrets are redacted before anything leaves the browser." : '<span class="fail">PII redaction is OFF.</span>'}</p></div>
      <div class="ws-actions">
        <div class="dropdown-wrap" id="agAutoWrap">
          <button class="btn" id="agAutoMenuBtn" title="Automation actions (Record, Replay, Save, Pick, Extract)">\u{1F3AF} Automation \u25BE</button>
          <div class="dropdown-menu hidden" id="agAutoMenu" style="min-width:220px;right:0;left:auto"></div>
        </div>
        <button class="btn accent" id="agOpen">\u{1F4AC} Open chat</button>
        <button class="btn" id="agSettings">\u2699 AI settings</button>
      </div></div>
      <div class="ws-kpis"><div class="ws-kpi"><div class="k">Provider</div><div class="v" style="font-size:15px">${escHtml(c.activeProvider || "gemini")}</div><div class="stat-sub">${escHtml(c.models?.[c.activeProvider || "gemini"] || "")}</div></div><div class="ws-kpi"><div class="k">API key</div><div class="v" style="font-size:15px">${c.keys?.[c.activeProvider || "gemini"] ? '<span class="pass">configured</span>' : '<span class="fail">missing</span>'}</div></div><div class="ws-kpi"><div class="k">Conversations</div><div class="v">${sess.length}</div></div><div class="ws-kpi"><div class="k">Streaming</div><div class="v" style="font-size:15px">${s.aiStreaming !== false ? "on" : "off"}</div></div><div class="ws-kpi"><div class="k">PII redaction</div><div class="v" style="font-size:15px">${redact ? "on" : "off"}</div></div>${usageText ? `<div class="ws-kpi"><div class="k">Usage</div><div class="stat-sub" style="margin-top:4px">${escHtml(usageText)}</div></div>` : ""}</div>
      <div class="ws-section"><h2>Agents <span class="hint">pick one \u2014 the prompt is grounded in the current capture / selection</span></h2><div class="tool-grid">${AGENTS.map((a) => `<div class="tool-card ${agent.agentId === a.id ? "active" : ""}" data-agent="${a.id}" title="${escAttr(a.desc)}"><span class="t-icon">${a.icon}</span><div>${escHtml(a.name)}<div class="stat-sub" style="font-weight:400">${escHtml(a.desc)}</div></div></div>`).join("")}</div></div>
      <div class="ws-card" id="agPreviewCard" ${agent.preview ? "" : "hidden"}><h3>Prompt preview ${redact ? "(redacted)" : ""}</h3><textarea class="field-textarea mono" id="agPreview" rows="12">${escHtml(agent.preview)}</textarea><div class="ws-inline" style="margin-top:8px"><button class="btn accent" id="agSend">\u26A1 Send to STARAGENT</button><button class="btn" id="agInsert">Insert into chat (edit first)</button><button class="btn" id="agCopy">Copy</button><span class="ws-note" id="agStats"></span></div></div>
      <div class="two-col" style="margin-top:12px"><div class="ws-section"><h2>Recent conversations</h2>${sess.length ? `<div class="ws-list">${sess.slice(0, 12).map((x) => `<div class="ws-list-item" data-sess="${escAttr(x.id || "")}"><span>\u{1F4AC}</span><span class="grow">${escHtml(x.title || "Untitled")}</span><span class="stat-sub">${(x.messages || []).length} msgs \xB7 ${escHtml(x.provider || "")}</span></div>`).join("")}</div><div class="ws-inline" style="margin-top:6px"><button class="btn" id="agExportAll">\u2B07 Export all chats (Markdown)</button></div>` : '<div class="ws-empty">No conversations yet</div>'}</div>
      <div class="ws-section"><h2>Privacy controls</h2><div class="ws-card"><div class="settings-row"><label>Redact PII &amp; secrets before sending<small>Emails, tokens, keys, cards, SSNs \u2192 [REDACTED]</small></label><label class="switch"><input type="checkbox" id="agRedact" ${redact ? "checked" : ""}/><span class="track"></span></label></div><div class="settings-row"><label>Stream responses<small>Token-by-token output via a long-lived port</small></label><label class="switch"><input type="checkbox" id="agStream" ${s.aiStreaming !== false ? "checked" : ""}/><span class="track"></span></label></div><div class="settings-row"><label>What is shared<small>Only the prompt you see in the preview. Headers are reduced to safe keys; bodies are pruned to ~1 KB samples.</small></label></div></div></div></div></div>`;
      el.querySelector("#agOpen").onclick = () => sendToWidget("", false);
      el.querySelector("#agSettings").onclick = () => {
        const sh = widget();
        sh?.getElementById("gcbPanel")?.classList.add("open");
        sh?.getElementById("gcbSettingsBtn")?.click();
      };
      el.querySelectorAll("[data-agent]").forEach((card) => card.onclick = async () => {
        const a = AGENTS.find((x) => x.id === card.dataset.agent);
        let p = await a.build();
        if (!p) {
          showToast(a.id === "codegen" || a.id === "explain" ? "Select a captured request in Network Explorer first" : "Nothing relevant captured yet");
          return;
        }
        if (redact) p = L.redactPII(p);
        agent.preview = p;
        agent.agentId = a.id;
        agentRender(el).then(() => {
          el.querySelector("#agStats").textContent = `${p.length.toLocaleString()} chars \xB7 ~${Math.ceil(p.length / 4).toLocaleString()} tokens`;
          el.querySelector("#agPreviewCard").scrollIntoView({ behavior: "smooth", block: "start" });
        });
      });
      el.querySelector("#agSend")?.addEventListener("click", () => sendToWidget(el.querySelector("#agPreview").value, true));
      el.querySelector("#agInsert")?.addEventListener("click", () => sendToWidget(el.querySelector("#agPreview").value, false));
      el.querySelector("#agCopy")?.addEventListener("click", () => navigator.clipboard.writeText(el.querySelector("#agPreview").value).then(() => showToast("Prompt copied")).catch(() => {
      }));
      el.querySelector("#agRedact").onchange = async (e) => {
        await send({ action: "setSettings", settings: { aiRedactPII: e.target.checked } });
        showToast(`PII redaction ${e.target.checked ? "enabled" : "disabled"}`);
        agentRender(el);
      };
      el.querySelector("#agStream").onchange = async (e) => {
        await send({ action: "setSettings", settings: { aiStreaming: e.target.checked } });
        showToast(`Streaming ${e.target.checked ? "enabled" : "disabled"}`);
      };
      el.querySelector("#agExportAll")?.addEventListener("click", () => {
        const md = sess.map((x) => `# ${x.title || "Untitled"}

_${x.provider || ""} ${x.model || ""}_

` + (x.messages || []).filter((m) => m.role !== "system").map((m) => `### ${m.role === "user" ? "\u{1F464} User" : "\u26A1 STARAGENT"}

${m.content}
`).join("\n")).join("\n\n---\n\n");
        download(`staragent-chats-${Date.now()}.md`, md, "text/markdown");
      });
      el.querySelectorAll("[data-sess]").forEach((li) => li.onclick = () => {
        const sh = widget();
        sh?.getElementById("gcbPanel")?.classList.add("open");
        sh?.getElementById("gcbSessionsBtn")?.click();
      });
      renderAutoMenu();
      el.querySelector("#agAutoMenuBtn")?.addEventListener("click", (e) => {
        e.stopPropagation();
        renderAutoMenu();
        el.querySelector("#agAutoMenu")?.classList.toggle("hidden");
      });
      if (!el._auBound) {
        el._auBound = true;
        document.addEventListener("click", () => el.querySelector("#agAutoMenu")?.classList.add("hidden"));
        T.on("automationState", () => {
          if (WS.activeModule() === "agent") renderAutoMenu();
        });
      }
    }
    WS.registerModule("agent", { render: agentRender });
    AGENTS.forEach((a) => WS.registerCommand({ id: "agent-" + a.id, label: `STARAGENT: ${a.name}`, icon: a.icon, group: "AI", run: () => {
      WS.switchModule("agent");
      setTimeout(() => document.querySelector(`[data-agent="${a.id}"]`)?.click(), 250);
    } }));
  })();
})();
