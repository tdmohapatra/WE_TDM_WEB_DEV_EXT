(() => {
  // src/ws-tools.js
  (function() {
    "use strict";
    const T = window.TDM;
    const L = window.TDMLib;
    const WS = window.TDMWS;
    if (!T || !L || !WS) return;
    const { escHtml, escAttr, showToast } = T;
    const { table } = WS;
    const tb = { tool: "json", host: null, input: {}, flags: "g" };
    const TOOLS = [
      ["json", "{ }", "JSON format / validate"],
      ["jsonpath", "$.", "JSONPath playground"],
      ["jsondiff", "\u21C4", "JSON diff"],
      ["types", "TS", "JSON \u2192 TypeScript / Zod"],
      ["regex", ".*", "Regex tester"],
      ["base64", "64", "Base64 encode / decode"],
      ["url", "%", "URL encode / parse"],
      ["jwt", "\u{1F511}", "JWT decoder"],
      ["hash", "#", "Hash & HMAC"],
      ["uuid", "id", "UUID / random"],
      ["time", "\u23F1", "Timestamp converter"],
      ["cron", "\u23F0", "Cron explainer"],
      ["sql", "SQL", "SQL formatter"],
      ["status", "404", "HTTP status reference"],
      ["color", "\u{1F3A8}", "Color converter"],
      ["md", "M\u2193", "Markdown preview"],
      ["textdiff", "\xB1", "Text diff"],
      ["curl", "cURL", "cURL \u2192 code"],
      ["html", "&lt;", "HTML entities"],
      ["qs", "?=", "Query string \u2194 JSON"],
      ["mock", "\u{1F3B2}", "Mock data generator"],
      ["mime", "\u{1F4CE}", "MIME & headers reference"],
      ["yaml", "YML", "YAML \u2194 JSON"],
      ["csv", "CSV", "CSV \u2194 JSON + table"],
      ["jwtsign", "\u{1F50F}", "JWT builder & signer"],
      ["csp", "\u{1F6E1}\uFE0F", "CSP & CORS builder"],
      ["xml", "&lt;/&gt;", "XML format & XPath"],
      ["datauri", "\u{1F5BC}\uFE0F", "SVG / Image \u2192 Base64"],
      ["numbase", "0x", "Number base & bytes"],
      ["cidr", "\u{1F310}", "CIDR / IP subnet"]
    ];
    function tbRender(el) {
      tb.host = el;
      el.innerHTML = `<div class="ws"><div class="ws-head"><div><h1>Developer Toolbox</h1><p>Everyday utilities, all local. Output updates as you type.</p></div></div><div class="tool-grid">${TOOLS.map(([id, icon, name]) => `<div class="tool-card ${tb.tool === id ? "active" : ""}" data-tool="${id}"><span class="t-icon">${icon}</span>${name}</div>`).join("")}</div><div id="tbBody"></div></div>`;
      el.querySelectorAll("[data-tool]").forEach((c) => c.onclick = () => {
        tb.tool = c.dataset.tool;
        tbRender(el);
      });
      const body = el.querySelector("#tbBody");
      (TOOL_RENDER[tb.tool] || TOOL_RENDER.json)(body);
      body.querySelector("textarea, input")?.focus();
    }
    const mem = (k) => tb.input[tb.tool + ":" + k] ?? "";
    const remember = (k, v) => {
      tb.input[tb.tool + ":" + k] = v;
    };
    function io(body, { inLabel = "Input", outLabel = "Output", rows = 10, extra = "", inKey = "in" } = {}) {
      body.innerHTML = `<div class="ws-card"><div class="ws-inline" id="tbExtra" style="margin-bottom:8px">${extra}</div><div class="two-col"><div class="field-row ws-form"><label>${escHtml(inLabel)}</label><textarea class="field-textarea mono" id="tbIn" rows="${rows}">${escHtml(mem(inKey))}</textarea></div><div class="field-row ws-form"><label>${escHtml(outLabel)} <button class="btn" id="tbCopy" style="float:right;height:20px">Copy</button> <button class="btn" id="tbSwap" style="float:right;height:20px;margin-right:4px" title="Use output as input">\u21C4</button></label><div class="ws-pre" id="tbOut" style="min-height:${rows * 18}px"></div></div></div></div>`;
      const inp = body.querySelector("#tbIn");
      const out = body.querySelector("#tbOut");
      body.querySelector("#tbCopy").onclick = () => navigator.clipboard.writeText(out.textContent).then(() => showToast("Copied")).catch(() => {
      });
      body.querySelector("#tbSwap").onclick = () => {
        inp.value = out.textContent;
        inp.dispatchEvent(new Event("input"));
      };
      return { inp, out, extra: body.querySelector("#tbExtra"), setOut: (txt, isHtml) => {
        if (isHtml) out.innerHTML = txt;
        else out.textContent = txt;
      }, err: (e) => {
        out.innerHTML = `<span class="fail">${escHtml(String(e?.message || e))}</span>`;
      } };
    }
    const bind = (inp, fn, key = "in") => {
      const run = () => {
        remember(key, inp.value);
        try {
          fn(inp.value);
        } catch (e) {
          fn.onError?.(e);
        }
      };
      inp.addEventListener("input", run);
      run();
    };
    const TOOL_RENDER = {
      json(body) {
        const x = io(body, { inLabel: "JSON", extra: `<button class="btn" data-m="pretty">Pretty</button><button class="btn" data-m="minify">Minify</button><button class="btn" data-m="sort">Sort keys</button><button class="btn" data-m="escape">Escape as string</button><button class="btn" data-m="unescape">Unescape</button><span class="ws-note" id="tbInfo"></span>` });
        let mode = "pretty";
        const sortKeys = (v) => Array.isArray(v) ? v.map(sortKeys) : v && typeof v === "object" ? Object.keys(v).sort().reduce((o, k) => {
          o[k] = sortKeys(v[k]);
          return o;
        }, {}) : v;
        const run = (v) => {
          if (!v.trim()) return x.setOut("");
          if (mode === "escape") return x.setOut(JSON.stringify(v));
          if (mode === "unescape") {
            try {
              return x.setOut(JSON.parse(v));
            } catch (e) {
              return x.err(e);
            }
          }
          try {
            const j = JSON.parse(v);
            body.querySelector("#tbInfo").textContent = `valid \xB7 ${v.length.toLocaleString()} chars \xB7 ${Array.isArray(j) ? j.length + " items" : typeof j === "object" && j ? Object.keys(j).length + " keys" : typeof j}`;
            x.setOut(mode === "minify" ? JSON.stringify(j) : JSON.stringify(mode === "sort" ? sortKeys(j) : j, null, 2));
          } catch (e) {
            const m = /position (\d+)/.exec(e.message);
            body.querySelector("#tbInfo").textContent = "";
            x.err(e.message + (m ? ` \u2014 near: \u2026${v.slice(Math.max(0, +m[1] - 20), +m[1] + 20)}\u2026` : ""));
          }
        };
        x.extra.querySelectorAll("[data-m]").forEach((b) => b.onclick = () => {
          mode = b.dataset.m;
          run(x.inp.value);
        });
        bind(x.inp, run);
      },
      jsonpath(body) {
        const x = io(body, { inLabel: "JSON document", outLabel: "Result", extra: `<input class="field-input mono" id="tbPath" placeholder="$.store.book[*].author" value="${escAttr(mem("path") || "$")}" style="flex:1"/><span class="ws-note">supports . [] [*] [a,b] [0:2] ..key</span>` });
        const run = () => {
          remember("path", body.querySelector("#tbPath").value);
          try {
            const j = JSON.parse(x.inp.value || "null");
            const r = L.jsonPath(j, body.querySelector("#tbPath").value);
            x.setOut(`${r.length} result(s)
` + JSON.stringify(r, null, 2));
          } catch (e) {
            x.err(e);
          }
        };
        body.querySelector("#tbPath").addEventListener("input", run);
        bind(x.inp, run);
      },
      jsondiff(body) {
        body.innerHTML = `<div class="ws-card"><div class="two-col"><div class="ws-form field-row"><label>A</label><textarea class="field-textarea mono" id="dA" rows="10">${escHtml(mem("a"))}</textarea></div><div class="ws-form field-row"><label>B</label><textarea class="field-textarea mono" id="dB" rows="10">${escHtml(mem("b"))}</textarea></div></div><div class="ws-pre" id="dOut"></div></div>`;
        const run = () => {
          remember("a", body.querySelector("#dA").value);
          remember("b", body.querySelector("#dB").value);
          try {
            const a = JSON.parse(body.querySelector("#dA").value || "null");
            const b = JSON.parse(body.querySelector("#dB").value || "null");
            const d = L.jsonDiff(a, b);
            body.querySelector("#dOut").innerHTML = d.length ? d.map((c) => `<div class="diff-line ${c.type === "added" ? "added" : c.type === "removed" ? "removed" : "changed"}"><code>${escHtml(c.path)}</code> ${c.type} ${c.before !== void 0 ? `<span class="diff-before">${escHtml(JSON.stringify(c.before))}</span>` : ""} ${c.after !== void 0 ? `<span class="diff-after">${escHtml(JSON.stringify(c.after))}</span>` : ""}</div>`).join("") : '<span class="pass">Identical</span>';
          } catch (e) {
            body.querySelector("#dOut").innerHTML = `<span class="fail">${escHtml(e.message)}</span>`;
          }
        };
        body.querySelectorAll("textarea").forEach((t) => t.addEventListener("input", run));
        run();
      },
      types(body) {
        const x = io(body, { inLabel: "Sample JSON", outLabel: "Generated", extra: `<select class="filter" id="tbKind"><option value="ts">TypeScript interfaces</option><option value="zod">Zod schema</option></select><input class="field-input" id="tbName" value="${escAttr(mem("name") || "Root")}" style="width:120px"/>` });
        const run = () => {
          try {
            const j = JSON.parse(x.inp.value || "null");
            const name = body.querySelector("#tbName").value || "Root";
            remember("name", name);
            x.setOut(body.querySelector("#tbKind").value === "ts" ? T.generateTypeScript(j, name) : T.generateZodSchema(j, name + "Schema"));
          } catch (e) {
            x.err(e);
          }
        };
        body.querySelector("#tbKind").onchange = run;
        body.querySelector("#tbName").oninput = run;
        bind(x.inp, run);
      },
      regex(body) {
        const x = io(body, { inLabel: "Test text", outLabel: "Matches", extra: `<span class="mono">/</span><input class="field-input mono" id="tbRe" placeholder="(\\w+)@(\\w+)\\.com" value="${escAttr(mem("re"))}" style="flex:1"/><span class="mono">/</span><input class="field-input mono" id="tbFlags" value="${escAttr(mem("flags") || "g")}" style="width:50px"/><span class="ws-note" id="tbReInfo"></span>` });
        const run = () => {
          const re = body.querySelector("#tbRe").value;
          const fl = body.querySelector("#tbFlags").value;
          remember("re", re);
          remember("flags", fl);
          if (!re) return x.setOut("");
          const r = L.regexTest(re, fl, x.inp.value);
          if (r.error) return x.err(r.error);
          body.querySelector("#tbReInfo").textContent = `${r.count} match${r.count === 1 ? "" : "es"}`;
          let hl = "";
          let last = 0;
          const txt = x.inp.value;
          for (const m of r.matches.slice(0, 500)) {
            hl += escHtml(txt.slice(last, m.index)) + `<mark class="find-hit">${escHtml(m.match)}</mark>`;
            last = m.index + m.match.length;
          }
          hl += escHtml(txt.slice(last));
          x.setOut(`<div style="margin-bottom:8px">${hl}</div>` + r.matches.slice(0, 200).map((m, i) => `<div><span class="ws-note">#${i + 1} @${m.index}</span> ${escHtml(m.match)}${m.groups.length ? ` <span class="ws-note">groups: ${escHtml(JSON.stringify(m.groups))}</span>` : ""}${m.named ? ` <span class="ws-note">named: ${escHtml(JSON.stringify(m.named))}</span>` : ""}</div>`).join(""), true);
        };
        body.querySelector("#tbRe").oninput = run;
        body.querySelector("#tbFlags").oninput = run;
        bind(x.inp, run);
      },
      base64(body) {
        const x = io(body, { extra: `<button class="btn" data-m="enc">Encode</button><button class="btn" data-m="dec">Decode</button><label style="font-size:11px"><input type="checkbox" id="tbUrlSafe"/> URL-safe</label>` });
        let mode = "enc";
        const run = (v) => {
          try {
            if (mode === "enc") {
              let o = L.base64Encode(v);
              if (body.querySelector("#tbUrlSafe").checked) o = o.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
              x.setOut(o);
            } else x.setOut(L.base64Decode(v.replace(/-/g, "+").replace(/_/g, "/")));
          } catch (_e) {
            x.err("Invalid base64");
          }
        };
        x.extra.querySelectorAll("[data-m]").forEach((b) => b.onclick = () => {
          mode = b.dataset.m;
          run(x.inp.value);
        });
        body.querySelector("#tbUrlSafe").onchange = () => run(x.inp.value);
        bind(x.inp, run);
      },
      url(body) {
        const x = io(body, { inLabel: "URL or text", extra: `<button class="btn" data-m="parse">Parse URL</button><button class="btn" data-m="enc">encodeURIComponent</button><button class="btn" data-m="dec">decodeURIComponent</button>` });
        let mode = "parse";
        const run = (v) => {
          try {
            if (mode === "enc") return x.setOut(encodeURIComponent(v));
            if (mode === "dec") return x.setOut(decodeURIComponent(v.replace(/\+/g, " ")));
            const u = new URL(v.trim());
            x.setOut(JSON.stringify({ protocol: u.protocol, host: u.host, hostname: u.hostname, port: u.port, pathname: u.pathname, search: u.search, hash: u.hash, origin: u.origin, username: u.username, password: u.password ? "\u2022\u2022\u2022\u2022" : "", query: Object.fromEntries(u.searchParams), pathSegments: u.pathname.split("/").filter(Boolean) }, null, 2));
          } catch (e) {
            x.err(e);
          }
        };
        x.extra.querySelectorAll("[data-m]").forEach((b) => b.onclick = () => {
          mode = b.dataset.m;
          run(x.inp.value);
        });
        bind(x.inp, run);
      },
      jwt(body) {
        const x = io(body, { inLabel: "JWT", outLabel: "Decoded", rows: 6 });
        bind(x.inp, (v) => {
          const d = T.decodeJwt(v.trim());
          if (!d) return x.setOut(v.trim() ? "Not a valid JWT" : "");
          const p = d.payload;
          const notes = [];
          if (p.exp) notes.push(`exp ${new Date(p.exp * 1e3).toLocaleString()} (${p.exp * 1e3 < Date.now() ? "EXPIRED" : "valid"})`);
          if (p.iat) notes.push(`iat ${new Date(p.iat * 1e3).toLocaleString()}`);
          if (p.nbf) notes.push(`nbf ${new Date(p.nbf * 1e3).toLocaleString()}`);
          x.setOut(`// header
${JSON.stringify(d.header, null, 2)}

// payload
${JSON.stringify(p, null, 2)}

// ${notes.join(" \xB7 ") || "no time claims"}
// signature is NOT verified here`);
        });
      },
      uuid(body) {
        body.innerHTML = `<div class="ws-card"><div class="ws-inline" style="margin-bottom:8px"><button class="btn accent" id="gen">Generate</button><input type="number" class="field-input" id="n" value="5" min="1" max="500" style="width:70px"/><select class="filter" id="kind"><option value="uuid">UUID v4</option><option value="hex">Random hex (32)</option><option value="b64">Random base64 (32 bytes)</option><option value="pw">Password (20 chars)</option><option value="nano">Nano ID (21)</option></select></div><div class="ws-pre" id="out"></div></div>`;
        const gen = () => {
          const n = Math.min(500, parseInt(body.querySelector("#n").value, 10) || 1);
          const k = body.querySelector("#kind").value;
          const rnd = (len) => {
            const b = new Uint8Array(len);
            crypto.getRandomValues(b);
            return b;
          };
          const lines = [];
          for (let i = 0; i < n; i++) {
            if (k === "uuid") lines.push(L.uuidv4());
            else if (k === "hex") lines.push([...rnd(16)].map((v) => v.toString(16).padStart(2, "0")).join(""));
            else if (k === "b64") lines.push(btoa(String.fromCharCode(...rnd(32))));
            else if (k === "pw") {
              const cs = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%^&*";
              lines.push([...rnd(20)].map((v) => cs[v % cs.length]).join(""));
            } else {
              const cs = "ModuleSymbhasOwnPr-0123456789ABCDEFGHNRVfgctiUvz_KqYTJkLxpZXIjQW";
              lines.push([...rnd(21)].map((v) => cs[v & 63]).join(""));
            }
          }
          body.querySelector("#out").textContent = lines.join("\n");
        };
        body.querySelector("#gen").onclick = gen;
        gen();
      },
      time(body) {
        const x = io(body, { inLabel: "Timestamp / date (unix s, ms, ISO, natural)", outLabel: "Conversions", rows: 3, extra: `<button class="btn" id="now">Now</button>` });
        body.querySelector("#now").onclick = () => {
          x.inp.value = String(Date.now());
          x.inp.dispatchEvent(new Event("input"));
        };
        bind(x.inp, (v) => {
          const t = L.timestampInfo(v);
          x.setOut(t ? Object.entries(t).map(([k, val]) => `${k.padEnd(12)} ${val}`).join("\n") : v.trim() ? "Unrecognised date" : "");
        });
      },
      cron(body) {
        const x = io(body, { inLabel: "Cron expression", outLabel: "Meaning", rows: 2, extra: `<span class="ws-note">min hour day-of-month month day-of-week \xB7 presets @daily @hourly\u2026</span>` });
        bind(x.inp, (v) => {
          if (!v.trim()) return x.setOut("");
          try {
            x.setOut(L.cronExplain(v));
          } catch (e) {
            x.err(e);
          }
        });
      },
      sql(body) {
        const x = io(body, { inLabel: "SQL", outLabel: "Formatted" });
        bind(x.inp, (v) => x.setOut(L.formatSql(v)));
      },
      status(body) {
        body.innerHTML = `<div class="ws-card"><input class="field-input" id="q" placeholder="Filter by code or text\u2026" value="${escAttr(mem("q"))}" style="margin-bottom:8px;width:260px"/><div id="out"></div></div>`;
        const run = () => {
          const q = body.querySelector("#q").value.toLowerCase();
          remember("q", q);
          const rows = Object.entries(L.HTTP_STATUS).filter(([c, [t, d]]) => !q || c.includes(q) || t.toLowerCase().includes(q) || d.toLowerCase().includes(q));
          body.querySelector("#out").innerHTML = table([{ label: "Code" }, { label: "Text" }, { label: "Meaning" }, { label: "Class" }], rows.map(([c, [t, d]]) => ({ cells: [`<span class="status-badge s${c[0]}">${c}</span>`, escHtml(t), escHtml(d), L.httpStatusRef(c).cls] })));
        };
        body.querySelector("#q").oninput = run;
        run();
      },
      color(body) {
        const x = io(body, { inLabel: "Color (#hex, rgb(), hsl())", outLabel: "Conversions", rows: 2, extra: `<input type="color" id="pick" style="height:26px"/><div id="swatch" style="width:60px;height:26px;border-radius:4px;border:1px solid var(--border)"></div>` });
        body.querySelector("#pick").oninput = (e) => {
          x.inp.value = e.target.value;
          x.inp.dispatchEvent(new Event("input"));
        };
        bind(x.inp, (v) => {
          const c = L.colorConvert(v);
          if (!c) return x.setOut(v.trim() ? "Unrecognised color" : "");
          body.querySelector("#swatch").style.background = c.rgba;
          x.setOut(`hex   ${c.hex}
hexa  ${c.hexa}
rgb   ${c.rgb}
rgba  ${c.rgba}
hsl   ${c.hsl}
luminance ${c.luminance}
contrast on white ${c.contrastOnWhite}:1 ${c.contrastOnWhite >= 4.5 ? "(AA \u2713)" : "(AA \u2717)"}
contrast on black ${c.contrastOnBlack}:1 ${c.contrastOnBlack >= 4.5 ? "(AA \u2713)" : "(AA \u2717)"}`);
        });
      },
      md(body) {
        const x = io(body, { inLabel: "Markdown", outLabel: "Preview" });
        bind(x.inp, (v) => x.setOut(L.markdownToHtml(v), true));
      },
      textdiff(body) {
        body.innerHTML = `<div class="ws-card"><div class="two-col"><div class="ws-form field-row"><label>Original</label><textarea class="field-textarea mono" id="dA" rows="10">${escHtml(mem("a"))}</textarea></div><div class="ws-form field-row"><label>Changed</label><textarea class="field-textarea mono" id="dB" rows="10">${escHtml(mem("b"))}</textarea></div></div><div class="ws-pre diff-block" id="dOut"></div></div>`;
        const run = () => {
          remember("a", body.querySelector("#dA").value);
          remember("b", body.querySelector("#dB").value);
          const d = L.lineDiff(body.querySelector("#dA").value, body.querySelector("#dB").value);
          const ch = d.filter((l) => l.type !== "eq").length;
          body.querySelector("#dOut").innerHTML = `<div class="ws-note">${ch} changed line${ch === 1 ? "" : "s"}</div>` + d.map((l) => `<div class="diff-line ${l.type === "add" ? "added" : l.type === "del" ? "removed" : "equal"}">${l.type === "add" ? "+ " : l.type === "del" ? "\u2212 " : "  "}${escHtml(l.text)}</div>`).join("");
        };
        body.querySelectorAll("textarea").forEach((t) => t.addEventListener("input", run));
        run();
      },
      curl(body) {
        const x = io(body, { inLabel: "cURL command", outLabel: "Code", extra: `<select class="filter" id="lang"><option value="fetch">fetch</option><option value="python">Python requests</option><option value="httpx">Python httpx</option><option value="node">Node axios</option><option value="go">Go</option><option value="rust">Rust</option><option value="ts">TypeScript</option><option value="php">PHP</option><option value="powershell">PowerShell</option><option value="json">Parsed JSON</option></select>` });
        const run = () => {
          try {
            if (!x.inp.value.trim()) return x.setOut("");
            const c = L.parseCurl(x.inp.value);
            const r = { method: c.method, url: c.url, requestHeaders: c.headers, requestBody: c.body };
            const l = body.querySelector("#lang").value;
            const f = { fetch: T.buildFetch, python: T.buildPythonCode, httpx: T.buildHttpxCode, node: T.buildNodeCode, go: T.buildGoCode, rust: T.buildRustCode, ts: T.buildTypeScript, php: T.buildPhp, powershell: T.buildPowerShellCode }[l];
            x.setOut(f ? f(r) : JSON.stringify(c, null, 2));
          } catch (e) {
            x.err(e);
          }
        };
        body.querySelector("#lang").onchange = run;
        bind(x.inp, run);
      },
      html(body) {
        const x = io(body, { extra: `<button class="btn" data-m="enc">Encode entities</button><button class="btn" data-m="dec">Decode entities</button><button class="btn" data-m="strip">Strip tags</button>` });
        let mode = "enc";
        const run = (v) => {
          if (mode === "enc") x.setOut(escHtml(v));
          else if (mode === "dec") {
            const t = document.createElement("textarea");
            t.innerHTML = v;
            x.setOut(t.value);
          } else {
            const d = document.createElement("div");
            d.innerHTML = v;
            x.setOut(d.textContent || "");
          }
        };
        x.extra.querySelectorAll("[data-m]").forEach((b) => b.onclick = () => {
          mode = b.dataset.m;
          run(x.inp.value);
        });
        bind(x.inp, run);
      },
      qs(body) {
        const x = io(body, { inLabel: "Query string or JSON", extra: `<button class="btn" data-m="toJson">Query \u2192 JSON</button><button class="btn" data-m="toQs">JSON \u2192 Query</button>` });
        let mode = "toJson";
        const run = (v) => {
          try {
            if (mode === "toJson") {
              const s = v.trim().replace(/^[^?]*\?/, "");
              const p = new URLSearchParams(s);
              const o = {};
              for (const [k, val] of p) {
                if (k in o) o[k] = [].concat(o[k], val);
                else o[k] = val;
              }
              x.setOut(JSON.stringify(o, null, 2));
            } else {
              const j = JSON.parse(v);
              const p = new URLSearchParams();
              for (const [k, val] of Object.entries(j)) [].concat(val).forEach((item) => p.append(k, typeof item === "object" ? JSON.stringify(item) : String(item)));
              x.setOut(p.toString());
            }
          } catch (e) {
            x.err(e);
          }
        };
        x.extra.querySelectorAll("[data-m]").forEach((b) => b.onclick = () => {
          mode = b.dataset.m;
          run(x.inp.value);
        });
        bind(x.inp, run);
      },
      mock(body) {
        body.innerHTML = `<div class="ws-card"><div class="ws-inline" style="margin-bottom:8px"><input type="number" class="field-input" id="n" value="5" min="1" max="200" style="width:70px"/><input class="field-input mono" id="tpl" value="${escAttr(mem("tpl") || '{"id":"{{uuid}}","name":"{{name}}","email":"{{email}}","age":"{{int:18:80}}","city":"{{city}}","active":"{{bool}}","joined":"{{date}}","score":"{{float:0:100}}"}')}" style="flex:1"/><button class="btn accent" id="gen">Generate</button></div><div class="ws-note" style="margin-bottom:6px">Placeholders: {{uuid}} {{name}} {{first}} {{last}} {{email}} {{city}} {{country}} {{phone}} {{bool}} {{date}} {{int:min:max}} {{float:min:max}} {{word}} {{sentence}} {{url}} {{ip}} {{color}} {{index}}</div><div class="ws-pre" id="out"></div></div>`;
        const F = ["Ava", "Liam", "Noah", "Mia", "Zoe", "Ethan", "Aria", "Kai", "Priya", "Omar", "Lena", "Ravi", "Sofia", "Yuki", "Mateo"];
        const Ls = ["Smith", "Patel", "Garcia", "Kim", "Nguyen", "Okafor", "Rossi", "Meyer", "Silva", "Chen", "Dubois", "Khan"];
        const C = ["Berlin", "Austin", "Mumbai", "Lagos", "Tokyo", "Lima", "Oslo", "Seoul", "Toronto", "Dublin"];
        const CO = ["Germany", "USA", "India", "Nigeria", "Japan", "Peru", "Norway", "Korea", "Canada", "Ireland"];
        const W = ["alpha", "delta", "lorem", "vector", "quartz", "nimbus", "pixel", "orbit", "signal", "ember"];
        const pick = (a) => a[Math.floor(Math.random() * a.length)];
        const gen = () => {
          const n = Math.min(200, parseInt(body.querySelector("#n").value, 10) || 1);
          const tpl = body.querySelector("#tpl").value;
          remember("tpl", tpl);
          const rows = [];
          for (let i = 0; i < n; i++) {
            const first = pick(F);
            const last = pick(Ls);
            const s = tpl.replace(/"?\{\{(\w+)(?::(-?[\d.]+):(-?[\d.]+))?\}\}"?/g, (m, k, a, b) => {
              const quoted = m.startsWith('"');
              const wrap = (v, raw) => quoted && !raw ? JSON.stringify(String(v)) : String(v);
              switch (k) {
                case "uuid":
                  return wrap(L.uuidv4());
                case "name":
                  return wrap(first + " " + last);
                case "first":
                  return wrap(first);
                case "last":
                  return wrap(last);
                case "email":
                  return wrap(`${first}.${last}@example.com`.toLowerCase());
                case "city":
                  return wrap(pick(C));
                case "country":
                  return wrap(pick(CO));
                case "phone":
                  return wrap("+1-555-" + String(1e3 + Math.floor(Math.random() * 9e3)));
                case "bool":
                  return wrap(Math.random() < 0.5, true);
                case "date":
                  return wrap(new Date(Date.now() - Math.random() * 3e10).toISOString().slice(0, 10));
                case "int":
                  return wrap(Math.floor(+a + Math.random() * (+b - +a + 1)), true);
                case "float":
                  return wrap((+a + Math.random() * (+b - +a)).toFixed(2), true);
                case "word":
                  return wrap(pick(W));
                case "sentence":
                  return wrap(Array.from({ length: 6 }, () => pick(W)).join(" ") + ".");
                case "url":
                  return wrap("https://" + pick(W) + ".example.com/" + pick(W));
                case "ip":
                  return wrap(Array.from({ length: 4 }, () => Math.floor(Math.random() * 255)).join("."));
                case "color":
                  return wrap("#" + Math.floor(Math.random() * 16777215).toString(16).padStart(6, "0"));
                case "index":
                  return wrap(i + 1, true);
                default:
                  return m;
              }
            });
            try {
              rows.push(JSON.parse(s));
            } catch (_) {
              rows.push(s);
            }
          }
          body.querySelector("#out").textContent = JSON.stringify(rows, null, 2);
        };
        body.querySelector("#gen").onclick = gen;
        gen();
      },
      mime(body) {
        const MIMES = [["application/json", ".json", "JSON data"], ["application/xml", ".xml", "XML"], ["text/html", ".html", "HTML document"], ["text/css", ".css", "Stylesheet"], ["text/javascript", ".js", "JavaScript (preferred)"], ["application/javascript", ".js", "JavaScript (legacy)"], ["text/plain", ".txt", "Plain text"], ["text/csv", ".csv", "CSV"], ["multipart/form-data", "-", "File uploads / forms"], ["application/x-www-form-urlencoded", "-", "Classic form POST"], ["application/octet-stream", ".bin", "Arbitrary binary"], ["application/pdf", ".pdf", "PDF"], ["image/png", ".png", "PNG"], ["image/jpeg", ".jpg", "JPEG"], ["image/webp", ".webp", "WebP"], ["image/svg+xml", ".svg", "SVG"], ["image/gif", ".gif", "GIF"], ["audio/mpeg", ".mp3", "MP3"], ["video/mp4", ".mp4", "MP4"], ["application/zip", ".zip", "ZIP"], ["application/gzip", ".gz", "GZIP"], ["text/event-stream", "-", "Server-Sent Events"], ["application/graphql", "-", "GraphQL query"], ["application/ld+json", ".jsonld", "JSON-LD"], ["application/problem+json", "-", "RFC 7807 error"], ["font/woff2", ".woff2", "Web font"]];
        const HEADERS = [["Authorization", "req", "Credentials: Bearer <token>, Basic <b64>"], ["Content-Type", "both", "Media type of the body"], ["Accept", "req", "Media types the client accepts"], ["Cache-Control", "both", "no-store, no-cache, max-age=N, public/private"], ["ETag / If-None-Match", "both", "Conditional requests \u2192 304"], ["Access-Control-Allow-Origin", "res", "CORS: allowed origin or *"], ["Set-Cookie", "res", "name=value; Secure; HttpOnly; SameSite=Lax"], ["Strict-Transport-Security", "res", "max-age=31536000; includeSubDomains"], ["Content-Security-Policy", "res", "default-src 'self'"], ["Retry-After", "res", "Seconds or date, with 429/503"], ["X-Request-Id", "both", "Correlation id for tracing"], ["Idempotency-Key", "req", "Safe retries for POST"], ["Content-Encoding", "res", "gzip, br, deflate"], ["Vary", "res", "Which request headers affect caching"], ["Location", "res", "Redirect / created resource URL"], ["Range / Content-Range", "both", "Partial content (206)"]];
        body.innerHTML = `<div class="two-col"><div class="ws-section"><h2>MIME types</h2>${table([{ label: "Type", mono: true }, { label: "Ext" }, { label: "Use" }], MIMES.map((m) => ({ cells: m.map(escHtml) })))}</div><div class="ws-section"><h2>Common HTTP headers</h2>${table([{ label: "Header", mono: true }, { label: "Dir" }, { label: "Notes" }], HEADERS.map((m) => ({ cells: m.map(escHtml) })))}</div></div>`;
      },
      hash(body) {
        const x = io(body, { inLabel: "Text", outLabel: "Digests", rows: 5, extra: `<input class="field-input" id="key" placeholder="HMAC secret (optional)" value="${escAttr(mem("key"))}" style="width:220px"/><select class="filter" id="enc"><option value="hex">hex</option><option value="b64">base64</option></select>` });
        const run = async () => {
          const v = x.inp.value;
          const key = body.querySelector("#key").value;
          remember("key", key);
          const enc = body.querySelector("#enc").value;
          const te = new TextEncoder();
          const fmt = (buf) => enc === "hex" ? [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("") : btoa(String.fromCharCode(...new Uint8Array(buf)));
          const lines = [];
          for (const alg of ["SHA-1", "SHA-256", "SHA-384", "SHA-512"]) {
            try {
              if (key) {
                const k = await crypto.subtle.importKey("raw", te.encode(key), { name: "HMAC", hash: alg }, false, ["sign"]);
                lines.push(`HMAC-${alg.padEnd(8)} ${fmt(await crypto.subtle.sign("HMAC", k, te.encode(v)))}`);
              } else lines.push(`${alg.padEnd(8)} ${fmt(await crypto.subtle.digest(alg, te.encode(v)))}`);
            } catch (e) {
              lines.push(`${alg}: ${e.message}`);
            }
          }
          lines.push(`length   ${v.length} chars \xB7 ${te.encode(v).length} bytes`);
          x.setOut(lines.join("\n"));
        };
        body.querySelector("#key").oninput = run;
        body.querySelector("#enc").onchange = run;
        x.inp.addEventListener("input", () => {
          remember("in", x.inp.value);
          run();
        });
        run();
      },
      yaml(body) {
        const x = io(body, { inLabel: "YAML or JSON", extra: `<button class="btn" data-m="y2j">YAML \u2192 JSON</button><button class="btn" data-m="j2y">JSON \u2192 YAML</button>` });
        let mode = "y2j";
        const run = (v) => {
          try {
            if (!v.trim()) return x.setOut("");
            x.setOut(mode === "y2j" ? JSON.stringify(L.yamlToJson(v), null, 2) : L.jsonToYaml(JSON.parse(v)));
          } catch (e) {
            x.err(e);
          }
        };
        x.extra.querySelectorAll("[data-m]").forEach((b) => b.onclick = () => {
          mode = b.dataset.m;
          run(x.inp.value);
        });
        bind(x.inp, run);
      },
      csv(body) {
        const x = io(body, { inLabel: "CSV or JSON array", extra: `<button class="btn" data-m="c2j">CSV \u2192 JSON</button><button class="btn" data-m="j2c">JSON \u2192 CSV</button><button class="btn" data-m="tbl">Table preview</button><select class="filter" id="delim"><option value=",">Comma (,)</option><option value=";">Semicolon (;)</option><option value="&#9;">Tab</option></select>` });
        let mode = "c2j";
        const run = (v) => {
          try {
            if (!v.trim()) return x.setOut("");
            const d = body.querySelector("#delim").value;
            if (mode === "c2j") return x.setOut(JSON.stringify(L.csvToJson(v, d), null, 2));
            if (mode === "j2c") {
              const arr = JSON.parse(v);
              if (!Array.isArray(arr) || !arr.length) return x.setOut("");
              const keys2 = [...new Set(arr.flatMap((o) => o && typeof o === "object" ? Object.keys(o) : []))];
              const esc = (c) => {
                const s = c == null ? "" : String(c);
                return s.includes(d) || s.includes('"') || s.includes("\n") ? '"' + s.replace(/"/g, '""') + '"' : s;
              };
              return x.setOut([keys2.map(esc).join(d), ...arr.map((r) => keys2.map((k) => esc(r?.[k])).join(d))].join("\n"));
            }
            const rows = L.csvToJson(v, d);
            if (!rows.length) return x.setOut("Empty CSV");
            const keys = Object.keys(rows[0]);
            x.setOut(table(keys.map((k) => ({ label: k })), rows.slice(0, 100).map((r) => ({ cells: keys.map((k) => escHtml(r[k])) }))), true);
          } catch (e) {
            x.err(e);
          }
        };
        x.extra.querySelectorAll("[data-m]").forEach((b) => b.onclick = () => {
          mode = b.dataset.m;
          run(x.inp.value);
        });
        body.querySelector("#delim").onchange = () => run(x.inp.value);
        bind(x.inp, run);
      },
      jwtsign(body) {
        const defClaims = JSON.stringify({ sub: "1234567890", name: "Dev User", role: "admin", iat: Math.floor(Date.now() / 1e3), exp: Math.floor(Date.now() / 1e3) + 3600 }, null, 2);
        body.innerHTML = `<div class="ws-card"><div class="ws-inline" style="margin-bottom:8px"><input class="field-input" id="sec" placeholder="HS256 Secret" value="${escAttr(mem("sec") || "my-dev-secret")}" style="flex:1"/><button class="btn accent" id="signBtn">Sign HS256</button><button class="btn" id="copyBtn">Copy JWT</button></div><div class="two-col"><div class="ws-form field-row"><label>Payload Claims (JSON)</label><textarea class="field-textarea mono" id="claims" rows="8">${escHtml(mem("claims") || defClaims)}</textarea></div><div class="ws-form field-row"><label>Signed JWT</label><div class="ws-pre" id="jwtOut" style="min-height:144px;word-break:break-all"></div></div></div></div>`;
        const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
        const te = new TextEncoder();
        const sign = async () => {
          try {
            const sec = body.querySelector("#sec").value;
            remember("sec", sec);
            const claimsRaw = body.querySelector("#claims").value;
            remember("claims", claimsRaw);
            const payload = JSON.parse(claimsRaw);
            const hdrB64 = b64u(te.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
            const payB64 = b64u(te.encode(JSON.stringify(payload)));
            const data = `${hdrB64}.${payB64}`;
            const key = await crypto.subtle.importKey("raw", te.encode(sec), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
            const sig = await crypto.subtle.sign("HMAC", key, te.encode(data));
            body.querySelector("#jwtOut").textContent = `${data}.${b64u(sig)}`;
          } catch (e) {
            body.querySelector("#jwtOut").innerHTML = `<span class="fail">${escHtml(e.message)}</span>`;
          }
        };
        body.querySelector("#signBtn").onclick = sign;
        body.querySelector("#claims").addEventListener("input", sign);
        body.querySelector("#sec").addEventListener("input", sign);
        body.querySelector("#copyBtn").onclick = () => navigator.clipboard.writeText(body.querySelector("#jwtOut").textContent).then(() => showToast("JWT copied")).catch(() => {
        });
        sign();
      },
      csp(body) {
        body.innerHTML = `<div class="ws-card"><div class="two-col"><div class="ws-form" style="gap:6px">
        <div class="field-row"><label>default-src</label><input class="field-input mono" id="dSrc" value="'self'"/></div>
        <div class="field-row"><label>script-src</label><input class="field-input mono" id="sSrc" value="'self'"/></div>
        <div class="field-row"><label>style-src</label><input class="field-input mono" id="stSrc" value="'self' 'unsafe-inline'"/></div>
        <div class="field-row"><label>connect-src</label><input class="field-input mono" id="cSrc" value="'self' https:"/></div>
        <div class="field-row"><label>img-src</label><input class="field-input mono" id="iSrc" value="'self' data: https:"/></div>
        <div class="field-row"><label>CORS Origin</label><input class="field-input mono" id="corsO" value="https://app.example.com"/></div>
        <div class="field-row"><label>CORS Methods</label><input class="field-input mono" id="corsM" value="GET, POST, PUT, DELETE, OPTIONS"/></div>
        <label style="display:flex;align-items:center;gap:6px;font-size:11px"><input type="checkbox" id="corsCred" checked/> Access-Control-Allow-Credentials: true</label>
      </div><div><div class="field-row ws-form"><label>Generated Headers <button class="btn" id="copyH" style="float:right;height:20px">Copy</button></label><div class="ws-pre" id="hOut" style="min-height:220px"></div></div></div></div></div>`;
        const build = () => {
          const csp = [
            `default-src ${body.querySelector("#dSrc").value.trim()}`,
            `script-src ${body.querySelector("#sSrc").value.trim()}`,
            `style-src ${body.querySelector("#stSrc").value.trim()}`,
            `connect-src ${body.querySelector("#cSrc").value.trim()}`,
            `img-src ${body.querySelector("#iSrc").value.trim()}`,
            `object-src 'none'`,
            `base-uri 'self'`
          ].filter((x) => !x.endsWith(" ")).join("; ");
          const lines = [
            `Content-Security-Policy: ${csp}`,
            `Access-Control-Allow-Origin: ${body.querySelector("#corsO").value.trim() || "*"}`,
            `Access-Control-Allow-Methods: ${body.querySelector("#corsM").value.trim()}`,
            `Access-Control-Allow-Headers: Content-Type, Authorization`
          ];
          if (body.querySelector("#corsCred").checked) lines.push("Access-Control-Allow-Credentials: true");
          body.querySelector("#hOut").textContent = lines.join("\n");
        };
        body.querySelectorAll("input").forEach((el) => el.addEventListener("input", build));
        body.querySelector("#copyH").onclick = () => navigator.clipboard.writeText(body.querySelector("#hOut").textContent).then(() => showToast("Headers copied")).catch(() => {
        });
        build();
      },
      xml(body) {
        const x = io(body, { inLabel: "XML / HTML", extra: `<button class="btn" data-m="fmt">Format</button><button class="btn" data-m="min">Minify</button><input class="field-input mono" id="xp" placeholder="XPath (e.g. //item/@id)" value="${escAttr(mem("xp"))}" style="width:220px"/>` });
        let mode = "fmt";
        const run = (v) => {
          try {
            if (!v.trim()) return x.setOut("");
            const xp = body.querySelector("#xp").value.trim();
            remember("xp", xp);
            if (xp) {
              const doc = new DOMParser().parseFromString(v, "text/xml");
              const err = doc.querySelector("parsererror");
              if (err) throw new Error(err.textContent.slice(0, 140));
              const res = doc.evaluate(xp, doc, null, XPathResult.ANY_TYPE, null);
              const items = [];
              let n;
              if (res.resultType === XPathResult.STRING_TYPE) items.push(res.stringValue);
              else if (res.resultType === XPathResult.NUMBER_TYPE) items.push(res.numberValue);
              else if (res.resultType === XPathResult.BOOLEAN_TYPE) items.push(res.booleanValue);
              else {
                while ((n = res.iterateNext()) && items.length < 100) items.push(n.outerHTML || n.textContent || n.nodeValue);
              }
              return x.setOut(items.length ? items.join("\n") : "(no XPath matches)");
            }
            x.setOut(mode === "min" ? v.replace(/>\s+</g, "><").trim() : L.formatXml(v));
          } catch (e) {
            x.err(e);
          }
        };
        x.extra.querySelectorAll("[data-m]").forEach((b) => b.onclick = () => {
          mode = b.dataset.m;
          run(x.inp.value);
        });
        body.querySelector("#xp").addEventListener("input", () => run(x.inp.value));
        bind(x.inp, run);
      },
      datauri(body) {
        const x = io(body, { inLabel: "Paste SVG markup (or pick an image file)", outLabel: "Data URI & CSS", rows: 8, extra: `<input type="file" id="imgPick" accept="image/*,.svg" style="font-size:11px"/><span class="ws-note" id="uriMeta"></span>` });
        const showUri = (uri, label = "") => {
          body.querySelector("#uriMeta").textContent = `${label ? label + " \xB7 " : ""}${uri.length.toLocaleString()} chars`;
          x.setOut(`Data URI:
${uri}

CSS:
background-image: url("${uri}");

HTML:
<img src="${uri}" alt="" />`);
        };
        body.querySelector("#imgPick").onchange = (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          const rd = new FileReader();
          rd.onload = () => showUri(String(rd.result || ""), `${f.name} (${L.fmtBytes(f.size)})`);
          rd.readAsDataURL(f);
        };
        bind(x.inp, (v) => {
          const t = v.trim();
          if (!t) return x.setOut("");
          if (t.startsWith("<svg") || t.startsWith("<?xml")) {
            const min = t.replace(/<!--[\s\S]*?-->/g, "").replace(/>\s+</g, "><").replace(/\s{2,}/g, " ").trim();
            const uri = "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(min)));
            showUri(uri, `SVG ${t.length}B \u2192 min ${min.length}B`);
          } else showUri("data:text/plain;base64," + L.base64Encode(t), "text");
        });
      },
      numbase(body) {
        const x = io(body, { inLabel: "Number (e.g. 255, 0xff, 0b1111, 1024)", outLabel: "Bases & Byte Units", rows: 4 });
        bind(x.inp, (v) => {
          const t = v.trim();
          if (!t) return x.setOut("");
          const n = /^0x/i.test(t) ? parseInt(t, 16) : /^0b/i.test(t) ? parseInt(t.slice(2), 2) : /^0o/i.test(t) ? parseInt(t.slice(2), 8) : Number(t);
          if (!Number.isFinite(n)) return x.err("Invalid number");
          const int = Math.trunc(n);
          const lines = [
            `Decimal     ${int}`,
            `Hex         0x${(int >>> 0).toString(16).toUpperCase()}`,
            `Binary      0b${(int >>> 0).toString(2)}`,
            `Octal       0o${(int >>> 0).toString(8)}`,
            `--- Byte units (treating input as bytes) ---`,
            `KB (10^3)   ${(n / 1e3).toFixed(4)}`,
            `KiB (2^10)  ${(n / 1024).toFixed(4)}`,
            `MB (10^6)   ${(n / 1e6).toFixed(4)}`,
            `MiB (2^20)  ${(n / 1048576).toFixed(4)}`,
            `GiB (2^30)  ${(n / 1073741824).toFixed(6)}`
          ];
          x.setOut(lines.join("\n"));
        });
      },
      cidr(body) {
        const x = io(body, { inLabel: "IPv4 CIDR (e.g. 192.168.1.0/24)", outLabel: "Subnet Info", rows: 4, extra: `<input class="field-input mono" id="ipChk" placeholder="Test IP in subnet (optional)" value="${escAttr(mem("ipChk"))}" style="width:220px"/>` });
        if (!x.inp.value) x.inp.value = "192.168.1.0/24";
        const run = () => {
          try {
            const testIp = body.querySelector("#ipChk").value;
            remember("ipChk", testIp);
            const r = L.parseCidr(x.inp.value, testIp);
            const lines = [
              `Network      ${r.network}/${r.prefix}`,
              `Netmask      ${r.netmask}`,
              `Wildcard     ${r.wildcard}`,
              `Broadcast    ${r.broadcast}`,
              `Usable range ${r.firstUsable} \u2013 ${r.lastUsable}`,
              `Total IPs    ${r.totalAddresses.toLocaleString()}`,
              `Usable hosts ${r.usableHosts.toLocaleString()}`
            ];
            if (r.contains !== null) lines.push(`Contains IP  ${testIp.trim()} \u2192 ${r.contains ? "YES (inside subnet)" : "NO (outside)"}`);
            x.setOut(lines.join("\n"));
          } catch (e) {
            x.err(e);
          }
        };
        body.querySelector("#ipChk").addEventListener("input", run);
        bind(x.inp, run);
      }
    };
    WS.registerModule("toolbox", { render: tbRender });
    TOOLS.forEach(([id, _icon, name]) => WS.registerCommand({ id: "tool-" + id, label: `Toolbox: ${name}`, icon: "\u{1F9F0}", group: "Toolbox", run: () => {
      tb.tool = id;
      WS.switchModule("toolbox");
    } }));
  })();
})();
