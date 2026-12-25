# Commands & Shortcuts Reference

Quick-reference cheatsheet for developing, testing, running, and operating **TDM Web Dev Extension**.

---

## npm Scripts

| Command | Description |
|---|---|
| `npm run build` | Bundle `src/` → root `.js` (IIFE, `chrome120`), sync `ai-operator.js` & `tdm-lib.js`, regenerate `src/build-meta.js` |
| `npm run build:prod` | Minified production build |
| `npm run watch` | Incremental rebuild on save |
| `npm run format` | Format `src/**/*.js` with Prettier |
| `npm run lint` | Run ESLint across `src/` (target: 0 errors, 0 warnings) |
| `npm run typecheck` | Run `tsc -p tsconfig.json` (JSDoc checks across `src/agent`, `src/bg`, `src/popup`, `src/chatbot`, `src/console`) |
| `npm run check` | Run `node --check` on every root `.js` bundle |
| `npm test` | Run all Node unit tests (`tdm-lib`, `security-and-helpers`, `agent-v2` — 58 tests) |
| `npm run verify` | One-command gate: `build` + `check` + `typecheck` + `lint` + `test` |
| `npm run package` | Production build + package `dist/<version_name>.zip` |

## Live Chromium E2E Tests

```powershell
# PowerShell (Windows)
$env:CHROME_PATH="C:\path\to\chrome-for-testing\chrome.exe"
node tests/e2e.js
```

```bash
# Bash (macOS / Linux)
CHROME_PATH=/path/to/chromium node tests/e2e.js
```

Optional flags:
- `HEADFUL=1` — show the browser window while running
- `E2E_DEBUG=1` — print per-step playback diagnostics
- `PUPPETEER_PATH=<dir>` — override `node_modules/puppeteer-core`

## Extension Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Alt+Shift+S` | Dock or toggle Star Agent on the active tab |
| `Ctrl+K` | Open command palette |
| `Alt+1` … `Alt+9` | Switch workspace modules |
| `Ctrl+F` | Find inside response panel |
| `M` | Toggle secret masking |
| `Esc` | Close modals / minimize Star Agent |
| `↑` | Edit last prompt in Star Agent |
| `F12` → **TDM Inspector** | Open inside Chrome DevTools |

## Quick Fixture Server (Manual Testing)

```bash
node tests/fixture-server.js 4567
# Visit http://127.0.0.1:4567/          (network/XHR/shadow/iframe fixture)
# Visit http://127.0.0.1:4567/agent-v2  (Star Agent V2 shadow label + ARIA combobox + 422→200 save fixture)
```
