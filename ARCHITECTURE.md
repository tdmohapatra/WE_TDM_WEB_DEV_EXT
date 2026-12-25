# TDM_WEB_DEV_EXT — Architecture, HLD & Core Concepts

**Version:** 2.0 (Chrome Manifest V3)  
**Target Runtime:** Chromium (`chrome120+`)  
**Source Root:** `src/` (bundled via `esbuild.config.mjs` to root `.js` entrypoints)

---

## 1. What This Application Is

`TDM_WEB_DEV_EXT` is a Chrome MV3 Developer Inspector, Network/API Studio, Automation Workspace, and Multi-Provider AI Assistant (**STAR AGENT**) built into a single browser extension.

It combines:
- **Real-time Network & WebSocket Capture** (page `fetch`/`XHR`/`WebSocket` hooks + Chrome DevTools HAR correlation).
- **API Workspace & Developer Toolbox** (API replay/runner, cURL/Postman/OpenAPI/Insomnia import, mock & header/body rewrite rules, contract validation, security header audit, JWT/SQL/Base64/Regex/Diff utilities, live JS/TypeScript Console).
- **STAR AGENT AI Chatbot & Operator Mode** (works inside the extension window, docked directly onto any `http(s)` browser tab via Shadow DOM, or popped out in a standalone window; supports Gemini, Groq, OpenAI, and Microsoft Copilot / Azure OpenAI, plus voice input/TTS).
- **Local-First Browser Automation (`0 tokens`)** — natural-language and structured commands for clicking, filling forms/calendars, inspecting elements, extracting tables/contacts/images/storage, scrolling SPA containers, zooming tabs, copying/highlighting text, running QA pipelines, and crawling routes without spending LLM tokens on routine actions.

---

## 2. High-Level Design (HLD)

### 2.1 Multi-Context Chrome MV3 Topology

Chrome MV3 isolates web pages, content scripts, the background service worker, and extension pages into separate security contexts. `TDM_WEB_DEV_EXT` bridges them cleanly:

```mermaid
flowchart TD
    subgraph Page["Target Web Tab (http/https)"]
        MAIN["injected.js (MAIN world)<br/>Hooks fetch, XHR, WebSocket, errors<br/>Applies mock/rewrite rules"]
        ISO["content.js (ISOLATED world)<br/>Forwards telemetry to background<br/>Holds one-time MessagePort to MAIN"]
        DOCK["chatbot-widget.js (Injected Shadow DOM)<br/>Optional when pinned/docked to page"]
    end

    subgraph SW["background.js (MV3 Service Worker)"]
        ROUTER["Message & Stream Port Router<br/>chrome.runtime.onMessage / onConnect"]
        TABSTATE["Per-Tab Capture Store + IndexedDB<br/>(src/bg/indexeddb.js)"]
        OPS["Page & Tab Operator Engine<br/>(src/bg/operator-actions.js)"]
        AI["AI Providers & Live Tools<br/>(src/bg/ai-providers.js, web-search.js, data-tools.js)"]
    end

    subgraph UI["Extension UI Surfaces"]
        POPUP["popup.html / popup.js<br/>Network Inspector + Docked/Floating Agent"]
        WS["Workspace Modules<br/>ws-api, ws-automation, ws-console, ws-insights, ws-tools"]
        CHAT["chatbot.html (Standalone Popout)"]
        DEV["devtools.html / devtools.js<br/>HAR network listener"]
    end

    MAIN <-->|"Locked MessageChannel Port"| ISO
    ISO -->|"chrome.runtime.sendMessage"| ROUTER
    DOCK <-->|"sendBg / onConnect"| ROUTER
    POPUP <-->|"sendMessage / Port"| ROUTER
    WS <-->|"sendMessage"| ROUTER
    CHAT <-->|"sendMessage / Port"| ROUTER
    DEV -->|"HAR entries"| ROUTER
    ROUTER --> TABSTATE
    ROUTER --> OPS
    ROUTER --> AI
    OPS -->|"chrome.scripting.executeScript"| Page
```

### 2.2 End-to-End Request & Operator Flows

#### A. Network Capture & Rule Injection
```mermaid
sequenceDiagram
    participant P as Web Page (MAIN)
    participant I as injected.js (MAIN)
    participant C as content.js (ISOLATED)
    participant B as background.js (SW)
    participant U as popup.js (Inspector)

    Note over I,C: On document_start, content.js creates a MessageChannel<br/>and transfers port2 once to injected.js (anti-spoof lock)
    P->>I: fetch() / XHR / WebSocket
    I->>I: Match mock/rewrite rules (if active)
    I->>C: postMessage(captured request/response)
    C->>B: runtime.sendMessage({ action: 'captureAPI', request })
    B->>B: Correlate with DevTools HAR + store per tabId
    B-->>U: Live update / query response
```

#### B. STAR AGENT Chat & Local Operator Execution
```mermaid
sequenceDiagram
    participant U as User (Text / Voice)
    participant W as chatbot-widget.js
    participant O as ai-operator.js
    participant B as background.js
    participant T as Target Tab (http/https)

    U->>W: Command or Question
    W->>O: Check local command parsers (fill, click, scroll, extract, query...)
    alt Deterministic Local Match (0 tokens)
        W->>B: sendBg({ action: 'aiFillField' / 'aiScrollPage' / ... , tabId })
        B->>T: scripting.executeScript / chrome.tabs API
        T-->>B: Structured Result
        B-->>W: { ok, data / msg }
        W-->>U: Interactive Card (Table, Elements, Images, JSON, APIs)
    else Needs Reasoning / General Chat
        W->>B: runtime.connect('tdm-ai-stream')
        B->>B: Call Gemini / Groq / OpenAI / Copilot + optional web/news tools
        B-->>W: Streamed Markdown chunks
        W-->>U: Rendered Markdown (Tables, Code, Mermaid, Images, Callouts)
    end
```

---

## 3. Source & Build Architecture

Source files live under `src/` and are bundled into root `.js` files by `esbuild.config.mjs` (IIFE format targeting `chrome120`).

| Entrypoint (`src/` -> root) | Responsibility | Key Submodules Used |
|---|---|---|
| `src/background.js` -> `background.js` | MV3 service worker, message/stream router, tab resolution, docking persistence, capture store | `src/bg/indexeddb.js`, `src/bg/settings.js`, `src/bg/operator-actions.js`, `src/bg/ai-providers.js`, `src/bg/web-search.js`, `src/bg/data-tools.js` |
| `src/injected.js` -> `injected.js` | `MAIN` world network (`fetch`, `XHR`, `WebSocket`), DOM event & runtime error interceptor | — |
| `src/content.js` -> `content.js` | `ISOLATED` world bridge forwarding `MAIN` telemetry to `background.js` and managing the one-time `MessagePort` | — |
| `src/devtools.js` -> `devtools.js` | Captures DevTools `chrome.devtools.network` HAR entries and forwards them for correlation | — |
| `src/popup.js` -> `popup.js` | Main Inspector UI: request list, filtering, JSON tree, export, headers/security view | `src/popup/dom.js`, `src/popup/filters.js`, `src/popup/export.js`, `src/popup/helpers.js` |
| `src/workspace.js` -> `workspace.js` | Workspace shell, sub-tab switching, shared state | `src/ws-api.js`, `src/ws-automation.js`, `src/ws-console.js`, `src/ws-insights.js`, `src/ws-tools.js` |
| `src/ws-console.js` -> `ws-console.js` | Live JS/TypeScript Console with `$` / `$$` / `$lastApi` / `copy` helpers & AI assist | `src/console/ts-strip.js` |
| `src/chatbot-widget.js` -> `chatbot-widget.js` | STAR AGENT UI (Shadow DOM), Operator Mode, voice I/O, markdown renderer, docking/popout | `src/chatbot/config.js`, `src/chatbot/providers.js`, `src/chatbot/ui.js`, `src/chatbot/markdown.js`, `src/chatbot/operator-ui.js` |
| `src/ai-operator.js` -> `ai-operator.js` | Shared UMD parser/planner library (command splitting, fill/query/filter/JSONPath/report helpers, playbooks) | Synced verbatim to root `ai-operator.js` |
| `src/tdm-lib.js` -> `tdm-lib.js` | Shared UMD utility library (HTML escaping, JSONPath, schema/contract validation, cURL/OpenAPI/Postman/Insomnia/HAR 1.2 importers, CSV/MD/JUnit, security audit, diffing, request comparison) | Synced verbatim to root `tdm-lib.js` |
| `src/agent/` (bundled into `background.js` / `chatbot-widget.js`) | Star Agent V2 orchestration layer: zero-dep policy/schema validation, semantic snapshot building, closed-loop execution & scoped session memory | `policy-validator.js`, `semantic-observer.js`, `agent-loop.js` |

---

## 4. Important Concepts & Engineering Patterns

### 4.1 Dual-World Isolation & Anti-Spoofing `MessagePort`
- `injected.js` runs in the page's `MAIN` world so it can wrap `window.fetch`, `XMLHttpRequest`, and `WebSocket`.
- `content.js` runs in the `ISOLATED` world with access to `chrome.runtime`.
- At initialization, `content.js` establishes a one-time `MessageChannel` port with `injected.js` so mock/rewrite rule updates cannot be spoofed by untrusted page scripts calling `window.postMessage`.

### 4.2 Per-Tab Isolation & Cross-Window Tab Resolution
- Captured API traffic and Operator Mode state are keyed by `tabId`.
- Because `popup.html` and `chatbot.html?standalone=1` often run in their own Chrome popup/extension window, `resolveHttpTabId` and `resolveTargetTabId` in `src/background.js` search across windows (`chrome.tabs.query({})`) to locate the active `http(s)` tab rather than failing on the extension window itself.
- If a previously pinned `tabId` is closed, `dockChatbotToTab` automatically falls back to the active `http(s)` tab.

### 4.3 Local-First Operator Mode (`0 Tokens`)
Before calling any external LLM, `chatbot-widget.js` and `ai-operator.js` evaluate deterministic local parsers:
- **Navigation & Tab Control:** `refresh`, `back`, `forward`, `switch tab`, `close tab`.
- **Page & Viewport Control:**
  - **SPA-aware Scroll (`aiScrollPage`):** checks whether `document.scrollingElement` can actually scroll in the target direction; if not, finds the largest visible scrollable container (`overflow-y`/`overflow-x: auto|scroll|overlay`) and scrolls it smoothly.
  - **Tab Zoom (`aiZoomPage`):** adjusts `chrome.tabs.setZoom` (`zoom in`, `zoom out`, `reset zoom`, `zoom 125%`).
  - **Text Selection, Copy & Highlight (`aiSelectPageText`, `aiCopyPageText`, `aiHighlightPage`):** selects, copies, or highlights selected text / matching text / sections across frames (`allFrames: true`), plus `clear highlights`.
- **Smart Form & Calendar Filling (`pageFillField`):**
  - Resolves labels from `<label>` as well as React/Tailwind sibling/container tags (`SPAN`, `P`, `DIV`, `TH`, `H1-H6`).
  - Supports ordinals (`1st`, `2nd`, `last`), directional date guards (`start`/`from` vs `end`/`to`), and dispatches `input`/`change` via native property setters so React/Vue controlled inputs update state.
- **Developer Inspection & Data Extraction:**
  - Inspects clickable elements, dropdowns, forms, links, images (with preview & download), tables (CSV/JSON export + row filtering), cookies/storage, console/page errors, and captured API/WebSocket traffic (with inline **Run/Replay** + collapsible JSON response viewer).

### 4.4 Shadow DOM Isolation & Content Security
- `chatbot-widget.js` mounts inside a closed/isolated Shadow DOM host (`#multi-ai-chatbot-host`) so host page CSS cannot break the agent UI and widget styles cannot leak onto the page.
- `src/chatbot/markdown.js` enforces:
  - `escapeHtml` before inline formatting.
  - `isSafeImageUrl` (allowing only `https?://`, `blob:`, and base64 raster `data:image/*`) for inline image cards (`![alt](url)`) with **Download** (supporting cross-origin `fetch` -> `Blob`) and **Zoom** lightbox controls.
  - `sanitizeSvg` (tag allowlist + stripping `on*` handlers and unsafe `href`/`style` values) for inline vector graphics.
  - Safe link rendering (`rel="noopener noreferrer"`, blocking `javascript:` URLs).

### 4.5 Resilient Messaging & Docking Persistence
- `sendBg` in `src/chatbot-widget.js` checks `chrome.runtime?.id` upfront (detecting invalidated extension contexts after reloads) and retries transient MV3 service-worker wakeups (`150ms` / `350ms` backoff).
- `dockedTabs` in `src/background.js` is persisted in `chrome.storage.session` (`tdmDockedTabs`), automatically re-attaching the docked chatbot when a docked tab reloads (`chrome.tabs.onUpdated`).

### 4.6 Star Agent V2 — Hybrid Goal-Driven Architecture
To keep offline routine actions instant (`0 tokens`) while making AI-planned multi-step goals reliable and safe, Star Agent layers three zero-dependency modules around the existing `ai-operator.js` parsers, `content.js` locators, and `operator-actions.js` DOM primitives:

```mermaid
flowchart LR
    U["User Goal<br/>(Text / Voice / Playbook)"] --> L1["Level 1: Fast Offline Path<br/>(ai-operator.js)"]
    U --> OBS["Semantic Observer<br/>(semantic-observer.js)<br/>All frames + Shadow DOM + API telemetry"]
    OBS --> FRAME["Untrusted-Data Framing<br/>(&lt;untrusted_page_data&gt;)"]
    FRAME --> PLAN["AI / Local Plan"]
    PLAN --> POL["Policy Validator<br/>(policy-validator.js)<br/>Allowlist, Risk Tiers, Redaction"]
    POL -->|"Low/Medium Risk"| EXEC["Execution Engine<br/>(agent-loop.js -> operator-actions.js)"]
    POL -->|"High Risk / Destructive"| APPROVE["User Approval Card<br/>(pendingClickConfirm)"]
    APPROVE --> EXEC
    EXEC --> WAIT["waitForTabReady<br/>(fetch idle + DOM settle)"]
    WAIT --> VER["Two-Level Verification<br/>(DOM read-back + API status)"]
    VER -->|"Fail & replans left"| PLAN
    VER -->|"Goal met"| DONE["Complete + Session Memory<br/>(chrome.storage.session)"]
```

Key design choices tailored to this MV3 extension:
- **Zero runtime dependencies:** Uses a compact validator in `src/agent/policy-validator.js` instead of external schema libraries (e.g., Zod), keeping IIFE bundles small.
- **Dev/QA-aware verification:** Combines DOM state (`aiVerifyPage`, `pageFillField` read-back) with captured network status/error records (`tabRequestsMap`) to verify persistence and detect `4xx`/`5xx` validation errors.
- **Prompt-injection & secret protection:** Wraps page text inside `<untrusted_page_data>` delimiters, redacts password/token/Authorization fields before sending observations to LLMs, and enforces destructive-action checks on **every** click path (`click`, `clickText`, and `clickSelector`).
- **MV3 durability:** Persists active task state and scoped entity memory (`selectedEntity`, `lastFailedApi`, `lastAction`) via `chrome.storage.session` rather than relying on volatile service-worker globals.
- **All-frame fidelity:** Aggregates `executeScript({ allFrames: true })` results across frames with real `frameId` tracking in `aiGetActionMap` and `aiVerifyPage`.

---

## 5. Development, Verification & Packaging

All commands run from `TDM_WEB_DEV_EXT_ADV_V1_W/`:

| Command | Purpose |
|---|---|
| `npm run build` | Bundles `src/` entrypoints to root `.js`, syncs `ai-operator.js` & `tdm-lib.js`, and writes `src/build-meta.js`. |
| `npm run watch` | Watches `src/` and rebuilds incrementally on save. |
| `npm run typecheck` | Runs `tsc -p tsconfig.json` across JS/JSDoc types. |
| `npm run lint` | Runs `eslint src/`. |
| `npm test` | Runs Node test runner on `tests/tdm-lib.test.js` and `tests/security-and-helpers.test.js` (47 tests). |
| `npm run check` | Runs `node --check` on every root `.js` file. |
| `npm run package` | Production minified build (`build:prod`) + `scripts/pack.mjs` into `dist/`. |
