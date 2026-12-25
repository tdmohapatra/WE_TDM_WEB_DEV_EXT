# 📖 TDM Web Dev Inspector & Multi-AI Suite — User Guide (v2.5)

Welcome to **TDM Web Dev Inspector**, an all-in-one state-of-the-art Chrome extension for web developers, API engineers, performance analysts, and security auditors.

---

## 📑 Table of Contents
1. [🚀 Quick Start & Installation](#1-quick-start--installation)
2. [💻 Native Chrome DevTools Integration & Layouts](#2-native-chrome-devtools-integration--layouts)
3. [⚡ Quick-Filter Pills & Live Request Counters](#3-quick-filter-pills--live-request-counters)
4. [🔑 1-Click JWT Token Inspector & Claims Lifecycle](#4-1-click-jwt-token-inspector--claims-lifecycle)
5. [📜 TypeScript Interface & Zod Schema Auto-Generator](#5-typescript-interface--zod-schema-auto-generator)
6. [💻 Multi-Language Code Snippet Studio](#6-multi-language-code-snippet-studio)
7. [⚡ Header Rewriter Engine (ModHeader Alternative)](#7-header-rewriter-engine-modheader-alternative)
8. [🎭 Advanced Mock Interceptor & Latency Simulator](#8-advanced-mock-interceptor--latency-simulator)
9. [🖼️ Rich Response Viewer & Visual Media Previews](#9-rich-response-viewer--visual-media-previews)
10. [💾 Domain Storage & State Manager (Cookies, LocalStorage, SessionStorage)](#10-domain-storage--state-manager)
11. [📜 OpenAPI 3.0 (Swagger) Exporter & HAR Import](#11-openapi-30-swagger-exporter--har-import)
12. [🤖 Multi-AI Assistant Configuration (Including Ollama Localhost)](#12-multi-ai-assistant-configuration)
13. [🛡️ AI Network Security & OWASP Vulnerability Auditor](#13-ai-network-security--owasp-vulnerability-auditor)
14. [📊 Network Waterfall & Performance Studio](#14-network-waterfall--performance-studio)
15. [🔀 Side-by-Side Request Diff Tool](#15-side-by-side-request-diff-tool)
16. [🧪 API Test Runner & K6 Load Test Exporter](#16-api-test-runner--k6-load-test-exporter)
17. [▶️ In-Tab Request Replay Console](#17-in-tab-request-replay-console)
18. [⚡ Autonomous Zero-Key Live Data Tools (STARAGENT)](#18-autonomous-zero-key-live-data-tools)

---

## 1. 🚀 Quick Start & Installation

1. Open Chrome and navigate to `chrome://extensions`.
2. Enable **Developer Mode** (toggle switch in the top right).
3. Click **Load unpacked** and select the extension folder.
4. Pin the extension icon to your browser toolbar.

---

## 2. 💻 Native Chrome DevTools Integration & Layouts

You can use the inspector in two convenient ways:
1. **Standalone Inspector Window**: Click the extension icon in the toolbar.
2. **Native DevTools Panel (F12)**:
   - Press `F12` (or Right-Click -> Inspect).
   - Select the **"TDM Inspector"** tab.
   - **Auto Theme Sync**: Automatically synchronizes with DevTools Dark or Light mode.
   - **Layout Switcher**: Click **⬒ Layout** in the top action bar to toggle between **Side-by-Side** (ideal for wide screens) and **Stacked Top/Bottom** (ideal when DevTools is docked vertically on the right).

---

## 3. ⚡ Quick-Filter Pills & Live Request Counters

Filter captured traffic instantly without typing:
- **`All`**: Displays all captured network and browser events.
- **`🟢 2xx OK`**: Shows only successful HTTP calls.
- **`🔴 4xx/5xx Errors`**: Isolates client and server errors immediately.
- **`⏱️ Slow >500ms`**: Identifies latency bottlenecks.
- **`⚡ Mocked`**: Isolates requests intercepted by custom mock rules.
- **`📡 WS & SSE`**: Shows real-time WebSocket and Server-Sent Events traffic.
- **Live Counter**: The counter badge displays exact filtered vs total counts (`Showing 12 of 85 requests`).

---

## 4. 🔑 1-Click JWT Token Inspector & Claims Lifecycle

Never manually copy-paste authorization tokens into online decoders again.
1. Select any request with an `Authorization: Bearer` header, custom auth token header, or token response body.
2. Switch to the **🔑 JWT Auth** tab.
3. Inspect:
   - **Status Banner**: Real-time validation indicator with expiration countdown (🟢 `Valid - Expires in 1h 24m` or 🔴 `Expired 12m ago`).
   - **Claims Table**: Standard claims mapped with human-friendly descriptions (`Subject`, `Issuer`, `Audience`, `Issued At`, `Expiration`, `Roles`).
   - **Decoded Header & Payload JSON**: Formatted JSON with 1-click copy buttons.
   - **Custom Decoder**: Paste any external JWT to test and inspect on the fly.

---

## 5. 📜 TypeScript Interface & Zod Schema Auto-Generator

1. Select any captured request that has a JSON response or request body.
2. Click the **TypeScript / Zod** tab.
3. Automatically generates:
   - **TypeScript Interface**: Nested interfaces with inferred types (`string`, `number`, `boolean`, `array`, `object`).
   - **Zod Schema**: `import { z } from "zod"; export const RootSchema = z.object({...});`.
4. Click **Copy TypeScript** or **Copy Zod Schema** to paste directly into your frontend or backend project.

---

## 6. 💻 Multi-Language Code Snippet Studio

Convert any captured endpoint into clean, functional code across 8 languages:
- **cURL**: Ready-to-run terminal command (Postman compatible)
- **JavaScript Fetch**: Modern async browser code
- **Python Requests**: Python `requests` library snippet
- **Node.js Axios**: Node.js `axios` configuration
- **Go net/http**: Go standard library request
- **Rust reqwest**: Tokio-based async snippet
- **TypeScript**: Typed async fetch wrapper
- **PHP cURL**: Native PHP `curl_setopt_array` snippet

---

## 7. ⚡ Header Rewriter Engine (ModHeader Alternative)

Dynamically add, modify, or remove HTTP headers on live web requests matching specific pattern rules.

### Adding a Header Rule
1. Click the **⚡ Headers** button in the top action bar.
2. Select an Action: **Add / Set Header** or **Remove Header**.
3. Choose HTTP Method (`ALL`, `GET`, `POST`, etc.) and Match Type (`Contains`, `Exact`, `Regex`).
4. Enter the URL Pattern (e.g. `https://api.example.com/.*` or `/v1/`).
5. Enter **Header Name** (e.g. `Authorization` or `X-Custom-Env`) and **Header Value** (e.g. `Bearer token...`).
6. Click **Save Header Rule**. Matching outgoing requests will immediately include your modified header across both `fetch()` and `XMLHttpRequest`!

---

## 8. 🎭 Advanced Mock Interceptor & Latency Simulator

Intercept requests and return custom mocked status codes, headers, response bodies, and simulated delay without a mock server.

### Creating an Advanced Mock Rule
1. Click the **Mocks** button or the **⚡ Mock** action on any captured request.
2. Configure:
   - **HTTP Method**: Filter by `GET`, `POST`, `PUT`, `DELETE`, etc.
   - **Match Type**: Match via `Contains Substring`, `Exact Match`, or `Regex Pattern`.
   - **Status Code**: Custom HTTP status (e.g. `200`, `404`, `500`).
   - **Delay (ms)**: Artificial delay (e.g. `1500ms`) to test loading spinners.
   - **Custom Headers**: JSON string of custom response headers.
   - **Response Body**: Custom JSON or plain text mock response.
3. Click **Add Mock**.

---

## 9. 🖼️ Rich Response Viewer & Visual Media Previews

Inside the **Response** tab, switch between four dedicated sub-views:
- **Pretty**: Formatted JSON or plain text.
- **Raw**: Unformatted raw text with a **💾 Download Raw Body** button.
- **JSON Tree**: Interactive collapsible tree with 1-click dot-notation path extraction (`data.items[0].id`).
- **Visual Preview**: Sandboxed preview for SVGs, images (PNG, JPG, WEBP, GIF), and HTML responses.

---

## 10. 💾 Domain Storage & State Manager

Inspect and manipulate active storage on the current page:
- **🍪 Cookies**: View cookies, expiration dates, secure flags, delete individual cookies, or clear all domain cookies.
- **📦 LocalStorage**: Live table of page `localStorage` keys, item sizes in KB, **➕ Add Item**, **🗑️ Delete Item**, and **Clear All**.
- **📑 SessionStorage**: Live table of page `sessionStorage` keys, **➕ Add Item**, **🗑️ Delete Item**, and **Clear All**.

---

## 11. 📜 OpenAPI 3.0 (Swagger) Exporter & HAR Import

- **Export OpenAPI 3.0**: Click **📜 OpenAPI** in the top action bar to download a full `openapi.json` specification of all captured endpoints, methods, query parameters, request bodies, and response schemas.
- **Import HAR**: Click **Import** to load a `.har` file exported from another browser, QA team, or client session, and inspect and replay requests directly.
- **Export HAR & Postman**: Full export support for standard HTTP Archives (`.har`) and Postman Collections (`.json`).

---

## 12. 🤖 Multi-AI Assistant Configuration

STARAGENT supports four top AI engines:
- **Ollama / Localhost**: `llama3.2`, `deepseek-r1:8b`, `qwen2.5-coder` (100% free, zero-key, private local models).
- **Google Gemini**: `gemini-3.8-flash` (Recommended), `gemini-3.8-pro`, `gemini-2.5-flash`.
- **Groq AI**: `qwen/qwen3.8-27b` (Recommended), `llama-3.1-70b-versatile`.
- **OpenAI**: `gpt-4o-mini` (Recommended), `gpt-4o`.

### How to Configure AI Keys
1. Open STARAGENT and click **⚙️ Settings**.
2. Select your provider. If selecting **Ollama / Localhost**, no API key is required!
3. Select your preferred model and click **Save Settings**.

---

## 13. 🛡️ AI Network Security & OWASP Vulnerability Auditor

1. Capture web traffic (`fetch`, `XHR`).
2. Click **🛡️ Security Audit** in the top action bar.
3. Click **Start Security Audit**.
4. The AI scans traffic for:
   - Exposed Secrets & Tokens (JWTs, API keys, database passwords)
   - Missing Security Headers (`Content-Security-Policy`, `HSTS`, `X-Frame-Options`, unsafe CORS `*`)
   - PII Data Leaks
   - OWASP API Security Top 10 vulnerabilities

---

## 14. 📊 Network Waterfall & Performance Studio

Analyze request timelines, bandwidth, and latency bottlenecks:
- Total requests, bandwidth transferred in MB, average latency, and error rate %.
- Interactive Gantt chart with color-coded speed indicators:
  - 🟢 **Fast**: `< 100 ms`
  - 🟡 **Medium**: `< 500 ms`
  - 🔴 **Slow**: `> 500 ms`

---

## 15. 🔀 Side-by-Side Request Diff Tool

1. Click **Diff** in the top action bar.
2. Select **Request A** and **Request B** from the dropdowns.
3. Highlights added, removed, and matching headers and payload bodies in green and red.

---

## 16. 🧪 API Test Runner & K6 Load Test Exporter

1. Click the **Runner** tab.
2. Click **▶ Run Test Suite** to test all captured endpoints against status assertions.
3. Click **⚡ Export as K6 Load Test Script** to download a ready-to-run `k6_script.js` for load testing with [K6.io](https://k6.io).

---

## 17. ▶️ In-Tab Request Replay Console

1. Select any captured request and click **✎ Edit** or **▶ Recall**.
2. Check **"Replay inside Tab (Preserves page session & cookies)"**.
3. Modify method, URL, headers, or body, and click **Send**. Executes inside the page context (`MAIN` world) with authentic cookies and origin.

---

## 18. ⚡ Autonomous Zero-Key Live Data Tools (STARAGENT)

STARAGENT includes built-in temporal/location awareness and zero-key connectors for:
- Gold & Metals (`/gold`)
- Crypto Spot Rates (`/crypto`)
- Weather & Forecast (`/weather`)
- Currency FX (`/fx`)
- Earthquakes (`/earthquake`)
- Package Registries (`/npm`, `/pypi`)
- CVE Vulnerabilities (`/cve`)
- Hacker News (`/hn`)
- Wikipedia (`/wiki`)


npm run build
npm run build:prod
npm run watch
npm run package

npm run check      # Node syntax check on root .js files
npm run lint       # ESLint on src/
npm run typecheck  # TypeScript check (tsconfig.json)
npm test           # Unit tests


This runs the minified production build (build:prod) and packages only the runtime extension files into: dist\TDM-WEB_DEV_EXT_V.1.0.zip (already generated on disk from our earlier run).

Option 1: One command (recommended)