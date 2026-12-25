/* ── Star Agent V2: Controlled External API Connector Registry ──
   Registers ONLY existing connectors implemented in src/bg/data-tools.js and src/bg/web-search.js.
   Blocks arbitrary internet endpoints and enforces Offline / noNetwork policies. */

export const API_CONNECTORS = Object.freeze([
  {
    id: 'cisa',
    provider: 'CISA KEV Catalog',
    allowedDomains: ['www.cisa.gov'],
    operations: ['lookup_kev'],
    auth: 'none',
    permissions: ['network'],
    rateLimitPerMin: 10,
    timeoutMs: 8000,
    retryable: true,
    sensitiveDataPolicy: 'no_credentials_no_pii',
  },
  {
    id: 'wikipedia',
    provider: 'Wikipedia REST API',
    allowedDomains: ['en.wikipedia.org'],
    operations: ['summary'],
    auth: 'none',
    permissions: ['network'],
    rateLimitPerMin: 20,
    timeoutMs: 6000,
    retryable: true,
    sensitiveDataPolicy: 'no_credentials_no_pii',
  },
  {
    id: 'hackernews',
    provider: 'Hacker News Algolia',
    allowedDomains: ['hn.algolia.com'],
    operations: ['search_stories'],
    auth: 'none',
    permissions: ['network'],
    rateLimitPerMin: 20,
    timeoutMs: 6000,
    retryable: true,
    sensitiveDataPolicy: 'no_credentials_no_pii',
  },
  {
    id: 'frankfurter',
    provider: 'Frankfurter FX API',
    allowedDomains: ['api.frankfurter.app'],
    operations: ['exchange_rate'],
    auth: 'none',
    permissions: ['network'],
    rateLimitPerMin: 30,
    timeoutMs: 6000,
    retryable: true,
    sensitiveDataPolicy: 'no_credentials_no_pii',
  },
  {
    id: 'crypto',
    provider: 'Coinbase Spot API',
    allowedDomains: ['api.coinbase.com'],
    operations: ['spot_price'],
    auth: 'none',
    permissions: ['network'],
    rateLimitPerMin: 20,
    timeoutMs: 6000,
    retryable: true,
    sensitiveDataPolicy: 'no_credentials_no_pii',
  },
  {
    id: 'gold',
    provider: 'Gold API',
    allowedDomains: ['api.gold-api.com', 'api.frankfurter.app'],
    operations: ['metal_price'],
    auth: 'none',
    permissions: ['network'],
    rateLimitPerMin: 20,
    timeoutMs: 6000,
    retryable: true,
    sensitiveDataPolicy: 'no_credentials_no_pii',
  },
  {
    id: 'openmeteo',
    provider: 'Open-Meteo Weather',
    allowedDomains: ['geocoding-api.open-meteo.com', 'api.open-meteo.com'],
    operations: ['forecast'],
    auth: 'none',
    permissions: ['network'],
    rateLimitPerMin: 30,
    timeoutMs: 6000,
    retryable: true,
    sensitiveDataPolicy: 'no_credentials_no_pii',
  },
  {
    id: 'airquality',
    provider: 'Open-Meteo Air Quality',
    allowedDomains: ['geocoding-api.open-meteo.com', 'air-quality-api.open-meteo.com'],
    operations: ['aqi'],
    auth: 'none',
    permissions: ['network'],
    rateLimitPerMin: 20,
    timeoutMs: 6000,
    retryable: true,
    sensitiveDataPolicy: 'no_credentials_no_pii',
  },
  {
    id: 'usgs',
    provider: 'USGS Earthquakes',
    allowedDomains: ['earthquake.usgs.gov'],
    operations: ['recent_events'],
    auth: 'none',
    permissions: ['network'],
    rateLimitPerMin: 15,
    timeoutMs: 6000,
    retryable: true,
    sensitiveDataPolicy: 'no_credentials_no_pii',
  },
  {
    id: 'worldbank',
    provider: 'World Bank API',
    allowedDomains: ['api.worldbank.org'],
    operations: ['indicator'],
    auth: 'none',
    permissions: ['network'],
    rateLimitPerMin: 15,
    timeoutMs: 8000,
    retryable: true,
    sensitiveDataPolicy: 'no_credentials_no_pii',
  },
  {
    id: 'restcountries',
    provider: 'REST Countries',
    allowedDomains: ['restcountries.com'],
    operations: ['country_info'],
    auth: 'none',
    permissions: ['network'],
    rateLimitPerMin: 20,
    timeoutMs: 6000,
    retryable: true,
    sensitiveDataPolicy: 'no_credentials_no_pii',
  },
  {
    id: 'holidays',
    provider: 'Nager.Date Public Holidays',
    allowedDomains: ['date.nager.at'],
    operations: ['public_holidays'],
    auth: 'none',
    permissions: ['network'],
    rateLimitPerMin: 20,
    timeoutMs: 6000,
    retryable: true,
    sensitiveDataPolicy: 'no_credentials_no_pii',
  },
  {
    id: 'fda',
    provider: 'openFDA Drug Events',
    allowedDomains: ['api.fda.gov'],
    operations: ['drug_events'],
    auth: 'none',
    permissions: ['network'],
    rateLimitPerMin: 10,
    timeoutMs: 8000,
    retryable: true,
    sensitiveDataPolicy: 'no_credentials_no_pii',
  },
  {
    id: 'news',
    provider: 'NewsAPI / Google News RSS / Reddit',
    allowedDomains: ['newsapi.org', 'news.google.com', 'www.reddit.com'],
    operations: ['headlines', 'search'],
    auth: 'optional_api_key',
    permissions: ['network'],
    rateLimitPerMin: 10,
    timeoutMs: 8000,
    retryable: true,
    sensitiveDataPolicy: 'no_credentials_no_pii',
  },
]);

const CONNECTOR_MAP = new Map(API_CONNECTORS.map((c) => [c.id, c]));

/** @param {string} id */
export function getConnector(id) {
  return CONNECTOR_MAP.get(String(id || '').toLowerCase()) || null;
}

/**
 * Enforce connector registration, allowed domains, and Offline / noNetwork rules.
 * @param {string} id
 * @param {{ mode?: 'hybrid' | 'offline' | 'ai', noNetwork?: boolean, targetUrl?: string }} [ctx]
 * @returns {{ ok: boolean, allowed: boolean, reason?: string, connector?: any }}
 */
export function isConnectorAllowed(id, ctx = {}) {
  const conn = getConnector(id);
  if (!conn) {
    return { ok: false, allowed: false, reason: `Unregistered external connector: "${id}"` };
  }
  if (ctx.noNetwork || ctx.mode === 'offline') {
    return { ok: false, allowed: false, reason: `External connector "${conn.id}" blocked in ${ctx.noNetwork ? 'no-network' : 'offline'} mode` };
  }
  if (ctx.targetUrl) {
    try {
      const host = new URL(ctx.targetUrl).hostname.toLowerCase();
      const okHost = conn.allowedDomains.some((d) => host === d.toLowerCase());
      if (!okHost) {
        return { ok: false, allowed: false, reason: `Domain "${host}" is not allowed for connector "${conn.id}"` };
      }
    } catch (_) {
      return { ok: false, allowed: false, reason: `Invalid targetUrl for connector "${conn.id}"` };
    }
  }
  return { ok: true, allowed: true, connector: conn };
}
