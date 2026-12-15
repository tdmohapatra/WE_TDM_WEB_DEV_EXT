(() => {
  // src/ws-automation.js
  (function() {
    "use strict";
    const T = window.TDM;
    const L = window.TDMLib;
    const WS = window.TDMWS;
    if (!T || !L || !WS) return;
    const { state, escHtml, escAttr, showToast, on } = T;
    const { table, download, fmtMs, storageGet, storageSet, send } = WS;
    const au = {
      tab: "tabs",
      host: null,
      targetTabId: null,
      tabs: [],
      picked: null,
      summary: null,
      a11y: null,
      recording: false,
      steps: [],
      recordings: [],
      playResults: null,
      playing: false,
      shot: null,
      shots: [],
      extractKind: "links",
      extracted: null,
      extractFmt: "table",
      selectorQuery: "",
      selResult: null
    };
    const target = () => au.targetTabId || state.tabId;
    const tabCmd = (command, payload) => send({ action: "tabCommand", tabId: target(), command, payload });
    const analyze = (kind) => send({ action: "analyzePage", tabId: target(), kind });
    const targetTab = () => au.tabs.find((t) => t.id === target());
    const hostOf = (u) => {
      try {
        return new URL(u).host;
      } catch (_) {
        return u || "";
      }
    };
    async function refreshTabs() {
      const r = await send({ action: "listTabs" });
      au.tabs = r?.ok ? r.tabs : [];
      if (!au.targetTabId || !au.tabs.some((t) => t.id === au.targetTabId)) au.targetTabId = au.tabs.some((t) => t.id === state.tabId) ? state.tabId : au.tabs[0]?.id || null;
    }
    on("pageEvent", (msg) => {
      if (msg.tabId !== target()) return;
      if (msg.event === "picked") {
        if (applyPicked(msg.payload)) return;
        au.picked = msg.payload;
        au.tab = "dom";
        if (WS.activeModule() === "automation") render(au.host);
        else WS.switchModule("automation");
      }
      if (msg.event === "pickCancelled") {
        au.pickFor = null;
        showToast("Picker cancelled");
      }
      if (msg.event === "recordStep") {
        if (!au.recording) return;
        const p = msg.payload;
        if (p.type === "dblclick") {
          for (let k = 0; k < 2; k++) {
            const last = au.steps[au.steps.length - 1];
            if (last && last.type === "click" && last.selector === p.selector && p.ts - (last.ts || 0) < 900) au.steps.pop();
          }
        }
        if (p.type === "navigate" && p.implicit) {
          const last = au.steps[au.steps.length - 1];
          if (last && last.type === "navigate" && last.url === p.url && p.ts - (last.ts || 0) < 1500) return;
        }
        au.steps.push({ enabled: true, ...p });
        au.steps.sort((a, b) => (a.ts || 0) - (b.ts || 0));
        emitAuState();
        if (WS.activeModule() === "automation" && au.tab === "recorder" && au.host) renderRecorder(au.host.querySelector("#auBody"));
      }
    });
    function getAuState() {
      return {
        recording: !!au.recording,
        playing: !!au.playing,
        stepsCount: au.steps.length,
        savedCount: au.recordings.length,
        tabId: target(),
        targetHost: hostOf(targetTab()?.url),
        playSummary: au.playSummary || null
      };
    }
    function emitAuState() {
      if (T.emit) T.emit("automationState", getAuState());
    }
    async function startRecording() {
      await refreshTabs();
      au.steps = [];
      au.playResults = null;
      au.validation = null;
      au.playSummary = null;
      au.editIdx = null;
      au.recording = true;
      emitAuState();
      const r = await tabCmd("recorderStart", { scroll: !!au.play.recordScroll });
      if (!r?.ok) {
        au.recording = false;
        emitAuState();
        showToast(r?.error || "Could not start recorder");
        return false;
      }
      send({ action: "focusTab", tabId: target() });
      if (WS.activeModule() === "automation" && au.host) render(au.host);
      return true;
    }
    async function stopRecording() {
      await tabCmd("recorderStop");
      au.recording = false;
      emitAuState();
      if (WS.activeModule() === "automation" && au.host) render(au.host);
      return true;
    }
    async function replayRecording() {
      if (!au.steps.length) {
        showToast("No recorded steps to replay");
        return null;
      }
      await refreshTabs();
      au.playing = true;
      au.playResults = [];
      au.validation = null;
      au.playSummary = null;
      au.editIdx = null;
      au.curIdx = null;
      emitAuState();
      if (WS.activeModule() === "automation" && au.tab === "recorder" && au.host) renderRecorder(au.host.querySelector("#auBody"));
      const enabled = au.steps.map((s, idx) => ({ ...s, idx })).filter((s) => s.enabled !== false);
      const r = await send({ action: "playRecording", tabId: target(), steps: enabled, options: { stopOnFailure: au.play.stopOnFailure, timeoutMs: au.play.timeoutMs, typing: au.play.typing, highlight: au.play.highlight, screenshotOnFail: au.play.screenshotOnFail, vars: parseVars() } });
      au.playing = false;
      au.curIdx = null;
      if (!r?.ok) {
        emitAuState();
        showToast(r?.error || "Playback failed");
        if (WS.activeModule() === "automation" && au.tab === "recorder" && au.host) renderRecorder(au.host.querySelector("#auBody"));
        return null;
      }
      au.playResults = r.results.map((x) => ({ ...x, idx: x.idx ?? x.i }));
      au.playSummary = { passed: r.passed, failed: r.failed, total: r.total, totalMs: r.totalMs, cancelled: r.cancelled };
      emitAuState();
      showToast(r.cancelled ? "Playback stopped" : r.failed ? `${r.failed} step${r.failed > 1 ? "s" : ""} failed` : `All ${r.passed} steps passed in ${fmtMs(r.totalMs)}`);
      if (WS.activeModule() === "automation" && au.tab === "recorder" && au.host) renderRecorder(au.host.querySelector("#auBody"));
      return au.playSummary;
    }
    async function stopPlayback() {
      await send({ action: "stopPlayback", tabId: target() });
      au.playing = false;
      emitAuState();
    }
    async function saveRecording(customName) {
      if (!au.steps.length) {
        showToast("No recorded steps to save");
        return null;
      }
      const name = customName || prompt("Recording name:", `Flow ${au.recordings.length + 1}`);
      if (!name) return null;
      au.recordings.unshift({ name, created: Date.now(), url: targetTab()?.url, steps: au.steps });
      await storageSet({ __recordings: au.recordings.slice(0, 30) });
      emitAuState();
      showToast(`Saved "${name}" (${au.steps.length} steps)`);
      if (WS.activeModule() === "automation" && au.tab === "recorder" && au.host) renderRecorder(au.host.querySelector("#auBody"));
      return name;
    }
    function sendFlowToAi() {
      if (!au.steps.length) {
        showToast("No recorded steps yet");
        return;
      }
      const resFor2 = (i) => au.playResults?.find((r) => r.idx === i);
      const stepsSummary = au.steps.slice(0, 40).map((s, idx) => `${idx + 1}. [${s.type}] ${s.selector || s.url || ""} ${s.value ? `value=${JSON.stringify(s.value)}` : ""}${resFor2(idx) ? ` -> ${resFor2(idx).ok ? "OK" : "FAILED: " + (resFor2(idx).error || "")}` : ""}`).join("\n");
      sendPromptToAi(`Review these recorded browser automation steps on ${targetTab()?.url || "the page"}. Suggest stronger selectors, missing assertions, or fixes for any failed steps:

${stepsSummary}`);
    }
    async function render(el) {
      au.host = el;
      await refreshTabs();
      const tt = targetTab();
      el.innerHTML = `<div class="ws">
      <div class="ws-head"><div><h1>Automation Studio</h1><p>Inspect, record, replay, capture and extract \u2014 on any open tab.</p></div>
        <div class="ws-actions" style="align-items:center"><label class="ws-note">Target tab</label>
          <select class="filter" id="auTab" style="max-width:320px" title="Which browser tab the tools act on">${au.tabs.length ? au.tabs.map((t) => `<option value="${t.id}" ${t.id === target() ? "selected" : ""}>${t.id === state.tabId ? "\u25CF " : ""}${escHtml((t.title || t.url).slice(0, 60))} \u2014 ${escHtml(hostOf(t.url))}</option>`).join("") : '<option value="">(no http tabs open)</option>'}</select>
          <button class="btn" id="auTabsRefresh" title="Refresh tab list">\u21BB</button><button class="btn" id="auFocus" title="Bring the target tab to the front">\u2934 Focus</button><button class="btn" id="auInspect" title="Switch the Network Explorer to this tab">\u{1F310} Inspect</button></div></div>
      ${tt ? "" : '<div class="error-banner" style="margin-bottom:10px">No http(s) tab available \u2014 open a web page first.</div>'}
      <div class="ws-tabs">${[["tabs", `\u{1F5C2} Tabs (${au.tabs.length})`], ["dom", "\u{1F50D} DOM & a11y"], ["recorder", `\u23FA Recorder${au.recording ? ' <span class="rec-dot"></span>' : ""}`], ["screenshot", "\u{1F4F8} Screenshots"], ["extract", "\u{1F4E4} Extract"]].map(([id, l]) => `<button class="ws-tab ${au.tab === id ? "active" : ""}" data-tab="${id}">${l}</button>`).join("")}</div>
      <div id="auBody"></div></div>`;
      el.querySelector("#auTab").onchange = (e) => {
        au.targetTabId = Number(e.target.value) || null;
        au.picked = null;
        au.summary = null;
        au.a11y = null;
        au.extracted = null;
        au.selResult = null;
        render(el);
      };
      el.querySelector("#auTabsRefresh").onclick = () => render(el);
      el.querySelector("#auFocus").onclick = () => send({ action: "focusTab", tabId: target() });
      el.querySelector("#auInspect").onclick = () => {
        if (!target()) return;
        const u = new URL(location.href);
        u.searchParams.set("tabId", String(target()));
        u.searchParams.set("module", "network");
        location.href = u.toString();
      };
      el.querySelectorAll(".ws-tab").forEach((b) => b.onclick = () => {
        au.tab = b.dataset.tab;
        render(el);
      });
      const body = el.querySelector("#auBody");
      if (!tt && au.tab !== "tabs") {
        body.innerHTML = '<div class="ws-card"><div class="ws-empty">Select a target tab first.</div></div>';
        return;
      }
      ({ tabs: renderTabs, dom: renderDom, recorder: renderRecorder, screenshot: renderShots, extract: renderExtract })[au.tab](body);
    }
    function renderTabs(body) {
      const byWin = {};
      au.tabs.forEach((t) => {
        (byWin[t.windowId] = byWin[t.windowId] || []).push(t);
      });
      body.innerHTML = `<div class="ws-kpis"><div class="ws-kpi"><div class="k">Open http tabs</div><div class="v">${au.tabs.length}</div></div><div class="ws-kpi"><div class="k">Windows</div><div class="v">${Object.keys(byWin).length}</div></div><div class="ws-kpi"><div class="k">Tabs with captures</div><div class="v">${au.tabs.filter((t) => t.captured).length}</div></div><div class="ws-kpi"><div class="k">Captured records</div><div class="v">${au.tabs.reduce((a, t) => a + (t.captured || 0), 0)}</div></div></div>
      ${table([{ label: "" }, { label: "Title" }, { label: "URL", mono: true }, { label: "Window" }, { label: "Captured", num: true }, { label: "Actions" }], au.tabs.map((t) => ({ cells: [t.id === target() ? "\u{1F3AF}" : t.id === state.tabId ? "\u25CF" : "", `<strong>${escHtml((t.title || "(untitled)").slice(0, 70))}</strong>${t.active ? ' <span class="nav-badge">active</span>' : ""}`, `<span title="${escAttr(t.url)}">${escHtml(t.url.length > 80 ? t.url.slice(0, 77) + "\u2026" : t.url)}</span>`, t.windowId, t.captured || 0, `<button class="btn" data-target="${t.id}">\u{1F3AF} Target</button> <button class="btn" data-focus="${t.id}">\u2934</button> <button class="btn" data-shot="${t.id}" title="Screenshot">\u{1F4F8}</button> <button class="btn" data-text="${t.id}" title="Grab visible text">\u{1F4DD}</button> <button class="btn" data-inspect="${t.id}" title="Open in Network Explorer">\u{1F310}</button>`] })), { empty: "No http(s) tabs open" })}
      <div id="tabsOut" style="margin-top:10px"></div>`;
      body.querySelectorAll("[data-target]").forEach((b) => b.onclick = () => {
        au.targetTabId = Number(b.dataset.target);
        au.picked = null;
        au.summary = null;
        au.a11y = null;
        render(au.host);
      });
      body.querySelectorAll("[data-focus]").forEach((b) => b.onclick = () => send({ action: "focusTab", tabId: Number(b.dataset.focus) }));
      body.querySelectorAll("[data-inspect]").forEach((b) => b.onclick = () => {
        const u = new URL(location.href);
        u.searchParams.set("tabId", b.dataset.inspect);
        u.searchParams.set("module", "network");
        location.href = u.toString();
      });
      body.querySelectorAll("[data-shot]").forEach((b) => b.onclick = async () => {
        const r = await send({ action: "captureScreenshot", tabId: Number(b.dataset.shot) });
        if (!r?.ok) return showToast(r?.error || "Capture failed");
        pushShot({ ...r, at: Date.now(), kind: "visible" });
        au.tab = "screenshot";
        render(au.host);
      });
      body.querySelectorAll("[data-text]").forEach((b) => b.onclick = async () => {
        const r = await send({ action: "analyzePage", tabId: Number(b.dataset.text), kind: "text" });
        const out = body.querySelector("#tabsOut");
        out.innerHTML = r?.ok ? `<div class="ws-card"><h3>Visible text (${(r.result || "").length.toLocaleString()} chars) <button class="btn" id="tabsTextCopy" style="float:right">Copy</button></h3><div class="ws-pre" style="max-height:300px">${escHtml((r.result || "").slice(0, 2e4))}</div></div>` : `<div class="error-banner">${escHtml(r?.error || "Failed")}</div>`;
        out.querySelector("#tabsTextCopy")?.addEventListener("click", () => navigator.clipboard.writeText(r.result || "").then(() => showToast("Copied")));
      });
    }
    async function renderDom(body) {
      const p = au.picked;
      body.innerHTML = `<div class="ws-toolbar"><button class="btn accent" id="auPick">\u{1F3AF} Pick element</button><button class="btn" id="auSummary">\u{1F4CB} Page summary</button><button class="btn" id="auA11y">\u267F Accessibility scan</button>
      <div class="ws-inline" style="margin-left:auto"><input class="field-input mono" id="auSel" placeholder="CSS selector, e.g. form button[type=submit]" value="${escAttr(au.selectorQuery)}" style="width:280px"/><button class="btn" id="auSelRun">Query</button><button class="btn" id="auSelFlash">Flash</button></div></div>
      <div id="auSelResult">${au.selResult ? selResultHtml(au.selResult) : ""}</div>
      <div id="auPickedBox">${p ? pickedHtml(p) : '<div class="ws-card"><div class="ws-empty">Click <b>Pick element</b>, then hover the target tab and click any element (Esc cancels). You get a unique selector, XPath, box model, computed styles, contrast ratio and accessibility hints.</div></div>'}</div>
      <div id="auA11yBox" style="margin-top:10px">${au.a11y ? a11yHtml(au.a11y) : ""}</div>
      <div id="auSummaryBox" style="margin-top:10px">${au.summary ? summaryHtml(au.summary) : ""}</div>`;
      body.querySelector("#auPick").onclick = async () => {
        const r = await tabCmd("pickerStart");
        if (!r?.ok) return showToast(r?.error || "Could not start picker");
        send({ action: "focusTab", tabId: target() });
        showToast("Click an element in the target tab (Esc cancels)");
      };
      body.querySelector("#auSummary").onclick = async () => {
        const box = body.querySelector("#auSummaryBox");
        box.innerHTML = '<div class="ws-empty">Analysing page\u2026</div>';
        const r = await analyze("summary");
        if (!r?.ok || !r.result) {
          box.innerHTML = `<div class="error-banner">${escHtml(r?.error || "Could not analyse the page")}</div>`;
          return;
        }
        au.summary = r.result;
        box.innerHTML = summaryHtml(au.summary);
      };
      body.querySelector("#auA11y").onclick = async () => {
        const box = body.querySelector("#auA11yBox");
        box.innerHTML = '<div class="ws-empty">Scanning\u2026</div>';
        const r = await analyze("a11y");
        if (!r?.ok || !r.result) {
          box.innerHTML = `<div class="error-banner">${escHtml(r?.error || "Scan failed")}</div>`;
          return;
        }
        au.a11y = r.result;
        box.innerHTML = a11yHtml(au.a11y);
        bindA11y(box);
      };
      const runSel = async () => {
        const sel = body.querySelector("#auSel").value.trim();
        au.selectorQuery = sel;
        if (!sel) return;
        const r = await tabCmd("querySelector", { selector: sel });
        au.selResult = r?.ok && r.result?.ok ? r.result : { ok: false, error: r?.result?.error || r?.error || "Query failed" };
        const box = body.querySelector("#auSelResult");
        box.innerHTML = selResultHtml(au.selResult);
        bindSelResult(box);
      };
      body.querySelector("#auSelRun").onclick = runSel;
      body.querySelector("#auSel").onkeydown = (e) => {
        if (e.key === "Enter") runSel();
      };
      body.querySelector("#auSelFlash").onclick = () => tabCmd("flashSelector", { selector: body.querySelector("#auSel").value.trim() });
      bindSelResult(body.querySelector("#auSelResult"));
      bindPicked(body.querySelector("#auPickedBox"));
      bindA11y(body.querySelector("#auA11yBox"));
    }
    function selResultHtml(r) {
      if (!r.ok) return `<div class="error-banner">${escHtml(r.error)}</div>`;
      return `<div class="ws-note" style="margin:6px 0">${r.count} match${r.count === 1 ? "" : "es"}${r.count > r.items.length ? ` (showing ${r.items.length})` : ""}</div>` + table([{ label: "Element", mono: true }, { label: "Text" }, { label: "Size" }, { label: "Visible" }, { label: "" }], r.items.map((it, i) => ({ cells: [escHtml(it.selector), escHtml((it.text || "").slice(0, 70)), `${it.rect.w}\xD7${it.rect.h}`, it.visible ? "\u2713" : "\u2014", `<button class="btn" data-flash="${escAttr(it.selector)}">flash</button> <button class="btn" data-pick="${i}">inspect</button>`] })));
    }
    function bindSelResult(box) {
      box?.querySelectorAll("[data-flash]").forEach((b) => b.onclick = () => tabCmd("flashSelector", { selector: b.dataset.flash }));
      box?.querySelectorAll("[data-pick]").forEach((b) => b.onclick = () => {
        au.picked = au.selResult.items[Number(b.dataset.pick)];
        renderDom(au.host.querySelector("#auBody"));
      });
    }
    function boxModelHtml(b) {
      if (!b) return "";
      const cell = (label, vals, cls, inner) => `<div class="bm ${cls}"><span class="bm-label">${label}</span><span class="bm-t">${vals[0]}</span><span class="bm-r">${vals[1]}</span><span class="bm-b">${vals[2]}</span><span class="bm-l">${vals[3]}</span>${inner}</div>`;
      return cell("margin", b.margin, "bm-margin", cell("border", b.border, "bm-border", cell("padding", b.padding, "bm-padding", `<div class="bm bm-content">${b.content[0]} \xD7 ${b.content[1]}</div>`)));
    }
    function pickedHtml(p) {
      const contrastCls = p.contrast == null ? "" : p.contrast >= 4.5 ? "pass" : p.contrast >= 3 ? "stat-warn" : "fail";
      return `<div class="two-col"><div class="ws-card"><h3>Picked element</h3>
      <div class="ws-note" style="margin-bottom:6px">${escHtml((p.ancestors || []).join(" \u203A "))}${p.ancestors?.length ? " \u203A " : ""}<b>${escHtml(p.tag)}${p.id ? "#" + escHtml(p.id) : ""}${p.classes.length ? "." + escHtml(p.classes.join(".")) : ""}</b></div>
      <div class="kv"><span class="k">Selector</span><span class="v mono">${escHtml(p.selector)} <button class="btn" data-copy="${escAttr(p.selector)}">copy</button></span><span class="k">XPath</span><span class="v mono">${escHtml(p.xpath)} <button class="btn" data-copy="${escAttr(p.xpath)}">copy</button></span><span class="k">Text</span><span class="v">${escHtml(p.text || "\u2014")}</span><span class="k">Position</span><span class="v">${p.rect.w}\xD7${p.rect.h} at (${p.rect.x}, ${p.rect.y}) \xB7 ${p.visible ? "visible" : "hidden"}${p.inViewport ? ", in viewport" : ""}</span><span class="k">Role / name</span><span class="v">${escHtml(p.role || "\u2014")} / ${escHtml(p.accessibleName || "\u2014")}</span><span class="k">Contrast</span><span class="v"><span class="${contrastCls}">${p.contrast != null ? p.contrast + ":1" : "n/a"}</span> ${p.contrast != null ? p.contrast >= 4.5 ? "(AA \u2713)" : p.contrast >= 3 ? "(large text only)" : "(fails AA)" : ""}</span><span class="k">Children</span><span class="v">${p.children}</span></div>
      <div class="ws-inline" style="margin-top:8px"><button class="btn" id="auFlashPicked">Flash</button><button class="btn" id="auPickStep">+ Click step</button><button class="btn" id="auPickAssert">+ Assert exists</button><button class="btn" id="auPickShot">\u{1F4F8} Capture element</button><button class="btn" data-copy="${escAttr(p.outerHTML)}">Copy HTML</button><button class="btn" id="auPickAi">\u{1F916} Ask AI</button></div></div>
      <div class="ws-card"><h3>Box model</h3>${boxModelHtml(p.box)}<h3 style="margin-top:10px">Attributes</h3>${T.kvBlock(p.attrs)}${Object.keys(p.dataset || {}).length ? `<h3 style="margin-top:10px">data-*</h3>${T.kvBlock(p.dataset)}` : ""}</div></div>
      <div class="two-col" style="margin-top:10px"><div class="ws-card"><h3>Computed styles</h3>${T.kvBlock(p.styles)}</div><div class="ws-card"><h3>outerHTML</h3><div class="ws-pre" style="max-height:260px">${escHtml(p.outerHTML)}</div></div></div>`;
    }
    function sendPromptToAi(prompt2) {
      const redact = state.settings?.aiRedactPII !== false;
      const finalPrompt = redact && L?.redactPII ? L.redactPII(String(prompt2 || "")) : String(prompt2 || "");
      WS.switchModule("agent");
      setTimeout(() => {
        const sh = document.getElementById("groq-chat-widget-host")?.shadowRoot;
        const inp = sh?.getElementById("gcbInput");
        if (inp) {
          inp.value = finalPrompt;
          inp.dispatchEvent(new Event("input", { bubbles: true }));
          sh.getElementById("gcbPanel")?.classList.add("open");
          sh.getElementById("gcbPanel")?.classList.remove("minimized");
          inp.focus();
        }
      }, 300);
    }
    function bindPicked(box) {
      const p = au.picked;
      if (!p || !box) return;
      box.querySelectorAll("[data-copy]").forEach((b) => b.onclick = () => navigator.clipboard.writeText(b.dataset.copy).then(() => showToast("Copied")).catch(() => {
      }));
      box.querySelector("#auFlashPicked")?.addEventListener("click", () => tabCmd("flashSelector", { selector: p.selector }));
      box.querySelector("#auPickStep")?.addEventListener("click", () => {
        au.steps.push({ enabled: true, type: "click", selector: p.selector, locators: p.locators, shadow: p.shadow, frameUrl: p.frameUrl, tag: p.tag, text: (p.text || "").slice(0, 80), label: p.text || p.tag, ts: Date.now(), url: targetTab()?.url });
        au.playResults = null;
        showToast("Click step added to recorder");
      });
      box.querySelector("#auPickAssert")?.addEventListener("click", () => {
        au.steps.push({ enabled: true, type: "assertSelector", selector: p.selector, label: "exists: " + (p.text || p.tag), ts: Date.now() });
        showToast("Assertion step added");
      });
      box.querySelector("#auPickShot")?.addEventListener("click", () => captureElement(p));
      box.querySelector("#auPickAi")?.addEventListener("click", () => sendPromptToAi(`Review this DOM element for semantics, accessibility and CSS issues, and suggest improvements:

${p.outerHTML.slice(0, 1500)}

Computed: ${JSON.stringify(p.styles)}
Contrast: ${p.contrast}`));
    }
    function a11yHtml(a) {
      const sev = { high: 0, medium: 0, low: 0 };
      a.issues.forEach((i) => sev[i.severity]++);
      const score = Math.max(0, 100 - sev.high * 8 - sev.medium * 4 - sev.low * 1);
      return `<div class="ws-card"><h3>Accessibility scan</h3><div class="ws-inline" style="margin-bottom:8px">${WS.gauge(score, `${a.issues.length} issue${a.issues.length === 1 ? "" : "s"}`)}<div class="ws-note" style="margin-left:14px">Checked ${a.checked.images} images \xB7 ${a.checked.controls} form controls \xB7 ${a.checked.buttons} buttons \xB7 ${a.checked.links} links \xB7 ${a.checked.headings} headings \xB7 landmarks: ${escHtml(a.checked.landmarks.join(", ") || "none")}</div><button class="btn accent" id="a11yAi" style="margin-left:auto">\u2728 Ask AI</button><button class="btn" id="a11yExport">\u2B07 JSON</button></div>
      ${table([{ label: "Severity" }, { label: "Rule" }, { label: "Issue" }, { label: "Element", mono: true }, { label: "" }], a.issues.map((i) => ({ cells: [`<span class="sev sev-${i.severity}">${i.severity}</span>`, escHtml(i.rule), `${escHtml(i.msg)}${i.detail ? `<div class="sec-detail">${escHtml(String(i.detail).slice(0, 120))}</div>` : ""}`, escHtml(i.selector), `<button class="btn" data-flash="${escAttr(i.selector)}">flash</button>`] })), { empty: "\u2713 No issues found by the automated rules (manual testing is still required)" })}</div>`;
    }
    function bindA11y(box) {
      box?.querySelectorAll("[data-flash]").forEach((b) => b.onclick = () => tabCmd("flashSelector", { selector: b.dataset.flash }));
      box?.querySelector("#a11yExport")?.addEventListener("click", () => download(`a11y-${Date.now()}.json`, JSON.stringify({ url: targetTab()?.url, ...au.a11y }, null, 2), "application/json"));
      box?.querySelector("#a11yAi")?.addEventListener("click", () => {
        if (!au.a11y) return;
        const issues = au.a11y.issues.slice(0, 25).map((i) => `- [${i.severity}] ${i.rule}: ${i.msg} (${i.selector})`).join("\n");
        sendPromptToAi(`Analyze these accessibility scan results from ${targetTab()?.url || "the page"} and provide concrete HTML/ARIA/CSS fixes:

${issues || "No issues found; suggest manual WCAG checks."}`);
      });
    }
    function summaryHtml(s) {
      const topTags = Object.entries(s.tags).sort((a, b) => b[1] - a[1]).slice(0, 12);
      return `<div class="ws-card"><h3>Page summary \u2014 ${escHtml(s.title || s.url)}</h3><div class="ws-kpis"><div class="ws-kpi"><div class="k">DOM nodes</div><div class="v ${s.totalNodes > 3e3 ? "stat-warn" : ""}">${s.totalNodes.toLocaleString()}</div></div><div class="ws-kpi"><div class="k">Scripts</div><div class="v">${s.scripts.length}</div></div><div class="ws-kpi"><div class="k">Stylesheets</div><div class="v">${s.styles.length}</div></div><div class="ws-kpi"><div class="k">Forms / links</div><div class="v">${s.forms} / ${s.links}</div></div><div class="ws-kpi"><div class="k">Images w/o alt</div><div class="v ${s.imgsNoAlt ? "stat-warn" : "stat-good"}">${s.imgsNoAlt}</div></div><div class="ws-kpi"><div class="k">Inputs w/o label</div><div class="v ${s.inputsNoLabel ? "stat-warn" : "stat-good"}">${s.inputsNoLabel}</div></div><div class="ws-kpi"><div class="k">iframes</div><div class="v">${s.iframes}</div></div></div>
      <div class="two-col"><div><h3>Heading outline</h3>${s.headings.length ? `<div style="font-size:11.5px;line-height:1.7">${s.headings.map((hd) => `<div style="padding-left:${(parseInt(hd.level[1], 10) - 1) * 14}px"><span class="ws-note">${hd.level}</span> ${escHtml(hd.text)}</div>`).join("")}</div>` : '<div class="ws-empty">No headings</div>'}</div>
      <div><h3>Tag distribution</h3>${topTags.map(([t, n]) => `<div class="ws-inline" style="margin-bottom:3px"><span class="mono" style="width:70px">${escHtml(t)}</span><div class="bar-h" style="flex:1"><div style="width:${Math.round(n / topTags[0][1] * 100)}%"></div></div><span class="ws-note" style="width:40px;text-align:right">${n}</span></div>`).join("")}</div></div>
      <h3 style="margin-top:10px">Scripts (${s.scripts.length})</h3><div class="ws-pre" style="max-height:140px">${s.scripts.map(escHtml).join("\n") || "(none)"}</div></div>`;
    }
    const STEP_TYPES = [
      ["click", "Click", ["selector"]],
      ["dblclick", "Double-click", ["selector"]],
      ["hover", "Hover", ["selector"]],
      ["input", "Type into", ["selector", "value"]],
      ["select", "Select option", ["selector", "value"]],
      ["keydown", "Press key", ["selector", "key"]],
      ["navigate", "Navigate to", ["url"]],
      ["wait", "Wait (ms)", ["delayMs"]],
      ["waitFor", "Wait for element", ["selector"]],
      ["scroll", "Scroll to", ["selector"]],
      ["assertText", "Assert page text", ["text"]],
      ["assertNoText", "Assert text absent", ["text"]],
      ["assertSelector", "Assert element visible", ["selector"]],
      ["assertHidden", "Assert element hidden", ["selector"]],
      ["assertValue", "Assert field value", ["selector", "value"]],
      ["assertUrl", "Assert URL contains", ["url"]],
      ["screenshot", "Screenshot", []]
    ];
    const STEP_ICON = { click: "\u{1F5B1}", dblclick: "\u{1F5B1}\u{1F5B1}", hover: "\u{1F446}", input: "\u2328", select: "\u2630", keydown: "\u23CE", navigate: "\u{1F310}", wait: "\u23F1", waitFor: "\u23F3", scroll: "\u2195", assertText: "\u2713T", assertNoText: "\u2717T", assertSelector: "\u2713E", assertHidden: "\u2717E", assertValue: "\u2713V", assertUrl: "\u2713U", screenshot: "\u{1F4F8}", file: "\u{1F4CE}" };
    const ELEMENT_STEP = (t) => /^(click|dblclick|hover|input|select|keydown|waitFor|scroll|assertSelector|assertHidden|assertValue)$/.test(t);
    au.play = { stopOnFailure: true, timeoutMs: 8e3, typing: "natural", highlight: true, screenshotOnFail: true, recordScroll: false };
    au.vars = "{\n  \n}";
    au.editIdx = null;
    au.curIdx = null;
    au.validation = null;
    au.showOpts = false;
    au.playSummary = null;
    storageGet(["__recOpts", "__recVars"]).then((d) => {
      if (d.__recOpts) Object.assign(au.play, d.__recOpts);
      if (typeof d.__recVars === "string") au.vars = d.__recVars;
    });
    function stepSummary(s) {
      if (s.type === "navigate") return (s.implicit ? "\u21E2 " : "") + (s.url || "");
      if (s.type === "wait") return `${s.delayMs || 1e3} ms`;
      if (s.type === "screenshot") return "capture visible tab";
      if (s.type === "assertUrl") return `"${s.url || s.text || ""}"`;
      if (s.type === "assertText" || s.type === "assertNoText") return `"${s.text || ""}"${s.selector ? " in " + s.selector : ""}`;
      if (s.type === "file") return `${(s.files || []).join(", ")} \u2192 ${s.selector || ""}`;
      const sel = s.selector || (s.locators?.[0] ? `${s.locators[0].k}: ${s.locators[0].v}` : "(no selector)");
      if (s.type === "input") return `${sel} \u21D0 ${s.secret ? "\u2022\u2022\u2022\u2022" : JSON.stringify(s.value ?? "")}`;
      if (s.type === "select") return `${sel} \u21D0 ${s.value ?? ""}`;
      if (s.type === "keydown") return `${sel} \u21D0 ${(s.ctrlKey ? "Ctrl+" : "") + (s.metaKey ? "Meta+" : "") + (s.altKey ? "Alt+" : "") + (s.shiftKey ? "Shift+" : "") + (s.key || "Enter")}`;
      if (s.type === "assertValue") return `${sel} ${s.contains ? "\u220B" : "="} ${JSON.stringify(s.value ?? "")}`;
      if (s.type === "click" && s.checked != null) return `${sel} \u2192 ${s.checked ? "checked" : "unchecked"}`;
      if (s.type === "scroll" && !sel.startsWith("(")) return sel;
      if (s.type === "scroll") return `${s.value || 0}px`;
      return sel;
    }
    const locBadge = (s) => {
      const n = (s.locators || []).length;
      if (!n && !s.frameUrl && !s.shadow) return "";
      const kinds = (s.locators || []).map((l) => l.k).join(", ");
      return `<span class="loc-badge" title="${escAttr(`${n} locator strateg${n === 1 ? "y" : "ies"}: ${kinds}${s.shadow ? " \xB7 inside shadow DOM" : ""}${s.frameUrl ? " \xB7 iframe " + s.frameUrl : ""}`)}">${n ? n + "\u2316" : ""}${s.shadow ? " \u25C8" : ""}${s.frameUrl ? " \u29C9" : ""}</span>`;
    };
    function statusCell(i, _s) {
      if (au.playing && au.curIdx === i) return '<span class="spin" title="running"></span>';
      const r = au.playResults?.find((x) => x.idx === i);
      if (r) return r.ok ? r.healed ? `<span class="warn" title="${escAttr("Primary selector failed; found via " + r.strategy + (r.suggested ? " \u2192 " + r.suggested : ""))}">\u26A0</span>` : `<span class="pass" title="${escAttr((r.strategy ? "via " + r.strategy + " \xB7 " : "") + fmtMs(r.ms))}">\u2713</span>` : `<span class="fail" title="${escAttr(r.error || "failed")}">\u2717</span>`;
      const v = au.validation?.[i];
      if (v && !v.skipped) return v.found ? v.healed ? `<span class="warn" title="${escAttr("Primary selector no longer matches; would use " + v.strategy + (v.suggestedSelector ? " \u2192 " + v.suggestedSelector : ""))}">\u26A0</span>` : `<span class="pass" title="${escAttr("found via " + v.strategy + (v.visible ? "" : " (hidden)") + (v.ambiguous ? " \xB7 " + v.ambiguous + " matches" : ""))}">\u2713</span>` : `<span class="fail" title="${escAttr(v.reason || v.error || "not found")}">\u2717</span>`;
      return "";
    }
    function renderRecorder(body) {
      const steps = au.steps;
      const res = au.playResults;
      const p = au.play;
      const resFor2 = (i) => res?.find((r) => r.idx === i);
      const statusNote = au.recording ? `Recording on <b>${escHtml(hostOf(targetTab()?.url))}</b> \u2014 clicks, typing, selects, keys${p.recordScroll ? ", scrolls" : ""} and navigations are captured (${steps.length} step${steps.length === 1 ? "" : "s"}).` : au.playing ? `Playing step ${(au.curIdx ?? 0) + 1} of ${steps.filter((s) => s.enabled !== false).length}\u2026` : steps.length ? `${steps.length} step${steps.length === 1 ? "" : "s"} \xB7 ${res ? `${res.filter((r) => r.ok).length}/${res.length} passed${res.some((r) => r.healed) ? " \xB7 " + res.filter((r) => r.healed).length + " self-healed" : ""}${au.playSummary ? " \xB7 " + fmtMs(au.playSummary.totalMs) : ""}` : au.validation ? `${au.validation.filter((v) => v.found).length}/${au.validation.filter((v) => !v.skipped).length} selectors resolve on the target tab` : "not run yet"}` : "Record a flow on the target tab, edit the steps, add assertions, then replay it on any tab or export as a test.";
      body.innerHTML = `<div class="ws-toolbar">${au.recording ? '<button class="btn danger" id="recStop"><span class="rec-dot"></span>Stop recording</button>' : `<button class="btn accent" id="recStart" ${au.playing ? "disabled" : ""}>\u23FA Record on target tab</button>`}
      ${au.playing ? '<button class="btn danger" id="recStopPlay">\u23F9 Stop</button>' : `<button class="btn" id="recPlay" ${!steps.length || au.recording ? "disabled" : ""}>\u25B6 Play</button>`}
      <button class="btn" id="recValidate" ${!steps.length || au.recording || au.playing ? "disabled" : ""} title="Check that every selector still resolves on the target tab">\u2714 Validate</button>
      <button class="btn ${au.showOpts ? "active" : ""}" id="recOpts" title="Playback options">\u2699</button>
      <button class="btn" id="recSave" ${!steps.length ? "disabled" : ""}>\u{1F4BE} Save</button><button class="btn" id="recClear" ${!steps.length || au.playing ? "disabled" : ""}>Clear</button>
      <div class="dropdown-wrap"><button class="btn" id="recExport" ${!steps.length ? "disabled" : ""}>Export \u25BE</button><div class="dropdown-menu hidden" id="recMenu"><button class="dropdown-item" data-fmt="playwright">\u{1F3AD} Playwright test</button><button class="dropdown-item" data-fmt="puppeteer">\u{1F916} Puppeteer script</button><button class="dropdown-item" data-fmt="cypress">\u{1F332} Cypress test</button><button class="dropdown-item" data-fmt="json">\u{1F4C4} JSON (re-importable)</button></div></div>
      <button class="btn accent" id="recAi" ${!steps.length ? "disabled" : ""} title="Send workflow steps to STARAGENT AI">\u2728 Ask AI</button>
      <span class="ws-note" style="margin-left:auto">${statusNote}</span></div>
      ${au.showOpts ? `<div class="ws-card rec-opts"><label><input type="checkbox" id="optStop" ${p.stopOnFailure ? "checked" : ""}/> stop on failure</label><label><input type="checkbox" id="optHl" ${p.highlight ? "checked" : ""}/> highlight elements</label><label><input type="checkbox" id="optShot" ${p.screenshotOnFail ? "checked" : ""}/> screenshot on failure</label><label><input type="checkbox" id="optScroll" ${p.recordScroll ? "checked" : ""}/> record scrolls</label><label>element timeout <input type="number" class="field-input" id="optTimeout" value="${p.timeoutMs}" min="500" step="500" style="width:80px"/> ms</label><label>typing <select class="filter" id="optTyping"><option value="natural" ${p.typing === "natural" ? "selected" : ""}>key by key</option><option value="human" ${p.typing === "human" ? "selected" : ""}>human speed</option><option value="fast" ${p.typing === "fast" ? "selected" : ""}>instant</option></select></label></div>` : ""}
      <div class="ws-split" style="grid-template-columns:1fr 300px">
        <div><div class="ws-list" id="recSteps">${steps.length ? steps.map((s, i) => {
        const r = resFor2(i);
        const cls = ["step-item", s.enabled === false ? "step-off" : "", au.playing && au.curIdx === i ? "step-cur" : "", r ? r.ok ? r.healed ? "step-healed" : "step-ok" : "step-fail" : "", au.editIdx === i ? "step-editing" : ""].filter(Boolean).join(" ");
        return `<div class="${cls}" draggable="${au.editIdx == null}" data-i="${i}"><input type="checkbox" class="st-on" ${s.enabled === false ? "" : "checked"} title="Enable"/><span class="step-n">${i + 1}</span><span class="nav-badge" title="${escAttr(s.type)}">${STEP_ICON[s.type] || ""} ${escHtml(s.type)}</span><span class="step-sel" title="${escAttr((s.label ? s.label + "\n" : "") + stepSummary(s))}">${escHtml(stepSummary(s))}</span>${locBadge(s)}<input type="number" class="field-input st-delay" value="${s.delayMs ?? (s.type === "wait" ? 1e3 : 0)}" title="Extra delay after this step (ms)" style="width:60px"/><span class="st-status">${statusCell(i, s)}</span><button class="btn st-edit" title="Edit step">\u270E</button><button class="btn danger st-del" title="Delete">\xD7</button></div>${au.editIdx === i ? stepEditorHtml(s, i) : ""}`;
      }).join("") : '<div class="ws-empty">No steps yet \u2014 press \u23FA and use the target tab, or add steps manually below.</div>'}</div>
          <div class="ws-card ws-form" style="margin-top:8px"><h3>Add step manually</h3><div class="ws-inline"><select class="filter" id="stType">${STEP_TYPES.map(([id, l]) => `<option value="${id}">${l}</option>`).join("")}</select><input class="field-input mono" id="stA" placeholder="selector / url / text" style="flex:1"/><input class="field-input" id="stB" placeholder="value" style="width:140px"/><button class="btn" id="stPick" title="Pick an element on the target tab">\u{1F3AF}</button><button class="btn" id="stAdd">+ Add</button></div></div>
          <div id="recResult" style="margin-top:8px">${res ? resultsTable(res) : ""}</div></div>
        <div><div class="ws-card"><h3>Saved recordings</h3>${au.recordings.length ? `<div class="ws-list">${au.recordings.map((r, i) => `<div class="ws-list-item"><span>\u{1F3AC}</span><span class="grow" title="${escAttr(r.url || "")}">${escHtml(r.name)}<div class="stat-sub">${r.steps.length} steps \xB7 ${new Date(r.created).toLocaleDateString()}</div></span><button class="btn" data-load="${i}">Load</button><button class="btn danger" data-rdel="${i}">\xD7</button></div>`).join("")}</div>` : '<div class="ws-empty">None saved</div>'}<div class="ws-inline" style="margin-top:6px"><button class="btn" id="recImport">\u2B06 Import JSON</button><input type="file" id="recImportFile" accept="application/json,.json" hidden/></div></div>
          <div class="ws-card" style="margin-top:8px"><h3>Run variables</h3><div class="ws-note" style="margin-bottom:4px">JSON \u2014 use <code>{{name}}</code> in typed values, URLs and assertions.</div><textarea class="field-input mono" id="recVars" rows="4" style="width:100%;resize:vertical">${escHtml(au.vars)}</textarea></div>
          <div class="ws-card" style="margin-top:8px"><h3>How it finds elements</h3><ul class="plain-list"><li>Every recorded step stores several locators (test id, id, name, aria, label, text, CSS path, XPath, position). Playback tries them in order and <b>self-heals</b> \u26A0 when the primary selector breaks.</li><li>Steps wait up to the element timeout for the element to appear, become visible and enabled.</li><li>Clicks, typing and keys are simulated with real pointer/keyboard event sequences, so React, Vue and Angular inputs react normally.</li><li>Navigations are followed automatically \u2014 record across pages, including iframes \u29C9 and shadow DOM \u25C8.</li></ul></div></div></div>`;
      bindRecorder(body);
    }
    function resultsTable(res) {
      return table([{ label: "#" }, { label: "Step" }, { label: "Result" }, { label: "Found via" }, { label: "Time", num: true }, { label: "" }], res.map((r) => ({ cells: [r.idx + 1, escHtml(`${r.step.type} ${stepSummary(r.step)}`).slice(0, 140), r.ok ? `<span class="pass">ok</span>${r.note ? ' <span class="ws-note">' + escHtml(r.note) + "</span>" : ""}${r.healed ? ` <span class="warn">self-healed</span>${r.suggested ? ` <button class="btn mini" data-apply="${r.idx}" data-sel="${escAttr(r.suggested)}" title="Replace the step selector with ${escAttr(r.suggested)}">apply ${escHtml(r.suggested.length > 28 ? r.suggested.slice(0, 26) + "\u2026" : r.suggested)}</button>` : ""}` : ""}${r.ambiguous ? ` <span class="ws-note" title="${r.ambiguous} elements matched; the closest by text/tag was used">${r.ambiguous} matches</span>` : ""}` : `<span class="fail">${escHtml(r.error || "failed")}</span>`, escHtml(r.strategy || (r.step.type === "navigate" ? r.forced ? "navigated" : r.note ? "page" : "navigated" : "")), fmtMs(r.ms), r.screenshot ? `<img class="shot-mini" src="${r.screenshot}" data-shot="${r.idx}" title="Screenshot at failure \u2014 click to open"/>` : ""] })));
    }
    function stepEditorHtml(s, i) {
      const def = STEP_TYPES.find((t) => t[0] === s.type) || ["", "", []];
      const f = (key, label, extra = "") => `<label class="ed-row"><span>${label}</span><input class="field-input mono" data-k="${key}" value="${escAttr(s[key] ?? "")}" ${extra}/></label>`;
      const fields = [];
      if (def[2].includes("selector") || ELEMENT_STEP(s.type)) fields.push(`<label class="ed-row"><span>selector</span><input class="field-input mono" data-k="selector" value="${escAttr(s.selector ?? "")}" placeholder="CSS selector"/><button class="btn mini" id="edTest" title="Test on target tab">test</button><button class="btn mini" id="edPick" title="Pick on target tab">\u{1F3AF}</button><button class="btn mini" id="edFlash" title="Highlight on target tab">\u26A1</button></label>`);
      if (s.type === "input" || s.type === "select" || s.type === "assertValue") fields.push(f("value", "value", s.secret ? 'placeholder="enter the secret value or {{var}}"' : ""));
      if (s.type === "keydown") fields.push(f("key", "key", 'placeholder="Enter, Tab, Escape, ArrowDown, a\u2026"') + `<label class="ed-row"><span>modifiers</span><span class="ws-inline"><label><input type="checkbox" data-k="ctrlKey" ${s.ctrlKey ? "checked" : ""}/> Ctrl</label><label><input type="checkbox" data-k="shiftKey" ${s.shiftKey ? "checked" : ""}/> Shift</label><label><input type="checkbox" data-k="altKey" ${s.altKey ? "checked" : ""}/> Alt</label><label><input type="checkbox" data-k="metaKey" ${s.metaKey ? "checked" : ""}/> Meta</label></span></label>`);
      if (s.type === "navigate" || s.type === "assertUrl") fields.push(f("url", "url"));
      if (s.type === "navigate") fields.push(`<label class="ed-row"><span>mode</span><span><label><input type="checkbox" data-k="implicit" ${s.implicit ? "checked" : ""}/> wait for the page to arrive here by itself (navigate only if it does not)</label></span></label>`);
      if (s.type === "assertText" || s.type === "assertNoText") fields.push(f("text", "text") + f("selector", "within selector (optional)"));
      if (s.type === "assertValue") fields.push(`<label class="ed-row"><span>match</span><span><label><input type="checkbox" data-k="contains" ${s.contains ? "checked" : ""}/> contains instead of equals</label></span></label>`);
      if (s.type === "click" && s.checked != null) fields.push(`<label class="ed-row"><span>checkbox</span><span><label><input type="checkbox" data-k="checked" ${s.checked ? "checked" : ""}/> desired state checked</label></span></label>`);
      if (s.type === "scroll") fields.push(f("value", "scroll Y (px, when no selector)"));
      if (s.type === "wait") fields.push(f("delayMs", "wait (ms)", 'type="number"'));
      if (ELEMENT_STEP(s.type) || /^assert|^waitFor/.test(s.type)) fields.push(f("timeoutMs", "timeout override (ms)", 'type="number" placeholder="' + au.play.timeoutMs + '"'));
      fields.push(f("label", "label"));
      const locs = (s.locators || []).map((l, li) => `<span class="loc-chip" title="${escAttr(l.k === "point" ? `${l.x},${l.y}` : String(l.v))}">${escHtml(l.k)}${l.k === "point" ? "" : ": " + escHtml(String(l.v).length > 36 ? String(l.v).slice(0, 34) + "\u2026" : String(l.v))}<button class="loc-x" data-loc="${li}" title="Remove this locator">\xD7</button></span>`).join("");
      return `<div class="step-editor" data-i="${i}"><div class="ed-row"><span>type</span><select class="filter" data-k="type">${STEP_TYPES.map(([id, l]) => `<option value="${id}" ${s.type === id ? "selected" : ""}>${l}</option>`).join("")}</select></div>${fields.join("")}
      ${s.shadow ? `<div class="ed-row"><span>shadow DOM</span><span class="mono ws-note">${escHtml(s.shadow.join(" >>> "))}</span></div>` : ""}${s.frameUrl ? `<div class="ed-row"><span>iframe</span><span class="mono ws-note">${escHtml(s.frameUrl)}</span></div>` : ""}
      ${s.locators?.length ? `<div class="ed-row"><span>fallback locators</span><span class="loc-list">${locs}</span></div>` : ""}
      <div class="ws-inline" style="justify-content:flex-end;margin-top:6px"><span class="ws-note" id="edMsg" style="margin-right:auto"></span><button class="btn" id="edCancel">Cancel</button><button class="btn accent" id="edSave">Save step</button></div></div>`;
    }
    function parseVars() {
      try {
        const v = JSON.parse(au.vars || "{}");
        return v && typeof v === "object" ? v : {};
      } catch (_) {
        showToast("Run variables are not valid JSON \u2014 ignored");
        return {};
      }
    }
    function bindRecorder(body) {
      const rerender = () => renderRecorder(body);
      body.querySelector("#recStart")?.addEventListener("click", () => startRecording());
      body.querySelector("#recStop")?.addEventListener("click", () => stopRecording());
      body.querySelector("#recClear")?.addEventListener("click", () => {
        au.steps = [];
        au.playResults = null;
        au.validation = null;
        au.playSummary = null;
        au.editIdx = null;
        emitAuState();
        rerender();
      });
      body.querySelector("#recOpts")?.addEventListener("click", () => {
        au.showOpts = !au.showOpts;
        rerender();
      });
      const saveOpts = () => storageSet({ __recOpts: au.play });
      body.querySelector("#optStop")?.addEventListener("change", (e) => {
        au.play.stopOnFailure = e.target.checked;
        saveOpts();
      });
      body.querySelector("#optHl")?.addEventListener("change", (e) => {
        au.play.highlight = e.target.checked;
        saveOpts();
      });
      body.querySelector("#optShot")?.addEventListener("change", (e) => {
        au.play.screenshotOnFail = e.target.checked;
        saveOpts();
      });
      body.querySelector("#optScroll")?.addEventListener("change", (e) => {
        au.play.recordScroll = e.target.checked;
        saveOpts();
      });
      body.querySelector("#optTimeout")?.addEventListener("change", (e) => {
        au.play.timeoutMs = Math.max(500, parseInt(e.target.value, 10) || 8e3);
        saveOpts();
      });
      body.querySelector("#optTyping")?.addEventListener("change", (e) => {
        au.play.typing = e.target.value;
        saveOpts();
      });
      body.querySelector("#recVars")?.addEventListener("change", (e) => {
        au.vars = e.target.value;
        storageSet({ __recVars: au.vars });
      });
      body.querySelector("#recSave")?.addEventListener("click", () => saveRecording());
      body.querySelector("#recImport")?.addEventListener("click", () => body.querySelector("#recImportFile").click());
      body.querySelector("#recImportFile")?.addEventListener("change", async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        try {
          const j = JSON.parse(await f.text());
          const steps = Array.isArray(j) ? j : Array.isArray(j.steps) ? j.steps : null;
          if (!steps) throw new Error("no steps array");
          au.steps = steps.map((s) => ({ enabled: true, ...s }));
          au.playResults = null;
          au.validation = null;
          rerender();
          showToast(`Imported ${steps.length} steps`);
        } catch (err) {
          showToast("Import failed: " + err.message);
        }
      });
      body.querySelector("#recPlay")?.addEventListener("click", () => replayRecording());
      body.querySelector("#recStopPlay")?.addEventListener("click", () => stopPlayback());
      body.querySelector("#recValidate")?.addEventListener("click", async () => {
        const r = await send({ action: "resolveSteps", tabId: target(), steps: au.steps });
        if (!r?.ok) return showToast(r?.error || "Validation failed");
        au.validation = r.results;
        au.playResults = null;
        const checked = r.results.filter((v) => !v.skipped);
        const bad = checked.filter((v) => !v.found).length;
        const healed = checked.filter((v) => v.found && v.healed).length;
        showToast(bad ? `${bad} selector${bad > 1 ? "s" : ""} not found on the target tab` : healed ? `All found \u2014 ${healed} via fallback locators` : `All ${checked.length} selectors resolve`);
        rerender();
      });
      const menu = body.querySelector("#recMenu");
      body.querySelector("#recExport")?.addEventListener("click", (e) => {
        e.stopPropagation();
        menu.classList.toggle("hidden");
      });
      body.querySelector("#recAi")?.addEventListener("click", () => {
        const stepsSummary = au.steps.slice(0, 40).map((s, idx) => `${idx + 1}. [${s.type}] ${s.selector || s.url || ""} ${s.value ? `value=${JSON.stringify(s.value)}` : ""}${resFor(idx) ? ` -> ${resFor(idx).ok ? "OK" : "FAILED: " + (resFor(idx).error || "")}` : ""}`).join("\n");
        sendPromptToAi(`Review these recorded browser automation steps on ${targetTab()?.url || "the page"}. Suggest stronger selectors, missing assertions, or fixes for any failed steps:

${stepsSummary}`);
      });
      document.addEventListener("click", () => menu?.classList.add("hidden"), { once: true });
      menu?.querySelectorAll("[data-fmt]").forEach((b) => b.onclick = () => {
        const f = b.dataset.fmt;
        const steps = au.steps.filter((s) => s.enabled !== false);
        if (f === "json") download(`recording-${Date.now()}.json`, JSON.stringify({ name: "recorded flow", url: targetTab()?.url, created: Date.now(), steps: au.steps }, null, 2), "application/json");
        else download(`recording-${Date.now()}.${f === "playwright" ? "spec.ts" : f === "cypress" ? "cy.js" : "js"}`, { playwright: toPlaywright, puppeteer: toPuppeteer, cypress: toCypress }[f](steps), "text/plain");
      });
      body.querySelectorAll(".step-item").forEach((row) => {
        const i = Number(row.dataset.i);
        row.querySelector(".st-del").onclick = () => {
          au.steps.splice(i, 1);
          au.playResults = null;
          au.validation = null;
          if (au.editIdx === i) au.editIdx = null;
          rerender();
        };
        row.querySelector(".st-on").onchange = (e) => {
          au.steps[i].enabled = e.target.checked;
          row.classList.toggle("step-off", !e.target.checked);
        };
        row.querySelector(".st-delay").onchange = (e) => {
          au.steps[i].delayMs = parseInt(e.target.value, 10) || 0;
        };
        row.querySelector(".st-edit").onclick = () => {
          au.editIdx = au.editIdx === i ? null : i;
          rerender();
        };
        row.addEventListener("dragstart", () => {
          au._drag = i;
        });
        row.addEventListener("dragover", (e) => e.preventDefault());
        row.addEventListener("drop", (e) => {
          e.preventDefault();
          const from = au._drag;
          if (from == null || from === i) return;
          const [m] = au.steps.splice(from, 1);
          au.steps.splice(i, 0, m);
          au.playResults = null;
          au.validation = null;
          rerender();
        });
      });
      body.querySelectorAll("[data-apply]").forEach((b) => b.onclick = () => {
        const s = au.steps[Number(b.dataset.apply)];
        if (!s) return;
        s.selector = b.dataset.sel;
        au.playResults = null;
        rerender();
        showToast("Selector updated");
      });
      body.querySelectorAll(".shot-mini").forEach((img) => img.onclick = () => {
        pushShot({ dataUrl: img.src, title: `Failure at step ${Number(img.dataset.shot) + 1}`, url: targetTab()?.url, at: Date.now(), kind: "playback failure" });
        au.tab = "screenshot";
        render(au.host);
      });
      const ed = body.querySelector(".step-editor");
      if (ed) {
        const i = Number(ed.dataset.i);
        const s = au.steps[i];
        const read = () => {
          const o = {};
          ed.querySelectorAll("[data-k]").forEach((inp) => {
            const k = inp.dataset.k;
            o[k] = inp.type === "checkbox" ? inp.checked : inp.value;
          });
          return o;
        };
        ed.querySelector('[data-k="type"]').onchange = (e) => {
          s.type = e.target.value;
          rerender();
        };
        ed.querySelector("#edCancel").onclick = () => {
          au.editIdx = null;
          rerender();
        };
        ed.querySelector("#edSave").onclick = () => {
          const o = read();
          const selChanged = o.selector !== void 0 && o.selector !== (s.selector ?? "");
          Object.entries(o).forEach(([k, v]) => {
            if (k === "type") return;
            if (k === "timeoutMs" || k === "delayMs") {
              const n = parseInt(v, 10);
              if (n) s[k] = n;
              else delete s[k];
            } else if (typeof v === "boolean") s[k] = v;
            else if (v === "" && k !== "value") delete s[k];
            else s[k] = v;
          });
          if (o.value !== void 0 && s.secret && o.value) s.secret = false;
          if (selChanged && s.selector) {
            s.locators = (s.locators || []).filter((l) => l.k !== "selector");
          }
          au.editIdx = null;
          au.playResults = null;
          au.validation = null;
          rerender();
        };
        ed.querySelector("#edTest")?.addEventListener("click", async () => {
          const o = read();
          const probe = { ...s, selector: o.selector };
          const r = await send({ action: "resolveSteps", tabId: target(), steps: [probe] });
          const v = r?.results?.[0];
          const msg = ed.querySelector("#edMsg");
          msg.innerHTML = !v || v.skipped ? "nothing to test" : v.found ? `<span class="${v.healed ? "warn" : "pass"}">${v.healed ? "\u26A0 primary selector fails, fallback" : "\u2713 found"} via ${escHtml(v.strategy)} \u2192 ${escHtml(v.matched || "")}${v.visible ? "" : " (hidden)"}${v.ambiguous ? " \xB7 " + v.ambiguous + " matches" : ""}</span>` : `<span class="fail">\u2717 ${escHtml(v.reason || v.error || "not found")}</span>`;
        });
        ed.querySelector("#edFlash")?.addEventListener("click", () => tabCmd("flashSelector", { selector: read().selector || s.selector }));
        ed.querySelector("#edPick")?.addEventListener("click", async () => {
          au.pickFor = i;
          const r = await tabCmd("pickerStart");
          showToast(r?.ok ? "Click an element on the target tab" : r?.error || "Picker unavailable");
          send({ action: "focusTab", tabId: target() });
        });
        ed.querySelectorAll(".loc-x").forEach((b) => b.onclick = () => {
          s.locators.splice(Number(b.dataset.loc), 1);
          rerender();
        });
      }
      body.querySelector("#stPick")?.addEventListener("click", async () => {
        au.pickFor = "new";
        const r = await tabCmd("pickerStart");
        showToast(r?.ok ? "Click an element on the target tab" : r?.error || "Picker unavailable");
        send({ action: "focusTab", tabId: target() });
      });
      body.querySelector("#stAdd").onclick = () => {
        const type = body.querySelector("#stType").value;
        const a = body.querySelector("#stA").value.trim();
        const b = body.querySelector("#stB").value;
        const def = STEP_TYPES.find((t) => t[0] === type);
        const s = { enabled: true, type, ts: Date.now() };
        const [f1, f2] = def[2];
        if (f1) s[f1] = f1 === "delayMs" ? parseInt(a, 10) || 1e3 : a;
        if (f2) s[f2] = b;
        if (type === "keydown" && !s.key) s.key = "Enter";
        if (f1 && f1 !== "delayMs" && !a) return showToast("Enter the " + f1);
        if (au._pickedNew && f1 === "selector" && au._pickedNew.selector === a) {
          s.locators = au._pickedNew.locators;
          if (au._pickedNew.shadow) s.shadow = au._pickedNew.shadow;
          if (au._pickedNew.frameUrl) s.frameUrl = au._pickedNew.frameUrl;
          s.text = au._pickedNew.text?.slice(0, 80);
          s.tag = au._pickedNew.tag;
        }
        au.steps.push(s);
        au.playResults = null;
        au.validation = null;
        rerender();
      };
      body.querySelectorAll("[data-load]").forEach((b) => b.onclick = () => {
        au.steps = au.recordings[Number(b.dataset.load)].steps.map((s) => ({ enabled: true, ...s }));
        au.playResults = null;
        au.validation = null;
        au.editIdx = null;
        rerender();
      });
      body.querySelectorAll("[data-rdel]").forEach((b) => b.onclick = async () => {
        au.recordings.splice(Number(b.dataset.rdel), 1);
        await storageSet({ __recordings: au.recordings });
        rerender();
      });
    }
    function applyPicked(p) {
      if (au.pickFor == null) return false;
      const body = au.host?.querySelector("#auBody");
      if (au.pickFor === "new") {
        au._pickedNew = p;
        const a = body?.querySelector("#stA");
        if (a) a.value = p.selector;
        au.pickFor = null;
        showToast("Element picked \u2014 " + p.selector);
        return true;
      }
      const s = au.steps[au.pickFor];
      au.pickFor = null;
      if (!s) return false;
      s.selector = p.selector;
      s.locators = p.locators;
      s.text = (p.text || "").slice(0, 80);
      s.tag = p.tag;
      if (p.shadow) s.shadow = p.shadow;
      else delete s.shadow;
      if (p.frameUrl) s.frameUrl = p.frameUrl;
      else delete s.frameUrl;
      au.playResults = null;
      au.validation = null;
      if (body && au.tab === "recorder") renderRecorder(body);
      return true;
    }
    on("playProgress", (msg) => {
      if (msg.tabId !== target()) return;
      if (msg.status === "running") {
        au.curIdx = msg.idx;
        au.playing = true;
      }
      if (msg.status === "step" && msg.result) {
        au.playResults = au.playResults || [];
        const r = { ...msg.result, step: au.steps[msg.idx] || {}, idx: msg.idx };
        const k = au.playResults.findIndex((x) => x.idx === msg.idx);
        if (k >= 0) au.playResults[k] = r;
        else au.playResults.push(r);
      }
      if (msg.status === "done") {
        au.curIdx = null;
      }
      if (WS.activeModule() === "automation" && au.tab === "recorder" && au.host) renderRecorder(au.host.querySelector("#auBody"));
    });
    const q = (s) => JSON.stringify(String(s ?? ""));
    const keyName = (s) => (s.ctrlKey ? "Control+" : "") + (s.metaKey ? "Meta+" : "") + (s.altKey ? "Alt+" : "") + (s.shiftKey ? "Shift+" : "") + (s.key || "Enter");
    const stepLine = (s, gen) => gen[s.type] ? gen[s.type](s) : `  // ${s.type} ${stepSummary(s)}`;
    const comment = (s) => s.label ? ` // ${s.label.replace(/\n/g, " ")}` : "";
    function toPlaywright(steps) {
      const sel = (s) => `page.locator(${q(s.selector)}).first()`;
      const g = {
        navigate: (s) => s.implicit ? `  await page.waitForURL(${q(s.url)}${s.url?.includes("?") ? "" : " + '**'"}).catch(() => page.goto(${q(s.url)}));` : `  await page.goto(${q(s.url)});`,
        click: (s) => s.checked != null ? `  await ${sel(s)}.setChecked(${!!s.checked});` : `  await ${sel(s)}.click();${comment(s)}`,
        dblclick: (s) => `  await ${sel(s)}.dblclick();`,
        hover: (s) => `  await ${sel(s)}.hover();`,
        input: (s) => `  await ${sel(s)}.fill(${q(s.secret ? "REPLACE_SECRET" : s.value)});`,
        select: (s) => `  await ${sel(s)}.selectOption(${q(s.value)});`,
        keydown: (s) => `  await ${sel(s)}.press(${q(keyName(s))});`,
        wait: (s) => `  await page.waitForTimeout(${s.delayMs || 1e3});`,
        waitFor: (s) => `  await ${sel(s)}.waitFor();`,
        scroll: (s) => s.selector ? `  await ${sel(s)}.scrollIntoViewIfNeeded();` : `  await page.evaluate(() => window.scrollTo(0, ${Number(s.value) || 0}));`,
        assertText: (s) => `  await expect(page.locator(${q(s.selector || "body")})).toContainText(${q(s.text)});`,
        assertNoText: (s) => `  await expect(page.locator(${q(s.selector || "body")})).not.toContainText(${q(s.text)});`,
        assertSelector: (s) => `  await expect(${sel(s)}).toBeVisible();`,
        assertHidden: (s) => `  await expect(${sel(s)}).toBeHidden();`,
        assertValue: (s) => s.contains ? `  await expect(${sel(s)}).toHaveValue(new RegExp(${q(String(s.value ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))}));` : `  await expect(${sel(s)}).toHaveValue(${q(s.value)});`,
        assertUrl: (s) => `  await expect(page).toHaveURL(new RegExp(${q(String(s.url || s.text || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))}));`,
        screenshot: () => `  await page.screenshot({ path: \`step-\${Date.now()}.png\` });`
      };
      return `import { test, expect } from '@playwright/test';

test('recorded flow', async ({ page }) => {
${steps.map((s) => stepLine(s, g)).join("\n")}
});
`;
    }
    function toPuppeteer(steps) {
      const g = {
        navigate: (s) => s.implicit ? `  await page.waitForFunction((u) => location.href.startsWith(u), {}, ${q(s.url)}).catch(() => page.goto(${q(s.url)}, { waitUntil: 'networkidle2' }));` : `  await page.goto(${q(s.url)}, { waitUntil: 'networkidle2' });`,
        click: (s) => `  await page.waitForSelector(${q(s.selector)}, { visible: true });
  await page.click(${q(s.selector)});${comment(s)}`,
        dblclick: (s) => `  await page.click(${q(s.selector)}, { clickCount: 2 });`,
        hover: (s) => `  await page.hover(${q(s.selector)});`,
        input: (s) => `  await page.waitForSelector(${q(s.selector)}, { visible: true });
  await page.click(${q(s.selector)}, { clickCount: 3 });
  await page.type(${q(s.selector)}, ${q(s.secret ? "REPLACE_SECRET" : s.value)});`,
        select: (s) => `  await page.select(${q(s.selector)}, ${q(s.value)});`,
        keydown: (s) => `  await page.focus(${q(s.selector)});
  await page.keyboard.press(${q(s.key || "Enter")});`,
        wait: (s) => `  await new Promise((r) => setTimeout(r, ${s.delayMs || 1e3}));`,
        waitFor: (s) => `  await page.waitForSelector(${q(s.selector)}, { visible: true });`,
        scroll: (s) => s.selector ? `  await page.$eval(${q(s.selector)}, (el) => el.scrollIntoView());` : `  await page.evaluate(() => window.scrollTo(0, ${Number(s.value) || 0}));`,
        assertText: (s) => `  await page.waitForFunction((t) => document.body.innerText.includes(t), {}, ${q(s.text)});`,
        assertNoText: (s) => `  await page.waitForFunction((t) => !document.body.innerText.includes(t), {}, ${q(s.text)});`,
        assertSelector: (s) => `  await page.waitForSelector(${q(s.selector)}, { visible: true, timeout: 5000 });`,
        assertHidden: (s) => `  await page.waitForSelector(${q(s.selector)}, { hidden: true, timeout: 5000 });`,
        assertValue: (s) => `  if (!((await page.$eval(${q(s.selector)}, (el) => el.value))${s.contains ? ".includes" : " === "}(${q(s.value)}))) throw new Error('Unexpected value');`,
        assertUrl: (s) => `  if (!page.url().includes(${q(s.url || s.text)})) throw new Error('URL mismatch: ' + page.url());`,
        screenshot: () => `  await page.screenshot({ path: \`step-\${Date.now()}.png\` });`
      };
      return `const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({ headless: false });
  const page = await browser.newPage();
${steps.map((s) => stepLine(s, g)).join("\n")}
  await browser.close();
})();
`;
    }
    function toCypress(steps) {
      const g = {
        navigate: (s) => s.implicit ? `    cy.location('href', { timeout: 10000 }).should('include', ${q(s.url)});` : `    cy.visit(${q(s.url)});`,
        click: (s) => s.checked != null ? `    cy.get(${q(s.selector)}).first().${s.checked ? "check" : "uncheck"}();` : `    cy.get(${q(s.selector)}).first().click();${comment(s)}`,
        dblclick: (s) => `    cy.get(${q(s.selector)}).first().dblclick();`,
        hover: (s) => `    cy.get(${q(s.selector)}).first().trigger('mouseover');`,
        input: (s) => `    cy.get(${q(s.selector)}).first().clear().type(${q(s.secret ? "REPLACE_SECRET" : s.value)});`,
        select: (s) => `    cy.get(${q(s.selector)}).first().select(${q(s.value)});`,
        keydown: (s) => `    cy.get(${q(s.selector)}).first().type('{${(s.key || "Enter").toLowerCase().replace("arrow", "")}}');`,
        wait: (s) => `    cy.wait(${s.delayMs || 1e3});`,
        waitFor: (s) => `    cy.get(${q(s.selector)}).should('be.visible');`,
        scroll: (s) => s.selector ? `    cy.get(${q(s.selector)}).first().scrollIntoView();` : `    cy.scrollTo(0, ${Number(s.value) || 0});`,
        assertText: (s) => `    cy.get(${q(s.selector || "body")}).should('contain.text', ${q(s.text)});`,
        assertNoText: (s) => `    cy.get(${q(s.selector || "body")}).should('not.contain.text', ${q(s.text)});`,
        assertSelector: (s) => `    cy.get(${q(s.selector)}).should('be.visible');`,
        assertHidden: (s) => `    cy.get(${q(s.selector)}).should('not.be.visible');`,
        assertValue: (s) => `    cy.get(${q(s.selector)}).first().should(${s.contains ? "'include.value'" : "'have.value'"}, ${q(s.value)});`,
        assertUrl: (s) => `    cy.url().should('include', ${q(s.url || s.text)});`,
        screenshot: () => `    cy.screenshot();`
      };
      return `describe('recorded flow', () => {
  it('replays the recorded steps', () => {
${steps.map((s) => stepLine(s, g)).join("\n")}
  });
});
`;
    }
    function pushShot(s) {
      au.shot = s;
      au.shots.unshift(s);
      if (au.shots.length > 6) au.shots.length = 6;
    }
    async function captureElement(p) {
      const r = await send({ action: "captureScreenshot", tabId: target() });
      if (!r?.ok) return showToast(r?.error || "Capture failed");
      const img = new Image();
      img.onload = () => {
        const dpr = img.naturalWidth / (targetTab() ? window.screen.width || img.naturalWidth : img.naturalWidth);
        const scale = Math.max(1, dpr && isFinite(dpr) ? Math.round(dpr) : 1);
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(p.rect.w * scale));
        c.height = Math.max(1, Math.round(p.rect.h * scale));
        c.getContext("2d").drawImage(img, Math.round(p.rect.x * scale), Math.round(p.rect.y * scale), c.width, c.height, 0, 0, c.width, c.height);
        pushShot({ dataUrl: c.toDataURL("image/png"), title: `${p.tag}${p.id ? "#" + p.id : ""} (${p.rect.w}\xD7${p.rect.h})`, url: r.url, at: Date.now(), kind: "element" });
        au.tab = "screenshot";
        render(au.host);
      };
      img.src = r.dataUrl;
    }
    async function captureFullPage() {
      showToast("Capturing full page\u2026 the tab scrolls while this runs");
      const r = await send({ action: "captureFullPage", tabId: target() });
      if (!r?.ok) return showToast(r?.error || "Capture failed");
      const imgs = await Promise.all(r.parts.map((p) => new Promise((res) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = () => res(null);
        i.src = p.dataUrl;
      })));
      const first = imgs.find(Boolean);
      if (!first) return showToast("Capture failed");
      const scale = first.naturalWidth / r.metrics.viewW;
      const c = document.createElement("canvas");
      c.width = first.naturalWidth;
      c.height = Math.round(r.metrics.scrollH * scale);
      const ctx = c.getContext("2d");
      r.parts.forEach((p, i) => {
        if (imgs[i]) ctx.drawImage(imgs[i], 0, Math.round(p.y * scale));
      });
      pushShot({ dataUrl: c.toDataURL("image/png"), title: r.title, url: r.url, at: Date.now(), kind: `full page (${r.parts.length} captures)` });
      render(au.host);
    }
    function renderShots(body) {
      const s = au.shot;
      body.innerHTML = `<div class="ws-toolbar"><button class="btn accent" id="shotTake">\u{1F4F8} Visible area</button><button class="btn" id="shotFull">\u{1F9FE} Full page</button><button class="btn" id="shotEl" ${au.picked ? "" : "disabled"} title="${au.picked ? "Crop to the picked element" : "Pick an element first (DOM tab)"}">\u2702 Picked element</button>${s ? '<button class="btn" id="shotDl">\u2B07 PNG</button><button class="btn" id="shotCopy">Copy image</button>' : ""}<span class="ws-note" style="margin-left:auto">Target: ${escHtml(hostOf(targetTab()?.url))} \u2014 the tab is brought to the front while capturing.</span></div>
      ${s ? `<div class="ws-note" style="margin-bottom:6px">${escHtml(s.title || "")} \xB7 ${escHtml(s.kind || "")} \xB7 ${new Date(s.at).toLocaleTimeString()}</div><div style="max-height:62vh;overflow:auto;border:1px solid var(--border);border-radius:6px"><img class="screenshot-preview" src="${s.dataUrl}" alt="screenshot" style="border:none;border-radius:0"/></div>` : '<div class="ws-card"><div class="ws-empty">No screenshot yet</div></div>'}
      ${au.shots.length > 1 ? `<div class="ws-section" style="margin-top:10px"><h2>Recent</h2><div class="shot-strip">${au.shots.map((x, i) => `<img class="shot-thumb ${x === s ? "active" : ""}" data-i="${i}" src="${x.dataUrl}" title="${escAttr(x.title || "")}"/>`).join("")}</div></div>` : ""}`;
      body.querySelector("#shotTake").onclick = async () => {
        const r = await send({ action: "captureScreenshot", tabId: target() });
        if (!r?.ok) return showToast(r?.error || "Capture failed");
        pushShot({ ...r, at: Date.now(), kind: "visible area" });
        renderShots(body);
      };
      body.querySelector("#shotFull").onclick = captureFullPage;
      body.querySelector("#shotEl").onclick = () => au.picked && captureElement(au.picked);
      body.querySelector("#shotDl")?.addEventListener("click", () => {
        const a = document.createElement("a");
        a.href = s.dataUrl;
        a.download = `screenshot-${Date.now()}.png`;
        a.click();
      });
      body.querySelector("#shotCopy")?.addEventListener("click", async () => {
        try {
          const blob = await (await fetch(s.dataUrl)).blob();
          await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
          showToast("Image copied");
        } catch (_) {
          showToast("Clipboard image copy not available");
        }
      });
      body.querySelectorAll(".shot-thumb").forEach((t) => t.onclick = () => {
        au.shot = au.shots[Number(t.dataset.i)];
        renderShots(body);
      });
    }
    const KINDS = [["links", "Links"], ["images", "Images"], ["forms", "Forms"], ["tables", "Tables"], ["headings", "Headings"], ["scripts", "Scripts"], ["meta", "Meta / SEO"], ["storage", "Local & session storage"], ["cookies", "Cookies"], ["text", "Visible text"]];
    async function renderExtract(body) {
      body.innerHTML = `<div class="ws-toolbar"><select class="filter" id="exKind">${KINDS.map(([k, l]) => `<option value="${k}" ${au.extractKind === k ? "selected" : ""}>${l}</option>`).join("")}</select><button class="btn accent" id="exRun">Extract from ${escHtml(hostOf(targetTab()?.url))}</button>${au.extracted != null ? '<button class="btn" id="exJson">\u2B07 JSON</button><button class="btn" id="exCsv">\u2B07 CSV</button><button class="btn" id="exMd">\u2B07 Markdown</button><button class="btn" id="exCopy">Copy</button><button class="btn accent" id="exAi" title="Analyze extracted page data with STARAGENT AI">\u2728 Ask AI</button>' : ""}<input class="field-input" id="exFilter" placeholder="filter rows\u2026" style="width:160px;margin-left:auto" ${au.extracted != null ? "" : "disabled"}/></div><div id="exOut">${au.extracted != null ? "" : '<div class="ws-card"><div class="ws-empty">Choose what to extract from the target tab. Results can be filtered and exported as JSON, CSV or Markdown.</div></div>'}</div>`;
      const rowsOf = () => {
        const d = au.extracted;
        const k = au.extractKind;
        if (k === "links") return { cols: ["text", "href", "target", "rel"], rows: d.map((l) => [l.text, l.href, l.target, l.rel]) };
        if (k === "images") return { cols: ["src", "alt", "width", "height", "loading"], rows: d.map((i) => [i.src, i.alt, i.w, i.h, i.lazy]) };
        if (k === "headings") return { cols: ["level", "text", "id"], rows: d.map((h) => ["h" + h.level, h.text, h.id]) };
        if (k === "scripts") return { cols: ["src", "type", "async", "defer", "inline size"], rows: d.map((s) => [s.src, s.type, s.async, s.defer, s.inlineSize]) };
        if (k === "cookies") return { cols: ["name", "value", "domain", "path", "secure", "httpOnly", "sameSite", "expires"], rows: d.map((c) => [c.name, c.value, c.domain, c.path, c.secure, c.httpOnly, c.sameSite, c.expirationDate ? new Date(c.expirationDate * 1e3).toISOString() : "session"]) };
        if (k === "storage") return { cols: ["store", "key", "value"], rows: [...Object.entries(d.localStorage || {}).map(([a, b]) => ["local", a, b]), ...Object.entries(d.sessionStorage || {}).map(([a, b]) => ["session", a, b])] };
        if (k === "meta") return { cols: ["name", "content"], rows: [["title", d.title], ["url", d.url], ["canonical", d.canonical], ["lang", d.lang], ["charset", d.charset], ...Object.entries(d.meta || {})] };
        if (k === "forms") return { cols: ["form", "method", "action", "field", "type", "required"], rows: d.flatMap((f) => f.fields.map((x) => [f.name, f.method, f.action, x.name, x.type, x.required])) };
        return null;
      };
      const renderOut = () => {
        const out = body.querySelector("#exOut");
        const d = au.extracted;
        if (d == null) return;
        const filt = (body.querySelector("#exFilter")?.value || "").toLowerCase();
        const k = au.extractKind;
        if (k === "text") {
          out.innerHTML = `<div class="ws-note" style="margin-bottom:6px">${d.length.toLocaleString()} characters</div><div class="ws-pre" style="max-height:60vh">${escHtml(d.slice(0, 2e5))}</div>`;
          return;
        }
        if (k === "tables") {
          out.innerHTML = d.length ? d.map((t2, i) => `<div class="ws-card" style="margin-bottom:8px;overflow:auto"><h3>Table ${i + 1} (${t2.length} rows \xD7 ${t2[0]?.length || 0} cols)</h3><table class="md-table">${t2.slice(0, 200).map((r, ri) => `<tr>${r.map((c) => ri === 0 ? `<th>${escHtml(c)}</th>` : `<td>${escHtml(c)}</td>`).join("")}</tr>`).join("")}</table></div>`).join("") : '<div class="ws-empty">No tables</div>';
          return;
        }
        const t = rowsOf();
        if (!t) {
          out.innerHTML = `<div class="ws-pre">${escHtml(JSON.stringify(d, null, 2))}</div>`;
          return;
        }
        const rows = t.rows.filter((r) => !filt || r.join(" ").toLowerCase().includes(filt));
        out.innerHTML = `<div class="ws-note" style="margin-bottom:6px">${rows.length} row${rows.length === 1 ? "" : "s"}${filt ? ` (filtered from ${t.rows.length})` : ""}</div>` + table(t.cols.map((c) => ({ label: c, mono: /href|src|url|action/.test(c) })), rows.slice(0, 1e3).map((r) => ({ cells: r.map((c, ci) => {
          const s = c == null ? "" : String(c);
          if (/^https?:\/\//.test(s) && /href|src|url|action/.test(t.cols[ci])) return `<a href="${escAttr(s)}" target="_blank" rel="noopener">${escHtml(s.length > 90 ? s.slice(0, 87) + "\u2026" : s)}</a>`;
          if (k === "images" && ci === 0) return `<img src="${escAttr(s)}" style="max-width:48px;max-height:32px;vertical-align:middle;margin-right:6px" loading="lazy"/>${escHtml(s.length > 70 ? s.slice(0, 67) + "\u2026" : s)}`;
          return escHtml(s.length > 160 ? s.slice(0, 157) + "\u2026" : s);
        }) })), { empty: "Nothing found" });
      };
      body.querySelector("#exKind").onchange = (e) => {
        au.extractKind = e.target.value;
        au.extracted = null;
        renderExtract(body);
      };
      body.querySelector("#exRun").onclick = async () => {
        let data = null;
        if (au.extractKind === "cookies") {
          const url = targetTab()?.url;
          data = await new Promise((res) => {
            try {
              chrome.cookies.getAll({ url }, (c) => res(c || []));
            } catch (_) {
              res([]);
            }
          });
        } else {
          const r = await analyze(au.extractKind);
          if (!r?.ok) return showToast(r?.error || "Extraction failed");
          data = r.result;
        }
        au.extracted = data;
        renderExtract(body);
      };
      body.querySelector("#exFilter")?.addEventListener("input", renderOut);
      const name = () => `${hostOf(targetTab()?.url).replace(/[^\w.-]+/g, "_")}-${au.extractKind}-${Date.now()}`;
      const csvOf = () => {
        const t = rowsOf();
        const esc = (v) => {
          const s = String(v ?? "");
          return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
        };
        if (t) return t.cols.join(",") + "\n" + t.rows.map((r) => r.map(esc).join(",")).join("\n");
        if (au.extractKind === "tables") return au.extracted.map((tb) => tb.map((r) => r.map(esc).join(",")).join("\n")).join("\n\n");
        return typeof au.extracted === "string" ? au.extracted : JSON.stringify(au.extracted);
      };
      const mdOf = () => {
        const t = rowsOf();
        if (t) return `| ${t.cols.join(" | ")} |
|${t.cols.map(() => "---").join("|")}|
` + t.rows.map((r) => `| ${r.map((c) => String(c ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ")).join(" | ")} |`).join("\n");
        if (au.extractKind === "tables") return au.extracted.map((tb, i) => `### Table ${i + 1}

| ${tb[0].join(" | ")} |
|${tb[0].map(() => "---").join("|")}|
` + tb.slice(1).map((r) => `| ${r.join(" | ")} |`).join("\n")).join("\n\n");
        return typeof au.extracted === "string" ? au.extracted : "```json\n" + JSON.stringify(au.extracted, null, 2) + "\n```";
      };
      body.querySelector("#exJson")?.addEventListener("click", () => download(name() + ".json", JSON.stringify(au.extracted, null, 2), "application/json"));
      body.querySelector("#exCsv")?.addEventListener("click", () => download(name() + ".csv", csvOf(), "text/csv"));
      body.querySelector("#exMd")?.addEventListener("click", () => download(name() + ".md", mdOf(), "text/markdown"));
      body.querySelector("#exCopy")?.addEventListener("click", () => navigator.clipboard.writeText(mdOf()).then(() => showToast("Copied as Markdown")).catch(() => {
      }));
      body.querySelector("#exAi")?.addEventListener("click", () => {
        if (au.extracted == null) return;
        const raw = typeof au.extracted === "string" ? au.extracted : JSON.stringify(au.extracted, null, 2);
        sendPromptToAi(`Analyze this "${au.extractKind}" data extracted from ${targetTab()?.url || "the page"} and extract key structured insights, anomalies, or JSON/CSV summaries:

${raw.slice(0, 6e3)}`);
      });
      renderOut();
    }
    window.TDMAU = au;
    WS.automation = { getState: getAuState, startRecording, stopRecording, replay: replayRecording, stopPlayback, saveRecording, sendFlowToAi };
    WS.registerModule("automation", {
      async render(el) {
        const d = await storageGet(["__recordings"]);
        au.recordings = Array.isArray(d.__recordings) ? d.__recordings : [];
        await render(el);
        try {
          const st = await tabCmd("recorderStatus");
          au.recording = !!st?.result?.recording;
          if (au.recording) render(el);
        } catch (_) {
        }
      },
      onRefresh(el) {
        if (au.tab === "tabs" && !au.recording) refreshTabs().then(() => {
          if (WS.activeModule() === "automation" && au.tab === "tabs") renderTabs(el.querySelector("#auBody"));
        });
      }
    });
    WS.registerCommand({ id: "pick", label: "Pick a DOM element on the target tab", icon: "\u{1F3AF}", group: "Automation", run: async () => {
      WS.switchModule("automation");
      au.tab = "dom";
      await refreshTabs();
      const r = await tabCmd("pickerStart");
      showToast(r?.ok ? "Click an element on the page" : r?.error || "Picker unavailable");
    } });
    WS.registerCommand({ id: "shot", label: "Screenshot the target tab", icon: "\u{1F4F8}", group: "Automation", run: () => {
      au.tab = "screenshot";
      WS.switchModule("automation");
      setTimeout(() => au.host?.querySelector("#shotTake")?.click(), 400);
    } });
    WS.registerCommand({ id: "shot-full", label: "Full-page screenshot of the target tab", icon: "\u{1F9FE}", group: "Automation", run: () => {
      au.tab = "screenshot";
      WS.switchModule("automation");
      setTimeout(() => au.host?.querySelector("#shotFull")?.click(), 400);
    } });
    WS.registerCommand({ id: "record", label: "Start recording a workflow", icon: "\u23FA", group: "Automation", run: () => {
      au.tab = "recorder";
      WS.switchModule("automation");
      setTimeout(() => au.host?.querySelector("#recStart")?.click(), 400);
    } });
    WS.registerCommand({ id: "a11y", label: "Run accessibility scan on the target tab", icon: "\u267F", group: "Automation", run: () => {
      au.tab = "dom";
      WS.switchModule("automation");
      setTimeout(() => au.host?.querySelector("#auA11y")?.click(), 400);
    } });
    WS.registerCommand({ id: "tabs", label: "Open tabs overview", icon: "\u{1F5C2}", group: "Automation", run: () => {
      au.tab = "tabs";
      WS.switchModule("automation");
    } });
  })();
})();
