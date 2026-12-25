import { createAnimeMascot, normalizeMascotCorner, normalizeMascotVoiceConfig } from './chatbot/anime-mascot.js';
import { createMascotEventController } from './agent/mascot-events.js';

/* ISOLATED world — bridges page postMessage → extension background,
   and hosts the DOM element picker, the workflow recorder and the
   in-page step player (multi-strategy locators, waiting, self-healing).
   Runs in every frame; wrapped so a second injection is a no-op. */
(() => {
if (window.__tdmContentScript) return;
window.__tdmContentScript = true;

const pageOrigin = window.location.origin;
const isTopFrame = window === window.top;
const frameUrlOf = () => location.origin + location.pathname;
const tick = (ms) => new Promise((r) => setTimeout(r, ms));

/* ════════════════════════════════════════════════════════════════
   Locator engine — several independent ways to find the same element
   ════════════════════════════════════════════════════════════════ */
function cssEscape(s) {
  try { return CSS.escape(s); } catch (_) { return String(s).replace(/([^\w-])/g, '\\$1'); }
}
const escAttrVal = (v) => String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
function isDynamicId(id) {
  if (!id) return true;
  return /^\d/.test(id) || /^(ember|react|mui|radix|headlessui|yui_|ext-|cdk-|mat-|ngb-|:|__)/i.test(id) || /\d{3,}/.test(id) || /^[a-f0-9-]{16,}$/i.test(id) || id.length > 48;
}
function stableClasses(el) {
  return [...(el.classList || [])].filter((c) => c && c.length < 40
    && !/^(active|hover|focus|focused|selected|open|opened|show|shown|visible|hidden|disabled|checked|expanded|collapsed|loading|ng-|css-|sc-|jsx-|svelte-|is-|has-|js-|_)/.test(c)
    && !/\d{3,}/.test(c) && !/__[A-Za-z0-9]{4,}$/.test(c) && !/^[a-z]{1,3}-?[a-z0-9]{6,}$/i.test(c)).slice(0, 2);
}
const rootOf = (el) => { const r = el.getRootNode ? el.getRootNode() : document; return r && r.nodeType === 11 && r.host ? r : document; };
function shadowChain(el) {
  const hosts = []; let r = el.getRootNode();
  while (r && r.nodeType === 11 && r.host) { hosts.unshift(r.host); r = r.host.getRootNode(); }
  return hosts;
}
function cssPath(el, root) {
  const parts = []; let node = el;
  const uniq = (sel) => { try { return root.querySelectorAll(sel).length === 1; } catch (_) { return false; } };
  while (node && node.nodeType === 1 && node !== root && node.tagName !== 'HTML') {
    let part = node.tagName.toLowerCase();
    if (node.id && !isDynamicId(node.id) && uniq('#' + cssEscape(node.id))) { parts.unshift('#' + cssEscape(node.id)); break; }
    const cls = stableClasses(node);
    if (cls.length) part += '.' + cls.map(cssEscape).join('.');
    const pn = node.parentNode;
    const siblings = pn && pn.children ? [...pn.children].filter((c) => c.tagName === node.tagName) : [];
    if (siblings.length > 1) part += `:nth-of-type(${siblings.indexOf(node) + 1})`;
    parts.unshift(part);
    const cand = parts.join(' > ');
    if (uniq(cand)) return cand;
    node = node.parentElement;
  }
  return parts.join(' > ');
}
function xpathOf(el, root) {
  root = root || rootOf(el);
  const segs = []; let node = el;
  while (node && node.nodeType === 1 && node !== root) {
    if (node.id && !isDynamicId(node.id) && root === document) { segs.unshift(`//*[@id="${node.id}"]`); break; }
    let i = 1; let sib = node.previousElementSibling;
    while (sib) { if (sib.tagName === node.tagName) i++; sib = sib.previousElementSibling; }
    segs.unshift(`${node.tagName.toLowerCase()}[${i}]`);
    node = node.parentElement;
  }
  if (segs[0]?.startsWith('//')) return segs.join('/');
  return (root === document ? '/' : './') + segs.join('/');
}
const normText = (el) => ((el && (el.innerText != null ? el.innerText : el.textContent)) || '').replace(/\s+/g, ' ').trim();
function labelTextOf(el) {
  try {
    if (el.labels && el.labels.length) return normText(el.labels[0]).slice(0, 80);
    const lb = el.getAttribute('aria-labelledby');
    if (lb) { const t = lb.split(/\s+/).map((id) => normText(document.getElementById(id))).filter(Boolean).join(' '); if (t) return t.slice(0, 80); }
  } catch (_) {}
  return '';
}
/* Build the ordered list of locators for an element (most stable first). */
function buildLocators(el) {
  const root = rootOf(el); const tag = el.tagName.toLowerCase(); const L = [];
  const uniq = (sel) => { try { return root.querySelectorAll(sel).length === 1; } catch (_) { return false; } };
  const attr = (a) => el.getAttribute(a);
  for (const a of ['data-testid', 'data-test', 'data-cy', 'data-qa', 'data-test-id', 'data-automation-id', 'data-tid']) {
    const v = attr(a); if (v) { const s = `[${a}="${escAttrVal(v)}"]`; if (uniq(s)) L.push({ k: 'testid', v: s }); }
  }
  if (el.id && !isDynamicId(el.id) && uniq('#' + cssEscape(el.id))) L.push({ k: 'id', v: '#' + cssEscape(el.id) });
  const name = attr('name');
  if (name) {
    const s = `${tag}[name="${escAttrVal(name)}"]`;
    if (uniq(s)) L.push({ k: 'name', v: s });
    else {
      const f = el.form || el.closest('form');
      const fs = f ? (f.id && !isDynamicId(f.id) ? '#' + cssEscape(f.id) : (f.getAttribute('name') ? `form[name="${escAttrVal(f.getAttribute('name'))}"]` : null)) : null;
      if (fs && uniq(fs + ' ' + s)) L.push({ k: 'name', v: fs + ' ' + s });
    }
  }
  const aria = attr('aria-label'); if (aria) { const s = `${tag}[aria-label="${escAttrVal(aria)}"]`; if (uniq(s)) L.push({ k: 'aria', v: s }); }
  const ph = attr('placeholder'); if (ph) { const s = `${tag}[placeholder="${escAttrVal(ph)}"]`; if (uniq(s)) L.push({ k: 'placeholder', v: s }); }
  const title = attr('title'); if (title && title.length < 80) { const s = `${tag}[title="${escAttrVal(title)}"]`; if (uniq(s)) L.push({ k: 'title', v: s }); }
  const href = attr('href'); if (tag === 'a' && href && !/^(#|javascript:)/i.test(href)) { const s = `a[href="${escAttrVal(href)}"]`; if (uniq(s)) L.push({ k: 'href', v: s }); }
  const role = attr('role'); const type = attr('type');
  if (tag === 'input' && type && name == null && uniq(`input[type="${type}"]`)) L.push({ k: 'type', v: `input[type="${type}"]` });
  const path = cssPath(el, root); if (path) L.push({ k: 'css', v: path });
  const lbl = labelTextOf(el); if (lbl) L.push({ k: 'label', v: lbl, tag });
  const text = normText(el).slice(0, 80);
  if (text && text.length <= 80 && (/^(a|button|label|option|li|td|th|span|div|p|h[1-6]|summary|legend|dt|dd|nav|section)$/.test(tag) || role)) L.push({ k: 'text', v: text, tag });
  L.push({ k: 'xpath', v: xpathOf(el, root) });
  try { const r = el.getBoundingClientRect(); if (r.width || r.height) L.push({ k: 'point', tag, x: Math.round(r.left + r.width / 2 + scrollX), y: Math.round(r.top + r.height / 2 + scrollY) }); } catch (_) {}
  return L;
}
const PRIMARY_KINDS = ['testid', 'id', 'name', 'aria', 'placeholder', 'title', 'href', 'type', 'css'];
function primarySelector(locs) { const p = locs.find((l) => PRIMARY_KINDS.includes(l.k)); return p ? p.v : (locs.find((l) => l.k === 'xpath')?.v || ''); }

function isVisible(el) {
  if (!el || el.nodeType !== 1) return false;
  try { if (typeof el.checkVisibility === 'function') return el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }); } catch (_) {}
  const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
  return !!(r.width || r.height) && cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0';
}
const isDisabled = (el) => !!(el.disabled || el.getAttribute('aria-disabled') === 'true' || el.closest?.('fieldset[disabled]'));
function findByLocator(loc, root) {
  try {
    switch (loc.k) {
      case 'text': {
        const tag = loc.tag || '*'; const all = [...root.querySelectorAll(tag)];
        let list = all.filter((e) => normText(e) === loc.v);
        if (!list.length && loc.v.length > 3) list = all.filter((e) => normText(e).includes(loc.v) && normText(e).length < loc.v.length * 3);
        return list;
      }
      case 'label': {
        const out = [];
        for (const lb of root.querySelectorAll('label')) {
          if (normText(lb) !== loc.v) continue;
          const forId = lb.getAttribute('for');
          const c = lb.control || (forId && typeof root.getElementById === 'function' ? root.getElementById(forId) : null) || lb.querySelector('input,select,textarea,[contenteditable]');
          if (c) out.push(c);
        }
        if (!out.length) for (const e of root.querySelectorAll('[aria-labelledby]')) { if (labelTextOf(e) === loc.v) out.push(e); }
        return out;
      }
      case 'xpath': {
        const ctx = root === document ? document : root;
        const res = document.evaluate(loc.v, ctx, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
        const out = []; for (let i = 0; i < res.snapshotLength; i++) out.push(res.snapshotItem(i));
        return out;
      }
      case 'point': {
        const targetY = loc.y - innerHeight / 2;
        if (Math.abs(scrollY - targetY) > innerHeight / 2) window.scrollTo(scrollX, Math.max(0, targetY));
        let e = root.elementFromPoint ? root.elementFromPoint(loc.x - scrollX, loc.y - scrollY) : document.elementFromPoint(loc.x - scrollX, loc.y - scrollY);
        while (e && e.shadowRoot && root === document) { const inner = e.shadowRoot.elementFromPoint(loc.x - scrollX, loc.y - scrollY); if (!inner || inner === e) break; e = inner; }
        return e && (!loc.tag || e.tagName.toLowerCase() === loc.tag) ? [e] : [];
      }
      default: return [...root.querySelectorAll(loc.v)];
    }
  } catch (_) { return []; }
}
function resolveRoot(step) {
  let root = document;
  for (const hs of (step.shadow || [])) { let h = null; try { h = root.querySelector(hs); } catch (_) {} if (!h || !h.shadowRoot) return null; root = h.shadowRoot; }
  return root;
}
function locatorsOf(step) {
  const base = step.selector ? [{ k: 'selector', v: step.selector }] : [];
  const extra = (Array.isArray(step.locators) ? step.locators : []).filter((l) => l && l.k && !(l.v === step.selector && l.k !== 'text' && l.k !== 'label'));
  return [...base, ...extra];
}
/* One attempt to find the element; returns which strategy matched. */
function resolveOnce(step) {
  const root = resolveRoot(step);
  if (!root) return { el: null, reason: 'Shadow host not found: ' + (step.shadow || []).join(' >>> ') };
  const locs = locatorsOf(step);
  if (!locs.length) return { el: null, reason: 'Step has no selector' };
  for (let i = 0; i < locs.length; i++) {
    const loc = locs[i];
    const list = findByLocator(loc, root).filter((e) => e && e.nodeType === 1 && !e.hasAttribute('data-tdm-picker'));
    if (!list.length) continue;
    const vis = list.filter(isVisible); const pool = vis.length ? vis : list;
    let el = pool[0];
    if (pool.length > 1) {
      const byText = step.text ? pool.find((e) => normText(e) === step.text) : null;
      const byTag = step.tag ? pool.find((e) => e.tagName.toLowerCase() === step.tag) : null;
      el = byText || byTag || pool[0];
    }
    return { el, strategy: loc.k, locator: loc, index: i, ambiguous: pool.length > 1 ? pool.length : 0, tried: i + 1 };
  }
  return { el: null, tried: locs.length };
}
async function waitForElement(step, timeout, need = {}) {
  const t0 = Date.now(); let last = null;
  while (true) {
    const r = resolveOnce(step);
    if (r.el) {
      const vis = isVisible(r.el); const dis = isDisabled(r.el);
      if ((!need.visible || vis) && (!need.enabled || !dis)) return { ...r, waitedMs: Date.now() - t0 };
      last = { ...r, el: null, reason: !vis && need.visible ? 'Element found but not visible' : 'Element found but disabled', found: r };
    } else last = r;
    if (Date.now() - t0 >= timeout) return last || { el: null };
    await tick(100);
  }
}
async function until(fn, timeout) {
  const t0 = Date.now();
  while (true) { try { if (fn()) return true; } catch (_) {} if (Date.now() - t0 >= timeout) return false; await tick(100); }
}
function notFoundMessage(step, r) {
  const locs = locatorsOf(step);
  const first = locs[0] ? (locs[0].k === 'text' ? `text "${locs[0].v}"` : locs[0].v) : '(no selector)';
  if (r && r.reason) return `${r.reason}: ${first}`;
  return `Element not found: ${first}${locs.length > 1 ? ` (tried ${locs.length} locator strategies)` : ''}`;
}

/* ════════════════════════════════════════════════════════════════
   Realistic input simulation
   ════════════════════════════════════════════════════════════════ */
function fire(el, type, init = {}) {
  const base = { bubbles: !/^(focus|blur|mouseenter|mouseleave|pointerenter|pointerleave)$/.test(type), cancelable: true, composed: true, view: window };
  let ev;
  if (/^pointer/.test(type)) ev = new PointerEvent(type, { ...base, ...init });
  else if (/^key/.test(type)) ev = new KeyboardEvent(type, { ...base, ...init });
  else if (/^(mouse|click|dblclick|contextmenu)/.test(type)) ev = new MouseEvent(type, { ...base, ...init });
  else if (/^(focus|blur)/.test(type)) ev = new FocusEvent(type, { ...base, ...init });
  else if (/input$/.test(type)) ev = new InputEvent(type, { ...base, ...init });
  else ev = new Event(type, { ...base, ...init });
  return el.dispatchEvent(ev);
}
function center(el) { const r = el.getBoundingClientRect(); return { clientX: Math.round(r.left + r.width / 2), clientY: Math.round(r.top + r.height / 2) }; }
function mouseInit(el, extra = {}) { const c = center(el); return { ...c, screenX: c.clientX, screenY: c.clientY, button: 0, buttons: 1, pointerId: 1, pointerType: 'mouse', isPrimary: true, ...extra }; }
async function realHover(el) {
  el.scrollIntoView({ block: 'center', inline: 'nearest' }); await tick(40);
  const m = mouseInit(el, { buttons: 0 });
  fire(el, 'pointerover', m); fire(el, 'pointerenter', m); fire(el, 'mouseover', m); fire(el, 'mouseenter', m); fire(el, 'pointermove', m); fire(el, 'mousemove', m);
}
async function realClick(el, { count = 1, button = 0 } = {}) {
  await realHover(el);
  const m = mouseInit(el, { button });
  for (let i = 1; i <= count; i++) {
    const down = fire(el, 'pointerdown', { ...m, detail: i });
    if (down) fire(el, 'mousedown', { ...m, detail: i });
    try { if (document.activeElement !== el && typeof el.focus === 'function') el.focus({ preventScroll: true }); } catch (_) {}
    fire(el, 'pointerup', { ...m, buttons: 0, detail: i });
    fire(el, 'mouseup', { ...m, buttons: 0, detail: i });
    fire(el, 'click', { ...m, buttons: 0, detail: i });
  }
  if (count === 2) fire(el, 'dblclick', { ...m, buttons: 0, detail: 2 });
}
function nativeSet(el, v) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : el instanceof HTMLInputElement ? HTMLInputElement.prototype : null;
  const d = proto && Object.getOwnPropertyDescriptor(proto, 'value');
  if (d && d.set) d.set.call(el, v); else el.value = v;
}
const KEYCODES = { Enter: 13, Tab: 9, Escape: 27, Backspace: 8, Delete: 46, ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39, Home: 36, End: 35, PageUp: 33, PageDown: 34, ' ': 32 };
const codeFor = (key) => KEYCODES[key] ? (key === ' ' ? 'Space' : key) : (/^[a-z]$/i.test(key) ? 'Key' + key.toUpperCase() : /^\d$/.test(key) ? 'Digit' + key : key);
function keyInit(key, mods = {}) {
  const kc = KEYCODES[key] || (key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0);
  return { key, code: codeFor(key), keyCode: kc, which: kc, ctrlKey: !!mods.ctrlKey, shiftKey: !!mods.shiftKey, altKey: !!mods.altKey, metaKey: !!mods.metaKey };
}
async function typeInto(el, value, mode) {
  el.scrollIntoView({ block: 'center', inline: 'nearest' }); await tick(30);
  const m = mouseInit(el);
  fire(el, 'pointerdown', m); fire(el, 'mousedown', m);
  try { el.focus({ preventScroll: true }); } catch (_) {}
  fire(el, 'pointerup', { ...m, buttons: 0 }); fire(el, 'mouseup', { ...m, buttons: 0 }); fire(el, 'click', { ...m, buttons: 0 });
  if (el.isContentEditable) {
    const sel = getSelection(); const range = document.createRange(); range.selectNodeContents(el); sel.removeAllRanges(); sel.addRange(range);
    let ok = false; try { ok = document.execCommand('insertText', false, value); } catch (_) {}
    if (!ok) { el.textContent = value; fire(el, 'input', { inputType: 'insertText', data: value }); }
    return;
  }
  if (!('value' in el)) throw new Error('Element is not an editable field');
  try { if (typeof el.select === 'function') el.select(); } catch (_) {}
  if (el.value) { nativeSet(el, ''); fire(el, 'input', { inputType: 'deleteContentBackward' }); }
  const fast = mode === 'fast' || value.length > 300 || /^(date|time|datetime-local|month|week|color|range|number|file)$/.test(el.type || '');
  if (fast) {
    nativeSet(el, value); fire(el, 'input', { inputType: 'insertText', data: value });
  } else {
    for (const ch of value) {
      const ki = keyInit(ch);
      if (!fire(el, 'keydown', ki)) { fire(el, 'keyup', ki); continue; }
      fire(el, 'keypress', { ...ki, charCode: ch.charCodeAt(0) });
      if (fire(el, 'beforeinput', { inputType: 'insertText', data: ch })) {
        nativeSet(el, (el.value || '') + ch);
        fire(el, 'input', { inputType: 'insertText', data: ch });
      }
      fire(el, 'keyup', ki);
      if (mode === 'human') await tick(12);
    }
  }
  fire(el, 'change');
}
async function selectOption(el, value) {
  if (el instanceof HTMLSelectElement) {
    const opts = [...el.options]; const want = String(value ?? '');
    const opt = opts.find((o) => o.value === want) || opts.find((o) => normText(o) === want) || opts.find((o) => normText(o).toLowerCase() === want.toLowerCase()) || opts.find((o) => normText(o).toLowerCase().includes(want.toLowerCase()));
    if (!opt) throw new Error(`No option "${want}" in select (${opts.slice(0, 8).map((o) => o.value || normText(o)).join(', ')}${opts.length > 8 ? ', …' : ''})`);
    el.focus({ preventScroll: true });
    nativeSet(el, opt.value); opt.selected = true;
    fire(el, 'input'); fire(el, 'change');
    return opt.value;
  }
  /* custom dropdown: open it, then click the option by text */
  await realClick(el); await tick(250);
  const want = String(value ?? '').toLowerCase();
  const cands = [...document.querySelectorAll('[role=option],[role=menuitem],[role=menuitemradio],li,option,.option,.item')].filter((o) => isVisible(o) && normText(o).toLowerCase() === want);
  if (!cands.length) throw new Error(`Option "${value}" not found after opening the dropdown`);
  await realClick(cands[0]);
  return value;
}
function focusNext(from, backwards) {
  const f = [...document.querySelectorAll('a[href],button,input,select,textarea,[tabindex]:not([tabindex="-1"]),[contenteditable=true]')].filter((e) => isVisible(e) && !isDisabled(e));
  const i = f.indexOf(from); const n = f[(i + (backwards ? -1 : 1) + f.length) % f.length];
  if (n) n.focus();
}
async function pressKey(el, key, mods = {}) {
  const ki = keyInit(key, mods);
  const kd = fire(el, 'keydown', ki);
  if (kd) {
    if (key.length === 1 || key === 'Enter') fire(el, 'keypress', { ...ki, charCode: key === 'Enter' ? 13 : key.charCodeAt(0) });
    if (key === 'Enter') {
      if (el.matches('input') && el.form) {
        const submitter = el.form.querySelector('button:not([type]),button[type=submit],input[type=submit]');
        if (submitter && !isDisabled(submitter)) await realClick(submitter);
        else if (typeof el.form.requestSubmit === 'function') el.form.requestSubmit();
        else el.form.submit();
      } else if (el.matches('a,button,[role=button],[role=link],summary')) await realClick(el);
    } else if (key === 'Tab') focusNext(el, !!mods.shiftKey);
    else if (key === ' ' && el.matches('button,[role=button],input[type=checkbox],input[type=radio]')) await realClick(el);
  }
  fire(el, 'keyup', ki);
}
function willNavigate(el) {
  const a = el.closest ? el.closest('a[href]') : null;
  if (a) { const h = a.getAttribute('href') || ''; if (/^(#|javascript:|mailto:|tel:)/i.test(h)) return false; if (a.target && a.target !== '_self') return false; if (a.hasAttribute('download')) return false; try { const u = new URL(h, location.href); if (u.href.split('#')[0] === location.href.split('#')[0] && u.hash) return false; } catch (_) {} return true; }
  if (el.matches && el.matches('button:not([type=button]):not([type=reset]),input[type=submit],input[type=image]') && el.form) return true;
  return false;
}
let unloading = false;
window.addEventListener('pagehide', () => { unloading = true; }, true);
window.addEventListener('beforeunload', () => { unloading = true; }, true);

/* ════════════════════════════════════════════════════════════════
   Step player (one step per call; the service worker orchestrates)
   ════════════════════════════════════════════════════════════════ */
async function domReady() { if (document.readyState === 'loading') await new Promise((r) => document.addEventListener('DOMContentLoaded', r, { once: true })); }
function flashEl(el, ms = 700) {
  ensurePickerUi();
  const r = el.getBoundingClientRect();
  Object.assign(pickerBox.style, { display: 'block', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', borderColor: '#16a34a', background: 'rgba(22,163,74,0.14)' });
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => { if (!pickerActive) { pickerBox.style.display = 'none'; pickerBox.style.borderColor = '#7c3aed'; pickerBox.style.background = 'rgba(124,58,237,0.12)'; } }, ms);
}
async function playStep(step, opts = {}, early = () => {}) {
  const t0 = Date.now();
  const timeout = Math.max(500, Number(step.timeoutMs || opts.timeoutMs || 8000));
  const vars = opts.vars || {};
  const sub = (s) => typeof s === 'string' ? s.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s;
  const out = (o = {}) => ({ ok: true, ...o, ms: Date.now() - t0, url: location.href });
  const fail = (error, extra = {}) => ({ ok: false, error, ...extra, ms: Date.now() - t0, url: location.href });
  unloading = false;
  try {
    await domReady();
    switch (step.type) {
      case 'wait': await tick(Math.min(60000, Number(step.delayMs) || 1000)); return out();
      case 'navigate': case 'screenshot': return out();
      case 'assertUrl': {
        const want = sub(step.url || step.text || step.value || '');
        return (await until(() => location.href.includes(want), timeout)) ? out() : fail(`URL "${location.href}" does not contain "${want}"`);
      }
      case 'assertText': case 'assertNoText': {
        const want = sub(step.text || '');
        const has = () => { const el = step.selector || step.locators ? resolveOnce(step).el : null; return ((el || document.body)?.innerText || '').includes(want); };
        const ok = step.type === 'assertText' ? await until(has, timeout) : await until(() => !has(), timeout);
        return ok ? out() : fail(step.type === 'assertText' ? `Text not found on page: "${want}"` : `Text still present: "${want}"`);
      }
      case 'assertSelector': case 'waitFor': {
        const r = await waitForElement(step, timeout, { visible: true });
        return r.el ? out({ strategy: r.strategy, healed: r.index > 0 ? r.locator : null, waitedMs: r.waitedMs }) : fail(notFoundMessage(step, r));
      }
      case 'assertHidden': {
        const ok = await until(() => { const r = resolveOnce(step); return !r.el || !isVisible(r.el); }, timeout);
        return ok ? out() : fail('Element is still visible: ' + (step.selector || ''));
      }
      case 'scroll': {
        if (step.selector || step.locators) { const r = await waitForElement(step, timeout, {}); if (!r.el) return fail(notFoundMessage(step, r)); r.el.scrollIntoView({ block: 'center', behavior: 'instant' }); return out({ strategy: r.strategy }); }
        window.scrollTo({ top: Number(step.value ?? step.y ?? 0) || 0, left: Number(step.x) || 0, behavior: 'instant' }); await tick(80); return out();
      }
    }
    const actionable = /^(click|dblclick|input|select|keydown|check)$/.test(step.type);
    const r = await waitForElement(step, timeout, { visible: step.type !== 'assertValue', enabled: actionable });
    if (!r.el) return fail(notFoundMessage(step, r));
    const el = r.el;
    const meta = { strategy: r.strategy, healed: r.index > 0 ? r.locator : null, suggested: r.index > 0 ? primarySelector(buildLocators(el)) : null, ambiguous: r.ambiguous || 0, matched: `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''} "${normText(el).slice(0, 40)}"`, waitedMs: r.waitedMs };
    if (opts.highlight !== false) flashEl(el);
    switch (step.type) {
      case 'hover': await realHover(el); return out(meta);
      case 'click': case 'dblclick': {
        if (step.checked != null && /^(checkbox|radio)$/.test(el.type || '') && el.checked === !!step.checked) return out({ ...meta, note: 'already ' + (step.checked ? 'checked' : 'unchecked') });
        const nav = willNavigate(el);
        /* a click that will unload the page: answer first, then click — otherwise the reply is lost with the page
           and the service worker could not tell "done, navigating" from "never delivered" */
        if (nav) early(out({ ...meta, navigating: true }));
        await realClick(el, { count: step.type === 'dblclick' ? 2 : 1 });
        if (nav || unloading) return out({ ...meta, navigating: true });
        await tick(120);
        return out({ ...meta, navigating: unloading });
      }
      case 'input': {
        if (step.secret && (!step.value || /^[•*]+$/.test(step.value))) return fail('Secret value is not stored — edit the step (✎) and enter it, or reference a run variable like {{password}}');
        await typeInto(el, String(sub(step.value ?? '')), opts.typing || 'natural');
        return out({ ...meta, value: 'value' in el ? String(el.value).slice(0, 80) : undefined });
      }
      case 'select': { const v = await selectOption(el, sub(step.value ?? '')); return out({ ...meta, value: v }); }
      case 'keydown': {
        const key = step.key || 'Enter';
        if (key === 'Enter' && el.form && el.matches('input')) early(out({ ...meta, navigating: true })); /* implicit form submission may unload the page */
        await pressKey(el, key, step);
        if (unloading) return out({ ...meta, navigating: true });
        await tick(step.key === 'Enter' ? 200 : 60);
        return out({ ...meta, navigating: unloading });
      }
      case 'assertValue': {
        const want = String(sub(step.value ?? '')); const got = 'value' in el ? String(el.value ?? '') : normText(el);
        const ok = step.contains ? got.includes(want) : got === want;
        return ok ? out(meta) : fail(`Expected ${step.contains ? 'to contain' : ''} "${want}" but field has "${got.slice(0, 80)}"`, meta);
      }
    }
    return fail('Unknown step type: ' + step.type);
  } catch (err) { return fail(String(err?.message || err)); }
}
/* Dry-run: which locator would be used right now (no waiting, no action) */
function resolveReport(step) {
  const r = resolveOnce(step);
  if (!r.el) return { found: false, reason: r.reason || notFoundMessage(step, r), tried: r.tried };
  return { found: true, strategy: r.strategy, healed: r.index > 0, ambiguous: r.ambiguous || 0, visible: isVisible(r.el), disabled: isDisabled(r.el), matched: `${r.el.tagName.toLowerCase()}${r.el.id ? '#' + r.el.id : ''} "${normText(r.el).slice(0, 40)}"`, suggestedSelector: r.index > 0 ? primarySelector(buildLocators(r.el)) : null };
}
function stepFrameMatches(step) {
  if (!step.frameUrl) return isTopFrame;
  return frameUrlOf() === step.frameUrl || location.href === step.frameUrl;
}

/* ════════════════════════════════════════════════════════════════
   Element description (DOM inspector / picker)
   ════════════════════════════════════════════════════════════════ */
function describeElement(el) {
  const rect = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  const attrs = {};
  for (const a of el.attributes) attrs[a.name] = a.value.slice(0, 300);
  const styleKeys = ['display', 'position', 'width', 'height', 'margin', 'padding', 'color', 'background-color', 'font-size', 'font-family', 'font-weight', 'line-height', 'border', 'border-radius', 'z-index', 'opacity', 'flex', 'grid-template-columns', 'overflow', 'cursor', 'box-shadow', 'text-align'];
  const styles = {};
  styleKeys.forEach((k) => { styles[k] = cs.getPropertyValue(k); });
  const px = (k) => Math.round(parseFloat(cs.getPropertyValue(k)) || 0);
  const box = {
    margin: ['margin-top', 'margin-right', 'margin-bottom', 'margin-left'].map(px),
    border: ['border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width'].map(px),
    padding: ['padding-top', 'padding-right', 'padding-bottom', 'padding-left'].map(px),
    content: [Math.round(el.clientWidth - px('padding-left') - px('padding-right')), Math.round(el.clientHeight - px('padding-top') - px('padding-bottom'))],
  };
  const ancestors = [];
  let a = el.parentElement;
  while (a && a.nodeType === 1 && ancestors.length < 8) { ancestors.unshift(a.tagName.toLowerCase() + (a.id ? '#' + a.id : '') + (a.classList.length ? '.' + [...a.classList].slice(0, 2).join('.') : '')); a = a.parentElement; }
  const dataset = {};
  for (const [k, v] of Object.entries(el.dataset || {})) dataset[k] = String(v).slice(0, 200);
  const locators = buildLocators(el);
  const sh = shadowChain(el);
  return {
    box, ancestors, dataset, locators,
    shadow: sh.length ? sh.map((h) => cssPath(h, rootOf(h))) : undefined,
    frameUrl: isTopFrame ? undefined : frameUrlOf(),
    visible: isVisible(el),
    inViewport: rect.bottom > 0 && rect.right > 0 && rect.top < innerHeight && rect.left < innerWidth,
    contrast: (() => { try { const p = (s) => { const m = s.match(/\d+(\.\d+)?/g) || []; return m.slice(0, 3).map(Number); }; const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }; let bg = cs.backgroundColor; let n = el; while (n && /rgba\(0, 0, 0, 0\)|transparent/.test(bg)) { n = n.parentElement; bg = n ? getComputedStyle(n).backgroundColor : 'rgb(255, 255, 255)'; } const l1 = lum(p(cs.color)); const l2 = lum(p(bg)); return +((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2); } catch (_) { return null; } })(),
    tag: el.tagName.toLowerCase(),
    id: el.id || '',
    classes: [...el.classList],
    selector: primarySelector(locators),
    xpath: xpathOf(el),
    text: normText(el).slice(0, 200),
    attrs,
    rect: { x: Math.round(rect.x), y: Math.round(rect.y), w: Math.round(rect.width), h: Math.round(rect.height) },
    styles,
    outerHTML: el.outerHTML.slice(0, 1500),
    children: el.children.length,
    parent: el.parentElement ? el.parentElement.tagName.toLowerCase() + (el.parentElement.id ? '#' + el.parentElement.id : '') : '',
    accessibleName: el.getAttribute('aria-label') || el.getAttribute('alt') || el.getAttribute('title') || labelTextOf(el) || '',
    role: el.getAttribute('role') || '',
  };
}

/* ── Element picker overlay ── */
let pickerActive = false;
let pickerBox = null;
let pickerLabel = null;
function ensurePickerUi() {
  if (pickerBox) return;
  pickerBox = document.createElement('div');
  pickerBox.setAttribute('data-tdm-picker', '1');
  Object.assign(pickerBox.style, { position: 'fixed', pointerEvents: 'none', zIndex: '2147483646', border: '2px solid #7c3aed', background: 'rgba(124,58,237,0.12)', borderRadius: '3px', transition: 'all 40ms linear', display: 'none', boxSizing: 'border-box' });
  pickerLabel = document.createElement('div');
  pickerLabel.setAttribute('data-tdm-picker', '1');
  Object.assign(pickerLabel.style, { position: 'fixed', pointerEvents: 'none', zIndex: '2147483647', background: '#7c3aed', color: '#fff', font: '11px/1.4 ui-monospace, monospace', padding: '2px 6px', borderRadius: '3px', display: 'none', maxWidth: '60vw', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' });
  (document.documentElement || document.body).appendChild(pickerBox);
  (document.documentElement || document.body).appendChild(pickerLabel);
}
function deepElementFromPoint(x, y) {
  let e = document.elementFromPoint(x, y);
  while (e && e.shadowRoot) { const inner = e.shadowRoot.elementFromPoint(x, y); if (!inner || inner === e) break; e = inner; }
  return e;
}
function pickerMove(e) {
  const el = deepElementFromPoint(e.clientX, e.clientY);
  if (!el || el.hasAttribute('data-tdm-picker')) return;
  const r = el.getBoundingClientRect();
  Object.assign(pickerBox.style, { display: 'block', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  pickerLabel.textContent = `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.classList.length ? '.' + [...el.classList].slice(0, 2).join('.') : ''}  ${Math.round(r.width)}×${Math.round(r.height)}`;
  Object.assign(pickerLabel.style, { display: 'block', left: Math.max(0, r.left) + 'px', top: Math.max(0, r.top - 20) + 'px' });
}
function pickerClick(e) {
  e.preventDefault(); e.stopPropagation();
  const el = deepElementFromPoint(e.clientX, e.clientY);
  stopPicker();
  if (!el) return;
  sendPageEvent('picked', describeElement(el));
}
function pickerKey(e) { if (e.key === 'Escape') { stopPicker(); sendPageEvent('pickCancelled', null); } }
function startPicker() {
  if (pickerActive) return;
  ensurePickerUi();
  pickerActive = true;
  document.addEventListener('mousemove', pickerMove, true);
  document.addEventListener('click', pickerClick, true);
  document.addEventListener('keydown', pickerKey, true);
  document.documentElement.style.cursor = 'crosshair';
}
function stopPicker() {
  if (!pickerActive) return;
  pickerActive = false;
  document.removeEventListener('mousemove', pickerMove, true);
  document.removeEventListener('click', pickerClick, true);
  document.removeEventListener('keydown', pickerKey, true);
  document.documentElement.style.cursor = '';
  if (pickerBox) pickerBox.style.display = 'none';
  if (pickerLabel) pickerLabel.style.display = 'none';
}

/* ════════════════════════════════════════════════════════════════
   Workflow recorder
   ════════════════════════════════════════════════════════════════ */
let recording = false;
let recOpts = {};
const REC_INTERACTIVE = 'a,button,input,select,textarea,label,summary,option,[role=button],[role=link],[role=tab],[role=menuitem],[role=menuitemcheckbox],[role=menuitemradio],[role=option],[role=checkbox],[role=radio],[role=switch],[role=treeitem],[onclick],[contenteditable],[tabindex]:not([tabindex="-1"])';
const TEXT_FIELD = 'input:not([type]),input[type=text],input[type=search],input[type=email],input[type=password],input[type=number],input[type=tel],input[type=url],textarea';
const pendingInput = new Map();
let lastDown = null; let lastClick = null; let lastUrl = location.href; let scrollTimer = null; let lastScrollY = scrollY;

function recordStep(step) { sendPageEvent('recordStep', { ts: Date.now(), url: location.href, ...step }); }
function deepTarget(e) {
  const p = e.composedPath ? e.composedPath() : [];
  const t = p.find((n) => n && n.nodeType === 1) || e.target;
  return t && t.nodeType === 1 ? t : null;
}
function closestDeep(el, sel) {
  let n = el;
  while (n) { if (n.nodeType === 1 && n.matches(sel)) return n; n = n.parentElement || (n.parentNode && n.parentNode.host) || null; }
  return null;
}
function elementStep(el, extra) {
  const locs = buildLocators(el);
  const s = { tag: el.tagName.toLowerCase(), text: normText(el).slice(0, 80), selector: primarySelector(locs), locators: locs, ...extra };
  const sh = shadowChain(el);
  if (sh.length) s.shadow = sh.map((h) => cssPath(h, rootOf(h)));
  if (!isTopFrame) s.frameUrl = frameUrlOf();
  return s;
}
function labelFor(el) { return (el.getAttribute('aria-label') || normText(el) || el.value || el.getAttribute('title') || el.getAttribute('alt') || el.name || el.id || el.tagName).toString().trim().slice(0, 60); }
function recPointerDown(e) { if (!e.isTrusted || pickerActive) return; const t = deepTarget(e); if (t) lastDown = { el: t, ts: Date.now() }; }
function recClick(e) {
  if (!e.isTrusted || pickerActive) return;
  let raw = deepTarget(e);
  if (!raw || raw.hasAttribute('data-tdm-picker')) return;
  /* the element may have been removed by its own mousedown handler → use the mousedown target */
  if ((raw === document.documentElement || raw === document.body) && lastDown && Date.now() - lastDown.ts < 800) raw = lastDown.el;
  const target = closestDeep(raw, REC_INTERACTIVE) || raw;
  if (target.matches(TEXT_FIELD) || target.isContentEditable || target.matches('select,option,input[type=file]')) return;
  if (lastClick && lastClick.el === target && Date.now() - lastClick.ts < 80) return;
  lastClick = { el: target, ts: Date.now() };
  const extra = { type: 'click', label: labelFor(target) };
  if (target.matches('input[type=checkbox],input[type=radio]')) extra.checked = target.checked;
  recordStep(elementStep(target, extra));
}
function recDblClick(e) {
  if (!e.isTrusted || pickerActive) return;
  const raw = deepTarget(e); if (!raw) return;
  const target = closestDeep(raw, REC_INTERACTIVE) || raw;
  if (target.matches(TEXT_FIELD) || target.isContentEditable) return;
  recordStep(elementStep(target, { type: 'dblclick', label: labelFor(target) }));
}
function flushInput(el) {
  const p = pendingInput.get(el); if (!p) return;
  clearTimeout(p.timer); pendingInput.delete(el);
  const secret = el.type === 'password';
  const value = el.isContentEditable ? normText(el) : el.value;
  recordStep(elementStep(el, { ts: p.ts, type: 'input', value: secret ? '••••••' : value, secret, label: el.name || el.id || el.placeholder || labelTextOf(el) || 'input' }));
}
function recInput(e) {
  if (!e.isTrusted || pickerActive) return;
  const el = deepTarget(e); if (!el) return;
  const editable = el.isContentEditable || el.matches('input,textarea');
  if (!editable || el.matches('input[type=checkbox],input[type=radio],input[type=file],input[type=submit],input[type=button]')) return;
  const p = pendingInput.get(el) || { ts: Date.now() };
  clearTimeout(p.timer);
  p.timer = setTimeout(() => flushInput(el), 600);
  pendingInput.set(el, p);
}
function recChange(e) {
  if (pickerActive) return;
  const el = deepTarget(e); if (!el) return;
  /* <select> changes are accepted even when synthetic — some UI libraries set the value and dispatch change themselves */
  if (!e.isTrusted && !el.matches('select')) return;
  if (el.matches('select')) { const o = el.options[el.selectedIndex]; recordStep(elementStep(el, { type: 'select', value: el.value, label: (o ? normText(o) : el.value) || el.name || el.id || 'select' })); return; }
  if (el.matches('input[type=file]')) { recordStep(elementStep(el, { type: 'file', enabled: false, files: [...(el.files || [])].map((f) => f.name), label: 'File upload (cannot be replayed automatically)' })); return; }
  if (pendingInput.has(el)) flushInput(el);
  else if (el.matches('input') && /^(date|time|datetime-local|month|week|color|range)$/.test(el.type)) recordStep(elementStep(el, { type: 'input', value: el.value, label: el.name || el.id || el.type }));
}
function recBlur(e) { const el = deepTarget(e); if (el && pendingInput.has(el)) flushInput(el); }
const REC_KEYS = new Set(['Enter', 'Tab', 'Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End']);
function recKey(e) {
  if (!e.isTrusted || pickerActive) return;
  const el = deepTarget(e) || document.body;
  const combo = (e.ctrlKey || e.metaKey) && e.key.length === 1 && !/^[vxc]$/i.test(e.key);
  if (!REC_KEYS.has(e.key) && !combo) return;
  if (e.key === 'Tab' && !el.matches('input,textarea,select,[contenteditable]')) return;
  if (pendingInput.has(el)) flushInput(el);
  if (e.key === ' ' || (e.key === 'Enter' && el.matches('button,a,[role=button]'))) return; /* click handles activation */
  const mods = { ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, altKey: e.altKey };
  const name = (e.ctrlKey ? 'Ctrl+' : '') + (e.metaKey ? 'Meta+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey && e.key.length > 1 ? 'Shift+' : '') + e.key;
  recordStep(elementStep(el, { type: 'keydown', key: e.key, ...mods, label: 'Press ' + name }));
}
function recScroll() {
  if (!recOpts.scroll) return;
  clearTimeout(scrollTimer);
  scrollTimer = setTimeout(() => { if (Math.abs(scrollY - lastScrollY) > 100) { lastScrollY = scrollY; recordStep({ type: 'scroll', value: Math.round(scrollY), x: Math.round(scrollX), label: `Scroll to ${Math.round(scrollY)}px` }); } }, 500);
}
function recPageHide() { for (const el of [...pendingInput.keys()]) flushInput(el); }
function spaCheck() {
  if (location.href !== lastUrl) { lastUrl = location.href; recordStep({ type: 'navigate', url: location.href, implicit: true, spa: true, label: 'Wait for ' + location.href }); }
}
function startRecorder(opts, resumed) {
  recOpts = opts || {};
  if (recording) return;
  recording = true;
  document.addEventListener('pointerdown', recPointerDown, true);
  document.addEventListener('click', recClick, true);
  document.addEventListener('dblclick', recDblClick, true);
  document.addEventListener('input', recInput, true);
  document.addEventListener('change', recChange, true);
  document.addEventListener('focusout', recBlur, true);
  document.addEventListener('keydown', recKey, true);
  window.addEventListener('scroll', recScroll, true);
  window.addEventListener('pagehide', recPageHide, true);
  if (isTopFrame) {
    lastUrl = location.href; lastScrollY = scrollY;
    window.addEventListener('popstate', spaCheck);
    window.addEventListener('hashchange', spaCheck);
    if (!resumed) recordStep({ type: 'navigate', url: location.href, label: 'Open ' + location.href });
    else recordStep({ type: 'navigate', url: location.href, implicit: true, label: 'Wait for ' + location.href });
  }
}
function stopRecorder() {
  if (!recording) return;
  recording = false;
  for (const el of [...pendingInput.keys()]) flushInput(el);
  document.removeEventListener('pointerdown', recPointerDown, true);
  document.removeEventListener('click', recClick, true);
  document.removeEventListener('dblclick', recDblClick, true);
  document.removeEventListener('input', recInput, true);
  document.removeEventListener('change', recChange, true);
  document.removeEventListener('focusout', recBlur, true);
  document.removeEventListener('keydown', recKey, true);
  window.removeEventListener('scroll', recScroll, true);
  window.removeEventListener('pagehide', recPageHide, true);
  window.removeEventListener('popstate', spaCheck);
  window.removeEventListener('hashchange', spaCheck);
}

const _eventQueue = [];
let _eventFlushTimer = null;
function flushPageEvents() {
  _eventFlushTimer = null;
  if (!_eventQueue.length) return;
  const batch = _eventQueue.splice(0, _eventQueue.length);
  try {
    const msg = batch.length === 1
      ? { action: 'tdmPageEvent', event: batch[0].event, payload: batch[0].payload }
      : { action: 'tdmPageEventBatch', events: batch };
    chrome.runtime.sendMessage(msg, () => { void chrome.runtime.lastError; });
  } catch (_) {}
}
function sendPageEvent(event, payload) {
  _eventQueue.push({ event, payload });
  if (!_eventFlushTimer) _eventFlushTimer = setTimeout(flushPageEvents, 50);
}

/* Highlight an element by selector (used from the inspector's DOM tools) */
let flashTimer = null;
function flashSelector(selector) {
  let el = null;
  try { el = document.querySelector(selector); } catch (_) {}
  if (!el) return { ok: false, error: 'No element matches ' + selector };
  ensurePickerUi();
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  const r = el.getBoundingClientRect();
  Object.assign(pickerBox.style, { display: 'block', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => { if (!pickerActive) pickerBox.style.display = 'none'; }, 1800);
  return { ok: true, info: describeElement(el) };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg.action !== 'string') return false;
  if (msg.action === 'getPageContext') {
    if (!isTopFrame) return false;
    const raw = document.body?.innerText || document.documentElement?.innerText || '';
    sendResponse({ text: raw.slice(0, 15000) });
    return true;
  }
  /* recorder commands reach every frame; only the top frame answers */
  if (msg.action === 'recorderStart') { startRecorder(msg.payload || {}, false); if (isTopFrame) sendResponse({ ok: true }); return isTopFrame; }
  if (msg.action === 'recorderStop') { stopRecorder(); if (isTopFrame) sendResponse({ ok: true }); return isTopFrame; }
  /* player: the frame the step was recorded in handles it */
  if (msg.action === 'playStep') {
    const step = msg.payload?.step || {};
    if (!stepFrameMatches(step)) return false;
    let responded = false;
    const respond = (r) => { if (responded || !r) return; responded = true; try { sendResponse(r); } catch (_) {} };
    playStep(step, msg.payload?.opts || {}, respond).then(respond).catch((err) => respond({ ok: false, error: String(err?.message || err) }));
    return true;
  }
  if (msg.action === 'resolveStep') {
    const step = msg.payload?.step || {};
    if (!stepFrameMatches(step)) return false;
    try { sendResponse({ ok: true, ...resolveReport(step) }); } catch (err) { sendResponse({ ok: false, error: String(err?.message || err) }); }
    return true;
  }
  if (!isTopFrame) return false;
  switch (msg.action) {
    case 'pickerStart': startPicker(); sendResponse({ ok: true }); return true;
    case 'pickerStop': stopPicker(); sendResponse({ ok: true }); return true;
    case 'recorderStatus': sendResponse({ ok: true, recording }); return true;
    case 'flashSelector': sendResponse(flashSelector(msg.payload?.selector || '')); return true;
    case 'tdmMascotEvent': handleMascotEvent(msg); sendResponse({ ok: true }); return true;
    case 'querySelector': {
      try {
        const list = [...document.querySelectorAll(msg.payload?.selector || '')].slice(0, 50);
        sendResponse({ ok: true, count: document.querySelectorAll(msg.payload?.selector || '').length, items: list.map(describeElement) });
      } catch (err) { sendResponse({ ok: false, error: String(err?.message || err) }); }
      return true;
    }
    default: return false;
  }
});

/* Resume recording after a full page navigation (the service worker remembers which tabs record) */
try {
  chrome.runtime.sendMessage({ action: 'recorderQuery' }, (r) => {
    if (chrome.runtime.lastError || !r || !r.recording) return;
    startRecorder(r.opts || {}, true);
  });
} catch (_) {}

const _apiQueue = [];
let _apiFlushTimer = null;
function flushApiQueue() {
  _apiFlushTimer = null;
  if (!_apiQueue.length) return;
  const batch = _apiQueue.splice(0, _apiQueue.length);
  try {
    const msg = batch.length === 1
      ? { action: 'captureAPI', request: batch[0] }
      : { action: 'captureAPIBatch', requests: batch };
    chrome.runtime.sendMessage(msg, () => {
      if (chrome.runtime.lastError) {
        // Silently consume disconnected background port errors
      }
    });
  } catch (_) { /* context invalidated */ }
}
window.addEventListener('pagehide', () => { flushApiQueue(); flushPageEvents(); }, true);

window.addEventListener('message', (event) => {
  /* Reject messages from any origin other than this page */
  if (event.source !== window) return;
  if (event.origin !== pageOrigin) return;
  const data = event.data;
  if (!data?.__apiInspector || !data.payload) return;
  _apiQueue.push(data.payload);
  if (!_apiFlushTimer) _apiFlushTimer = setTimeout(flushApiQueue, 50);
});

/* Establish a dedicated MessageChannel to injected.js so page scripts cannot forge rule updates */
const _ruleChannel = typeof MessageChannel !== 'undefined' ? new MessageChannel() : null;
if (_ruleChannel) {
  try { window.postMessage({ __tdmRulePort: true }, pageOrigin, [_ruleChannel.port2]); } catch (_) {}
}
function postRuleToInjected(msg) {
  if (_ruleChannel) {
    try { _ruleChannel.port1.postMessage(msg); return; } catch (_) {}
  }
  try { window.postMessage(msg, pageOrigin); } catch (_) {}
}

/* Push current mock, header rules & capture settings to injected.js on page load */
try {
  chrome.runtime.sendMessage({ action: 'getMocks' }, (res) => {
    if (chrome.runtime.lastError) return;
    postRuleToInjected({ __apiMockRules: true, mocks: res?.mocks || [] });
  });
} catch (_) {}

function captureCfgFrom(settings) {
  const s = settings || {};
  return {
    maxBodyBytes: s.maxBodyBytes,
    captureInitiator: s.captureInitiator !== false,
    captureDomEvents: s.captureDomEvents !== false,
    captureErrors: s.captureErrors !== false,
  };
}

/* ════════════════════════════════════════════════════════════════
   Live On-Page 3D Anime Mascot Overlay (lazy-mounted & fully cleaned up)
   ════════════════════════════════════════════════════════════════ */
let _liveMascotCfg = { liveAnimations: false, liveMovement: true, mascotMood: 'auto', mascotCorner: 'bottom-right', mascotVoice: normalizeMascotVoiceConfig({}) };
let _liveMascotCtrl = null;
let _liveMascotHost = null;
let _liveMascotScrollAt = 0;
let _liveMascotMoveRaf = 0;
let _liveMascotMovePt = null;
let _liveMascotListenersBound = false;

const _liveMascotEvents = createMascotEventController({
  getMascot: () => _liveMascotCtrl,
  isEnabled: () => _liveMascotCfg.liveAnimations,
});

function isInsideChatbotPanel(ev) {
  try {
    const path = ev?.composedPath?.() || [];
    return path.some((n) => n && n.id === 'groq-chat-widget-host');
  } catch (_) {
    return false;
  }
}

function getDockedPanelAvoidRect() {
  const host = document.getElementById('groq-chat-widget-host');
  const p = host?.shadowRoot?.querySelector?.('.gcb-panel.open');
  if (!p) return null;
  const r = p.getBoundingClientRect();
  return r && r.width > 0 && r.height > 0 ? { x: r.left, y: r.top, width: r.width, height: r.height } : null;
}

const _onMascotClick = (ev) => {
  if (!_liveMascotCtrl?.isEnabled() || isInsideChatbotPanel(ev)) return;
  const t = ev.target;
  const rect = t && typeof t.getBoundingClientRect === 'function' ? t.getBoundingClientRect() : null;
  if (rect && rect.width > 0 && rect.height > 0 && rect.width < window.innerWidth * 0.9) {
    _liveMascotCtrl.moveToRect({ x: Math.round(rect.left), y: Math.round(rect.top), width: Math.round(rect.width), height: Math.round(rect.height) }, 'click', '', { speak: false, decorative: true });
  } else {
    _liveMascotCtrl.react('click', '', { speak: false, decorative: true });
  }
};
const _onMascotSelect = () => {
  if (!_liveMascotCtrl?.isEnabled()) return;
  const txt = String(window.getSelection?.() || '').trim();
  if (txt.length > 2) _liveMascotCtrl.react('select', '', { speak: false, decorative: true });
};
const _onMascotCopy = (ev) => {
  if (_liveMascotCtrl?.isEnabled() && !isInsideChatbotPanel(ev)) _liveMascotCtrl.react('select', 'Copied!', { speak: false, decorative: true });
};
const _onMascotPaste = (ev) => {
  if (_liveMascotCtrl?.isEnabled() && !isInsideChatbotPanel(ev)) _liveMascotCtrl.react('typed', 'Pasted!', { speak: false, decorative: true });
};
const _onMascotMouseMove = (ev) => {
  if (!_liveMascotCtrl?.isEnabled()) return;
  _liveMascotMovePt = { x: ev.clientX, y: ev.clientY };
  if (_liveMascotMoveRaf) return;
  _liveMascotMoveRaf = requestAnimationFrame(() => {
    _liveMascotMoveRaf = 0;
    if (_liveMascotMovePt) _liveMascotCtrl?.trackPoint(_liveMascotMovePt.x, _liveMascotMovePt.y);
  });
};
const _onMascotScroll = () => {
  if (!_liveMascotCtrl?.isEnabled()) return;
  const now = Date.now();
  if (now - _liveMascotScrollAt > 900) {
    _liveMascotScrollAt = now;
    _liveMascotCtrl.react('scroll', '', { speak: false, decorative: true });
  }
};
const _onMascotResize = () => {
  if (!_liveMascotCtrl?.isEnabled()) return;
  _liveMascotCtrl.setAvoidRect(getDockedPanelAvoidRect());
  _liveMascotCtrl.moveHome();
  _liveMascotCtrl.react('zoom', '', { speak: false, decorative: true });
};
const _onMascotNav = () => {
  if (_liveMascotCtrl?.isEnabled()) _liveMascotCtrl.react('navigate', '', { speak: false, decorative: true });
};
const _onMascotPageHide = () => { destroyLiveMascot(); };

function bindLiveMascotPageListeners() {
  if (_liveMascotListenersBound || !isTopFrame) return;
  _liveMascotListenersBound = true;
  document.addEventListener('click', _onMascotClick, true);
  document.addEventListener('selectionchange', _onMascotSelect);
  document.addEventListener('copy', _onMascotCopy, true);
  document.addEventListener('paste', _onMascotPaste, true);
  document.addEventListener('mousemove', _onMascotMouseMove, { passive: true });
  window.addEventListener('scroll', _onMascotScroll, { passive: true, capture: true });
  window.addEventListener('resize', _onMascotResize, { passive: true });
  window.addEventListener('hashchange', _onMascotNav, { passive: true });
  window.addEventListener('popstate', _onMascotNav, { passive: true });
  window.addEventListener('pagehide', _onMascotPageHide, { passive: true });
}

function unbindLiveMascotPageListeners() {
  if (!_liveMascotListenersBound) return;
  _liveMascotListenersBound = false;
  if (_liveMascotMoveRaf) {
    cancelAnimationFrame(_liveMascotMoveRaf);
    _liveMascotMoveRaf = 0;
  }
  document.removeEventListener('click', _onMascotClick, true);
  document.removeEventListener('selectionchange', _onMascotSelect);
  document.removeEventListener('copy', _onMascotCopy, true);
  document.removeEventListener('paste', _onMascotPaste, true);
  document.removeEventListener('mousemove', _onMascotMouseMove);
  window.removeEventListener('scroll', _onMascotScroll, true);
  window.removeEventListener('resize', _onMascotResize);
  window.removeEventListener('hashchange', _onMascotNav);
  window.removeEventListener('popstate', _onMascotNav);
  window.removeEventListener('pagehide', _onMascotPageHide);
}

function destroyLiveMascot() {
  unbindLiveMascotPageListeners();
  _liveMascotEvents.clear();
  if (_liveMascotCtrl) {
    _liveMascotCtrl.destroy();
    _liveMascotCtrl = null;
  }
  if (_liveMascotHost) {
    try { _liveMascotHost.remove(); } catch (_) {}
    _liveMascotHost = null;
  }
}

function ensureLiveMascotMounted() {
  if (!isTopFrame) return null;
  if (_liveMascotCtrl && !_liveMascotCtrl.isDestroyed() && _liveMascotHost?.isConnected) return _liveMascotCtrl;
  const rootParent = document.documentElement || document.body;
  if (!rootParent) return null;
  let host = document.getElementById('tdm-live-mascot-host');
  if (!host) {
    host = document.createElement('div');
    host.id = 'tdm-live-mascot-host';
    host.style.cssText = 'position:fixed;inset:0;width:0;height:0;overflow:visible;pointer-events:none;z-index:2147483646;';
    rootParent.appendChild(host);
  }
  const shadow = host.shadowRoot || host.attachShadow({ mode: 'open' });
  if (!_liveMascotCtrl || _liveMascotCtrl.isDestroyed()) {
    _liveMascotCtrl = createAnimeMascot(shadow);
    _liveMascotCtrl.onCornerChange((nextCorner) => {
      try {
        chrome.storage.local.get('app_ai_config_v3', (res) => {
          const prev = res?.app_ai_config_v3 || {};
          chrome.storage.local.set({ app_ai_config_v3: { ...prev, mascotCorner: nextCorner } });
        });
      } catch (_) {}
    });
  }
  _liveMascotHost = host;
  bindLiveMascotPageListeners();
  return _liveMascotCtrl;
}

function syncLiveMascotFromCfg(rawCfg) {
  if (!isTopFrame) return;
  const c = rawCfg || {};
  _liveMascotCfg = {
    liveAnimations: Boolean(c.liveAnimations),
    liveMovement: c.liveMovement !== false,
    mascotMood: c.mascotMood || 'auto',
    mascotCorner: normalizeMascotCorner(c.mascotCorner),
    mascotVoice: normalizeMascotVoiceConfig(c.mascotVoice),
  };
  if (!_liveMascotCfg.liveAnimations) {
    destroyLiveMascot();
    return;
  }
  const ctrl = ensureLiveMascotMounted();
  if (!ctrl) return;
  ctrl.setEnabled(true);
  ctrl.setMovementEnabled(_liveMascotCfg.liveMovement);
  ctrl.setDraggable(true);
  ctrl.setAvoidRect(getDockedPanelAvoidRect());
  ctrl.setCorner(_liveMascotCfg.mascotCorner);
  ctrl.setMood(_liveMascotCfg.mascotMood);
  ctrl.setVoiceConfig(_liveMascotCfg.mascotVoice);
}

function handleMascotEvent(msg) {
  if (!isTopFrame || !msg) return;
  if (msg.command === 'stop') { _liveMascotCtrl?.stop(); return; }
  if (msg.command === 'cancelSpeech') { _liveMascotCtrl?.cancelSpeech(); return; }
  if (msg.command === 'setPausedForInput') { _liveMascotCtrl?.setPausedForInput(Boolean(msg.paused)); return; }
  if (!_liveMascotCfg.liveAnimations) return;
  const ctrl = ensureLiveMascotMounted();
  if (!ctrl) return;
  if (!ctrl.isEnabled()) syncLiveMascotFromCfg(_liveMascotCfg);
  if (msg.event) {
    _liveMascotEvents.emit(msg.event, {
      taskId: msg.taskId,
      stepId: msg.stepId,
      action: msg.mascotAction || '',
      frameId: msg.frameId,
      rect: msg.rect || null,
      verified: msg.verified,
      label: msg.label || msg.text || '',
      decorative: msg.decorative,
      speak: msg.speak,
    });
    return;
  }
  const action = msg.mascotAction || 'click';
  const text = msg.text || '';
  const opts = msg.speak !== undefined ? { speak: Boolean(msg.speak), decorative: Boolean(msg.decorative) } : { decorative: Boolean(msg.decorative) };
  if (msg.rect && msg.rect.width > 0 && msg.rect.height > 0) {
    ctrl.moveToRect(msg.rect, action, text, opts);
  } else {
    ctrl.react(action, text, opts);
  }
}

try {
  if (isTopFrame && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get(['headerRules', 'tdm_settings', 'app_ai_config_v3'], (res) => {
      if (chrome.runtime.lastError) return;
      postRuleToInjected({ __apiHeaderRules: true, headerRules: res?.headerRules || [] });
      if (res?.tdm_settings) postRuleToInjected({ __apiCaptureCfg: true, cfg: captureCfgFrom(res.tdm_settings) });
      if (res?.app_ai_config_v3) syncLiveMascotFromCfg(res.app_ai_config_v3);
    });
  }
} catch (_) {}

/* Relay mock, header rule & settings changes to injected.js */
try {
  if (chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local') {
        if (changes.mocks) {
          postRuleToInjected({ __apiMockRules: true, mocks: changes.mocks.newValue || [] });
        }
        if (changes.headerRules) {
          postRuleToInjected({ __apiHeaderRules: true, headerRules: changes.headerRules.newValue || [] });
        }
        if (changes.tdm_settings) {
          postRuleToInjected({ __apiCaptureCfg: true, cfg: captureCfgFrom(changes.tdm_settings.newValue) });
        }
        if (changes.app_ai_config_v3) {
          syncLiveMascotFromCfg(changes.app_ai_config_v3.newValue);
        }
      }
    });
  }
} catch (_) {}
})();
