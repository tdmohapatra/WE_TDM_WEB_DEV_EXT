(() => {
  // src/ws-api.js
  (function() {
    "use strict";
    const T = window.TDM;
    const L = window.TDMLib;
    const WS = window.TDMWS;
    if (!T || !L || !WS) return;
    const { state, escHtml, escAttr, showToast, on } = T;
    const { table, download, fmtMs, storageGet, storageSet, send, confirmBox } = WS;
    let collections = [];
    let ui = { tab: "collections", colId: null, reqId: null, runMode: "sequential", inTab: true, results: [], running: false, runtimeVars: {}, lastResult: null, mockFilter: "" };
    let hostEl = null;
    const uid = () => "c_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const ASSERTION_TYPES = [
      ["status", "Status equals", ["value"]],
      ["statusRange", "Status in range", ["min", "max"]],
      ["timeBelow", "Time below (ms)", ["value"]],
      ["bodyContains", "Body contains", ["value"]],
      ["headerExists", "Header exists", ["name"]],
      ["headerEquals", "Header equals", ["name", "value"]],
      ["jsonPathExists", "JSONPath exists", ["path"]],
      ["jsonPathEquals", "JSONPath equals", ["path", "value"]],
      ["jsonPathType", "JSONPath type is", ["path", "value"]],
      ["jsonPathCount", "JSONPath count", ["path", "value"]],
      ["isJson", "Body is JSON", []]
    ];
    async function load() {
      const d = await storageGet(["__collections"]);
      collections = Array.isArray(d.__collections) ? d.__collections : [];
      if (!ui.colId && collections[0]) ui.colId = collections[0].id;
    }
    function save() {
      return storageSet({ __collections: collections });
    }
    const col = () => collections.find((c) => c.id === ui.colId) || null;
    const req = () => col()?.requests.find((r) => r.id === ui.reqId) || null;
    function fromCaptured(r) {
      const headers = {};
      for (const [k, v] of Object.entries(r.requestHeaders || {})) if (!/^(content-length|host|connection|accept-encoding)$/i.test(k)) headers[k] = String(v);
      return {
        id: uid(),
        name: L.isApi(r) ? (() => {
          try {
            return `${r.method} ${new URL(r.url).pathname}`;
          } catch (_) {
            return `${r.method} ${r.url}`;
          }
        })().slice(0, 80) : r.url,
        method: r.method || "GET",
        url: r.url,
        headers,
        body: r.requestBody == null ? "" : typeof r.requestBody === "string" ? r.requestBody : JSON.stringify(r.requestBody, null, 2),
        assertions: [{ type: "statusRange", min: 200, max: 299 }, { type: "timeBelow", value: Math.max(1e3, Math.round((r.responseTime || 500) * 3)) }],
        extracts: [],
        delayMs: 0,
        sourceId: String(r.id)
      };
    }
    function fromImported(x) {
      return { id: uid(), name: x.name || `${x.method} ${x.url}`, method: x.method || "GET", url: x.url || "", headers: x.headers || {}, body: x.body == null ? "" : String(x.body), assertions: [{ type: "statusRange", min: 200, max: 299 }], extracts: [], delayMs: 0, description: x.description || "", folder: x.folder || "" };
    }
    async function addToCollection(requests, colName) {
      if (!requests?.length) return showToast("Nothing selected to add");
      await load();
      let target = col();
      if (colName || !target) {
        target = { id: uid(), name: colName || `Collection ${collections.length + 1}`, created: Date.now(), requests: [] };
        collections.push(target);
        ui.colId = target.id;
      }
      requests.forEach((r) => target.requests.push(r.assertions ? r : fromCaptured(r)));
      await save();
      showToast(`Added ${requests.length} request${requests.length > 1 ? "s" : ""} to \u201C${target.name}\u201D`);
      if (WS.activeModule() === "api" && hostEl) render(hostEl);
      else if (WS.activeModule() !== "api") WS.switchModule("api");
    }
    on("addToCollection", (reqs) => addToCollection(reqs));
    function allVars() {
      return { ...T.activeEnv(), ...ui.runtimeVars };
    }
    async function execute(r, vars) {
      const v = vars || allVars();
      const url = L.substituteVars(r.url, v);
      let headers = {};
      for (const [k, val] of Object.entries(r.headers || {})) headers[L.substituteVars(k, v)] = L.substituteVars(String(val), v);
      const body = r.body ? L.substituteVars(r.body, v) : "";
      const opts = { method: r.method };
      if (Object.keys(headers).length) opts.headers = headers;
      if (body && !["GET", "HEAD"].includes(r.method)) opts.body = body;
      const t0 = performance.now();
      if (ui.inTab && state.tabId) {
        const res = await send({ action: "executeInTab", tabId: state.tabId, fetchArgs: [url, opts] });
        if (!res?.ok || !res.result) return { ok: false, error: res?.error || "Tab execution failed", timeMs: Math.round(performance.now() - t0), url };
        const x = res.result;
        if (!x.ok && x.error) return { ok: false, error: x.error, timeMs: x.elapsed || Math.round(performance.now() - t0), url };
        return { ok: true, status: x.status, statusText: x.statusText, headers: x.headers || {}, body: x.text, timeMs: x.elapsed, url };
      }
      try {
        const res = await fetch(url, opts);
        const text = await res.text();
        const hd = {};
        res.headers.forEach((val, k) => {
          hd[k] = val;
        });
        return { ok: true, status: res.status, statusText: res.statusText, headers: hd, body: text, timeMs: Math.round(performance.now() - t0), url };
      } catch (err) {
        return { ok: false, error: String(err.message || err), timeMs: Math.round(performance.now() - t0), url };
      }
    }
    function evaluate(r, res) {
      if (!res.ok) return { request: r, res, assertions: (r.assertions || []).map((a) => ({ ...a, passed: false, actual: res.error })), extracted: {}, passed: false, timeMs: res.timeMs, name: r.name };
      const assertions = L.evalAssertions(res, r.assertions || []);
      const extracted = L.extractVars(res, r.extracts || []);
      Object.assign(ui.runtimeVars, extracted);
      for (const e of r.extracts || []) if (e.toEnv && extracted[e.name] !== void 0) T.setEnvVar(e.name, extracted[e.name]);
      return { request: r, res, assertions, extracted, passed: assertions.every((a) => a.passed), timeMs: res.timeMs, name: r.name };
    }
    async function runCollection(c, mode) {
      if (!c || !c.requests.length || ui.running) return;
      ui.running = true;
      ui.results = [];
      ui.runtimeVars = {};
      renderRunner();
      const missing = /* @__PURE__ */ new Set();
      c.requests.forEach((r) => L.findMissingVars([r.url, JSON.stringify(r.headers || {}), r.body || ""].join(" "), allVars()).forEach((m) => missing.add(m)));
      if (missing.size) showToast(`Note: variables not defined yet: ${[...missing].slice(0, 5).join(", ")}${missing.size > 5 ? "\u2026" : ""} \u2014 they may be extracted during the run`);
      const t0 = performance.now();
      try {
        if (mode === "parallel") {
          const settled = await Promise.all(c.requests.map(async (r) => evaluate(r, await execute(r))));
          ui.results = settled;
        } else {
          for (const r of c.requests) {
            const res = await execute(r);
            ui.results.push(evaluate(r, res));
            renderRunner();
            if (r.delayMs) await new Promise((x) => setTimeout(x, Math.min(1e4, r.delayMs)));
          }
        }
      } finally {
        ui.running = false;
        ui.lastRun = { collection: c.name, mode, totalMs: Math.round(performance.now() - t0), at: Date.now() };
        renderRunner();
        const failed = ui.results.filter((x) => !x.passed).length;
        showToast(failed ? `Run finished \u2014 ${failed} of ${ui.results.length} failed` : `Run finished \u2014 all ${ui.results.length} passed`);
        T.fireAlertBanner(failed ? `\u{1F9EA} ${failed}/${ui.results.length} tests failed in \u201C${c.name}\u201D` : `\u{1F9EA} All ${ui.results.length} tests passed in \u201C${c.name}\u201D`, failed ? "high" : "info");
      }
    }
    function resultsForExport() {
      return ui.results.map((x) => ({ name: x.name, classname: ui.lastRun?.collection || "collection", passed: x.passed, timeMs: x.timeMs, message: x.passed ? "" : x.res.ok ? x.assertions.filter((a) => !a.passed).map((a) => `${L.describeAssertion(a)} (actual: ${a.actual})`).join("; ") : x.res.error, details: x.res.ok ? `${x.res.status} ${x.res.statusText} ${x.res.url}` : x.res.url }));
    }
    async function importText(text, into) {
      const fmt = L.detectImportFormat(text);
      let parsed;
      if (fmt === "curl") {
        const c = L.parseCurl(text);
        parsed = { name: "cURL import", requests: [{ name: `${c.method} ${c.url}`, ...c }] };
      } else if (fmt === "postman") parsed = L.importPostman(text);
      else if (fmt === "openapi") parsed = L.importOpenApi(text);
      else if (fmt === "insomnia") parsed = L.importInsomnia(text);
      else if (fmt === "har") {
        const har = JSON.parse(text);
        parsed = { name: "HAR import", requests: (har.log?.entries || []).map((e) => ({ name: `${e.request?.method} ${e.request?.url}`, method: e.request?.method, url: e.request?.url, headers: Object.fromEntries((e.request?.headers || []).filter((x) => !/^:|^(content-length|host|cookie)$/i.test(x.name)).map((x) => [x.name, x.value])), body: e.request?.postData?.text || null })) };
      } else if (fmt === "tdm") {
        const j = JSON.parse(text);
        parsed = { name: "TDM export", requests: (j.requests || []).filter(L.isApi).map((r) => fromCaptured(r)) };
      } else if (fmt === "openapi-yaml") throw new Error("YAML specs are not supported yet \u2014 convert to JSON (e.g. with the Toolbox \u2192 YAML\u2192JSON) and retry");
      else throw new Error("Unrecognised format. Paste a cURL command, Postman v2.1 collection, OpenAPI 3 JSON, Insomnia export, HAR, or TDM JSON export.");
      if (!parsed.requests.length) throw new Error("No requests found in the import");
      const target = into && col() ? col() : (() => {
        const c = { id: uid(), name: parsed.name || "Imported", created: Date.now(), requests: [] };
        collections.push(c);
        ui.colId = c.id;
        return c;
      })();
      parsed.requests.forEach((x) => target.requests.push(x.assertions ? x : fromImported(x)));
      if (parsed.variables && Object.keys(parsed.variables).length) {
        for (const [k, v] of Object.entries(parsed.variables)) if (!(k in T.activeEnv())) T.setEnvVar(k, String(v));
      }
      await save();
      showToast(`Imported ${parsed.requests.length} request${parsed.requests.length > 1 ? "s" : ""} (${fmt})`);
    }
    function openImportDialog() {
      const wrap = document.createElement("div");
      wrap.className = "modal-backdrop";
      wrap.innerHTML = `<div class="modal" style="max-width:640px"><div class="modal-header"><span class="modal-title">\u2B06 Import requests</span><button class="modal-close">&times;</button></div>
      <div class="modal-body"><p class="ws-note" style="margin-bottom:8px">Paste a <b>cURL</b> command, <b>Postman v2.1</b> collection, <b>OpenAPI 3</b> (JSON), <b>Insomnia</b> export, <b>HAR</b> or a TDM JSON export \u2014 the format is detected automatically.</p>
      <textarea class="field-textarea mono" id="impText" rows="10" placeholder="curl -X POST https://api.example.com/login -H 'Content-Type: application/json' -d '{&quot;user&quot;:&quot;a&quot;}'"></textarea>
      <div class="ws-inline" style="margin-top:8px"><button class="btn" id="impFileBtn">\u{1F4C2} Choose file\u2026</button><input type="file" id="impFile" accept=".json,.har,.txt,.sh,.yaml,.yml" hidden/><label style="font-size:11px"><input type="checkbox" id="impInto" ${col() ? "checked" : ""}/> Add to current collection</label><span class="ws-note" id="impFmt"></span></div></div>
      <div class="modal-footer"><button class="btn" id="impCancel">Cancel</button><button class="btn accent" id="impGo">Import</button></div></div>`;
      document.body.appendChild(wrap);
      const close = () => wrap.remove();
      wrap.querySelector(".modal-close").onclick = close;
      wrap.querySelector("#impCancel").onclick = close;
      wrap.addEventListener("click", (e) => {
        if (e.target === wrap) close();
      });
      const ta = wrap.querySelector("#impText");
      ta.addEventListener("input", () => {
        wrap.querySelector("#impFmt").textContent = ta.value.trim() ? "Detected: " + L.detectImportFormat(ta.value) : "";
      });
      wrap.querySelector("#impFileBtn").onclick = () => wrap.querySelector("#impFile").click();
      wrap.querySelector("#impFile").onchange = (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const rd = new FileReader();
        rd.onload = () => {
          ta.value = rd.result;
          ta.dispatchEvent(new Event("input"));
        };
        rd.readAsText(f);
      };
      wrap.querySelector("#impGo").onclick = async () => {
        try {
          await importText(ta.value, wrap.querySelector("#impInto").checked);
          close();
          render(hostEl);
        } catch (err) {
          showToast(err.message || String(err));
        }
      };
      setTimeout(() => ta.focus(), 0);
    }
    function exportCollection(c, fmt) {
      if (!c) return;
      const reqs = c.requests.map((r) => ({ type: "fetch", method: r.method, url: r.url, requestHeaders: r.headers, requestBody: r.body || null }));
      if (fmt === "postman") T.exportPostman(reqs);
      else if (fmt === "insomnia") download(`insomnia-${c.name}.json`, JSON.stringify(L.toInsomnia(reqs, c.name), null, 2), "application/json");
      else if (fmt === "json") download(`tdm-collection-${c.name}.json`, JSON.stringify({ exportedAt: (/* @__PURE__ */ new Date()).toISOString(), collection: c }, null, 2), "application/json");
      else if (fmt === "curl") download(`${c.name}.sh`, c.requests.map((r) => T.buildCurl({ method: r.method, url: r.url, requestHeaders: r.headers, requestBody: r.body || null })).join("\n\n"), "text/plain");
      else if (fmt === "k6") download(`k6-${c.name}.js`, buildK6(c), "text/javascript");
    }
    function buildK6(c) {
      return `import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = { vus: 10, duration: '30s', thresholds: { http_req_failed: ['rate<0.01'], http_req_duration: ['p(95)<800'] } };

export default function () {
${c.requests.map((r) => `  {
    const res = http.request(${JSON.stringify(r.method)}, ${JSON.stringify(r.url)}, ${r.body && !["GET", "HEAD"].includes(r.method) ? JSON.stringify(r.body) : "null"}, { headers: ${JSON.stringify(r.headers || {})} });
    check(res, { ${(r.assertions || []).map((a) => a.type === "status" ? `'status is ${a.value}': (x) => x.status === ${Number(a.value)}` : a.type === "statusRange" ? `'status ${a.min}-${a.max}': (x) => x.status >= ${Number(a.min ?? 200)} && x.status <= ${Number(a.max ?? 299)}` : a.type === "timeBelow" ? `'time < ${a.value}ms': (x) => x.timings.duration < ${Number(a.value)}` : a.type === "bodyContains" ? `'body contains': (x) => String(x.body).includes(${JSON.stringify(String(a.value))})` : null).filter(Boolean).join(", ") || `'status 2xx': (x) => x.status >= 200 && x.status < 300`} });
  }`).join("\n")}
  sleep(1);
}
`;
    }
    function buildPlaywrightTest(c) {
      return `import { test, expect } from '@playwright/test';

test.describe(${JSON.stringify(c.name)}, () => {
${c.requests.map((r) => `  test(${JSON.stringify(r.name)}, async ({ request }) => {
    const res = await request.fetch(${JSON.stringify(r.url)}, { method: ${JSON.stringify(r.method)}, headers: ${JSON.stringify(r.headers || {})}${r.body && !["GET", "HEAD"].includes(r.method) ? `, data: ${JSON.stringify(r.body)}` : ""} });
${(r.assertions || []).map((a) => a.type === "status" ? `    expect(res.status()).toBe(${Number(a.value)});` : a.type === "statusRange" ? `    expect(res.status()).toBeGreaterThanOrEqual(${Number(a.min ?? 200)});
    expect(res.status()).toBeLessThanOrEqual(${Number(a.max ?? 299)});` : a.type === "bodyContains" ? `    expect(await res.text()).toContain(${JSON.stringify(String(a.value))});` : a.type === "headerExists" ? `    expect(res.headers()[${JSON.stringify(String(a.name).toLowerCase())}]).toBeDefined();` : a.type === "isJson" ? `    expect(await res.json()).toBeTruthy();` : `    // ${L.describeAssertion(a)}`).join("\n")}
  });`).join("\n\n")}
});
`;
    }
    function render(el) {
      hostEl = el;
      el.innerHTML = `<div class="ws">
      <div class="ws-head"><div><h1>API Workspace</h1><p>Collections, runner with assertions &amp; chaining, mock engine analytics and contract testing.</p></div>
        <div class="ws-actions"><button class="btn" id="apiImportBtn">\u2B06 Import</button><button class="btn accent" id="apiNewColBtn">+ New collection</button></div></div>
      <div class="ws-tabs">${[["collections", "\u{1F4DA} Collections & Runner"], ["mocks", "\u26A1 Mocks"], ["contract", "\u{1F4DC} Contract testing"]].map(([id, lbl]) => `<button class="ws-tab ${ui.tab === id ? "active" : ""}" data-tab="${id}">${lbl}</button>`).join("")}</div>
      <div id="apiBody"></div></div>`;
      el.querySelector("#apiImportBtn").onclick = openImportDialog;
      el.querySelector("#apiNewColBtn").onclick = async () => {
        const name = prompt("Collection name:", `Collection ${collections.length + 1}`);
        if (!name) return;
        const c = { id: uid(), name, created: Date.now(), requests: [] };
        collections.push(c);
        ui.colId = c.id;
        ui.reqId = null;
        await save();
        render(el);
      };
      el.querySelectorAll(".ws-tab").forEach((b) => b.onclick = () => {
        ui.tab = b.dataset.tab;
        render(el);
      });
      const body = el.querySelector("#apiBody");
      if (ui.tab === "collections") renderCollections(body);
      else if (ui.tab === "mocks") renderMocks(body);
      else renderContract(body);
    }
    function renderCollections(body) {
      const c = col();
      body.innerHTML = `<div class="ws-split">
      <div>
        <div class="ws-list" style="margin-bottom:10px"><div class="ws-list-head"><span class="grow">Collections</span></div>${collections.length ? collections.map((x) => `<div class="ws-list-item ${x.id === ui.colId ? "active" : ""}" data-col="${x.id}"><span>\u{1F4DA}</span><span class="grow">${escHtml(x.name)}</span><span class="nav-badge">${x.requests.length}</span></div>`).join("") : '<div class="ws-empty">No collections yet.<br/>Select requests in Network \u2192 \u201CAdd to collection\u201D, or Import.</div>'}</div>
        ${c ? `<div class="ws-list"><div class="ws-list-head"><span class="grow">${escHtml(c.name)}</span><button class="btn" data-act="addSel" title="Add requests selected in Network Explorer">+ selected</button><button class="btn" data-act="runner" title="Open runner">\u25B6</button></div>${c.requests.length ? c.requests.map((r, i) => {
        const last = ui.results.find((x) => x.request.id === r.id);
        return `<div class="ws-list-item ${r.id === ui.reqId ? "active" : ""}" data-req="${r.id}" draggable="true" data-idx="${i}"><span class="method-badge ${escAttr(r.method)}" style="min-width:36px">${escHtml(r.method)}</span><span class="grow" title="${escAttr(r.url)}">${escHtml(r.name)}</span>${last ? `<span class="${last.passed ? "pass" : "fail"}">${last.passed ? "\u2713" : "\u2717"}</span>` : ""}</div>`;
      }).join("") : '<div class="ws-empty">Empty collection</div>'}</div>` : ""}
      </div>
      <div id="apiRight"></div></div>`;
      body.querySelectorAll("[data-col]").forEach((x) => x.onclick = () => {
        ui.colId = x.dataset.col;
        ui.reqId = null;
        ui.results = [];
        render(hostEl);
      });
      body.querySelectorAll("[data-req]").forEach((x) => x.onclick = () => {
        ui.reqId = x.dataset.req;
        ui.lastResult = null;
        render(hostEl);
      });
      body.querySelector('[data-act="addSel"]')?.addEventListener("click", () => addToCollection(T.selectedRequests()));
      body.querySelector('[data-act="runner"]')?.addEventListener("click", () => {
        ui.reqId = null;
        render(hostEl);
      });
      let dragIdx = null;
      body.querySelectorAll("[data-req]").forEach((x) => {
        x.addEventListener("dragstart", () => {
          dragIdx = Number(x.dataset.idx);
        });
        x.addEventListener("dragover", (e) => e.preventDefault());
        x.addEventListener("drop", async (e) => {
          e.preventDefault();
          const to = Number(x.dataset.idx);
          if (dragIdx == null || dragIdx === to) return;
          const arr = col().requests;
          const [m] = arr.splice(dragIdx, 1);
          arr.splice(to, 0, m);
          await save();
          render(hostEl);
        });
      });
      const right = body.querySelector("#apiRight");
      if (req()) renderEditor(right);
      else renderRunner(right);
    }
    function renderEditor(right) {
      const r = req();
      const c = col();
      const aRows = (r.assertions || []).map((a, i) => {
        const def = ASSERTION_TYPES.find((t) => t[0] === a.type) || ASSERTION_TYPES[0];
        return `<div class="ws-inline" data-ai="${i}" style="margin-bottom:4px"><select class="filter a-type">${ASSERTION_TYPES.map((t) => `<option value="${t[0]}" ${t[0] === a.type ? "selected" : ""}>${t[1]}</option>`).join("")}</select>${def[2].map((f) => `<input class="field-input a-${f}" placeholder="${f}" value="${escAttr(String(a[f] ?? ""))}" style="width:${f === "path" ? 180 : 110}px"/>`).join("")}<button class="btn danger a-del">\xD7</button></div>`;
      }).join("");
      const eRows = (r.extracts || []).map((e, i) => `<div class="ws-inline" data-ei="${i}" style="margin-bottom:4px"><input class="field-input e-name" placeholder="variable" value="${escAttr(e.name || "")}" style="width:120px"/><select class="filter e-source">${["json", "header", "regex", "status"].map((s) => `<option ${e.source === s ? "selected" : ""}>${s}</option>`).join("")}</select><input class="field-input e-path" placeholder="$.data.token / header-name / (regex)" value="${escAttr(e.path || "")}" style="width:220px"/><label style="font-size:10.5px"><input type="checkbox" class="e-env" ${e.toEnv ? "checked" : ""}/> save to env</label><button class="btn danger e-del">\xD7</button></div>`).join("");
      right.innerHTML = `<div class="ws-card ws-form">
      <div class="ws-inline" style="margin-bottom:8px"><input class="field-input" id="edName" value="${escAttr(r.name)}" style="flex:1;font-weight:600"/><button class="btn accent" id="edSend">\u25B6 Send</button><button class="btn" id="edSave">\u{1F4BE} Save</button><button class="btn" id="edDup">\u29C9</button><button class="btn" id="edCurl" title="Copy as cURL">cURL</button><button class="btn danger" id="edDel">\u{1F5D1}</button></div>
      <div class="ws-inline" style="margin-bottom:8px"><select class="filter" id="edMethod">${["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"].map((m) => `<option ${m === r.method ? "selected" : ""}>${m}</option>`).join("")}</select><input class="field-input mono" id="edUrl" value="${escAttr(r.url)}" style="flex:1" placeholder="https://{{baseUrl}}/path"/></div>
      <div class="two-col"><div class="field-row"><label>Headers (JSON)</label><textarea class="field-textarea mono" id="edHeaders" rows="5">${escHtml(JSON.stringify(r.headers || {}, null, 2))}</textarea></div><div class="field-row"><label>Body</label><textarea class="field-textarea mono" id="edBody" rows="5">${escHtml(r.body || "")}</textarea></div></div>
      <div class="field-row"><label>Assertions <span class="ws-note">(all must pass)</span></label><div id="edAsserts">${aRows}</div><button class="btn" id="edAddAssert">+ assertion</button></div>
      <div class="field-row"><label>Extract variables from response <span class="ws-note">(use as {{name}} in later requests)</span></label><div id="edExtracts">${eRows}</div><button class="btn" id="edAddExtract">+ extract</button></div>
      <div class="ws-inline"><label style="font-size:11px">Delay after (ms) <input type="number" class="field-input" id="edDelay" value="${r.delayMs || 0}" style="width:90px"/></label><label style="font-size:11px"><input type="checkbox" id="edInTab" ${ui.inTab ? "checked" : ""}/> run inside inspected tab (keeps cookies/session)</label><span class="ws-note">Vars: ${Object.keys(allVars()).slice(0, 8).map((k) => `<code>{{${escHtml(k)}}}</code>`).join(" ") || "none defined"}</span></div>
      <div id="edResult" style="margin-top:10px">${ui.lastResult ? resultHtml(ui.lastResult) : ""}</div></div>`;
      const readForm = () => {
        r.name = right.querySelector("#edName").value.trim() || r.name;
        r.method = right.querySelector("#edMethod").value;
        r.url = right.querySelector("#edUrl").value.trim();
        try {
          r.headers = JSON.parse(right.querySelector("#edHeaders").value || "{}");
        } catch (_) {
          showToast("Headers must be valid JSON");
          return false;
        }
        r.body = right.querySelector("#edBody").value;
        r.delayMs = parseInt(right.querySelector("#edDelay").value, 10) || 0;
        r.assertions = [...right.querySelectorAll("#edAsserts [data-ai]")].map((row) => {
          const a = { type: row.querySelector(".a-type").value };
          row.querySelectorAll("input").forEach((inp) => {
            const f = inp.className.replace("field-input a-", "");
            a[f] = inp.value;
          });
          return a;
        });
        r.extracts = [...right.querySelectorAll("#edExtracts [data-ei]")].map((row) => ({ name: row.querySelector(".e-name").value.trim(), source: row.querySelector(".e-source").value, path: row.querySelector(".e-path").value.trim(), toEnv: row.querySelector(".e-env").checked })).filter((e) => e.name);
        ui.inTab = right.querySelector("#edInTab").checked;
        return true;
      };
      right.querySelector("#edSave").onclick = async () => {
        if (readForm()) {
          await save();
          showToast("Saved");
          render(hostEl);
        }
      };
      right.querySelector("#edSend").onclick = async () => {
        if (!readForm()) return;
        await save();
        const btn = right.querySelector("#edSend");
        btn.disabled = true;
        btn.textContent = "Sending\u2026";
        const res = await execute(r);
        ui.lastResult = evaluate(r, res);
        btn.disabled = false;
        btn.textContent = "\u25B6 Send";
        right.querySelector("#edResult").innerHTML = resultHtml(ui.lastResult);
      };
      right.querySelector("#edDup").onclick = async () => {
        c.requests.splice(c.requests.indexOf(r) + 1, 0, { ...JSON.parse(JSON.stringify(r)), id: uid(), name: r.name + " (copy)" });
        await save();
        render(hostEl);
      };
      right.querySelector("#edDel").onclick = async () => {
        if (!await confirmBox(`Delete \u201C${r.name}\u201D?`)) return;
        c.requests = c.requests.filter((x) => x !== r);
        ui.reqId = null;
        await save();
        render(hostEl);
      };
      right.querySelector("#edCurl").onclick = () => {
        readForm();
        const v = allVars();
        const txt = T.buildCurl({ method: r.method, url: L.substituteVars(r.url, v), requestHeaders: Object.fromEntries(Object.entries(r.headers || {}).map(([k, x]) => [k, L.substituteVars(String(x), v)])), requestBody: r.body ? L.substituteVars(r.body, v) : null });
        navigator.clipboard.writeText(txt).then(() => showToast("cURL copied")).catch(() => showToast("Copy failed"));
      };
      right.querySelector("#edAddAssert").onclick = () => {
        readForm();
        r.assertions.push({ type: "status", value: 200 });
        renderEditor(right);
      };
      right.querySelector("#edAddExtract").onclick = () => {
        readForm();
        r.extracts.push({ name: "", source: "json", path: "$." });
        renderEditor(right);
      };
      right.querySelectorAll(".a-del").forEach((b) => b.onclick = () => {
        readForm();
        r.assertions.splice(Number(b.closest("[data-ai]").dataset.ai), 1);
        renderEditor(right);
      });
      right.querySelectorAll(".e-del").forEach((b) => b.onclick = () => {
        readForm();
        r.extracts.splice(Number(b.closest("[data-ei]").dataset.ei), 1);
        renderEditor(right);
      });
      right.querySelectorAll(".a-type").forEach((s) => s.onchange = () => {
        readForm();
        renderEditor(right);
      });
    }
    function resultHtml(x) {
      const res = x.res;
      if (!res.ok) return `<div class="error-banner">Request failed: ${escHtml(res.error || "unknown")} (${res.timeMs} ms)</div>`;
      let pretty = res.body;
      try {
        pretty = JSON.stringify(JSON.parse(res.body), null, 2);
      } catch (_) {
      }
      const cls = res.status < 300 ? "s2" : res.status < 400 ? "s3" : res.status < 500 ? "s4" : "s5";
      return `<div class="ws-inline" style="margin-bottom:6px"><span class="status-badge ${cls}">${res.status} ${escHtml(res.statusText || "")}</span><span class="ws-note">${res.timeMs} ms \xB7 ${L.fmtBytes((res.body || "").length)} \xB7 ${escHtml(res.headers?.["content-type"] || "")}</span><span class="${x.passed ? "pass" : "fail"}">${x.passed ? "PASS" : "FAIL"}</span></div>
      ${x.assertions.length ? `<ul class="plain-list">${x.assertions.map((a) => `<li class="${a.passed ? "pass" : "fail"}">${a.passed ? "\u2713" : "\u2717"} ${escHtml(L.describeAssertion(a))}${a.passed ? "" : ` \u2014 actual: <code>${escHtml(String(a.actual))}</code>`}</li>`).join("")}</ul>` : ""}
      ${Object.keys(x.extracted).length ? `<div class="ws-note">Extracted: ${Object.entries(x.extracted).map(([k, v]) => `<code>${escHtml(k)}=${escHtml(T.maybeMask(String(v)).slice(0, 40))}</code>`).join(" ")}</div>` : ""}
      <details class="section" open style="margin-top:6px"><summary>Response body</summary><div class="section-body"><div class="code-wrap"><button class="copy-float" data-copy="${escAttr(pretty)}">Copy</button><div class="ws-pre">${escHtml(T.maybeMask(pretty).slice(0, 6e4))}</div></div></div></details>
      <details class="section" style="margin-top:4px"><summary>Response headers</summary><div class="section-body">${T.kvBlock(res.headers || {})}</div></details>`;
    }
    function renderRunner(right) {
      right = right || hostEl?.querySelector("#apiRight");
      if (!right) return;
      const c = col();
      if (!c) {
        right.innerHTML = '<div class="ws-card"><div class="ws-empty">Create or select a collection to start.</div></div>';
        return;
      }
      const total = ui.results.length;
      const passed = ui.results.filter((x) => x.passed).length;
      right.innerHTML = `<div class="ws-card">
      <div class="ws-inline" style="margin-bottom:10px"><strong style="flex:1">${escHtml(c.name)} \xB7 ${c.requests.length} request${c.requests.length === 1 ? "" : "s"}</strong>
        <select class="filter" id="runMode"><option value="sequential" ${ui.runMode === "sequential" ? "selected" : ""}>Sequential (chaining)</option><option value="parallel" ${ui.runMode === "parallel" ? "selected" : ""}>Parallel</option></select>
        <label style="font-size:11px"><input type="checkbox" id="runInTab" ${ui.inTab ? "checked" : ""}/> in tab</label>
        <button class="btn accent" id="runBtn" ${ui.running || !c.requests.length ? "disabled" : ""}>${ui.running ? "\u23F3 Running\u2026" : "\u25B6 Run collection"}</button>
        <div class="dropdown-wrap"><button class="btn" id="colExportBtn">Export \u25BE</button><div class="dropdown-menu hidden" id="colExportMenu"><button class="dropdown-item" data-fmt="postman">\u{1F4EE} Postman</button><button class="dropdown-item" data-fmt="insomnia">\u{1F6CC} Insomnia</button><button class="dropdown-item" data-fmt="json">\u{1F4C4} TDM JSON</button><button class="dropdown-item" data-fmt="curl">\u{1F4BB} cURL script</button><button class="dropdown-item" data-fmt="k6">\u26A1 k6 load test</button><button class="dropdown-item" data-fmt="playwright">\u{1F3AD} Playwright test</button></div></div>
        <button class="btn" id="colRename">\u270E</button><button class="btn danger" id="colDelete">\u{1F5D1}</button></div>
      ${ui.lastRun ? `<div class="ws-kpis"><div class="ws-kpi"><div class="k">Tests</div><div class="v">${total}</div></div><div class="ws-kpi"><div class="k">Passed</div><div class="v stat-good">${passed}</div></div><div class="ws-kpi"><div class="k">Failed</div><div class="v ${total - passed ? "stat-bad2" : ""}">${total - passed}</div></div><div class="ws-kpi"><div class="k">Duration</div><div class="v">${ui.lastRun.totalMs} ms</div></div><div class="ws-kpi"><div class="k">Pass rate</div><div class="v">${total ? Math.round(passed / total * 100) : 0}%</div></div></div>
        <div class="ws-inline" style="margin-bottom:8px"><span class="ws-note">Export results:</span><button class="btn" data-res="junit">JUnit XML</button><button class="btn" data-res="json">JSON</button><button class="btn" data-res="md">Markdown</button></div>` : '<p class="ws-note" style="margin-bottom:8px">Sequential runs extract variables from each response and pass them to the next request ({{name}}). Parallel runs are independent.</p>'}
      ${table([{ label: "#" }, { label: "Request" }, { label: "Status", num: true }, { label: "Time", num: true }, { label: "Result" }, { label: "Details" }], ui.results.map((x, i) => ({ id: x.request.id, cells: [i + 1, `<span class="method-badge ${escAttr(x.request.method)}">${escHtml(x.request.method)}</span> ${escHtml(x.request.name)}`, x.res.ok ? x.res.status : "\u2014", fmtMs(x.timeMs), `<span class="${x.passed ? "pass" : "fail"}">${x.passed ? "PASS" : "FAIL"}</span>`, x.res.ok ? escHtml(x.assertions.filter((a) => !a.passed).map((a) => `${L.describeAssertion(a)} (got ${a.actual})`).join("; ") || "all assertions passed") : `<span class="fail">${escHtml(x.res.error || "")}</span>`] })), { empty: c.requests.length ? "Run the collection to see results" : "Add requests first" })}
      ${Object.keys(ui.runtimeVars).length ? `<div class="ws-note" style="margin-top:8px">Runtime variables: ${Object.entries(ui.runtimeVars).map(([k, v]) => `<code>${escHtml(k)}=${escHtml(T.maybeMask(String(v)).slice(0, 30))}</code>`).join(" ")}</div>` : ""}
    </div>`;
      right.querySelector("#runMode").onchange = (e) => {
        ui.runMode = e.target.value;
      };
      right.querySelector("#runInTab").onchange = (e) => {
        ui.inTab = e.target.checked;
      };
      right.querySelector("#runBtn").onclick = () => runCollection(c, ui.runMode);
      const menu = right.querySelector("#colExportMenu");
      right.querySelector("#colExportBtn").onclick = (e) => {
        e.stopPropagation();
        menu.classList.toggle("hidden");
      };
      document.addEventListener("click", () => menu.classList.add("hidden"), { once: true });
      menu.querySelectorAll("[data-fmt]").forEach((b) => b.onclick = () => {
        if (b.dataset.fmt === "playwright") download(`${c.name}.spec.ts`, buildPlaywrightTest(c), "text/plain");
        else exportCollection(c, b.dataset.fmt);
      });
      right.querySelector("#colRename").onclick = async () => {
        const n = prompt("Rename collection:", c.name);
        if (n) {
          c.name = n;
          await save();
          render(hostEl);
        }
      };
      right.querySelector("#colDelete").onclick = async () => {
        if (!await confirmBox(`Delete collection \u201C${c.name}\u201D and its ${c.requests.length} requests?`)) return;
        collections = collections.filter((x) => x !== c);
        ui.colId = collections[0]?.id || null;
        await save();
        render(hostEl);
      };
      right.querySelectorAll("[data-res]").forEach((b) => b.onclick = () => {
        const f = b.dataset.res;
        const stamp = Date.now();
        if (f === "junit") download(`tdm-tests-${stamp}.xml`, L.toJUnit(resultsForExport(), c.name), "application/xml");
        else if (f === "json") download(`tdm-tests-${stamp}.json`, JSON.stringify({ run: ui.lastRun, results: resultsForExport() }, null, 2), "application/json");
        else download(`tdm-tests-${stamp}.md`, `# Test report \u2014 ${c.name}

${total} tests \xB7 ${passed} passed \xB7 ${total - passed} failed \xB7 ${ui.lastRun.totalMs} ms

| # | Request | Status | Time | Result | Details |
|---|---|---|---|---|---|
${ui.results.map((x, i) => `| ${i + 1} | ${x.request.method} ${x.request.name} | ${x.res.ok ? x.res.status : "\u2014"} | ${x.timeMs} ms | ${x.passed ? "PASS" : "FAIL"} | ${(x.res.ok ? x.assertions.filter((a) => !a.passed).map((a) => L.describeAssertion(a)).join("; ") : x.res.error || "").replace(/\|/g, "\\|")} |`).join("\n")}
`, "text/markdown");
      });
      right.querySelectorAll("tr[data-id]").forEach((tr) => tr.onclick = () => {
        ui.reqId = tr.dataset.id;
        ui.lastResult = ui.results.find((x) => x.request.id === ui.reqId) || null;
        render(hostEl);
      });
    }
    function renderMocks(body) {
      const hits = {};
      const lastHit = {};
      state.all.forEach((r) => {
        if (r.mocked && r.mockId != null) {
          const k = String(r.mockId);
          hits[k] = (hits[k] || 0) + 1;
          lastHit[k] = Math.max(lastHit[k] || 0, r.timestamp || 0);
        }
      });
      const mocks = (state.mocks || []).filter((m) => !ui.mockFilter || (m.pattern || "").toLowerCase().includes(ui.mockFilter.toLowerCase()));
      const totalMocked = state.all.filter((r) => r.mocked).length;
      body.innerHTML = `<div class="ws-kpis"><div class="ws-kpi"><div class="k">Rules</div><div class="v">${state.mocks.length}</div></div><div class="ws-kpi"><div class="k">Active</div><div class="v stat-good">${state.mocks.filter((m) => m.enabled).length}</div></div><div class="ws-kpi"><div class="k">Mocked responses</div><div class="v">${totalMocked}</div></div><div class="ws-kpi"><div class="k">Mock share</div><div class="v">${state.all.filter(L.isApi).length ? Math.round(totalMocked / state.all.filter(L.isApi).length * 100) : 0}%</div></div></div>
      <div class="ws-toolbar"><button class="btn accent" id="mkOpen">+ New rule</button><button class="btn" id="mkFromSel">\u{1F4E6} Fixtures from selected (${T.selectedRequests().filter(L.isApi).length})</button><button class="btn" id="mkExport">\u2B07 Export rules</button><button class="btn" id="mkImport">\u2B06 Import rules</button><input type="file" id="mkFile" accept=".json" hidden/><button class="btn" id="mkOffline" title="Add a catch-all rule that fails every API request">\u26D4 Simulate offline</button><input class="field-input" id="mkFilter" placeholder="filter pattern\u2026" value="${escAttr(ui.mockFilter)}" style="width:160px;margin-left:auto"/></div>
      ${table([{ label: "On" }, { label: "Method" }, { label: "Pattern", mono: true }, { label: "Mode" }, { label: "Response" }, { label: "Conditions" }, { label: "Hits", num: true }, { label: "Last hit" }, { label: "" }], mocks.map((m) => ({ cells: [`<input type="checkbox" data-toggle="${m.id}" ${m.enabled ? "checked" : ""}/>`, escHtml(m.method || "ALL"), `${escHtml(m.pattern)} <span class="ws-note">(${escHtml(m.matchType || "contains")})</span>`, m.mode === "error" ? "\u26D4 network error" : m.mode === "timeout" ? "\u23F3 timeout" : Array.isArray(m.sequence) && m.sequence.length ? `\u21BB sequence \xD7${m.sequence.length}` : "response", `${m.status} ${escHtml(m.statusText || "")}${m.delayMs ? ` \xB7 ${m.delayMs} ms` : ""}`, escHtml([m.headerMatch ? "hdr " + m.headerMatch : "", m.bodyContains ? "body \u220B " + m.bodyContains : ""].filter(Boolean).join(" \xB7 ") || "\u2014"), hits[String(m.id)] || 0, lastHit[String(m.id)] ? new Date(lastHit[String(m.id)]).toLocaleTimeString() : "\u2014", `<button class="btn" data-dup="${m.id}" title="Duplicate">\u29C9</button> <button class="btn danger" data-del="${m.id}">\xD7</button>`] })), { empty: "No mock rules. Create one, or select captured requests and click \u201CFixtures from selected\u201D." })}
      <p class="ws-note" style="margin-top:8px">Fixtures replay the captured response for the exact URL. Sequences return step N on the N-th call (then loop). Conditional rules only match when the request header / body predicate holds. Mode \u201Cnetwork failure\u201D rejects like an offline browser; \u201Ctimeout\u201D waits \u22655 s and then fails.</p>`;
      body.querySelector("#mkOpen").onclick = () => T.openMocksModal();
      body.querySelector("#mkFromSel").onclick = () => {
        const sel = T.selectedRequests().filter(L.isApi);
        if (!sel.length) return showToast("Select captured requests in Network Explorer first");
        sel.forEach((r) => T.mockFromRequest(r));
        setTimeout(() => {
          state.seq = 0;
          T.refresh().then(() => render(hostEl));
        }, 400);
      };
      body.querySelector("#mkExport").onclick = () => download(`tdm-mocks-${Date.now()}.json`, JSON.stringify({ exportedAt: (/* @__PURE__ */ new Date()).toISOString(), mocks: state.mocks }, null, 2), "application/json");
      body.querySelector("#mkImport").onclick = () => body.querySelector("#mkFile").click();
      body.querySelector("#mkFile").onchange = (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const rd = new FileReader();
        rd.onload = async () => {
          try {
            const j = JSON.parse(rd.result);
            const list = Array.isArray(j) ? j : j.mocks || [];
            for (const m of list) {
              const { id: _id, ...rest } = m;
              await send({ action: "addMock", tabId: state.tabId, mock: rest });
            }
            showToast(`Imported ${list.length} rule(s)`);
            state.seq = 0;
            await T.refresh();
            render(hostEl);
          } catch (_err) {
            showToast("Invalid rules file");
          }
        };
        rd.readAsText(f);
        e.target.value = "";
      };
      body.querySelector("#mkOffline").onclick = async () => {
        await send({ action: "addMock", tabId: state.tabId, mock: { method: "ALL", matchType: "regex", pattern: "^https?://", status: 0, statusText: "Offline", delayMs: 0, headers: null, body: "", mode: "error", headerMatch: "", bodyContains: "", sequence: null } });
        showToast("Offline simulation rule added \u2014 disable it to go back online");
        state.seq = 0;
        await T.refresh();
        render(hostEl);
      };
      body.querySelector("#mkFilter").oninput = (e) => {
        ui.mockFilter = e.target.value;
        const v = e.target.value;
        render(hostEl);
        hostEl.querySelector("#mkFilter")?.focus();
        const inp = hostEl.querySelector("#mkFilter");
        if (inp) inp.setSelectionRange(v.length, v.length);
      };
      body.querySelectorAll("[data-toggle]").forEach((cb) => cb.onchange = async () => {
        await send({ action: "toggleMock", id: Number(cb.dataset.toggle), tabId: state.tabId });
        state.seq = 0;
        await T.refresh();
        T.updateMocksChip();
        render(hostEl);
      });
      body.querySelectorAll("[data-del]").forEach((b) => b.onclick = async () => {
        await send({ action: "removeMock", id: Number(b.dataset.del), tabId: state.tabId });
        state.seq = 0;
        await T.refresh();
        T.updateMocksChip();
        render(hostEl);
      });
      body.querySelectorAll("[data-dup]").forEach((b) => b.onclick = async () => {
        const m = state.mocks.find((x) => String(x.id) === b.dataset.dup);
        if (!m) return;
        const { id: _id, ...rest } = m;
        await send({ action: "addMock", tabId: state.tabId, mock: rest });
        state.seq = 0;
        await T.refresh();
        render(hostEl);
      });
    }
    function renderContract(body) {
      const spec = state.openapiSpec;
      let results = [];
      if (spec) results = state.all.filter(L.isApi).map((r) => ({ r, v: L.contractValidate(spec, r) }));
      const matched = results.filter((x) => x.v.matched);
      const violations = matched.filter((x) => x.v.errors.length);
      body.innerHTML = `<div class="two-col" style="margin-bottom:12px"><div class="ws-card"><h3>OpenAPI specification</h3>${spec ? `<div class="ws-note">Loaded: <b>${escHtml(spec.info?.title || "untitled")}</b> ${escHtml(spec.info?.version || "")} \xB7 ${Object.keys(spec.paths || {}).length} paths \xB7 servers: ${escHtml((spec.servers || []).map((s) => s.url).join(", ") || "\u2014")}</div><div class="ws-inline" style="margin-top:8px"><button class="btn" id="ctReplace">Replace spec</button><button class="btn" id="ctCollection">+ Collection from spec</button><button class="btn danger" id="ctClear">Remove</button></div>` : '<p class="ws-note">Paste or upload an OpenAPI 3.x / Swagger 2 JSON document. Captured responses are validated against the documented response schema for their path, method and status.</p>'}
      <div id="ctInput" ${spec ? "hidden" : ""} style="margin-top:8px"><textarea class="field-textarea mono" id="ctText" rows="6" placeholder='{"openapi":"3.0.0","paths":{...}}'></textarea><div class="ws-inline" style="margin-top:6px"><button class="btn" id="ctFileBtn">\u{1F4C2} File\u2026</button><input type="file" id="ctFile" accept=".json" hidden/><button class="btn accent" id="ctLoad">Load spec</button></div></div></div>
      <div class="ws-card"><h3>Coverage</h3>${spec ? `<div class="ws-kpis"><div class="ws-kpi"><div class="k">Captured API calls</div><div class="v">${results.length}</div></div><div class="ws-kpi"><div class="k">Matched to spec</div><div class="v">${matched.length}</div></div><div class="ws-kpi"><div class="k">Undocumented</div><div class="v ${results.length - matched.length ? "stat-warn" : ""}">${results.length - matched.length}</div></div><div class="ws-kpi"><div class="k">Schema violations</div><div class="v ${violations.length ? "stat-bad2" : "stat-good"}">${violations.length}</div></div></div><div class="ws-note">Documented operations exercised: ${(() => {
        const ops = /* @__PURE__ */ new Set();
        for (const [p, item] of Object.entries(spec.paths || {})) for (const m of Object.keys(item)) if (["get", "post", "put", "patch", "delete"].includes(m)) ops.add(m.toUpperCase() + " " + p);
        const hit = new Set(matched.map((x) => x.r.method + " " + x.v.template));
        return `${[...ops].filter((o) => hit.has(o)).length} / ${ops.size}`;
      })()}</div>` : '<div class="ws-empty">Load a spec to see coverage</div>'}</div></div>
      ${spec ? table([{ label: "Method" }, { label: "URL", mono: true }, { label: "Status", num: true }, { label: "Spec path", mono: true }, { label: "Result" }], results.map((x) => ({ id: x.r.id, cells: [escHtml(x.r.method), escHtml(T.shortUrl(x.r.url, 70)), x.r.statusCode ?? "\u2026", escHtml(x.v.template || "\u2014"), x.v.matched ? x.v.errors.length ? `<span class="fail">${x.v.errors.length} violation${x.v.errors.length > 1 ? "s" : ""}</span> <span class="ws-note">${escHtml(x.v.errors.slice(0, 2).map((e) => `${e.path}: ${e.message}`).join("; "))}</span>` : `<span class="pass">\u2713 valid</span>${x.v.note ? ` <span class="ws-note">${escHtml(x.v.note)}</span>` : ""}` : `<span class="stat-warn">undocumented</span>`] })), { empty: "No API traffic captured yet" }) : ""}`;
      const loadSpec = (text) => {
        try {
          const j = JSON.parse(text);
          if (!j.paths) throw new Error('No "paths" object');
          T.setOpenApiSpec(j);
          showToast("Spec loaded");
          render(hostEl);
        } catch (err) {
          showToast("Invalid OpenAPI JSON: " + err.message);
        }
      };
      body.querySelector("#ctLoad")?.addEventListener("click", () => loadSpec(body.querySelector("#ctText").value));
      body.querySelector("#ctFileBtn")?.addEventListener("click", () => body.querySelector("#ctFile").click());
      body.querySelector("#ctFile")?.addEventListener("change", (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const rd = new FileReader();
        rd.onload = () => loadSpec(rd.result);
        rd.readAsText(f);
      });
      body.querySelector("#ctReplace")?.addEventListener("click", () => {
        body.querySelector("#ctInput").hidden = false;
      });
      body.querySelector("#ctClear")?.addEventListener("click", () => {
        T.setOpenApiSpec(null);
        render(hostEl);
      });
      body.querySelector("#ctCollection")?.addEventListener("click", async () => {
        try {
          await importText(JSON.stringify(spec), false);
          ui.tab = "collections";
          render(hostEl);
        } catch (err) {
          showToast(err.message);
        }
      });
      body.querySelectorAll("tr[data-id]").forEach((tr) => tr.onclick = () => {
        WS.switchModule("network");
        T.selectRequest(tr.dataset.id);
        state.tab = "security";
        T.renderDetail();
      });
    }
    WS.registerModule("api", {
      async render(el) {
        await load();
        render(el);
      },
      onRefresh(el) {
        if (ui.tab === "mocks" || ui.tab === "contract") render(el);
      }
    });
    WS.registerCommand({ id: "api-import", label: "Import requests (cURL / Postman / OpenAPI / Insomnia)", icon: "\u2B06", group: "API", run: () => {
      WS.switchModule("api");
      setTimeout(openImportDialog, 100);
    } });
    WS.registerCommand({ id: "api-add", label: "Add selected requests to a collection", icon: "\u2795", group: "API", run: () => addToCollection(T.selectedRequests()) });
    WS.registerCommand({ id: "api-run", label: "Run current collection", icon: "\u25B6", group: "API", run: async () => {
      await load();
      WS.switchModule("api");
      setTimeout(() => runCollection(col(), ui.runMode), 150);
    } });
    WS.registerCommand({ id: "mock-offline", label: "Simulate offline (fail all API requests)", icon: "\u26D4", group: "API", run: () => {
      WS.switchModule("api");
      ui.tab = "mocks";
      setTimeout(() => hostEl?.querySelector("#mkOffline")?.click(), 150);
    } });
  })();
})();
