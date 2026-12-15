# 🛠️ TDM Web Dev Inspector & Multi-AI Suite (v2.5)

> An advanced, all-in-one Chrome Manifest V3 extension designed for web developers, API engineers, performance analysts, and security auditors. Inspect network traffic (`fetch`, `XHR`, `WebSocket`, `Server-Sent Events`), mock APIs, dynamically rewrite headers, perform AI security audits, decode JWTs, auto-generate TypeScript interfaces & Zod schemas, analyze performance waterfalls, and manage live tab storage.

---

## 🚀 What's new in the 2.0 workspace

The inspector is now organised into nine workspaces (left sidebar, `Alt+1…9`, or `Ctrl+K` command palette). The Network Explorer you know is still the default — everything else is additive.

| Workspace | What it does |
|---|---|
| 🏠 **Home** | Live KPIs (requests, error rate, P95, security score, mocks, alerts), slowest endpoints, recent alerts/findings, quick actions, first-run tour |
| 🌐 **Network Explorer** | Virtualised list (thousands of rows), multi-select (`Ctrl`/`Shift`+click) with bulk export/delete/compare, filter chips (3rd-party, Auth, Redirects, Noted), content-type & size filters, P50/P90/P95/P99 stats bar, **Timing** tab (DNS/TCP/TLS/TTFB/download, cache & compression, redirect chain, initiator call-site), **Security** tab (headers, secrets/PII scan, contract check), JSONPath explorer, XML view, `Ctrl+F` find-in-panel, `M` secret masking, structural JSON diff |
| 🚀 **API Workspace** | Collections (from captured traffic or cURL / Postman / OpenAPI / Insomnia / HAR imports), request editor with assertions (status, time, body, header, JSONPath, schema), variable extraction & chaining (`{{var}}`), sequential/parallel runs, JUnit/JSON/Markdown reports, exports to Postman/Insomnia/cURL/k6/Playwright. Mock analytics with hit counters, fixtures from captured responses, conditional rules, response sequences, offline/timeout simulation. OpenAPI contract testing with coverage |
| 📉 **Performance Lab** | Per-endpoint percentiles, latency histogram, baseline + regression detection, page resource analysis (navigation timing, by type, largest/slowest, third parties, long tasks, memory), session comparison, API dependency graph (page → script → domain) |
| 🛡️ **Security Center** | Instant rule-based audit (transport, headers, cookies, JWT hygiene, credentials in URLs, secrets/PII, stack traces) with score, severity filters, false-positive suppression, HTML/JSON report, JWT inventory, cookie flags, header matrix; AI OWASP audit |
| 🤖 **STARAGENT** | Specialised agents (Debug, Security, Performance, Code Gen, Explain, Docs) that build grounded prompts from the capture; PII/secret redaction before anything leaves the browser; streaming token output |
| 🎯 **Automation Studio** | Works on any open tab (target selector + tabs overview). DOM inspector (page summary, element picker with box model / contrast / locators, selector tester, accessibility scan), workflow **recorder/player** (see below), visible / full-page / element screenshots, page data extraction (links, images, forms, tables, headings, scripts, meta, storage, cookies, text) |

### Workflow recorder & player

- **Recording** captures clicks, double-clicks, typing (flushed per field), selects, checkboxes, keys (Enter/Tab/Escape/arrows/Ctrl combos), optional scrolls, file inputs (marked non-replayable) and every navigation — full page loads *and* SPA route changes. Recording continues across page loads, inside iframes (⧉) and inside shadow DOM (◈). Passwords are never stored.
- **Element detection**: every element step stores several independent locators, most stable first — `data-testid`/`data-test`/`data-cy`, non-generated id, `name` (form-scoped), `aria-label`, placeholder, title, href, a CSS path built from stable classes only, label text, visible text, XPath and the page position. Generated ids/classes (React, MUI, CSS-modules hashes, …) are skipped.
- **Playback** runs one step at a time through the content script: waits (up to the element timeout) for the element to exist, be visible and enabled; tries each locator in order and **self-heals** ⚠ when the primary selector no longer matches (with an *apply* button to adopt the new selector); simulates real pointer/keyboard/input event sequences so React/Vue/Angular controlled inputs update; follows navigations and form submits automatically; replays iframe steps in the right frame and shadow-DOM steps through the host chain.
- **Step types**: click, dblclick, hover, type, select, key, navigate, wait, wait-for-element, scroll, assert text / no text / element visible / hidden / field value / URL, screenshot. Steps can be reordered, disabled, delayed, edited inline (with *test* and *pick* buttons for selectors) and parameterised with run variables (`{{name}}`).
- **Validate** checks every selector against the target tab before running; **Export** to Playwright, Puppeteer, Cypress or re-importable JSON.
| 🧰 **Developer Toolbox** | 22 local utilities: JSON (format/minify/sort/diff/JSONPath/→TS/Zod), regex tester, Base64, URL, JWT, hash & HMAC, UUID/random, timestamps, cron, SQL formatter, HTTP status & MIME reference, colors, Markdown, text diff, cURL→code, HTML entities, query strings, mock data |
| 💾 **Data & Settings** | Capture limits & retention, domain include/exclude, initiator capture, masking & AI privacy, theme, IndexedDB/storage stats, config backup & restore, tab switcher, factory reset |

Under the hood: captures persist in **IndexedDB** (no 10 MB quota, survive service-worker restarts), the inspector syncs **incrementally** (`sinceSeq`) and is pushed live updates, the page hook records **initiator stacks, redirect info and Resource Timing**, and the mock engine supports **conditional / sequenced / failure** rules.

### Testing

```bash
node --test tests/tdm-lib.test.js            # 24 unit tests for the pure library (tdm-lib.js)
CHROME_PATH=<chrome-for-testing>/chrome.exe PUPPETEER_PATH=<dir>/node_modules/puppeteer-core node tests/e2e.js
```

The end-to-end suite loads the unpacked extension into Chrome, drives a local fixture page and exercises every workspace (80 checks). Branded Google Chrome ≥ 137 ignores `--load-extension`, so point `CHROME_PATH` at **Chrome for Testing** (`npx @puppeteer/browsers install chrome@stable`) or Chromium.

---

## 📑 Table of Contents

- [Overview](#-overview)
- [Architecture & Data Flow](#-architecture--data-flow)
- [Core Features & Usage](#-core-features--usage)
  - [1. Web Traffic & Stream Interceptor (Fetch, XHR, WebSocket, SSE)](#1-web-traffic--stream-interceptor)
  - [2. 1-Click JWT Inspector & Expiry Lifecycle Decoder](#2-1-click-jwt-inspector--expiry-lifecycle-decoder)
  - [3. TypeScript Interface & Zod Schema Auto-Generator](#3-typescript-interface--zod-schema-auto-generator)
  - [4. Multi-Language Code Snippet Studio](#4-multi-language-code-snippet-studio)
  - [5. Header Rewriter Engine (ModHeader Alternative)](#5-header-rewriter-engine-modheader-alternative)
  - [6. Advanced Mock Interceptor & Latency Simulator](#6-advanced-mock-interceptor--latency-simulator)
  - [7. Rich Response Viewer & Visual Media Previews](#7-rich-response-viewer--visual-media-previews)
  - [8. Domain Storage & State Manager (Cookies, LocalStorage, SessionStorage)](#8-domain-storage--state-manager)
  - [9. OpenAPI 3.0 (Swagger) Exporter & HAR Import/Export](#9-openapi-30-swagger-exporter--har-importexport)
  - [10. Multi-Provider AI Engine (Gemini, Groq, OpenAI & Ollama Localhost)](#10-multi-provider-ai-engine)
  - [11. Waterfall Performance Studio & Analytics](#11-waterfall-performance-studio--analytics)
  - [12. Side-by-Side Request Diff Tool](#12-side-by-side-request-diff-tool)
  - [13. API Test Runner & K6 Exporter](#13-api-test-runner--k6-exporter)
  - [14. In-Tab Request Replay Console](#14-in-tab-request-replay-console)
- [File & Code Base Structure](#-file--code-base-structure)
- [Installation & Quick Start](#-installation--quick-start)
- [Important Technical Details to Know](#-important-technical-details-to-know)
- [Troubleshooting & FAQ](#-troubleshooting--faq)

---

## 🔍 Overview

**TDM Web Dev Inspector** transforms your Chrome browser into an enterprise developer studio. Unlike basic network loggers, it injects hooks into the main page window context to capture raw requests, WebSockets, Server-Sent Events, DOM interactions, and JavaScript errors in real-time:

* **Dual Interface**: Operate via a **Standalone Popup Window** or directly inside **Native Chrome DevTools (F12)** with automatic dark/light theme sync and Side-by-Side or Stacked layout options.
* **Streamlined UI**: Clean, consolidated tab navigation with quick-filter pills (`All`, `2xx OK`, `4xx/5xx Errors`, `Slow >500ms`, `Mocked`, `WS & SSE`) and live request counters.
* **Zero-Key & Local AI**: Supports **Ollama / Localhost** (`http://localhost:11434`), **Google Gemini**, **Groq AI**, and **OpenAI**.
* **Full Inspection Lifecycle**: From interception and manipulation (headers/mocks) to analysis (JWT/TypeScript/Zod/waterfall/AI audit) and exporting (OpenAPI 3.0/K6/HAR/Postman).

---

## 🏗️ Architecture & Data Flow

The extension follows Chrome Extension Manifest V3 architecture with isolated script contexts:

```mermaid
flowchart TD
    subgraph PageContext ["🌐 Page Context (MAIN World)"]
        INJ["injected.js"]
        PAG["Web Page (fetch / XHR / WebSocket / SSE / DOM / ERR)"]
        PAG -->|Intercept Calls & Events| INJ
        INJ -->|Dynamic Header Rewriter & Mocks| PAG
    end

    subgraph ContentScriptContext ["🔒 Content Script Context (ISOLATED World)"]
        CS["content.js"]
        INJ -->|postMessage window| CS
        CS -->|Relay Mock & Header Rules| INJ
    end

    subgraph ServiceWorkerContext ["⚡ Service Worker (Background)"]
        BG["background.js"]
        CS -->|chrome.runtime.sendMessage| BG
        BG <-->|Save/Load Captured Requests| SS["chrome.storage.session"]
        BG <-->|Save/Load Config, Mocks & Headers| SL["chrome.storage.local"]
        BG <-->|Live Tab Storage Scripting| PAG
        BG <-->|HTTP API Calls| AI["Gemini / Groq / OpenAI / Ollama"]
    end

    subgraph UIContext ["🖥️ User Interface"]
        UI["popup.html / popup.js / devtools.js"]
        UI <-->|Fetch Logged Traffic, CRUD Storage & Controls| BG
    end
```

---

## 💡 Core Features & Usage

### 1. Web Traffic & Stream Interceptor
- **Monitored Traffic**: HTTP `fetch`, `XMLHttpRequest` (XHR), `WebSocket` connections, **Server-Sent Events (`EventSource` / SSE)**, DOM events, and uncaught JS Errors.
- **Quick-Filter Pills**: Instant 1-click filters for `All`, `2xx OK`, `4xx/5xx Errors`, `Slow >500ms`, `Mocked`, and `WS & SSE`.
- **Search & Counters**: Real-time multi-term search with live counter badges (`Showing 12 of 85 requests`).

### 2. 1-Click JWT Inspector & Expiry Lifecycle Decoder
- Auto-detects JWT tokens inside `Authorization: Bearer` headers, custom token headers, cookies, or JSON response bodies.
- Decodes **Header** and **Payload Claims** with a live status banner:
  - 🟢 **TOKEN VALID**: Real-time expiration countdown (e.g. `Expires in 1h 45m`).
  - 🔴 **TOKEN EXPIRED**: Displays when the token expired and relative time.
- Claims table maps standard claims (`sub`, `iss`, `aud`, `iat`, `exp`, `email`, `roles`).
- Includes a token test box to paste and inspect custom JWTs on the fly.

### 3. TypeScript Interface & Zod Schema Auto-Generator
- Click the **TypeScript / Zod** tab on any captured JSON response to instantly generate:
  - **TypeScript Definitions**: Inferred nested `export interface RootResponse { ... }`.
  - **Zod Validation Schema**: `export const RootResponseSchema = z.object({ ... })`.
- 1-click copy buttons for immediate integration into your codebase.

### 4. Multi-Language Code Snippet Studio
- Consolidated single-tab studio with a language selector:
  1. **cURL**: Ready-to-run terminal command (Postman compatible)
  2. **JavaScript Fetch**: Browser native code
  3. **Python**: `requests` / `httpx`
  4. **Node.js**: `axios`
  5. **Go**: `net/http` standard library
  6. **Rust**: `reqwest` async
  7. **TypeScript**: Async fetch wrapper with strict interfaces
  8. **PHP**: `curl_init` snippet

### 5. Header Rewriter Engine (ModHeader Alternative)
- Dynamically add, update, or remove HTTP request headers matching targeted URL patterns (`Contains`, `Exact Match`, or `Regex`).
- Injected directly into both `window.fetch` and `XMLHttpRequest` outgoing calls.

### 6. Advanced Mock Interceptor & Latency Simulator
- Intercept matching `fetch` and `XHR` calls without modifying page source code or needing a mock server.
- Configure HTTP Method, Match Type, HTTP Status Code, artificial latency delay (ms), custom response headers, and mock response bodies.

### 7. Rich Response Viewer & Visual Media Previews
- Sub-view toggles inside the Response panel:
  - **Pretty**: Formatted JSON / text with copy.
  - **Raw**: Unformatted raw payload with a **💾 Download Raw Body** button.
  - **JSON Tree**: Interactive collapsible tree with 1-click dot-notation path extractor (`data.users[0].id`).
  - **Visual Preview**: Sandboxed preview for SVGs, images (PNG, JPG, WEBP, GIF), and HTML pages.

### 8. Domain Storage & State Manager
- Live inspection and manipulation across three storage mechanisms:
  - **🍪 Cookies**: View domain cookies, delete individual cookies, or clear all domain cookies.
  - **📦 LocalStorage**: Live table of page `localStorage`, item sizes, **➕ Add Item**, **🗑️ Delete Item**, and **Clear All**.
  - **📑 SessionStorage**: Live table of page `sessionStorage`, **➕ Add Item**, **🗑️ Delete Item**, and **Clear All**.

### 9. OpenAPI 3.0 (Swagger) Exporter & HAR Import/Export
- **OpenAPI 3.0 Export**: Click **📜 OpenAPI** to generate and download a compliant `openapi.json` specification documenting all captured endpoints, methods, parameters, and response schemas.
- **HAR Import & Export**: Export your session as a `.har` file or click **Import** to load external `.har` archives into the inspector for debugging and replay.

### 10. Multi-Provider AI Engine (Including Ollama Localhost)
- Connect to:
  - **Ollama / Localhost**: `llama3.2`, `deepseek-r1:8b`, `qwen2.5-coder` (100% free, zero-key, private).
  - **Google Gemini**: `gemini-3.8-flash`, `gemini-3.8-pro`, `gemini-2.5-flash`.
  - **Groq AI**: `qwen/qwen3.8-27b`, `llama-3.1-70b-versatile`.
  - **OpenAI**: `gpt-4o-mini`, `gpt-4o`.
- **AI Security Audit**: Scans captured traffic for exposed JWTs, missing CSP/HSTS, and OWASP API security risks.

### 11. Waterfall Performance Studio & Analytics
- Gantt chart timeline rendering request latencies with visual indicators (🟢 Fast <100ms, 🟡 Medium <500ms, 🔴 Slow >500ms).
- Total bandwidth transferred, average latency, and error rate.

### 12. Side-by-Side Request Diff Tool
- Compare any two requests side-by-side with highlighted additions, removals, and matching headers/bodies.

### 13. API Test Runner & K6 Exporter
- Automated status assertion suite executed against all captured endpoints.
- Export captured API sessions as a ready-to-run **K6 Load Testing script** (`k6_script.js`).

### 14. In-Tab Request Replay Console
- Re-send or modify captured requests inside the target tab's active execution context (`MAIN` world), preserving session cookies, origin, and local state.

---

## 📂 File & Code Base Structure

```
TDM_WEB_DEV_EXT_ADV/
├── manifest.json         # Chrome Extension Manifest V3 configuration
├── background.js         # Service Worker (State manager, AI dispatcher, Tab storage CRUD)
├── content.js            # Isolated World Content Script (Message bridge to background)
├── injected.js           # Main World Script (Hooks fetch, XHR, WS, SSE, Header rewriter, Mocks)
├── popup.html            # Main UI HTML layout (Inspector window & DevTools panel view)
├── popup.js              # UI Logic, JWT decoder, TypeScript/Zod gen, Storage manager, OpenAPI gen
├── popup.css             # Main UI theme, filter chips, JWT cards, responsive layouts
├── chatbot-widget.js     # Floating Multi-AI Chatbot Widget (Gemini, Groq, OpenAI & Ollama)
├── styles.css            # Extension content script styling
├── devtools.html         # Chrome DevTools panel registration container
├── devtools.js           # Registers "TDM Inspector" panel in DevTools (F12)
├── USER_GUIDE.md         # Detailed end-user instruction guide
├── README.md             # Technical overview & developer documentation (this file)
└── anime_icon.ico        # Extension icon
```

---

## 🚀 Installation & Quick Start

1. Open Google Chrome and go to `chrome://extensions`.
2. Enable **Developer Mode** using the toggle switch in the top-right corner.
3. Click **Load unpacked** and select this directory.
4. Open any webpage, then:
   - Click the extension icon in your toolbar to open the **Standalone Inspector**.
   - OR press `F12` and switch to the **TDM Inspector** tab.
