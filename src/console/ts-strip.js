/* ── Lightweight TypeScript-to-JavaScript Type Stripper for Console Execution ── */

/**
 * Strips common TypeScript-only syntax (interfaces, type aliases, type annotations,
 * `as Type`, `import type`) so typed snippets can execute as plain JavaScript.
 * Preserves string literals and comments.
 * @param {string} code
 * @returns {string}
 */
export function stripTypeScriptTypes(code) {
  const src = String(code || '');
  /** @type {string[]} */
  const strings = [];
  // Stash string literals and template chunks without expressions, plus comments
  let out = src.replace(
    /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")/g,
    (m) => {
      const idx = strings.length;
      strings.push(m);
      return `\u0001STR${idx}\u0001`;
    }
  );

  // Remove `import type ...;` and `export type ...;`
  out = out.replace(/^\s*(?:import|export)\s+type\s+[^;\n]+;?\s*$/gm, '');

  // Remove `interface Foo { ... }` (single-level balanced braces)
  out = out.replace(/^\s*(?:export\s+)?interface\s+\w+(?:<[^>{]+>)?(?:\s+extends\s+[^{]+)?\s*\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}\s*;?/gm, '');

  // Remove `type Foo = ...;`
  out = out.replace(/^\s*(?:export\s+)?type\s+\w+(?:<[^>=\n]+>)?\s*=\s*[^;\n]+;?/gm, '');

  // Remove generic type parameters on function declarations: `function foo<T, U>(` -> `function foo(`
  out = out.replace(/\b(function\s+\w+)\s*<[^>()\n]+>\s*\(/g, '$1(');

  // Remove `as SomeType` assertions (e.g., `x as HTMLElement`, `x as Record<string, any>`)
  out = out.replace(/\s+as\s+(?:const|[A-Za-z_$][\w$.]*(?:\s*<[^>\n]+>)?(?:\[\])*)/g, '');

  // Remove variable type annotations: `const x: string =` / `let y: number[] =`
  out = out.replace(
    /\b(const|let|var)\s+([A-Za-z_$][\w$]*)\s*:\s*[^=;\n]+(?=\s*=|\s*;|\s*$)/gm,
    '$1 $2'
  );

  // Remove function parameter type annotations inside `(...)`
  out = out.replace(/\(([^()\n]*)\)/g, (_m, params) => {
    if (!params.includes(':')) return `(${params})`;
    const cleaned = params
      .split(',')
      .map((/** @type {string} */ p) => {
        const eqIdx = p.indexOf('=');
        const left = eqIdx >= 0 ? p.slice(0, eqIdx) : p;
        const right = eqIdx >= 0 ? p.slice(eqIdx) : '';
        const colonIdx = left.indexOf(':');
        if (colonIdx < 0) return p;
        const namePart = left.slice(0, colonIdx).replace(/\?$/, '');
        return namePart + right;
      })
      .join(',');
    return `(${cleaned})`;
  });

  // Remove return type annotations: `): ReturnType {` or `): ReturnType =>`
  out = out.replace(/\)\s*:\s*[A-Za-z_$][\w$.|<>\[\]\s,&?]*?(?=\s*(?:\{|=>))/g, ')');

  // Restore strings and comments
  out = out.replace(/\u0001STR(\d+)\u0001/g, (_m, i) => strings[Number(i)]);
  return out;
}

export const CONSOLE_SNIPPETS = [
  { group: 'DOM', label: "$$('button')", desc: 'All buttons on page', code: "$$('button').map(b => ({ text: b.innerText.trim(), id: b.id, disabled: b.disabled }))" },
  { group: 'DOM', label: 'Dropdowns', desc: 'List all <select> options', code: "$$('select').map(s => ({ name: s.name || s.id, options: [...s.options].map(o => o.text) }))" },
  { group: 'DOM', label: 'Forms & Inputs', desc: 'Inspect form fields', code: "$$('input,textarea,select').map(el => ({ tag: el.tagName, type: el.type, name: el.name || el.id, value: el.type === 'password' ? '***' : el.value }))" },
  { group: 'API', label: '$lastApi', desc: 'Inspect last captured API', code: 'console.log($lastApi); $lastApi' },
  { group: 'API', label: 'fetch() JSON', desc: 'Run live fetch in page', code: "await fetch('/api/health').then(r => r.json())" },
  { group: 'Debug', label: 'console.table', desc: 'Tabulate page links', code: "console.table($$('a').slice(0, 15).map(a => ({ text: a.textContent.trim().slice(0, 30), href: a.href })))" },
  { group: 'Debug', label: 'Storage Dump', desc: 'Inspect localStorage keys', code: "Object.keys(localStorage).map(k => ({ key: k, len: (localStorage.getItem(k) || '').length }))" },
  { group: 'Debug', label: 'Perf Timing', desc: 'Navigation timing metrics', code: "const nav = performance.getEntriesByType('navigation')[0]; ({ ttfb: Math.round(nav.responseStart), domReady: Math.round(nav.domContentLoadedEventEnd), load: Math.round(nav.loadEventEnd) })" },
  { group: 'TS', label: 'Typed Helper', desc: 'TypeScript interface demo', code: "interface Item { title: string; href: string }\nconst links: Item[] = $$('a').slice(0, 5).map(a => ({ title: a.textContent.trim(), href: a.href }));\nlinks" },
];

export const CONSOLE_SUGGESTIONS = [
  { token: '$$(selector)', detail: 'Array of matching elements' },
  { token: '$(selector)', detail: 'First matching element' },
  { token: '$lastApi', detail: 'Most recent captured API request/response' },
  { token: 'copy(value)', detail: 'Copy JSON/string to clipboard' },
  { token: 'console.table(rows)', detail: 'Log tabular data' },
  { token: 'document.querySelectorAll(', detail: 'Query DOM nodes' },
  { token: 'fetch(url, opts)', detail: 'Make HTTP request in page context' },
  { token: 'localStorage.getItem(', detail: 'Read localStorage key' },
  { token: 'performance.now()', detail: 'High-res timer in ms' },
];
