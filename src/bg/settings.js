/* ── Settings defaults & URL helpers ── */
export const DEFAULT_SETTINGS = {
  maxRequests: 1000,        /* per-tab capture cap */
  maxBodyBytes: 32000,      /* per-body truncation inside the page hook */
  retentionMinutes: 0,      /* 0 = keep until cleared */
  captureDomEvents: true,
  captureErrors: true,
  captureInitiator: true,
  includeDomains: [],       /* only capture these hosts (substring match) when non-empty */
  excludeDomains: [],       /* never capture these hosts (substring match) */
  maskSensitive: false,
  aiRedactPII: true,
  aiStreaming: true,
  theme: 'system',
  onboardingDone: false,
  showInfoHints: true,
};

/** @param {string} url */
export function hostOf(url) {
  try { return new URL(url).hostname; } catch (_) { return ''; }
}
