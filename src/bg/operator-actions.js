/* ── Page-context helpers executed via chrome.scripting.executeScript ── */

/**
 * Executed in the target tab's MAIN world to evaluate JS console code.
 * @param {string} code
 * @param {any} lastApi
 */
export async function pageExecConsole(code, lastApi) {
  const t0 = performance.now();
  /** @type {Array<{level:string, args:string}>} */
  const logs = [];
  /** @param {unknown} v @returns {any} */
  const serialize = (v) => {
    try {
      if (v === undefined) return 'undefined';
      if (v === null || typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') return v;
      if (typeof Element !== 'undefined' && v instanceof Element) {
        return `<${v.tagName.toLowerCase()}${v.id ? '#' + v.id : ''}${v.className ? '.' + String(v.className).trim().replace(/\s+/g, '.') : ''}>`;
      }
      return JSON.parse(JSON.stringify(v));
    } catch (_) {
      return String(v);
    }
  };
  /** @type {Record<string, (...a: any[]) => void>} */
  const orig = { log: console.log, warn: console.warn, error: console.error, table: console.table };
  /** @param {'log' | 'warn' | 'error' | 'table'} level */
  const cap = (level) => (/** @type {any[]} */ ...args) => {
    logs.push({ level, args: args.map((a) => (typeof a === 'string' ? a : JSON.stringify(serialize(a)))).join(' ') });
    orig[level]?.apply(console, args);
  };
  console.log = cap('log');
  console.warn = cap('warn');
  console.error = cap('error');
  console.table = cap('table');

  try {
    /** @param {string} sel */
    const $ = (sel) => document.querySelector(sel);
    /** @param {string} sel */
    const $$ = (sel) => Array.from(document.querySelectorAll(sel));
    /** @param {unknown} val */
    const copy = (val) => {
      const txt = typeof val === 'string' ? val : JSON.stringify(val, null, 2);
      navigator.clipboard?.writeText(txt).catch(() => {});
      return txt;
    };
    const AsyncFn = Object.getPrototypeOf(async function () {}).constructor;
    let fn;
    try {
      fn = new AsyncFn('$', '$$', '$lastApi', 'copy', `return (\n${code}\n);`);
    } catch (_) {
      const parts = code
        .split(/(?:\n|;)+/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (parts.length > 1) {
        const head = parts.slice(0, -1).join(';\n');
        const tail = parts[parts.length - 1];
        try {
          fn = new AsyncFn('$', '$$', '$lastApi', 'copy', `${head};\nreturn (\n${tail}\n);`);
        } catch (_2) {
          fn = new AsyncFn('$', '$$', '$lastApi', 'copy', code);
        }
      } else {
        fn = new AsyncFn('$', '$$', '$lastApi', 'copy', code);
      }
    }
    const raw = await fn($, $$, lastApi, copy);
    return { ok: true, value: serialize(raw), logs, elapsed: Math.round(performance.now() - t0) };
  } catch (err) {
    const e = /** @type {Error} */ (err);
    return {
      ok: false,
      error: String(e?.message || err),
      logs,
      elapsed: Math.round(performance.now() - t0),
    };
  } finally {
    Object.assign(console, orig);
  }
}

/**
 * Executed in the target tab's MAIN world to query interactive elements, images, or tables.
 * Traverses document, open shadowRoots, and same-origin iframes.
 * @param {string} kind
 */
/** @param {string} kind */
export function pageQueryElements(kind) {
  /**
   * Collect elements matching `sel` across `root`, open shadow roots, and same-origin iframes.
   * Must remain self-contained for `chrome.scripting.executeScript({ func })`.
   * @param {Document | ShadowRoot} root
   * @param {string} sel
   * @returns {Element[]}
   */
  const collectAll = (root, sel) => {
    /** @type {Element[]} */
    const out = [];
    try {
      out.push(...root.querySelectorAll(sel));
      for (const el of root.querySelectorAll('*')) {
        if (el.shadowRoot) out.push(...collectAll(el.shadowRoot, sel));
      }
      if ('querySelectorAll' in root) {
        for (const frame of root.querySelectorAll('iframe')) {
          try {
            if (frame.contentDocument) out.push(...collectAll(frame.contentDocument, sel));
          } catch (_) {
            /* cross-origin iframe */
          }
        }
      }
    } catch (_) {}
    return out;
  };

  /** @param {Element} el */
  const cssSelector = (el) => {
    if (el.id) return `#${CSS.escape(el.id)}`;
    const name = el.getAttribute('name');
    if (name) return `${el.tagName.toLowerCase()}[name="${name.replace(/"/g, '\\"')}"]`;
    const parts = [];
    /** @type {Element | null} */
    let cur = el;
    while (cur && cur.nodeType === 1 && cur !== document.body && parts.length < 12) {
      if (cur.id) {
        parts.unshift(`#${CSS.escape(cur.id)}`);
        break;
      }
      let seg = cur.tagName.toLowerCase();
      /** @type {Element | null} */
      const parent = cur.parentElement;
      if (parent) {
        const tag = cur.tagName;
        const sibs = Array.from(parent.children).filter((c) => c.tagName === tag);
        if (sibs.length > 1) seg += `:nth-of-type(${sibs.indexOf(cur) + 1})`;
      }
      parts.unshift(seg);
      const candidate = parts.join(' > ');
      try {
        if (document.querySelectorAll(candidate).length === 1) return candidate;
      } catch (_) {}
      cur = parent;
    }
    return parts.join(' > ') || el.tagName.toLowerCase();
  };

  /** @param {Element} el */
  const labelOfEl = (el) => {
    const id = el.id;
    const prevLbl = el.parentElement?.previousElementSibling && /^(LABEL|SPAN|P|DIV|TH|H[1-6])$/.test(el.parentElement.previousElementSibling.tagName)
      ? el.parentElement.previousElementSibling
      : null;
    const grandParent = el.parentElement?.parentElement;
    const singleGrandLbl = grandParent && grandParent.querySelectorAll('input,select,textarea').length <= 1
      ? (grandParent.querySelector('label') || grandParent.querySelector('span, p, div, h1, h2, h3, h4'))
      : null;
    const root = /** @type {Document | ShadowRoot} */ (el.getRootNode ? el.getRootNode() : document);
    const lbl =
      (id && (root.querySelector?.(`label[for="${CSS.escape(id)}"]`) || document.querySelector(`label[for="${CSS.escape(id)}"]`))) ||
      el.closest('label') ||
      el.parentElement?.querySelector('label') ||
      prevLbl ||
      singleGrandLbl;
    return (
      lbl?.textContent ||
      el.getAttribute('aria-label') ||
      el.getAttribute('placeholder') ||
      el.getAttribute('name') ||
      el.textContent ||
      ''
    )
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 60);
  };

  if (kind === 'images') {
    /** @type {Array<{src:string, alt:string, width:number, height:number, kind:string}>} */
    const imgs = [];
    const seen = new Set();
    for (const img of collectAll(document, 'img')) {
      const src = /** @type {HTMLImageElement} */ (img).currentSrc || img.getAttribute('src') || '';
      if (!src || seen.has(src)) continue;
      seen.add(src);
      const rect = img.getBoundingClientRect();
      imgs.push({
        src,
        alt: img.getAttribute('alt') || '',
        width: Math.round(/** @type {HTMLImageElement} */ (img).naturalWidth || rect.width),
        height: Math.round(/** @type {HTMLImageElement} */ (img).naturalHeight || rect.height),
        kind: 'img',
      });
    }
    for (const el of collectAll(document, '*').slice(0, 600)) {
      const bg = getComputedStyle(el).backgroundImage;
      if (bg && bg !== 'none') {
        const m = bg.match(/url\(["']?(https?:[^"')]+|data:image\/[^"')]+)["']?\)/i);
        if (m && !seen.has(m[1])) {
          seen.add(m[1]);
          imgs.push({ src: m[1], alt: 'CSS background', width: 0, height: 0, kind: 'bg' });
        }
      }
    }
    return { kind, items: imgs.slice(0, 60) };
  }

  if (kind === 'brokenimages') {
    const broken = collectAll(document, 'img')
      .filter((img) => {
        const im = /** @type {HTMLImageElement} */ (img);
        const src = im.currentSrc || im.getAttribute('src') || '';
        return !src || (im.complete && im.naturalWidth === 0);
      })
      .slice(0, 60)
      .map((img) => ({
        tag: 'img',
        type: 'broken',
        label: img.getAttribute('alt') || img.getAttribute('src') || 'Broken image',
        href: /** @type {HTMLImageElement} */ (img).currentSrc || img.getAttribute('src') || '',
        selector: cssSelector(img),
        value: '',
        options: [],
      }));
    return { kind, items: broken };
  }

  if (kind === 'tables') {
    const tables = collectAll(document, 'table').slice(0, 10).map((t, idx) => {
      const rows = Array.from(t.querySelectorAll('tr')).slice(0, 30).map((tr) =>
        Array.from(tr.querySelectorAll('th,td')).map((c) => (c.textContent || '').trim().slice(0, 120))
      );
      return { index: idx + 1, rows, selector: cssSelector(t) };
    });
    return { kind, items: tables };
  }

  if (kind === 'contacts') {
    const rawText = document.body?.innerText || '';
    const emailSet = new Set();
    const phoneSet = new Set();
    for (const m of rawText.matchAll(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi)) {
      emailSet.add(m[0]);
    }
    for (const a of collectAll(document, 'a[href^="mailto:"]')) {
      const addr = (a.getAttribute('href') || '').replace(/^mailto:/i, '').split('?')[0].trim();
      if (addr) emailSet.add(addr);
    }
    for (const a of collectAll(document, 'a[href^="tel:"]')) {
      const ph = (a.getAttribute('href') || '').replace(/^tel:/i, '').trim();
      if (ph) phoneSet.add(ph);
    }
    for (const m of rawText.matchAll(/(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{2,4})[\s.-]\d{3,4}[\s.-]\d{3,4}\b/g)) {
      const digits = m[0].replace(/\D/g, '');
      if (digits.length >= 7 && digits.length <= 15) phoneSet.add(m[0].trim());
    }
    return {
      kind,
      emails: Array.from(emailSet).slice(0, 40),
      phones: Array.from(phoneSet).slice(0, 40),
      items: [],
    };
  }

  /** @type {Record<string, string>} */
  const selectorMap = {
    dropdowns: 'select, [role="combobox"], [role="listbox"]',
    buttons: 'button, input[type="button"], input[type="submit"], input[type="reset"], [role="button"], [role="menuitem"], [role="tab"], [role="switch"], [onclick]',
    checkboxes: 'input[type="checkbox"], input[type="radio"], [role="switch"], [role="checkbox"], [role="radio"]',
    searchboxes: 'input[type="search"], [role="searchbox"], input[name*="search" i], input[placeholder*="search" i], input[aria-label*="search" i]',
    textboxes: 'input[type="text"], input[type="search"], input[type="email"], input[type="tel"], input[type="url"], input[type="number"], input:not([type]), textarea',
    inputs: 'input:not([type="hidden"]), textarea, select',
    links: 'a[href]',
    files: 'input[type="file"]',
    forms: 'form',
  };

  /** @param {Element} node */
  const findRelatedButton = (node) => {
    const scope = node.closest('form') || node.parentElement?.parentElement || node.parentElement;
    if (!scope) return null;
    const btns = Array.from(
      scope.querySelectorAll('button, input[type="submit"], input[type="button"], [role="button"]')
    );
    const preferred =
      btns.find((b) =>
        /search|submit|go|find|send|apply|filter|lookup/i.test(
          `${b.textContent || ''} ${b.getAttribute('aria-label') || ''} ${b.getAttribute('value') || ''} ${b.getAttribute('type') || ''}`
        )
      ) || btns[0];
    if (!preferred) return null;
    const lbl = (preferred.textContent || preferred.getAttribute('aria-label') || preferred.getAttribute('value') || 'Submit')
      .trim()
      .slice(0, 28);
    return { selector: cssSelector(preferred), label: lbl || 'Submit' };
  };

  const sel = selectorMap[kind] || selectorMap.inputs;
  let nodes = collectAll(document, sel);
  if (kind === 'buttons') {
    const seen = new Set(nodes);
    const maxArea = Math.max(1, window.innerWidth * window.innerHeight * 0.5);
    for (const el of collectAll(document, 'a, div, span, li, label, img, svg').slice(0, 500)) {
      if (seen.has(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0 || r.width * r.height > maxArea) continue;
      const hasHandler = typeof /** @type {any} */ (el).onclick === 'function' || el.hasAttribute('onclick');
      const isPointer = getComputedStyle(el).cursor === 'pointer';
      if ((hasHandler || isPointer) && !nodes.some((n) => n !== el && n.contains(el))) {
        seen.add(el);
        nodes.push(el);
      }
    }
  }
  if (kind === 'links') {
    const visible = [];
    const hidden = [];
    const seenHref = new Set();
    for (const el of nodes) {
      const href = /** @type {HTMLAnchorElement} */ (el).href || el.getAttribute('href') || '';
      const key = `${href}|${(el.textContent || '').trim().slice(0, 40)}`;
      if (!href || seenHref.has(key)) continue;
      seenHref.add(key);
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) visible.push(el);
      else hidden.push(el);
    }
    nodes = [...visible, ...hidden];
  }
  if (kind === 'inputs' || kind === 'textboxes' || kind === 'searchboxes') {
    nodes.sort((a, b) => {
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      const va = ra.width > 0 && ra.height > 0 ? 0 : 1;
      const vb = rb.width > 0 && rb.height > 0 ? 0 : 1;
      return va - vb;
    });
  }
  nodes = nodes.slice(0, kind === 'links' ? 200 : 80);
  const items = nodes.map((node) => {
    const tag = node.tagName.toLowerCase();
    const type = node.getAttribute('type') || '';
    const rect = node.getBoundingClientRect();
    const label = labelOfEl(node);
    const options =
      tag === 'select'
        ? Array.from(/** @type {HTMLSelectElement} */ (node).options).map((o) => ({
            value: o.value,
            text: o.text.trim(),
            selected: o.selected,
          }))
        : [];
    const relBtn = (tag === 'input' || tag === 'textarea') ? findRelatedButton(node) : null;
    return {
      tag,
      type,
      visible: rect.width > 0 && rect.height > 0,
      label: label || tag,
      checked: type === 'checkbox' || type === 'radio'
        ? Boolean(/** @type {HTMLInputElement} */ (node).checked)
        : node.getAttribute('aria-checked') === 'true',
      href: tag === 'a' ? (/** @type {HTMLAnchorElement} */ (node).href || node.getAttribute('href') || '') : '',
      selector: cssSelector(node),
      value: 'value' in node && type !== 'password' ? String(/** @type {any} */ (node).value || '') : '',
      options,
      relatedButtonSelector: relBtn?.selector || '',
      relatedButtonLabel: relBtn?.label || '',
    };
  });
  return { kind, items };
}

/**
 * Executed in target tab's MAIN world to interact with an element by CSS selector.
 * @param {'click' | 'highlight' | 'fill' | 'select' | 'submit' | 'toggle'} op
 * @param {string} selector
 * @param {string} [value]
 */
export async function pageElementAction(op, selector, value) {
  /**
   * Recursively locate `selector` across document, open Shadow DOMs, and nested same-origin iframes,
   * accumulating exact ancestor frame offsets (no guessing for cross-origin frames).
   * @param {Document | ShadowRoot} root
   * @param {number} ox
   * @param {number} oy
   * @param {number} depth
   * @returns {{ el: Element, ox: number, oy: number, frameDepth: number } | null}
   */
  const findDeepWithOffset = (root, ox = 0, oy = 0, depth = 0) => {
    const hit = root.querySelector(selector);
    if (hit) return { el: hit, ox, oy, frameDepth: depth };
    for (const el of root.querySelectorAll('*')) {
      if (el.shadowRoot) {
        const sub = findDeepWithOffset(el.shadowRoot, ox, oy, depth);
        if (sub) return sub;
      }
      if (el.tagName === 'IFRAME') {
        try {
          const frame = /** @type {HTMLIFrameElement} */ (el);
          if (frame.contentDocument) {
            const fr = frame.getBoundingClientRect();
            const sub = findDeepWithOffset(
              frame.contentDocument,
              ox + fr.left + (frame.clientLeft || 0),
              oy + fr.top + (frame.clientTop || 0),
              depth + 1
            );
            if (sub) return sub;
          }
        } catch (_) {
          /* cross-origin iframe — skip without guessing */
        }
      }
    }
    return null;
  };
  /** @param {Window} win */
  const waitScrollStable = async (win) => {
    const start = Date.now();
    let prevX = win.scrollX || 0;
    let prevY = win.scrollY || 0;
    let stableTicks = 0;
    while (Date.now() - start < 750 && stableTicks < 2) {
      await new Promise((r) => {
        const t = setTimeout(() => r(null), 50);
        if (typeof requestAnimationFrame === 'function') {
          requestAnimationFrame(() => { clearTimeout(t); r(null); });
        }
      });
      const curX = win.scrollX || 0;
      const curY = win.scrollY || 0;
      if (Math.abs(curX - prevX) < 1 && Math.abs(curY - prevY) < 1) stableTicks += 1;
      else stableTicks = 0;
      prevX = curX;
      prevY = curY;
    }
  };
  /** @param {Element} el */
  const topRectOf = (el) => {
    const raw = el.getBoundingClientRect();
    let ox = 0;
    let oy = 0;
    /** @type {Window | null} */
    let win = el.ownerDocument?.defaultView || null;
    try {
      while (win && win !== window.top) {
        const fe = win.frameElement;
        if (!fe) return null;
        const fr = fe.getBoundingClientRect();
        ox += fr.left + (/** @type {HTMLElement} */ (fe).clientLeft || 0);
        oy += fr.top + (/** @type {HTMLElement} */ (fe).clientTop || 0);
        win = fe.ownerDocument?.defaultView || null;
      }
    } catch (_) {
      return null;
    }
    return {
      x: Math.round(raw.left + ox),
      y: Math.round(raw.top + oy),
      width: Math.round(raw.width),
      height: Math.round(raw.height),
    };
  };

  const found = findDeepWithOffset(document, 0, 0, 0);
  if (!found) return { ok: false, error: `Element not found: ${selector}` };
  const target = found.el;
  const tag = target.tagName.toLowerCase();
  const elType = (/** @type {HTMLInputElement} */ (target).type || '').toLowerCase();
  const role = (target.getAttribute('role') || '').toLowerCase();
  const isDropdown = tag === 'select' || role === 'combobox' || role === 'listbox';
  const isCheckbox = tag === 'input' && (elType === 'checkbox' || elType === 'radio');

  target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  await waitScrollStable(target.ownerDocument?.defaultView || window);
  if (found.frameDepth > 0) await waitScrollStable(window);
  const rect = topRectOf(target);

  if (op === 'highlight') {
    const htmlEl = /** @type {HTMLElement} */ (target);
    const prev = htmlEl.style.outline;
    const prevShadow = htmlEl.style.boxShadow;
    htmlEl.style.outline = '3px solid #38bdf8';
    htmlEl.style.boxShadow = '0 0 0 6px rgba(56, 189, 248, 0.35)';
    setTimeout(() => {
      htmlEl.style.outline = prev;
      htmlEl.style.boxShadow = prevShadow;
    }, 2400);
    return { ok: true, op, rect, frameDepth: found.frameDepth, tag, isDropdown, isCheckbox };
  }
  if (op === 'click' || op === 'toggle') {
    const htmlTarget = /** @type {HTMLElement} */ (target);
    /** @param {string} txt */
    const normalizeLines = (txt) =>
      String(txt || '')
        .split(/\n+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
    const beforeSet = new Set(normalizeLines(document.body?.innerText || ''));
    const beforeDialogCount = document.querySelectorAll('[role="dialog"], dialog[open], [aria-modal="true"], .modal.show').length;
    const parentTr = htmlTarget.closest('tr');
    const prevNextTrText = parentTr?.nextElementSibling ? (/** @type {HTMLElement} */ (parentTr.nextElementSibling).innerText || '').trim() : '';

    htmlTarget.click();

    return new Promise((resolve) => {
      setTimeout(() => {
        try {
          let revealedText = '';
          const dialogs = [...document.querySelectorAll('[role="dialog"], dialog[open], [aria-modal="true"], .modal.show, [data-state="open"]')];
          if (dialogs.length > beforeDialogCount || dialogs.length) {
            const topDlg = dialogs[dialogs.length - 1];
            const st = topDlg ? getComputedStyle(topDlg) : null;
            if (topDlg && st && st.display !== 'none' && st.visibility !== 'hidden') {
              const dlgTxt = (/** @type {HTMLElement} */ (topDlg).innerText || '').trim();
              if (dlgTxt && (!beforeSet.has(dlgTxt) || dialogs.length > beforeDialogCount)) {
                revealedText = dlgTxt;
              }
            }
          }

          if (!revealedText && parentTr?.nextElementSibling) {
            const nextTxt = (/** @type {HTMLElement} */ (parentTr.nextElementSibling).innerText || '').trim();
            if (nextTxt && nextTxt !== prevNextTrText) {
              revealedText = nextTxt;
            }
          }

          if (!revealedText) {
            const afterLines = normalizeLines(document.body?.innerText || '');
            const diffLines = afterLines.filter((ln) => !beforeSet.has(ln));
            if (diffLines.length) revealedText = diffLines.join('\n');
          }

          let revealedJson = null;
          if (revealedText) {
            const trimmed = revealedText.trim();
            if (/^[\[{]/.test(trimmed)) {
              try { revealedJson = JSON.parse(trimmed); } catch (_) {}
            }
            if (revealedJson == null) {
              const jsonMatch = trimmed.match(/(\{[\s\S]{2,}\}|\[[\s\S]{2,}\])/);
              if (jsonMatch) {
                try { revealedJson = JSON.parse(jsonMatch[1]); } catch (_) {}
              }
            }
          }

          resolve({
            ok: true,
            op,
            rect,
            frameDepth: found.frameDepth,
            tag,
            isDropdown,
            isCheckbox,
            checked: isCheckbox ? Boolean(/** @type {HTMLInputElement} */ (target).checked) : undefined,
            revealedText: revealedText ? revealedText.slice(0, 6000) : '',
            revealedJson,
          });
        } catch (_) {
          resolve({ ok: true, op, rect, frameDepth: found.frameDepth, tag, isDropdown, isCheckbox, revealedText: '', revealedJson: null });
        }
      }, 320);
    });
  }
  if (op === 'fill' || op === 'select') {
    const input = /** @type {any} */ (target);
    input.focus();
    const tag = input.tagName.toLowerCase();
    const proto = tag === 'select' ? HTMLSelectElement.prototype : tag === 'textarea' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (input._valueTracker?.setValue) input._valueTracker.setValue('__tdm_prev__');
    const valStr = String(value ?? '');
    if (setter) setter.call(input, valStr);
    else input.value = valStr;
    try {
      input.dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: true, inputType: 'insertText', data: valStr }));
    } catch (_) {
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input.dispatchEvent(new Event('blur', { bubbles: true }));
    return { ok: true, op, rect, frameDepth: found.frameDepth, tag, isDropdown, isCheckbox, value: input.value, verified: input.value === valStr };
  }
  if (op === 'submit') {
    const form = target.closest('form');
    if (form && typeof form.requestSubmit === 'function') {
      form.requestSubmit();
    } else if (form) {
      form.submit();
    } else {
      target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
      target.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
    }
    return { ok: true, op, rect, frameDepth: found.frameDepth, tag, isDropdown, isCheckbox };
  }
  return { ok: false, error: `Unknown op: ${op}` };
}

/**
 * Executed in target tab's MAIN world to locate a matching field (by label/selector),
 * set its value cleanly across React/Vue controlled inputs & <input type="date">,
 * and read back the DOM value to verify acceptance.
 * @param {string} fieldQuery
 * @param {string} value
 * @param {boolean} shouldSubmit
 */
export function pageFillField(fieldQuery, value, shouldSubmit) {
  const normQ = String(fieldQuery || '')
    .trim()
    .toLowerCase()
    .replace(/[.…?!:]+$/g, '')
    .replace(/\b(passwork|pasword|passwrd|pwd)\b/g, 'password')
    .replace(/\b(uname|usr)\b/g, 'username')
    .replace(/\bcal[ae]nd[ae]r\b/g, ' ')
    .replace(/\b(?:strat|strt)\b/g, 'start')
    .replace(/\bfrm\b/g, 'from')
    .replace(/\bendate\b/g, 'end date')
    .replace(/\b(?:startate|stadate)\b/g, 'start date')
    .replace(/\b(from|to|start|end)(date|data)\b/g, '$1 date')
    .replace(/\bform\s+(date|data)\b/g, 'from date')
    .replace(/\b(from|to|start|end)\s+data\b/g, '$1 date')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normQ) return { ok: false, error: 'Missing field name' };
  const terms = normQ.split(/\s+/).filter(Boolean);

  /** @param {Element} el */
  const buildSel = (el) => {
    if (el.id) return '#' + CSS.escape(el.id);
    const parts = [];
    /** @type {Element | null} */
    let cur = el;
    while (cur && cur.nodeType === 1 && cur !== document.body && parts.length < 5) {
      let s = cur.tagName.toLowerCase();
      if (cur.id) {
        parts.unshift('#' + CSS.escape(cur.id));
        break;
      }
      const sibs = cur.parentElement
        ? Array.from(cur.parentElement.children).filter((c) => c.tagName === cur?.tagName)
        : [];
      if (sibs.length > 1) s += `:nth-of-type(${sibs.indexOf(cur) + 1})`;
      parts.unshift(s);
      cur = cur.parentElement;
    }
    return parts.join(' > ');
  };

  /** @param {Element} el */
  const labelOf = (el) => {
    const id = el.id;
    const prevLbl = el.parentElement?.previousElementSibling && /^(LABEL|SPAN|P|DIV|TH|H[1-6])$/.test(el.parentElement.previousElementSibling.tagName)
      ? el.parentElement.previousElementSibling
      : null;
    const grandParent = el.parentElement?.parentElement;
    const singleGrandLbl = grandParent && grandParent.querySelectorAll('input,select,textarea').length <= 1
      ? (grandParent.querySelector('label') || grandParent.querySelector('span, p, div, h1, h2, h3, h4'))
      : null;
    const root = /** @type {Document | ShadowRoot} */ (el.getRootNode ? el.getRootNode() : document);
    const lbl =
      (id && (root.querySelector?.(`label[for="${CSS.escape(id)}"]`) || document.querySelector(`label[for="${CSS.escape(id)}"]`))) ||
      el.closest('label') ||
      el.parentElement?.querySelector('label') ||
      prevLbl ||
      singleGrandLbl;
    return [
      lbl?.textContent || '',
      el.getAttribute('aria-label') || '',
      el.getAttribute('placeholder') || '',
      el.getAttribute('name') || '',
      el.id || '',
      el.getAttribute('title') || '',
      /** @type {HTMLInputElement} */ (el).type || '',
    ]
      .join(' ')
      .trim()
      .replace(/\s+/g, ' ');
  };

  /** @param {string} raw @param {boolean} isNative */
  const normalizeDate = (raw, isNative) => {
    const s = String(raw ?? '')
      .trim()
      .replace(/\s+(?:in|on|from)\s+(?:the\s+)?(?:cal[ae]nd[ae]r|date\s*picker)\b/gi, '')
      .replace(/\s*([-/.])\s*/g, '$1')
      .trim();
    if (!isNative) return s;
    /** @type {Record<string, string>} */
    const months = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12' };
    const iso = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(s);
    if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
    const dmy = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(s);
    if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    const dMonY = /^(\d{1,2})\s+([a-z]{3,9})[,\s]+(\d{4})$/i.exec(s);
    if (dMonY && months[dMonY[2].slice(0, 3).toLowerCase()]) {
      return `${dMonY[3]}-${months[dMonY[2].slice(0, 3).toLowerCase()]}-${dMonY[1].padStart(2, '0')}`;
    }
    const monDY = /^([a-z]{3,9})\s+(\d{1,2})[,\s]+(\d{4})$/i.exec(s);
    if (monDY && months[monDY[1].slice(0, 3).toLowerCase()]) {
      return `${monDY[3]}-${months[monDY[1].slice(0, 3).toLowerCase()]}-${monDY[2].padStart(2, '0')}`;
    }
    return s;
  };

  /**
   * Self-contained deep collector for `chrome.scripting.executeScript({ func })`.
   * @param {Document | ShadowRoot} root
   * @param {string} sel
   * @returns {Element[]}
   */
  const collectDeepInPage = (root, sel) => {
    /** @type {Element[]} */
    const out = [];
    try {
      out.push(...root.querySelectorAll(sel));
      for (const el of root.querySelectorAll('*')) {
        if (el.shadowRoot) out.push(...collectDeepInPage(el.shadowRoot, sel));
      }
      if ('querySelectorAll' in root) {
        for (const frame of root.querySelectorAll('iframe')) {
          try {
            if (frame.contentDocument) out.push(...collectDeepInPage(frame.contentDocument, sel));
          } catch (_) {}
        }
      }
    } catch (_) {}
    return out;
  };
  /** @param {Document | ShadowRoot} root */
  const collectInputsDeep = (root) => collectDeepInPage(root, 'input, textarea, select, [role="combobox"], [role="listbox"]');
  const fields = collectInputsDeep(document).filter((el) => {
    const inp = /** @type {HTMLInputElement} */ (el);
    if (inp.disabled || inp.getAttribute?.('aria-disabled') === 'true') return false;
    const rRole = (inp.getAttribute?.('role') || '').toLowerCase();
    const isAriaPicker = rRole === 'combobox' || rRole === 'listbox';
    const t = (inp.type || '').toLowerCase();
    if (!isAriaPicker && (t === 'hidden' || t === 'file' || t === 'submit' || t === 'button')) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });

  /** @type {any} */
  let best = null;
  let bestScore = 0;
  const looksCss = /[>#.\[: ]/.test(fieldQuery) && (fieldQuery.includes('>') || fieldQuery.includes(':') || fieldQuery.startsWith('#') || fieldQuery.startsWith('[') || fieldQuery.startsWith('.'));
  if (looksCss) {
    try {
      const direct = document.querySelector(fieldQuery);
      if (direct && fields.includes(direct)) {
        best = direct;
        bestScore = 999;
      }
    } catch (_) {}
    if (!best) {
      for (const el of fields) {
        try {
          if (el.matches(fieldQuery)) {
            best = el;
            bestScore = 999;
            break;
          }
        } catch (_) {}
      }
    }
  }
  const ordM = normQ.match(/\b(1st|first|2nd|second|3rd|third|4th|fourth|last)\b/);
  if (!best && ordM) {
    const ordMap = { '1st': 0, first: 0, '2nd': 1, second: 1, '3rd': 2, third: 2, '4th': 3, fourth: 3, last: -1 };
    const ordIdx = ordMap[/** @type {keyof typeof ordMap} */ (ordM[1])];
    const cleanTerms = terms.filter((t) => t !== ordM[1]);
    let pool = fields.filter((el) => {
      const inp = /** @type {HTMLInputElement} */ (el);
      const t = (inp.type || '').toLowerCase();
      if (cleanTerms.includes('date') || cleanTerms.includes('calendar')) {
        return t === 'date' || t === 'datetime-local' || /date|cal/i.test(labelOf(el));
      }
      if (!cleanTerms.length) return true;
      const meta = labelOf(el).toLowerCase();
      return cleanTerms.some((term) => meta.includes(term));
    });
    if (!pool.length) pool = fields;
    if (pool.length) {
      best = ordIdx === -1 ? pool[pool.length - 1] : (pool[ordIdx] || null);
      if (best) bestScore = 500;
    }
  }

  const wantEnd = /\b(end|to)\b/.test(normQ) && !/\b(start|from)\b/.test(normQ);
  const wantStart = /\b(start|from)\b/.test(normQ) && !/\b(end|to)\b/.test(normQ);

  /** @param {string[]} termList @param {string} needle */
  const scoreFields = (termList, needle) => {
    for (const el of fields) {
      const inp = /** @type {HTMLInputElement} */ (el);
      const meta = labelOf(el).toLowerCase();
      const hits = termList.filter((t) => meta.includes(t)).length;
      if (!hits) continue;
      if (wantEnd && /\b(start|from)\b/.test(meta) && !/\b(end|to)\b/.test(meta)) continue;
      if (wantStart && /\b(end|to)\b/.test(meta) && !/\b(start|from)\b/.test(meta)) continue;
      const exact = meta.includes(needle) ? 5 : 0;
      const roPenalty = inp.readOnly ? 0 : 1;
      const score = hits * 2 + exact + roPenalty;
      if (score > bestScore) {
        bestScore = score;
        best = el;
      }
    }
  };
  if (!best) scoreFields(terms, normQ);
  if (!best && /\b(from|start|to|end)\b/.test(normQ)) {
    const swapQ = normQ
      .split(' ')
      .map((w) => (w === 'from' ? 'start' : w === 'start' ? 'from' : w === 'to' ? 'end' : w === 'end' ? 'to' : w))
      .join(' ');
    scoreFields(swapQ.split(/\s+/).filter(Boolean), swapQ);
  }
  if (!best && (wantEnd || wantStart)) {
    const datePool = fields.filter((el) => {
      const t = (/** @type {HTMLInputElement} */ (el).type || '').toLowerCase();
      return t === 'date' || t === 'datetime-local' || /date|yyyy|dd-mm/i.test(labelOf(el));
    });
    if (wantEnd && datePool.length >= 2) best = datePool[1];
    else if (wantStart && datePool.length >= 1) best = datePool[0];
  }
  if (!best) return { ok: false, error: `No visible form field matching "${fieldQuery}"` };

  best.scrollIntoView({ behavior: 'smooth', block: 'center' });
  best.focus();
  const tag = best.tagName.toLowerCase();
  const isSecret = (best.type || '').toLowerCase() === 'password';
  let appliedValue = String(value ?? '');

  const role = (best.getAttribute?.('role') || '').toLowerCase();
  if (tag === 'select') {
    const want = appliedValue.toLowerCase();
    const opt = Array.from(/** @type {HTMLSelectElement} */ (best).options).find(
      (o) => o.value.toLowerCase() === want || o.textContent.trim().toLowerCase() === want || o.textContent.trim().toLowerCase().includes(want)
    );
    if (!opt) return { ok: false, error: `Option "${value}" not found in select` };
    const selSetter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
    if (best._valueTracker?.setValue) best._valueTracker.setValue('__tdm_prev__');
    if (selSetter) selSetter.call(best, opt.value);
    else best.value = opt.value;
    appliedValue = opt.value;
    best.dispatchEvent(new Event('input', { bubbles: true }));
    best.dispatchEvent(new Event('change', { bubbles: true }));
  } else if (role === 'combobox' || role === 'listbox') {
    // Support custom ARIA combobox / listbox dropdowns
    const want = appliedValue.toLowerCase();
    const findOption = () => {
      const ctrlId = best.getAttribute('aria-controls') || best.getAttribute('aria-owns') || '';
      const root = /** @type {Document | ShadowRoot} */ (best.getRootNode ? best.getRootNode() : document);
      const container = (ctrlId && (root.querySelector?.(`#${CSS.escape(ctrlId)}`) || document.getElementById(ctrlId))) || document;
      const opts = collectDeepInPage(container === document ? document : /** @type {Document | ShadowRoot} */ (container), '[role="option"]');
      return opts.find((o) => {
        const txt = (o.textContent || '').trim().toLowerCase();
        const val = (o.getAttribute('data-value') || o.getAttribute('value') || '').trim().toLowerCase();
        return txt === want || val === want || txt.includes(want);
      }) || null;
    };
    let opt = findOption();
    if (!opt) {
      try { best.click(); } catch (_) {}
      opt = findOption();
    }
    if (!opt) return { ok: false, error: `Option "${value}" not found in ARIA ${role}` };
    /** @type {HTMLElement} */ (opt).click();
    appliedValue = (opt.textContent || appliedValue).trim();
  } else {
    const isNativeDate = (best.type || '').toLowerCase() === 'date';
    appliedValue =
      isNativeDate || /\d{1,2}\s*[-/]\s*\d{1,2}\s*[-/]\s*\d{4}/.test(appliedValue) || /\bin\s+cal[ae]nd[ae]r\b/i.test(appliedValue)
        ? normalizeDate(appliedValue, isNativeDate)
        : appliedValue;
    const wasReadOnly = Boolean(best.readOnly);
    if (wasReadOnly) {
      try { best.click(); } catch (_) {}
      best.readOnly = false;
    }
    const proto = tag === 'textarea' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (best._valueTracker?.setValue) best._valueTracker.setValue('__tdm_prev__');
    if (setter) setter.call(best, appliedValue);
    else best.value = appliedValue;
    if (isNativeDate && !best.value && /^\d{4}-\d{2}-\d{2}$/.test(appliedValue)) {
      try {
        best.valueAsDate = new Date(`${appliedValue}T00:00:00.000Z`);
      } catch (_) {}
    }
    try {
      best.dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: true, inputType: 'insertText', data: appliedValue }));
    } catch (_) {
      best.dispatchEvent(new Event('input', { bubbles: true }));
    }
    best.dispatchEvent(new Event('change', { bubbles: true }));
    best.dispatchEvent(new Event('blur', { bubbles: true }));
    if (wasReadOnly) best.readOnly = true;
  }

  const readBack = (role === 'combobox' || role === 'listbox')
    ? String(best.value ?? best.getAttribute?.('aria-valuetext') ?? best.textContent ?? '').trim()
    : String(best.value ?? '');
  const verified = tag === 'select'
    ? readBack === appliedValue
    : (role === 'combobox' || role === 'listbox')
    ? readBack.toLowerCase().includes(appliedValue.toLowerCase()) || Boolean(readBack)
    : readBack === appliedValue || (isSecret && Boolean(readBack));

  if (shouldSubmit) {
    const form = best.form || best.closest('form');
    const subBtn = form?.querySelector('button[type="submit"], input[type="submit"]');
    if (subBtn) /** @type {HTMLElement} */ (subBtn).click();
    else if (form && typeof form.requestSubmit === 'function') form.requestSubmit();
    else best.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
  }

  /** @param {Element} el */
  const shortLabelOf = (el) => {
    const root = /** @type {Document | ShadowRoot} */ (el.getRootNode ? el.getRootNode() : document);
    const id = el.id;
    const directLbl =
      (id && (root.querySelector?.(`label[for="${CSS.escape(id)}"]`) || document.querySelector(`label[for="${CSS.escape(id)}"]`))) ||
      el.closest('label');
    const clean = (/** @type {string | null | undefined} */ s) => String(s || '').replace(/\s+/g, ' ').trim();
    const pick =
      clean(directLbl?.textContent) ||
      clean(el.getAttribute('aria-label')) ||
      clean(el.getAttribute('placeholder')) ||
      clean(el.getAttribute('name')) ||
      clean(el.id) ||
      clean(el.getAttribute('title')) ||
      el.tagName.toLowerCase();
    return pick.slice(0, 40);
  };

  /** @param {Element} el */
  const topViewportRect = (el) => {
    const raw = el.getBoundingClientRect?.();
    if (!raw || raw.width <= 0 || raw.height <= 0) return null;
    let ox = 0;
    let oy = 0;
    /** @type {Window | null} */
    let win = el.ownerDocument?.defaultView || null;
    try {
      while (win && win !== win.top) {
        const fe = win.frameElement;
        if (!fe) return null;
        const fr = fe.getBoundingClientRect();
        ox += fr.left + (/** @type {HTMLElement} */ (fe).clientLeft || 0);
        oy += fr.top + (/** @type {HTMLElement} */ (fe).clientTop || 0);
        win = fe.ownerDocument?.defaultView || null;
      }
    } catch (_) {
      /* cross-origin frame — never guess frame-local coords as top-viewport */
      return null;
    }
    return {
      x: Math.round(raw.left + ox),
      y: Math.round(raw.top + oy),
      width: Math.round(raw.width),
      height: Math.round(raw.height),
    };
  };

  const fillRect = topViewportRect(best);

  return {
    ok: true,
    filled: {
      tag,
      type: best.type || tag,
      label: shortLabelOf(best),
      selector: buildSel(best),
      value: isSecret ? '[REDACTED]' : readBack || appliedValue,
      actualValue: isSecret ? '[REDACTED]' : readBack,
      verified,
      isSecret,
      isDropdown: tag === 'select' || role === 'combobox' || role === 'listbox',
      rect: fillRect,
      url: location.href,
    },
  };
}

/**
 * Executed in target tab's MAIN world to auto-fill empty visible form inputs/textareas/selects.
 */
export function pageAutoFillForms() {
  const fields = Array.from(
    document.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]), textarea, select')
  ).filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && !/** @type {HTMLInputElement} */ (el).disabled;
  });

  /** @type {Array<{label: string, value: string, rect?: { x: number, y: number, width: number, height: number }}>} */
  const filled = [];
  for (const el of fields.slice(0, 25)) {
    const tag = el.tagName.toLowerCase();
    const type = (el.getAttribute('type') || '').toLowerCase();
    const label = (el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.getAttribute('name') || tag).trim();
    if (tag === 'select') {
      const sel = /** @type {HTMLSelectElement} */ (el);
      if (sel.options.length > 1 && sel.selectedIndex <= 0) {
        sel.selectedIndex = 1;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
        filled.push({ label, value: sel.options[1].text || sel.value });
      }
      continue;
    }
    if (type === 'checkbox' || type === 'radio') {
      const chk = /** @type {HTMLInputElement} */ (el);
      if (!chk.checked) {
        chk.checked = true;
        chk.dispatchEvent(new Event('change', { bubbles: true }));
        filled.push({ label, value: 'checked' });
      }
      continue;
    }
    const inp = /** @type {HTMLInputElement | HTMLTextAreaElement} */ (el);
    if (inp.value && inp.value.trim()) continue;
    const hint = `${type} ${label}`.toLowerCase();
    let val = 'Sample text';
    if (type === 'email' || /email/.test(hint)) val = 'qa.user@example.com';
    else if (type === 'tel' || /phone|mobile/.test(hint)) val = '+1-555-019-2834';
    else if (type === 'password' || /pass/.test(hint)) val = 'TestPass@123';
    else if (type === 'url' || /url|web/.test(hint)) val = 'https://example.com';
    else if (type === 'number' || /age|qty|zip|num/.test(hint)) val = '42';
    else if (type === 'date') val = '2026-12-13';
    else if (/name/.test(hint)) val = 'Alex Morgan';
    else if (/search|query/.test(hint)) val = 'dashboard';
    inp.focus();
    const anyInp = /** @type {any} */ (inp);
    const proto = tag === 'textarea' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (anyInp._valueTracker?.setValue) anyInp._valueTracker.setValue('__tdm_prev__');
    if (setter) setter.call(inp, val);
    else inp.value = val;
    try {
      inp.dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: true, inputType: 'insertText', data: val }));
    } catch (_) {
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    }
    inp.dispatchEvent(new Event('change', { bubbles: true }));
    inp.dispatchEvent(new Event('blur', { bubbles: true }));
    const er = inp.getBoundingClientRect?.() || { left: 0, top: 0, width: 0, height: 0 };
    filled.push({
      label,
      value: type === 'password' ? '***' : (inp.value || val),
      rect: { x: Math.round(er.left || 0), y: Math.round(er.top || 0), width: Math.round(er.width || 0), height: Math.round(er.height || 0) },
    });
  }
  return { ok: true, count: filled.length, filled, rect: filled[0]?.rect || null };
}

/**
 * Executed in target tab's MAIN world to collect a complete page audit snapshot:
 * performance timings/paints, accessibility issues, SEO/meta tags, scripts, and storage.
 */
export function pageRunFullAudit() {
  /** @param {string} u */
  const abs = (u) => {
    try { return new URL(u, location.href).href; } catch (_) { return u; }
  };
  /** @param {Element} el */
  const sel = (el) => {
    if (el.id) return `#${el.id}`;
    const p = [];
    /** @type {Element | null} */
    let n = el;
    while (n && n.nodeType === 1 && p.length < 4) {
      let s = n.tagName.toLowerCase();
      if (n.className && typeof n.className === 'string') {
        const cls = n.className.trim().split(/\s+/).filter(Boolean).slice(0, 2);
        if (cls.length) s += '.' + cls.join('.');
      }
      p.unshift(s);
      n = n.parentElement;
    }
    return p.join(' > ');
  };

  // Performance
  const nav = /** @type {PerformanceNavigationTiming | undefined} */ (performance.getEntriesByType('navigation')[0]);
  /** @type {Record<string, number>} */
  const paints = {};
  performance.getEntriesByType('paint').forEach((p) => { paints[p.name] = Math.round(p.startTime); });
  const resources = performance.getEntriesByType('resource').map((r) => {
    const res = /** @type {PerformanceResourceTiming} */ (r);
    return { name: res.name, type: res.initiatorType, dur: Math.round(res.duration), size: res.transferSize || 0 };
  });
  const slowRes = resources.filter((r) => r.dur >= 400).sort((a, b) => b.dur - a.dur).slice(0, 5);
  const longTasks = (performance.getEntriesByType('longtask') || []).length;
  const perfMem = /** @type {any} */ (performance).memory;
  const mem = perfMem ? { usedMB: Math.round(perfMem.usedJSHeapSize / 1048576), totalMB: Math.round(perfMem.totalJSHeapSize / 1048576) } : null;
  const perf = {
    ttfb: nav ? Math.round(nav.responseStart - nav.requestStart) : null,
    domInteractive: nav ? Math.round(nav.domInteractive) : null,
    domComplete: nav ? Math.round(nav.domComplete) : null,
    loadMs: nav ? Math.round(nav.loadEventEnd) : null,
    transferKB: nav ? Math.round((nav.transferSize || 0) / 1024) : 0,
    protocol: nav?.nextHopProtocol || '',
    fcp: paints['first-contentful-paint'] ?? null,
    fp: paints['first-paint'] ?? null,
    longTasks,
    mem,
    resourceCount: resources.length,
    slowResources: slowRes,
  };

  // Accessibility
  /** @type {Array<{rule:string, severity:string, msg:string, selector:string, detail:string}>} */
  const a11yIssues = [];
  Array.from(document.images).filter((i) => !i.alt && !i.getAttribute('role')).slice(0, 30).forEach((i) =>
    a11yIssues.push({ rule: 'img-alt', severity: 'high', msg: 'Image missing alt text', selector: sel(i), detail: i.currentSrc || i.src })
  );
  Array.from(document.querySelectorAll('input:not([type=hidden]):not([type=submit]):not([type=button]),select,textarea'))
    .filter((e) => {
      const f = /** @type {HTMLInputElement} */ (e);
      return !f.labels?.length && !f.getAttribute('aria-label') && !f.getAttribute('aria-labelledby') && !f.getAttribute('title') && !f.getAttribute('placeholder');
    })
    .slice(0, 30)
    .forEach((e) => a11yIssues.push({ rule: 'form-label', severity: 'high', msg: 'Form field without label', selector: sel(e), detail: e.getAttribute('name') || e.getAttribute('type') || '' }));
  Array.from(document.querySelectorAll('button,[role=button],a[href]'))
    .filter((e) => !(/** @type {HTMLElement} */ (e).innerText || '').trim() && !e.getAttribute('aria-label') && !e.getAttribute('title') && !e.querySelector('img[alt]'))
    .slice(0, 30)
    .forEach((e) => a11yIssues.push({ rule: 'control-name', severity: 'high', msg: 'Button/link missing accessible name', selector: sel(e), detail: e.tagName.toLowerCase() }));
  let lastLvl = 0;
  document.querySelectorAll('h1,h2,h3,h4,h5,h6').forEach((h) => {
    const lvl = Number(h.tagName[1]);
    if (lastLvl && lvl > lastLvl + 1) {
      a11yIssues.push({ rule: 'heading-order', severity: 'medium', msg: `Heading skips h${lastLvl} → h${lvl}`, selector: sel(h), detail: (h.textContent || '').trim().slice(0, 50) });
    }
    lastLvl = lvl;
  });
  if (!document.querySelector('h1')) a11yIssues.push({ rule: 'h1-missing', severity: 'medium', msg: 'Missing <h1> heading', selector: 'html', detail: '' });
  if (!document.documentElement.lang) a11yIssues.push({ rule: 'html-lang', severity: 'medium', msg: '<html> missing lang attribute', selector: 'html', detail: '' });
  if (!document.querySelector('meta[name=viewport]')) a11yIssues.push({ rule: 'viewport', severity: 'low', msg: 'Missing viewport meta tag', selector: 'head', detail: '' });
  const landmarks = ['main', 'nav', 'header', 'footer', '[role=main]', '[role=navigation]'].filter((s) => document.querySelector(s));
  if (!landmarks.length) a11yIssues.push({ rule: 'landmarks', severity: 'low', msg: 'No landmark regions', selector: 'body', detail: '' });

  // SEO & DOM structure
  /** @type {Record<string, string>} */
  const metaMap = {};
  document.querySelectorAll('meta[name],meta[property]').forEach((x) => {
    const k = x.getAttribute('name') || x.getAttribute('property');
    if (k) metaMap[k] = x.getAttribute('content') || '';
  });
  const seo = {
    title: document.title || '',
    url: location.href,
    lang: document.documentElement.lang || '',
    description: metaMap.description || metaMap['og:description'] || '',
    canonical: document.querySelector('link[rel=canonical]')?.getAttribute('href') || '',
    robots: metaMap.robots || '',
    h1Count: document.querySelectorAll('h1').length,
    totalNodes: document.getElementsByTagName('*').length,
    scripts: document.scripts.length,
    externalScripts: Array.from(document.scripts).filter((s) => !!s.src).map((s) => abs(s.src)).slice(0, 20),
    stylesheets: document.querySelectorAll('link[rel=stylesheet]').length,
    brokenImages: Array.from(document.images).filter((i) => !(i.currentSrc || i.getAttribute('src')) || (i.complete && i.naturalWidth === 0)).length,
    forms: document.forms.length,
    links: document.links.length,
  };

  // Storage
  /** @param {Storage} st */
  const readSt = (st) => {
    /** @type {Record<string, string>} */
    const o = {};
    try {
      for (let i = 0; i < st.length; i++) {
        const k = st.key(i);
        if (k != null) o[k] = String(st.getItem(k)).slice(0, 500);
      }
    } catch (_) {}
    return o;
  };
  const storage = { localStorage: readSt(localStorage), sessionStorage: readSt(sessionStorage) };

  return { perf, a11y: { issues: a11yIssues, landmarks }, seo, storage };
}

/**
 * Executed in target tab's MAIN world to inject a real File via DataTransfer into `<input type="file">`
 * and dispatch React/dropzone-safe input, change, and drop events (no debugger permission required).
 * @param {string} selector
 * @param {string} fileName
 * @param {string} mimeType
 * @param {string} base64Data
 */
export function pageAttachFile(selector, fileName, mimeType, base64Data) {
  const findDeepInput = () => {
    if (selector) {
      try {
        const direct = document.querySelector(selector);
        if (direct && direct.tagName === 'INPUT' && /** @type {HTMLInputElement} */ (direct).type === 'file') {
          return /** @type {HTMLInputElement} */ (direct);
        }
      } catch (_) {}
    }
    const candidates = Array.from(document.querySelectorAll('input[type="file"]'));
    return /** @type {HTMLInputElement | null} */ (candidates[0] || null);
  };
  const input = findDeepInput();
  if (!input) return { ok: false, error: 'No <input type="file"> element found on this page.' };

  try {
    const bin = atob(base64Data || '');
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const file = new File([bytes], fileName || 'upload.bin', { type: mimeType || 'application/octet-stream' });
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    const dropTarget = input.closest('[role="button"], form, div');
    if (dropTarget) {
      try {
        dropTarget.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
      } catch (_) {}
    }
    return {
      ok: true,
      fileName: file.name,
      size: file.size,
      selector: input.id ? `#${CSS.escape(input.id)}` : 'input[type="file"]',
      attachedCount: input.files?.length || 0,
    };
  } catch (err) {
    return { ok: false, error: String(/** @type {Error} */ (err)?.message || err) };
  }
}

/**
 * Inspect deep developer details (attributes, dataset, ARIA, styles, rect, XPath, outerHTML)
 * for any matching DOM element inside the controlled tab. Self-contained for MAIN world execution.
 * @param {string} queryOrSelector
 */
export function pageInspectElementDetail(queryOrSelector) {
  try {
    const q = String(queryOrSelector || '').trim();
    if (!q) return { ok: false, error: 'Missing selector or element label.' };

    /** @param {Element} el */
    const isVis = (el) => {
      if (!el || el.nodeType !== 1) return false;
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };

    /** @param {Element} el */
    const makeSelector = (el) => {
      if (!el || el.nodeType !== 1) return '';
      if (el.id) return `#${CSS.escape(el.id)}`;
      const parts = [];
      /** @type {Element | null} */
      let cur = el;
      let depth = 0;
      while (cur && cur.nodeType === 1 && depth < 5) {
        let p = cur.tagName.toLowerCase();
        if (cur.id) {
          parts.unshift(`#${CSS.escape(cur.id)}`);
          break;
        }
        /** @type {Element | null} */
        const parent = cur.parentElement;
        if (parent) {
          const curTag = cur.tagName;
          const sameTag = [...parent.children].filter((c) => c.tagName === curTag);
          if (sameTag.length > 1) p += `:nth-of-type(${sameTag.indexOf(cur) + 1})`;
        }
        parts.unshift(p);
        cur = parent;
        depth++;
      }
      return parts.join(' > ');
    };

    /** @param {Element} el */
    const makeXPath = (el) => {
      if (!el || el.nodeType !== 1) return '';
      if (el.id) return `//*[@id="${el.id.replace(/"/g, '\\"')}"]`;
      const parts = [];
      /** @type {Element | null} */
      let cur = el;
      while (cur && cur.nodeType === 1 && cur !== document.documentElement) {
        const curTag = cur.tagName;
        const tag = curTag.toLowerCase();
        const siblings = cur.parentElement ? [...cur.parentElement.children].filter((c) => c.tagName === curTag) : [];
        const idx = siblings.length > 1 ? `[${siblings.indexOf(cur) + 1}]` : '';
        parts.unshift(`${tag}${idx}`);
        cur = cur.parentElement;
      }
      return '/' + parts.join('/');
    };

    /** @type {Element | null} */
    let target = null;
    try {
      target = document.querySelector(q);
    } catch (_) {}

    if (!target) {
      const ql = q.toLowerCase();
      const candidates = [...document.querySelectorAll('a,button,input,select,textarea,[role],[id],[data-testid],[name],[aria-label],h1,h2,h3,section,div,table')];
      let bestScore = 0;
      for (const el of candidates) {
        if (!isVis(el)) continue;
        const lbl = [
          el.getAttribute('aria-label') || '',
          el.getAttribute('placeholder') || '',
          el.getAttribute('name') || '',
          el.getAttribute('data-testid') || '',
          el.id || '',
          (/** @type {HTMLElement} */ (el).innerText || el.textContent || '').trim().slice(0, 120),
        ].join(' ').toLowerCase();
        if (!lbl.includes(ql)) continue;
        let sc = lbl === ql ? 10 : 4;
        if ((el.id || '').toLowerCase() === ql) sc += 5;
        if (/^(INPUT|SELECT|TEXTAREA|BUTTON|A)$/.test(el.tagName)) sc += 2;
        if (sc > bestScore) {
          bestScore = sc;
          target = el;
        }
      }
    }

    if (!target) return { ok: false, error: `No element matched "${q}" on this page.` };

    const htm = /** @type {HTMLElement} */ (target);
    htm.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const prevOutline = htm.style.outline;
    htm.style.outline = '3px solid #38bdf8';
    setTimeout(() => { try { htm.style.outline = prevOutline; } catch (_) {} }, 2200);

    const rect = htm.getBoundingClientRect();
    const cs = getComputedStyle(htm);
    /** @type {Record<string, string>} */
    const attrs = {};
    /** @type {Record<string, string>} */
    const dataset = {};
    /** @type {Record<string, string>} */
    const aria = {};
    for (const a of [...htm.attributes]) {
      if (a.name.startsWith('data-')) dataset[a.name] = a.value;
      else if (a.name.startsWith('aria-') || a.name === 'role') aria[a.name] = a.value;
      else attrs[a.name] = a.value;
    }

    const inp = /** @type {HTMLInputElement} */ (target);
    return {
      ok: true,
      url: location.href,
      element: {
        tag: htm.tagName.toLowerCase(),
        id: htm.id || '',
        classes: [...htm.classList],
        selector: makeSelector(htm),
        xpath: makeXPath(htm),
        visible: isVis(htm),
        disabled: Boolean(inp.disabled),
        checked: typeof inp.checked === 'boolean' ? inp.checked : null,
        value: 'value' in inp ? String(inp.value ?? '') : null,
        text: (htm.innerText || htm.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 1500),
        rect: {
          x: Math.round(rect.x),
          y: Math.round(rect.y),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        },
        attributes: attrs,
        dataset,
        aria,
        styles: {
          display: cs.display,
          position: cs.position,
          visibility: cs.visibility,
          opacity: cs.opacity,
          color: cs.color,
          backgroundColor: cs.backgroundColor,
          fontSize: cs.fontSize,
          fontFamily: cs.fontFamily,
          zIndex: cs.zIndex,
          cursor: cs.cursor,
        },
        outerHTML: (htm.outerHTML || '').slice(0, 2500),
      },
    };
  } catch (err) {
    return { ok: false, error: String(/** @type {Error} */ (err)?.message || err) };
  }
}

/**
 * Extract exposed structured web data from the current page: JSON-LD, embedded JSON scripts,
 * Next.js/Nuxt/Redux bootstrap JSON, OpenGraph/meta tags, and form endpoints.
 */
export function pageExtractWebData() {
  try {
    /** @type {any[]} */
    const jsonLd = [];
    /** @type {any[]} */
    const embeddedJson = [];
    /** @type {Record<string, string>} */
    const meta = {};

    for (const m of [...document.querySelectorAll('meta')]) {
      const k = m.getAttribute('name') || m.getAttribute('property') || m.getAttribute('http-equiv');
      const v = m.getAttribute('content');
      if (k && v != null) meta[k] = v;
    }

    for (const s of [...document.querySelectorAll('script')]) {
      const t = (s.getAttribute('type') || '').toLowerCase();
      const raw = (s.textContent || '').trim();
      if (!raw) continue;
      if (t === 'application/ld+json') {
        try { jsonLd.push(JSON.parse(raw)); } catch (_) { jsonLd.push(raw.slice(0, 1200)); }
      } else if (t === 'application/json' || s.id === '__NEXT_DATA__') {
        try {
          embeddedJson.push({ id: s.id || t, data: JSON.parse(raw) });
        } catch (_) {
          embeddedJson.push({ id: s.id || t, raw: raw.slice(0, 1200) });
        }
      }
    }

    /** @type {Record<string, any>} */
    const globals = {};
    const globalNames = ['__NEXT_DATA__', '__NUXT__', '__INITIAL_STATE__', '__APP_DATA__', '__PRELOADED_STATE__'];
    for (const name of globalNames) {
      try {
        const val = /** @type {any} */ (window)[name];
        if (val !== undefined) {
          globals[name] = JSON.parse(JSON.stringify(val));
        }
      } catch (_) {}
    }

    const forms = [...document.querySelectorAll('form')].slice(0, 25).map((f, idx) => ({
      index: idx + 1,
      id: f.id || '',
      action: f.getAttribute('action') || location.pathname,
      method: (f.getAttribute('method') || 'GET').toUpperCase(),
      fields: [...f.querySelectorAll('input,select,textarea')].slice(0, 30).map((el) => ({
        name: el.getAttribute('name') || el.id || '',
        type: el.getAttribute('type') || el.tagName.toLowerCase(),
      })),
    }));

    const headings = [...document.querySelectorAll('h1,h2,h3')].slice(0, 40).map((h) => ({
      level: h.tagName.toLowerCase(),
      text: (h.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 180),
    }));

    const storageKeys = {
      localStorage: (() => { try { return Object.keys(localStorage).slice(0, 40); } catch (_) { return []; } })(),
      sessionStorage: (() => { try { return Object.keys(sessionStorage).slice(0, 40); } catch (_) { return []; } })(),
    };

    return {
      ok: true,
      url: location.href,
      title: document.title,
      canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href') || '',
      meta,
      jsonLd,
      embeddedJson,
      globals,
      forms,
      headings,
      storageKeys,
    };
  } catch (err) {
    return { ok: false, error: String(/** @type {Error} */ (err)?.message || err) };
  }
}

/**
 * Find visible elements on the page matching a text/attribute query, returning clean CSS selectors
 * and interactive click targets so developers can inspect or expand hidden/popped payload rows.
 * @param {string} query
 */
export function pageFindTextElements(query) {
  try {
    const ql = String(query || '').trim().toLowerCase();
    if (!ql) return { ok: false, error: 'Missing text query.', items: [] };

    /** @param {Element} el */
    const isVis = (el) => {
      if (!el || el.nodeType !== 1) return false;
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };

    /** @param {Element} el */
    const makeSelector = (el) => {
      if (!el || el.nodeType !== 1) return '';
      if (el.id) return `#${CSS.escape(el.id)}`;
      const parts = [];
      /** @type {Element | null} */
      let cur = el;
      let depth = 0;
      while (cur && cur.nodeType === 1 && depth < 5) {
        let p = cur.tagName.toLowerCase();
        if (cur.id) {
          parts.unshift(`#${CSS.escape(cur.id)}`);
          break;
        }
        /** @type {Element | null} */
        const parent = cur.parentElement;
        if (parent) {
          const curTag = cur.tagName;
          const sameTag = [...parent.children].filter((c) => c.tagName === curTag);
          if (sameTag.length > 1) p += `:nth-of-type(${sameTag.indexOf(cur) + 1})`;
        }
        parts.unshift(p);
        cur = parent;
        depth++;
      }
      return parts.join(' > ');
    };

    /** @type {Array<{ tag: string, type: string, visible: boolean, label: string, selector: string, clickSelector: string, score: number }>} */
    const hits = [];
    const seen = new Set();
    const candidates = [...document.querySelectorAll('button,a,[role="button"],summary,tr,td,th,li,label,span,p,div,h1,h2,h3,h4,input,select,textarea,pre,code')];
    for (const node of candidates) {
      if (!isVis(node)) continue;
      if (node.closest('#groq-chat-widget-host')) continue;
      const txt = (/** @type {HTMLElement} */ (node).innerText || node.textContent || '').replace(/\s+/g, ' ').trim();
      const attrStr = [
        node.getAttribute('aria-label') || '',
        node.getAttribute('title') || '',
        node.getAttribute('placeholder') || '',
        node.getAttribute('data-testid') || '',
        node.id || '',
      ].join(' ');
      const hay = `${txt.slice(0, 240)} ${attrStr}`.toLowerCase();
      if (!hay.includes(ql)) continue;

      // Skip huge outer wrappers if a child already matched
      if (txt.length > 500 && !/^(TR|BUTTON|A)$/.test(node.tagName)) continue;

      const clickableAncestor = node.closest('button, a, [role="button"], summary, tr[onclick], [tabindex], tr');
      const clickTarget = clickableAncestor || node;
      const sel = makeSelector(node);
      const clickSel = makeSelector(clickTarget);
      if (!sel || seen.has(sel)) continue;
      seen.add(sel);

      let sc = 1;
      if (txt.toLowerCase() === ql) sc += 10;
      else if (txt.length <= ql.length + 25) sc += 5;
      if (/^(BUTTON|A|TD|TR|SUMMARY)$/.test(node.tagName)) sc += 3;
      if (clickTarget !== node) sc += 1;

      hits.push({
        tag: node.tagName.toLowerCase(),
        type: node.getAttribute('type') || '',
        visible: true,
        label: (txt || attrStr || sel).slice(0, 120),
        selector: clickSel || sel,
        clickSelector: clickSel || sel,
        score: sc,
      });
    }

    hits.sort((a, b) => b.score - a.score);
    return {
      ok: true,
      url: location.href,
      items: hits.slice(0, 40),
    };
  } catch (err) {
    return { ok: false, error: String(/** @type {Error} */ (err)?.message || err), items: [] };
  }
}
