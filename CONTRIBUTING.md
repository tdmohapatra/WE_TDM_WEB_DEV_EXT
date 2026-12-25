# Contributing to TDM Web Dev Extension

Quick guide for setting up, editing, building, formatting, testing, and releasing **TDM Web Dev Extension (`TDM-WEB_DEV_EXT_V.1.3`)**.

---

## 1. Prerequisites

- **Node.js 22+** (CI runs on Node 22 with Node 24-native GitHub Actions)
- **Chrome for Testing / Chromium** (optional, required only for `tests/e2e.js` because branded Google Chrome ≥ 137 ignores `--load-extension`)

```bash
npm ci
```

---

## 2. Where to Edit

- **Edit source files under `src/`** — never edit generated root bundles (`background.js`, `chatbot-widget.js`, `popup.js`, `content.js`, `injected.js`, `workspace.js`, `ws-*.js`, `devtools.js`) directly.
- **Shared UMD libraries:** `src/ai-operator.js` and `src/tdm-lib.js` are synced verbatim to root `ai-operator.js` and `tdm-lib.js` by `npm run build` (checked by `tests/security-and-helpers.test.js`).
- **Auto-generated metadata:** `src/build-meta.js` is overwritten on every build.
- **Zero runtime dependencies:** Do not add runtime `dependencies` to `package.json`; keep extension bundles lean and self-contained.

---

## 3. Critical Chrome MV3 Coding Rules

1. **`chrome.scripting.executeScript({ func })` must be self-contained.**
   Chrome serializes `func.toString()` and injects **only that function** into the target tab. Never reference module-level helper functions outside `func` (doing so throws `ReferenceError` at runtime in Chromium).
2. **Never trust webpage content in LLM prompts.**
   Always wrap DOM text/elements/inputs with `wrapUntrustedPageData(...)` (`src/agent/policy-validator.js`) and redact secrets via `redactSecretValue(...)`.
3. **Gate destructive actions on every click path.**
   Route `click`, `clickText`, and `clickSelector` through `validateAction` / `isDestructiveTarget` before execution.
4. **Do not rely on volatile service-worker globals for durability.**
   Persist captured requests in IndexedDB (`src/bg/indexeddb.js`) and scoped agent state/memory in `chrome.storage.session` (`createSessionMemory`).
5. **Respect `npm run typecheck` and `npm run lint`.**
   Add JSDoc annotations in `src/agent/*.js`, `src/bg/*.js`, `src/popup/*.js`, `src/chatbot/*.js`, and `src/console/*.js`. Keep `npm run lint` at **0 errors, 0 warnings**.

---

## 4. Standard Workflow: Format → Build → Verify → E2E

```bash
# 1. Format modified source files
npm run format

# 2. Full local check (build + syntax check + typecheck + lint + unit tests)
npm run verify

# 3. Live Chromium end-to-end suite (123 checks)
CHROME_PATH="<path-to-chromium-or-chrome-for-testing>" node tests/e2e.js

# 4. Production minified build + packaged ZIP (dist/TDM-WEB_DEV_EXT_V.1.3.zip)
npm run package
```

---

## 5. Versioning & Release Process

1. In `manifest.json`:
   - `version` **must** remain 1–4 dot-separated integers (e.g. `1.0.0`, `1.1.0`) — Chrome rejects strings here.
   - `version_name` holds the human-readable display string (e.g. `TDM-WEB_DEV_EXT_V.1.3`) and is also used by `scripts/pack.mjs` to name the release ZIP.
2. Update `package.json` `version`, `CHANGELOG.md`, and run `npm run verify` + live E2E.
3. Commit, tag (`TDM-WEB_DEV_EXT_V.x.y`), and push both `main` and the tag:
   ```bash
   git tag -f TDM-WEB_DEV_EXT_V.1.3
   git push origin main
   git push origin TDM-WEB_DEV_EXT_V.1.3
   ```
   GitHub Actions (`.github/workflows/ci.yml`) automatically runs `verify → package → release`.
