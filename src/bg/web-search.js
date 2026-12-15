import { runZeroKeyDataTool } from './data-tools.js';

/* ── Agentic Autonomous Web Search & Page Scraper ── */
export async function fetchWebPageContent(url) {
  try {
    const res = await fetch(url, {
      headers: { 'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' }
    });
    if (!res.ok) return null;
    const html = await res.text();
    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    const title = titleMatch ? titleMatch[1].trim() : url;
    let text = html
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
      .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
      .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, ' ')
      .trim();
    return {
      title,
      uri: url,
      snippet: text.slice(0, 1200)
    };
  } catch (_) {
    return null;
  }
}

export async function performAgenticWebSearch(query, clientContext = null) {
  const sources = [];
  const q = String(query || '').trim();

  // 1. Direct URL detection in query
  const urlMatch = q.match(/https?:\/\/[^\s"'<>]+/i);
  if (urlMatch) {
    const pageData = await fetchWebPageContent(urlMatch[0]);
    if (pageData) sources.push(pageData);
  }

  // 2. Intelligent Agentic Zero-Key Multi-API Routing
  let matchedTool = null;
  if (/\b(gold|silver|platinum|bullion|xau|xag)\b/i.test(q)) matchedTool = 'gold';
  else if (/\b(air\s*quality|aqi|pm2\.5|pm10|pollution)\b/i.test(q)) matchedTool = 'airquality';
  else if (/\b(earthquake|tremor|seismic|usgs)\b/i.test(q)) matchedTool = 'usgs';
  else if (/\b(crypto|bitcoin|btc|ethereum|eth|solana|sol|doge)\b/i.test(q)) matchedTool = 'crypto';
  else if (/\b(usd|eur|inr|gbp|jpy)\s*(?:to|in)\s*(usd|eur|inr|gbp|jpy)\b/i.test(q) || /\b(fx|forex|exchange rate|currency rate)\b/i.test(q)) matchedTool = 'frankfurter';
  else if (/\b(weather|temperature|forecast|climate)\b/i.test(q)) matchedTool = 'openmeteo';
  else if (/\b(holidays?|public\s*holidays?|bank\s*holidays?)\b/i.test(q)) matchedTool = 'holidays';
  else if (/\b(country\s*info|population\s*of|capital\s*of)\s+([a-zA-Z\s]+)/i.test(q)) matchedTool = 'restcountries';
  else if (/\b(fda|drug\s*recall|adverse\s*reaction)\b/i.test(q)) matchedTool = 'openfda';
  else if (/\b(clinical\s*trials?|study\s*on)\b/i.test(q)) matchedTool = 'clinicaltrials';
  else if (/\b(arxiv|openalex|research\s*papers?|doi)\b/i.test(q)) matchedTool = 'openalex';
  else if (/\b(npm|node\s*package)\s+([a-zA-Z0-9_\-@/]+)/i.test(q)) matchedTool = 'npm';
  else if (/\b(pypi|pip\s*package|python\s*package)\s+([a-zA-Z0-9_\-]+)/i.test(q)) matchedTool = 'pypi';
  else if (/\b(cve|cisa|vulnerabilit(?:y|ies)|zero-day)\b/i.test(q)) matchedTool = 'cisa';
  else if (/\b(hacker\s*news|tech trends)\b/i.test(q)) matchedTool = 'hackernews';
  else if (/\b(world\s*bank|gdp)\b/i.test(q)) matchedTool = 'worldbank';
  else if (/\b(wikipedia|wiki)\b/i.test(q)) matchedTool = 'wikipedia';
  else if (/\b(news|headlines?|sports?|sprot|cricket|football|soccer|nba|ipl|tennis)\b/i.test(q)) matchedTool = 'news';

  if (matchedTool) {
    try {
      const toolRes = await runZeroKeyDataTool(matchedTool, q, {}, clientContext);
      if (toolRes && toolRes.text) {
        sources.push({
          title: `⚡ Live Tool: ${toolRes.tool}`,
          uri: toolRes.source,
          snippet: toolRes.text
        });
      }
    } catch (_) {}
  }

  // 3. DuckDuckGo Instant Answer API
  try {
    const cleanQ = q.replace(/https?:\/\/[^\s"'<>]+/gi, '').replace(/^\/search\s+/i, '').trim();
    if (cleanQ) {
      const ddgUrl = `https://api.duckduckgo.com/?q=${encodeURIComponent(cleanQ)}&format=json&no_html=1&skip_disambig=1`;
      const res = await fetch(ddgUrl);
      if (res.ok) {
        const data = await res.json();
        if (data.AbstractText && data.AbstractURL) {
          sources.push({
            title: data.Heading || data.AbstractSource || 'Documentation',
            uri: data.AbstractURL,
            snippet: data.AbstractText.slice(0, 350)
          });
        }
        if (Array.isArray(data.RelatedTopics)) {
          for (const topic of data.RelatedTopics) {
            if (sources.length >= 4) break;
            if (topic.Text && topic.FirstURL) {
              sources.push({
                title: topic.Text.split(' - ')[0] || 'Reference',
                uri: topic.FirstURL,
                snippet: topic.Text.slice(0, 250)
              });
            }
          }
        }
      }
    }
  } catch (_) {}

  // 4. DuckDuckGo HTML Lite scraping fallback if need more web evidence
  if (sources.length < 2) {
    try {
      const cleanQ = q.replace(/https?:\/\/[^\s"'<>]+/gi, '').trim();
      const htmlUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(cleanQ)}`;
      const res = await fetch(htmlUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0 Safari/537.36'
        }
      });
      if (res.ok) {
        const html = await res.text();
        const linkMatches = [...html.matchAll(/<a class="result__url" href="([^"]+)">/g)];
        const snippetMatches = [...html.matchAll(/<a class="result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>/g)];
        for (let i = 0; i < Math.min(linkMatches.length, 3); i++) {
          let cleanUrl = linkMatches[i][1].trim();
          if (cleanUrl.startsWith('//')) cleanUrl = 'https:' + cleanUrl;
          if (cleanUrl.includes('uddg=')) {
            try {
              const u = new URL('https://duckduckgo.com' + cleanUrl);
              cleanUrl = decodeURIComponent(u.searchParams.get('uddg') || cleanUrl);
            } catch (_) {}
          }
          const rawSnippet = snippetMatches[i] ? snippetMatches[i][1].replace(/<[^>]+>/g, '').trim() : '';
          try {
            const host = new URL(cleanUrl).hostname.replace('www.', '');
            sources.push({
              title: host,
              uri: cleanUrl,
              snippet: rawSnippet.slice(0, 250)
            });
          } catch (_) {}
        }
      }
    } catch (_) {}
  }

  return sources;
}
