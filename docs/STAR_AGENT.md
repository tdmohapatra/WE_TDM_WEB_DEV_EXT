# Star Agent V2 — Developer Guide

Deep-dive guide to how Star Agent understands goals, enforces safety, interacts with pages, verifies outcomes, and recovers from errors.

---

## Architecture Overview

Star Agent combines **0-token offline deterministic parsers** (`src/ai-operator.js`) with a **goal-driven, closed-loop AI orchestration layer** (`src/agent/`):

| Module | Responsibility |
|---|---|
| `src/ai-operator.js` | Level-1 offline command splitting (`splitChainedCommands`), fill/verify/query/filter/JSONPath parsers, action-plan extraction (`parseAiActionPlan`), and saved playbooks (`BUILTIN_PLAYBOOKS`, `createPlaybookStore`) |
| `src/agent/policy-validator.js` | `ALLOWED_ACTIONS`, risk tiers (`low`/`medium`/`high`), `isDestructiveTarget`, `isSecretField`, `redactSecretValue`, `wrapUntrustedPageData`, `validateAction`, `validateActionPlan` |
| `src/agent/semantic-observer.js` | `mergeActionMapFrames` / `mergeVerifyFrames` (all frames + real `frameId`), `buildSemanticSnapshot`, `isSnapshotStale`, `formatSnapshotForPrompt` |
| `src/agent/element-grounder.js` | Confidence-ranked target matching (`scoreElementCandidate`, `groundTargetElement`) with `execute` (`≥0.90`), `reobserve` (`0.70–0.89`), and `clarify` (`<0.70` or close runner-up) decisions |
| `src/agent/agent-loop.js` | `runAgentLoop`, `verifyStepResult`, `isSafeToReplan`, `sanitizeFailedApiForReplan`, `createSessionMemory` |
| `src/bg/operator-actions.js` | Self-contained in-page primitives executed via `chrome.scripting.executeScript({ func })` (`pageQueryElements`, `pageFillField` with Shadow DOM + ARIA combobox/listbox support, `pageElementAction`, `pageRunFullAudit`, etc.) |
| `src/bg/ai-providers.js` | Multi-provider adapter (Gemini, Groq, OpenAI, Copilot/Azure, Ollama, custom) with optional `jsonMode` / `responseSchema` structured output and fallback |
| `src/chatbot-widget.js` | Shadow DOM chat UI, voice I/O, live step progress bar, **Stop** (`AbortController`), confirmation cards, and compact minimized chat bar |

---

## Execution & Recovery Loop

1. **Observe:** Collect interactive elements (`aiGetActionMap`, all frames) and visible inputs (`operatorQueryElements`), redacting secret/password values and wrapping page text inside `<untrusted_page_data>`.
2. **Validate:** Run every step through `validateAction`. Disallowed actions are blocked; destructive or sensitive targets trigger `pendingClickConfirm` approval cards across **all** click paths (`click`, `clickText`, `clickSelector`).
3. **Act & Wait:** Execute via `operator-actions.js` and wait for `aiWaitForReady` (`fetch`/`XHR` idle + DOM mutation settle).
4. **Two-Level Verify (`verifyStepResult`):**
   - Action level: DOM read-back (`filled.verified`) and execution status.
   - Network level: detect newly triggered `4xx`/`5xx` or network errors from `getAPIs`.
5. **Controlled Auto-Replan (`maxReplans: 2`, separate `maxSteps` cap):**
   - Allowed **only** for safe, deterministic failures (DOM mismatch, element missing, `400`/`404`/`409`/`422`).
   - **Never** auto-retries high-risk actions, `replay_api`, `navigate`, or uncertain `5xx`/timeout outcomes.
   - Strips query secrets, emails, card numbers, and full response bodies via `sanitizeFailedApiForReplan`.
   - Halts immediately if the replanner proposes the exact same failed action again (`failedFingerprints`).

---

## Hard Platform Limits

- Cannot access `chrome://`, `edge://`, or Chrome Web Store pages.
- Cannot traverse closed Shadow DOMs (`attachShadow({ mode: 'closed' })`).
- Cannot inject into cross-origin sandboxed iframes that forbid scripting.
- Cannot interact directly with Canvas/WebGL UIs without DOM/ARIA metadata.
- Never bypasses CAPTCHAs or anti-bot challenges.
