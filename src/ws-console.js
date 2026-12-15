/* ── Interactive JS / TypeScript Console Module ── */
import { stripTypeScriptTypes, CONSOLE_SNIPPETS, CONSOLE_SUGGESTIONS } from './console/ts-strip.js';
import { el, clearEl } from './popup/dom.js';

(function () {
  const WS = /** @type {any} */ (window).TDMWS;
  if (!WS) return;

  /** @type {string[]} */
  const history = [];
  let histIdx = -1;
  /** @type {'js' | 'ts'} */
  let lang = 'js';
  /** @type {Array<{id:number, code:string, lang:string, ok:boolean, value?:any, logs?:any[], error?:string, elapsed?:number}>} */
  const entries = [];
  /** @type {Array<{id:string, name:string, lang:'js'|'ts', code:string}>} */
  let customSnippets = [];

  const loadCustomSnippets = () =>
    new Promise((resolve) => {
      try {
        /** @type {any} */ (globalThis).chrome?.storage?.local?.get('tdm_console_snippets', (/** @type {any} */ d) => {
          customSnippets = Array.isArray(d?.tdm_console_snippets) ? d.tdm_console_snippets : [];
          resolve(customSnippets);
        });
      } catch (_) {
        resolve(customSnippets);
      }
    });
  const saveCustomSnippets = () => {
    try {
      /** @type {any} */ (globalThis).chrome?.storage?.local?.set({ tdm_console_snippets: customSnippets });
    } catch (_) {}
  };

  /** @param {any} msg @returns {Promise<any>} */
  const sendBg = (msg) =>
    new Promise((resolve) => {
      try {
        /** @type {any} */ (globalThis).chrome.runtime.sendMessage(msg, (/** @type {any} */ r) =>
          resolve(r || { ok: false, error: 'No response' })
        );
      } catch (e) {
        resolve({ ok: false, error: String(e) });
      }
    });

  /** @param {HTMLElement} host */
  function renderConsole(host) {
    clearEl(host);

    const state = /** @type {any} */ (window).TDM?.state || {};
    const tabId = state.tabId;
    const lastApi = (state.all || []).find((/** @type {any} */ r) => r.type === 'fetch' || r.type === 'xhr') || null;

    // Header + Language & AI bar
    const langSelect = /** @type {HTMLSelectElement} */ (
      el(
        'select',
        {
          class: 'filter',
          id: 'conLangSelect',
          'aria-label': 'Console language',
          onChange: (/** @type {Event} */ e) => {
            lang = /** @type {'js' | 'ts'} */ (/** @type {HTMLSelectElement} */ (e.target).value);
          },
        },
        [
          el('option', { value: 'js', selected: lang === 'js', text: 'JavaScript' }),
          el('option', { value: 'ts', selected: lang === 'ts', text: 'TypeScript' }),
        ]
      )
    );

    const aiPrompt = /** @type {HTMLInputElement} */ (
      el('input', {
        type: 'text',
        class: 'field-input',
        id: 'conAiPrompt',
        placeholder: 'Ask AI to generate JS/TS (e.g., "extract all table rows as JSON")…',
        style: 'flex:1;min-width:200px',
      })
    );

    const inputEl = /** @type {HTMLTextAreaElement} */ (
      el('textarea', {
        id: 'conInput',
        class: 'con-editor',
        rows: '4',
        spellcheck: 'false',
        placeholder: 'Write JavaScript or TypeScript… (Enter to run on controlled tab, Shift+Enter for newline, ↑/↓ history)',
      })
    );

    const suggestBox = el('div', { class: 'con-suggest hidden', id: 'conSuggest' });
    const logEl = el('div', { class: 'con-log', id: 'conLog' });

    async function runCode() {
      const raw = inputEl.value.trim();
      if (!raw) return;
      if (history[history.length - 1] !== raw) history.push(raw);
      histIdx = history.length;

      const jsCode = lang === 'ts' ? stripTypeScriptTypes(raw) : raw;
      const targetTabId = /** @type {any} */ (window).TDM?.state?.tabId;
      if (!targetTabId) {
        entries.push({ id: Date.now(), code: raw, lang, ok: false, error: 'No active browser tab attached. Pick a tab from the header.' });
        renderLog();
        return;
      }

      const lastApiSummary = lastApi
        ? {
            url: lastApi.url,
            method: lastApi.method,
            statusCode: lastApi.statusCode,
            responseBody: lastApi.responseBody ?? null,
          }
        : null;

      const res = await sendBg({
        action: 'execConsoleCode',
        tabId: targetTabId,
        code: jsCode,
        lastApi: lastApiSummary,
      });

      entries.push({
        id: Date.now(),
        code: raw,
        lang,
        ok: Boolean(res?.ok),
        value: res?.value,
        logs: res?.logs || [],
        error: res?.error,
        elapsed: res?.elapsed,
      });
      renderLog();
    }

    /** @param {string} promptText */
    async function askAiToGenerate(promptText) {
      if (!promptText.trim()) return;
      const res = await sendBg({
        action: 'aiCompletion',
        messages: [
          {
            role: 'system',
            content:
              'Return ONLY executable JavaScript/TypeScript code (no markdown fences) for a browser page console. Built-in helpers available: $(sel), $$(sel), $lastApi, copy(val).',
          },
          { role: 'user', content: promptText },
        ],
        temperature: 0.2,
      });
      if (res?.ok && res.result?.reply) {
        const cleaned = String(res.result.reply)
          .replace(/^```[\w]*\n?/, '')
          .replace(/```$/, '')
          .trim();
        inputEl.value = cleaned;
        inputEl.focus();
      } else {
        entries.push({
          id: Date.now(),
          code: `// AI: ${promptText}`,
          lang,
          ok: false,
          error: res?.error || 'AI request failed. Configure an API key in STARAGENT settings.',
        });
        renderLog();
      }
    }

    function updateSuggestions() {
      const val = inputEl.value;
      const token = val.split(/[\s;({]+/).pop() || '';
      if (!token || token.length < 1) {
        suggestBox.classList.add('hidden');
        return;
      }
      const matches = CONSOLE_SUGGESTIONS.filter((s) =>
        s.token.toLowerCase().includes(token.toLowerCase())
      ).slice(0, 5);
      if (!matches.length) {
        suggestBox.classList.add('hidden');
        return;
      }
      clearEl(suggestBox);
      for (const m of matches) {
        suggestBox.appendChild(
          el(
            'button',
            {
              type: 'button',
              class: 'con-suggest-item',
              onClick: () => {
                inputEl.value = val.slice(0, val.length - token.length) + m.token;
                suggestBox.classList.add('hidden');
                inputEl.focus();
              },
            },
            [el('code', { text: m.token }), el('span', { class: 'ws-note', text: m.detail })]
          )
        );
      }
      suggestBox.classList.remove('hidden');
    }

    function renderLog() {
      clearEl(logEl);
      if (!entries.length) {
        logEl.appendChild(
          el('div', {
            class: 'ws-empty',
            text: `Ready on tab ${tabId ?? '—'}. Pick a snippet above or write JS/TS below.`,
          })
        );
        return;
      }
      for (const item of [...entries].reverse()) {
        const card = el('div', { class: `con-entry ${item.ok ? 'is-ok' : 'is-err'}` });
        card.appendChild(
          el('div', { class: 'con-entry-head' }, [
            el('span', { class: 'badge', text: item.lang.toUpperCase() }),
            el('code', { class: 'con-entry-code', text: item.code }),
            el('span', {
              class: 'ws-note',
              text: item.elapsed != null ? `${item.elapsed}ms` : '',
            }),
          ])
        );
        if (item.logs && item.logs.length) {
          for (const l of item.logs) {
            card.appendChild(
              el('pre', {
                class: 'con-out-log',
                text: `[${l.level}] ${typeof l.args === 'string' ? l.args : JSON.stringify(l.args, null, 2)}`,
              })
            );
          }
        }
        if (item.ok) {
          const formatted =
            item.value === undefined
              ? 'undefined'
              : typeof item.value === 'string'
                ? item.value
                : JSON.stringify(item.value, null, 2);
          card.appendChild(el('pre', { class: 'con-out-val', text: formatted }));
        } else {
          const errRow = el('div', { class: 'con-err-row' }, [
            el('pre', { class: 'con-out-err', text: item.error || 'Execution failed' }),
            el('button', {
              type: 'button',
              class: 'btn accent',
              text: '✨ Fix with AI',
              onClick: () =>
                askAiToGenerate(
                  `Fix this browser console error:\nCode:\n${item.code}\nError:\n${item.error}`
                ),
            }),
          ]);
          card.appendChild(errRow);
        }
        logEl.appendChild(card);
      }
    }

    inputEl.addEventListener('input', updateSuggestions);
    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        suggestBox.classList.add('hidden');
        runCode();
      } else if (e.key === 'ArrowUp' && inputEl.selectionStart === 0 && history.length) {
        e.preventDefault();
        histIdx = Math.max(0, histIdx - 1);
        inputEl.value = history[histIdx] || '';
      } else if (e.key === 'ArrowDown' && histIdx < history.length) {
        e.preventDefault();
        histIdx = Math.min(history.length, histIdx + 1);
        inputEl.value = histIdx === history.length ? '' : history[histIdx];
      } else if (e.key === 'Escape') {
        suggestBox.classList.add('hidden');
      }
    });

    // Snippet pills (built-in + saved custom snippets)
    const snippetBar = el('div', { class: 'con-snippets' });
    const renderSnippets = () => {
      clearEl(snippetBar);
      for (const s of CONSOLE_SNIPPETS) {
        snippetBar.appendChild(
          el('button', {
            type: 'button',
            class: 'btn con-snip-btn',
            title: s.desc,
            text: `${s.group}: ${s.label}`,
            onClick: () => {
              if (s.group === 'TS') {
                lang = 'ts';
                langSelect.value = 'ts';
              }
              inputEl.value = s.code;
              inputEl.focus();
            },
          })
        );
      }
      for (const cs of customSnippets) {
        snippetBar.appendChild(
          el('span', { class: 'con-custom-snip' }, [
            el('button', {
              type: 'button',
              class: 'btn con-snip-btn',
              title: cs.code.slice(0, 80),
              text: `★ ${cs.name}`,
              onClick: () => {
                lang = cs.lang || 'js';
                langSelect.value = lang;
                inputEl.value = cs.code;
                inputEl.focus();
              },
            }),
            el('button', {
              type: 'button',
              class: 'btn con-snip-btn',
              title: 'Delete saved snippet',
              text: '×',
              onClick: () => {
                customSnippets = customSnippets.filter((x) => x.id !== cs.id);
                saveCustomSnippets();
                renderSnippets();
              },
            }),
          ])
        );
      }
    };
    renderSnippets();
    loadCustomSnippets().then(() => renderSnippets());

    const toolbar = el('div', { class: 'ws-toolbar' }, [
      langSelect,
      aiPrompt,
      el('button', {
        type: 'button',
        class: 'btn accent',
        text: '✨ AI Code',
        onClick: () => askAiToGenerate(aiPrompt.value),
      }),
      el('button', {
        type: 'button',
        class: 'btn',
        title: 'Save current editor code as a reusable snippet',
        text: '💾 Save Snippet',
        onClick: () => {
          const code = inputEl.value.trim();
          if (!code) return;
          const name = (aiPrompt.value.trim() || code.split('\n')[0]).slice(0, 22);
          customSnippets.unshift({ id: String(Date.now()), name, lang, code });
          customSnippets = customSnippets.slice(0, 20);
          saveCustomSnippets();
          renderSnippets();
        },
      }),
      el('button', {
        type: 'button',
        class: 'btn',
        text: 'Clear',
        onClick: () => {
          entries.length = 0;
          renderLog();
        },
      }),
    ]);

    const editorWrap = el('div', { class: 'con-editor-wrap' }, [
      inputEl,
      suggestBox,
      el('div', { class: 'con-run-bar' }, [
        el('span', { class: 'ws-note', text: 'Helpers: $(sel), $$(sel), $lastApi, copy(val)' }),
        el('button', {
          type: 'button',
          class: 'btn accent',
          text: '▶ Run on Tab',
          onClick: runCode,
        }),
      ]),
    ]);

    const wrap = el('div', { class: 'ws con-wrap' }, [toolbar, snippetBar, editorWrap, logEl]);
    host.appendChild(wrap);
    renderLog();
  }

  WS.registerModule('console', {
    title: 'JS/TS Console',
    render: renderConsole,
    onShow: renderConsole,
  });
})();
