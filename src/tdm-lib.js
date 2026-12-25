/* ============================================================
   TDM Lib — pure, dependency-free helpers shared by the inspector
   workspace modules. No DOM / chrome.* access, so it runs in Node
   for unit tests and in the extension page via window.TDMLib.
   ============================================================ */
(function (root, factory) {
  const lib = factory();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  root.TDMLib = lib;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ─────────────────────────── Stats ─────────────────────────── */
  function percentile(sorted, p) {
    if (!sorted.length) return null;
    const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
    return sorted[idx];
  }
  function percentiles(values) {
    const nums = (values || []).filter((v) => typeof v === 'number' && isFinite(v) && v >= 0).sort((a, b) => a - b);
    if (!nums.length) return { count: 0, min: null, max: null, avg: null, p50: null, p90: null, p95: null, p99: null };
    const sum = nums.reduce((a, b) => a + b, 0);
    return {
      count: nums.length,
      min: nums[0],
      max: nums[nums.length - 1],
      avg: Math.round(sum / nums.length),
      p50: Math.round(percentile(nums, 50)),
      p90: Math.round(percentile(nums, 90)),
      p95: Math.round(percentile(nums, 95)),
      p99: Math.round(percentile(nums, 99)),
    };
  }

  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const HEX_RE = /^[0-9a-f]{16,}$/i;
  function normalizeEndpoint(url) {
    try {
      const u = new URL(url);
      const path = u.pathname.split('/').map((seg) => {
        if (!seg) return seg;
        if (/^\d+$/.test(seg)) return ':id';
        if (UUID_RE.test(seg)) return ':uuid';
        if (HEX_RE.test(seg)) return ':hash';
        if (/^[A-Za-z0-9_-]{20,}$/.test(seg) && /\d/.test(seg)) return ':token';
        return seg;
      }).join('/');
      return u.origin + path;
    } catch (_) {
      return String(url || '').replace(/\/\d+(?=\/|$)/g, '/:id');
    }
  }

  function bodySize(r) {
    if (!r) return 0;
    if (typeof r.bodySize === 'number') return r.bodySize;
    const b = r.responseBody;
    if (b == null) return 0;
    if (typeof b === 'string') return b.length;
    try { return JSON.stringify(b).length; } catch (_) { return 0; }
  }
  function isApi(r) { return r && (r.type === 'fetch' || r.type === 'xhr'); }
  function isError(r) { return !!(r && ((r.statusCode && r.statusCode >= 400) || r.error || r.type === 'error')); }

  function endpointStats(requests) {
    const groups = new Map();
    for (const r of requests || []) {
      if (!isApi(r)) continue;
      const key = r.method + ' ' + normalizeEndpoint(r.url);
      if (!groups.has(key)) groups.set(key, { key, method: r.method, endpoint: normalizeEndpoint(r.url), times: [], sizes: [], errors: 0, count: 0, samples: [] });
      const g = groups.get(key);
      g.count++;
      if (typeof r.responseTime === 'number') g.times.push(r.responseTime);
      g.sizes.push(bodySize(r));
      if (isError(r)) g.errors++;
      if (g.samples.length < 3) g.samples.push(r.url);
    }
    return [...groups.values()].map((g) => {
      const p = percentiles(g.times);
      return {
        key: g.key, method: g.method, endpoint: g.endpoint, count: g.count,
        errors: g.errors, errorRate: g.count ? Math.round((g.errors / g.count) * 100) : 0,
        avgSize: g.sizes.length ? Math.round(g.sizes.reduce((a, b) => a + b, 0) / g.sizes.length) : 0,
        samples: g.samples, ...p,
      };
    }).sort((a, b) => (b.p95 || 0) - (a.p95 || 0));
  }

  function detectRegressions(currentStats, baselineStats, thresholdPct = 30) {
    const base = new Map((baselineStats || []).map((s) => [s.key, s]));
    const out = [];
    for (const cur of currentStats || []) {
      const b = base.get(cur.key);
      if (!b || b.p50 == null || cur.p50 == null || b.p50 === 0) continue;
      const deltaPct = Math.round(((cur.p50 - b.p50) / b.p50) * 100);
      if (deltaPct >= thresholdPct) out.push({ key: cur.key, before: b.p50, after: cur.p50, deltaPct });
    }
    return out.sort((a, b) => b.deltaPct - a.deltaPct);
  }

  /* ─────────────────────────── JSONPath (subset) ───────────────────────────
     Supports: $, .key, ['key'], [n], [*], .*, ..key (recursive descent), [a,b] unions */
  function jsonPath(obj, path) {
    if (obj == null) return [];
    let p = String(path || '$').trim();
    if (!p || p === '$') return [obj];
    if (p[0] === '$') p = p.slice(1);
    const tokens = [];
    let i = 0;
    while (i < p.length) {
      const c = p[i];
      if (c === '.') {
        if (p[i + 1] === '.') {
          i += 2;
          let name = '';
          while (i < p.length && /[^.[]/.test(p[i])) name += p[i++];
          tokens.push({ type: 'descend', name: name === '*' ? null : name });
        } else {
          i++;
          let name = '';
          while (i < p.length && /[^.[]/.test(p[i])) name += p[i++];
          tokens.push({ type: name === '*' ? 'wild' : 'key', name });
        }
      } else if (c === '[') {
        const end = p.indexOf(']', i);
        if (end < 0) throw new Error('Unterminated [ in JSONPath');
        const inner = p.slice(i + 1, end).trim();
        i = end + 1;
        if (inner === '*') tokens.push({ type: 'wild' });
        else if (/^-?\d+$/.test(inner)) tokens.push({ type: 'index', index: parseInt(inner, 10) });
        else if (/^-?\d*:-?\d*$/.test(inner)) {
          const [a, b] = inner.split(':');
          tokens.push({ type: 'slice', start: a === '' ? 0 : parseInt(a, 10), end: b === '' ? undefined : parseInt(b, 10) });
        } else if (inner.includes(',')) {
          tokens.push({ type: 'union', names: inner.split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, '')) });
        } else tokens.push({ type: 'key', name: inner.replace(/^['"]|['"]$/g, '') });
      } else { i++; }
    }
    let current = [obj];
    for (const t of tokens) {
      const next = [];
      for (const node of current) {
        if (node == null) continue;
        if (t.type === 'key') {
          if (Array.isArray(node) && /^-?\d+$/.test(t.name)) { const idx = parseInt(t.name, 10); const v = node[idx < 0 ? node.length + idx : idx]; if (v !== undefined) next.push(v); }
          else if (typeof node === 'object' && t.name in node) next.push(node[t.name]);
        } else if (t.type === 'index') {
          if (Array.isArray(node)) { const v = node[t.index < 0 ? node.length + t.index : t.index]; if (v !== undefined) next.push(v); }
        } else if (t.type === 'slice') {
          if (Array.isArray(node)) next.push(...node.slice(t.start, t.end));
        } else if (t.type === 'wild') {
          if (Array.isArray(node)) next.push(...node);
          else if (typeof node === 'object') next.push(...Object.values(node));
        } else if (t.type === 'union') {
          for (const n of t.names) { if (typeof node === 'object' && n in node) next.push(node[n]); }
        } else if (t.type === 'descend') {
          const walk = (n) => {
            if (n == null || typeof n !== 'object') return;
            if (t.name == null) { if (Array.isArray(n)) next.push(...n); else next.push(...Object.values(n)); }
            else if (!Array.isArray(n) && t.name in n) next.push(n[t.name]);
            for (const v of Array.isArray(n) ? n : Object.values(n)) walk(v);
          };
          walk(node);
        }
      }
      current = next;
    }
    return current;
  }

  /* ─────────────────────────── Minimal JSON-Schema validation ─────────────────────────── */
  function validateSchema(value, schema, path = '$', errors = [], depth = 0) {
    if (!schema || typeof schema !== 'object' || depth > 30) return errors;
    const type = schema.type;
    const actual = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value === 'number' ? (Number.isInteger(value) ? 'integer' : 'number') : typeof value;
    if (type) {
      const allowed = Array.isArray(type) ? type : [type];
      const ok = allowed.some((t) => t === actual || (t === 'number' && actual === 'integer') || (t === 'object' && actual === 'object'));
      if (!ok && !(schema.nullable && value === null)) { errors.push({ path, message: `expected ${allowed.join('|')}, got ${actual}` }); return errors; }
    }
    if (schema.enum && !schema.enum.some((e) => JSON.stringify(e) === JSON.stringify(value))) errors.push({ path, message: `value not in enum [${schema.enum.join(', ')}]` });
    if (actual === 'object' && value) {
      for (const req of schema.required || []) if (!(req in value)) errors.push({ path: path + '.' + req, message: 'required property missing' });
      for (const [k, sub] of Object.entries(schema.properties || {})) if (k in value) validateSchema(value[k], sub, path + '.' + k, errors, depth + 1);
      if (schema.additionalProperties === false) for (const k of Object.keys(value)) if (!(schema.properties || {})[k]) errors.push({ path: path + '.' + k, message: 'additional property not allowed' });
    }
    if (actual === 'array' && schema.items) value.forEach((v, i) => validateSchema(v, schema.items, `${path}[${i}]`, errors, depth + 1));
    if (typeof value === 'string') {
      if (schema.minLength != null && value.length < schema.minLength) errors.push({ path, message: `shorter than minLength ${schema.minLength}` });
      if (schema.maxLength != null && value.length > schema.maxLength) errors.push({ path, message: `longer than maxLength ${schema.maxLength}` });
      if (schema.pattern) { try { if (!new RegExp(schema.pattern).test(value)) errors.push({ path, message: `does not match pattern ${schema.pattern}` }); } catch (_) {} }
      if (schema.format === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) errors.push({ path, message: 'invalid email format' });
      if (schema.format === 'uuid' && !UUID_RE.test(value)) errors.push({ path, message: 'invalid uuid format' });
    }
    if (typeof value === 'number') {
      if (schema.minimum != null && value < schema.minimum) errors.push({ path, message: `below minimum ${schema.minimum}` });
      if (schema.maximum != null && value > schema.maximum) errors.push({ path, message: `above maximum ${schema.maximum}` });
    }
    for (const alt of ['oneOf', 'anyOf']) {
      if (Array.isArray(schema[alt]) && schema[alt].length) {
        const passes = schema[alt].filter((s) => validateSchema(value, s, path, [], depth + 1).length === 0).length;
        if (passes === 0) errors.push({ path, message: `matches none of ${alt}` });
      }
    }
    if (Array.isArray(schema.allOf)) schema.allOf.forEach((s) => validateSchema(value, s, path, errors, depth + 1));
    return errors;
  }

  function resolveRef(spec, schema, seen = new Set()) {
    if (!schema || typeof schema !== 'object') return schema;
    if (schema.$ref && typeof schema.$ref === 'string' && schema.$ref.startsWith('#/')) {
      if (seen.has(schema.$ref)) return {};
      seen.add(schema.$ref);
      const target = schema.$ref.slice(2).split('/').reduce((o, k) => (o ? o[k] : undefined), spec);
      return resolveRef(spec, target, seen);
    }
    const out = Array.isArray(schema) ? [] : {};
    for (const [k, v] of Object.entries(schema)) out[k] = (v && typeof v === 'object') ? resolveRef(spec, v, new Set(seen)) : v;
    return out;
  }

  function matchOpenApiPath(spec, url) {
    let pathname;
    try { pathname = new URL(url).pathname; } catch (_) { pathname = String(url); }
    const servers = (spec.servers || []).map((s) => { try { return new URL(s.url, 'http://x').pathname.replace(/\/$/, ''); } catch (_) { return ''; } });
    const candidates = [pathname, ...servers.filter(Boolean).map((base) => pathname.startsWith(base) ? pathname.slice(base.length) : null).filter(Boolean)];
    for (const [tmpl, item] of Object.entries(spec.paths || {})) {
      const re = new RegExp('^' + tmpl.replace(/[.*+?^${}()|[\]\\]/g, (c) => (c === '{' || c === '}' ? c : '\\' + c)).replace(/\{[^}]+\}/g, '[^/]+') + '/?$');
      for (const c of candidates) if (re.test(c)) return { template: tmpl, item };
    }
    return null;
  }

  function contractValidate(spec, request) {
    if (!spec || !spec.paths) return { matched: false, errors: [{ path: '$', message: 'No OpenAPI paths in spec' }] };
    const m = matchOpenApiPath(spec, request.url);
    if (!m) return { matched: false, errors: [{ path: '$', message: `No path in spec matches ${request.url}` }] };
    const op = m.item[String(request.method || 'GET').toLowerCase()];
    if (!op) return { matched: true, template: m.template, errors: [{ path: '$', message: `Method ${request.method} not defined for ${m.template}` }] };
    const code = String(request.statusCode || 200);
    const resp = (op.responses || {})[code] || (op.responses || {})[code[0] + 'XX'] || (op.responses || {}).default;
    if (!resp) return { matched: true, template: m.template, errors: [{ path: '$', message: `Status ${code} not documented for ${request.method} ${m.template}` }] };
    const content = resp.content || {};
    const mediaKey = Object.keys(content).find((k) => /json/i.test(k)) || Object.keys(content)[0];
    const schema = mediaKey ? resolveRef(spec, content[mediaKey].schema) : (resp.schema ? resolveRef(spec, resp.schema) : null);
    if (!schema) return { matched: true, template: m.template, errors: [], note: 'No response schema to validate against' };
    let body = request.responseBody;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch (_) { return { matched: true, template: m.template, errors: [{ path: '$', message: 'Response body is not JSON' }] }; } }
    return { matched: true, template: m.template, errors: validateSchema(body, schema) };
  }

  /* ─────────────────────────── Importers ─────────────────────────── */
  function parseCurl(cmd) {
    const src = String(cmd || '').replace(/\\\r?\n/g, ' ').replace(/\^\r?\n/g, ' ').trim();
    if (!/^curl\b/i.test(src)) throw new Error('Not a curl command');
    const args = [];
    let i = 4; let cur = ''; let quote = null; let has = false;
    while (i < src.length) {
      const c = src[i];
      if (quote) {
        if (c === '\\' && quote === '"' && i + 1 < src.length) { cur += src[++i]; }
        else if (c === quote) { quote = null; }
        else cur += c;
      } else if (c === "'" || c === '"') { quote = c; has = true; }
      else if (/\s/.test(c)) { if (cur || has) { args.push(cur); cur = ''; has = false; } }
      else if (c === '\\' && i + 1 < src.length) cur += src[++i];
      else cur += c;
      i++;
    }
    if (cur || has) args.push(cur);
    const out = { method: 'GET', url: '', headers: {}, body: null };
    let methodSet = false;
    for (let k = 0; k < args.length; k++) {
      const a = args[k];
      const next = () => args[++k];
      if (a === '-X' || a === '--request') { out.method = String(next() || 'GET').toUpperCase(); methodSet = true; }
      else if (a.startsWith('-X') && a.length > 2) { out.method = a.slice(2).toUpperCase(); methodSet = true; }
      else if (a === '-H' || a === '--header') { const h = next() || ''; const idx = h.indexOf(':'); if (idx > 0) out.headers[h.slice(0, idx).trim()] = h.slice(idx + 1).trim(); }
      else if (['-d', '--data', '--data-raw', '--data-binary', '--data-ascii', '--data-urlencode'].includes(a)) { const d = next(); out.body = out.body == null ? d : out.body + '&' + d; }
      else if (a === '--json') { out.body = next(); out.headers['Content-Type'] = out.headers['Content-Type'] || 'application/json'; }
      else if (a === '-F' || a === '--form') { const f = next() || ''; const idx = f.indexOf('='); out.form = out.form || {}; out.form[f.slice(0, idx)] = f.slice(idx + 1); }
      else if (a === '-u' || a === '--user') { const u = next() || ''; out.headers.Authorization = 'Basic ' + base64Encode(u); }
      else if (a === '-b' || a === '--cookie') { out.headers.Cookie = next() || ''; }
      else if (a === '-A' || a === '--user-agent') { out.headers['User-Agent'] = next() || ''; }
      else if (a === '-e' || a === '--referer') { out.headers.Referer = next() || ''; }
      else if (a === '--url') { out.url = next() || ''; }
      else if (a === '-o' || a === '--output' || a === '--max-time' || a === '-m' || a === '--connect-timeout' || a === '-x' || a === '--proxy' || a === '--cacert' || a === '--retry') { next(); }
      else if (a === '-I' || a === '--head') { out.method = 'HEAD'; methodSet = true; }
      else if (a === '-G' || a === '--get') { out.method = 'GET'; methodSet = true; }
      else if (a.startsWith('-')) { /* flag without value: -s -k -L -v --compressed etc. */ }
      else if (!out.url) out.url = a;
    }
    if (!methodSet && (out.body != null || out.form)) out.method = 'POST';
    if (out.form && out.body == null) out.body = Object.entries(out.form).map(([k, v]) => `${k}=${v}`).join('&');
    if (!out.url) throw new Error('No URL found in curl command');
    return out;
  }

  function postmanUrlToString(u) {
    if (!u) return '';
    if (typeof u === 'string') return u;
    if (u.raw) return u.raw;
    const proto = u.protocol ? u.protocol + '://' : '';
    const host = Array.isArray(u.host) ? u.host.join('.') : (u.host || '');
    const path = Array.isArray(u.path) ? '/' + u.path.join('/') : (u.path || '');
    const query = Array.isArray(u.query) && u.query.length ? '?' + u.query.map((q) => `${q.key}=${q.value ?? ''}`).join('&') : '';
    return proto + host + path + query;
  }
  function importPostman(json) {
    const col = typeof json === 'string' ? JSON.parse(json) : json;
    const out = [];
    const walk = (items, folder) => {
      for (const it of items || []) {
        if (Array.isArray(it.item)) { walk(it.item, folder ? folder + ' / ' + it.name : it.name); continue; }
        const req = it.request;
        if (!req) continue;
        const headers = {};
        (Array.isArray(req.header) ? req.header : []).forEach((h) => { if (h && h.key && !h.disabled) headers[h.key] = h.value ?? ''; });
        let body = null;
        if (req.body) {
          if (req.body.mode === 'raw') body = req.body.raw ?? null;
          else if (req.body.mode === 'urlencoded') body = (req.body.urlencoded || []).map((p) => `${p.key}=${p.value ?? ''}`).join('&');
          else if (req.body.mode === 'formdata') body = (req.body.formdata || []).map((p) => `${p.key}=${p.value ?? ''}`).join('&');
          else if (req.body.mode === 'graphql') body = JSON.stringify(req.body.graphql || {});
        }
        if (req.auth?.type === 'bearer') { const t = (req.auth.bearer || []).find((x) => x.key === 'token'); if (t && !headers.Authorization) headers.Authorization = 'Bearer ' + t.value; }
        out.push({ name: it.name || '', folder: folder || '', method: String(typeof req === 'string' ? 'GET' : req.method || 'GET').toUpperCase(), url: typeof req === 'string' ? req : postmanUrlToString(req.url), headers, body, description: typeof req.description === 'string' ? req.description : '' });
      }
    };
    walk(col.item || [], '');
    return { name: col.info?.name || 'Postman Collection', requests: out, variables: (col.variable || []).reduce((o, v) => { o[v.key] = v.value; return o; }, {}) };
  }

  function importOpenApi(spec) {
    const doc = typeof spec === 'string' ? JSON.parse(spec) : spec;
    const base = (doc.servers && doc.servers[0] && doc.servers[0].url) || (doc.host ? `${(doc.schemes || ['https'])[0]}://${doc.host}${doc.basePath || ''}` : '');
    const out = [];
    for (const [path, item] of Object.entries(doc.paths || {})) {
      for (const method of ['get', 'post', 'put', 'patch', 'delete', 'head', 'options']) {
        const op = item[method];
        if (!op) continue;
        const headers = {};
        let body = null;
        const rb = op.requestBody && resolveRef(doc, op.requestBody);
        if (rb && rb.content) {
          const ct = Object.keys(rb.content).find((k) => /json/i.test(k)) || Object.keys(rb.content)[0];
          headers['Content-Type'] = ct;
          const sch = rb.content[ct]?.schema;
          body = JSON.stringify(sch ? exampleFromSchema(resolveRef(doc, sch)) : {}, null, 2);
        }
        const url = base.replace(/\/$/, '') + path.replace(/\{([^}]+)\}/g, '{{$1}}');
        out.push({ name: op.summary || op.operationId || `${method.toUpperCase()} ${path}`, folder: (op.tags || [])[0] || '', method: method.toUpperCase(), url, headers, body, description: op.description || '' });
      }
    }
    return { name: doc.info?.title || 'OpenAPI', requests: out, variables: {} };
  }
  function exampleFromSchema(s, depth = 0) {
    if (!s || depth > 6) return null;
    if (s.example !== undefined) return s.example;
    if (s.default !== undefined) return s.default;
    if (s.enum) return s.enum[0];
    const t = Array.isArray(s.type) ? s.type[0] : s.type;
    if (t === 'object' || s.properties) { const o = {}; for (const [k, v] of Object.entries(s.properties || {})) o[k] = exampleFromSchema(v, depth + 1); return o; }
    if (t === 'array') return [exampleFromSchema(s.items, depth + 1)];
    if (t === 'integer' || t === 'number') return 0;
    if (t === 'boolean') return true;
    if (t === 'string') return s.format === 'date-time' ? '2024-01-01T00:00:00Z' : s.format === 'email' ? 'user@example.com' : s.format === 'uuid' ? '00000000-0000-0000-0000-000000000000' : 'string';
    if (s.oneOf) return exampleFromSchema(s.oneOf[0], depth + 1);
    if (s.anyOf) return exampleFromSchema(s.anyOf[0], depth + 1);
    if (s.allOf) return Object.assign({}, ...s.allOf.map((x) => exampleFromSchema(x, depth + 1) || {}));
    return null;
  }

  function importInsomnia(json) {
    const doc = typeof json === 'string' ? JSON.parse(json) : json;
    const resources = doc.resources || [];
    const groups = new Map(resources.filter((r) => r._type === 'request_group').map((g) => [g._id, g.name]));
    const out = [];
    for (const r of resources) {
      if (r._type !== 'request') continue;
      const headers = {};
      (r.headers || []).forEach((h) => { if (h && h.name && !h.disabled) headers[h.name] = h.value ?? ''; });
      let body = null;
      if (r.body) { if (typeof r.body.text === 'string') body = r.body.text; else if (Array.isArray(r.body.params)) body = r.body.params.map((p) => `${p.name}=${p.value ?? ''}`).join('&'); }
      if (r.authentication?.type === 'bearer' && r.authentication.token && !headers.Authorization) headers.Authorization = 'Bearer ' + r.authentication.token;
      out.push({ name: r.name || '', folder: groups.get(r.parentId) || '', method: String(r.method || 'GET').toUpperCase(), url: r.url || '', headers, body, description: r.description || '' });
    }
    return { name: 'Insomnia Export', requests: out, variables: {} };
  }

  function detectImportFormat(text) {
    const t = String(text || '').trim();
    if (/^curl\b/i.test(t)) return 'curl';
    let json = null;
    try { json = JSON.parse(t); } catch (_) { return /^openapi:|^swagger:/m.test(t) ? 'openapi-yaml' : 'unknown'; }
    if (json.log && Array.isArray(json.log.entries)) return 'har';
    if (json.info && Array.isArray(json.item)) return 'postman';
    if (json.openapi || json.swagger) return 'openapi';
    if (json._type === 'export' && Array.isArray(json.resources)) return 'insomnia';
    if (Array.isArray(json.requests)) return 'tdm';
    return 'unknown';
  }

  /* ─────────────────────────── Exporters ─────────────────────────── */
  function csvEscape(v) { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
  function toCsv(requests) {
    const cols = ['timestamp', 'type', 'method', 'url', 'statusCode', 'statusText', 'responseTime', 'size', 'contentType', 'error'];
    const rows = (requests || []).map((r) => [
      r.timestamp ? new Date(r.timestamp).toISOString() : '', r.type, r.method, r.url, r.statusCode ?? '', r.statusText ?? '', r.responseTime != null ? Math.round(r.responseTime) : '', bodySize(r), (r.responseHeaders || {})['content-type'] || '', r.error || '',
    ].map(csvEscape).join(','));
    return cols.join(',') + '\n' + rows.join('\n');
  }
  function toMarkdown(requests, title = 'Network Capture') {
    const api = (requests || []).filter(isApi);
    const p = percentiles(api.map((r) => r.responseTime));
    const errs = api.filter(isError).length;
    let md = `# ${title}\n\n`;
    md += `Generated: ${new Date().toISOString()}\n\n`;
    md += `| Metric | Value |\n|---|---|\n| Requests | ${api.length} |\n| Errors | ${errs} |\n| Avg | ${p.avg ?? '—'} ms |\n| P50 / P95 / P99 | ${p.p50 ?? '—'} / ${p.p95 ?? '—'} / ${p.p99 ?? '—'} ms |\n\n`;
    md += `| # | Method | URL | Status | Time | Size |\n|---|---|---|---|---|---|\n`;
    api.forEach((r, i) => { md += `| ${i + 1} | ${r.method} | ${String(r.url).replace(/\|/g, '\\|')} | ${r.statusCode ?? (r.error ? 'ERR' : '…')} | ${r.responseTime != null ? Math.round(r.responseTime) + ' ms' : '—'} | ${fmtBytes(bodySize(r))} |\n`; });
    return md;
  }
  function toJUnit(results, suiteName = 'TDM API Tests') {
    const esc = (s) => String(s ?? '').replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
    const failures = results.filter((r) => !r.passed).length;
    const time = results.reduce((a, r) => a + (r.timeMs || 0), 0) / 1000;
    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<testsuite name="${esc(suiteName)}" tests="${results.length}" failures="${failures}" time="${time.toFixed(3)}">\n`;
    for (const r of results) {
      xml += `  <testcase name="${esc(r.name)}" classname="${esc(r.classname || 'api')}" time="${((r.timeMs || 0) / 1000).toFixed(3)}">`;
      if (!r.passed) xml += `\n    <failure message="${esc(r.message || 'assertion failed')}">${esc(r.details || '')}</failure>\n  `;
      xml += `</testcase>\n`;
    }
    return xml + `</testsuite>\n`;
  }
  function toInsomnia(requests, name = 'TDM Export') {
    const wsId = 'wrk_tdm';
    const resources = [{ _id: wsId, _type: 'workspace', name, scope: 'collection' }];
    (requests || []).filter(isApi).forEach((r, i) => {
      resources.push({ _id: 'req_tdm_' + i, _type: 'request', parentId: wsId, name: safeName(r), method: r.method, url: r.url, headers: Object.entries(r.requestHeaders || {}).map(([k, v]) => ({ name: k, value: String(v) })), body: r.requestBody != null ? { mimeType: 'application/json', text: typeof r.requestBody === 'string' ? r.requestBody : JSON.stringify(r.requestBody) } : {} });
    });
    return { _type: 'export', __export_format: 4, __export_source: 'tdm-inspector', resources };
  }
  function safeName(r) { try { const u = new URL(r.url); return `${r.method} ${u.pathname}`.slice(0, 80); } catch (_) { return `${r.method} ${String(r.url).slice(0, 60)}`; } }

  function fmtBytes(n) {
    if (!n) return '0 B';
    if (n > 1048576) return (n / 1048576).toFixed(1) + ' MB';
    if (n > 1024) return (n / 1024).toFixed(1) + ' KB';
    return n + ' B';
  }

  /* ─────────────────────────── Security ─────────────────────────── */
  const SENSITIVE_PATTERNS = [
    { type: 'JWT', re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}\b/g, severity: 'high' },
    { type: 'AWS Access Key', re: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/g, severity: 'critical' },
    { type: 'Google API Key', re: /\bAIza[0-9A-Za-z_-]{35}\b/g, severity: 'critical' },
    { type: 'GitHub Token', re: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/g, severity: 'critical' },
    { type: 'Slack Token', re: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/g, severity: 'critical' },
    { type: 'Stripe Key', re: /\b(sk|pk|rk)_(live|test)_[0-9A-Za-z]{16,}\b/g, severity: 'critical' },
    { type: 'OpenAI Key', re: /\bsk-[A-Za-z0-9_-]{20,}\b/g, severity: 'critical' },
    { type: 'Private Key', re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/g, severity: 'critical' },
    { type: 'Bearer Token', re: /\bBearer\s+[A-Za-z0-9._~+/=-]{16,}/g, severity: 'high' },
    { type: 'Basic Auth', re: /\bBasic\s+[A-Za-z0-9+/=]{12,}/g, severity: 'high' },
    { type: 'Password Field', re: /"(?:password|passwd|pwd|secret|client_secret|api_key|apikey|access_token|refresh_token)"\s*:\s*"[^"]{3,}"/gi, severity: 'high' },
    { type: 'Credit Card', re: /\b(?:4[0-9]{12}(?:[0-9]{3})?|5[1-5][0-9]{14}|3[47][0-9]{13}|6(?:011|5[0-9]{2})[0-9]{12})\b/g, severity: 'critical', validate: luhn },
    { type: 'Email', re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, severity: 'low' },
    { type: 'US SSN', re: /\b(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/g, severity: 'critical' },
    { type: 'Phone', re: /\b(?:\+?\d{1,3}[\s-]?)?\(?\d{3}\)?[\s-]?\d{3}[\s-]?\d{4}\b/g, severity: 'low' },
    { type: 'IPv4', re: /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g, severity: 'info' },
  ];
  function luhn(num) {
    const digits = String(num).replace(/\D/g, '');
    if (digits.length < 13) return false;
    let sum = 0; let dbl = false;
    for (let i = digits.length - 1; i >= 0; i--) {
      let d = parseInt(digits[i], 10);
      if (dbl) { d *= 2; if (d > 9) d -= 9; }
      sum += d; dbl = !dbl;
    }
    return sum % 10 === 0;
  }
  function maskValue(s) {
    const str = String(s);
    if (str.length <= 8) return '••••';
    return str.slice(0, 4) + '•'.repeat(Math.min(12, str.length - 8)) + str.slice(-4);
  }
  function detectSensitiveData(text, opts = {}) {
    const src = typeof text === 'string' ? text : (text == null ? '' : JSON.stringify(text));
    const out = [];
    const seen = new Set();
    for (const p of SENSITIVE_PATTERNS) {
      if (opts.minSeverity && severityRank(p.severity) < severityRank(opts.minSeverity)) continue;
      p.re.lastIndex = 0;
      let m;
      while ((m = p.re.exec(src)) && out.length < 500) {
        const val = m[0];
        if (p.validate && !p.validate(val)) continue;
        const key = p.type + ':' + val;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ type: p.type, severity: p.severity, match: val.length > 120 ? val.slice(0, 120) + '…' : val, masked: maskValue(val), index: m.index });
      }
    }
    return out;
  }
  function maskSensitiveText(text) {
    let s = typeof text === 'string' ? text : (text == null ? '' : JSON.stringify(text, null, 2));
    for (const p of SENSITIVE_PATTERNS) {
      if (p.severity === 'info' || p.type === 'Phone') continue;
      s = s.replace(p.re, (m) => (p.validate && !p.validate(m)) ? m : maskValue(m));
    }
    return s;
  }
  function redactPII(text) {
    let s = typeof text === 'string' ? text : (text == null ? '' : JSON.stringify(text, null, 2));
    for (const p of SENSITIVE_PATTERNS) {
      if (p.severity === 'info') continue;
      s = s.replace(p.re, (m) => (p.validate && !p.validate(m)) ? m : `[REDACTED ${p.type.toUpperCase()}]`);
    }
    return s;
  }
  const SEV_RANK = { info: 0, low: 1, medium: 2, high: 3, critical: 4 };
  function severityRank(s) { return SEV_RANK[s] ?? 0; }

  function lowerKeys(obj) { const o = {}; for (const [k, v] of Object.entries(obj || {})) o[k.toLowerCase()] = v; return o; }
  function checkSecurityHeaders(responseHeaders, url) {
    const h = lowerKeys(responseHeaders);
    const findings = [];
    const isHtml = /text\/html/i.test(h['content-type'] || '');
    const https = /^https:/i.test(url || '');
    const add = (id, severity, title, detail, fix) => findings.push({ id, severity, title, detail, fix });
    if (https && !h['strict-transport-security']) add('hsts', 'medium', 'Missing Strict-Transport-Security', 'HTTPS responses should enforce HSTS so browsers never downgrade to HTTP.', 'Strict-Transport-Security: max-age=31536000; includeSubDomains');
    if (isHtml && !h['content-security-policy']) add('csp', 'high', 'Missing Content-Security-Policy', 'Without CSP the page is more exposed to XSS and data-injection attacks.', "Content-Security-Policy: default-src 'self'");
    if (isHtml && !h['x-frame-options'] && !/frame-ancestors/i.test(h['content-security-policy'] || '')) add('xfo', 'medium', 'Missing X-Frame-Options / frame-ancestors', 'The page can be framed by other sites (clickjacking).', 'X-Frame-Options: DENY');
    if (!h['x-content-type-options']) add('xcto', 'low', 'Missing X-Content-Type-Options', 'Browsers may MIME-sniff the response.', 'X-Content-Type-Options: nosniff');
    if (isHtml && !h['referrer-policy']) add('referrer', 'low', 'Missing Referrer-Policy', 'Full URLs may leak to third parties via the Referer header.', 'Referrer-Policy: strict-origin-when-cross-origin');
    if (isHtml && !h['permissions-policy']) add('permissions', 'info', 'Missing Permissions-Policy', 'Powerful browser features are not restricted.', 'Permissions-Policy: camera=(), microphone=(), geolocation=()');
    const acao = h['access-control-allow-origin'];
    if (acao === '*' && /true/i.test(h['access-control-allow-credentials'] || '')) add('cors-cred', 'critical', 'CORS wildcard with credentials', 'Access-Control-Allow-Origin: * combined with Allow-Credentials: true lets any site read authenticated responses.', 'Echo a specific trusted origin instead of *');
    else if (acao === '*' && !isHtml) add('cors-wild', 'low', 'CORS allows any origin', 'Access-Control-Allow-Origin: * means any website can read this API response.', 'Restrict to known origins');
    if (h.server && /\d/.test(h.server)) add('server-ver', 'low', 'Server header reveals version', `Server: ${h.server}`, 'Remove version details from the Server header');
    if (h['x-powered-by']) add('powered-by', 'low', 'X-Powered-By header present', `X-Powered-By: ${h['x-powered-by']} discloses the technology stack.`, 'Remove the X-Powered-By header');
    const setCookie = h['set-cookie'];
    if (setCookie) {
      const cookies = String(setCookie).split(/\n|, (?=[^;]+=)/);
      for (const c of cookies) {
        const name = c.split('=')[0].trim();
        if (https && !/;\s*secure/i.test(c)) add('cookie-secure', 'medium', `Cookie "${name}" missing Secure`, 'The cookie can be sent over plain HTTP.', 'Add the Secure attribute');
        if (!/;\s*httponly/i.test(c)) add('cookie-httponly', 'medium', `Cookie "${name}" missing HttpOnly`, 'JavaScript can read this cookie (XSS token theft).', 'Add the HttpOnly attribute');
        if (!/;\s*samesite/i.test(c)) add('cookie-samesite', 'low', `Cookie "${name}" missing SameSite`, 'Cross-site requests will carry the cookie (CSRF).', 'Add SameSite=Lax or Strict');
      }
    }
    if (h['cache-control'] && /public/i.test(h['cache-control']) && /authorization/i.test(Object.keys(responseHeaders || {}).join(','))) add('cache-auth', 'medium', 'Authenticated response is publicly cacheable', 'Cache-Control: public on an authorized response may leak data via shared caches.', 'Cache-Control: no-store');
    return findings;
  }

  function securityAudit(requests, pageOrigin) {
    const findings = [];
    const seenHeaderFindings = new Set();
    for (const r of requests || []) {
      if (!isApi(r)) continue;
      const host = (() => { try { return new URL(r.url).host; } catch (_) { return r.url; } })();
      if (/^http:\/\//i.test(r.url) && !/localhost|127\.0\.0\.1/.test(host)) findings.push({ severity: 'high', category: 'transport', title: 'Request sent over plain HTTP', detail: r.url, requestId: r.id, fix: 'Use HTTPS for all API traffic.' });
      try {
        const u = new URL(r.url);
        for (const [k, v] of u.searchParams) {
          if (/token|key|secret|password|auth|session|sig/i.test(k) && v.length > 6) findings.push({ severity: 'high', category: 'leak', title: `Credential "${k}" passed in URL query`, detail: `${k}=${maskValue(v)} on ${u.pathname}`, requestId: r.id, fix: 'Send secrets in the Authorization header or body; URLs end up in logs, history and Referer headers.' });
        }
      } catch (_) {}
      const reqH = lowerKeys(r.requestHeaders);
      if (reqH.authorization && /^basic /i.test(reqH.authorization) && /^http:/i.test(r.url)) findings.push({ severity: 'critical', category: 'auth', title: 'Basic auth credentials over HTTP', detail: r.url, requestId: r.id, fix: 'Use HTTPS, or a token-based scheme.' });
      if (reqH.authorization && /^bearer eyJ/i.test(reqH.authorization)) {
        const jwt = decodeJwtPayload(reqH.authorization.slice(7));
        if (jwt) {
          if (jwt.alg === 'none') findings.push({ severity: 'critical', category: 'auth', title: 'JWT uses alg=none', detail: r.url, requestId: r.id, fix: 'Reject unsigned tokens server-side.' });
          if (jwt.exp && jwt.exp * 1000 < Date.now()) findings.push({ severity: 'medium', category: 'auth', title: 'Expired JWT sent', detail: `exp ${new Date(jwt.exp * 1000).toISOString()} on ${r.url}`, requestId: r.id, fix: 'Refresh tokens before expiry.' });
          if (jwt.exp && jwt.iat && (jwt.exp - jwt.iat) > 60 * 60 * 24 * 30) findings.push({ severity: 'low', category: 'auth', title: 'Very long-lived JWT', detail: `${Math.round((jwt.exp - jwt.iat) / 86400)} days lifetime`, requestId: r.id, fix: 'Use short-lived access tokens with refresh tokens.' });
        }
      }
      for (const f of checkSecurityHeaders(r.responseHeaders, r.url)) {
        const key = host + ':' + f.id + ':' + f.title;
        if (seenHeaderFindings.has(key)) continue;
        seenHeaderFindings.add(key);
        findings.push({ severity: f.severity, category: 'headers', title: f.title, detail: `${host} — ${f.detail}`, requestId: r.id, fix: f.fix });
      }
      const bodyText = typeof r.responseBody === 'string' ? r.responseBody : (r.responseBody != null ? JSON.stringify(r.responseBody) : '');
      for (const s of detectSensitiveData(bodyText, { minSeverity: 'medium' }).slice(0, 10)) findings.push({ severity: s.severity, category: 'data', title: `${s.type} found in response body`, detail: `${s.masked} on ${safeName(r)}`, requestId: r.id, fix: 'Never return secrets or PII the client does not need.' });
      const reqBodyText = typeof r.requestBody === 'string' ? r.requestBody : (r.requestBody != null ? JSON.stringify(r.requestBody) : '');
      for (const s of detectSensitiveData(reqBodyText, { minSeverity: 'high' }).slice(0, 5)) { if (s.type !== 'Password Field') findings.push({ severity: s.severity === 'critical' ? 'high' : 'medium', category: 'data', title: `${s.type} sent in request body`, detail: `${s.masked} to ${safeName(r)}`, requestId: r.id, fix: 'Verify this secret should leave the browser.' }); }
      if (r.statusCode === 500 && /stack|exception|traceback|at [\w.$]+ \(/i.test(bodyText)) findings.push({ severity: 'medium', category: 'leak', title: 'Stack trace in 500 response', detail: safeName(r), requestId: r.id, fix: 'Return generic error messages in production.' });
      if (pageOrigin && reqH.cookie && (() => { try { return new URL(r.url).origin !== pageOrigin; } catch (_) { return false; } })()) findings.push({ severity: 'info', category: 'privacy', title: 'Cookies sent to third-party origin', detail: host, requestId: r.id, fix: 'Confirm the third party needs credentials.' });
    }
    const order = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
    findings.sort((a, b) => (order[a.severity] ?? 9) - (order[b.severity] ?? 9));
    const summary = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
    findings.forEach((f) => { summary[f.severity] = (summary[f.severity] || 0) + 1; });
    const score = Math.max(0, 100 - summary.critical * 25 - summary.high * 10 - summary.medium * 4 - summary.low * 1);
    return { findings, summary, score };
  }

  function decodeJwtPayload(token) {
    try {
      const parts = String(token).trim().split('.');
      if (parts.length < 2) return null;
      const dec = (s) => { let b = s.replace(/-/g, '+').replace(/_/g, '/'); while (b.length % 4) b += '='; return JSON.parse(base64Decode(b)); };
      const header = dec(parts[0]);
      const payload = dec(parts[1]);
      return { ...payload, alg: header.alg, typ: header.typ };
    } catch (_) { return null; }
  }

  /* ─────────────────────────── Diff ─────────────────────────── */
  function lineDiff(a, b, maxLines = 4000) {
    const A = String(a ?? '').split('\n').slice(0, maxLines);
    const B = String(b ?? '').split('\n').slice(0, maxLines);
    const n = A.length; const m = B.length;
    if (n * m > 4_000_000) {
      const out = [];
      const len = Math.max(n, m);
      for (let i = 0; i < len; i++) {
        if (A[i] === B[i]) out.push({ type: 'eq', text: A[i] });
        else { if (i < n) out.push({ type: 'del', text: A[i] }); if (i < m) out.push({ type: 'add', text: B[i] }); }
      }
      return out;
    }
    const dp = new Array(n + 1);
    for (let i = 0; i <= n; i++) { dp[i] = new Uint16Array(m + 1); }
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    const out = [];
    let i = 0; let j = 0;
    while (i < n && j < m) {
      if (A[i] === B[j]) { out.push({ type: 'eq', text: A[i] }); i++; j++; }
      else if (dp[i + 1][j] >= dp[i][j + 1]) { out.push({ type: 'del', text: A[i] }); i++; }
      else { out.push({ type: 'add', text: B[j] }); j++; }
    }
    while (i < n) out.push({ type: 'del', text: A[i++] });
    while (j < m) out.push({ type: 'add', text: B[j++] });
    return out;
  }
  function jsonDiff(a, b, path = '$', out = []) {
    if (JSON.stringify(a) === JSON.stringify(b)) return out;
    const ta = a === null ? 'null' : Array.isArray(a) ? 'array' : typeof a;
    const tb = b === null ? 'null' : Array.isArray(b) ? 'array' : typeof b;
    if (ta !== tb || (ta !== 'object' && ta !== 'array')) { out.push({ path, type: a === undefined ? 'added' : b === undefined ? 'removed' : 'changed', before: a, after: b }); return out; }
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of keys) jsonDiff(a[k], b[k], ta === 'array' ? `${path}[${k}]` : `${path}.${k}`, out);
    return out;
  }

  /* ─────────────────────────── Test runner helpers ─────────────────────────── */
  function evalAssertions(result, assertions) {
    const out = [];
    const body = (() => { if (typeof result.body === 'string') { try { return JSON.parse(result.body); } catch (_) { return result.body; } } return result.body; })();
    const headers = lowerKeys(result.headers);
    for (const a of assertions || []) {
      let passed = false; let actual;
      try {
        switch (a.type) {
          case 'status': actual = result.status; passed = Number(a.value) === result.status; break;
          case 'statusRange': actual = result.status; passed = result.status >= Number(a.min ?? 200) && result.status <= Number(a.max ?? 299); break;
          case 'timeBelow': actual = result.timeMs; passed = result.timeMs < Number(a.value); break;
          case 'bodyContains': actual = typeof result.body === 'string' ? result.body.slice(0, 80) : JSON.stringify(body).slice(0, 80); passed = (typeof result.body === 'string' ? result.body : JSON.stringify(body)).includes(String(a.value)); break;
          case 'headerExists': actual = headers[String(a.name).toLowerCase()]; passed = actual !== undefined; break;
          case 'headerEquals': actual = headers[String(a.name).toLowerCase()]; passed = String(actual) === String(a.value); break;
          case 'jsonPathExists': { const v = jsonPath(body, a.path); actual = v.length ? v[0] : undefined; passed = v.length > 0; break; }
          case 'jsonPathEquals': { const v = jsonPath(body, a.path); actual = v[0]; passed = v.length > 0 && String(v[0]) === String(a.value); break; }
          case 'jsonPathType': { const v = jsonPath(body, a.path); actual = v.length ? (Array.isArray(v[0]) ? 'array' : typeof v[0]) : 'undefined'; passed = actual === a.value; break; }
          case 'jsonPathCount': { const v = jsonPath(body, a.path); actual = Array.isArray(v[0]) ? v[0].length : v.length; passed = actual === Number(a.value); break; }
          case 'isJson': actual = typeof body; passed = body !== null && typeof body === 'object'; break;
          case 'schema': { const errs = validateSchema(body, a.schema || {}); actual = errs.length ? errs.map((e) => `${e.path}: ${e.message}`).join('; ') : 'valid'; passed = errs.length === 0; break; }
          default: actual = 'unknown assertion'; passed = false;
        }
      } catch (err) { actual = String(err?.message || err); passed = false; }
      out.push({ ...a, passed, actual: actual === undefined ? 'undefined' : (typeof actual === 'object' ? JSON.stringify(actual).slice(0, 200) : String(actual).slice(0, 200)) });
    }
    return out;
  }
  function describeAssertion(a) {
    switch (a.type) {
      case 'status': return `status == ${a.value}`;
      case 'statusRange': return `status in ${a.min ?? 200}-${a.max ?? 299}`;
      case 'timeBelow': return `time < ${a.value} ms`;
      case 'bodyContains': return `body contains "${a.value}"`;
      case 'headerExists': return `header ${a.name} exists`;
      case 'headerEquals': return `header ${a.name} == ${a.value}`;
      case 'jsonPathExists': return `${a.path} exists`;
      case 'jsonPathEquals': return `${a.path} == ${a.value}`;
      case 'jsonPathType': return `${a.path} is ${a.value}`;
      case 'jsonPathCount': return `count(${a.path}) == ${a.value}`;
      case 'isJson': return 'body is JSON';
      case 'schema': return 'body matches schema';
      default: return a.type;
    }
  }
  function extractVars(result, extracts) {
    const vars = {};
    const body = (() => { if (typeof result.body === 'string') { try { return JSON.parse(result.body); } catch (_) { return result.body; } } return result.body; })();
    const headers = lowerKeys(result.headers);
    for (const e of extracts || []) {
      if (!e.name) continue;
      let v;
      if (e.source === 'header') v = headers[String(e.path || '').toLowerCase()];
      else if (e.source === 'status') v = result.status;
      else if (e.source === 'regex') { try { const m = new RegExp(e.path).exec(typeof result.body === 'string' ? result.body : JSON.stringify(body)); v = m ? (m[1] ?? m[0]) : undefined; } catch (_) {} }
      else { const r = jsonPath(body, e.path || '$'); v = r[0]; }
      if (v !== undefined) vars[e.name] = typeof v === 'object' ? JSON.stringify(v) : String(v);
    }
    return vars;
  }
  function substituteVars(text, vars) {
    if (typeof text !== 'string') return text;
    return text.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (m, key) => {
      const k = key.trim();
      if (k === '$timestamp') return String(Date.now());
      if (k === '$isoTimestamp') return new Date().toISOString();
      if (k === '$randomInt') return String(Math.floor(Math.random() * 1000));
      if (k === '$guid' || k === '$uuid') return uuidv4();
      return vars && k in vars ? vars[k] : m;
    });
  }
  function findMissingVars(text, vars) {
    const missing = new Set();
    String(text || '').replace(/\{\{\s*([^}]+?)\s*\}\}/g, (m, key) => { const k = key.trim(); if (!k.startsWith('$') && !(vars && k in vars)) missing.add(k); return m; });
    return [...missing];
  }

  /* ─────────────────────────── Dependency graph ─────────────────────────── */
  function buildDependencyGraph(requests, pageOrigin) {
    const nodes = new Map();
    const edges = new Map();
    const addNode = (id, type, label) => { if (!nodes.has(id)) nodes.set(id, { id, type, label: label || id, count: 0, errors: 0, totalTime: 0 }); return nodes.get(id); };
    const addEdge = (from, to, r) => { const k = from + '→' + to; if (!edges.has(k)) edges.set(k, { from, to, count: 0, errors: 0, methods: new Set(), totalTime: 0 }); const e = edges.get(k); e.count++; if (isError(r)) e.errors++; e.methods.add(r.method); e.totalTime += r.responseTime || 0; };
    const page = addNode(pageOrigin || 'page', 'page', pageOrigin || 'Page');
    for (const r of requests || []) {
      if (!isApi(r)) continue;
      let origin; try { origin = new URL(r.url).origin; } catch (_) { continue; }
      const domainNode = addNode(origin, origin === pageOrigin ? 'same-origin' : 'third-party', origin.replace(/^https?:\/\//, ''));
      domainNode.count++; if (isError(r)) domainNode.errors++; domainNode.totalTime += r.responseTime || 0;
      const auth = !!lowerKeys(r.requestHeaders).authorization;
      if (auth) domainNode.auth = true;
      const file = r.initiator?.file ? r.initiator.file.split('?')[0].split('/').pop() : null;
      if (file) {
        const f = addNode('file:' + file, 'script', file);
        f.count++;
        addEdge(page.id, f.id, r);
        addEdge(f.id, domainNode.id, r);
      } else addEdge(page.id, domainNode.id, r);
    }
    return { nodes: [...nodes.values()], edges: [...edges.values()].map((e) => ({ ...e, methods: [...e.methods], avgTime: e.count ? Math.round(e.totalTime / e.count) : 0 })) };
  }

  /* ─────────────────────────── Developer utilities ─────────────────────────── */
  function base64Encode(str) {
    const bytes = new TextEncoder().encode(String(str));
    let bin = '';
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return (typeof btoa === 'function' ? btoa(bin) : Buffer.from(bin, 'binary').toString('base64'));
  }
  function base64Decode(b64) {
    const bin = typeof atob === 'function' ? atob(String(b64).replace(/\s/g, '')) : Buffer.from(String(b64), 'base64').toString('binary');
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }
  function uuidv4() {
    const c = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : null;
    if (c) return c;
    const b = new Uint8Array(16);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(b); else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }

  const CRON_NAMES = { month: ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], dow: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] };
  function cronField(expr, name, unitName) {
    if (expr === '*') return `every ${unitName}`;
    const parts = expr.split(',').map((p) => {
      const stepM = p.match(/^(\*|\d+-\d+|\d+)\/(\d+)$/);
      if (stepM) { const base = stepM[1] === '*' ? '' : ` from ${cronValue(stepM[1], name)}`; return `every ${stepM[2]} ${unitName}s${base}`; }
      const rangeM = p.match(/^(\d+)-(\d+)$/);
      if (rangeM) return `${cronValue(rangeM[1], name)} through ${cronValue(rangeM[2], name)}`;
      return cronValue(p, name);
    });
    return parts.join(', ');
  }
  function cronValue(v, name) {
    const n = parseInt(v, 10);
    if (name === 'month' && CRON_NAMES.month[n]) return CRON_NAMES.month[n];
    if (name === 'dow' && CRON_NAMES.dow[n] !== undefined) return CRON_NAMES.dow[n];
    if (name === 'month' || name === 'dow') { const idx = (name === 'month' ? CRON_NAMES.month : CRON_NAMES.dow).findIndex((x) => x.toLowerCase() === String(v).toLowerCase().slice(0, 3)); if (idx >= 0) return (name === 'month' ? CRON_NAMES.month : CRON_NAMES.dow)[idx]; }
    return v;
  }
  function cronExplain(expr) {
    const presets = { '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *', '@monthly': '0 0 1 * *', '@weekly': '0 0 * * 0', '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@hourly': '0 * * * *' };
    let e = String(expr || '').trim();
    if (presets[e]) e = presets[e];
    const f = e.split(/\s+/);
    if (f.length < 5 || f.length > 6) throw new Error('Expected 5 fields (min hour dom month dow) or 6 with seconds');
    const [sec, min, hour, dom, month, dow] = f.length === 6 ? f : [null, ...f];
    let s = '';
    if (/^\d+$/.test(min) && /^\d+$/.test(hour)) s = `At ${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    else { s = `At ${cronField(min, 'min', 'minute')}`; if (hour !== '*') s += `, ${hour.includes('/') || hour.includes('-') || hour.includes(',') ? cronField(hour, 'hour', 'hour') : 'past hour ' + hour}`; }
    if (sec && sec !== '0' && sec !== '*') s += ` (second ${cronField(sec, 'sec', 'second')})`;
    if (dom !== '*') s += `, on day-of-month ${cronField(dom, 'dom', 'day')}`;
    if (dow !== '*') s += `, on ${cronField(dow, 'dow', 'day-of-week')}`;
    if (month !== '*') s += `, in ${cronField(month, 'month', 'month')}`;
    return s + '.';
  }

  function formatSql(sql) {
    const KW = ['SELECT', 'FROM', 'WHERE', 'LEFT JOIN', 'RIGHT JOIN', 'INNER JOIN', 'OUTER JOIN', 'FULL JOIN', 'CROSS JOIN', 'JOIN', 'ON', 'GROUP BY', 'ORDER BY', 'HAVING', 'LIMIT', 'OFFSET', 'UNION ALL', 'UNION', 'INSERT INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE FROM', 'CREATE TABLE', 'ALTER TABLE', 'DROP TABLE', 'WITH', 'RETURNING'];
    let s = String(sql || '').replace(/\s+/g, ' ').trim();
    for (const k of KW) s = s.replace(new RegExp(`\\b${k.replace(' ', '\\s+')}\\b`, 'gi'), '\n' + k);
    s = s.replace(/\b(AND|OR)\b/gi, (m) => '\n  ' + m.toUpperCase());
    s = s.replace(/,\s*(?![^()]*\))/g, ',\n  ');
    s = s.replace(/\(\s*\nSELECT/g, '(\n  SELECT');
    return s.replace(/^\n/, '').split('\n').map((l) => l.replace(/\s+$/, '')).join('\n');
  }

  function parseColor(input) {
    const s = String(input || '').trim().toLowerCase();
    let m;
    if ((m = s.match(/^#?([0-9a-f]{3})$/))) return { r: parseInt(m[1][0] + m[1][0], 16), g: parseInt(m[1][1] + m[1][1], 16), b: parseInt(m[1][2] + m[1][2], 16), a: 1 };
    if ((m = s.match(/^#?([0-9a-f]{6})([0-9a-f]{2})?$/))) return { r: parseInt(m[1].slice(0, 2), 16), g: parseInt(m[1].slice(2, 4), 16), b: parseInt(m[1].slice(4, 6), 16), a: m[2] ? parseInt(m[2], 16) / 255 : 1 };
    if ((m = s.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+%?))?\s*\)$/))) return { r: +m[1], g: +m[2], b: +m[3], a: m[4] ? (m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4])) : 1 };
    if ((m = s.match(/^hsla?\(\s*([\d.]+)[\s,]+([\d.]+)%[\s,]+([\d.]+)%(?:[\s,/]+([\d.]+%?))?\s*\)$/))) { const { r, g, b } = hslToRgb(+m[1], +m[2], +m[3]); return { r, g, b, a: m[4] ? (m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4])) : 1 }; }
    return null;
  }
  function hslToRgb(h, s, l) {
    s /= 100; l /= 100;
    const k = (n) => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return { r: Math.round(255 * f(0)), g: Math.round(255 * f(8)), b: Math.round(255 * f(4)) };
  }
  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b); const min = Math.min(r, g, b);
    let h = 0; let s = 0; const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0); else if (max === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
      h *= 60;
    }
    return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
  }
  function colorConvert(input) {
    const c = parseColor(input);
    if (!c) return null;
    const hex = '#' + [c.r, c.g, c.b].map((v) => v.toString(16).padStart(2, '0')).join('');
    const hsl = rgbToHsl(c.r, c.g, c.b);
    const lum = [c.r, c.g, c.b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    const L = 0.2126 * lum[0] + 0.7152 * lum[1] + 0.0722 * lum[2];
    const contrastWhite = (1.05) / (L + 0.05);
    const contrastBlack = (L + 0.05) / 0.05;
    return { hex, hexa: hex + (c.a < 1 ? Math.round(c.a * 255).toString(16).padStart(2, '0') : ''), rgb: `rgb(${c.r}, ${c.g}, ${c.b})`, rgba: `rgba(${c.r}, ${c.g}, ${c.b}, ${+c.a.toFixed(2)})`, hsl: `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`, luminance: +L.toFixed(3), contrastOnWhite: +contrastWhite.toFixed(2), contrastOnBlack: +contrastBlack.toFixed(2), ...c };
  }

  const HTTP_STATUS = {
    100: ['Continue', 'The server received the request headers; the client should send the body.'], 101: ['Switching Protocols', 'Upgrading to WebSocket or another protocol.'], 103: ['Early Hints', 'Preload hints sent before the final response.'],
    200: ['OK', 'The request succeeded.'], 201: ['Created', 'A new resource was created.'], 202: ['Accepted', 'Accepted for processing, not completed yet.'], 204: ['No Content', 'Success with no response body.'], 206: ['Partial Content', 'Range request fulfilled.'],
    301: ['Moved Permanently', 'Resource moved; update links. Method may change to GET.'], 302: ['Found', 'Temporary redirect; method may change to GET.'], 303: ['See Other', 'Redirect with GET.'], 304: ['Not Modified', 'Cached copy is still valid.'], 307: ['Temporary Redirect', 'Redirect keeping the same method and body.'], 308: ['Permanent Redirect', 'Permanent redirect keeping method and body.'],
    400: ['Bad Request', 'Malformed syntax or invalid parameters.'], 401: ['Unauthorized', 'Authentication required or failed.'], 402: ['Payment Required', 'Reserved; used by some APIs for billing.'], 403: ['Forbidden', 'Authenticated but not allowed.'], 404: ['Not Found', 'Resource does not exist.'], 405: ['Method Not Allowed', 'Method not supported for this resource.'], 406: ['Not Acceptable', 'No representation matches Accept headers.'], 408: ['Request Timeout', 'Server timed out waiting for the request.'], 409: ['Conflict', 'Request conflicts with current state (e.g. duplicate).'], 410: ['Gone', 'Resource permanently removed.'], 412: ['Precondition Failed', 'If-Match / If-Unmodified-Since failed.'], 413: ['Payload Too Large', 'Body exceeds server limits.'], 415: ['Unsupported Media Type', 'Content-Type not supported.'], 422: ['Unprocessable Entity', 'Validation errors on a well-formed request.'], 425: ['Too Early', 'Replay risk; retry later.'], 429: ['Too Many Requests', 'Rate limit exceeded; check Retry-After.'],
    500: ['Internal Server Error', 'Unexpected server failure.'], 501: ['Not Implemented', 'Server does not support the functionality.'], 502: ['Bad Gateway', 'Upstream returned an invalid response.'], 503: ['Service Unavailable', 'Server overloaded or down for maintenance.'], 504: ['Gateway Timeout', 'Upstream did not respond in time.'], 507: ['Insufficient Storage', 'Server cannot store the representation.'],
  };
  function httpStatusRef(code) { const c = parseInt(code, 10); const e = HTTP_STATUS[c]; return e ? { code: c, text: e[0], description: e[1], cls: c < 200 ? 'informational' : c < 300 ? 'success' : c < 400 ? 'redirection' : c < 500 ? 'client error' : 'server error' } : null; }

  function timestampInfo(input) {
    const s = String(input || '').trim();
    let d;
    if (/^\d{10}$/.test(s)) d = new Date(parseInt(s, 10) * 1000);
    else if (/^\d{13}$/.test(s)) d = new Date(parseInt(s, 10));
    else if (/^\d{16}$/.test(s)) d = new Date(parseInt(s, 10) / 1000);
    else d = new Date(s);
    if (isNaN(d.getTime())) return null;
    return { iso: d.toISOString(), unixSeconds: Math.floor(d.getTime() / 1000), unixMillis: d.getTime(), utc: d.toUTCString(), local: d.toString(), relative: relativeTime(d), dayOfWeek: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getUTCDay()] };
  }
  function relativeTime(d) {
    const diff = Date.now() - d.getTime();
    const abs = Math.abs(diff);
    const units = [['year', 31536000000], ['month', 2592000000], ['day', 86400000], ['hour', 3600000], ['minute', 60000], ['second', 1000]];
    for (const [name, ms] of units) { if (abs >= ms) { const v = Math.round(abs / ms); return `${v} ${name}${v !== 1 ? 's' : ''} ${diff >= 0 ? 'ago' : 'from now'}`; } }
    return 'just now';
  }

  function markdownToHtml(md) {
    const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const blocks = [];
    let s = String(md || '').replace(/```(\w*)\n?([\s\S]*?)```/g, (m, lang, code) => { blocks.push(`<pre class="md-code"><code>${esc(code.replace(/\n$/, ''))}</code></pre>`); return `\u0000B${blocks.length - 1}\u0000`; });
    s = esc(s);
    const inline = (t) => t.replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>').replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    const lines = s.split('\n');
    const out = [];
    let list = null; let table = null;
    const closeList = () => { if (list) { out.push(`</${list}>`); list = null; } };
    const closeTable = () => { if (table) { out.push('</tbody></table>'); table = null; } };
    for (const raw of lines) {
      const line = raw.replace(/\s+$/, '');
      if (/^\u0000B\d+\u0000$/.test(line)) { closeList(); closeTable(); out.push(line); continue; }
      let m;
      if ((m = line.match(/^(#{1,4})\s+(.+)/))) { closeList(); closeTable(); out.push(`<h${m[1].length + 2} class="md-h">${inline(m[2])}</h${m[1].length + 2}>`); continue; }
      if (/^\s*\|.*\|\s*$/.test(line)) {
        const cells = line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
        if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue;
        if (!table) { closeList(); table = true; out.push('<table class="md-table"><thead><tr>' + cells.map((c) => `<th>${inline(c)}</th>`).join('') + '</tr></thead><tbody>'); }
        else out.push('<tr>' + cells.map((c) => `<td>${inline(c)}</td>`).join('') + '</tr>');
        continue;
      }
      closeTable();
      if ((m = line.match(/^\s*[-*+]\s+(.+)/))) { if (list !== 'ul') { closeList(); list = 'ul'; out.push('<ul>'); } out.push(`<li>${inline(m[1])}</li>`); continue; }
      if ((m = line.match(/^\s*\d+[.)]\s+(.+)/))) { if (list !== 'ol') { closeList(); list = 'ol'; out.push('<ol>'); } out.push(`<li>${inline(m[1])}</li>`); continue; }
      closeList();
      if ((m = line.match(/^&gt;\s?(.*)/))) { out.push(`<blockquote>${inline(m[1])}</blockquote>`); continue; }
      if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { out.push('<hr/>'); continue; }
      if (!line.trim()) continue;
      out.push(`<p>${inline(line)}</p>`);
    }
    closeList(); closeTable();
    return out.join('\n').replace(/\u0000B(\d+)\u0000/g, (m, i) => blocks[+i]);
  }

  function regexTest(pattern, flags, text) {
    let re;
    try { re = new RegExp(pattern, flags.includes('g') ? flags : flags + 'g'); } catch (err) { return { error: String(err.message || err), matches: [] }; }
    const matches = [];
    let m; let guard = 0;
    while ((m = re.exec(text)) && guard++ < 5000) {
      matches.push({ index: m.index, match: m[0], groups: m.slice(1), named: m.groups ? { ...m.groups } : null });
      if (m[0] === '') re.lastIndex++;
    }
    return { matches, count: matches.length };
  }

  function debugReport(requests, pageUrl) {
    const api = (requests || []).filter(isApi);
    const errors = api.filter(isError);
    const slow = api.filter((r) => (r.responseTime || 0) > 1000).sort((a, b) => (b.responseTime || 0) - (a.responseTime || 0));
    const jsErrors = (requests || []).filter((r) => r.type === 'error');
    const stats = percentiles(api.map((r) => r.responseTime));
    const sec = securityAudit(api, (() => { try { return new URL(pageUrl).origin; } catch (_) { return null; } })());
    let md = `# Debug Report\n\n- Page: ${pageUrl || '(unknown)'}\n- Generated: ${new Date().toISOString()}\n- Requests: ${api.length} · Errors: ${errors.length} · JS errors: ${jsErrors.length}\n- Latency P50/P95/P99: ${stats.p50 ?? '—'} / ${stats.p95 ?? '—'} / ${stats.p99 ?? '—'} ms\n- Security score: ${sec.score}/100 (${sec.summary.critical} critical, ${sec.summary.high} high)\n\n`;
    if (errors.length) { md += `## Failed requests\n\n| Method | URL | Status | Error |\n|---|---|---|---|\n`; errors.slice(0, 40).forEach((r) => { md += `| ${r.method} | ${r.url} | ${r.statusCode ?? 0} | ${(r.error || r.statusText || '').toString().slice(0, 80)} |\n`; }); md += '\n'; }
    if (slow.length) { md += `## Slow requests (> 1 s)\n\n| Time | Method | URL |\n|---|---|---|\n`; slow.slice(0, 25).forEach((r) => { md += `| ${Math.round(r.responseTime)} ms | ${r.method} | ${r.url} |\n`; }); md += '\n'; }
    if (jsErrors.length) { md += `## JavaScript errors\n\n`; jsErrors.slice(0, 20).forEach((r) => { md += `- **${r.error}** — ${r.detail?.source || r.url}:${r.detail?.line || ''}\n`; }); md += '\n'; }
    if (sec.findings.length) { md += `## Security findings\n\n`; sec.findings.slice(0, 30).forEach((f) => { md += `- [${f.severity.toUpperCase()}] ${f.title} — ${f.detail}\n  - Fix: ${f.fix}\n`; }); md += '\n'; }
    md += `## Remediation checklist\n\n`;
    if (errors.some((r) => r.statusCode === 401 || r.statusCode === 403)) md += `- Authentication/authorization failures detected: verify tokens, expiry and scopes.\n`;
    if (errors.some((r) => r.statusCode >= 500)) md += `- Server errors (5xx): check backend logs for the listed endpoints.\n`;
    if (errors.some((r) => r.statusCode === 0 || /cors|failed to fetch/i.test(r.error || ''))) md += `- Network/CORS failures: confirm Access-Control-Allow-* headers and connectivity.\n`;
    if (slow.length) md += `- Slow endpoints: add caching, pagination or indexes; consider request batching.\n`;
    if (sec.summary.critical || sec.summary.high) md += `- Address the critical/high security findings before release.\n`;
    if (!errors.length && !slow.length && !sec.summary.critical) md += `- No blocking issues detected in this capture.\n`;
    return md;
  }

  function sessionCompare(a, b) {
    const sa = endpointStats(a); const sb = endpointStats(b);
    const mapB = new Map(sb.map((s) => [s.key, s]));
    const rows = sa.map((s) => { const o = mapB.get(s.key); return { key: s.key, a: s, b: o || null, deltaP50: o && s.p50 != null && o.p50 != null ? o.p50 - s.p50 : null, deltaCount: o ? o.count - s.count : -s.count }; });
    for (const s of sb) if (!sa.some((x) => x.key === s.key)) rows.push({ key: s.key, a: null, b: s, deltaP50: null, deltaCount: s.count });
    return { rows, totals: { a: percentiles(a.filter(isApi).map((r) => r.responseTime)), b: percentiles(b.filter(isApi).map((r) => r.responseTime)), errorsA: a.filter(isError).length, errorsB: b.filter(isError).length } };
  }

  function jsonToYaml(val, indent = 0) {
    const pad = '  '.repeat(indent);
    if (val === null || val === undefined) return 'null';
    if (typeof val === 'boolean' || typeof val === 'number') return String(val);
    if (typeof val === 'string') {
      if (val === '' || /[:#\n\r\t"'{}[\],&*!|>?%@`]|^\s|\s$/.test(val) || /^(true|false|null|yes|no|on|off|\d+(\.\d+)?)$/i.test(val)) {
        return JSON.stringify(val);
      }
      return val;
    }
    if (Array.isArray(val)) {
      if (!val.length) return '[]';
      return val.map((item) => {
        if (item && typeof item === 'object' && (!Array.isArray(item) ? Object.keys(item).length : item.length)) {
          const inner = jsonToYaml(item, indent + 1);
          return `${pad}- ${inner.trimStart()}`;
        }
        return `${pad}- ${jsonToYaml(item, indent + 1)}`;
      }).join('\n');
    }
    const keys = Object.keys(val);
    if (!keys.length) return '{}';
    return keys.map((k) => {
      const v = val[k];
      const safeKey = /^[a-zA-Z0-9_.-]+$/.test(k) ? k : JSON.stringify(k);
      if (v && typeof v === 'object' && ((Array.isArray(v) && v.length) || (!Array.isArray(v) && Object.keys(v).length))) {
        return `${pad}${safeKey}:\n${jsonToYaml(v, indent + 1)}`;
      }
      return `${pad}${safeKey}: ${jsonToYaml(v, indent + 1)}`;
    }).join('\n');
  }

  function yamlScalar(s) {
    const t = s.trim();
    if (t === '' || t === 'null' || t === '~') return null;
    if (t === 'true') return true;
    if (t === 'false') return false;
    if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
    if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
      return t.startsWith('"') ? (() => { try { return JSON.parse(t); } catch (_) { return t.slice(1, -1); } })() : t.slice(1, -1).replace(/''/g, "'");
    }
    if (t === '[]') return [];
    if (t === '{}') return {};
    return t;
  }

  function yamlToJson(yamlText) {
    const rawLines = String(yamlText || '').replace(/\r\n/g, '\n').split('\n')
      .map((l) => l.replace(/\s+#.*$/, ''))
      .filter((l) => l.trim() !== '' && !/^\s*#/.test(l) && l.trim() !== '---');
    if (!rawLines.length) return {};
    const parseBlock = (startIdx, minIndent) => {
      const first = rawLines[startIdx];
      const firstTrim = first.trim();
      const isArr = firstTrim.startsWith('- ') || firstTrim === '-';
      const out = isArr ? [] : {};
      let i = startIdx;
      while (i < rawLines.length) {
        const line = rawLines[i];
        const indent = line.search(/\S/);
        if (indent < minIndent) break;
        const trimmed = line.trim();
        if (isArr) {
          if (!trimmed.startsWith('-')) break;
          const rest = trimmed.slice(1).trim();
          if (!rest) {
            if (i + 1 < rawLines.length && rawLines[i + 1].search(/\S/) > indent) {
              const [child, nextI] = parseBlock(i + 1, rawLines[i + 1].search(/\S/));
              out.push(child); i = nextI; continue;
            }
            out.push(null); i++; continue;
          }
          const colonIdx = rest.indexOf(':');
          if (colonIdx > 0 && (rest[colonIdx + 1] === ' ' || colonIdx === rest.length - 1)) {
            const k = rest.slice(0, colonIdx).trim().replace(/^["']|["']$/g, '');
            const vStr = rest.slice(colonIdx + 1).trim();
            const obj = {};
            if (vStr) obj[k] = yamlScalar(vStr);
            else if (i + 1 < rawLines.length && rawLines[i + 1].search(/\S/) > indent + 1) {
              const [child, nextI] = parseBlock(i + 1, rawLines[i + 1].search(/\S/));
              obj[k] = child; i = nextI;
              if (i < rawLines.length && rawLines[i].search(/\S/) >= indent + 2 && !rawLines[i].trim().startsWith('-')) {
                const [more, nextI2] = parseBlock(i, indent + 2);
                Object.assign(obj, more); i = nextI2;
              }
              out.push(obj); continue;
            } else obj[k] = null;
            i++;
            if (i < rawLines.length && rawLines[i].search(/\S/) >= indent + 2 && !rawLines[i].trim().startsWith('-')) {
              const [more, nextI2] = parseBlock(i, indent + 2);
              Object.assign(obj, more); i = nextI2;
            }
            out.push(obj); continue;
          }
          out.push(yamlScalar(rest)); i++;
        } else {
          if (trimmed.startsWith('-')) break;
          const colonIdx = trimmed.indexOf(':');
          if (colonIdx < 0) { i++; continue; }
          const k = trimmed.slice(0, colonIdx).trim().replace(/^["']|["']$/g, '');
          const vStr = trimmed.slice(colonIdx + 1).trim();
          if (vStr) { out[k] = yamlScalar(vStr); i++; }
          else if (i + 1 < rawLines.length && rawLines[i + 1].search(/\S/) > indent) {
            const [child, nextI] = parseBlock(i + 1, rawLines[i + 1].search(/\S/));
            out[k] = child; i = nextI;
          } else { out[k] = null; i++; }
        }
      }
      return [out, i];
    };
    return parseBlock(0, rawLines[0].search(/\S/))[0];
  }

  function csvToJson(csvText, delim = ',') {
    const lines = String(csvText || '').replace(/\r\n/g, '\n').split('\n').filter((l) => l.trim() !== '');
    if (!lines.length) return [];
    const parseRow = (line) => {
      const cells = []; let cur = ''; let q = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (q) {
          if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
          else if (ch === '"') q = false;
          else cur += ch;
        } else if (ch === '"') q = true;
        else if (ch === delim) { cells.push(cur); cur = ''; }
        else cur += ch;
      }
      cells.push(cur);
      return cells;
    };
    const headers = parseRow(lines[0]).map((h) => h.trim());
    return lines.slice(1).map((l) => {
      const vals = parseRow(l);
      const row = {};
      headers.forEach((h, i) => { row[h || `col_${i + 1}`] = vals[i] ?? ''; });
      return row;
    });
  }

  function formatXml(xml) {
    const s = String(xml || '').replace(/>\s*</g, '><').trim();
    if (!s) return '';
    const tokens = s.replace(/(>)(<)(\/*)/g, '$1\n$2$3').split('\n');
    let pad = 0;
    return tokens.map((tok) => {
      let indent = 0;
      if (/^<\/\w/.test(tok)) { if (pad > 0) pad--; }
      else if (/^<\w[^>]*[^/]>.*<\/\w[^>]*>$/.test(tok)) indent = 0;
      else if (/^<\w[^>]*[^/]>/.test(tok) && !/^<\?|^<!/.test(tok)) indent = 1;
      const line = '  '.repeat(pad) + tok;
      pad += indent;
      return line;
    }).join('\n');
  }

  function parseCidr(cidrStr, testIp = '') {
    const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/.exec(String(cidrStr || '').trim());
    if (!m) throw new Error('Expected IPv4 CIDR like 192.168.1.0/24');
    const oct = m.slice(1, 5).map(Number);
    const prefix = Number(m[5]);
    if (oct.some((o) => o > 255) || prefix < 0 || prefix > 32) throw new Error('Invalid IPv4 octet or prefix (0–32)');
    const ipInt = (((oct[0] << 24) | (oct[1] << 16) | (oct[2] << 8) | oct[3]) >>> 0);
    const maskInt = prefix === 0 ? 0 : ((0xffffffff << (32 - prefix)) >>> 0);
    const netInt = (ipInt & maskInt) >>> 0;
    const bcastInt = (netInt | (~maskInt >>> 0)) >>> 0;
    const toIp = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
    const total = Math.pow(2, 32 - prefix);
    const usable = prefix >= 31 ? (prefix === 32 ? 1 : 2) : Math.max(0, total - 2);
    const firstUsable = prefix >= 31 ? netInt : (netInt + 1) >>> 0;
    const lastUsable = prefix >= 31 ? bcastInt : (bcastInt - 1) >>> 0;
    let contains = null;
    if (testIp && testIp.trim()) {
      const tm = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(testIp.trim());
      if (tm && tm.slice(1, 5).every((x) => Number(x) <= 255)) {
        const tInt = (((+tm[1] << 24) | (+tm[2] << 16) | (+tm[3] << 8) | +tm[4]) >>> 0);
        contains = ((tInt & maskInt) >>> 0) === netInt;
      }
    }
    return {
      network: toIp(netInt), broadcast: toIp(bcastInt), netmask: toIp(maskInt),
      wildcard: toIp((~maskInt) >>> 0), firstUsable: toIp(firstUsable), lastUsable: toIp(lastUsable),
      totalAddresses: total, usableHosts: usable, prefix, contains,
    };
  }

  /* ─────────────────────────── HAR 1.2 Import / Export & Request Diff ─────────────────────────── */
  function importHar(harOrText) {
    const obj = typeof harOrText === 'string' ? JSON.parse(harOrText) : harOrText;
    const entries = obj?.log?.entries;
    if (!Array.isArray(entries)) return [];
    const headersToObj = (arr) => {
      const out = {};
      for (const h of (arr || [])) if (h && h.name) out[h.name] = h.value ?? '';
      return out;
    };
    return entries.map((e, idx) => {
      const req = e.request || {};
      const res = e.response || {};
      const reqBody = req.postData?.text ?? null;
      const resBody = res.content?.text ?? null;
      return {
        id: `har_${idx}_${Date.now().toString(36)}`,
        method: String(req.method || 'GET').toUpperCase(),
        url: req.url || '',
        requestHeaders: headersToObj(req.headers),
        requestBody: reqBody,
        statusCode: res.status || 0,
        statusText: res.statusText || '',
        responseHeaders: headersToObj(res.headers),
        responseBody: resBody,
        responseTime: typeof e.time === 'number' ? Math.round(e.time) : 0,
        timestamp: e.startedDateTime ? Date.parse(e.startedDateTime) || Date.now() : Date.now(),
        type: 'fetch',
      };
    });
  }

  function exportHar(requests, meta = {}) {
    const objToHeaders = (o) => Object.entries(o || {}).map(([name, value]) => ({ name, value: String(value ?? '') }));
    const entries = (requests || []).map((r) => {
      const reqBodyStr = r.requestBody == null ? '' : (typeof r.requestBody === 'string' ? r.requestBody : JSON.stringify(r.requestBody));
      const resBodyStr = r.responseBody == null ? '' : (typeof r.responseBody === 'string' ? r.responseBody : JSON.stringify(r.responseBody));
      const time = Number(r.responseTime) || 0;
      return {
        startedDateTime: new Date(r.timestamp || Date.now()).toISOString(),
        time,
        request: {
          method: String(r.method || 'GET').toUpperCase(),
          url: r.url || '',
          httpVersion: 'HTTP/1.1',
          headers: objToHeaders(r.requestHeaders),
          queryString: [],
          cookies: [],
          headersSize: -1,
          bodySize: reqBodyStr.length,
          ...(reqBodyStr ? { postData: { mimeType: 'application/json', text: reqBodyStr } } : {}),
        },
        response: {
          status: Number(r.statusCode) || 0,
          statusText: r.statusText || '',
          httpVersion: 'HTTP/1.1',
          headers: objToHeaders(r.responseHeaders),
          cookies: [],
          content: { size: resBodyStr.length, mimeType: 'application/json', text: resBodyStr },
          redirectURL: '',
          headersSize: -1,
          bodySize: resBodyStr.length,
        },
        cache: {},
        timings: { send: 0, wait: time, receive: 0 },
      };
    });
    return {
      log: {
        version: '1.2',
        creator: { name: meta.name || 'TDM Web Dev Extension', version: meta.version || 'TDM-WEB_DEV_EXT_V.1.3' },
        entries,
      },
    };
  }

  function compareRequests(reqA, reqB) {
    const statusA = Number(reqA?.statusCode) || 0;
    const statusB = Number(reqB?.statusCode) || 0;
    const timeA = Number(reqA?.responseTime) || 0;
    const timeB = Number(reqB?.responseTime) || 0;
    const bodyA = reqA?.responseBody;
    const bodyB = reqB?.responseBody;
    let bodyDiff = null;
    if (bodyA != null && bodyB != null && typeof bodyA === 'object' && typeof bodyB === 'object') {
      bodyDiff = { kind: 'json', changes: jsonDiff(bodyA, bodyB) };
    } else {
      const strA = bodyA == null ? '' : (typeof bodyA === 'string' ? bodyA : JSON.stringify(bodyA, null, 2));
      const strB = bodyB == null ? '' : (typeof bodyB === 'string' ? bodyB : JSON.stringify(bodyB, null, 2));
      bodyDiff = { kind: 'line', changes: lineDiff(strA, strB) };
    }
    const latencyDeltaMs = timeB - timeA;
    const latencyRegression = timeA > 0 && timeB > timeA * 1.5 && latencyDeltaMs > 50;
    const statusRegression = statusA > 0 && statusA < 400 && statusB >= 400;
    return {
      statusChanged: statusA !== statusB,
      statusA,
      statusB,
      latencyDeltaMs,
      latencyRegression,
      statusRegression,
      bodyDiff,
    };
  }

  function escHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function escAttr(s) { return escHtml(s); }

  return {
    escHtml, escAttr,
    percentiles, normalizeEndpoint, endpointStats, detectRegressions, bodySize, isApi, isError, fmtBytes,
    jsonPath, validateSchema, resolveRef, contractValidate, matchOpenApiPath,
    parseCurl, importPostman, importOpenApi, importInsomnia, importHar, exportHar, detectImportFormat, exampleFromSchema,
    toCsv, toMarkdown, toJUnit, toInsomnia, debugReport, sessionCompare, compareRequests,
    SENSITIVE_PATTERNS, detectSensitiveData, maskSensitiveText, redactPII, maskValue, checkSecurityHeaders, securityAudit, decodeJwtPayload, luhn, severityRank,
    lineDiff, jsonDiff,
    evalAssertions, describeAssertion, extractVars, substituteVars, findMissingVars,
    buildDependencyGraph,
    base64Encode, base64Decode, uuidv4, cronExplain, formatSql, colorConvert, parseColor, httpStatusRef, HTTP_STATUS, timestampInfo, markdownToHtml, regexTest,
    jsonToYaml, yamlToJson, csvToJson, formatXml, parseCidr,
  };
});
