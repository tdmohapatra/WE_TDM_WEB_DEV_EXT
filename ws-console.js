(() => {
  // src/console/ts-strip.js
  function stripTypeScriptTypes(code) {
    const src = String(code || "");
    const strings = [];
    let out = src.replace(
      /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")/g,
      (m) => {
        const idx = strings.length;
        strings.push(m);
        return `STR${idx}`;
      }
    );
    out = out.replace(/^\s*(?:import|export)\s+type\s+[^;\n]+;?\s*$/gm, "");
    out = out.replace(/^\s*(?:export\s+)?interface\s+\w+(?:<[^>{]+>)?(?:\s+extends\s+[^{]+)?\s*\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}\s*;?/gm, "");
    out = out.replace(/^\s*(?:export\s+)?type\s+\w+(?:<[^>=\n]+>)?\s*=\s*[^;\n]+;?/gm, "");
    out = out.replace(/\b(function\s+\w+)\s*<[^>()\n]+>\s*\(/g, "$1(");
    out = out.replace(/\s+as\s+(?:const|[A-Za-z_$][\w$.]*(?:\s*<[^>\n]+>)?(?:\[\])*)/g, "");
    out = out.replace(
      /\b(const|let|var)\s+([A-Za-z_$][\w$]*)\s*:\s*[^=;\n]+(?=\s*=|\s*;|\s*$)/gm,
      "$1 $2"
    );
    out = out.replace(/\(([^()\n]*)\)/g, (_m, params) => {
      if (!params.includes(":")) return `(${params})`;
      const cleaned = params.split(",").map((p) => {
        const eqIdx = p.indexOf("=");
        const left = eqIdx >= 0 ? p.slice(0, eqIdx) : p;
        const right = eqIdx >= 0 ? p.slice(eqIdx) : "";
        const colonIdx = left.indexOf(":");
        if (colonIdx < 0) return p;
        const namePart = left.slice(0, colonIdx).replace(/\?$/, "");
        return namePart + right;
      }).join(",");
      return `(${cleaned})`;
    });
    out = out.replace(/\)\s*:\s*[A-Za-z_$][\w$.|<>\[\]\s,&?]*?(?=\s*(?:\{|=>))/g, ")");
    out = out.replace(/\u0001STR(\d+)\u0001/g, (_m, i) => strings[Number(i)]);
    return out;
  }
  var CONSOLE_SNIPPETS = [
    { group: "DOM", label: "$$('button')", desc: "All buttons on page", code: "$$('button').map(b => ({ text: b.innerText.trim(), id: b.id, disabled: b.disabled }))" },
    { group: "DOM", label: "Dropdowns", desc: "List all <select> options", code: "$$('select').map(s => ({ name: s.name || s.id, options: [...s.options].map(o => o.text) }))" },
    { group: "DOM", label: "Forms & Inputs", desc: "Inspect form fields", code: "$$('input,textarea,select').map(el => ({ tag: el.tagName, type: el.type, name: el.name || el.id, value: el.type === 'password' ? '***' : el.value }))" },
    { group: "API", label: "$lastApi", desc: "Inspect last captured API", code: "console.log($lastApi); $lastApi" },
    { group: "API", label: "fetch() JSON", desc: "Run live fetch in page", code: "await fetch('/api/health').then(r => r.json())" },
    { group: "Debug", label: "console.table", desc: "Tabulate page links", code: "console.table($$('a').slice(0, 15).map(a => ({ text: a.textContent.trim().slice(0, 30), href: a.href })))" },
    { group: "Debug", label: "Storage Dump", desc: "Inspect localStorage keys", code: "Object.keys(localStorage).map(k => ({ key: k, len: (localStorage.getItem(k) || '').length }))" },
    { group: "Debug", label: "Perf Timing", desc: "Navigation timing metrics", code: "const nav = performance.getEntriesByType('navigation')[0]; ({ ttfb: Math.round(nav.responseStart), domReady: Math.round(nav.domContentLoadedEventEnd), load: Math.round(nav.loadEventEnd) })" },
    { group: "TS", label: "Typed Helper", desc: "TypeScript interface demo", code: "interface Item { title: string; href: string }\nconst links: Item[] = $$('a').slice(0, 5).map(a => ({ title: a.textContent.trim(), href: a.href }));\nlinks" }
  ];
  var CONSOLE_SUGGESTIONS = [
    { token: "$$(selector)", detail: "Array of matching elements" },
    { token: "$(selector)", detail: "First matching element" },
    { token: "$lastApi", detail: "Most recent captured API request/response" },
    { token: "copy(value)", detail: "Copy JSON/string to clipboard" },
    { token: "console.table(rows)", detail: "Log tabular data" },
    { token: "document.querySelectorAll(", detail: "Query DOM nodes" },
    { token: "fetch(url, opts)", detail: "Make HTTP request in page context" },
    { token: "localStorage.getItem(", detail: "Read localStorage key" },
    { token: "performance.now()", detail: "High-res timer in ms" }
  ];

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

  // src/ws-console.js
  (function() {
    const WS = (
      /** @type {any} */
      window.TDMWS
    );
    if (!WS) return;
    const history = [];
    let histIdx = -1;
    let lang = "js";
    const entries = [];
    let customSnippets = [];
    const loadCustomSnippets = () => new Promise((resolve) => {
      try {
        globalThis.chrome?.storage?.local?.get("tdm_console_snippets", (d) => {
          customSnippets = Array.isArray(d?.tdm_console_snippets) ? d.tdm_console_snippets : [];
          resolve(customSnippets);
        });
      } catch (_) {
        resolve(customSnippets);
      }
    });
    const saveCustomSnippets = () => {
      try {
        globalThis.chrome?.storage?.local?.set({ tdm_console_snippets: customSnippets });
      } catch (_) {
      }
    };
    const sendBg = (msg) => new Promise((resolve) => {
      try {
        globalThis.chrome.runtime.sendMessage(
          msg,
          (r) => resolve(r || { ok: false, error: "No response" })
        );
      } catch (e) {
        resolve({ ok: false, error: String(e) });
      }
    });
    function renderConsole(host) {
      clearEl(host);
      const state = (
        /** @type {any} */
        window.TDM?.state || {}
      );
      const tabId = state.tabId;
      const lastApi = (state.all || []).find((r) => r.type === "fetch" || r.type === "xhr") || null;
      const langSelect = (
        /** @type {HTMLSelectElement} */
        el(
          "select",
          {
            class: "filter",
            id: "conLangSelect",
            "aria-label": "Console language",
            onChange: (e) => {
              lang = /** @type {'js' | 'ts'} */
              /** @type {HTMLSelectElement} */
              e.target.value;
            }
          },
          [
            el("option", { value: "js", selected: lang === "js", text: "JavaScript" }),
            el("option", { value: "ts", selected: lang === "ts", text: "TypeScript" })
          ]
        )
      );
      const aiPrompt = (
        /** @type {HTMLInputElement} */
        el("input", {
          type: "text",
          class: "field-input",
          id: "conAiPrompt",
          placeholder: 'Ask AI to generate JS/TS (e.g., "extract all table rows as JSON")\u2026',
          style: "flex:1;min-width:200px"
        })
      );
      const inputEl = (
        /** @type {HTMLTextAreaElement} */
        el("textarea", {
          id: "conInput",
          class: "con-editor",
          rows: "4",
          spellcheck: "false",
          placeholder: "Write JavaScript or TypeScript\u2026 (Enter to run on controlled tab, Shift+Enter for newline, \u2191/\u2193 history)"
        })
      );
      const suggestBox = el("div", { class: "con-suggest hidden", id: "conSuggest" });
      const logEl = el("div", { class: "con-log", id: "conLog" });
      async function runCode() {
        const raw = inputEl.value.trim();
        if (!raw) return;
        if (history[history.length - 1] !== raw) history.push(raw);
        histIdx = history.length;
        const jsCode = lang === "ts" ? stripTypeScriptTypes(raw) : raw;
        const targetTabId = (
          /** @type {any} */
          window.TDM?.state?.tabId
        );
        if (!targetTabId) {
          entries.push({ id: Date.now(), code: raw, lang, ok: false, error: "No active browser tab attached. Pick a tab from the header." });
          renderLog();
          return;
        }
        const lastApiSummary = lastApi ? {
          url: lastApi.url,
          method: lastApi.method,
          statusCode: lastApi.statusCode,
          responseBody: lastApi.responseBody ?? null
        } : null;
        const res = await sendBg({
          action: "execConsoleCode",
          tabId: targetTabId,
          code: jsCode,
          lastApi: lastApiSummary
        });
        entries.push({
          id: Date.now(),
          code: raw,
          lang,
          ok: Boolean(res?.ok),
          value: res?.value,
          logs: res?.logs || [],
          error: res?.error,
          elapsed: res?.elapsed
        });
        renderLog();
      }
      async function askAiToGenerate(promptText) {
        if (!promptText.trim()) return;
        const res = await sendBg({
          action: "aiCompletion",
          messages: [
            {
              role: "system",
              content: "Return ONLY executable JavaScript/TypeScript code (no markdown fences) for a browser page console. Built-in helpers available: $(sel), $$(sel), $lastApi, copy(val)."
            },
            { role: "user", content: promptText }
          ],
          temperature: 0.2
        });
        if (res?.ok && res.result?.reply) {
          const cleaned = String(res.result.reply).replace(/^```[\w]*\n?/, "").replace(/```$/, "").trim();
          inputEl.value = cleaned;
          inputEl.focus();
        } else {
          entries.push({
            id: Date.now(),
            code: `// AI: ${promptText}`,
            lang,
            ok: false,
            error: res?.error || "AI request failed. Configure an API key in STARAGENT settings."
          });
          renderLog();
        }
      }
      function updateSuggestions() {
        const val = inputEl.value;
        const token = val.split(/[\s;({]+/).pop() || "";
        if (!token || token.length < 1) {
          suggestBox.classList.add("hidden");
          return;
        }
        const matches = CONSOLE_SUGGESTIONS.filter(
          (s) => s.token.toLowerCase().includes(token.toLowerCase())
        ).slice(0, 5);
        if (!matches.length) {
          suggestBox.classList.add("hidden");
          return;
        }
        clearEl(suggestBox);
        for (const m of matches) {
          suggestBox.appendChild(
            el(
              "button",
              {
                type: "button",
                class: "con-suggest-item",
                onClick: () => {
                  inputEl.value = val.slice(0, val.length - token.length) + m.token;
                  suggestBox.classList.add("hidden");
                  inputEl.focus();
                }
              },
              [el("code", { text: m.token }), el("span", { class: "ws-note", text: m.detail })]
            )
          );
        }
        suggestBox.classList.remove("hidden");
      }
      function renderLog() {
        clearEl(logEl);
        if (!entries.length) {
          logEl.appendChild(
            el("div", {
              class: "ws-empty",
              text: `Ready on tab ${tabId ?? "\u2014"}. Pick a snippet above or write JS/TS below.`
            })
          );
          return;
        }
        for (const item of [...entries].reverse()) {
          const card = el("div", { class: `con-entry ${item.ok ? "is-ok" : "is-err"}` });
          card.appendChild(
            el("div", { class: "con-entry-head" }, [
              el("span", { class: "badge", text: item.lang.toUpperCase() }),
              el("code", { class: "con-entry-code", text: item.code }),
              el("span", {
                class: "ws-note",
                text: item.elapsed != null ? `${item.elapsed}ms` : ""
              })
            ])
          );
          if (item.logs && item.logs.length) {
            for (const l of item.logs) {
              card.appendChild(
                el("pre", {
                  class: "con-out-log",
                  text: `[${l.level}] ${typeof l.args === "string" ? l.args : JSON.stringify(l.args, null, 2)}`
                })
              );
            }
          }
          if (item.ok) {
            const formatted = item.value === void 0 ? "undefined" : typeof item.value === "string" ? item.value : JSON.stringify(item.value, null, 2);
            card.appendChild(el("pre", { class: "con-out-val", text: formatted }));
          } else {
            const errRow = el("div", { class: "con-err-row" }, [
              el("pre", { class: "con-out-err", text: item.error || "Execution failed" }),
              el("button", {
                type: "button",
                class: "btn accent",
                text: "\u2728 Fix with AI",
                onClick: () => askAiToGenerate(
                  `Fix this browser console error:
Code:
${item.code}
Error:
${item.error}`
                )
              })
            ]);
            card.appendChild(errRow);
          }
          logEl.appendChild(card);
        }
      }
      inputEl.addEventListener("input", updateSuggestions);
      inputEl.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          suggestBox.classList.add("hidden");
          runCode();
        } else if (e.key === "ArrowUp" && inputEl.selectionStart === 0 && history.length) {
          e.preventDefault();
          histIdx = Math.max(0, histIdx - 1);
          inputEl.value = history[histIdx] || "";
        } else if (e.key === "ArrowDown" && histIdx < history.length) {
          e.preventDefault();
          histIdx = Math.min(history.length, histIdx + 1);
          inputEl.value = histIdx === history.length ? "" : history[histIdx];
        } else if (e.key === "Escape") {
          suggestBox.classList.add("hidden");
        }
      });
      const snippetBar = el("div", { class: "con-snippets" });
      const renderSnippets = () => {
        clearEl(snippetBar);
        for (const s of CONSOLE_SNIPPETS) {
          snippetBar.appendChild(
            el("button", {
              type: "button",
              class: "btn con-snip-btn",
              title: s.desc,
              text: `${s.group}: ${s.label}`,
              onClick: () => {
                if (s.group === "TS") {
                  lang = "ts";
                  langSelect.value = "ts";
                }
                inputEl.value = s.code;
                inputEl.focus();
              }
            })
          );
        }
        for (const cs of customSnippets) {
          snippetBar.appendChild(
            el("span", { class: "con-custom-snip" }, [
              el("button", {
                type: "button",
                class: "btn con-snip-btn",
                title: cs.code.slice(0, 80),
                text: `\u2605 ${cs.name}`,
                onClick: () => {
                  lang = cs.lang || "js";
                  langSelect.value = lang;
                  inputEl.value = cs.code;
                  inputEl.focus();
                }
              }),
              el("button", {
                type: "button",
                class: "btn con-snip-btn",
                title: "Delete saved snippet",
                text: "\xD7",
                onClick: () => {
                  customSnippets = customSnippets.filter((x) => x.id !== cs.id);
                  saveCustomSnippets();
                  renderSnippets();
                }
              })
            ])
          );
        }
      };
      renderSnippets();
      loadCustomSnippets().then(() => renderSnippets());
      const toolbar = el("div", { class: "ws-toolbar" }, [
        langSelect,
        aiPrompt,
        el("button", {
          type: "button",
          class: "btn accent",
          text: "\u2728 AI Code",
          onClick: () => askAiToGenerate(aiPrompt.value)
        }),
        el("button", {
          type: "button",
          class: "btn",
          title: "Save current editor code as a reusable snippet",
          text: "\u{1F4BE} Save Snippet",
          onClick: () => {
            const code = inputEl.value.trim();
            if (!code) return;
            const name = (aiPrompt.value.trim() || code.split("\n")[0]).slice(0, 22);
            customSnippets.unshift({ id: String(Date.now()), name, lang, code });
            customSnippets = customSnippets.slice(0, 20);
            saveCustomSnippets();
            renderSnippets();
          }
        }),
        el("button", {
          type: "button",
          class: "btn",
          text: "Clear",
          onClick: () => {
            entries.length = 0;
            renderLog();
          }
        })
      ]);
      const editorWrap = el("div", { class: "con-editor-wrap" }, [
        inputEl,
        suggestBox,
        el("div", { class: "con-run-bar" }, [
          el("span", { class: "ws-note", text: "Helpers: $(sel), $$(sel), $lastApi, copy(val)" }),
          el("button", {
            type: "button",
            class: "btn accent",
            text: "\u25B6 Run on Tab",
            onClick: runCode
          })
        ])
      ]);
      const wrap = el("div", { class: "ws con-wrap" }, [toolbar, snippetBar, editorWrap, logEl]);
      host.appendChild(wrap);
      renderLog();
    }
    WS.registerModule("console", {
      title: "JS/TS Console",
      render: renderConsole,
      onShow: renderConsole
    });
  })();
})();
