/* ── Operator Mode UI: Top Tab Switcher, Interactive Element Cards & Image Grid ── */
import { el, clearEl } from '../popup/dom.js';
import { isSafeImageUrl } from './markdown.js';

/**
 * Trigger browser download of formatted JSON text.
 * @param {string} filename
 * @param {any} data
 */
function downloadJsonFile(filename, data) {
  const txt = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
  const a = document.createElement('a');
  const url = URL.createObjectURL(new Blob([txt], { type: 'application/json' }));
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Copy stringified text to clipboard cleanly.
 * @param {any} data
 */
function copyJsonText(data) {
  const txt = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
  navigator.clipboard?.writeText(txt).catch(() => {});
}

/**
 * Parse JSON safely if string, returning raw value on failure.
 * @param {any} val
 */
function tryParseJson(val) {
  if (typeof val !== 'string') return val;
  try { return JSON.parse(val); } catch (_) { return val; }
}

/**
 * @param {(msg:any) => Promise<any>} sendBg
 * @param {() => number | null} getTabId
 * @param {(id:number | null) => void} setTabId
 * @param {HTMLElement} tabBarEl
 */
export function createTabBarController(sendBg, getTabId, setTabId, tabBarEl) {
  /** @type {Array<{id:number, title:string, url:string, active?:boolean}>} */
  let cachedTabs = [];
  let lastFingerprint = '';

  async function refresh() {
    const res = await sendBg({ action: 'listTabs' });
    if (!res?.ok || !Array.isArray(res.tabs)) return cachedTabs;
    cachedTabs = res.tabs;
    const prevId = getTabId();
    const stillOpen = prevId != null && cachedTabs.some((t) => t.id === prevId);
    const currentId = stillOpen ? prevId : (cachedTabs.find((t) => t.active)?.id ?? cachedTabs[0]?.id ?? null);
    if (currentId !== prevId) setTabId(currentId);

    const fp = `${currentId}|` + cachedTabs.map((t) => `${t.id}:${t.title || ''}:${t.url || ''}`).join('|');
    if (fp === lastFingerprint) return cachedTabs;
    lastFingerprint = fp;

    clearEl(tabBarEl);
    if (!cachedTabs.length) {
      tabBarEl.appendChild(el('span', { class: 'gcb-tab-empty', text: 'No inspectable http(s) tabs open' }));
      return cachedTabs;
    }

    for (const t of cachedTabs) {
      const isCtrl = t.id === currentId;
      let host = '';
      try { host = new URL(t.url).hostname.replace(/^www\./, ''); } catch (_) {}
      const label = (t.title || host || `Tab ${t.id}`).slice(0, 22);
      const pill = el('div', {
        class: `gcb-tab-pill ${isCtrl ? 'active' : ''}`,
        title: `${t.title || ''}\n${t.url || ''}`,
      });
      const switchBtn = el(
        'button',
        {
          type: 'button',
          class: 'gcb-tab-switch',
          'aria-label': `Control tab ${t.title || t.id}`,
          onClick: async () => {
            setTabId(t.id);
            await sendBg({ action: 'switchTab', tabId: t.id });
            refresh();
          },
        },
        [
          el('span', { class: `gcb-tab-dot ${isCtrl ? 'live' : ''}` }),
          el('span', { class: 'gcb-tab-title', text: label }),
        ]
      );
      const closeBtn = el('button', {
        type: 'button',
        class: 'gcb-tab-x',
        title: 'Close tab',
        'aria-label': `Close tab ${t.title || t.id}`,
        text: '×',
        onClick: async (/** @type {Event} */ e) => {
          e.stopPropagation();
          await sendBg({ action: 'closeTab', tabId: t.id });
          if (getTabId() === t.id) setTabId(null);
          setTimeout(refresh, 150);
        },
      });
      pill.appendChild(switchBtn);
      pill.appendChild(closeBtn);
      tabBarEl.appendChild(pill);
    }
    return cachedTabs;
  }

  return { refresh, getTabs: () => cachedTabs };
}

/**
 * Suggest a smart sample value for auto-filling a textbox/textarea based on field hints.
 * @param {{ tag?: string, type?: string, label?: string, selector?: string }} item
 * @returns {string}
 */
export function smartSampleValue(item) {
  const hint = `${item.type || ''} ${item.label || ''} ${item.selector || ''}`.toLowerCase();
  if (/email|e-mail/.test(hint)) return 'qa.user@example.com';
  if (/phone|mobile|tel|contact/.test(hint)) return '+1-555-019-2834';
  if (/url|website|link/.test(hint)) return 'https://example.com';
  if (/date/.test(hint)) return '2026-12-13';
  if (/number|qty|amount|age|zip|code/.test(hint)) return '42';
  if (/search|query|find/.test(hint)) return 'dashboard';
  if (/first.?name/.test(hint)) return 'Alex';
  if (/last.?name/.test(hint)) return 'Morgan';
  if (/name|user/.test(hint)) return 'Alex Morgan';
  if (item.tag === 'textarea' || /comment|message|note|desc/.test(hint)) return 'Automated test note from STARAGENT.';
  return 'Sample text';
}

/**
 * Render interactive element cards (dropdowns, buttons, searchboxes, textboxes, links) in chat.
 * @param {HTMLElement} streamEl
 * @param {string} kind
 * @param {Array<any>} items
 * @param {number} tabId
 * @param {(msg:any) => Promise<any>} sendBg
 * @param {() => void} scrollFn
 */
export function appendOperatorElementsCard(streamEl, kind, items, tabId, sendBg, scrollFn) {
  const wrap = el('div', { class: 'gcb-msg bot' });
  const box = el('div', { class: 'gcb-op-card-list' });
  const filterInp = /** @type {HTMLInputElement} */ (
    el('input', {
      type: 'text',
      class: 'gcb-op-input',
      placeholder: `Filter ${kind}…`,
      style: 'max-width:140px;padding:2px 7px;font-size:0.68rem',
    })
  );
  box.appendChild(
    el('div', { class: 'gcb-op-card-head' }, [
      el('strong', { text: `🧭 Found ${items.length} ${kind}` }),
      el('div', { style: 'display:flex;gap:6px;align-items:center' }, [
        items.length > 5 ? filterInp : null,
        el('button', {
          type: 'button',
          class: 'gcb-img-btn',
          title: `Export all ${items.length} ${kind} as JSON`,
          text: '⬇ JSON',
          onClick: () => downloadJsonFile(`${kind}-${Date.now()}.json`, items),
        }),
        el('span', { class: 'gcb-usage-pill', text: '🖥️ Interactive' }),
      ]),
    ])
  );

  const listWrap = el('div', { style: 'display:flex;flex-direction:column;gap:8px' });
  /** @param {any} item */
  const clickAndReveal = async (item) => {
    const res = await sendBg({ action: 'operatorElementAction', tabId, op: 'click', selector: item.clickSelector || item.selector });
    if (res?.ok && res.revealedJson != null) {
      appendOperatorJsonResultCard(
        streamEl,
        { title: `Revealed JSON (${item.label || item.tag})`, path: '$', matches: [res.revealedJson], sourceUrl: item.selector },
        scrollFn
      );
    } else if (res?.ok && res.revealedText) {
      appendOperatorRevealedCard(streamEl, item.label || item.selector, res.revealedText, scrollFn);
    }
    return res;
  };
  /** @param {string} q */
  const renderItems = (q) => {
    clearEl(listWrap);
    const ql = q.trim().toLowerCase();
    const matched = ql
      ? items.filter((it) =>
          `${it.label || ''} ${it.href || ''} ${it.selector || ''}`.toLowerCase().includes(ql)
        )
      : items;
    if (!matched.length) {
      listWrap.appendChild(el('div', { class: 'gcb-op-empty', text: `No matching ${kind} found.` }));
      return;
    }
    for (const item of matched.slice(0, ql ? 120 : 60)) {
      const card = el('div', { class: 'gcb-op-el-card' });
      const titleRow = el('div', { class: 'gcb-op-el-top' }, [
        el('span', { class: 'gcb-op-tag', text: `<${item.tag}>` }),
        el('span', { class: 'gcb-op-lbl', text: item.label || item.selector }),
        el('button', {
          type: 'button',
          class: 'gcb-img-btn',
          title: 'Inspect full attributes, styles, ARIA & XPath',
          text: '🔎 Details',
          onClick: async () => {
            const dRes = await sendBg({ action: 'operatorInspectElement', tabId, query: item.selector });
            if (dRes?.ok && dRes.element) {
              appendOperatorElementDetailCard(streamEl, dRes.element, tabId, sendBg, scrollFn);
            }
          },
        }),
        el('button', {
          type: 'button',
          class: 'gcb-img-btn',
          title: 'Highlight element on page',
          text: '🎯 Highlight',
          onClick: () => sendBg({ action: 'operatorElementAction', tabId, op: 'highlight', selector: item.selector }),
        }),
      ]);
      card.appendChild(titleRow);
      card.appendChild(
        el('code', {
          class: 'gcb-op-sel',
          text: item.href ? `${item.href} · ${item.selector}` : item.selector,
        })
      );

      const controls = el('div', { class: 'gcb-op-el-ctrl' });
      if (item.tag === 'select' && Array.isArray(item.options) && item.options.length) {
        const sel = /** @type {HTMLSelectElement} */ (
          el('select', { class: 'gcb-op-select', 'aria-label': item.label || 'Select option' })
        );
        for (const o of item.options) {
          sel.appendChild(el('option', { value: o.value, selected: o.selected, text: o.text || o.value }));
        }
        sel.addEventListener('change', () => {
          sendBg({ action: 'operatorElementAction', tabId, op: 'select', selector: item.selector, value: sel.value });
        });
        controls.appendChild(sel);
      } else if (item.type === 'checkbox' || item.type === 'radio' || kind === 'checkboxes') {
        const chk = /** @type {HTMLInputElement} */ (
          el('input', {
            type: item.type === 'radio' ? 'radio' : 'checkbox',
            checked: Boolean(item.checked),
            'aria-label': item.label || 'Toggle',
          })
        );
        const stateLbl = el('span', { class: 'ws-note', text: item.checked ? 'Checked' : 'Unchecked' });
        chk.addEventListener('change', async () => {
          await sendBg({ action: 'operatorElementAction', tabId, op: 'toggle', selector: item.selector });
          stateLbl.textContent = chk.checked ? 'Checked' : 'Unchecked';
        });
        controls.appendChild(chk);
        controls.appendChild(stateLbl);
      } else if (item.tag === 'input' || item.tag === 'textarea') {
        const inp = /** @type {HTMLInputElement | HTMLTextAreaElement} */ (
          el(item.tag === 'textarea' ? 'textarea' : 'input', {
            type: item.tag === 'textarea' ? undefined : 'text',
            rows: item.tag === 'textarea' ? '2' : undefined,
            class: 'gcb-op-input',
            value: item.value || '',
            placeholder: `Type value for ${item.label}…`,
          })
        );
        const autoFillBtn = el('button', {
          type: 'button',
          class: 'gcb-img-btn',
          title: 'Auto-fill smart sample value onto page',
          text: '⚡ Auto-Fill',
          onClick: async () => {
            const val = smartSampleValue(item);
            inp.value = val;
            await sendBg({ action: 'operatorElementAction', tabId, op: 'fill', selector: item.selector, value: val });
          },
        });
        const fillBtn = el('button', {
          type: 'button',
          class: 'gcb-img-btn',
          text: '✏️ Fill',
          onClick: () =>
            sendBg({ action: 'operatorElementAction', tabId, op: 'fill', selector: item.selector, value: inp.value }),
        });
        const searchBtn = el('button', {
          type: 'button',
          class: 'gcb-img-btn',
          title: item.relatedButtonSelector
            ? `Fill & click related button (${item.relatedButtonLabel || 'Search'})`
            : 'Fill & submit',
          text: `🔍 ${item.relatedButtonLabel ? item.relatedButtonLabel.slice(0, 14) : 'Search'}`,
          onClick: async () => {
            const val = inp.value || smartSampleValue(item);
            inp.value = val;
            await sendBg({ action: 'operatorElementAction', tabId, op: 'fill', selector: item.selector, value: val });
            if (item.relatedButtonSelector) {
              await sendBg({ action: 'operatorElementAction', tabId, op: 'click', selector: item.relatedButtonSelector });
            } else {
              await sendBg({ action: 'operatorElementAction', tabId, op: 'submit', selector: item.selector });
            }
          },
        });
        controls.appendChild(inp);
        controls.appendChild(autoFillBtn);
        controls.appendChild(fillBtn);
        controls.appendChild(searchBtn);
      } else if (item.tag === 'a') {
        const hrefOk = /^https?:\/\//i.test(item.href || '');
        if (hrefOk) {
          controls.appendChild(
            el('a', {
              href: item.href,
              target: '_blank',
              rel: 'noopener noreferrer',
              class: 'gcb-img-btn',
              text: '🔗 Open',
            })
          );
        }
        controls.appendChild(
          el('button', {
            type: 'button',
            class: 'gcb-img-btn',
            text: '📋 Copy',
            onClick: () => { navigator.clipboard?.writeText(item.href || item.selector).catch(() => {}); },
          })
        );
        controls.appendChild(
          el('button', {
            type: 'button',
            class: 'gcb-img-btn',
            text: '👆 Click',
            onClick: () => clickAndReveal(item),
          })
        );
      } else {
        controls.appendChild(
          el('button', {
            type: 'button',
            class: 'gcb-img-btn',
            text: '👆 Click',
            onClick: () => clickAndReveal(item),
          })
        );
      }
      const saveStepBtn = el('button', {
        type: 'button',
        class: 'gcb-img-btn',
        title: 'Save as step in Automation Studio',
        text: '💾 Step',
        onClick: () => {
          const win = /** @type {any} */ (window);
          if (win.TDMAU && Array.isArray(win.TDMAU.steps)) {
            const type = item.tag === 'select' ? 'select' : (item.tag === 'input' || item.tag === 'textarea') ? 'fill' : 'click';
            win.TDMAU.steps.push({
              enabled: true,
              type,
              selector: item.selector,
              label: `Op: ${item.label || item.tag}`,
              ts: Date.now(),
            });
            win.TDM?.emit?.('automationState', win.TDMWS?.automation?.getState?.());
            saveStepBtn.textContent = '✓ Saved';
          }
        },
      });
      controls.appendChild(saveStepBtn);
      card.appendChild(controls);
      listWrap.appendChild(card);
    }
    if (!ql && items.length > 60) {
      const showMoreBtn = el('button', {
        type: 'button',
        class: 'gcb-img-btn',
        text: `Show all ${items.length} ${kind}`,
        onClick: () => {
          clearEl(listWrap);
          for (const item of items) {
            const c = el('div', { class: 'gcb-op-el-card' }, [
              el('div', { class: 'gcb-op-el-top' }, [
                el('span', { class: 'gcb-op-tag', text: `<${item.tag}>` }),
                el('span', { class: 'gcb-op-lbl', text: item.label || item.selector }),
                el('button', {
                  type: 'button',
                  class: 'gcb-img-btn',
                  text: '👆 Click',
                  onClick: () => clickAndReveal(item),
                }),
              ]),
              el('code', { class: 'gcb-op-sel', text: item.href ? `${item.href} · ${item.selector}` : item.selector }),
            ]);
            listWrap.appendChild(c);
          }
        },
      });
      listWrap.appendChild(showMoreBtn);
    }
  };

  renderItems('');
  filterInp.addEventListener('input', () => renderItems(filterInp.value));
  box.appendChild(listWrap);

  wrap.appendChild(box);
  streamEl.appendChild(wrap);
  scrollFn();
}


/**
 * Render a medium-thumbnail image gallery with Preview modal, Download, and Copy URL.
 * @param {HTMLElement} streamEl
 * @param {ShadowRoot} shadow
 * @param {Array<{src:string, alt?:string, width?:number, height?:number, kind?:string}>} images
 * @param {() => void} scrollFn
 */
export function appendOperatorImagesCard(streamEl, shadow, images, scrollFn) {
  const safeImgs = images.filter((im) => isSafeImageUrl(im.src)).slice(0, 36);
  const wrap = el('div', { class: 'gcb-msg bot' });
  const box = el('div', { class: 'gcb-op-card-list' });
  box.appendChild(
    el('div', { class: 'gcb-op-card-head' }, [
      el('strong', { text: `🖼️ Found ${images.length} image(s) (showing ${safeImgs.length})` }),
      el('div', { style: 'display:flex;gap:4px;align-items:center' }, [
        safeImgs.length
          ? el('button', {
              type: 'button',
              class: 'gcb-img-btn',
              title: 'Export image list JSON & trigger downloads',
              text: '⬇ Download All',
              onClick: () => {
                const manifest = JSON.stringify(safeImgs.map((im) => ({ src: im.src, alt: im.alt || '', width: im.width || 0, height: im.height || 0 })), null, 2);
                const a = document.createElement('a');
                a.href = URL.createObjectURL(new Blob([manifest], { type: 'application/json' }));
                a.download = `images-${Date.now()}.json`;
                a.click();
                URL.revokeObjectURL(a.href);
              },
            })
          : null,
        el('span', { class: 'gcb-usage-pill', text: '🖥️ Local · 0 tok' }),
      ]),
    ])
  );

  if (!safeImgs.length) {
    box.appendChild(el('div', { class: 'gcb-op-empty', text: 'No displayable images found on this page.' }));
  } else {
    const grid = el('div', { class: 'gcb-op-img-grid' });
    for (const im of safeImgs) {
      const tile = el('div', { class: 'gcb-op-img-tile' });
      const thumb = el('img', {
        src: im.src,
        alt: im.alt || 'Page image',
        loading: 'lazy',
        class: 'gcb-op-img-thumb',
      });
      const meta = el('div', {
        class: 'gcb-op-img-meta',
        text: im.width && im.height ? `${im.width}×${im.height}` : im.kind || 'img',
      });
      const actions = el('div', { class: 'gcb-op-img-acts' }, [
        el('button', {
          type: 'button',
          class: 'gcb-img-btn',
          title: 'Preview image',
          text: '👁️',
          onClick: () => {
            const modal = el('div', { class: 'gcb-lightbox open' }, [
              el('div', { class: 'gcb-lightbox-inner' }, [
                el('img', { src: im.src, alt: im.alt || 'Preview' }),
                el('div', { class: 'gcb-lightbox-bar' }, [
                  el('span', { text: im.alt || `${im.width || '?'}×${im.height || '?'}` }),
                  el('button', {
                    type: 'button',
                    class: 'gcb-img-btn',
                    text: '✕ Close',
                    onClick: () => modal.remove(),
                  }),
                ]),
              ]),
            ]);
            modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
            (shadow.getElementById('gcbPanel') || shadow).appendChild(modal);
          },
        }),
        el('a', {
          href: im.src,
          download: (im.alt || 'image').replace(/[^a-z0-9_-]/gi, '_').slice(0, 30) || 'image',
          target: '_blank',
          rel: 'noopener noreferrer',
          class: 'gcb-img-btn',
          title: 'Download image',
          text: '⬇',
        }),
        el('button', {
          type: 'button',
          class: 'gcb-img-btn',
          title: 'Copy image URL',
          text: '📋',
          onClick: () => { navigator.clipboard?.writeText(im.src).catch(() => {}); },
        }),
      ]);
      tile.appendChild(thumb);
      tile.appendChild(meta);
      tile.appendChild(actions);
      grid.appendChild(tile);
    }
    box.appendChild(grid);
  }

  wrap.appendChild(box);
  streamEl.appendChild(wrap);
  scrollFn();
}

/**
 * Inspect GraphQL payload from request body (query/mutation + operationName).
 * @param {any} api
 * @returns {{ opType: string, opName: string } | null}
 */
export function parseGraphqlInfo(api) {
  const raw = api?.requestBody;
  if (!raw) return null;
  try {
    const obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const queryStr = typeof obj?.query === 'string' ? obj.query.trim() : '';
    if (!queryStr) return null;
    const opType = /^mutation\b/i.test(queryStr) ? 'mutation' : /^subscription\b/i.test(queryStr) ? 'subscription' : 'query';
    const nameMatch = queryStr.match(/^(?:query|mutation|subscription)\s+([A-Za-z0-9_]+)/i);
    const opName = obj?.operationName || nameMatch?.[1] || 'GraphQL';
    return { opType, opName: String(opName) };
  } catch (_) {
    return null;
  }
}

/**
 * Render a reusable JSON action bar (Copy JSON, Download .json, and live JSONPath filter).
 * @param {() => any} getData
 * @param {HTMLElement} outputPre
 * @param {string} filePrefix
 * @param {HTMLElement} [summaryEl]
 */
function buildJsonToolsBar(getData, outputPre, filePrefix, summaryEl) {
  const jpInput = /** @type {HTMLInputElement} */ (
    el('input', {
      type: 'text',
      class: 'gcb-op-input',
      placeholder: 'JSONPath e.g. $.data[*] or $..id',
      style: 'flex:1;min-width:120px;padding:2px 7px;font-size:0.66rem;font-family:monospace',
    })
  );
  const applyJp = () => {
    const q = jpInput.value.trim();
    const raw = getData();
    const parsed = tryParseJson(raw);
    if (!q) {
      const fullTxt = typeof parsed === 'string' ? parsed : JSON.stringify(parsed, null, 2);
      outputPre.textContent = (fullTxt || '(empty)').slice(0, 4000);
      if (summaryEl && summaryEl.dataset.baseTitle) summaryEl.textContent = summaryEl.dataset.baseTitle;
      return;
    }
    const aiOp = /** @type {any} */ (globalThis).TDM_AI_OP;
    if (!aiOp?.evalJsonPath || parsed == null || typeof parsed !== 'object') {
      outputPre.textContent = '⚠️ JSONPath requires a valid JSON object or array.';
      return;
    }
    try {
      const hits = aiOp.evalJsonPath(parsed, q);
      const displayVal = hits.length === 1 ? hits[0] : hits;
      if (summaryEl) {
        if (!summaryEl.dataset.baseTitle) summaryEl.dataset.baseTitle = summaryEl.textContent || '';
        summaryEl.textContent = `${summaryEl.dataset.baseTitle} · JSONPath (${hits.length} match${hits.length === 1 ? '' : 'es'})`;
      }
      outputPre.textContent = JSON.stringify(displayVal, null, 2).slice(0, 4000);
    } catch (err) {
      outputPre.textContent = `⚠️ ${err instanceof Error ? err.message : String(err)}`;
    }
  };
  jpInput.addEventListener('input', applyJp);

  const getActiveExport = () => {
    const q = jpInput.value.trim();
    const parsed = tryParseJson(getData());
    const aiOp = /** @type {any} */ (globalThis).TDM_AI_OP;
    if (q && aiOp?.evalJsonPath && parsed && typeof parsed === 'object') {
      try {
        const hits = aiOp.evalJsonPath(parsed, q);
        return hits.length === 1 ? hits[0] : hits;
      } catch (_) {}
    }
    return parsed;
  };

  return el('div', { style: 'display:flex;flex-wrap:wrap;gap:5px;align-items:center;margin:5px 0' }, [
    jpInput,
    el('button', {
      type: 'button',
      class: 'gcb-img-btn',
      title: 'Copy full or filtered JSON',
      text: '📋 Copy JSON',
      onClick: () => copyJsonText(getActiveExport()),
    }),
    el('button', {
      type: 'button',
      class: 'gcb-img-btn',
      title: 'Download full or filtered JSON file',
      text: '⬇ .json',
      onClick: () => downloadJsonFile(`${filePrefix}-${Date.now()}.json`, getActiveExport()),
    }),
  ]);
}

/**
 * Render formatted interactive API cards with filtering, editable replay in controlled tab,
 * JSONPath filtering, JSON export, Open in Extension, Copy cURL, Mock, PII, and Schema.
 * @param {HTMLElement} streamEl
 * @param {Array<any>} apis
 * @param {number | null} tabId
 * @param {(msg:any) => Promise<any>} sendBg
 * @param {() => void} scrollFn
 * @param {(api:any) => void} [onOpenInExtension]
 */
export function appendOperatorApisCard(streamEl, apis, tabId, sendBg, scrollFn, onOpenInExtension) {
  const wrap = el('div', { class: 'gcb-msg bot' });
  const box = el('div', { class: 'gcb-op-card-list' });
  const errCount = apis.filter((r) => r.statusCode >= 400 || r.statusCode === 0 || !!r.error).length;

  let modeFilter = 'all';
  let currentFiltered = [...apis];

  const searchInp = /** @type {HTMLInputElement} */ (
    el('input', {
      type: 'text',
      class: 'gcb-op-input',
      placeholder: 'Filter URL, method, status, body…',
      style: 'max-width:170px;padding:2px 7px;font-size:0.68rem',
    })
  );

  /** @param {string} label @param {string} mode */
  const mkFilterChip = (label, mode) =>
    el('button', {
      type: 'button',
      class: `gcb-img-btn${mode === 'all' ? ' active' : ''}`,
      text: label,
      'data-api-mode': mode,
      onClick: (/** @type {Event} */ ev) => {
        modeFilter = mode;
        box.querySelectorAll('[data-api-mode]').forEach((b) => b.classList.toggle('active', b === ev.currentTarget));
        renderApiList(false);
      },
    });

  box.appendChild(
    el('div', { class: 'gcb-op-card-head', style: 'flex-wrap:wrap' }, [
      el('strong', { text: `📡 API Traffic (${apis.length} total, ${errCount} errors)` }),
      el('div', { style: 'display:flex;gap:4px;align-items:center;flex-wrap:wrap' }, [
        searchInp,
        mkFilterChip('All', 'all'),
        mkFilterChip('Failed', 'err'),
        mkFilterChip('WS', 'ws'),
        el('button', {
          type: 'button',
          class: 'gcb-img-btn',
          title: 'Download filtered API traffic as JSON',
          text: '⬇ JSON',
          onClick: () => downloadJsonFile(`api-traffic-${Date.now()}.json`, currentFiltered),
        }),
        el('span', { class: 'gcb-usage-pill', text: '🖥️ Local · 0 tok' }),
      ]),
    ])
  );

  const listWrap = el('div', { style: 'display:flex;flex-direction:column;gap:8px' });

  /** @param {any} api */
  const renderSingleApiCard = (api) => {
    const st = api.statusCode ?? (api.error ? 'ERR' : 'pending');
    const isErr = (typeof api.statusCode === 'number' && api.statusCode >= 400) || !!api.error;
    const ms = api.responseTime != null ? `${Math.round(api.responseTime)}ms` : '—';
    let shortPath = api.url || '';
    try {
      const u = new URL(api.url);
      shortPath = u.pathname + u.search;
    } catch (_) {}

    const gql = parseGraphqlInfo(api);
    const wsBadge =
      api.type === 'websocket' || api.type === 'sse'
        ? `${api.type.toUpperCase()}${Array.isArray(api.wsFrames) ? ` (${api.wsFrames.length})` : ''}`
        : '';
    const card = el('div', { class: 'gcb-op-el-card' });
    card.appendChild(
      el('div', { class: 'gcb-op-el-top' }, [
        el('span', { class: 'gcb-op-tag', text: gql ? `GQL:${gql.opType.toUpperCase()}` : wsBadge || String(api.method || 'GET').toUpperCase() }),
        el('span', {
          class: 'gcb-op-lbl',
          title: api.url || '',
          text: gql ? `${gql.opName} · ${shortPath}` : shortPath.length > 56 ? shortPath.slice(0, 54) + '…' : shortPath,
        }),
        el('span', {
          class: `gcb-api-st ${isErr ? 'err' : 'ok'}`,
          text: `${st} · ${ms}`,
        }),
      ])
    );

    let lastLiveResponseData = api.responseBody ?? null;
    const runSummary = el('summary', { text: 'Live Response' });
    const runResultBox = el('pre', { class: 'gcb-api-run-out' });
    const liveJsonBar = buildJsonToolsBar(() => lastLiveResponseData, runResultBox, 'api-response', runSummary);
    const runDetails = /** @type {HTMLDetailsElement} */ (
      el('details', { class: 'gcb-api-details', open: true, style: 'display:none' }, [runSummary, liveJsonBar, runResultBox])
    );

    /**
     * @param {string} method
     * @param {string} url
     * @param {Record<string, string>} hdrs
     * @param {string} bodyStr
     */
    const execReplay = async (method, url, hdrs, bodyStr) => {
      runDetails.style.display = '';
      runDetails.open = true;
      if (/^wss?:/i.test(url || '') || api.type === 'websocket') {
        const frames = Array.isArray(api.wsFrames) ? api.wsFrames : [];
        lastLiveResponseData = frames;
        runSummary.dataset.baseTitle = `WebSocket Stream · ${frames.length} frame(s)`;
        runSummary.textContent = runSummary.dataset.baseTitle;
        runResultBox.textContent = frames.length
          ? frames.slice(-30).map((/** @type {any} */ f) => `[${f.dir || 'msg'}] ${typeof f.data === 'string' ? f.data : JSON.stringify(f.data)}`).join('\n')
          : `WebSocket URL: ${url}\n(No frames captured yet — interact with the page to stream live frames.)`;
        return;
      }
      if (!tabId) {
        runSummary.textContent = 'Live Response · ⚠️ No tab';
        runResultBox.textContent = '⚠️ No browser tab attached.';
        return;
      }
      runSummary.textContent = 'Live Response · ⏳ Running…';
      runResultBox.textContent = 'Executing request in controlled tab…';
      runResultBox.classList.add('running');
      const sendBody = bodyStr && !['GET', 'HEAD'].includes(String(method || 'GET').toUpperCase()) ? bodyStr : undefined;
      let res;
      try {
        res = await sendBg({
          action: 'executeInTab',
          tabId,
          fetchArgs: [url, { method: method || 'GET', headers: hdrs, ...(sendBody ? { body: sendBody } : {}) }],
        });
      } finally {
        runResultBox.classList.remove('running');
      }
      const r = res?.result;
      if (!res?.ok || !r?.ok) {
        lastLiveResponseData = { error: r?.error || res?.error || 'Request failed' };
        runSummary.dataset.baseTitle = 'Live Response · ❌ Failed';
        runSummary.textContent = runSummary.dataset.baseTitle;
        runResultBox.textContent = `❌ ${r?.error || res?.error || 'Request failed'}`;
      } else {
        let formatted = r.text || '';
        lastLiveResponseData = formatted;
        try {
          const parsed = JSON.parse(formatted);
          lastLiveResponseData = parsed;
          formatted = JSON.stringify(parsed, null, 2);
        } catch (_) {}
        runSummary.dataset.baseTitle = `Live Response · HTTP ${r.status} ${r.statusText || ''} (${r.elapsed}ms)`;
        runSummary.textContent = runSummary.dataset.baseTitle;
        runResultBox.textContent = formatted.slice(0, 4000) || '(empty body)';
      }
    };

    // Editable Replay Drawer
    const defaultHdrs = {};
    for (const [k, v] of Object.entries(api.requestHeaders || {})) {
      if (!/^(host|content-length|connection|origin|referer)$/i.test(k)) {
        /** @type {any} */ (defaultHdrs)[k] = v;
      }
    }
    const defaultBody =
      api.requestBody != null
        ? typeof api.requestBody === 'string'
          ? api.requestBody
          : JSON.stringify(api.requestBody, null, 2)
        : '';

    const editBox = el('div', {
      style: 'display:none;flex-direction:column;gap:5px;padding:6px;margin-top:4px;border-radius:6px;background:rgba(15,23,42,0.55);border:1px solid rgba(56,189,248,0.22)',
    });
    const edMethod = /** @type {HTMLSelectElement} */ (
      el('select', { class: 'gcb-op-select', style: 'max-width:90px', 'aria-label': 'HTTP Method' },
        ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'].map((m) =>
          el('option', { value: m, text: m, selected: String(api.method || 'GET').toUpperCase() === m })
        )
      )
    );
    const edUrl = /** @type {HTMLInputElement} */ (el('input', { type: 'text', class: 'gcb-op-input', value: api.url || '', style: 'flex:1', 'aria-label': 'Request URL' }));
    const edHdrs = /** @type {HTMLTextAreaElement} */ (
      el('textarea', { class: 'gcb-op-input', rows: '2', placeholder: 'Headers JSON', style: 'font-family:monospace;font-size:0.65rem', value: JSON.stringify(defaultHdrs, null, 2) })
    );
    const edBody = /** @type {HTMLTextAreaElement} */ (
      el('textarea', { class: 'gcb-op-input', rows: '3', placeholder: 'Request Body (JSON or raw text)', style: 'font-family:monospace;font-size:0.65rem', value: defaultBody })
    );
    editBox.appendChild(el('div', { style: 'display:flex;gap:5px' }, [edMethod, edUrl]));
    editBox.appendChild(edHdrs);
    editBox.appendChild(edBody);
    editBox.appendChild(
      el('div', { style: 'display:flex;gap:6px;justify-content:flex-end' }, [
        el('button', {
          type: 'button',
          class: 'gcb-img-btn',
          text: '▶ Execute Edited',
          onClick: async () => {
            let parsedHdrs = defaultHdrs;
            try { parsedHdrs = JSON.parse(edHdrs.value || '{}'); } catch (_) {}
            await execReplay(edMethod.value, edUrl.value.trim(), parsedHdrs, edBody.value);
          },
        }),
      ])
    );

    const btnRow = el('div', { class: 'gcb-op-el-ctrl' }, [
      el('button', {
        type: 'button',
        class: 'gcb-img-btn',
        title: 'Replay request in controlled browser tab',
        text: '▶ Run',
        onClick: () => execReplay(api.method || 'GET', api.url, defaultHdrs, defaultBody),
      }),
      el('button', {
        type: 'button',
        class: 'gcb-img-btn',
        title: 'Modify method, URL, headers or JSON body before running',
        text: '✏️ Edit',
        onClick: () => {
          editBox.style.display = editBox.style.display === 'none' ? 'flex' : 'none';
        },
      }),
      el('button', {
        type: 'button',
        class: 'gcb-img-btn',
        title: 'Inspect request in Extension Runner / Network tab',
        text: '🔍 Inspect',
        onClick: () => {
          if (onOpenInExtension) onOpenInExtension(api);
        },
      }),
      el('button', {
        type: 'button',
        class: 'gcb-img-btn',
        title: 'Copy as cURL command',
        text: '📋 cURL',
        onClick: () => {
          const m = String(api.method || 'GET').toUpperCase();
          const hdrFlags = Object.entries(api.requestHeaders || {})
            .slice(0, 12)
            .map(([k, v]) => `-H '${k}: ${String(v).replace(/'/g, "'\\''")}'`)
            .join(' ');
          const b = api.requestBody != null && !['GET', 'HEAD'].includes(m)
            ? ` -d '${(typeof api.requestBody === 'string' ? api.requestBody : JSON.stringify(api.requestBody)).replace(/'/g, "'\\''")}'`
            : '';
          navigator.clipboard?.writeText(`curl -X ${m} '${api.url}' ${hdrFlags}${b}`.trim()).catch(() => {});
        },
      }),
      el('button', {
        type: 'button',
        class: 'gcb-img-btn',
        title: 'Create 200 OK mock rule for this endpoint',
        text: '🎭 Mock',
        onClick: async () => {
          const bodyText = api.responseBody != null
            ? (typeof api.responseBody === 'string' ? api.responseBody : JSON.stringify(api.responseBody, null, 2))
            : JSON.stringify({ mocked: true, endpoint: shortPath }, null, 2);
          const mRes = await sendBg({
            action: 'addMock',
            tabId,
            mock: {
              method: String(api.method || 'GET').toUpperCase(),
              matchType: 'contains',
              pattern: shortPath.split('?')[0] || api.url,
              status: isErr ? 200 : Number(api.statusCode) || 200,
              statusText: 'OK',
              delayMs: 0,
              headers: { 'content-type': 'application/json' },
              body: bodyText,
              mode: 'mock',
              headerMatch: '',
              bodyContains: '',
              sequence: null,
            },
          });
          runDetails.style.display = '';
          runDetails.open = true;
          runSummary.textContent = mRes?.ok ? '🎭 Mock Rule Active' : '❌ Mock Failed';
          runResultBox.textContent = mRes?.ok
            ? `Added active HTTP 200 mock matching "${shortPath.split('?')[0] || api.url}". Disable anytime in API Workspace -> Mocks.`
            : String(mRes?.error || 'Could not add mock');
        },
      }),
      el('button', {
        type: 'button',
        class: 'gcb-img-btn',
        title: 'Scan request & response for PII / tokens / secrets',
        text: '🛡️ PII',
        onClick: () => {
          const lib = /** @type {any} */ (globalThis).TDMLib;
          const payloadStr = JSON.stringify({ headers: api.requestHeaders, req: api.requestBody, res: api.responseBody });
          const findings = lib?.detectSensitiveData ? lib.detectSensitiveData(payloadStr) : [];
          lastLiveResponseData = findings;
          runDetails.style.display = '';
          runDetails.open = true;
          runSummary.textContent = `🛡️ Secret/PII Scan · ${findings.length} match(es)`;
          runResultBox.textContent = findings.length
            ? findings.slice(0, 15).map((/** @type {any} */ f) => `[${f.severity}] ${f.type}: ${f.masked}`).join('\n')
            : '✅ No tokens, emails, keys, or sensitive patterns detected in this API.';
        },
      }),
      el('button', {
        type: 'button',
        class: 'gcb-img-btn',
        title: 'Generate JSON Schema contract from response payload',
        text: '📐 Schema',
        onClick: () => {
          const aiOp = /** @type {any} */ (globalThis).TDM_AI_OP;
          const sample = tryParseJson(api.responseBody);
          runDetails.style.display = '';
          runDetails.open = true;
          if (sample == null || typeof sample === 'undefined') {
            runSummary.textContent = '📐 JSON Schema · No body';
            runResultBox.textContent = 'Click ▶ Run first or choose a call with a JSON response body.';
            return;
          }
          const schema = aiOp?.inferJsonSchema ? aiOp.inferJsonSchema(sample) : { type: typeof sample };
          lastLiveResponseData = schema;
          runSummary.textContent = '📐 Generated JSON Schema';
          runResultBox.textContent = JSON.stringify(schema, null, 2).slice(0, 4000);
        },
      }),
    ]);

    card.appendChild(btnRow);
    card.appendChild(editBox);

    if (Array.isArray(api.wsFrames) && api.wsFrames.length) {
      const wsPre = el('pre', {
        class: 'gcb-api-run-out',
        text: api.wsFrames
          .slice(-25)
          .map((/** @type {any} */ f) => `[${f.dir || 'msg'}] ${typeof f.data === 'string' ? f.data : JSON.stringify(f.data)}`)
          .join('\n')
          .slice(0, 3000),
      });
      const wsDetails = el('details', { class: 'gcb-api-details' }, [
        el('summary', { text: `WebSocket Frames (${api.wsFrames.length})` }),
        buildJsonToolsBar(() => api.wsFrames, wsPre, 'ws-frames'),
        wsPre,
      ]);
      card.appendChild(wsDetails);
    } else if (api.responseBody != null || api.requestBody != null || api.requestHeaders != null) {
      const payloadData = {
        requestHeaders: api.requestHeaders ?? null,
        request: tryParseJson(api.requestBody) ?? null,
        response: tryParseJson(api.responseBody) ?? null,
      };
      const payloadSummary = el('summary', { text: 'Payload, Headers & Response JSON' });
      const payloadPre = el('pre', {
        class: 'gcb-api-run-out',
        text: JSON.stringify(payloadData, null, 2).slice(0, 4000),
      });
      const details = el('details', { class: 'gcb-api-details' }, [
        payloadSummary,
        buildJsonToolsBar(() => payloadData, payloadPre, 'api-payload-response', payloadSummary),
        payloadPre,
      ]);
      card.appendChild(details);
    }
    card.appendChild(runDetails);
    return card;
  };

  const renderApiList = (showAll = false) => {
    clearEl(listWrap);
    const q = searchInp.value.trim().toLowerCase();
    currentFiltered = apis.filter((api) => {
      if (modeFilter === 'err' && !(api.statusCode >= 400 || api.statusCode === 0 || !!api.error)) return false;
      if (modeFilter === 'ws' && api.type !== 'websocket' && api.type !== 'sse') return false;
      if (q) {
        const hay = `${api.method || ''} ${api.statusCode || ''} ${api.url || ''} ${typeof api.requestBody === 'string' ? api.requestBody : JSON.stringify(api.requestBody || '')} ${typeof api.responseBody === 'string' ? api.responseBody : JSON.stringify(api.responseBody || '')}`.toLowerCase();
        if (!q.split(/\s+/).filter(Boolean).every((t) => hay.includes(t))) return false;
      }
      return true;
    });

    if (!currentFiltered.length) {
      listWrap.appendChild(el('div', { class: 'gcb-op-empty', text: 'No API requests matched this filter.' }));
      return;
    }

    const limit = showAll || q ? currentFiltered.length : 25;
    for (const api of currentFiltered.slice(0, limit)) {
      listWrap.appendChild(renderSingleApiCard(api));
    }
    if (!showAll && !q && currentFiltered.length > 25) {
      listWrap.appendChild(
        el('button', {
          type: 'button',
          class: 'gcb-img-btn',
          text: `Show all ${currentFiltered.length} matching requests`,
          onClick: () => renderApiList(true),
        })
      );
    }
  };

  searchInp.addEventListener('input', () => renderApiList(false));
  renderApiList(false);
  box.appendChild(listWrap);
  wrap.appendChild(box);
  streamEl.appendChild(wrap);
  scrollFn();
}


/**
 * Render extracted Emails and Phone Numbers in structured interactive cards.
 * @param {HTMLElement} streamEl
 * @param {{ emails?: string[], phones?: string[] }} data
 * @param {() => void} scrollFn
 */
export function appendOperatorContactsCard(streamEl, data, scrollFn) {
  const emails = data?.emails || [];
  const phones = data?.phones || [];
  const wrap = el('div', { class: 'gcb-msg bot' });
  const box = el('div', { class: 'gcb-op-card-list' });
  box.appendChild(
    el('div', { class: 'gcb-op-card-head' }, [
      el('strong', { text: `📇 Contacts (${emails.length} email(s), ${phones.length} phone(s))` }),
      el('span', { class: 'gcb-usage-pill', text: '🖥️ Local · 0 tok' }),
    ])
  );

  if (!emails.length && !phones.length) {
    box.appendChild(el('div', { class: 'gcb-op-empty', text: 'No email addresses or phone numbers found on this page.' }));
  } else {
    for (const email of emails) {
      box.appendChild(
        el('div', { class: 'gcb-op-el-card' }, [
          el('div', { class: 'gcb-op-el-top' }, [
            el('span', { class: 'gcb-op-tag', text: 'EMAIL' }),
            el('a', { href: `mailto:${email}`, class: 'gcb-op-lbl', text: email }),
            el('button', {
              type: 'button',
              class: 'gcb-img-btn',
              text: '📋 Copy',
              onClick: () => { navigator.clipboard?.writeText(email).catch(() => {}); },
            }),
          ]),
        ])
      );
    }
    for (const phone of phones) {
      box.appendChild(
        el('div', { class: 'gcb-op-el-card' }, [
          el('div', { class: 'gcb-op-el-top' }, [
            el('span', { class: 'gcb-op-tag', text: 'PHONE' }),
            el('a', { href: `tel:${phone}`, class: 'gcb-op-lbl', text: phone }),
            el('button', {
              type: 'button',
              class: 'gcb-img-btn',
              text: '📋 Copy',
              onClick: () => { navigator.clipboard?.writeText(phone).catch(() => {}); },
            }),
          ]),
        ])
      );
    }
  }

  wrap.appendChild(box);
  streamEl.appendChild(wrap);
  scrollFn();
}


/**
 * Render captured console/network errors with one-click Fix with AI action.
 * @param {HTMLElement} streamEl
 * @param {Array<any>} errors
 * @param {(errItem: any) => void} onFixWithAi
 * @param {() => void} scrollFn
 */
export function appendOperatorErrorsCard(streamEl, errors, onFixWithAi, scrollFn) {
  const wrap = el('div', { class: 'gcb-msg bot' });
  const box = el('div', { class: 'gcb-op-card-list' });
  box.appendChild(
    el('div', { class: 'gcb-op-card-head' }, [
      el('strong', { text: `🚨 Console & Network Errors (${errors.length})` }),
      el('span', { class: 'gcb-usage-pill', text: '🖥️ Local · 0 tok' }),
    ])
  );

  if (!errors.length) {
    box.appendChild(el('div', { class: 'gcb-op-empty', text: '✅ No runtime or HTTP errors captured on this tab.' }));
  } else {
    for (const errItem of errors.slice(0, 15)) {
      const msgText = errItem.error || errItem.message || `${errItem.method || 'REQ'} ${errItem.statusCode || 'ERR'} ${errItem.url || ''}`;
      box.appendChild(
        el('div', { class: 'gcb-op-el-card' }, [
          el('div', { class: 'gcb-op-el-top' }, [
            el('span', { class: 'gcb-api-st err', text: errItem.type === 'error' ? 'JS ERR' : `HTTP ${errItem.statusCode || 'ERR'}` }),
            el('span', { class: 'gcb-op-lbl', title: msgText, text: msgText.slice(0, 72) }),
            el('button', {
              type: 'button',
              class: 'gcb-img-btn',
              text: '✨ Fix with AI',
              onClick: () => onFixWithAi(errItem),
            }),
          ]),
        ])
      );
    }
  }

  wrap.appendChild(box);
  streamEl.appendChild(wrap);
  scrollFn();
}


/**
 * Render captured tab screenshot inline with Download and Preview actions.
 * @param {HTMLElement} streamEl
 * @param {string} dataUrl
 * @param {() => void} scrollFn
 */
export function appendOperatorScreenshotCard(streamEl, dataUrl, scrollFn) {
  const wrap = el('div', { class: 'gcb-msg bot' });
  const box = el('div', { class: 'gcb-op-card-list' });
  box.appendChild(
    el('div', { class: 'gcb-op-card-head' }, [
      el('strong', { text: '📸 Tab Screenshot' }),
      el('div', { style: 'display:flex;gap:4px;align-items:center' }, [
        el('a', {
          href: dataUrl,
          download: `screenshot-${Date.now()}.png`,
          class: 'gcb-img-btn',
          text: '⬇ Download PNG',
        }),
        el('span', { class: 'gcb-usage-pill', text: '🖥️ Local · 0 tok' }),
      ]),
    ])
  );
  box.appendChild(el('img', { src: dataUrl, alt: 'Tab screenshot', class: 'gcb-rendered-img', style: 'max-height:260px;object-fit:contain' }));
  wrap.appendChild(box);
  streamEl.appendChild(wrap);
  scrollFn();
}


/**
 * Render localStorage, sessionStorage, and cookies for the controlled tab.
 * @param {HTMLElement} streamEl
 * @param {{ localStorage?: Record<string, string>, sessionStorage?: Record<string, string>, cookies?: Array<any> }} data
 * @param {() => void} scrollFn
 */
export function appendOperatorStorageCard(streamEl, data, scrollFn) {
  const ls = Object.entries(data?.localStorage || {});
  const ss = Object.entries(data?.sessionStorage || {});
  const ck = Array.isArray(data?.cookies) ? data.cookies : [];
  const wrap = el('div', { class: 'gcb-msg bot' });
  const box = el('div', { class: 'gcb-op-card-list' });
  box.appendChild(
    el('div', { class: 'gcb-op-card-head' }, [
      el('strong', { text: `🗄️ Storage (${ls.length} local, ${ss.length} session, ${ck.length} cookies)` }),
      el('span', { class: 'gcb-usage-pill', text: '🖥️ Local · 0 tok' }),
    ])
  );

  /** @param {string} badge @param {string} k @param {string} v */
  const addRow = (badge, k, v) => {
    box.appendChild(
      el('div', { class: 'gcb-op-el-card' }, [
        el('div', { class: 'gcb-op-el-top' }, [
          el('span', { class: 'gcb-op-tag', text: badge }),
          el('span', { class: 'gcb-op-lbl', text: `${k}: ${String(v).slice(0, 60)}` }),
          el('button', {
            type: 'button',
            class: 'gcb-img-btn',
            text: '📋 Copy',
            onClick: () => { navigator.clipboard?.writeText(String(v)).catch(() => {}); },
          }),
        ]),
      ])
    );
  };

  if (!ls.length && !ss.length && !ck.length) {
    box.appendChild(el('div', { class: 'gcb-op-empty', text: 'No localStorage, sessionStorage, or cookies found.' }));
  } else {
    for (const [k, v] of ls.slice(0, 15)) addRow('LOCAL', k, v);
    for (const [k, v] of ss.slice(0, 15)) addRow('SESSION', k, v);
    for (const c of ck.slice(0, 15)) addRow('COOKIE', c.name || '', c.value || '');
  }

  wrap.appendChild(box);
  streamEl.appendChild(wrap);
  scrollFn();
}

/**
 * Render an interactive full-stack Extension Audit Scorecard card (Performance, A11y, SEO, Security, Network)
 * with 1-click module jump buttons into the main TDM inspector workspace.
 * @param {HTMLElement} streamEl
 * @param {{ tabId: number | null, url: string, title: string, audit: any, focusKind?: string }} payload
 * @param {(mod: string) => void} onOpenModule
 * @param {() => void} scrollFn
 */
export function appendOperatorAuditCard(streamEl, payload, onOpenModule, scrollFn) {
  const { url, title, audit, focusKind = 'full' } = payload || {};
  const perf = audit?.perf || {};
  /** @type {any[]} */
  const a11yIssues = Array.isArray(audit?.a11y?.issues) ? audit.a11y.issues : [];
  const seo = audit?.seo || {};
  /** @type {any[]} */
  const reqs = Array.isArray(audit?.requests) ? audit.requests : [];
  /** @type {any[]} */
  const cookies = Array.isArray(audit?.cookies) ? audit.cookies : [];
  const storage = audit?.storage || { localStorage: {}, sessionStorage: {} };

  const apiReqs = reqs.filter((/** @type {any} */ r) => r.type === 'fetch' || r.type === 'xhr' || r.type === 'websocket');
  const failedReqs = reqs.filter((/** @type {any} */ r) => r.type === 'error' || r.statusCode >= 400 || r.statusCode === 0 || !!r.error);

  const lib = /** @type {any} */ (globalThis).TDMLib;
  const secReport = lib?.securityAudit ? lib.securityAudit(reqs, storage, cookies) : { findings: [] };
  /** @type {any[]} */
  const secFindings = Array.isArray(secReport?.findings) ? secReport.findings : [];
  const highA11y = a11yIssues.filter((/** @type {any} */ i) => i.severity === 'high').length;
  const highSec = secFindings.filter((/** @type {any} */ f) => f.severity === 'high' || f.severity === 'critical').length;

  const deltaPill = el('span', { class: 'gcb-usage-pill', style: 'display:none', text: '' });
  const aiOp = /** @type {any} */ (globalThis).TDM_AI_OP;
  if (aiOp?.compareAndSaveAuditBaseline) {
    aiOp.compareAndSaveAuditBaseline(url || title || 'active', {
      loadMs: perf.loadMs || 0,
      a11yCount: a11yIssues.length,
      secCount: secFindings.length,
      errCount: failedReqs.length,
    }).then((/** @type {any} */ res) => {
      if (Array.isArray(res?.deltas) && res.deltas.length) {
        deltaPill.textContent = `Δ ${res.deltas.join(' · ')}`;
        deltaPill.style.display = '';
      }
    });
  }

  const wrap = el('div', { class: 'gcb-msg bot' });
  const box = el('div', { class: 'gcb-op-card-list' });
  box.appendChild(
    el('div', { class: 'gcb-op-card-head' }, [
      el('strong', { text: `🧪 Full Extension Audit — ${title || url || 'Active Tab'}` }),
      el('div', { style: 'display:flex;gap:4px;align-items:center' }, [
        deltaPill,
        el('span', { class: 'gcb-usage-pill', text: '🖥️ Local · 0 tok' }),
      ]),
    ])
  );
  if (url) box.appendChild(el('div', { class: 'gcb-op-sel', text: url }));

  /** @param {string} badge @param {string} heading @param {string} detail @param {string} [tone] @param {string[]} [bullets] */
  const addSection = (badge, heading, detail, tone = '', bullets = []) => {
    const card = el('div', { class: 'gcb-op-el-card' }, [
      el('div', { class: 'gcb-op-el-top' }, [
        el('span', { class: `gcb-api-st ${tone}`, text: badge }),
        el('span', { class: 'gcb-op-lbl', text: `${heading} — ${detail}` }),
      ]),
    ]);
    if (bullets.length) {
      const det = el('details', { class: 'gcb-api-details', open: focusKind !== 'full' }, [
        el('summary', { text: `View ${bullets.length} finding(s)` }),
        ...bullets.slice(0, 12).map((b) => el('div', { class: 'gcb-op-sel', text: `• ${b}` })),
      ]);
      card.appendChild(det);
    }
    box.appendChild(card);
  };

  if (focusKind === 'full' || focusKind === 'perf') {
    const perfStr = [
      perf.ttfb != null ? `TTFB ${perf.ttfb}ms` : null,
      perf.fcp != null ? `FCP ${perf.fcp}ms` : null,
      perf.loadMs != null ? `Load ${perf.loadMs}ms` : null,
      `${perf.resourceCount || 0} res (${perf.transferKB || 0} KB)`,
      perf.mem ? `Heap ${perf.mem.usedMB}MB` : null,
    ]
      .filter(Boolean)
      .join(' · ');
    const slowBullets = (perf.slowResources || []).map((/** @type {any} */ r) => `${r.dur}ms [${r.type}] ${String(r.name).slice(0, 75)}`);
    const perfTone = (perf.loadMs || 0) > 3500 || (perf.longTasks || 0) > 3 ? 'err' : 'ok';
    addSection('PERF', 'Performance', perfStr || 'No timing entries', perfTone, slowBullets);
  }

  if (focusKind === 'full' || focusKind === 'a11y') {
    const a11yTone = highA11y > 0 ? 'err' : a11yIssues.length ? '' : 'ok';
    const bullets = a11yIssues.map((/** @type {any} */ i) => `[${i.severity}] ${i.msg}${i.selector ? ` (${i.selector})` : ''}`);
    addSection('A11Y', 'Accessibility', `${a11yIssues.length} issue(s) (${highA11y} high)`, a11yTone, bullets);
  }

  if (focusKind === 'full' || focusKind === 'seo') {
    const seoBullets = [
      `Title: ${seo.title || '(missing)'}`,
      `Description: ${seo.description ? seo.description.slice(0, 70) : '(missing)'}`,
      `Canonical: ${seo.canonical || '(none)'}`,
      `DOM: ${seo.totalNodes || 0} nodes · ${seo.scripts || 0} scripts · ${seo.brokenImages || 0} broken imgs`,
    ];
    const seoTone = !seo.title || !seo.description || seo.h1Count === 0 || (seo.brokenImages || 0) > 0 ? 'err' : 'ok';
    addSection('SEO', 'SEO & DOM', `${seo.h1Count || 0} <h1> · ${seo.totalNodes || 0} nodes · ${seo.brokenImages || 0} broken imgs`, seoTone, seoBullets);
  }

  if (focusKind === 'full' || focusKind === 'security') {
    const secBullets = secFindings.map((/** @type {any} */ f) => `[${f.severity || 'info'}] ${f.title || f.msg || f.category || 'Finding'}${f.url ? ` — ${String(f.url).slice(0, 50)}` : ''}`);
    const secTone = highSec > 0 ? 'err' : secFindings.length ? '' : 'ok';
    addSection('SEC', 'Security Audit', `${secFindings.length} finding(s) (${highSec} high)`, secTone, secBullets);
  }

  if (focusKind === 'full' || focusKind === 'network') {
    const netBullets = failedReqs.slice(0, 10).map((/** @type {any} */ r) => `${r.statusCode || 'ERR'} ${r.method || 'JS'} ${String(r.url || r.message || '').slice(0, 70)}`);
    const netTone = failedReqs.length > 0 ? 'err' : 'ok';
    addSection('NET', 'Network & Runtime', `${apiReqs.length} API/WS call(s) · ${failedReqs.length} error(s)`, netTone, netBullets);
  }

  const navBar = el('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;margin-top:4px' }, [
    el('button', { type: 'button', class: 'gcb-img-btn', text: '🌐 Open Network', onClick: () => onOpenModule('network') }),
    el('button', { type: 'button', class: 'gcb-img-btn', text: '⚡ Open Perf Lab', onClick: () => onOpenModule('perf') }),
    el('button', { type: 'button', class: 'gcb-img-btn', text: '🛡️ Open Security', onClick: () => onOpenModule('security') }),
    el('button', { type: 'button', class: 'gcb-img-btn', text: '⌨️ Open Console', onClick: () => onOpenModule('console') }),
  ]);
  box.appendChild(navBar);

  wrap.appendChild(box);
  streamEl.appendChild(wrap);
  scrollFn();
}

/**
 * Render combined UI + API + Audit QA Pipeline scorecard with MD & JUnit downloads.
 * @param {HTMLElement} streamEl
 * @param {any} qa
 * @param {(mod: string) => void} onOpenModule
 * @param {() => void} scrollFn
 */
export function appendOperatorQaCard(streamEl, qa, onOpenModule, scrollFn) {
  const aiOp = /** @type {any} */ (globalThis).TDM_AI_OP;
  const assertions = Array.isArray(qa?.assertions) ? qa.assertions : [];
  const passedAll = Boolean(qa?.passedAll);
  /** @param {string} name @param {string} text @param {string} mime */
  const dlFile = (name, text, mime) => {
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const wrap = el('div', { class: 'gcb-msg bot' });
  const box = el('div', { class: 'gcb-op-card-list' });
  box.appendChild(
    el('div', { class: 'gcb-op-card-head' }, [
      el('strong', { text: `${passedAll ? '✅ QA PASSED' : '❌ QA FAILED'} — ${qa?.title || qa?.url || 'Active Tab'}` }),
      el('span', { class: 'gcb-usage-pill', text: '🖥️ QA Pipeline · 0 tok' }),
    ])
  );
  for (const a of assertions) {
    box.appendChild(
      el('div', { class: 'gcb-op-el-card' }, [
        el('div', { class: 'gcb-op-el-top' }, [
          el('span', { class: `gcb-api-st ${a.passed ? 'ok' : 'err'}`, text: a.passed ? 'PASS' : 'FAIL' }),
          el('span', { class: 'gcb-op-lbl', text: `${a.name} — ${a.detail}` }),
        ]),
      ])
    );
  }
  box.appendChild(
    el('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;margin-top:4px' }, [
      el('button', {
        type: 'button',
        class: 'gcb-img-btn',
        text: '⬇ QA Report .md',
        onClick: () => dlFile(`qa-report-${Date.now()}.md`, aiOp?.buildQaMarkdownReport ? aiOp.buildQaMarkdownReport(qa) : JSON.stringify(qa, null, 2), 'text/markdown'),
      }),
      el('button', {
        type: 'button',
        class: 'gcb-img-btn',
        text: '⬇ JUnit .xml',
        onClick: () => dlFile(`qa-junit-${Date.now()}.xml`, aiOp?.buildQaJunitXml ? aiOp.buildQaJunitXml(qa) : '', 'application/xml'),
      }),
      el('button', { type: 'button', class: 'gcb-img-btn', text: '🌐 Network', onClick: () => onOpenModule('network') }),
      el('button', { type: 'button', class: 'gcb-img-btn', text: '🎯 Automation', onClick: () => onOpenModule('automation') }),
    ])
  );
  wrap.appendChild(box);
  streamEl.appendChild(wrap);
  scrollFn();
}

/**
 * Render same-origin Route Health Crawler summary table with click-to-open route buttons.
 * @param {HTMLElement} streamEl
 * @param {{ origin?: string, routes?: Array<any> }} data
 * @param {(url: string) => void} onOpenRoute
 * @param {() => void} scrollFn
 */
export function appendOperatorCrawlCard(streamEl, data, onOpenRoute, scrollFn) {
  const routes = Array.isArray(data?.routes) ? data.routes : [];
  const bad = routes.filter((/** @type {any} */ r) => r.errCount > 0 || r.brokenImgs > 0).length;
  const wrap = el('div', { class: 'gcb-msg bot' });
  const box = el('div', { class: 'gcb-op-card-list' });
  box.appendChild(
    el('div', { class: 'gcb-op-card-head' }, [
      el('strong', { text: `🕷️ Route Health Crawl (${routes.length} routes · ${bad} with issues)` }),
      el('span', { class: 'gcb-usage-pill', text: '🖥️ Local · 0 tok' }),
    ])
  );
  for (const r of routes) {
    let pathLabel = r.url;
    try { pathLabel = new URL(r.url).pathname || '/'; } catch (_) {}
    const hasErr = r.errCount > 0 || r.brokenImgs > 0;
    box.appendChild(
      el('div', { class: 'gcb-op-el-card' }, [
        el('div', { class: 'gcb-op-el-top' }, [
          el('span', { class: `gcb-api-st ${hasErr ? 'err' : 'ok'}`, text: hasErr ? `${r.errCount} ERR` : 'OK' }),
          el('span', { class: 'gcb-op-lbl', title: r.url, text: `${pathLabel} (${r.loadMs || 0}ms · ${r.apiCount || 0} API · ${r.brokenImgs || 0} img)` }),
          el('button', { type: 'button', class: 'gcb-img-btn', text: '↗ Open', onClick: () => onOpenRoute(r.url) }),
        ]),
      ])
    );
  }
  wrap.appendChild(box);
  streamEl.appendChild(wrap);
  scrollFn();
}

/**
 * Render interactive File Upload Injection Card using DataTransfer (works on React dropzones).
 * @param {HTMLElement} streamEl
 * @param {number | null} tabId
 * @param {Array<{label?: string, selector?: string}>} fileInputs
 * @param {(msg:any) => Promise<any>} sendBg
 * @param {() => void} scrollFn
 */
export function appendOperatorUploadCard(streamEl, tabId, fileInputs, sendBg, scrollFn) {
  const wrap = el('div', { class: 'gcb-msg bot' });
  const box = el('div', { class: 'gcb-op-card-list' });
  box.appendChild(
    el('div', { class: 'gcb-op-card-head' }, [
      el('strong', { text: `📎 Inject File Upload (${fileInputs.length} input found)` }),
      el('span', { class: 'gcb-usage-pill', text: '🖥️ Local · 0 tok' }),
    ])
  );
  const selEl = /** @type {HTMLSelectElement} */ (
    el(
      'select',
      { class: 'gcb-op-select', 'aria-label': 'Target file input' },
      (fileInputs.length ? fileInputs : [{ label: 'First <input type="file"> on page', selector: 'input[type="file"]' }]).map((f) =>
        el('option', { value: f.selector || 'input[type="file"]', text: `${f.label || 'File input'} (${f.selector || 'input[type="file"]'})` })
      )
    )
  );
  const statusEl = el('div', { class: 'gcb-op-sel', text: 'Choose any file below to attach directly via DataTransfer.' });
  const filePicker = /** @type {HTMLInputElement} */ (
    el('input', {
      type: 'file',
      class: 'gcb-op-input',
      onChange: async () => {
        const file = filePicker.files?.[0];
        if (!file) return;
        if (file.size > 10 * 1024 * 1024) {
          statusEl.textContent = '⚠️ File too large (>10 MB limit for extension bridge).';
          return;
        }
        statusEl.textContent = `⏳ Attaching ${file.name}…`;
        const buf = await file.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let bin = '';
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        const res = await sendBg({
          action: 'operatorAttachFile',
          tabId,
          selector: selEl.value,
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          base64: btoa(bin),
        });
        statusEl.textContent = res?.ok
          ? `✅ Attached ${res.fileName} (${Math.round((res.size || 0) / 1024)} KB) to ${res.selector}`
          : `⚠️ ${res?.error || 'Could not attach file'}`;
      },
    })
  );
  box.appendChild(el('div', { class: 'gcb-op-el-card' }, [selEl, filePicker, statusEl]));
  wrap.appendChild(box);
  streamEl.appendChild(wrap);
  scrollFn();
}

/**
 * Render deep developer inspection details for a DOM element (selector, XPath, box, attributes,
 * dataset, ARIA, computed styles, and outerHTML) with interactive highlight, click, copy, and JSON export.
 * @param {HTMLElement} streamEl
 * @param {any} elem
 * @param {number | null} tabId
 * @param {(msg:any) => Promise<any>} sendBg
 * @param {() => void} scrollFn
 */
export function appendOperatorElementDetailCard(streamEl, elem, tabId, sendBg, scrollFn) {
  const wrap = el('div', { class: 'gcb-msg bot' });
  const box = el('div', { class: 'gcb-op-card-list' });
  const rectTxt = elem.rect ? `${elem.rect.width}×${elem.rect.height} @ (${elem.rect.x}, ${elem.rect.y})` : '—';

  box.appendChild(
    el('div', { class: 'gcb-op-card-head' }, [
      el('strong', { text: `🔎 Element Details: <${elem.tag}>${elem.id ? `#${elem.id}` : ''}` }),
      el('span', { class: 'gcb-usage-pill', text: `${elem.visible ? 'Visible' : 'Hidden'} · ${rectTxt}` }),
    ])
  );

  const card = el('div', { class: 'gcb-op-el-card' });
  card.appendChild(el('code', { class: 'gcb-op-sel', text: `CSS: ${elem.selector}\nXPath: ${elem.xpath}` }));
  if (elem.text) {
    card.appendChild(el('div', { class: 'gcb-op-sel', text: `Text: ${elem.text.slice(0, 260)}` }));
  }

  card.appendChild(
    el('div', { class: 'gcb-op-el-ctrl' }, [
      el('button', {
        type: 'button',
        class: 'gcb-img-btn',
        text: '🎯 Highlight',
        onClick: () => sendBg({ action: 'operatorElementAction', tabId, op: 'highlight', selector: elem.selector }),
      }),
      el('button', {
        type: 'button',
        class: 'gcb-img-btn',
        text: '👆 Click',
        onClick: () => sendBg({ action: 'operatorElementAction', tabId, op: 'click', selector: elem.selector }),
      }),
      el('button', {
        type: 'button',
        class: 'gcb-img-btn',
        text: '📋 Selector',
        onClick: () => copyJsonText(elem.selector),
      }),
      el('button', {
        type: 'button',
        class: 'gcb-img-btn',
        text: '📋 XPath',
        onClick: () => copyJsonText(elem.xpath),
      }),
      el('button', {
        type: 'button',
        class: 'gcb-img-btn',
        text: '⬇ JSON',
        onClick: () => downloadJsonFile(`element-${elem.tag}-${Date.now()}.json`, elem),
      }),
    ])
  );

  const metaPre = el('pre', {
    class: 'gcb-api-run-out',
    text: JSON.stringify(
      {
        attributes: elem.attributes,
        dataset: elem.dataset,
        aria: elem.aria,
        styles: elem.styles,
      },
      null,
      2
    ).slice(0, 4000),
  });
  const metaSummary = el('summary', { text: 'Attributes, dataset (data-*), ARIA & Computed Styles' });
  card.appendChild(
    el('details', { class: 'gcb-api-details', open: true }, [
      metaSummary,
      buildJsonToolsBar(() => elem, metaPre, 'element-details', metaSummary),
      metaPre,
    ])
  );

  if (elem.outerHTML) {
    card.appendChild(
      el('details', { class: 'gcb-api-details' }, [
        el('summary', { text: 'outerHTML snippet' }),
        el('pre', { class: 'gcb-api-run-out', text: elem.outerHTML }),
      ])
    );
  }

  box.appendChild(card);
  wrap.appendChild(box);
  streamEl.appendChild(wrap);
  scrollFn();
}

/**
 * Render structured exposed web data (JSON-LD, __NEXT_DATA__, embedded JSON scripts, meta, forms, storage)
 * with live JSONPath filtering and JSON download.
 * @param {HTMLElement} streamEl
 * @param {any} webData
 * @param {() => void} scrollFn
 */
export function appendOperatorWebDataCard(streamEl, webData, scrollFn) {
  const wrap = el('div', { class: 'gcb-msg bot' });
  const box = el('div', { class: 'gcb-op-card-list' });
  const jsonLdCount = Array.isArray(webData?.jsonLd) ? webData.jsonLd.length : 0;
  const embCount = Array.isArray(webData?.embeddedJson) ? webData.embeddedJson.length : 0;
  const globalCount = Object.keys(webData?.globals || {}).length;
  const metaCount = Object.keys(webData?.meta || {}).length;

  box.appendChild(
    el('div', { class: 'gcb-op-card-head' }, [
      el('strong', { text: `🧬 Exposed Page Data (JSON-LD: ${jsonLdCount}, Embedded JSON: ${embCount}, Globals: ${globalCount}, Meta: ${metaCount})` }),
      el('span', { class: 'gcb-usage-pill', text: '🖥️ Local · 0 tok' }),
    ])
  );

  const pre = el('pre', {
    class: 'gcb-api-run-out',
    text: JSON.stringify(webData, null, 2).slice(0, 4500),
  });
  const card = el('div', { class: 'gcb-op-el-card' }, [
    buildJsonToolsBar(() => webData, pre, 'page-exposed-data'),
    pre,
  ]);
  box.appendChild(card);
  wrap.appendChild(box);
  streamEl.appendChild(wrap);
  scrollFn();
}

/**
 * Render JSONPath query results extracted from an API response with Copy/Download/live re-query.
 * @param {HTMLElement} streamEl
 * @param {{ title: string, path: string, matches: any[], sourceUrl?: string }} payload
 * @param {() => void} scrollFn
 */
export function appendOperatorJsonResultCard(streamEl, payload, scrollFn) {
  const wrap = el('div', { class: 'gcb-msg bot' });
  const box = el('div', { class: 'gcb-op-card-list' });
  const matches = Array.isArray(payload?.matches) ? payload.matches : [];
  const viewData = matches.length === 1 ? matches[0] : matches;

  box.appendChild(
    el('div', { class: 'gcb-op-card-head' }, [
      el('strong', { text: `🧩 ${payload.title} · ${payload.path} (${matches.length} result${matches.length === 1 ? '' : 's'})` }),
      el('span', { class: 'gcb-usage-pill', text: '🖥️ Local · 0 tok' }),
    ])
  );

  const pre = el('pre', {
    class: 'gcb-api-run-out',
    text: JSON.stringify(viewData, null, 2).slice(0, 4500),
  });
  const card = el('div', { class: 'gcb-op-el-card' }, [
    payload.sourceUrl ? el('code', { class: 'gcb-op-sel', text: payload.sourceUrl }) : null,
    buildJsonToolsBar(() => viewData, pre, 'jsonpath-extract'),
    pre,
  ]);
  box.appendChild(card);
  wrap.appendChild(box);
  streamEl.appendChild(wrap);
  scrollFn();
}

/**
 * Render newly expanded/popped content discovered after clicking an element in the controlled tab.
 * @param {HTMLElement} streamEl
 * @param {string} label
 * @param {string} text
 * @param {() => void} scrollFn
 */
export function appendOperatorRevealedCard(streamEl, label, text, scrollFn) {
  const wrap = el('div', { class: 'gcb-msg bot' });
  const box = el('div', { class: 'gcb-op-card-list' });
  box.appendChild(
    el('div', { class: 'gcb-op-card-head' }, [
      el('strong', { text: `📦 Expanded / Revealed Data (${String(label || 'Element').slice(0, 48)})` }),
      el('div', { style: 'display:flex;gap:5px;align-items:center' }, [
        el('button', {
          type: 'button',
          class: 'gcb-img-btn',
          text: '📋 Copy',
          onClick: () => copyJsonText(text),
        }),
        el('button', {
          type: 'button',
          class: 'gcb-img-btn',
          text: '⬇ .txt',
          onClick: () => {
            const a = document.createElement('a');
            const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
            a.href = url;
            a.download = `revealed-data-${Date.now()}.txt`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          },
        }),
        el('span', { class: 'gcb-usage-pill', text: '🖥️ Local · 0 tok' }),
      ]),
    ])
  );
  box.appendChild(
    el('div', { class: 'gcb-op-el-card' }, [
      el('pre', { class: 'gcb-api-run-out', text: String(text || '').slice(0, 5000) }),
    ])
  );
  wrap.appendChild(box);
  streamEl.appendChild(wrap);
  scrollFn();
}
