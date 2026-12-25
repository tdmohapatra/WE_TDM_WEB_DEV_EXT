# Changelog

All notable changes to **TDM Web Dev Extension** are documented here.

---

## `TDM-WEB_DEV_EXT_V.1.2` (`1.2.0`) — 2026-12-26

### Added
- **Mascot Voice — Optional Browser `SpeechSynthesis` Speak / Mute (`src/chatbot/anime-mascot.js`, `src/chatbot-widget.js`):**
  - Independent `🔇 Mute` / `🔊 Speak` toggle (`#gcbMascotSpeakToggle`, default **Mute**, `aria-pressed`) beside `✨ Anim`, with `0` external TTS APIs, `0` AI tokens, and `0` microphone access.
  - Persistent **Mascot Voice** settings inside Star Agent Settings (`Volume 0–100%` default `60%`, `Speech Rate 0.75–1.5x` default `1.0x`, dynamic browser voice selector with `voiceschanged`, live slider value labels).
  - Priority-preempted short feedback (`approval` > `error` > `complete` > `recovery` > `action` > `decorative`), 700ms identical-text debounce, no overlapping speech, mouth/head animation synced strictly to `onstart`/`onend`/`onerror` with monotonic `speechGen` guard, immediate `speechSynthesis.cancel()` on Mute/disable/`visibilitychange` hidden tab, `document.hidden` skip, and safe no-op fallback when `SpeechSynthesis` is unavailable.
  - Automatic STT pause guard (`animeMascot.setPausedForInput`) via `updateVoiceHintUI` so mascot speech never interferes with browser or API voice input.
- **Tests:** Expanded unit test suite to **72/72** (`tests/tool-orchestration.test.js` covers mocked DOM + `SpeechSynthesis` behavior across Mute default, immediate cancel, priority, debounce, stale `onend` guard, mouth sync, STT pause, hidden-tab handling, and missing-TTS safety).

### Fixed
- Deep-merged `mascotVoice` in `loadAllState()` and called `syncMascotUi()` after loading persisted config so `liveAnimations`, `mascotMood`, and `mascotVoice` restore across reloads.
- Fixed `saveSettings()` volume handling so `0%` volume is preserved instead of falling back to `60%`.

---

## `TDM-WEB_DEV_EXT_V.1.1` (`1.1.0`) — 2026-12-26

### Added
- **Universal Tool Orchestration (`src/agent/`):**
  - `tool-registry.js` (28 real extension tools with schemas, risk tiers, permissions, timeouts, retry rules, `noNetwork` enforcement, and `validateToolCall`).
  - `api-connector-registry.js` (14 authorized external connectors matching `src/bg/data-tools.js` domains with `isConnectorAllowed`).
  - `tool-selector.js` (`selectToolsForGoal` splitting parallel read-only vs sequential mutating tools + missing-data detection).
  - `task-planner.js` (`buildTaskPlan` with dependencies & conditional steps + `formatEvidenceReport` separating `OBSERVED` / `INFERRED` / `UNVERIFIED`).
- **Dual STT Engine (Browser + API Whisper/Gemini)** in `src/bg/ai-providers.js`, `src/background.js`, and Star Agent Settings (`Auto` / `Browser` / `API`).
- **Scored Local Intent Router & Offline `security_audit` Route** (`src/agent/local-intent-router.js`) with **210/210** regression commands, clause-level negation, stop-word fixes, `recover_resume`, `inspect_form`, `page_audit`, `conditional_submit`, and shared voice/chat normalization (`resolveVoiceAndChatInput`).
- **3-Mode Execution Selector (`⚡ Auto` / `🔒 Offline` / `🧠 AI`)** (`src/agent/intelligence-router.js` + `#gcbExecModeSelect`) with strict `Offline Only` enforcement.
- **Compact Operator Mode Memory, TTL & Live Sensitive-Data Detection:** `recentTurns` (sanitized, bounded) in Operator Mode, `detectSensitiveDataInText`, `sanitizeForAiDisclosure`, `evaluateStepCondition`, and 30s `AbortSignal` timeouts on `callAiCompletion`.
- **Visual Style & Nearby-Text Grounding** (`colorHint` + `nearbyText` in `src/agent/element-grounder.js`).
- **Real-Time Minimal Pipeline Trace Strip** (`.gcb-trace-strip`, `createLiveTrace`, `prefers-reduced-motion` support) in `src/chatbot-widget.js`.
- **3D-Styled Mini Anime Mascot Companion** (`src/chatbot/anime-mascot.js`) behind `✨ Anim` toggle with `Auto` / `Cute` / `Funny` / `Angry` moods reacting to clicks, scrolls, zooms, navigation, text selection, and errors.
- **GitLab CI/CD Pipeline** (`.gitlab-ci.yml`) mirroring `.github/workflows/ci.yml` (`verify` → `package`).
- **Tests:** Expanded to **71/71 unit tests** (`tests/tool-orchestration.test.js`, `tests/intent-router.test.js`).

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
