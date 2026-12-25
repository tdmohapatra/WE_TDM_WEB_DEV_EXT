# TDM_WEB_DEV_EXT Improvement Roadmap

## 1. Finish Splitting Large `src/` Files
- [x] `src/background.js` → extracted `src/bg/settings.js`, `src/bg/indexeddb.js`, `src/bg/operator-actions.js`, `src/bg/data-tools.js`, `src/bg/web-search.js`, `src/bg/ai-providers.js`
- [x] `src/popup.js` → extracted `src/popup/helpers.js`, `src/popup/dom.js`, `src/popup/export.js`, `src/popup/filters.js`
- [x] `src/chatbot-widget.js` → extracted `src/chatbot/config.js`, `src/chatbot/providers.js`, `src/chatbot/ui.js`, `src/chatbot/markdown.js`, `src/chatbot/operator-ui.js`

## 2. Code Quality & Tooling
- [x] Add `eslint` and `prettier` to `package.json` with `"lint"` and `"format"` scripts (`eslint.config.mjs`, `.prettierrc`)
- [x] Add `tsconfig.json` with `"allowJs": true`, `"checkJs": true`, `"noEmit": true` for JSDoc type checking (`npm run typecheck`)

## 3. E2E Testing & CI
- [x] Install `puppeteer-core` (`npm install -D puppeteer-core`) to enable `npm run test:e2e`
- [x] Add a CI workflow (`.github/workflows/ci.yml`) running `npm run build`, `npm run check`, `npm run lint`, `npm run typecheck`, and `npm test`

## 4. MV3 Performance & Chrome Web Store Readiness
- [x] On-demand lazy injection of `chatbot-widget.js` via `chrome.scripting.executeScript` (`injectChatbot` handler in `src/background.js`, not loaded in `manifest.json` `content_scripts`)
- [ ] Replace `<all_urls>` with `activeTab` + `optional_host_permissions` (kept `<all_urls>` in `manifest.json` because automatic `document_start` network capture requires it)

## 5. DOM Security
- [x] Add XSS-safe DOM builders (`src/popup/dom.js`), harden markdown links (`src/chatbot/markdown.js`), and convert dynamic banners/audit/storage empty states in `workspace.js`, `popup.js`, and `chatbot-widget.js`
- [ ] Gradually replace remaining `innerHTML =` template interpolations in legacy `popup.js`, `chatbot-widget.js`, and `ws-*.js` panels

## 6. STAR AGENT Chatbot (`src/chatbot-widget.js`) UI & UX
- [x] Add dockable modes: floating window, docked right-side panel (`#gcbDockBtn`), and minimized mode
- [x] Add removable context chips above the prompt input (`Active Tab`, `Selected Request`, `Page Errors`, `DOM Selection`)
- [x] Add `/` slash-command popover (`SLASH_CMDS`)
- [x] Add keyboard shortcuts (`Esc` to minimize, `↑` to edit last prompt) and `aria-label`s on icon buttons
- [x] **Operator Mode — Top Tab Switcher:** Live tab bar (`#gcbTabBar`) when Operator Mode is ON with one-click tab switching, close-tab (`×`), auto-sync (`tdmTabsUpdated`), and chat commands (`close tab`, `switch to tab`)
- [x] **Operator Mode — Interactive Element Cards:** Query `"get all dropdowns"`, `"show all buttons"`, `"show all search boxes"`, `"get all inputs"` and render inline `Click`, `Highlight`, `Fill`, and `<select>` controls directly in chat
- [x] **Operator Mode — Media, Data & API Extraction:** `"show all images"` medium-thumbnail grid with Preview lightbox / Download / Copy URL; `"show all tables"` with CSV/JSON; `"see traffic"` from captured tab network logs
- [x] **Operator Mode — Shadow DOM & Same-Origin `iframe` Traversal:** Deep element & image scanning across open `shadowRoot` and same-origin `iframe`s (`src/bg/operator-actions.js`)

## 7. Responsive UI, Design System & Live Animations
- [x] **Fluid & Container-Responsive Layout:** Added `clamp()`, `dvh`, CSS Container Queries (`@container`), and intrinsic `auto-fill` / `minmax()` grids in `workspace.css` and `chatbot-widget.js`
- [x] **Design Tokens & Theme System:** Centralized `--ease-spring`, `--dur-fast`, `--radius-card` with `prefers-color-scheme` support and logical properties
- [x] **GPU-Accelerated Transitions & Live Animations:** `transform`/`opacity` transitions, `.live-dot` pulse animation
- [x] **Reduced Motion Accessibility:** Added `@media (prefers-reduced-motion: reduce)` in `workspace.css` and `chatbot-widget.js`

## 8. Interactive JS / TypeScript Console Tab
- [x] **Console UI & Execution:** Added `Console` sidebar tab (`src/ws-console.js`) with multi-line editor, command history (`↑`/`↓`), object/JSON output, and `MAIN`-world execution via `chrome.scripting.executeScript` (`execConsoleCode`)
- [x] **TypeScript Support & Autocomplete:** Added `stripTypeScriptTypes` (`src/console/ts-strip.js`) + inline syntax suggestions (`$`, `$$`, `$lastApi`, `copy()`, `console.table()`, `fetch`)
- [x] **Daily-Used Snippet Bar:** One-click templates for DOM, API (`$lastApi`), Debug (`console.table`, `localStorage`, `performance`), and TS
- [x] **AI Console Integration:** Natural-language-to-code generator (`✨ AI Code`) and one-click **`✨ Fix with AI`** on runtime errors

## 9. Star Agent V2 — Goal-Driven Architecture (Observe → Validate → Act → Verify → Replan)
### Phase 1: Safety & Bug Fixes (Immediate)
- [x] Add zero-dependency `src/agent/policy-validator.js` (strict action allowlist, risk tiers `low`/`medium`/`high`, destructive-action detection, secret redaction, untrusted-data framing)
- [x] Fix `clickSelector` in `src/chatbot-widget.js` to enforce destructive-action confirmation before clicking (closes bypass where only `click`/`clickText` checked `isDestructive`)
- [x] Fix `allFrames: true` aggregation in `aiGetActionMap` and `aiVerifyPage` (`src/background.js`) and preserve real `frameId`
- [x] Fix `labelOf()` in `src/bg/operator-actions.js` to query `el.getRootNode()` (supports labels inside open Shadow DOMs)
- [x] Remove duplicate unreachable `aiGoForward` handler in `src/background.js`
- [x] Frame captured page text as `<untrusted_page_data>` in Operator Mode prompts (prompt-injection hardening)

### Phase 2: Semantic Observer & Closed-Loop Runner
- [x] Add `src/agent/semantic-observer.js` (snapshot-versioned semantic elements, roles, accessible names, form/validation states, redacted secret values, real `frameId`, plus recent failed API/console telemetry)
- [x] Add `src/agent/agent-loop.js` (stateful Observe → Validate → Act → Wait → Verify via DOM + API status → Replan loop with `MAX_STEPS`, `MAX_REPLANS`, Abort/Cancel support, and `chrome.storage.session` task persistence)
- [x] Wire closed-loop `runAgentLoop` directly inside `src/chatbot-widget.js` with live step progress bar & Stop button (`AbortController`)

### Phase 3: Memory, Custom Controls & Provider Structured Output
- [x] Add scoped session memory helpers (`selectedEntity`, `lastFailedApi`, `lastAction`, tab/origin scoping) inside `src/agent/agent-loop.js` (`createSessionMemory`)
- [x] Extend `pageFillField` (`src/bg/operator-actions.js`) for custom ARIA `[role="combobox"]` / `[role="listbox"]` dropdowns
- [x] Add confidence-ranked element grounding (`src/agent/element-grounder.js`) mirroring `src/content.js` locator strategies (`testid`, `id`, `aria`, `label`, `name`, `placeholder`, `text`, `css`)
- [x] Add optional JSON-schema structured-output mode in `src/bg/ai-providers.js` (and `aiCompletion` handler in `src/background.js`) with fallback to strict validated parsing for Ollama/custom endpoints

### Phase 4: Verification Suite
- [x] Add unit tests for `policy-validator.js`, `semantic-observer.js`, `agent-loop.js`, `element-grounder.js`, ARIA combobox support, and structured JSON mode (`tests/agent-v2.test.js`)
- [x] Add deterministic `/agent-v2` fixture endpoint in `tests/fixture-server.js` (shadow DOM label, ARIA combobox, destructive button, iframe, 422 → 200 API recovery flow) and verify via automated test suite
