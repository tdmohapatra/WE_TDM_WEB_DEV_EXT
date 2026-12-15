/* ── Escape, SVG Sanitizer & Inline Markdown Formatter ── */
/** @param {unknown} s */
export function escapeHtml(s) {
  const win = /** @type {any} */ (typeof window !== 'undefined' ? window : null);
  if (win?.TDM_LIB && typeof win.TDM_LIB.escHtml === 'function') {
    return win.TDM_LIB.escHtml(s || '');
  }
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** @param {string} url */
export function isSafeImageUrl(url) {
  const s = String(url || '').trim();
  return (
    /^data:image\/(png|jpe?g|gif|webp);base64,[a-z0-9+/=]+$/i.test(s) ||
    /^blob:/i.test(s) ||
    /^https?:\/\//i.test(s)
  );
}

/** @param {string} rawSvg */
export function sanitizeSvg(rawSvg) {
  try {
    const doc = new DOMParser().parseFromString(String(rawSvg || ''), 'image/svg+xml');
    if (doc.querySelector('parsererror')) return '';
    const root = doc.documentElement;
    if (!root || root.tagName.toLowerCase() !== 'svg') return '';
    const ALLOWED_TAGS = new Set([
      'svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon',
      'text', 'tspan', 'defs', 'lineargradient', 'radialgradient', 'stop', 'clippath',
      'mask', 'pattern', 'title', 'desc', 'symbol', 'marker',
    ]);
    const URL_ATTRS = new Set(['href', 'xlink:href', 'src']);
    /** @param {Element} node */
    const walk = (node) => {
      for (const child of Array.from(node.children)) {
        const tag = child.tagName.toLowerCase();
        if (!ALLOWED_TAGS.has(tag)) {
          child.remove();
          continue;
        }
        for (const attr of Array.from(child.attributes)) {
          const name = attr.name.toLowerCase();
          const val = attr.value.trim();
          if (name.startsWith('on')) {
            child.removeAttribute(attr.name);
          } else if (URL_ATTRS.has(name) && !/^#/.test(val)) {
            child.removeAttribute(attr.name);
          } else if (name === 'style' && /expression\s*\(|javascript:|@import|url\s*\(/i.test(val)) {
            child.removeAttribute(attr.name);
          }
        }
        walk(child);
      }
    };
    for (const attr of Array.from(root.attributes)) {
      if (attr.name.toLowerCase().startsWith('on')) root.removeAttribute(attr.name);
    }
    walk(root);
    return new XMLSerializer().serializeToString(root);
  } catch (_) {
    return '';
  }
}

/** @param {string} s */
export function inlineFmt(s) {
  /** @type {string[]} */
  const inlines = [];
  /** @type {string[]} */
  const rawHtmlTokens = [];
  s = s.replace(/`([^`\n]+)`/g, (_m, code) => {
    const i = inlines.length;
    inlines.push(code);
    return '\u0003INL' + i + '\u0003';
  });
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;|\s+"([^"]*)")?\)/g, (_m, alt, rawHref) => {
    const cleanHref = String(rawHref || '').trim().replace(/&amp;/g, '&');
    if (!isSafeImageUrl(cleanHref)) {
      return escapeHtml(alt || cleanHref);
    }
    const i = rawHtmlTokens.length;
    const altText = alt || 'Generated Image';
    rawHtmlTokens.push(
      `<div class="gcb-image-card">` +
        `<div class="gcb-image-header">` +
          `<span class="gcb-image-badge">🎨 ${altText}</span>` +
          `<div class="gcb-image-actions">` +
            `<button type="button" class="gcb-img-btn" data-act="download-img">💾 Download</button>` +
            `<button type="button" class="gcb-img-btn" data-act="zoom-img">🔍 Zoom</button>` +
          `</div>` +
        `</div>` +
        `<div class="gcb-image-preview">` +
          `<img src="${escapeHtml(cleanHref)}" alt="${altText}" class="gcb-rendered-img" loading="lazy" />` +
        `</div>` +
      `</div>`
    );
    return '\u0003IMG' + i + '\u0003';
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label, href) => {
    const cleanHref = String(href || '').trim().replace(/&amp;/g, '&');
    const safe = /^https?:\/\//i.test(cleanHref) ? escapeHtml(cleanHref) : '#';
    return `<a href="${safe}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  });
  s = s.replace(
    /\u0003IMG(\d+)\u0003/g,
    (_m, i) => rawHtmlTokens[parseInt(i, 10)] || ''
  );
  s = s.replace(
    /\u0003INL(\d+)\u0003/g,
    (_m, i) => '<code class="gcb-inline-code">' + escapeHtml(inlines[parseInt(i, 10)]) + '</code>'
  );
  return s;
}
