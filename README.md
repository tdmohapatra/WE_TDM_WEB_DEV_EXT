# 🛠️ TDM Web Dev Extension (`TDM-WEB_DEV_EXT_V.1.3`)

> An all-in-one Chrome **Manifest V3** Developer Inspector, API Studio, Performance Lab, Security Center, Automation Studio, JS/TS Console, and **Star Agent V2** multi-provider AI browser operator.

[![CI](https://github.com/tdmohapatra/WE_TDM_WEB_DEV_EXT/actions/workflows/ci.yml/badge.svg)](https://github.com/tdmohapatra/WE_TDM_WEB_DEV_EXT/actions/workflows/ci.yml)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-5151d3)
![Release](https://img.shields.io/badge/Version-TDM--WEB__DEV__EXT__V.1.3-1e9e57)
![Tests](https://img.shields.io/badge/Tests-76%20Unit%20%7C%20122%2F123%20E2E-1e9e57)

---

## ✨ Key Highlights in `TDM-WEB_DEV_EXT_V.1.3`

- **Webpage-Only Live Mascot & Event Controller (`src/agent/mascot-events.js`, `src/chatbot/anime-mascot.js`):**
  - Mascot renders strictly on the live webpage (`#tdm-live-mascot-host`) — removed from the Star Agent screen and driven via `mascotRelay` with panel auto-dodge.
  - 7 structured events enforcing verified-only success, cancellation fences, and decorative silence; persistent single-build SVG (zero `innerHTML` churn / forced reflow), `move-walk`/`move-glide`/`move-run`, `act-point`/`act-hop`, complete `stop()`/`destroy()`, nested same-origin iframe coordinate tracking, and clean `shortLabelOf` bubbles.
- **Chat-UI NL & Voice/STT Reliability (`src/chatbot-widget.js`, `src/ai-operator.js`, `src/bg/ai-providers.js`):**
  - Handles trailing punctuation, mixed-negation `find_element` (`Find Login but don't click it.`), bare `Select <option>`, `enable|disable` checkboxes, and chained `Open Settings and enable notifications.`
  - Conditional `SpeechSynthesis.cancel()` fix for Edge/Chromium SAPI, stuck-TTS transcript recovery, STT API key auto-fallback, and immediate `network` fallback in `Auto` mode.

- **Mascot Voice — Speak / Mute (`src/chatbot/anime-mascot.js`, `src/chatbot-widget.js`):**
  - Independent `🔇 Mute` / `🔊 Speak` toggle (default **Mute**, keyboard accessible via `aria-pressed`) next to `✨ Anim` using built-in browser `SpeechSynthesis` (`0` external TTS APIs, `0` AI tokens, `0` mic access).
  - Persistent settings for Volume (`0–100%`, default `60%`), Speech Rate (`0.75–1.5x`, default `1.0x`), and browser voice selection (`voiceschanged`).
  - Priority-preempted short feedback, 700ms debounce, `onstart`/`onend`/`onerror` mouth sync with stale-event guard, immediate cancel on Mute/disable/hidden tab, and automatic pause while listening for voice commands (STT).

- **Universal Tool Orchestration (`src/agent/`):**
  - `tool-registry.js` (28 real registered tools), `api-connector-registry.js` (14 authorized external connectors), `tool-selector.js` (parallel read-only vs sequential mutating), and `task-planner.js` (dependencies, conditions, `OBSERVED` / `INFERRED` / `UNVERIFIED` evidence reporting).
- **3-Mode Execution Selector (`⚡ Auto` / `🔒 Offline` / `🧠 AI`) & Dual STT Engine:**
  - Frontend mode switcher (`#gcbExecModeSelect`, default `Auto / Hybrid`) backed by `intelligence-router.js` (`Offline Only` strictly blocks all external AI calls).
  - Configurable Speech-to-Text (`Auto` / `Built-in Browser` / `API Transcription` via Groq Whisper, OpenAI Whisper, Gemini Audio, or custom endpoint).
- **Real-Time Visuals & 3D Anime Companion:**
  - Minimal GPU-accelerated Request → Response **Pipeline Trace Strip** (`Intent › Route › Tools › Verify · Xms`) inside chat.
  - Optional **`✨ Anim`** toggle & mood selector (`Auto` / `Cute` / `Funny` / `Angry`) driving a zero-dependency 3D-shaded mini anime mascot (`src/chatbot/anime-mascot.js`) reacting to clicks, scrolls, zooms, navigation, text selection, and errors.
- **GitHub Actions & GitLab CI/CD:** Both `.github/workflows/ci.yml` and `.gitlab-ci.yml` run `verify` → `package` (and GitHub tag Releases).

- **Star Agent V2 (Goal-Driven Browser Operator):**
  - Hybrid execution: **0-token offline deterministic parsers** for routine commands + **AI planning** for complex multi-step goals.
  - **Closed-loop orchestration** (`src/agent/agent-loop.js`): `Observe → Validate → Approval Gate → Act → Wait → Verify (DOM + API) → Replan`, with `maxReplans: 2`, separate `maxSteps` cap, anti-loop fingerprinting, and live **Stop** button (`AbortController`).
  - **Controlled LLM auto-replanning**: sends a fresh semantic snapshot + sanitized API validation errors (`400`/`404`/`409`/`422`) — **never** full response bodies, credentials, tokens, emails, or cards — and refuses to auto-retry high-risk or uncertain `5xx`/network outcomes.
  - **Safety & policy layer** (`src/agent/policy-validator.js`): strict action allowlist, risk tiers (`low` / `medium` / `high`), destructive-target confirmation across `click`, `clickText`, and `clickSelector`, secret redaction (`[REDACTED]`), and `<untrusted_page_data>` prompt-injection framing.
  - **All-frame semantic observer & element grounder** (`src/agent/semantic-observer.js`, `src/agent/element-grounder.js`): real `frameId` preservation across `allFrames: true`, open Shadow DOM label/control lookup, custom ARIA `[role="combobox"]` / `[role="listbox"]` support, and confidence-ranked disambiguation.
  - **Saved Playbooks / Macros**: reusable multi-step Star Agent workflows (`BUILTIN_PLAYBOOKS` + `createPlaybookStore`).
- **Network & API Engineering:**
  - Real-time capture of `fetch`, `XHR`, `WebSocket`, `SSE`, DOM events, and runtime errors with **IndexedDB** persistence and incremental `sinceSeq` sync.
  - **50ms IPC batching** (`captureAPIBatch`, `tdmPageEventBatch`) in `content.js` / `background.js` and pre-compiled mock/header regex matching in `injected.js`.
  - **HAR 1.2** import/export, **Request Diff & Regression Alerts** (`compareRequests`), and **live WebSocket frame replay** (`__API_INSPECTOR_REPLAY_WS__`).
- **UI, Themes & Ergonomics:**
  - Color-science themes: **Light**, **Dark**, **Night (OLED high-contrast)**, and **Sepia (low blue-light)**.
  - Font-size scaling (`small`, `medium`, `large`), responsive breakpoints (`@media (max-width: 720px)`), `full` and `minimized` layout modes, `:focus-visible` outlines, elevation tokens, and `tabular-nums` alignment.
  - **Compact minimized Star Agent bar:** keeps both the top header and the live `.gcb-input-area` chat box usable when minimized.
- **Interactive JS / TypeScript Console:** Multi-line editor executing in the `MAIN` world with TypeScript type stripping (`src/console/ts-strip.js`), `$`, `$$`, `$lastApi`, `copy()`, snippets, and AI assist.
- **Automated CI/CD Release Pipeline:** GitHub Actions (`.github/workflows/ci.yml`, Node 24-native actions) runs `build`, `check`, MV3 `manifest.json` validation, `lint`, `typecheck`, `test`, production ZIP packaging (`dist/TDM-WEB_DEV_EXT_V.1.3.zip`), and GitHub Releases on `TDM-*` / `v*` tags.

---

## 🧭 Workspaces

Open the inspector via the toolbar icon or **Chrome DevTools (`F12` → TDM Inspector)**, and switch workspaces with the left sidebar, `Alt+1…9`, or `Ctrl+K`:

| Workspace | Capabilities |
|---|---|
| 🏠 **Home** | Live KPIs (requests, error rate, P95, security score, mocks, alerts), slowest endpoints, quick actions |
| 🌐 **Network Explorer** | Virtualised list (600+ rows), multi-select compare/diff/bulk actions, filter chips, P50/P90/P95/P99 stats, Timing & Security tabs, JSONPath explorer, XML/tree views, `Ctrl+F` find, `M` secret masking |
| 🚀 **API Workspace** | Collections, cURL / Postman / OpenAPI / Insomnia / **HAR 1.2** import/export, assertions, variable chaining (`{{var}}`), runner reports (JSON/MD/JUnit), mock rules (conditional/sequenced/failure), contract validation |
| 📉 **Performance Lab** | Per-endpoint percentiles, latency histogram, baseline & regression alerts, page resource analysis, dependency graph |
| 🛡️ **Security Center** | Automated audit (headers, cookies, CORS, JWT hygiene, URL secrets, PII, stack traces), score, JWT inventory, header matrix, AI OWASP audit |
| 🤖 **STARAGENT** | Specialized agents (Debug, Security, Performance, Code Gen, Explain, Docs) + floating/docked/standalone Operator Mode with voice I/O and playbooks |
| 🎯 **Automation Studio** | Cross-tab DOM inspector, element picker, a11y scan, recorder/player with Shadow DOM + iframe + self-healing locators, Playwright/Puppeteer/Cypress export, visible/full-page screenshots |
| 💻 **JS / TS Console** | Live `MAIN`-world evaluation with TS stripping, history, `$lastApi`, and snippets |
| 🧰 **Developer Toolbox** | 22 local utilities (JSON/YAML/CSV/XML, regex, Base64, JWT, hash/HMAC, UUID, cron, SQL, CIDR, colors, Markdown, diff, cURL) |
| 💾 **Data & Settings** | Capture limits, retention, domain filters, masking, themes, IndexedDB stats, backup/restore |

---

## 🏗️ Architecture

See [ARCHITECTURE.md](ARCHITECTURE.md) for full HLD/sequence diagrams and [todo.md](todo.md) for the completed roadmap.

```text
WE_TDM_WEB_DEV_EXT/
├── manifest.json              # MV3 manifest (version 1.3.0, version_name TDM-WEB_DEV_EXT_V.1.3)
├── esbuild.config.mjs         # Bundles src/ entrypoints to root IIFE bundles + syncs UMD libs
├── scripts/pack.mjs           # Packages dist/<version_name>.zip
├── .github/workflows/ci.yml   # Verify -> Package -> Tag Release pipeline
├── src/
│   ├── agent/                 # Star Agent V2 zero-dep modules
│   │   ├── agent-loop.js      # Closed-loop runner, replanning safety & session memory
│   │   ├── element-grounder.js# Confidence-ranked locator scoring & disambiguation
│   │   ├── mascot-events.js   # Structured mascot lifecycle events & verified-only gating
│   │   ├── policy-validator.js# Action allowlist, risk tiers, secret redaction, framing
│   │   └── semantic-observer.js # All-frame action map/verify merging & snapshots
│   ├── bg/                    # Service-worker modules (ai-providers, operator-actions, indexeddb, data-tools, web-search, settings)
│   ├── chatbot/               # Star Agent UI modules (config, providers, ui, markdown, operator-ui)
│   ├── console/ts-strip.js    # TypeScript type stripper for live Console
│   ├── popup/                 # Popup helpers (dom, export, filters, helpers)
│   ├── ai-operator.js         # Shared UMD intent parser & playbooks (synced to root)
│   ├── tdm-lib.js             # Shared UMD analytics, HAR 1.2, diff & security library (synced to root)
│   ├── background.js          # MV3 service worker & message router
│   ├── content.js             # ISOLATED-world bridge, 50ms IPC batcher, locator/player engine
│   ├── injected.js            # MAIN-world fetch/XHR/WS/SSE hook, mock engine & WS frame replay
│   ├── chatbot-widget.js      # Shadow DOM Star Agent widget & Operator Mode UI
│   ├── popup.js / workspace.js / ws-*.js / devtools.js
└── tests/
    ├── agent-v2.test.js       # Policy, observer, grounder, loop, replanning & /agent-v2 tests
    ├── security-and-helpers.test.js
    ├── tdm-lib.test.js        # Library, HAR 1.2 & compareRequests tests
    ├── fixture-server.js      # Local fixture server (incl. /agent-v2 employee editor)
    └── e2e.js                 # 123-check live Chromium end-to-end suite
```

---

## 🚀 Installation & Quick Start

1. Download `TDM-WEB_DEV_EXT_V.1.3.zip` from [Releases](https://github.com/tdmohapatra/WE_TDM_WEB_DEV_EXT/releases) and extract it (or clone this repo and run `npm ci && npm run build`).
2. Open Chrome and navigate to `chrome://extensions`.
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the extracted/project folder.
5. Open any `http(s)` page and click the extension icon (or press **`Alt+Shift+S`** to dock/toggle Star Agent, or **`F12` → TDM Inspector**).

---

## 🧪 Development & Verification

```bash
npm run build        # Bundle src/ -> root .js, sync UMD libs, write src/build-meta.js
npm run check        # Syntax-check all root bundles (node --check)
npm run typecheck    # Typecheck JSDoc types across src/agent, src/bg, src/popup, src/chatbot, src/console
npm run lint         # ESLint across src/ (0 errors, 0 warnings)
npm test             # Run unit test suite (76/76 passing)
npm run verify       # build + check + typecheck + lint + test
npm run package      # Production minified build + dist/TDM-WEB_DEV_EXT_V.1.3.zip
```

**Live Chromium E2E (123 checks):**

```bash
CHROME_PATH="<path-to-chrome-for-testing-or-chromium>" node tests/e2e.js
```

> Branded Google Chrome ≥ 137 ignores `--load-extension`, so point `CHROME_PATH` at Chrome for Testing or Chromium (e.g. Playwright's `chromium`).

---

## ⚠️ Known Platform Limits

Like any Chrome MV3 extension, Star Agent cannot inspect or control:
- `chrome://`, `edge://`, or Chrome Web Store pages
- Closed Shadow DOMs (`attachShadow({ mode: 'closed' })`)
- Cross-origin sandboxed iframes that disallow script injection
- Canvas/WebGL UIs without DOM/accessibility trees
- CAPTCHAs and anti-bot challenges

---

## 📚 Additional Documentation

- [CONTRIBUTING.md](CONTRIBUTING.md) — Setup, MV3 rules, format/build/verify workflow & release process
- [CHANGELOG.md](CHANGELOG.md) — Release history and `TDM-WEB_DEV_EXT_V.1.3` notes
- [docs/STAR_AGENT.md](docs/STAR_AGENT.md) — Deep dive into Star Agent V2 safety, grounding & auto-replanning
- [docs/COMMANDS.md](docs/COMMANDS.md) — Quick-reference cheatsheet for npm scripts, E2E flags & shortcuts
- [ARCHITECTURE.md](ARCHITECTURE.md) — Detailed MV3 topology, flows, and HLD diagrams
- [USER_GUIDE.md](USER_GUIDE.md) — End-user guide
- [todo.md](todo.md) — Completed milestones and optional backlog
