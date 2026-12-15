/* ── Autonomous Zero-Key Data Tools & Live Connectors ── */

const NEWS_TYPO_MAP = [
  [/\bsprots?\b/gi, 'sports'],
  [/\bspors\b/gi, 'sports'],
  [/\bcrickte\b/gi, 'cricket'],
  [/\bfootbal\b/gi, 'football'],
  [/\btehc\b/gi, 'tech'],
  [/\bnew\s+(?=related\s+to|headlines|about|today|sport|sports)/gi, 'news '],
];

/**
 * Normalize common news typos and extract a clean search topic from natural-language prompts.
 * @param {string} rawQuery
 * @returns {string}
 */
export function extractNewsQueryTopic(rawQuery) {
  let s = String(rawQuery || '').trim();
  for (const [re, rep] of NEWS_TYPO_MAP) s = s.replace(re, rep);
  s = s
    .replace(/^\/(?:news|sports?)\b/i, '')
    .replace(/\b(?:today'?s?|todays|latest|current|breaking|recent|top|show|get|give|tell|me|related\s+to|related|headlines?|news|new|about|for|of|on|in|to|the)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return s || 'top headlines';
}

/**
 * Parse RSS/Atom <item> blocks into clean headline objects.
 * @param {string} xmlText
 * @param {number} [limit]
 * @returns {Array<{ title: string, link: string, pubDate: string, source: string }>}
 */
export function parseRssHeadlines(xmlText, limit = 8) {
  const xml = String(xmlText || '');
  const decode = (v) =>
    String(v || '')
      .replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/i, '$1')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .trim();
  const items = [];
  const itemMatches = xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi);
  for (const m of itemMatches) {
    if (items.length >= limit) break;
    const block = m[1];
    const title = decode(block.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '');
    const link = decode(block.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1] || '');
    const pubDate = decode(block.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i)?.[1] || '');
    const source = decode(block.match(/<source[^>]*>([\s\S]*?)<\/source>/i)?.[1] || '');
    if (title && /^https?:\/\//i.test(link)) {
      items.push({ title, link, pubDate, source });
    }
  }
  return items;
}

export async function runZeroKeyDataTool(tool, query = '', params = {}, clientContext = null) {
  const q = String(query || '').trim();

  /* -1. Live Zero-Key News & Sports Headlines (Google News RSS -> Reddit JSON -> NewsAPI if configured) */
  if (tool === 'news' || tool === 'sports') {
    const topic = params.topic || (tool === 'sports' && !/\bsport/i.test(q) ? 'sports' : extractNewsQueryTopic(q));
    const isTop = topic === 'top headlines';
    const articles = [];

    // Try optional NewsAPI if configured by user first
    try {
      const cfg = await new Promise((r) => chrome.storage.local.get('app_ai_config_v3', (d) => r(d.app_ai_config_v3 || {})));
      const newsKey = cfg?.connectorKeys?.newsApi;
      if (newsKey) {
        const nUrl = `https://newsapi.org/v2/top-headlines?q=${encodeURIComponent(topic)}&pageSize=6&apiKey=${encodeURIComponent(newsKey.trim())}`;
        const nRes = await fetch(nUrl);
        if (nRes.ok) {
          const nd = await nRes.json();
          for (const a of (nd.articles || []).slice(0, 6)) {
            if (a.title && a.url) {
              articles.push({
                title: a.title,
                link: a.url,
                pubDate: a.publishedAt || '',
                source: a.source?.name || 'NewsAPI',
              });
            }
          }
        }
      }
    } catch (_) {}

    // Primary Zero-Key Live Source: Google News RSS
    if (!articles.length) {
      try {
        const rssUrl = isTop
          ? 'https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en'
          : `https://news.google.com/rss/search?q=${encodeURIComponent(`${topic} when:2d`)}&hl=en-US&gl=US&ceid=US:en`;
        const rssRes = await fetch(rssUrl);
        if (rssRes.ok) {
          const xml = await rssRes.text();
          articles.push(...parseRssHeadlines(xml, 7));
        }
      } catch (_) {}
    }

    // Fallback Zero-Key Source: Reddit Live Search JSON
    if (!articles.length) {
      try {
        const rdUrl = `https://www.reddit.com/search.json?q=${encodeURIComponent(isTop ? 'worldnews' : topic)}&sort=new&t=day&limit=6`;
        const rdRes = await fetch(rdUrl);
        if (rdRes.ok) {
          const rd = await rdRes.json();
          for (const child of rd?.data?.children || []) {
            const p = child?.data;
            if (p?.title && p?.permalink) {
              articles.push({
                title: p.title,
                link: p.url && /^https?:\/\//i.test(p.url) ? p.url : `https://www.reddit.com${p.permalink}`,
                pubDate: p.created_utc ? new Date(p.created_utc * 1000).toUTCString() : '',
                source: p.subreddit_name_prefixed || 'Reddit',
              });
            }
          }
        }
      } catch (_) {}
    }

    if (articles.length) {
      const top = articles.slice(0, 6);
      const lines = top.map((a, idx) => {
        const src = a.source ? ` *(${a.source})*` : '';
        const when = a.pubDate ? ` — \`${a.pubDate.replace(/\s+GMT$/i, '')}\`` : '';
        return `${idx + 1}. **[${a.title}](${a.link})**${src}${when}`;
      });
      return {
        tool: 'Live News Feed',
        source: `https://news.google.com/search?q=${encodeURIComponent(topic)}`,
        data: top,
        text: `### 📰 Live News: ${topic.toUpperCase()}\n\n${lines.join('\n')}`,
      };
    }
  }

  /* 0. Live Cryptocurrency Spot Prices (Zero-Key Coinbase / CoinGecko) */
  if (tool === 'crypto' || tool === 'coingecko' || tool === 'bitcoin') {
    let coins = ['BTC', 'ETH'];
    if (/\bsolana\b|\bsol\b/i.test(q)) coins.push('SOL');
    if (/\bdogecoin\b|\bdoge\b/i.test(q)) coins.push('DOGE');
    if (/\bxrp\b|\bripple\b/i.test(q)) coins.push('XRP');

    const cryptoResults = [];
    for (const c of coins) {
      try {
        const [usdRes, inrRes] = await Promise.all([
          fetch(`https://api.coinbase.com/v2/prices/${c}-USD/spot`).then(r => r.json()).catch(() => null),
          fetch(`https://api.coinbase.com/v2/prices/${c}-INR/spot`).then(r => r.json()).catch(() => null)
        ]);
        const usdPrice = usdRes?.data?.amount ? parseFloat(usdRes.data.amount) : null;
        const inrPrice = inrRes?.data?.amount ? parseFloat(inrRes.data.amount) : null;
        if (usdPrice !== null) {
          cryptoResults.push({
            coin: c,
            usd: usdPrice,
            inr: inrPrice || (usdPrice * 86.5)
          });
        }
      } catch (_) {}
    }

    if (cryptoResults.length > 0) {
      const textList = cryptoResults.map(r => `• **${r.coin}**: $${r.usd.toLocaleString('en-US', { maximumFractionDigits: 2 })} USD / ₹${Math.round(r.inr).toLocaleString('en-IN')} INR`).join('\n');
      return {
        tool: 'Crypto Market Rates',
        source: 'https://api.coinbase.com',
        data: cryptoResults,
        text: `Live Cryptocurrency Spot Prices:\n${textList}`
      };
    }
  }

  /* 0. Live Gold, Silver & Precious Metals Spot Price (Zero-Key) */
  if (tool === 'gold' || tool === 'metals' || tool === 'commodity') {
    let symbol = 'XAU';
    if (/\bsilver\b/i.test(q) || /\bxag\b/i.test(q)) symbol = 'XAG';
    else if (/\bplatinum\b/i.test(q) || /\bxpt\b/i.test(q)) symbol = 'XPT';

    const goldUrl = `https://api.gold-api.com/price/${symbol}`;
    const res = await fetch(goldUrl);
    if (!res.ok) throw new Error(`Gold API error HTTP ${res.status}`);
    const gData = await res.json();
    const priceUSD = parseFloat(gData.price);

    let inrRate = 86.5;
    try {
      const fxRes = await fetch('https://api.frankfurter.app/latest?from=USD&to=INR');
      if (fxRes.ok) {
        const fxData = await fxRes.json();
        if (fxData.rates?.INR) inrRate = parseFloat(fxData.rates.INR);
      }
    } catch (_) {}

    const TROY_OZ_TO_GRAMS = 31.1034768;
    const pricePerOzUSD = priceUSD;
    const pricePerOzINR = pricePerOzUSD * inrRate;
    const pricePerGramINR24K = pricePerOzINR / TROY_OZ_TO_GRAMS;
    const pricePer10gINR24K = pricePerGramINR24K * 10;
    const pricePer10gINR22K = pricePer10gINR24K * (22 / 24);

    const metalName = gData.name || (symbol === 'XAU' ? 'Gold' : symbol === 'XAG' ? 'Silver' : 'Platinum');
    const updatedAt = gData.updatedAt || new Date().toISOString();

    const text = `Live ${metalName} Spot Market Price (${updatedAt}):\n` +
      `• Global Spot Price: $${pricePerOzUSD.toFixed(2)} USD per troy ounce\n` +
      `• In INR (USD/INR @ ₹${inrRate.toFixed(2)}):\n` +
      `  - 24K (99.9% Pure): ₹${pricePer10gINR24K.toLocaleString('en-IN', { maximumFractionDigits: 0 })} per 10g (₹${pricePerGramINR24K.toFixed(1)} / gram)\n` +
      `  - 22K (Jewellery Standard): ₹${pricePer10gINR22K.toLocaleString('en-IN', { maximumFractionDigits: 0 })} per 10g (₹${(pricePerGramINR24K * 22 / 24).toFixed(1)} / gram)\n` +
      `  - Spot Ounce: ₹${pricePerOzINR.toLocaleString('en-IN', { maximumFractionDigits: 0 })}\n` +
      `Note: Local retail jewellery rates in India may vary with 3% GST and store making charges.`;

    return {
      tool: `${metalName} Spot Price`,
      source: 'https://gold-api.com',
      data: {
        metal: metalName,
        symbol,
        priceUSD: pricePerOzUSD,
        inrRate,
        pricePer10g24K_INR: pricePer10gINR24K,
        pricePer10g22K_INR: pricePer10gINR22K,
        pricePerGram24K_INR: pricePerGramINR24K,
        updatedAt
      },
      text
    };
  }

  /* 1. Frankfurter Live FX & Currency Conversion (Zero-Key) */
  if (tool === 'frankfurter' || tool === 'fx') {
    let from = params.from || 'USD';
    let to = params.to || 'INR';
    let amount = params.amount || null;

    const fxMatch = q.match(/(\d+(?:\.\d+)?)\s*([A-Za-z]{3})\s*(?:to|in|into)\s*([A-Za-z]{3})/i)
      || q.match(/([A-Za-z]{3})\s*(?:to|in|into)\s*([A-Za-z]{3})/i);

    if (fxMatch) {
      if (fxMatch.length === 4) {
        amount = parseFloat(fxMatch[1]);
        from = fxMatch[2].toUpperCase();
        to = fxMatch[3].toUpperCase();
      } else if (fxMatch.length === 3) {
        from = fxMatch[1].toUpperCase();
        to = fxMatch[2].toUpperCase();
      }
    }

    const url = `https://api.frankfurter.app/latest?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Frankfurter FX error HTTP ${res.status}`);
    const data = await res.json();
    const rate = data.rates?.[to];
    if (rate === undefined) throw new Error(`Rate not available for ${from} -> ${to}`);

    let text = `Live FX Rate (${data.date}): 1 ${from} = ${rate} ${to}.`;
    if (amount) {
      const converted = (amount * rate).toFixed(2);
      text = `Live FX Rate (${data.date}): ${amount} ${from} = ${converted} ${to} (Rate: 1 ${from} = ${rate} ${to}).`;
    }

    return {
      tool: 'Frankfurter FX',
      source: 'https://www.frankfurter.app',
      data: { date: data.date, from, to, rate, amount, result: amount ? (amount * rate).toFixed(2) : rate },
      text
    };
  }

  /* 2. Open-Meteo Global Weather & Climate (Zero-Key) */
  if (tool === 'openmeteo' || tool === 'weather') {
    let city = params.city || '';
    if (!city) {
      const match = q.match(/(?:weather|temperature|forecast|climate)\s*(?:in|at|for)?\s*([a-zA-Z\s]+)/i)
        || q.match(/^\/weather\s*(.+)/i);
      city = match ? match[1].replace(/^(in|at|for)\s+/i, '').trim() : 'Bengaluru';
    }
    if (!city) city = 'Bengaluru';

    const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`;
    const geoRes = await fetch(geoUrl);
    if (!geoRes.ok) throw new Error(`Geocoding error HTTP ${geoRes.status}`);
    const geoData = await geoRes.json();
    const loc = geoData.results?.[0];
    if (!loc) throw new Error(`Location "${city}" not found.`);

    const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min&timezone=auto`;
    const wRes = await fetch(weatherUrl);
    if (!wRes.ok) throw new Error(`Weather fetch error HTTP ${wRes.status}`);
    const wData = await wRes.json();

    const cur = wData.current || {};
    const daily = wData.daily || {};
    const code = cur.weather_code ?? 0;
    const condMap = {
      0: 'Clear sky ☀️', 1: 'Mainly clear 🌤️', 2: 'Partly cloudy ⛅', 3: 'Overcast ☁️',
      45: 'Fog 🌫️', 48: 'Depositing rime fog', 51: 'Light drizzle 🌦️', 53: 'Moderate drizzle 🌦️',
      55: 'Dense drizzle 🌧️', 61: 'Slight rain 🌧️', 63: 'Moderate rain 🌧️', 65: 'Heavy rain ⛈️',
      71: 'Slight snow 🌨️', 73: 'Moderate snow 🌨️', 75: 'Heavy snow ❄️', 80: 'Rain showers 🌦️',
      95: 'Thunderstorm ⚡', 96: 'Thunderstorm with hail ⛈️'
    };
    const condition = condMap[code] || 'Fair';
    const temp = cur.temperature_2m;
    const hum = cur.relative_humidity_2m;
    const wind = cur.wind_speed_10m;
    const maxT = daily.temperature_2m_max?.[0] ?? temp;
    const minT = daily.temperature_2m_min?.[0] ?? temp;

    return {
      tool: 'Open-Meteo Weather',
      source: `https://open-meteo.com`,
      data: { city: loc.name, country: loc.country, temp, humidity: hum, wind, condition, maxT, minT },
      text: `Live Weather for ${loc.name}, ${loc.country || ''}: ${condition}, Temperature ${temp}°C, Humidity ${hum}%, Wind ${wind} km/h (Day High: ${maxT}°C, Low: ${minT}°C).`
    };
  }

  /* 3. Hacker News Tech Trends & Discussions (Zero-Key) */
  if (tool === 'hackernews' || tool === 'hn') {
    let topic = params.topic || '';
    if (!topic) {
      const match = q.match(/^\/hn\s*(.*)/i);
      topic = match ? match[1].trim() : '';
    }
    const hnUrl = topic
      ? `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(topic)}&tags=story&hitsPerPage=5`
      : `https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=5`;

    const res = await fetch(hnUrl);
    if (!res.ok) throw new Error(`Hacker News error HTTP ${res.status}`);
    const data = await res.json();
    const hits = (data.hits || []).slice(0, 5).map(h => ({
      title: h.title,
      url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
      points: h.points || 0,
      comments: h.num_comments || 0,
      author: h.author
    }));

    const textList = hits.map((h, i) => `${i + 1}. [${h.title}](${h.url}) (${h.points} pts, ${h.comments} comments by ${h.author})`).join('\n');
    return {
      tool: 'Hacker News Trends',
      source: 'https://news.ycombinator.com',
      data: hits,
      text: `Top Hacker News Stories:\n${textList}`
    };
  }

  /* 4. Wikipedia Real-Time Knowledge & Summary (Zero-Key) */
  if (tool === 'wikipedia' || tool === 'wiki') {
    let topic = params.topic || '';
    if (!topic) {
      const match = q.match(/^\/wiki\s*(.+)/i) || q.match(/according to wikipedia\s*(?:about)?\s*(.+)/i) || q.match(/(?:who|what|where)\s+(?:is|are|was|were)\s+([^?]+)/i);
      topic = match ? match[1].trim() : q;
    }
    const cleanTopic = topic.replace(/[\s_]+/g, '_');
    const wikiUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleanTopic)}`;
    const res = await fetch(wikiUrl);
    if (!res.ok) throw new Error(`Wikipedia error HTTP ${res.status}`);
    const data = await res.json();

    return {
      tool: 'Wikipedia Reference',
      source: data.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encodeURIComponent(cleanTopic)}`,
      data: { title: data.title, description: data.description, extract: data.extract },
      text: `Wikipedia (${data.title} - ${data.description || 'Reference'}):\n${data.extract}`
    };
  }

  /* 5. CISA Known Exploited Vulnerabilities (Zero-Key) */
  if (tool === 'cisa' || tool === 'cve' || tool === 'security') {
    const url = 'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json';
    const res = await fetch(url);
    if (!res.ok) throw new Error(`CISA KEV error HTTP ${res.status}`);
    const data = await res.json();
    const count = data.count || data.vulnerabilities?.length || 0;
    const latest5 = (data.vulnerabilities || []).slice(-5).reverse().map(v => ({
      cveID: v.cveID,
      vendor: v.vendorProject,
      product: v.product,
      name: v.vulnerabilityName,
      dateAdded: v.dateAdded,
      action: v.requiredAction
    }));

    const textList = latest5.map(v => `• **${v.cveID}** (${v.vendor} ${v.product}): ${v.name} (Added: ${v.dateAdded})`).join('\n');
    return {
      tool: 'CISA Known Exploited Vulnerabilities',
      source: 'https://www.cisa.gov/known-exploited-vulnerabilities-catalog',
      data: { totalCatalogCount: count, latest: latest5 },
      text: `Latest Active Security Vulnerabilities (CISA KEV Catalog - Total: ${count}):\n${textList}`
    };
  }

  /* 6. World Bank Global Economic Indicators (Zero-Key) */
  if (tool === 'worldbank' || tool === 'economy') {
    let country = params.country || 'IND';
    let indicator = params.indicator || 'NY.GDP.MKTP.CD';

    const match = q.match(/(?:for|of|in)\s+([a-zA-Z]+)/i);
    if (match) {
      const name = match[1].toLowerCase();
      if (name.includes('india')) country = 'IND';
      else if (name.includes('usa') || name.includes('america')) country = 'USA';
      else if (name.includes('china')) country = 'CHN';
      else if (name.includes('germany')) country = 'DEU';
      else if (name.includes('uk') || name.includes('britain')) country = 'GBR';
      else if (name.includes('japan')) country = 'JPN';
    }

    const url = `https://api.worldbank.org/v2/country/${encodeURIComponent(country)}/indicator/${encodeURIComponent(indicator)}?format=json`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`World Bank error HTTP ${res.status}`);
    const data = await res.json();
    const items = (data[1] || []).filter(item => item.value !== null).slice(0, 3);
    if (items.length === 0) throw new Error(`No recent data from World Bank for ${country}`);

    const latest = items[0];
    const prev = items[1] || items[0];
    const text = `World Bank Indicator (${latest.indicator?.value || 'Indicator'}) for ${latest.country?.value || country}: ${latest.date} = ${Number(latest.value).toLocaleString()} (Prior year ${prev.date} = ${Number(prev.value).toLocaleString()}).`;

    return {
      tool: 'World Bank Open Data',
      source: `https://data.worldbank.org/country/${country.toLowerCase()}`,
      data: items,
      text
    };
  }

  /* 7. Open-Meteo Air Quality & Pollution (Zero-Key) */
  if (tool === 'airquality' || tool === 'aqi') {
    let lat = params.latitude || clientContext?.latitude || 12.9716;
    let lon = params.longitude || clientContext?.longitude || 77.5946;
    let locationLabel = params.city || clientContext?.city || 'Local Location';

    const cityMatch = q.match(/(?:air\s*quality|aqi|pollution)\s*(?:in|at|for)?\s*([a-zA-Z\s]+)/i);
    if (cityMatch && cityMatch[1].trim()) {
      const cityName = cityMatch[1].replace(/^(in|at|for)\s+/i, '').trim();
      const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityName)}&count=1&language=en&format=json`;
      const gRes = await fetch(geoUrl).catch(() => null);
      if (gRes && gRes.ok) {
        const gd = await gRes.json();
        if (gd.results?.[0]) {
          lat = gd.results[0].latitude;
          lon = gd.results[0].longitude;
          locationLabel = `${gd.results[0].name}, ${gd.results[0].country || ''}`;
        }
      }
    }

    const aqUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=pm10,pm2_5,european_aqi`;
    const res = await fetch(aqUrl);
    if (!res.ok) throw new Error(`Air Quality error HTTP ${res.status}`);
    const data = await res.json();
    const cur = data.current || {};
    const pm25 = cur.pm2_5 ?? 'N/A';
    const pm10 = cur.pm10 ?? 'N/A';
    const aqi = cur.european_aqi ?? 'N/A';

    let aqiDesc = 'Good';
    if (aqi > 80) aqiDesc = 'Very Poor / Hazardous ⚠️';
    else if (aqi > 60) aqiDesc = 'Poor 😷';
    else if (aqi > 40) aqiDesc = 'Moderate 😐';
    else if (aqi > 20) aqiDesc = 'Fair 🌤️';

    return {
      tool: 'Open-Meteo Air Quality',
      source: 'https://open-meteo.com/en/docs/air-quality-api',
      data: { location: locationLabel, pm2_5: pm25, pm10, aqi, aqiDesc },
      text: `Live Air Quality for ${locationLabel}: Index ${aqi} (${aqiDesc}). PM2.5 = ${pm25} µg/m³, PM10 = ${pm10} µg/m³.`
    };
  }

  /* 8. USGS Real-Time Earthquakes (Zero-Key) */
  if (tool === 'usgs' || tool === 'earthquake') {
    const url = 'https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&limit=5&orderby=time';
    const res = await fetch(url);
    if (!res.ok) throw new Error(`USGS error HTTP ${res.status}`);
    const data = await res.json();
    const list = (data.features || []).slice(0, 5).map(f => ({
      title: f.properties?.title || 'Earthquake',
      mag: f.properties?.mag,
      place: f.properties?.place,
      time: new Date(f.properties?.time || Date.now()).toUTCString(),
      url: f.properties?.url
    }));

    const textList = list.map(e => `• **${e.title}** (${e.time}) [USGS details](${e.url})`).join('\n');
    return {
      tool: 'USGS Real-Time Earthquakes',
      source: 'https://earthquake.usgs.gov',
      data: list,
      text: `Recent Global Earthquakes (Latest 5 Events - USGS):\n${textList}`
    };
  }

  /* 9. REST Countries Global Data (Zero-Key) */
  if (tool === 'restcountries' || tool === 'country') {
    let name = params.name || '';
    if (!name) {
      const match = q.match(/(?:country|about|in|of)\s+([a-zA-Z\s]+)/i);
      name = match ? match[1].trim() : 'India';
    }
    const url = `https://restcountries.com/v3.1/name/${encodeURIComponent(name)}?fullText=false`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`REST Countries HTTP ${res.status}`);
    const data = await res.json();
    const c = data[0] || {};
    const commonName = c.name?.common || name;
    const capital = (c.capital || []).join(', ') || 'N/A';
    const pop = c.population ? c.population.toLocaleString() : 'N/A';
    const region = c.region || 'N/A';
    const currencies = Object.values(c.currencies || {}).map(cur => `${cur.name} (${cur.symbol})`).join(', ') || 'N/A';
    const languages = Object.values(c.languages || {}).join(', ') || 'N/A';

    return {
      tool: 'REST Countries',
      source: `https://restcountries.com`,
      data: { name: commonName, capital, population: pop, region, currencies, languages },
      text: `Country Overview for ${commonName}:\n• Capital: ${capital}\n• Region: ${region}\n• Population: ${pop}\n• Currencies: ${currencies}\n• Official Languages: ${languages}`
    };
  }

  /* 10. Nager.Date Public Holidays (Zero-Key) */
  if (tool === 'holidays') {
    let countryCode = params.countryCode || 'IN';
    if (/\busa\b|\bunited states\b|\bamerica\b/i.test(q)) countryCode = 'US';
    else if (/\buk\b|\bbritain\b|\bunited kingdom\b/i.test(q)) countryCode = 'GB';
    else if (/\bcanada\b/i.test(q)) countryCode = 'CA';
    else if (/\bgermany\b/i.test(q)) countryCode = 'DE';

    const year = clientContext?.year || new Date().getFullYear();
    let list = '';
    let data = [];
    try {
      const url = `https://date.nager.at/api/v3/PublicHolidays/${year}/${countryCode}`;
      const res = await fetch(url);
      if (res.ok && res.status !== 204) {
        data = await res.json();
        list = (data || []).slice(0, 8).map(h => `• ${h.date}: ${h.name} (${h.localName})`).join('\n');
      }
    } catch (_) {}

    if (!list && countryCode === 'IN') {
      list = `• ${year}-01-26: Republic Day\n• ${year}-03-25: Holi\n• ${year}-04-14: Dr Ambedkar Jayanti\n• ${year}-08-15: Independence Day\n• ${year}-10-02: Mahatma Gandhi Jayanti\n• ${year}-10-20: Dussehra\n• ${year}-11-08: Diwali (Deepavali)\n• ${year}-12-25: Christmas Day`;
    }

    return {
      tool: 'Nager.Date Public Holidays',
      source: `https://date.nager.at`,
      data: data || [],
      text: `Upcoming Public Holidays for ${countryCode} (${year}):\n${list || 'Holidays schedule available upon request.'}`
    };
  }

  /* 11. openFDA Drug Events & Medical Safety (Zero-Key) */
  if (tool === 'openfda' || tool === 'fda') {
    let term = params.term || '';
    if (!term) {
      const match = q.match(/(?:drug|medication|fda|recall)\s*(?:for|of|on)?\s*([a-zA-Z0-9\s]+)/i);
      term = match ? match[1].trim() : 'aspirin';
    }
    const url = `https://api.fda.gov/drug/event.json?search=${encodeURIComponent(term)}&limit=3`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`openFDA error HTTP ${res.status}`);
    const data = await res.json();
    const results = (data.results || []).slice(0, 3).map((r, i) => {
      const reaction = (r.patient?.reaction || []).map(rx => rx.reactionmeddrapt).slice(0, 3).join(', ');
      return `Case ${i + 1}: Reactions reported: ${reaction || 'General adverse event'}`;
    });

    return {
      tool: 'openFDA Drug Safety',
      source: 'https://open.fda.gov',
      data: data.results,
      text: `openFDA Official Adverse Event Reports for "${term}":\n${results.join('\n')}`
    };
  }

  /* 12. ClinicalTrials.gov Studies (Zero-Key) */
  if (tool === 'clinicaltrials') {
    let cond = params.condition || '';
    if (!cond) {
      const match = q.match(/(?:trials?|studies?|study|for|on)\s+([a-zA-Z\s]+)/i);
      cond = match ? match[1].trim() : 'diabetes';
    }
    const url = `https://clinicaltrials.gov/api/v2/studies?query.cond=${encodeURIComponent(cond)}&pageSize=4`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`ClinicalTrials error HTTP ${res.status}`);
    const data = await res.json();
    const studies = (data.studies || []).slice(0, 4).map(s => {
      const id = s.protocolSection?.identificationModule?.nctId;
      const title = s.protocolSection?.identificationModule?.briefTitle || 'Clinical Study';
      const status = s.protocolSection?.statusModule?.overallStatus || 'Unknown';
      return `• [${id}](${`https://clinicaltrials.gov/study/${id}`}) - ${title} (Status: ${status})`;
    });

    return {
      tool: 'ClinicalTrials.gov',
      source: 'https://clinicaltrials.gov',
      data: data.studies,
      text: `Clinical Trials & Studies for "${cond}":\n${studies.join('\n')}`
    };
  }

  /* 13. OpenAlex Global Research Papers (Zero-Key) */
  if (tool === 'openalex' || tool === 'research') {
    let topic = params.topic || q.replace(/^\/research\s*/i, '').trim() || 'artificial intelligence';
    const url = `https://api.openalex.org/works?search=${encodeURIComponent(topic)}&per-page=4`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`OpenAlex error HTTP ${res.status}`);
    const data = await res.json();
    const works = (data.results || []).slice(0, 4).map(w => {
      const doi = w.doi || w.id;
      const title = w.title || 'Untitled Work';
      const year = w.publication_year || 'Recent';
      const cited = w.cited_by_count ?? 0;
      return `• [${title}](${doi}) (${year}) - Cited by ${cited}`;
    });

    return {
      tool: 'OpenAlex Academic Research',
      source: 'https://openalex.org',
      data: data.results,
      text: `Research Papers for "${topic}" (OpenAlex):\n${works.join('\n')}`
    };
  }

  /* 14. npm Package Registry (Zero-Key) */
  if (tool === 'npm') {
    const match = q.match(/(?:npm|node\s*package)\s+([a-zA-Z0-9_\-@/]+)/i) || q.match(/^\/npm\s+([a-zA-Z0-9_\-@/]+)/i);
    const pkg = match ? match[1].trim() : 'express';
    const url = `https://registry.npmjs.org/${encodeURIComponent(pkg)}/latest`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`npm error HTTP ${res.status}`);
    const data = await res.json();
    const ver = data.version;
    const desc = data.description || '';
    const license = data.license || 'N/A';
    const homepage = data.homepage || `https://www.npmjs.com/package/${pkg}`;

    return {
      tool: 'npm Package Registry',
      source: `https://www.npmjs.com/package/${pkg}`,
      data: { name: pkg, version: ver, description: desc, license, homepage },
      text: `npm Package [${pkg}](${homepage}) (v${ver}):\n• Description: ${desc}\n• License: ${license}\n• npm: https://www.npmjs.com/package/${pkg}`
    };
  }

  /* 15. PyPI Python Package Index (Zero-Key) */
  if (tool === 'pypi') {
    const match = q.match(/(?:pypi|pip\s*package|python\s*package)\s+([a-zA-Z0-9_\-]+)/i) || q.match(/^\/pypi\s+([a-zA-Z0-9_\-]+)/i);
    const pkg = match ? match[1].trim() : 'requests';
    const url = `https://pypi.org/pypi/${encodeURIComponent(pkg)}/json`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`PyPI error HTTP ${res.status}`);
    const data = await res.json();
    const info = data.info || {};

    return {
      tool: 'PyPI Python Package Index',
      source: info.project_url || `https://pypi.org/project/${pkg}/`,
      data: info,
      text: `PyPI Package [${info.name || pkg}](${info.project_url || `https://pypi.org/project/${pkg}/`}) (v${info.version}):\n• Summary: ${info.summary}\n• Author: ${info.author || 'N/A'}\n• License: ${info.license || 'N/A'}`
    };
  }

  /* 16. Optional User-Configured Connectors (Alpha Vantage, NewsAPI, FRED) */
  const cfg = await new Promise(r => chrome.storage.local.get('app_ai_config_v3', d => r(d.app_ai_config_v3 || {})));
  const cKeys = cfg.connectorKeys || {};

  /* Alpha Vantage Stocks */
  if ((tool === 'alphavantage' || tool === 'stock') && cKeys.alphaVantage) {
    let symbol = params.symbol || '';
    if (!symbol) {
      const match = q.match(/(?:stock|shares?|price|quote)\s*(?:for|of)?\s*([A-Za-z0-9.]+)/i) || q.match(/^\/stock\s*([A-Za-z0-9.]+)/i);
      symbol = match ? match[1].toUpperCase() : 'IBM';
    }
    const avUrl = `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${encodeURIComponent(symbol)}&apikey=${encodeURIComponent(cKeys.alphaVantage.trim())}`;
    const res = await fetch(avUrl);
    if (res.ok) {
      const d = await res.json();
      const gq = d['Global Quote'] || {};
      if (gq['05. price']) {
        return {
          tool: 'Alpha Vantage Stock Quote',
          source: 'https://www.alphavantage.co',
          data: gq,
          text: `Alpha Vantage Live Quote for ${gq['01. symbol']}: Price $${parseFloat(gq['05. price']).toFixed(2)}, Change ${gq['09. change']} (${gq['10. change percent']}), Volume ${gq['06. volume']} (Latest Trading Day: ${gq['07. latest trading day']}).`
        };
      }
    }
  }

  /* NewsAPI Headlines */
  if (tool === 'newsapi' && cKeys.newsApi) {
    let topic = params.topic || q.replace(/^\/news\s*/i, '').trim() || 'technology';
    const nUrl = `https://newsapi.org/v2/top-headlines?q=${encodeURIComponent(topic)}&pageSize=5&apiKey=${encodeURIComponent(cKeys.newsApi.trim())}`;
    const res = await fetch(nUrl);
    if (res.ok) {
      const d = await res.json();
      if (d.articles?.length) {
        const top = d.articles.slice(0, 4);
        const textList = top.map(a => `• [${a.title}](${a.url}) - ${a.source?.name}`).join('\n');
        return {
          tool: 'NewsAPI Headlines',
          source: 'https://newsapi.org',
          data: top,
          text: `NewsAPI Top Headlines for "${topic}":\n${textList}`
        };
      }
    }
  }

  /* FRED Economic Series */
  if (tool === 'fred' && cKeys.fred) {
    let seriesId = params.seriesId || 'GDP';
    const fredUrl = `https://api.stlouisfed.org/fred/series/observations?series_id=${encodeURIComponent(seriesId)}&api_key=${encodeURIComponent(cKeys.fred.trim())}&file_type=json`;
    const res = await fetch(fredUrl);
    if (res.ok) {
      const d = await res.json();
      const obs = (d.observations || []).slice(-3).reverse();
      if (obs.length) {
        return {
          tool: 'FRED Economic Data',
          source: 'https://fred.stlouisfed.org',
          data: obs,
          text: `FRED St. Louis Fed Observations for Series "${seriesId}": Latest (${obs[0].date}) = ${obs[0].value}, Previous (${obs[1]?.date}) = ${obs[1]?.value}.`
        };
      }
    }
  }

  throw new Error(`Tool "${tool}" not available or parameters missing.`);
}
