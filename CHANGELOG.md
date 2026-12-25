# Changelog

All notable changes to **TDM Web Dev Extension** are documented here.

---

## `TDM-WEB_DEV_EXT_V.1.0` (`1.0.0`) — 2026-12-25

### Added
- **Star Agent V2 zero-dependency modules (`src/agent/`):**
  - `policy-validator.js`: strict `ALLOWED_ACTIONS` allowlist, `low`/`medium`/`high` risk tiers, destructive-target detection across `click`/`clickText`/`clickSelector`, `http(s)`/origin URL validation, secret/token redaction, and `<untrusted_page_data>` prompt-injection framing.
  - `semantic-observer.js`: all-frame `mergeActionMapFrames` / `mergeVerifyFrames` preserving real `frameId`, versioned snapshots with validation errors and failed API telemetry, staleness checks, and prompt-safe formatting.
  - `element-grounder.js`: confidence-ranked locator scoring (`explicitSelector` → `testid` → `id` → `aria` → `label` → `name` → `placeholder` → `text` → `partial`) with `execute` / `reobserve` / `clarify` bands.
  - `agent-loop.js`: closed-loop `Observe → Validate → Approve → Act → Wait → Verify (DOM + API) → Replan` runner, MV3 `chrome.storage.session` scoped memory, `sanitizeFailedApiForReplan`, `isSafeToReplan` idempotency guard, and anti-loop fingerprinting.
- **Controlled LLM auto-replanning** in `src/chatbot-widget.js` (`maxReplans: 2`, separate `maxSteps` cap, live step progress bar, **Stop** `AbortController` button).
- **Custom ARIA dropdown support** (`[role="combobox"]` / `[role="listbox"]`) in `pageFillField` (`src/bg/operator-actions.js`).
- **Optional structured JSON output mode** (`jsonMode` / `responseSchema`) in `src/bg/ai-providers.js` and `src/background.js` with automatic retry fallback.
- **HAR 1.2 import/export** (`importHar`, `exportHar`) and **Request Diff & Regression Alerts** (`compareRequests`) in `src/tdm-lib.js`.
- **WebSocket frame replay** (`window.__API_INSPECTOR_REPLAY_WS__`) in `src/injected.js`.
- **Star Agent Playbooks / Macros** (`BUILTIN_PLAYBOOKS`, `createPlaybookStore`) in `src/ai-operator.js`.
- **Color-science themes & responsive UI:** `night` (OLED) and `sepia` themes, `small`/`medium`/`large` font presets, `full`/`minimized` layout modes, `@media (max-width: 720px)`, `:focus-visible` outlines, elevation tokens, `tabular-nums`, and compact minimized Star Agent bar keeping `.gcb-input-area` live.
- **Performance optimizations (lossless):** pre-compiled regex & single-pass URL normalization in `src/injected.js`, early-exit dirty ID lookup on IndexedDB flush in `src/background.js`, 50ms IPC batching (`captureAPIBatch`, `tdmPageEventBatch`) in `src/content.js` & `src/background.js`, `popstate`/`hashchange` replacing 300ms `spaCheck` polling, zero-`Array.from` DOM scans, and tab-bar fingerprinting in `src/chatbot/operator-ui.js`.
- **Deterministic `/agent-v2` fixture** in `tests/fixture-server.js` and unit tests in `tests/agent-v2.test.js` (**58/58 unit tests**, **118/118 live Chromium E2E checks**).
- **Full 3-stage CI/CD pipeline** (`.github/workflows/ci.yml`) using Node 24-native actions (`checkout@v7`, `setup-node@v7`, `upload-artifact@v7`, `download-artifact@v8`) with explicit `ref: ${{ github.ref }}` fetching, ZIP packaging, and tag-triggered GitHub Releases.

### Fixed
- Missing `on` destructure in `src/ws-api.js` (fixed `ReferenceError: on is not defined` on every inspector load).
- Inlined `collectDeep` inside `pageQueryElements` and `pageFillField` (`src/bg/operator-actions.js`) so `chrome.scripting.executeScript({ func })` stays self-contained.
- Allowed `<button role="combobox">` / `listbox` elements in `pageFillField` instead of filtering them out by `type === 'button'`.
- Closed destructive-action bypass on `clickSelector` in `src/chatbot-widget.js`.
- Redacted secret/password input values before sending `[VISIBLE INPUT FIELDS]` to LLMs.
- Aggregated all frames with real `frameId` in `aiGetActionMap` and `aiVerifyPage`, and fixed `labelOf()` to use `el.getRootNode()` for Shadow DOM labels.
- Removed duplicate unreachable `aiGoForward` handler in `src/background.js`.
- Fixed `tests/e2e.js` to read persisted IndexedDB state instead of private IIFE globals and fixed stale `TDM_WEB_DEV_EXT_ADV_V1_W/` paths in `.github/workflows/ci.yml`.
- Removed unused `spaTimer` in `src/content.js` (0 ESLint errors, 0 warnings).
