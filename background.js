(() => {
  // src/bg/data-tools.js
  var NEWS_TYPO_MAP = [
    [/\bsprots?\b/gi, "sports"],
    [/\bspors\b/gi, "sports"],
    [/\bcrickte\b/gi, "cricket"],
    [/\bfootbal\b/gi, "football"],
    [/\btehc\b/gi, "tech"],
    [/\bnew\s+(?=related\s+to|headlines|about|today|sport|sports)/gi, "news "]
  ];
  function extractNewsQueryTopic(rawQuery) {
    let s = String(rawQuery || "").trim();
    for (const [re, rep] of NEWS_TYPO_MAP) s = s.replace(re, rep);
    s = s.replace(/^\/(?:news|sports?)\b/i, "").replace(/\b(?:today'?s?|todays|latest|current|breaking|recent|top|show|get|give|tell|me|related\s+to|related|headlines?|news|new|about|for|of|on|in|to|the)\b/gi, " ").replace(/\s+/g, " ").trim();
    return s || "top headlines";
  }
  function parseRssHeadlines(xmlText, limit = 8) {
    const xml = String(xmlText || "");
    const decode = (v) => String(v || "").replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/i, "$1").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
    const items = [];
    const itemMatches = xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi);
    for (const m of itemMatches) {
      if (items.length >= limit) break;
      const block = m[1];
      const title = decode(block.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "");
      const link = decode(block.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1] || "");
      const pubDate = decode(block.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i)?.[1] || "");
      const source = decode(block.match(/<source[^>]*>([\s\S]*?)<\/source>/i)?.[1] || "");
      if (title && /^https?:\/\//i.test(link)) {
        items.push({ title, link, pubDate, source });
      }
    }
    return items;
  }
  async function runZeroKeyDataTool(tool, query = "", params = {}, clientContext = null) {
    const q = String(query || "").trim();
    if (tool === "news" || tool === "sports") {
      const topic = params.topic || (tool === "sports" && !/\bsport/i.test(q) ? "sports" : extractNewsQueryTopic(q));
      const isTop = topic === "top headlines";
      const articles = [];
      try {
        const cfg2 = await new Promise((r) => chrome.storage.local.get("app_ai_config_v3", (d) => r(d.app_ai_config_v3 || {})));
        const newsKey = cfg2?.connectorKeys?.newsApi;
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
                  pubDate: a.publishedAt || "",
                  source: a.source?.name || "NewsAPI"
                });
              }
            }
          }
        }
      } catch (_) {
      }
      if (!articles.length) {
        try {
          const rssUrl = isTop ? "https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en" : `https://news.google.com/rss/search?q=${encodeURIComponent(`${topic} when:2d`)}&hl=en-US&gl=US&ceid=US:en`;
          const rssRes = await fetch(rssUrl);
          if (rssRes.ok) {
            const xml = await rssRes.text();
            articles.push(...parseRssHeadlines(xml, 7));
          }
        } catch (_) {
        }
      }
      if (!articles.length) {
        try {
          const rdUrl = `https://www.reddit.com/search.json?q=${encodeURIComponent(isTop ? "worldnews" : topic)}&sort=new&t=day&limit=6`;
          const rdRes = await fetch(rdUrl);
          if (rdRes.ok) {
            const rd = await rdRes.json();
            for (const child of rd?.data?.children || []) {
              const p = child?.data;
              if (p?.title && p?.permalink) {
                articles.push({
                  title: p.title,
                  link: p.url && /^https?:\/\//i.test(p.url) ? p.url : `https://www.reddit.com${p.permalink}`,
                  pubDate: p.created_utc ? new Date(p.created_utc * 1e3).toUTCString() : "",
                  source: p.subreddit_name_prefixed || "Reddit"
                });
              }
            }
          }
        } catch (_) {
        }
      }
      if (articles.length) {
        const top = articles.slice(0, 6);
        const lines = top.map((a, idx) => {
          const src = a.source ? ` *(${a.source})*` : "";
          const when = a.pubDate ? ` \u2014 \`${a.pubDate.replace(/\s+GMT$/i, "")}\`` : "";
          return `${idx + 1}. **[${a.title}](${a.link})**${src}${when}`;
        });
        return {
          tool: "Live News Feed",
          source: `https://news.google.com/search?q=${encodeURIComponent(topic)}`,
          data: top,
          text: `### \u{1F4F0} Live News: ${topic.toUpperCase()}

${lines.join("\n")}`
        };
      }
    }
    if (tool === "crypto" || tool === "coingecko" || tool === "bitcoin") {
      let coins = ["BTC", "ETH"];
      if (/\bsolana\b|\bsol\b/i.test(q)) coins.push("SOL");
      if (/\bdogecoin\b|\bdoge\b/i.test(q)) coins.push("DOGE");
      if (/\bxrp\b|\bripple\b/i.test(q)) coins.push("XRP");
      const cryptoResults = [];
      for (const c of coins) {
        try {
          const [usdRes, inrRes] = await Promise.all([
            fetch(`https://api.coinbase.com/v2/prices/${c}-USD/spot`).then((r) => r.json()).catch(() => null),
            fetch(`https://api.coinbase.com/v2/prices/${c}-INR/spot`).then((r) => r.json()).catch(() => null)
          ]);
          const usdPrice = usdRes?.data?.amount ? parseFloat(usdRes.data.amount) : null;
          const inrPrice = inrRes?.data?.amount ? parseFloat(inrRes.data.amount) : null;
          if (usdPrice !== null) {
            cryptoResults.push({
              coin: c,
              usd: usdPrice,
              inr: inrPrice || usdPrice * 86.5
            });
          }
        } catch (_) {
        }
      }
      if (cryptoResults.length > 0) {
        const textList = cryptoResults.map((r) => `\u2022 **${r.coin}**: $${r.usd.toLocaleString("en-US", { maximumFractionDigits: 2 })} USD / \u20B9${Math.round(r.inr).toLocaleString("en-IN")} INR`).join("\n");
        return {
          tool: "Crypto Market Rates",
          source: "https://api.coinbase.com",
          data: cryptoResults,
          text: `Live Cryptocurrency Spot Prices:
${textList}`
        };
      }
    }
    if (tool === "gold" || tool === "metals" || tool === "commodity") {
      let symbol = "XAU";
      if (/\bsilver\b/i.test(q) || /\bxag\b/i.test(q)) symbol = "XAG";
      else if (/\bplatinum\b/i.test(q) || /\bxpt\b/i.test(q)) symbol = "XPT";
      const goldUrl = `https://api.gold-api.com/price/${symbol}`;
      const res = await fetch(goldUrl);
      if (!res.ok) throw new Error(`Gold API error HTTP ${res.status}`);
      const gData = await res.json();
      const priceUSD = parseFloat(gData.price);
      let inrRate = 86.5;
      try {
        const fxRes = await fetch("https://api.frankfurter.app/latest?from=USD&to=INR");
        if (fxRes.ok) {
          const fxData = await fxRes.json();
          if (fxData.rates?.INR) inrRate = parseFloat(fxData.rates.INR);
        }
      } catch (_) {
      }
      const TROY_OZ_TO_GRAMS = 31.1034768;
      const pricePerOzUSD = priceUSD;
      const pricePerOzINR = pricePerOzUSD * inrRate;
      const pricePerGramINR24K = pricePerOzINR / TROY_OZ_TO_GRAMS;
      const pricePer10gINR24K = pricePerGramINR24K * 10;
      const pricePer10gINR22K = pricePer10gINR24K * (22 / 24);
      const metalName = gData.name || (symbol === "XAU" ? "Gold" : symbol === "XAG" ? "Silver" : "Platinum");
      const updatedAt = gData.updatedAt || (/* @__PURE__ */ new Date()).toISOString();
      const text = `Live ${metalName} Spot Market Price (${updatedAt}):
\u2022 Global Spot Price: $${pricePerOzUSD.toFixed(2)} USD per troy ounce
\u2022 In INR (USD/INR @ \u20B9${inrRate.toFixed(2)}):
  - 24K (99.9% Pure): \u20B9${pricePer10gINR24K.toLocaleString("en-IN", { maximumFractionDigits: 0 })} per 10g (\u20B9${pricePerGramINR24K.toFixed(1)} / gram)
  - 22K (Jewellery Standard): \u20B9${pricePer10gINR22K.toLocaleString("en-IN", { maximumFractionDigits: 0 })} per 10g (\u20B9${(pricePerGramINR24K * 22 / 24).toFixed(1)} / gram)
  - Spot Ounce: \u20B9${pricePerOzINR.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
Note: Local retail jewellery rates in India may vary with 3% GST and store making charges.`;
      return {
        tool: `${metalName} Spot Price`,
        source: "https://gold-api.com",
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
    if (tool === "frankfurter" || tool === "fx") {
      let from = params.from || "USD";
      let to = params.to || "INR";
      let amount = params.amount || null;
      const fxMatch = q.match(/(\d+(?:\.\d+)?)\s*([A-Za-z]{3})\s*(?:to|in|into)\s*([A-Za-z]{3})/i) || q.match(/([A-Za-z]{3})\s*(?:to|in|into)\s*([A-Za-z]{3})/i);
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
      if (rate === void 0) throw new Error(`Rate not available for ${from} -> ${to}`);
      let text = `Live FX Rate (${data.date}): 1 ${from} = ${rate} ${to}.`;
      if (amount) {
        const converted = (amount * rate).toFixed(2);
        text = `Live FX Rate (${data.date}): ${amount} ${from} = ${converted} ${to} (Rate: 1 ${from} = ${rate} ${to}).`;
      }
      return {
        tool: "Frankfurter FX",
        source: "https://www.frankfurter.app",
        data: { date: data.date, from, to, rate, amount, result: amount ? (amount * rate).toFixed(2) : rate },
        text
      };
    }
    if (tool === "openmeteo" || tool === "weather") {
      let city = params.city || "";
      if (!city) {
        const match = q.match(/(?:weather|temperature|forecast|climate)\s*(?:in|at|for)?\s*([a-zA-Z\s]+)/i) || q.match(/^\/weather\s*(.+)/i);
        city = match ? match[1].replace(/^(in|at|for)\s+/i, "").trim() : "Bengaluru";
      }
      if (!city) city = "Bengaluru";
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
        0: "Clear sky \u2600\uFE0F",
        1: "Mainly clear \u{1F324}\uFE0F",
        2: "Partly cloudy \u26C5",
        3: "Overcast \u2601\uFE0F",
        45: "Fog \u{1F32B}\uFE0F",
        48: "Depositing rime fog",
        51: "Light drizzle \u{1F326}\uFE0F",
        53: "Moderate drizzle \u{1F326}\uFE0F",
        55: "Dense drizzle \u{1F327}\uFE0F",
        61: "Slight rain \u{1F327}\uFE0F",
        63: "Moderate rain \u{1F327}\uFE0F",
        65: "Heavy rain \u26C8\uFE0F",
        71: "Slight snow \u{1F328}\uFE0F",
        73: "Moderate snow \u{1F328}\uFE0F",
        75: "Heavy snow \u2744\uFE0F",
        80: "Rain showers \u{1F326}\uFE0F",
        95: "Thunderstorm \u26A1",
        96: "Thunderstorm with hail \u26C8\uFE0F"
      };
      const condition = condMap[code] || "Fair";
      const temp = cur.temperature_2m;
      const hum = cur.relative_humidity_2m;
      const wind = cur.wind_speed_10m;
      const maxT = daily.temperature_2m_max?.[0] ?? temp;
      const minT = daily.temperature_2m_min?.[0] ?? temp;
      return {
        tool: "Open-Meteo Weather",
        source: `https://open-meteo.com`,
        data: { city: loc.name, country: loc.country, temp, humidity: hum, wind, condition, maxT, minT },
        text: `Live Weather for ${loc.name}, ${loc.country || ""}: ${condition}, Temperature ${temp}\xB0C, Humidity ${hum}%, Wind ${wind} km/h (Day High: ${maxT}\xB0C, Low: ${minT}\xB0C).`
      };
    }
    if (tool === "hackernews" || tool === "hn") {
      let topic = params.topic || "";
      if (!topic) {
        const match = q.match(/^\/hn\s*(.*)/i);
        topic = match ? match[1].trim() : "";
      }
      const hnUrl = topic ? `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(topic)}&tags=story&hitsPerPage=5` : `https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=5`;
      const res = await fetch(hnUrl);
      if (!res.ok) throw new Error(`Hacker News error HTTP ${res.status}`);
      const data = await res.json();
      const hits = (data.hits || []).slice(0, 5).map((h) => ({
        title: h.title,
        url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
        points: h.points || 0,
        comments: h.num_comments || 0,
        author: h.author
      }));
      const textList = hits.map((h, i) => `${i + 1}. [${h.title}](${h.url}) (${h.points} pts, ${h.comments} comments by ${h.author})`).join("\n");
      return {
        tool: "Hacker News Trends",
        source: "https://news.ycombinator.com",
        data: hits,
        text: `Top Hacker News Stories:
${textList}`
      };
    }
    if (tool === "wikipedia" || tool === "wiki") {
      let topic = params.topic || "";
      if (!topic) {
        const match = q.match(/^\/wiki\s*(.+)/i) || q.match(/according to wikipedia\s*(?:about)?\s*(.+)/i) || q.match(/(?:who|what|where)\s+(?:is|are|was|were)\s+([^?]+)/i);
        topic = match ? match[1].trim() : q;
      }
      const cleanTopic = topic.replace(/[\s_]+/g, "_");
      const wikiUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleanTopic)}`;
      const res = await fetch(wikiUrl);
      if (!res.ok) throw new Error(`Wikipedia error HTTP ${res.status}`);
      const data = await res.json();
      return {
        tool: "Wikipedia Reference",
        source: data.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encodeURIComponent(cleanTopic)}`,
        data: { title: data.title, description: data.description, extract: data.extract },
        text: `Wikipedia (${data.title} - ${data.description || "Reference"}):
${data.extract}`
      };
    }
    if (tool === "cisa" || tool === "cve" || tool === "security") {
      const url = "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json";
      const res = await fetch(url);
      if (!res.ok) throw new Error(`CISA KEV error HTTP ${res.status}`);
      const data = await res.json();
      const count = data.count || data.vulnerabilities?.length || 0;
      const latest5 = (data.vulnerabilities || []).slice(-5).reverse().map((v) => ({
        cveID: v.cveID,
        vendor: v.vendorProject,
        product: v.product,
        name: v.vulnerabilityName,
        dateAdded: v.dateAdded,
        action: v.requiredAction
      }));
      const textList = latest5.map((v) => `\u2022 **${v.cveID}** (${v.vendor} ${v.product}): ${v.name} (Added: ${v.dateAdded})`).join("\n");
      return {
        tool: "CISA Known Exploited Vulnerabilities",
        source: "https://www.cisa.gov/known-exploited-vulnerabilities-catalog",
        data: { totalCatalogCount: count, latest: latest5 },
        text: `Latest Active Security Vulnerabilities (CISA KEV Catalog - Total: ${count}):
${textList}`
      };
    }
    if (tool === "worldbank" || tool === "economy") {
      let country = params.country || "IND";
      let indicator = params.indicator || "NY.GDP.MKTP.CD";
      const match = q.match(/(?:for|of|in)\s+([a-zA-Z]+)/i);
      if (match) {
        const name = match[1].toLowerCase();
        if (name.includes("india")) country = "IND";
        else if (name.includes("usa") || name.includes("america")) country = "USA";
        else if (name.includes("china")) country = "CHN";
        else if (name.includes("germany")) country = "DEU";
        else if (name.includes("uk") || name.includes("britain")) country = "GBR";
        else if (name.includes("japan")) country = "JPN";
      }
      const url = `https://api.worldbank.org/v2/country/${encodeURIComponent(country)}/indicator/${encodeURIComponent(indicator)}?format=json`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`World Bank error HTTP ${res.status}`);
      const data = await res.json();
      const items = (data[1] || []).filter((item) => item.value !== null).slice(0, 3);
      if (items.length === 0) throw new Error(`No recent data from World Bank for ${country}`);
      const latest = items[0];
      const prev = items[1] || items[0];
      const text = `World Bank Indicator (${latest.indicator?.value || "Indicator"}) for ${latest.country?.value || country}: ${latest.date} = ${Number(latest.value).toLocaleString()} (Prior year ${prev.date} = ${Number(prev.value).toLocaleString()}).`;
      return {
        tool: "World Bank Open Data",
        source: `https://data.worldbank.org/country/${country.toLowerCase()}`,
        data: items,
        text
      };
    }
    if (tool === "airquality" || tool === "aqi") {
      let lat = params.latitude || clientContext?.latitude || 12.9716;
      let lon = params.longitude || clientContext?.longitude || 77.5946;
      let locationLabel = params.city || clientContext?.city || "Local Location";
      const cityMatch = q.match(/(?:air\s*quality|aqi|pollution)\s*(?:in|at|for)?\s*([a-zA-Z\s]+)/i);
      if (cityMatch && cityMatch[1].trim()) {
        const cityName = cityMatch[1].replace(/^(in|at|for)\s+/i, "").trim();
        const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityName)}&count=1&language=en&format=json`;
        const gRes = await fetch(geoUrl).catch(() => null);
        if (gRes && gRes.ok) {
          const gd = await gRes.json();
          if (gd.results?.[0]) {
            lat = gd.results[0].latitude;
            lon = gd.results[0].longitude;
            locationLabel = `${gd.results[0].name}, ${gd.results[0].country || ""}`;
          }
        }
      }
      const aqUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=pm10,pm2_5,european_aqi`;
      const res = await fetch(aqUrl);
      if (!res.ok) throw new Error(`Air Quality error HTTP ${res.status}`);
      const data = await res.json();
      const cur = data.current || {};
      const pm25 = cur.pm2_5 ?? "N/A";
      const pm10 = cur.pm10 ?? "N/A";
      const aqi = cur.european_aqi ?? "N/A";
      let aqiDesc = "Good";
      if (aqi > 80) aqiDesc = "Very Poor / Hazardous \u26A0\uFE0F";
      else if (aqi > 60) aqiDesc = "Poor \u{1F637}";
      else if (aqi > 40) aqiDesc = "Moderate \u{1F610}";
      else if (aqi > 20) aqiDesc = "Fair \u{1F324}\uFE0F";
      return {
        tool: "Open-Meteo Air Quality",
        source: "https://open-meteo.com/en/docs/air-quality-api",
        data: { location: locationLabel, pm2_5: pm25, pm10, aqi, aqiDesc },
        text: `Live Air Quality for ${locationLabel}: Index ${aqi} (${aqiDesc}). PM2.5 = ${pm25} \xB5g/m\xB3, PM10 = ${pm10} \xB5g/m\xB3.`
      };
    }
    if (tool === "usgs" || tool === "earthquake") {
      const url = "https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&limit=5&orderby=time";
      const res = await fetch(url);
      if (!res.ok) throw new Error(`USGS error HTTP ${res.status}`);
      const data = await res.json();
      const list = (data.features || []).slice(0, 5).map((f) => ({
        title: f.properties?.title || "Earthquake",
        mag: f.properties?.mag,
        place: f.properties?.place,
        time: new Date(f.properties?.time || Date.now()).toUTCString(),
        url: f.properties?.url
      }));
      const textList = list.map((e) => `\u2022 **${e.title}** (${e.time}) [USGS details](${e.url})`).join("\n");
      return {
        tool: "USGS Real-Time Earthquakes",
        source: "https://earthquake.usgs.gov",
        data: list,
        text: `Recent Global Earthquakes (Latest 5 Events - USGS):
${textList}`
      };
    }
    if (tool === "restcountries" || tool === "country") {
      let name = params.name || "";
      if (!name) {
        const match = q.match(/(?:country|about|in|of)\s+([a-zA-Z\s]+)/i);
        name = match ? match[1].trim() : "India";
      }
      const url = `https://restcountries.com/v3.1/name/${encodeURIComponent(name)}?fullText=false`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`REST Countries HTTP ${res.status}`);
      const data = await res.json();
      const c = data[0] || {};
      const commonName = c.name?.common || name;
      const capital = (c.capital || []).join(", ") || "N/A";
      const pop = c.population ? c.population.toLocaleString() : "N/A";
      const region = c.region || "N/A";
      const currencies = Object.values(c.currencies || {}).map((cur) => `${cur.name} (${cur.symbol})`).join(", ") || "N/A";
      const languages = Object.values(c.languages || {}).join(", ") || "N/A";
      return {
        tool: "REST Countries",
        source: `https://restcountries.com`,
        data: { name: commonName, capital, population: pop, region, currencies, languages },
        text: `Country Overview for ${commonName}:
\u2022 Capital: ${capital}
\u2022 Region: ${region}
\u2022 Population: ${pop}
\u2022 Currencies: ${currencies}
\u2022 Official Languages: ${languages}`
      };
    }
    if (tool === "holidays") {
      let countryCode = params.countryCode || "IN";
      if (/\busa\b|\bunited states\b|\bamerica\b/i.test(q)) countryCode = "US";
      else if (/\buk\b|\bbritain\b|\bunited kingdom\b/i.test(q)) countryCode = "GB";
      else if (/\bcanada\b/i.test(q)) countryCode = "CA";
      else if (/\bgermany\b/i.test(q)) countryCode = "DE";
      const year = clientContext?.year || (/* @__PURE__ */ new Date()).getFullYear();
      let list = "";
      let data = [];
      try {
        const url = `https://date.nager.at/api/v3/PublicHolidays/${year}/${countryCode}`;
        const res = await fetch(url);
        if (res.ok && res.status !== 204) {
          data = await res.json();
          list = (data || []).slice(0, 8).map((h) => `\u2022 ${h.date}: ${h.name} (${h.localName})`).join("\n");
        }
      } catch (_) {
      }
      if (!list && countryCode === "IN") {
        list = `\u2022 ${year}-01-26: Republic Day
\u2022 ${year}-03-25: Holi
\u2022 ${year}-04-14: Dr Ambedkar Jayanti
\u2022 ${year}-08-15: Independence Day
\u2022 ${year}-10-02: Mahatma Gandhi Jayanti
\u2022 ${year}-10-20: Dussehra
\u2022 ${year}-11-08: Diwali (Deepavali)
\u2022 ${year}-12-25: Christmas Day`;
      }
      return {
        tool: "Nager.Date Public Holidays",
        source: `https://date.nager.at`,
        data: data || [],
        text: `Upcoming Public Holidays for ${countryCode} (${year}):
${list || "Holidays schedule available upon request."}`
      };
    }
    if (tool === "openfda" || tool === "fda") {
      let term = params.term || "";
      if (!term) {
        const match = q.match(/(?:drug|medication|fda|recall)\s*(?:for|of|on)?\s*([a-zA-Z0-9\s]+)/i);
        term = match ? match[1].trim() : "aspirin";
      }
      const url = `https://api.fda.gov/drug/event.json?search=${encodeURIComponent(term)}&limit=3`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`openFDA error HTTP ${res.status}`);
      const data = await res.json();
      const results = (data.results || []).slice(0, 3).map((r, i) => {
        const reaction = (r.patient?.reaction || []).map((rx) => rx.reactionmeddrapt).slice(0, 3).join(", ");
        return `Case ${i + 1}: Reactions reported: ${reaction || "General adverse event"}`;
      });
      return {
        tool: "openFDA Drug Safety",
        source: "https://open.fda.gov",
        data: data.results,
        text: `openFDA Official Adverse Event Reports for "${term}":
${results.join("\n")}`
      };
    }
    if (tool === "clinicaltrials") {
      let cond = params.condition || "";
      if (!cond) {
        const match = q.match(/(?:trials?|studies?|study|for|on)\s+([a-zA-Z\s]+)/i);
        cond = match ? match[1].trim() : "diabetes";
      }
      const url = `https://clinicaltrials.gov/api/v2/studies?query.cond=${encodeURIComponent(cond)}&pageSize=4`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`ClinicalTrials error HTTP ${res.status}`);
      const data = await res.json();
      const studies = (data.studies || []).slice(0, 4).map((s) => {
        const id = s.protocolSection?.identificationModule?.nctId;
        const title = s.protocolSection?.identificationModule?.briefTitle || "Clinical Study";
        const status = s.protocolSection?.statusModule?.overallStatus || "Unknown";
        return `\u2022 [${id}](${`https://clinicaltrials.gov/study/${id}`}) - ${title} (Status: ${status})`;
      });
      return {
        tool: "ClinicalTrials.gov",
        source: "https://clinicaltrials.gov",
        data: data.studies,
        text: `Clinical Trials & Studies for "${cond}":
${studies.join("\n")}`
      };
    }
    if (tool === "openalex" || tool === "research") {
      let topic = params.topic || q.replace(/^\/research\s*/i, "").trim() || "artificial intelligence";
      const url = `https://api.openalex.org/works?search=${encodeURIComponent(topic)}&per-page=4`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`OpenAlex error HTTP ${res.status}`);
      const data = await res.json();
      const works = (data.results || []).slice(0, 4).map((w) => {
        const doi = w.doi || w.id;
        const title = w.title || "Untitled Work";
        const year = w.publication_year || "Recent";
        const cited = w.cited_by_count ?? 0;
        return `\u2022 [${title}](${doi}) (${year}) - Cited by ${cited}`;
      });
      return {
        tool: "OpenAlex Academic Research",
        source: "https://openalex.org",
        data: data.results,
        text: `Research Papers for "${topic}" (OpenAlex):
${works.join("\n")}`
      };
    }
    if (tool === "npm") {
      const match = q.match(/(?:npm|node\s*package)\s+([a-zA-Z0-9_\-@/]+)/i) || q.match(/^\/npm\s+([a-zA-Z0-9_\-@/]+)/i);
      const pkg = match ? match[1].trim() : "express";
      const url = `https://registry.npmjs.org/${encodeURIComponent(pkg)}/latest`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`npm error HTTP ${res.status}`);
      const data = await res.json();
      const ver = data.version;
      const desc = data.description || "";
      const license = data.license || "N/A";
      const homepage = data.homepage || `https://www.npmjs.com/package/${pkg}`;
      return {
        tool: "npm Package Registry",
        source: `https://www.npmjs.com/package/${pkg}`,
        data: { name: pkg, version: ver, description: desc, license, homepage },
        text: `npm Package [${pkg}](${homepage}) (v${ver}):
\u2022 Description: ${desc}
\u2022 License: ${license}
\u2022 npm: https://www.npmjs.com/package/${pkg}`
      };
    }
    if (tool === "pypi") {
      const match = q.match(/(?:pypi|pip\s*package|python\s*package)\s+([a-zA-Z0-9_\-]+)/i) || q.match(/^\/pypi\s+([a-zA-Z0-9_\-]+)/i);
      const pkg = match ? match[1].trim() : "requests";
      const url = `https://pypi.org/pypi/${encodeURIComponent(pkg)}/json`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`PyPI error HTTP ${res.status}`);
      const data = await res.json();
      const info = data.info || {};
      return {
        tool: "PyPI Python Package Index",
        source: info.project_url || `https://pypi.org/project/${pkg}/`,
        data: info,
        text: `PyPI Package [${info.name || pkg}](${info.project_url || `https://pypi.org/project/${pkg}/`}) (v${info.version}):
\u2022 Summary: ${info.summary}
\u2022 Author: ${info.author || "N/A"}
\u2022 License: ${info.license || "N/A"}`
      };
    }
    const cfg = await new Promise((r) => chrome.storage.local.get("app_ai_config_v3", (d) => r(d.app_ai_config_v3 || {})));
    const cKeys = cfg.connectorKeys || {};
    if ((tool === "alphavantage" || tool === "stock") && cKeys.alphaVantage) {
      let symbol = params.symbol || "";
      if (!symbol) {
        const match = q.match(/(?:stock|shares?|price|quote)\s*(?:for|of)?\s*([A-Za-z0-9.]+)/i) || q.match(/^\/stock\s*([A-Za-z0-9.]+)/i);
        symbol = match ? match[1].toUpperCase() : "IBM";
      }
      const avUrl = `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${encodeURIComponent(symbol)}&apikey=${encodeURIComponent(cKeys.alphaVantage.trim())}`;
      const res = await fetch(avUrl);
      if (res.ok) {
        const d = await res.json();
        const gq = d["Global Quote"] || {};
        if (gq["05. price"]) {
          return {
            tool: "Alpha Vantage Stock Quote",
            source: "https://www.alphavantage.co",
            data: gq,
            text: `Alpha Vantage Live Quote for ${gq["01. symbol"]}: Price $${parseFloat(gq["05. price"]).toFixed(2)}, Change ${gq["09. change"]} (${gq["10. change percent"]}), Volume ${gq["06. volume"]} (Latest Trading Day: ${gq["07. latest trading day"]}).`
          };
        }
      }
    }
    if (tool === "newsapi" && cKeys.newsApi) {
      let topic = params.topic || q.replace(/^\/news\s*/i, "").trim() || "technology";
      const nUrl = `https://newsapi.org/v2/top-headlines?q=${encodeURIComponent(topic)}&pageSize=5&apiKey=${encodeURIComponent(cKeys.newsApi.trim())}`;
      const res = await fetch(nUrl);
      if (res.ok) {
        const d = await res.json();
        if (d.articles?.length) {
          const top = d.articles.slice(0, 4);
          const textList = top.map((a) => `\u2022 [${a.title}](${a.url}) - ${a.source?.name}`).join("\n");
          return {
            tool: "NewsAPI Headlines",
            source: "https://newsapi.org",
            data: top,
            text: `NewsAPI Top Headlines for "${topic}":
${textList}`
          };
        }
      }
    }
    if (tool === "fred" && cKeys.fred) {
      let seriesId = params.seriesId || "GDP";
      const fredUrl = `https://api.stlouisfed.org/fred/series/observations?series_id=${encodeURIComponent(seriesId)}&api_key=${encodeURIComponent(cKeys.fred.trim())}&file_type=json`;
      const res = await fetch(fredUrl);
      if (res.ok) {
        const d = await res.json();
        const obs = (d.observations || []).slice(-3).reverse();
        if (obs.length) {
          return {
            tool: "FRED Economic Data",
            source: "https://fred.stlouisfed.org",
            data: obs,
            text: `FRED St. Louis Fed Observations for Series "${seriesId}": Latest (${obs[0].date}) = ${obs[0].value}, Previous (${obs[1]?.date}) = ${obs[1]?.value}.`
          };
        }
      }
    }
    throw new Error(`Tool "${tool}" not available or parameters missing.`);
  }

  // src/bg/web-search.js
  async function fetchWebPageContent(url) {
    try {
      const res = await fetch(url, {
        headers: { "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" }
      });
      if (!res.ok) return null;
      const html = await res.text();
      const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
      const title = titleMatch ? titleMatch[1].trim() : url;
      let text = html.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, " ").replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, " ").replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
      return {
        title,
        uri: url,
        snippet: text.slice(0, 1200)
      };
    } catch (_) {
      return null;
    }
  }
  async function performAgenticWebSearch(query, clientContext = null) {
    const sources = [];
    const q = String(query || "").trim();
    const urlMatch = q.match(/https?:\/\/[^\s"'<>]+/i);
    if (urlMatch) {
      const pageData = await fetchWebPageContent(urlMatch[0]);
      if (pageData) sources.push(pageData);
    }
    let matchedTool = null;
    if (/\b(gold|silver|platinum|bullion|xau|xag)\b/i.test(q)) matchedTool = "gold";
    else if (/\b(air\s*quality|aqi|pm2\.5|pm10|pollution)\b/i.test(q)) matchedTool = "airquality";
    else if (/\b(earthquake|tremor|seismic|usgs)\b/i.test(q)) matchedTool = "usgs";
    else if (/\b(crypto|bitcoin|btc|ethereum|eth|solana|sol|doge)\b/i.test(q)) matchedTool = "crypto";
    else if (/\b(usd|eur|inr|gbp|jpy)\s*(?:to|in)\s*(usd|eur|inr|gbp|jpy)\b/i.test(q) || /\b(fx|forex|exchange rate|currency rate)\b/i.test(q)) matchedTool = "frankfurter";
    else if (/\b(weather|temperature|forecast|climate)\b/i.test(q)) matchedTool = "openmeteo";
    else if (/\b(holidays?|public\s*holidays?|bank\s*holidays?)\b/i.test(q)) matchedTool = "holidays";
    else if (/\b(country\s*info|population\s*of|capital\s*of)\s+([a-zA-Z\s]+)/i.test(q)) matchedTool = "restcountries";
    else if (/\b(fda|drug\s*recall|adverse\s*reaction)\b/i.test(q)) matchedTool = "openfda";
    else if (/\b(clinical\s*trials?|study\s*on)\b/i.test(q)) matchedTool = "clinicaltrials";
    else if (/\b(arxiv|openalex|research\s*papers?|doi)\b/i.test(q)) matchedTool = "openalex";
    else if (/\b(npm|node\s*package)\s+([a-zA-Z0-9_\-@/]+)/i.test(q)) matchedTool = "npm";
    else if (/\b(pypi|pip\s*package|python\s*package)\s+([a-zA-Z0-9_\-]+)/i.test(q)) matchedTool = "pypi";
    else if (/\b(cve|cisa|vulnerabilit(?:y|ies)|zero-day)\b/i.test(q)) matchedTool = "cisa";
    else if (/\b(hacker\s*news|tech trends)\b/i.test(q)) matchedTool = "hackernews";
    else if (/\b(world\s*bank|gdp)\b/i.test(q)) matchedTool = "worldbank";
    else if (/\b(wikipedia|wiki)\b/i.test(q)) matchedTool = "wikipedia";
    else if (/\b(news|headlines?|sports?|sprot|cricket|football|soccer|nba|ipl|tennis)\b/i.test(q)) matchedTool = "news";
    if (matchedTool) {
      try {
        const toolRes = await runZeroKeyDataTool(matchedTool, q, {}, clientContext);
        if (toolRes && toolRes.text) {
          sources.push({
            title: `\u26A1 Live Tool: ${toolRes.tool}`,
            uri: toolRes.source,
            snippet: toolRes.text
          });
        }
      } catch (_) {
      }
    }
    try {
      const cleanQ = q.replace(/https?:\/\/[^\s"'<>]+/gi, "").replace(/^\/search\s+/i, "").trim();
      if (cleanQ) {
        const ddgUrl = `https://api.duckduckgo.com/?q=${encodeURIComponent(cleanQ)}&format=json&no_html=1&skip_disambig=1`;
        const res = await fetch(ddgUrl);
        if (res.ok) {
          const data = await res.json();
          if (data.AbstractText && data.AbstractURL) {
            sources.push({
              title: data.Heading || data.AbstractSource || "Documentation",
              uri: data.AbstractURL,
              snippet: data.AbstractText.slice(0, 350)
            });
          }
          if (Array.isArray(data.RelatedTopics)) {
            for (const topic of data.RelatedTopics) {
              if (sources.length >= 4) break;
              if (topic.Text && topic.FirstURL) {
                sources.push({
                  title: topic.Text.split(" - ")[0] || "Reference",
                  uri: topic.FirstURL,
                  snippet: topic.Text.slice(0, 250)
                });
              }
            }
          }
        }
      }
    } catch (_) {
    }
    if (sources.length < 2) {
      try {
        const cleanQ = q.replace(/https?:\/\/[^\s"'<>]+/gi, "").trim();
        const htmlUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(cleanQ)}`;
        const res = await fetch(htmlUrl, {
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0 Safari/537.36"
          }
        });
        if (res.ok) {
          const html = await res.text();
          const linkMatches = [...html.matchAll(/<a class="result__url" href="([^"]+)">/g)];
          const snippetMatches = [...html.matchAll(/<a class="result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>/g)];
          for (let i = 0; i < Math.min(linkMatches.length, 3); i++) {
            let cleanUrl = linkMatches[i][1].trim();
            if (cleanUrl.startsWith("//")) cleanUrl = "https:" + cleanUrl;
            if (cleanUrl.includes("uddg=")) {
              try {
                const u = new URL("https://duckduckgo.com" + cleanUrl);
                cleanUrl = decodeURIComponent(u.searchParams.get("uddg") || cleanUrl);
              } catch (_) {
              }
            }
            const rawSnippet = snippetMatches[i] ? snippetMatches[i][1].replace(/<[^>]+>/g, "").trim() : "";
            try {
              const host = new URL(cleanUrl).hostname.replace("www.", "");
              sources.push({
                title: host,
                uri: cleanUrl,
                snippet: rawSnippet.slice(0, 250)
              });
            } catch (_) {
            }
          }
        }
      } catch (_) {
      }
    }
    return sources;
  }

  // src/chatbot/providers.js
  var DEFAULT_COPILOT_ENDPOINT = "https://models.inference.ai.azure.com/chat/completions";
  function resolveCustomEndpointRequestConfig(apiKey, model = "", endpointUrl = "") {
    let cleanUrl = String(endpointUrl || "").trim();
    if (cleanUrl && /\/v1\/?$/i.test(cleanUrl)) {
      cleanUrl = cleanUrl.replace(/\/+$/, "") + "/chat/completions";
    }
    const key = String(apiKey || "").trim();
    const isAzureOpenAi = /\.openai\.azure\.com/i.test(cleanUrl) || /api-version=/i.test(cleanUrl);
    const headers = { "Content-Type": "application/json" };
    if (key) {
      if (isAzureOpenAi) headers["api-key"] = key;
      else headers["Authorization"] = `Bearer ${key}`;
    }
    return {
      endpoint: cleanUrl,
      headers,
      model: String(model || "").trim() || "gpt-4o-mini",
      isAzureOpenAi
    };
  }
  function resolveCopilotRequestConfig(apiKey, model = "gpt-4o", endpointUrl = "") {
    const cleanUrl = String(endpointUrl || "").trim() || DEFAULT_COPILOT_ENDPOINT;
    const key = String(apiKey || "").trim();
    const isAzureOpenAi = /\.openai\.azure\.com/i.test(cleanUrl) || /api-version=/i.test(cleanUrl);
    const headers = { "Content-Type": "application/json" };
    if (key) {
      if (isAzureOpenAi) headers["api-key"] = key;
      else headers["Authorization"] = `Bearer ${key}`;
    }
    return {
      endpoint: cleanUrl,
      headers,
      model: String(model || "gpt-4o").trim() || "gpt-4o",
      isAzureOpenAi
    };
  }

  // src/bg/ai-providers.js
  async function callAiCompletion({ provider = "gemini", apiKey, model, endpointUrl = "", messages, temperature = 0.7, webSearch = false, clientContext = null, jsonMode = false, responseSchema = null, timeoutMs = 3e4, signal = null }) {
    const timeoutCtrl = new AbortController();
    const timeoutId = setTimeout(() => timeoutCtrl.abort(new Error(`AI request timed out after ${timeoutMs}ms`)), Math.max(1e3, timeoutMs));
    const combinedSignal = signal ? typeof AbortSignal.any === "function" ? AbortSignal.any([signal, timeoutCtrl.signal]) : signal : timeoutCtrl.signal;
    try {
      if (provider !== "ollama" && provider !== "custom" && (!apiKey || !apiKey.trim())) {
        throw new Error(`API key for ${provider.toUpperCase()} is missing. Please set it in AI Settings.`);
      }
      if (provider === "custom" && (!endpointUrl || !String(endpointUrl).trim())) {
        throw new Error("Custom AI Endpoint URL is missing. Please set it in AI Settings.");
      }
      const temporalNotice = clientContext?.date ? `[SYSTEM NOTICE: CURRENT REAL-TIME TEMPORAL & GEOGRAPHIC CONTEXT]
Today's Date: ${clientContext.date}
Current Time: ${clientContext.time} (${clientContext.timezone || "UTC"})
Current Year: ${clientContext.year}
Browser Location: ${clientContext.city || "Local Location"} (Lat: ${clientContext.latitude}, Lon: ${clientContext.longitude})
You are STARAGENT with live real-time internet search and zero-key API tools enabled. Never claim to lack internet access or current knowledge.

` : "";
      if (provider === "gemini") {
        const contents = [];
        let systemInstruction = null;
        for (const msg of messages || []) {
          if (!msg) continue;
          if (msg.role === "system") {
            let sysText = typeof msg.content === "string" ? msg.content : JSON.stringify(msg.content);
            if (temporalNotice && !sysText.includes("REAL-TIME TEMPORAL")) {
              sysText = temporalNotice + sysText;
            }
            if (sysText.trim()) {
              systemInstruction = { parts: [{ text: sysText }] };
            }
          } else {
            const role = msg.role === "assistant" ? "model" : "user";
            let parts2 = [];
            if (typeof msg.content === "string") {
              if (msg.content.trim()) parts2 = [{ text: msg.content }];
            } else if (Array.isArray(msg.content)) {
              parts2 = msg.content.map((c) => {
                if (c.type === "text") return { text: c.text };
                if (c.type === "image_url") {
                  const url = c.image_url?.url || "";
                  const match = url.match(/^data:(image\/[a-zA-Z]+);base64,(.+)$/);
                  if (match) {
                    return { inline_data: { mime_type: match[1], data: match[2] } };
                  }
                  return { text: `[Image: ${url}]` };
                }
                return { text: String(c) };
              }).filter((p) => p.text || p.inline_data);
            }
            if (!parts2.length) continue;
            if (contents.length > 0 && contents[contents.length - 1].role === role) {
              contents[contents.length - 1].parts.push(...parts2);
            } else {
              contents.push({ role, parts: parts2 });
            }
          }
        }
        if (contents.length === 0) {
          let fallbackText = "Hello";
          if (systemInstruction?.parts?.[0]?.text) {
            fallbackText = systemInstruction.parts[0].text;
          }
          contents.push({ role: "user", parts: [{ text: fallbackText }] });
        }
        let geminiModel = model || "gemini-3.8-flash";
        const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent`;
        const geminiHeaders = { "Content-Type": "application/json", "x-goog-api-key": apiKey.trim() };
        const payload = { contents };
        if (systemInstruction) payload.systemInstruction = systemInstruction;
        payload.generationConfig = { temperature };
        if (responseSchema || jsonMode) {
          payload.generationConfig.responseMimeType = "application/json";
          if (responseSchema) payload.generationConfig.responseSchema = responseSchema;
        }
        if (webSearch) {
          payload.tools = [{ googleSearch: {} }];
        }
        let res2 = await fetch(geminiUrl, {
          method: "POST",
          headers: geminiHeaders,
          body: JSON.stringify(payload),
          signal: combinedSignal
        });
        if (!res2.ok && (payload.tools || payload.generationConfig.responseMimeType)) {
          delete payload.tools;
          delete payload.generationConfig.responseMimeType;
          delete payload.generationConfig.responseSchema;
          res2 = await fetch(geminiUrl, {
            method: "POST",
            headers: geminiHeaders,
            body: JSON.stringify(payload),
            signal: combinedSignal
          });
        }
        if (!res2.ok) {
          const errJson = await res2.json().catch(() => ({}));
          throw new Error(errJson?.error?.message || `Gemini API HTTP ${res2.status}`);
        }
        const data2 = await res2.json();
        const candidate = data2.candidates?.[0];
        const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
        const reply2 = parts.filter((p) => p && !p.thought && typeof p.text === "string").map((p) => p.text).join("").trim() || parts.map((p) => p?.text || "").join("").trim();
        if (!reply2) throw new Error("Empty response from Gemini API");
        const promptTokens = data2.usageMetadata?.promptTokenCount || 0;
        const candidatesTokens = data2.usageMetadata?.candidatesTokenCount || 0;
        const totalTokens = data2.usageMetadata?.totalTokenCount || promptTokens + candidatesTokens;
        let grounding2 = null;
        const gm = candidate?.groundingMetadata;
        if (gm) {
          const queries = gm.webSearchQueries || [];
          const sources = (gm.groundingChunks || []).map((c) => ({
            title: c.web?.title || "Web Source",
            uri: c.web?.uri || ""
          })).filter((s) => s.uri);
          if (queries.length > 0 || sources.length > 0) {
            grounding2 = { queries, sources };
          }
        }
        return {
          reply: reply2,
          usage: {
            total_tokens: totalTokens,
            prompt_tokens: promptTokens,
            completion_tokens: candidatesTokens
          },
          grounding: grounding2
        };
      }
      const DEFAULT_MODELS = {
        gemini: "gemini-3.8-flash",
        groq: "qwen/qwen3.8-27b",
        openai: "gpt-4o-mini",
        copilot: "gpt-4o",
        ollama: "llama3.2",
        custom: "gpt-4o-mini"
      };
      const copilotCfg = provider === "copilot" ? resolveCopilotRequestConfig(apiKey, model || DEFAULT_MODELS.copilot, endpointUrl) : null;
      const customCfg = provider === "custom" ? resolveCustomEndpointRequestConfig(apiKey, model || DEFAULT_MODELS.custom, endpointUrl) : null;
      const endpointCfg = copilotCfg || customCfg;
      const activeModel = endpointCfg ? endpointCfg.model : model || DEFAULT_MODELS[provider] || "llama3.2";
      const endpoint = endpointCfg ? endpointCfg.endpoint : provider === "groq" ? "https://api.groq.com/openai/v1/chat/completions" : provider === "ollama" ? "http://localhost:11434/v1/chat/completions" : "https://api.openai.com/v1/chat/completions";
      const validMessages = (messages || []).filter((m) => m && typeof m.content === "string" ? m.content.trim().length > 0 : Boolean(m?.content));
      let finalMessages = validMessages.length > 0 ? [...validMessages] : [...messages];
      let grounding = null;
      if (temporalNotice && !finalMessages.some((m) => m.role === "system" && String(m.content).includes("REAL-TIME TEMPORAL"))) {
        finalMessages = [
          { role: "system", content: temporalNotice },
          ...finalMessages
        ];
      }
      if (webSearch) {
        const lastUser = [...finalMessages].reverse().find((m) => m.role === "user");
        const userQuery = typeof lastUser?.content === "string" ? lastUser.content : "";
        if (userQuery) {
          const sources = await performAgenticWebSearch(userQuery, clientContext);
          if (sources.length > 0) {
            grounding = { queries: [userQuery], sources };
            const evidenceSnippet = `[AUTONOMOUS WEB SEARCH EVIDENCE]
` + sources.map((s, idx) => `${idx + 1}. [${s.title}] (${s.uri}):
${s.snippet}`).join("\n\n") + `

Use the verified web evidence above to answer accurately and cite sources with markdown links [Title](URL).`;
            finalMessages = [
              ...finalMessages.slice(0, -1),
              { role: "system", content: evidenceSnippet },
              lastUser
            ];
          }
        }
      }
      const headers = endpointCfg ? endpointCfg.headers : (() => {
        const authHeader = apiKey && apiKey.trim() ? `Bearer ${apiKey.trim()}` : provider === "ollama" ? "Bearer ollama" : "";
        const h = { "Content-Type": "application/json" };
        if (authHeader) h["Authorization"] = authHeader;
        return h;
      })();
      const reqBody = {
        model: activeModel,
        messages: finalMessages,
        temperature,
        max_tokens: 4096
      };
      if (responseSchema) {
        reqBody.response_format = {
          type: "json_schema",
          json_schema: { name: "tdm_operator_plan", schema: responseSchema, strict: false }
        };
      } else if (jsonMode) {
        reqBody.response_format = { type: "json_object" };
      }
      let res = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify(reqBody),
        signal: combinedSignal
      });
      if (!res.ok && reqBody.response_format) {
        delete reqBody.response_format;
        res = await fetch(endpoint, {
          method: "POST",
          headers,
          body: JSON.stringify(reqBody),
          signal: combinedSignal
        });
      }
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody?.error?.message || `${provider.toUpperCase()} API error: HTTP ${res.status}`);
      }
      const data = await res.json();
      const choice = data.choices?.[0] || {};
      const msgObj = choice.message || {};
      let reply = msgObj.content || msgObj.reasoning_content || choice.text || choice.delta?.content || "";
      if (typeof reply === "object") reply = JSON.stringify(reply);
      if (!reply || !String(reply).trim()) throw new Error(`Empty response payload from ${provider.toUpperCase()} API.`);
      return {
        reply: String(reply).trim(),
        usage: data.usage || { total_tokens: 0, prompt_tokens: 0, completion_tokens: 0 },
        grounding
      };
    } finally {
      clearTimeout(timeoutId);
    }
  }
  async function callAiImageGeneration({ provider = "gemini", apiKey, prompt, size = "256x256" }) {
    if (!apiKey || !apiKey.trim()) {
      throw new Error(`API key for ${provider.toUpperCase()} is missing. Please set it in AI Settings.`);
    }
    if (provider === "gemini") {
      try {
        const imagenUrl = `https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:predict`;
        const payload = {
          instances: [{ prompt }],
          parameters: { sampleCount: 1, aspectRatio: "1:1" }
        };
        const res = await fetch(imagenUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey.trim() },
          body: JSON.stringify(payload)
        });
        if (res.ok) {
          const data = await res.json();
          const b64 = data.predictions?.[0]?.bytesBase64Encoded;
          const mime = data.predictions?.[0]?.mimeType || "image/png";
          if (b64) {
            return { type: "image", dataUrl: `data:${mime};base64,${b64}`, prompt, provider: "gemini" };
          }
        }
      } catch (_) {
      }
      const completionRes2 = await callAiCompletion({
        provider: "gemini",
        apiKey,
        model: "gemini-3.8-flash",
        messages: [
          { role: "system", content: 'You are an elite digital SVG designer. Generate a stunning, modern cyberpunk digital vector SVG graphic for the user prompt. Return ONLY valid XML <svg>...</svg> code with width="100%" height="260" viewBox="0 0 500 350". Do not include markdown code blocks, backticks, or text before/after.' },
          { role: "user", content: `Generate modern digital vector SVG art for: ${prompt}` }
        ]
      });
      let svg2 = completionRes2.reply || "";
      svg2 = svg2.replace(/^```(xml|svg)?/i, "").replace(/```$/i, "").trim();
      return { type: "svg", svgCode: svg2, prompt, provider: "gemini" };
    }
    if (provider === "openai") {
      const res = await fetch("https://api.openai.com/v1/images/generations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey.trim()}`
        },
        body: JSON.stringify({
          model: "dall-e-2",
          prompt,
          n: 1,
          size,
          response_format: "b64_json"
        })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error?.message || `OpenAI Image Gen HTTP ${res.status}`);
      }
      const data = await res.json();
      const b64 = data.data?.[0]?.b64_json;
      if (!b64) throw new Error("No image returned from OpenAI");
      return { type: "image", dataUrl: `data:image/png;base64,${b64}`, prompt, provider: "openai" };
    }
    const completionRes = await callAiCompletion({
      provider: provider === "copilot" ? "copilot" : "groq",
      apiKey,
      model: provider === "copilot" ? "gpt-4o" : "qwen/qwen3.8-27b",
      messages: [
        { role: "system", content: 'You are an elite digital SVG designer. Generate a clean, modern cyber digital vector SVG graphic for the user prompt. Return ONLY valid XML <svg>...</svg> with width="100%" height="260" viewBox="0 0 500 350". Do not include markdown code blocks, backticks, or explanations.' },
        { role: "user", content: `Generate modern digital vector SVG art for: ${prompt}` }
      ]
    });
    let svg = completionRes.reply || "";
    svg = svg.replace(/^```(xml|svg)?/i, "").replace(/```$/i, "").trim();
    return { type: "svg", svgCode: svg, prompt, provider };
  }
  async function streamAiCompletion({ provider = "gemini", apiKey, model, endpointUrl = "", messages, temperature = 0.7 }, onDelta, signal) {
    if (provider !== "ollama" && provider !== "custom" && (!apiKey || !apiKey.trim())) {
      throw new Error(`API key for ${provider.toUpperCase()} is missing. Please set it in AI Settings.`);
    }
    if (provider === "custom" && (!endpointUrl || !String(endpointUrl).trim())) {
      throw new Error("Custom AI Endpoint URL is missing. Please set it in AI Settings.");
    }
    const readSse = async (res2, handleLine) => {
      const reader = res2.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let idx;
        while ((idx = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, idx).trim();
          buf = buf.slice(idx + 1);
          if (line) handleLine(line);
        }
      }
      if (buf.trim()) handleLine(buf.trim());
    };
    if (provider === "gemini") {
      const contents = [];
      let systemInstruction = null;
      for (const m of messages || []) {
        if (!m) continue;
        const text = typeof m.content === "string" ? m.content : JSON.stringify(m.content);
        if (m.role === "system") {
          if (text.trim()) systemInstruction = { parts: [{ text }] };
          continue;
        }
        const role = m.role === "assistant" ? "model" : "user";
        if (!text.trim()) continue;
        if (contents.length && contents[contents.length - 1].role === role) contents[contents.length - 1].parts.push({ text });
        else contents.push({ role, parts: [{ text }] });
      }
      if (!contents.length) contents.push({ role: "user", parts: [{ text: "Hello" }] });
      let geminiModel = model || "gemini-3.8-flash";
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:streamGenerateContent?alt=sse`;
      const payload = { contents, generationConfig: { temperature } };
      if (systemInstruction) payload.systemInstruction = systemInstruction;
      const res2 = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey.trim() }, body: JSON.stringify(payload), signal });
      if (!res2.ok) {
        const errJson = await res2.json().catch(() => ({}));
        throw new Error(errJson?.error?.message || `Gemini API HTTP ${res2.status}`);
      }
      let usage2 = null;
      let streamedChars = 0;
      await readSse(res2, (line) => {
        if (!line.startsWith("data:")) return;
        const json = line.slice(5).trim();
        if (!json || json === "[DONE]") return;
        try {
          const d = JSON.parse(json);
          const parts = d.candidates?.[0]?.content?.parts || [];
          const t = parts.filter((p) => p && !p.thought && typeof p.text === "string").map((p) => p.text).join("");
          if (t) {
            streamedChars += t.length;
            onDelta(t);
          }
          if (d.usageMetadata) usage2 = { total_tokens: d.usageMetadata.totalTokenCount || 0, prompt_tokens: d.usageMetadata.promptTokenCount || 0, completion_tokens: d.usageMetadata.candidatesTokenCount || 0 };
        } catch (_) {
        }
      });
      if (!streamedChars) throw new Error("Empty streamed response from Gemini API");
      return { usage: usage2 };
    }
    const DEFAULT_MODELS = { groq: "qwen/qwen3.8-27b", openai: "gpt-4o-mini", copilot: "gpt-4o", ollama: "llama3.2", custom: "gpt-4o-mini" };
    const copilotCfg = provider === "copilot" ? resolveCopilotRequestConfig(apiKey, model || DEFAULT_MODELS.copilot, endpointUrl) : null;
    const customCfg = provider === "custom" ? resolveCustomEndpointRequestConfig(apiKey, model || DEFAULT_MODELS.custom, endpointUrl) : null;
    const endpointCfg = copilotCfg || customCfg;
    const endpoint = endpointCfg ? endpointCfg.endpoint : provider === "groq" ? "https://api.groq.com/openai/v1/chat/completions" : provider === "ollama" ? "http://localhost:11434/v1/chat/completions" : "https://api.openai.com/v1/chat/completions";
    const headers = endpointCfg ? endpointCfg.headers : (() => {
      const h = { "Content-Type": "application/json" };
      const auth = apiKey && apiKey.trim() ? `Bearer ${apiKey.trim()}` : provider === "ollama" ? "Bearer ollama" : "";
      if (auth) h.Authorization = auth;
      return h;
    })();
    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      signal,
      body: JSON.stringify({ model: endpointCfg ? endpointCfg.model : model || DEFAULT_MODELS[provider] || "llama3.2", messages, temperature, max_tokens: 4096, stream: true, stream_options: provider === "ollama" || provider === "copilot" || provider === "custom" ? void 0 : { include_usage: true } })
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody?.error?.message || `${provider.toUpperCase()} API error: HTTP ${res.status}`);
    }
    let usage = null;
    let contentChars = 0;
    let reasoningBuf = "";
    await readSse(res, (line) => {
      if (!line.startsWith("data:")) return;
      const json = line.slice(5).trim();
      if (!json || json === "[DONE]") return;
      try {
        const d = JSON.parse(json);
        const delta = d.choices?.[0]?.delta || {};
        const t = delta.content || "";
        if (t) {
          contentChars += t.length;
          onDelta(t);
        } else if (delta.reasoning_content || delta.reasoning) {
          reasoningBuf += delta.reasoning_content || delta.reasoning;
        }
        if (d.usage) usage = d.usage;
      } catch (_) {
      }
    });
    if (!contentChars && reasoningBuf.trim()) {
      onDelta(reasoningBuf.trim());
      contentChars = reasoningBuf.trim().length;
    }
    if (!contentChars) throw new Error(`Empty streamed response from ${provider.toUpperCase()} API.`);
    return { usage };
  }
  async function callAiTranscribe({
    provider = "groq",
    apiKey = "",
    model = "",
    endpointUrl = "",
    audioBase64 = "",
    mimeType = "audio/webm",
    language = ""
  }) {
    if (!audioBase64) throw new Error("Missing audio payload for transcription.");
    const prov = String(provider || "groq").toLowerCase();
    const key = String(apiKey || "").trim();
    if (prov !== "custom" && !key) {
      throw new Error(`API key for ${prov.toUpperCase()} STT is missing. Set it in Voice / STT Settings or in AI Provider keys.`);
    }
    const binary = atob(audioBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const safeMime = String(mimeType || "audio/webm").split(";")[0] || "audio/webm";
    const ext = safeMime.includes("mp4") ? "m4a" : safeMime.includes("ogg") ? "ogg" : safeMime.includes("wav") ? "wav" : "webm";
    if (prov === "gemini") {
      const gModel = model || "gemini-2.5-flash";
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${gModel}:generateContent`;
      const langHint = language ? ` Language hint: ${language}.` : "";
      const res2 = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{
            role: "user",
            parts: [
              { text: `Transcribe this speech accurately into plain text only. Output only the spoken words with no quotes or commentary.${langHint}` },
              { inline_data: { mime_type: safeMime, data: audioBase64 } }
            ]
          }],
          generationConfig: { temperature: 0 }
        })
      });
      if (!res2.ok) {
        const errJson = await res2.json().catch(() => ({}));
        throw new Error(errJson?.error?.message || `Gemini STT HTTP ${res2.status}`);
      }
      const data2 = await res2.json();
      const text = (data2.candidates?.[0]?.content?.parts || []).map((p) => p && typeof p.text === "string" ? p.text : "").join("").trim();
      return { text, provider: "gemini", model: gModel };
    }
    let targetUrl = "https://api.groq.com/openai/v1/audio/transcriptions";
    let activeModel = model || "whisper-large-v3-turbo";
    if (prov === "openai") {
      targetUrl = "https://api.openai.com/v1/audio/transcriptions";
      activeModel = model || "whisper-1";
    } else if (prov === "custom") {
      const raw = String(endpointUrl || "").trim().replace(/\/+$/, "");
      if (!raw) throw new Error("Custom STT Endpoint URL is missing. Set it in Voice / STT Settings.");
      targetUrl = /\/audio\/transcriptions$/i.test(raw) ? raw : `${raw}/audio/transcriptions`;
      activeModel = model || "whisper-1";
    }
    const form = new FormData();
    form.append("file", new Blob([bytes], { type: safeMime }), `voice.${ext}`);
    form.append("model", activeModel);
    if (language) form.append("language", String(language).split("-")[0].toLowerCase());
    const headers = {};
    if (key) headers["Authorization"] = `Bearer ${key}`;
    const res = await fetch(targetUrl, { method: "POST", headers, body: form });
    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson?.error?.message || `${prov.toUpperCase()} STT HTTP ${res.status}`);
    }
    const data = await res.json();
    return { text: String(data?.text || "").trim(), provider: prov, model: activeModel };
  }

  // src/bg/settings.js
  var DEFAULT_SETTINGS = {
    maxRequests: 1e3,
    /* per-tab capture cap */
    maxBodyBytes: 32e3,
    /* per-body truncation inside the page hook */
    retentionMinutes: 0,
    /* 0 = keep until cleared */
    captureDomEvents: true,
    captureErrors: true,
    captureInitiator: true,
    includeDomains: [],
    /* only capture these hosts (substring match) when non-empty */
    excludeDomains: [],
    /* never capture these hosts (substring match) */
    maskSensitive: false,
    aiRedactPII: true,
    aiStreaming: true,
    theme: "system",
    onboardingDone: false,
    showInfoHints: true
  };
  function hostOf(url) {
    try {
      return new URL(url).hostname;
    } catch (_) {
      return "";
    }
  }

  // src/bg/indexeddb.js
  var DB_NAME = "tdm_inspector";
  var DB_VERSION = 1;
  var _dbPromise = null;
  function openDb() {
    if (_dbPromise) return _dbPromise;
    _dbPromise = new Promise((resolve, reject) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains("requests")) {
            const store = db.createObjectStore("requests", { keyPath: "key" });
            store.createIndex("tabId", "tabId", { unique: false });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      } catch (err) {
        reject(err);
      }
    });
    _dbPromise.catch(() => {
      _dbPromise = null;
    });
    return _dbPromise;
  }
  async function idbPutMany(tabId, records) {
    if (!records.length) return;
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction("requests", "readwrite");
      const store = tx.objectStore("requests");
      for (const r of records) store.put({ key: `${tabId}:${r.id}`, tabId, rec: r });
      tx.oncomplete = () => resolve(void 0);
      tx.onerror = () => reject(tx.error);
    });
  }
  async function idbDeleteKeys(tabId, ids) {
    if (!ids.length) return;
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction("requests", "readwrite");
      const store = tx.objectStore("requests");
      for (const id of ids) store.delete(`${tabId}:${id}`);
      tx.oncomplete = () => resolve(void 0);
      tx.onerror = () => reject(tx.error);
    });
  }
  async function idbClearTab(tabId) {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction("requests", "readwrite");
      const idx = tx.objectStore("requests").index("tabId");
      const cur = idx.openKeyCursor(IDBKeyRange.only(tabId));
      cur.onsuccess = () => {
        const c = cur.result;
        if (c) {
          tx.objectStore("requests").delete(c.primaryKey);
          c.continue();
        }
      };
      tx.oncomplete = () => resolve(void 0);
      tx.onerror = () => reject(tx.error);
    });
  }
  async function idbLoadTab(tabId) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("requests", "readonly");
      const idx = tx.objectStore("requests").index("tabId");
      const req = idx.getAll(IDBKeyRange.only(tabId));
      req.onsuccess = () => {
        const list = (req.result || []).map((row) => row.rec).filter(Boolean);
        list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  }
  async function idbStats() {
    try {
      const db = await openDb();
      return await new Promise((resolve) => {
        const tx = db.transaction("requests", "readonly");
        const req = tx.objectStore("requests").count();
        req.onsuccess = () => resolve({ records: req.result });
        req.onerror = () => resolve({ records: 0 });
      });
    } catch (_) {
      return { records: 0 };
    }
  }

  // src/bg/operator-actions.js
  async function pageExecConsole(code, lastApi) {
    const t0 = performance.now();
    const logs = [];
    const serialize = (v) => {
      try {
        if (v === void 0) return "undefined";
        if (v === null || typeof v === "number" || typeof v === "boolean" || typeof v === "string") return v;
        if (typeof Element !== "undefined" && v instanceof Element) {
          return `<${v.tagName.toLowerCase()}${v.id ? "#" + v.id : ""}${v.className ? "." + String(v.className).trim().replace(/\s+/g, ".") : ""}>`;
        }
        return JSON.parse(JSON.stringify(v));
      } catch (_) {
        return String(v);
      }
    };
    const orig = { log: console.log, warn: console.warn, error: console.error, table: console.table };
    const cap = (level) => (...args) => {
      logs.push({ level, args: args.map((a) => typeof a === "string" ? a : JSON.stringify(serialize(a))).join(" ") });
      orig[level]?.apply(console, args);
    };
    console.log = cap("log");
    console.warn = cap("warn");
    console.error = cap("error");
    console.table = cap("table");
    try {
      const $ = (sel) => document.querySelector(sel);
      const $$ = (sel) => Array.from(document.querySelectorAll(sel));
      const copy = (val) => {
        const txt = typeof val === "string" ? val : JSON.stringify(val, null, 2);
        navigator.clipboard?.writeText(txt).catch(() => {
        });
        return txt;
      };
      const AsyncFn = Object.getPrototypeOf(async function() {
      }).constructor;
      let fn;
      try {
        fn = new AsyncFn("$", "$$", "$lastApi", "copy", `return (
${code}
);`);
      } catch (_) {
        const parts = code.split(/(?:\n|;)+/).map((s) => s.trim()).filter(Boolean);
        if (parts.length > 1) {
          const head = parts.slice(0, -1).join(";\n");
          const tail = parts[parts.length - 1];
          try {
            fn = new AsyncFn("$", "$$", "$lastApi", "copy", `${head};
return (
${tail}
);`);
          } catch (_2) {
            fn = new AsyncFn("$", "$$", "$lastApi", "copy", code);
          }
        } else {
          fn = new AsyncFn("$", "$$", "$lastApi", "copy", code);
        }
      }
      const raw = await fn($, $$, lastApi, copy);
      return { ok: true, value: serialize(raw), logs, elapsed: Math.round(performance.now() - t0) };
    } catch (err) {
      const e = (
        /** @type {Error} */
        err
      );
      return {
        ok: false,
        error: String(e?.message || err),
        logs,
        elapsed: Math.round(performance.now() - t0)
      };
    } finally {
      Object.assign(console, orig);
    }
  }
  function pageQueryElements(kind) {
    const collectAll = (root, sel2) => {
      const out = [];
      try {
        out.push(...root.querySelectorAll(sel2));
        for (const el of root.querySelectorAll("*")) {
          if (el.shadowRoot) out.push(...collectAll(el.shadowRoot, sel2));
        }
        if ("querySelectorAll" in root) {
          for (const frame of root.querySelectorAll("iframe")) {
            try {
              if (frame.contentDocument) out.push(...collectAll(frame.contentDocument, sel2));
            } catch (_) {
            }
          }
        }
      } catch (_) {
      }
      return out;
    };
    const cssSelector = (el) => {
      if (el.id) return `#${CSS.escape(el.id)}`;
      const name = el.getAttribute("name");
      if (name) return `${el.tagName.toLowerCase()}[name="${name.replace(/"/g, '\\"')}"]`;
      const parts = [];
      let cur = el;
      while (cur && cur.nodeType === 1 && cur !== document.body && parts.length < 12) {
        if (cur.id) {
          parts.unshift(`#${CSS.escape(cur.id)}`);
          break;
        }
        let seg = cur.tagName.toLowerCase();
        const parent = cur.parentElement;
        if (parent) {
          const tag = cur.tagName;
          const sibs = Array.from(parent.children).filter((c) => c.tagName === tag);
          if (sibs.length > 1) seg += `:nth-of-type(${sibs.indexOf(cur) + 1})`;
        }
        parts.unshift(seg);
        const candidate = parts.join(" > ");
        try {
          if (document.querySelectorAll(candidate).length === 1) return candidate;
        } catch (_) {
        }
        cur = parent;
      }
      return parts.join(" > ") || el.tagName.toLowerCase();
    };
    const labelOfEl = (el) => {
      const id = el.id;
      const prevLbl = el.parentElement?.previousElementSibling && /^(LABEL|SPAN|P|DIV|TH|H[1-6])$/.test(el.parentElement.previousElementSibling.tagName) ? el.parentElement.previousElementSibling : null;
      const grandParent = el.parentElement?.parentElement;
      const singleGrandLbl = grandParent && grandParent.querySelectorAll("input,select,textarea").length <= 1 ? grandParent.querySelector("label") || grandParent.querySelector("span, p, div, h1, h2, h3, h4") : null;
      const root = (
        /** @type {Document | ShadowRoot} */
        el.getRootNode ? el.getRootNode() : document
      );
      const lbl = id && (root.querySelector?.(`label[for="${CSS.escape(id)}"]`) || document.querySelector(`label[for="${CSS.escape(id)}"]`)) || el.closest("label") || el.parentElement?.querySelector("label") || prevLbl || singleGrandLbl;
      return (lbl?.textContent || el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.getAttribute("name") || el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 60);
    };
    if (kind === "images") {
      const imgs = [];
      const seen = /* @__PURE__ */ new Set();
      for (const img of collectAll(document, "img")) {
        const src = (
          /** @type {HTMLImageElement} */
          img.currentSrc || img.getAttribute("src") || ""
        );
        if (!src || seen.has(src)) continue;
        seen.add(src);
        const rect = img.getBoundingClientRect();
        imgs.push({
          src,
          alt: img.getAttribute("alt") || "",
          width: Math.round(
            /** @type {HTMLImageElement} */
            img.naturalWidth || rect.width
          ),
          height: Math.round(
            /** @type {HTMLImageElement} */
            img.naturalHeight || rect.height
          ),
          kind: "img"
        });
      }
      for (const el of collectAll(document, "*").slice(0, 600)) {
        const bg = getComputedStyle(el).backgroundImage;
        if (bg && bg !== "none") {
          const m = bg.match(/url\(["']?(https?:[^"')]+|data:image\/[^"')]+)["']?\)/i);
          if (m && !seen.has(m[1])) {
            seen.add(m[1]);
            imgs.push({ src: m[1], alt: "CSS background", width: 0, height: 0, kind: "bg" });
          }
        }
      }
      return { kind, items: imgs.slice(0, 60) };
    }
    if (kind === "brokenimages") {
      const broken = collectAll(document, "img").filter((img) => {
        const im = (
          /** @type {HTMLImageElement} */
          img
        );
        const src = im.currentSrc || im.getAttribute("src") || "";
        return !src || im.complete && im.naturalWidth === 0;
      }).slice(0, 60).map((img) => ({
        tag: "img",
        type: "broken",
        label: img.getAttribute("alt") || img.getAttribute("src") || "Broken image",
        href: (
          /** @type {HTMLImageElement} */
          img.currentSrc || img.getAttribute("src") || ""
        ),
        selector: cssSelector(img),
        value: "",
        options: []
      }));
      return { kind, items: broken };
    }
    if (kind === "tables") {
      const tables = collectAll(document, "table").slice(0, 10).map((t, idx) => {
        const rows = Array.from(t.querySelectorAll("tr")).slice(0, 30).map(
          (tr) => Array.from(tr.querySelectorAll("th,td")).map((c) => (c.textContent || "").trim().slice(0, 120))
        );
        return { index: idx + 1, rows, selector: cssSelector(t) };
      });
      return { kind, items: tables };
    }
    if (kind === "contacts") {
      const rawText = document.body?.innerText || "";
      const emailSet = /* @__PURE__ */ new Set();
      const phoneSet = /* @__PURE__ */ new Set();
      for (const m of rawText.matchAll(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi)) {
        emailSet.add(m[0]);
      }
      for (const a of collectAll(document, 'a[href^="mailto:"]')) {
        const addr = (a.getAttribute("href") || "").replace(/^mailto:/i, "").split("?")[0].trim();
        if (addr) emailSet.add(addr);
      }
      for (const a of collectAll(document, 'a[href^="tel:"]')) {
        const ph = (a.getAttribute("href") || "").replace(/^tel:/i, "").trim();
        if (ph) phoneSet.add(ph);
      }
      for (const m of rawText.matchAll(/(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{2,4})[\s.-]\d{3,4}[\s.-]\d{3,4}\b/g)) {
        const digits = m[0].replace(/\D/g, "");
        if (digits.length >= 7 && digits.length <= 15) phoneSet.add(m[0].trim());
      }
      return {
        kind,
        emails: Array.from(emailSet).slice(0, 40),
        phones: Array.from(phoneSet).slice(0, 40),
        items: []
      };
    }
    const selectorMap = {
      dropdowns: 'select, [role="combobox"], [role="listbox"]',
      buttons: 'button, input[type="button"], input[type="submit"], input[type="reset"], [role="button"], [role="menuitem"], [role="tab"], [role="switch"], [onclick]',
      checkboxes: 'input[type="checkbox"], input[type="radio"], [role="switch"], [role="checkbox"], [role="radio"]',
      searchboxes: 'input[type="search"], [role="searchbox"], input[name*="search" i], input[placeholder*="search" i], input[aria-label*="search" i]',
      textboxes: 'input[type="text"], input[type="search"], input[type="email"], input[type="tel"], input[type="url"], input[type="number"], input:not([type]), textarea',
      inputs: 'input:not([type="hidden"]), textarea, select',
      links: "a[href]",
      files: 'input[type="file"]',
      forms: "form"
    };
    const findRelatedButton = (node) => {
      const scope = node.closest("form") || node.parentElement?.parentElement || node.parentElement;
      if (!scope) return null;
      const btns = Array.from(
        scope.querySelectorAll('button, input[type="submit"], input[type="button"], [role="button"]')
      );
      const preferred = btns.find(
        (b) => /search|submit|go|find|send|apply|filter|lookup/i.test(
          `${b.textContent || ""} ${b.getAttribute("aria-label") || ""} ${b.getAttribute("value") || ""} ${b.getAttribute("type") || ""}`
        )
      ) || btns[0];
      if (!preferred) return null;
      const lbl = (preferred.textContent || preferred.getAttribute("aria-label") || preferred.getAttribute("value") || "Submit").trim().slice(0, 28);
      return { selector: cssSelector(preferred), label: lbl || "Submit" };
    };
    const sel = selectorMap[kind] || selectorMap.inputs;
    let nodes = collectAll(document, sel);
    if (kind === "buttons") {
      const seen = new Set(nodes);
      const maxArea = Math.max(1, window.innerWidth * window.innerHeight * 0.5);
      for (const el of collectAll(document, "a, div, span, li, label, img, svg").slice(0, 500)) {
        if (seen.has(el)) continue;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0 || r.width * r.height > maxArea) continue;
        const hasHandler = typeof /** @type {any} */
        el.onclick === "function" || el.hasAttribute("onclick");
        const isPointer = getComputedStyle(el).cursor === "pointer";
        if ((hasHandler || isPointer) && !nodes.some((n) => n !== el && n.contains(el))) {
          seen.add(el);
          nodes.push(el);
        }
      }
    }
    if (kind === "links") {
      const visible = [];
      const hidden = [];
      const seenHref = /* @__PURE__ */ new Set();
      for (const el of nodes) {
        const href = (
          /** @type {HTMLAnchorElement} */
          el.href || el.getAttribute("href") || ""
        );
        const key = `${href}|${(el.textContent || "").trim().slice(0, 40)}`;
        if (!href || seenHref.has(key)) continue;
        seenHref.add(key);
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) visible.push(el);
        else hidden.push(el);
      }
      nodes = [...visible, ...hidden];
    }
    if (kind === "inputs" || kind === "textboxes" || kind === "searchboxes") {
      nodes.sort((a, b) => {
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        const va = ra.width > 0 && ra.height > 0 ? 0 : 1;
        const vb = rb.width > 0 && rb.height > 0 ? 0 : 1;
        return va - vb;
      });
    }
    nodes = nodes.slice(0, kind === "links" ? 200 : 80);
    const items = nodes.map((node) => {
      const tag = node.tagName.toLowerCase();
      const type = node.getAttribute("type") || "";
      const rect = node.getBoundingClientRect();
      const label = labelOfEl(node);
      const options = tag === "select" ? Array.from(
        /** @type {HTMLSelectElement} */
        node.options
      ).map((o) => ({
        value: o.value,
        text: o.text.trim(),
        selected: o.selected
      })) : [];
      const relBtn = tag === "input" || tag === "textarea" ? findRelatedButton(node) : null;
      return {
        tag,
        type,
        visible: rect.width > 0 && rect.height > 0,
        label: label || tag,
        checked: type === "checkbox" || type === "radio" ? Boolean(
          /** @type {HTMLInputElement} */
          node.checked
        ) : node.getAttribute("aria-checked") === "true",
        href: tag === "a" ? (
          /** @type {HTMLAnchorElement} */
          node.href || node.getAttribute("href") || ""
        ) : "",
        selector: cssSelector(node),
        value: "value" in node && type !== "password" ? String(
          /** @type {any} */
          node.value || ""
        ) : "",
        options,
        relatedButtonSelector: relBtn?.selector || "",
        relatedButtonLabel: relBtn?.label || ""
      };
    });
    return { kind, items };
  }
  async function pageElementAction(op, selector, value) {
    const findDeepWithOffset = (root, ox = 0, oy = 0, depth = 0) => {
      const hit = root.querySelector(selector);
      if (hit) return { el: hit, ox, oy, frameDepth: depth };
      for (const el of root.querySelectorAll("*")) {
        if (el.shadowRoot) {
          const sub = findDeepWithOffset(el.shadowRoot, ox, oy, depth);
          if (sub) return sub;
        }
        if (el.tagName === "IFRAME") {
          try {
            const frame = (
              /** @type {HTMLIFrameElement} */
              el
            );
            if (frame.contentDocument) {
              const fr = frame.getBoundingClientRect();
              const sub = findDeepWithOffset(
                frame.contentDocument,
                ox + fr.left + (frame.clientLeft || 0),
                oy + fr.top + (frame.clientTop || 0),
                depth + 1
              );
              if (sub) return sub;
            }
          } catch (_) {
          }
        }
      }
      return null;
    };
    const waitScrollStable = async (win) => {
      const start = Date.now();
      let prevX = win.scrollX || 0;
      let prevY = win.scrollY || 0;
      let stableTicks = 0;
      while (Date.now() - start < 750 && stableTicks < 2) {
        await new Promise((r) => {
          const t = setTimeout(() => r(null), 50);
          if (typeof requestAnimationFrame === "function") {
            requestAnimationFrame(() => {
              clearTimeout(t);
              r(null);
            });
          }
        });
        const curX = win.scrollX || 0;
        const curY = win.scrollY || 0;
        if (Math.abs(curX - prevX) < 1 && Math.abs(curY - prevY) < 1) stableTicks += 1;
        else stableTicks = 0;
        prevX = curX;
        prevY = curY;
      }
    };
    const topRectOf = (el) => {
      const raw = el.getBoundingClientRect();
      let ox = 0;
      let oy = 0;
      let win = el.ownerDocument?.defaultView || null;
      try {
        while (win && win !== window.top) {
          const fe = win.frameElement;
          if (!fe) return null;
          const fr = fe.getBoundingClientRect();
          ox += fr.left + /** @type {HTMLElement} */
          (fe.clientLeft || 0);
          oy += fr.top + /** @type {HTMLElement} */
          (fe.clientTop || 0);
          win = fe.ownerDocument?.defaultView || null;
        }
      } catch (_) {
        return null;
      }
      return {
        x: Math.round(raw.left + ox),
        y: Math.round(raw.top + oy),
        width: Math.round(raw.width),
        height: Math.round(raw.height)
      };
    };
    const found = findDeepWithOffset(document, 0, 0, 0);
    if (!found) return { ok: false, error: `Element not found: ${selector}` };
    const target = found.el;
    const tag = target.tagName.toLowerCase();
    const elType = (
      /** @type {HTMLInputElement} */
      (target.type || "").toLowerCase()
    );
    const role = (target.getAttribute("role") || "").toLowerCase();
    const isDropdown = tag === "select" || role === "combobox" || role === "listbox";
    const isCheckbox = tag === "input" && (elType === "checkbox" || elType === "radio");
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    await waitScrollStable(target.ownerDocument?.defaultView || window);
    if (found.frameDepth > 0) await waitScrollStable(window);
    const rect = topRectOf(target);
    if (op === "highlight") {
      const htmlEl = (
        /** @type {HTMLElement} */
        target
      );
      const prev = htmlEl.style.outline;
      const prevShadow = htmlEl.style.boxShadow;
      htmlEl.style.outline = "3px solid #38bdf8";
      htmlEl.style.boxShadow = "0 0 0 6px rgba(56, 189, 248, 0.35)";
      setTimeout(() => {
        htmlEl.style.outline = prev;
        htmlEl.style.boxShadow = prevShadow;
      }, 2400);
      return { ok: true, op, rect, frameDepth: found.frameDepth, tag, isDropdown, isCheckbox };
    }
    if (op === "click" || op === "toggle") {
      const htmlTarget = (
        /** @type {HTMLElement} */
        target
      );
      const normalizeLines = (txt) => String(txt || "").split(/\n+/).map((s) => s.trim()).filter((s) => s.length > 0);
      const beforeSet = new Set(normalizeLines(document.body?.innerText || ""));
      const beforeDialogCount = document.querySelectorAll('[role="dialog"], dialog[open], [aria-modal="true"], .modal.show').length;
      const parentTr = htmlTarget.closest("tr");
      const prevNextTrText = parentTr?.nextElementSibling ? (
        /** @type {HTMLElement} */
        (parentTr.nextElementSibling.innerText || "").trim()
      ) : "";
      htmlTarget.click();
      return new Promise((resolve) => {
        setTimeout(() => {
          try {
            let revealedText = "";
            const dialogs = [...document.querySelectorAll('[role="dialog"], dialog[open], [aria-modal="true"], .modal.show, [data-state="open"]')];
            if (dialogs.length > beforeDialogCount || dialogs.length) {
              const topDlg = dialogs[dialogs.length - 1];
              const st = topDlg ? getComputedStyle(topDlg) : null;
              if (topDlg && st && st.display !== "none" && st.visibility !== "hidden") {
                const dlgTxt = (
                  /** @type {HTMLElement} */
                  (topDlg.innerText || "").trim()
                );
                if (dlgTxt && (!beforeSet.has(dlgTxt) || dialogs.length > beforeDialogCount)) {
                  revealedText = dlgTxt;
                }
              }
            }
            if (!revealedText && parentTr?.nextElementSibling) {
              const nextTxt = (
                /** @type {HTMLElement} */
                (parentTr.nextElementSibling.innerText || "").trim()
              );
              if (nextTxt && nextTxt !== prevNextTrText) {
                revealedText = nextTxt;
              }
            }
            if (!revealedText) {
              const afterLines = normalizeLines(document.body?.innerText || "");
              const diffLines = afterLines.filter((ln) => !beforeSet.has(ln));
              if (diffLines.length) revealedText = diffLines.join("\n");
            }
            let revealedJson = null;
            if (revealedText) {
              const trimmed = revealedText.trim();
              if (/^[\[{]/.test(trimmed)) {
                try {
                  revealedJson = JSON.parse(trimmed);
                } catch (_) {
                }
              }
              if (revealedJson == null) {
                const jsonMatch = trimmed.match(/(\{[\s\S]{2,}\}|\[[\s\S]{2,}\])/);
                if (jsonMatch) {
                  try {
                    revealedJson = JSON.parse(jsonMatch[1]);
                  } catch (_) {
                  }
                }
              }
            }
            resolve({
              ok: true,
              op,
              rect,
              frameDepth: found.frameDepth,
              tag,
              isDropdown,
              isCheckbox,
              checked: isCheckbox ? Boolean(
                /** @type {HTMLInputElement} */
                target.checked
              ) : void 0,
              revealedText: revealedText ? revealedText.slice(0, 6e3) : "",
              revealedJson
            });
          } catch (_) {
            resolve({ ok: true, op, rect, frameDepth: found.frameDepth, tag, isDropdown, isCheckbox, revealedText: "", revealedJson: null });
          }
        }, 320);
      });
    }
    if (op === "fill" || op === "select") {
      const input = (
        /** @type {any} */
        target
      );
      input.focus();
      const tag2 = input.tagName.toLowerCase();
      const proto = tag2 === "select" ? HTMLSelectElement.prototype : tag2 === "textarea" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
      if (input._valueTracker?.setValue) input._valueTracker.setValue("__tdm_prev__");
      const valStr = String(value ?? "");
      if (setter) setter.call(input, valStr);
      else input.value = valStr;
      try {
        input.dispatchEvent(new InputEvent("input", { bubbles: true, cancelable: true, inputType: "insertText", data: valStr }));
      } catch (_) {
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
      input.dispatchEvent(new Event("change", { bubbles: true }));
      input.dispatchEvent(new Event("blur", { bubbles: true }));
      return { ok: true, op, rect, frameDepth: found.frameDepth, tag: tag2, isDropdown, isCheckbox, value: input.value, verified: input.value === valStr };
    }
    if (op === "submit") {
      const form = target.closest("form");
      if (form && typeof form.requestSubmit === "function") {
        form.requestSubmit();
      } else if (form) {
        form.submit();
      } else {
        target.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, bubbles: true }));
        target.dispatchEvent(new KeyboardEvent("keyup", { key: "Enter", code: "Enter", keyCode: 13, bubbles: true }));
      }
      return { ok: true, op, rect, frameDepth: found.frameDepth, tag, isDropdown, isCheckbox };
    }
    return { ok: false, error: `Unknown op: ${op}` };
  }
  function pageFillField(fieldQuery, value, shouldSubmit) {
    const normQ = String(fieldQuery || "").trim().toLowerCase().replace(/[.…?!:]+$/g, "").replace(/\b(passwork|pasword|passwrd|pwd)\b/g, "password").replace(/\b(uname|usr)\b/g, "username").replace(/\bcal[ae]nd[ae]r\b/g, " ").replace(/\b(?:strat|strt)\b/g, "start").replace(/\bfrm\b/g, "from").replace(/\bendate\b/g, "end date").replace(/\b(?:startate|stadate)\b/g, "start date").replace(/\b(from|to|start|end)(date|data)\b/g, "$1 date").replace(/\bform\s+(date|data)\b/g, "from date").replace(/\b(from|to|start|end)\s+data\b/g, "$1 date").replace(/\s+/g, " ").trim();
    if (!normQ) return { ok: false, error: "Missing field name" };
    const terms = normQ.split(/\s+/).filter(Boolean);
    const buildSel = (el) => {
      if (el.id) return "#" + CSS.escape(el.id);
      const parts = [];
      let cur = el;
      while (cur && cur.nodeType === 1 && cur !== document.body && parts.length < 5) {
        let s = cur.tagName.toLowerCase();
        if (cur.id) {
          parts.unshift("#" + CSS.escape(cur.id));
          break;
        }
        const sibs = cur.parentElement ? Array.from(cur.parentElement.children).filter((c) => c.tagName === cur?.tagName) : [];
        if (sibs.length > 1) s += `:nth-of-type(${sibs.indexOf(cur) + 1})`;
        parts.unshift(s);
        cur = cur.parentElement;
      }
      return parts.join(" > ");
    };
    const labelOf = (el) => {
      const id = el.id;
      const prevLbl = el.parentElement?.previousElementSibling && /^(LABEL|SPAN|P|DIV|TH|H[1-6])$/.test(el.parentElement.previousElementSibling.tagName) ? el.parentElement.previousElementSibling : null;
      const grandParent = el.parentElement?.parentElement;
      const singleGrandLbl = grandParent && grandParent.querySelectorAll("input,select,textarea").length <= 1 ? grandParent.querySelector("label") || grandParent.querySelector("span, p, div, h1, h2, h3, h4") : null;
      const root = (
        /** @type {Document | ShadowRoot} */
        el.getRootNode ? el.getRootNode() : document
      );
      const lbl = id && (root.querySelector?.(`label[for="${CSS.escape(id)}"]`) || document.querySelector(`label[for="${CSS.escape(id)}"]`)) || el.closest("label") || el.parentElement?.querySelector("label") || prevLbl || singleGrandLbl;
      return [
        lbl?.textContent || "",
        el.getAttribute("aria-label") || "",
        el.getAttribute("placeholder") || "",
        el.getAttribute("name") || "",
        el.id || "",
        el.getAttribute("title") || "",
        /** @type {HTMLInputElement} */
        el.type || ""
      ].join(" ").trim().replace(/\s+/g, " ");
    };
    const normalizeDate = (raw, isNative) => {
      const s = String(raw ?? "").trim().replace(/\s+(?:in|on|from)\s+(?:the\s+)?(?:cal[ae]nd[ae]r|date\s*picker)\b/gi, "").replace(/\s*([-/.])\s*/g, "$1").trim();
      if (!isNative) return s;
      const months = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12" };
      const iso = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(s);
      if (iso) return `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;
      const dmy = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(s);
      if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
      const dMonY = /^(\d{1,2})\s+([a-z]{3,9})[,\s]+(\d{4})$/i.exec(s);
      if (dMonY && months[dMonY[2].slice(0, 3).toLowerCase()]) {
        return `${dMonY[3]}-${months[dMonY[2].slice(0, 3).toLowerCase()]}-${dMonY[1].padStart(2, "0")}`;
      }
      const monDY = /^([a-z]{3,9})\s+(\d{1,2})[,\s]+(\d{4})$/i.exec(s);
      if (monDY && months[monDY[1].slice(0, 3).toLowerCase()]) {
        return `${monDY[3]}-${months[monDY[1].slice(0, 3).toLowerCase()]}-${monDY[2].padStart(2, "0")}`;
      }
      return s;
    };
    const collectDeepInPage = (root, sel) => {
      const out = [];
      try {
        out.push(...root.querySelectorAll(sel));
        for (const el of root.querySelectorAll("*")) {
          if (el.shadowRoot) out.push(...collectDeepInPage(el.shadowRoot, sel));
        }
        if ("querySelectorAll" in root) {
          for (const frame of root.querySelectorAll("iframe")) {
            try {
              if (frame.contentDocument) out.push(...collectDeepInPage(frame.contentDocument, sel));
            } catch (_) {
            }
          }
        }
      } catch (_) {
      }
      return out;
    };
    const collectInputsDeep = (root) => collectDeepInPage(root, 'input, textarea, select, [role="combobox"], [role="listbox"]');
    const fields = collectInputsDeep(document).filter((el) => {
      const inp = (
        /** @type {HTMLInputElement} */
        el
      );
      if (inp.disabled || inp.getAttribute?.("aria-disabled") === "true") return false;
      const rRole = (inp.getAttribute?.("role") || "").toLowerCase();
      const isAriaPicker = rRole === "combobox" || rRole === "listbox";
      const t = (inp.type || "").toLowerCase();
      if (!isAriaPicker && (t === "hidden" || t === "file" || t === "submit" || t === "button")) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
    let best = null;
    let bestScore = 0;
    const looksCss = /[>#.\[: ]/.test(fieldQuery) && (fieldQuery.includes(">") || fieldQuery.includes(":") || fieldQuery.startsWith("#") || fieldQuery.startsWith("[") || fieldQuery.startsWith("."));
    if (looksCss) {
      try {
        const direct = document.querySelector(fieldQuery);
        if (direct && fields.includes(direct)) {
          best = direct;
          bestScore = 999;
        }
      } catch (_) {
      }
      if (!best) {
        for (const el of fields) {
          try {
            if (el.matches(fieldQuery)) {
              best = el;
              bestScore = 999;
              break;
            }
          } catch (_) {
          }
        }
      }
    }
    const ordM = normQ.match(/\b(1st|first|2nd|second|3rd|third|4th|fourth|last)\b/);
    if (!best && ordM) {
      const ordMap = { "1st": 0, first: 0, "2nd": 1, second: 1, "3rd": 2, third: 2, "4th": 3, fourth: 3, last: -1 };
      const ordIdx = ordMap[
        /** @type {keyof typeof ordMap} */
        ordM[1]
      ];
      const cleanTerms = terms.filter((t) => t !== ordM[1]);
      let pool = fields.filter((el) => {
        const inp = (
          /** @type {HTMLInputElement} */
          el
        );
        const t = (inp.type || "").toLowerCase();
        if (cleanTerms.includes("date") || cleanTerms.includes("calendar")) {
          return t === "date" || t === "datetime-local" || /date|cal/i.test(labelOf(el));
        }
        if (!cleanTerms.length) return true;
        const meta = labelOf(el).toLowerCase();
        return cleanTerms.some((term) => meta.includes(term));
      });
      if (!pool.length) pool = fields;
      if (pool.length) {
        best = ordIdx === -1 ? pool[pool.length - 1] : pool[ordIdx] || null;
        if (best) bestScore = 500;
      }
    }
    const wantEnd = /\b(end|to)\b/.test(normQ) && !/\b(start|from)\b/.test(normQ);
    const wantStart = /\b(start|from)\b/.test(normQ) && !/\b(end|to)\b/.test(normQ);
    const scoreFields = (termList, needle) => {
      for (const el of fields) {
        const inp = (
          /** @type {HTMLInputElement} */
          el
        );
        const meta = labelOf(el).toLowerCase();
        const hits = termList.filter((t) => meta.includes(t)).length;
        if (!hits) continue;
        if (wantEnd && /\b(start|from)\b/.test(meta) && !/\b(end|to)\b/.test(meta)) continue;
        if (wantStart && /\b(end|to)\b/.test(meta) && !/\b(start|from)\b/.test(meta)) continue;
        const exact = meta.includes(needle) ? 5 : 0;
        const roPenalty = inp.readOnly ? 0 : 1;
        const score = hits * 2 + exact + roPenalty;
        if (score > bestScore) {
          bestScore = score;
          best = el;
        }
      }
    };
    if (!best) scoreFields(terms, normQ);
    if (!best && /\b(from|start|to|end)\b/.test(normQ)) {
      const swapQ = normQ.split(" ").map((w) => w === "from" ? "start" : w === "start" ? "from" : w === "to" ? "end" : w === "end" ? "to" : w).join(" ");
      scoreFields(swapQ.split(/\s+/).filter(Boolean), swapQ);
    }
    if (!best && (wantEnd || wantStart)) {
      const datePool = fields.filter((el) => {
        const t = (
          /** @type {HTMLInputElement} */
          (el.type || "").toLowerCase()
        );
        return t === "date" || t === "datetime-local" || /date|yyyy|dd-mm/i.test(labelOf(el));
      });
      if (wantEnd && datePool.length >= 2) best = datePool[1];
      else if (wantStart && datePool.length >= 1) best = datePool[0];
    }
    if (!best) return { ok: false, error: `No visible form field matching "${fieldQuery}"` };
    best.scrollIntoView({ behavior: "smooth", block: "center" });
    best.focus();
    const tag = best.tagName.toLowerCase();
    const isSecret = (best.type || "").toLowerCase() === "password";
    let appliedValue = String(value ?? "");
    const role = (best.getAttribute?.("role") || "").toLowerCase();
    if (tag === "select") {
      const want = appliedValue.toLowerCase();
      const opt = Array.from(
        /** @type {HTMLSelectElement} */
        best.options
      ).find(
        (o) => o.value.toLowerCase() === want || o.textContent.trim().toLowerCase() === want || o.textContent.trim().toLowerCase().includes(want)
      );
      if (!opt) return { ok: false, error: `Option "${value}" not found in select` };
      const selSetter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
      if (best._valueTracker?.setValue) best._valueTracker.setValue("__tdm_prev__");
      if (selSetter) selSetter.call(best, opt.value);
      else best.value = opt.value;
      appliedValue = opt.value;
      best.dispatchEvent(new Event("input", { bubbles: true }));
      best.dispatchEvent(new Event("change", { bubbles: true }));
    } else if (role === "combobox" || role === "listbox") {
      const want = appliedValue.toLowerCase();
      const findOption = () => {
        const ctrlId = best.getAttribute("aria-controls") || best.getAttribute("aria-owns") || "";
        const root = (
          /** @type {Document | ShadowRoot} */
          best.getRootNode ? best.getRootNode() : document
        );
        const container = ctrlId && (root.querySelector?.(`#${CSS.escape(ctrlId)}`) || document.getElementById(ctrlId)) || document;
        const opts = collectDeepInPage(container === document ? document : (
          /** @type {Document | ShadowRoot} */
          container
        ), '[role="option"]');
        return opts.find((o) => {
          const txt = (o.textContent || "").trim().toLowerCase();
          const val = (o.getAttribute("data-value") || o.getAttribute("value") || "").trim().toLowerCase();
          return txt === want || val === want || txt.includes(want);
        }) || null;
      };
      let opt = findOption();
      if (!opt) {
        try {
          best.click();
        } catch (_) {
        }
        opt = findOption();
      }
      if (!opt) return { ok: false, error: `Option "${value}" not found in ARIA ${role}` };
      opt.click();
      appliedValue = (opt.textContent || appliedValue).trim();
    } else {
      const isNativeDate = (best.type || "").toLowerCase() === "date";
      appliedValue = isNativeDate || /\d{1,2}\s*[-/]\s*\d{1,2}\s*[-/]\s*\d{4}/.test(appliedValue) || /\bin\s+cal[ae]nd[ae]r\b/i.test(appliedValue) ? normalizeDate(appliedValue, isNativeDate) : appliedValue;
      const wasReadOnly = Boolean(best.readOnly);
      if (wasReadOnly) {
        try {
          best.click();
        } catch (_) {
        }
        best.readOnly = false;
      }
      const proto = tag === "textarea" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
      if (best._valueTracker?.setValue) best._valueTracker.setValue("__tdm_prev__");
      if (setter) setter.call(best, appliedValue);
      else best.value = appliedValue;
      if (isNativeDate && !best.value && /^\d{4}-\d{2}-\d{2}$/.test(appliedValue)) {
        try {
          best.valueAsDate = /* @__PURE__ */ new Date(`${appliedValue}T00:00:00.000Z`);
        } catch (_) {
        }
      }
      try {
        best.dispatchEvent(new InputEvent("input", { bubbles: true, cancelable: true, inputType: "insertText", data: appliedValue }));
      } catch (_) {
        best.dispatchEvent(new Event("input", { bubbles: true }));
      }
      best.dispatchEvent(new Event("change", { bubbles: true }));
      best.dispatchEvent(new Event("blur", { bubbles: true }));
      if (wasReadOnly) best.readOnly = true;
    }
    const readBack = role === "combobox" || role === "listbox" ? String(best.value ?? best.getAttribute?.("aria-valuetext") ?? best.textContent ?? "").trim() : String(best.value ?? "");
    const verified = tag === "select" ? readBack === appliedValue : role === "combobox" || role === "listbox" ? readBack.toLowerCase().includes(appliedValue.toLowerCase()) || Boolean(readBack) : readBack === appliedValue || isSecret && Boolean(readBack);
    if (shouldSubmit) {
      const form = best.form || best.closest("form");
      const subBtn = form?.querySelector('button[type="submit"], input[type="submit"]');
      if (subBtn) subBtn.click();
      else if (form && typeof form.requestSubmit === "function") form.requestSubmit();
      else best.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", bubbles: true }));
    }
    const shortLabelOf = (el) => {
      const root = (
        /** @type {Document | ShadowRoot} */
        el.getRootNode ? el.getRootNode() : document
      );
      const id = el.id;
      const directLbl = id && (root.querySelector?.(`label[for="${CSS.escape(id)}"]`) || document.querySelector(`label[for="${CSS.escape(id)}"]`)) || el.closest("label");
      const clean = (s) => String(s || "").replace(/\s+/g, " ").trim();
      const pick = clean(directLbl?.textContent) || clean(el.getAttribute("aria-label")) || clean(el.getAttribute("placeholder")) || clean(el.getAttribute("name")) || clean(el.id) || clean(el.getAttribute("title")) || el.tagName.toLowerCase();
      return pick.slice(0, 40);
    };
    const topViewportRect = (el) => {
      const raw = el.getBoundingClientRect?.();
      if (!raw || raw.width <= 0 || raw.height <= 0) return null;
      let ox = 0;
      let oy = 0;
      let win = el.ownerDocument?.defaultView || null;
      try {
        while (win && win !== win.top) {
          const fe = win.frameElement;
          if (!fe) return null;
          const fr = fe.getBoundingClientRect();
          ox += fr.left + /** @type {HTMLElement} */
          (fe.clientLeft || 0);
          oy += fr.top + /** @type {HTMLElement} */
          (fe.clientTop || 0);
          win = fe.ownerDocument?.defaultView || null;
        }
      } catch (_) {
        return null;
      }
      return {
        x: Math.round(raw.left + ox),
        y: Math.round(raw.top + oy),
        width: Math.round(raw.width),
        height: Math.round(raw.height)
      };
    };
    const fillRect = topViewportRect(best);
    return {
      ok: true,
      filled: {
        tag,
        type: best.type || tag,
        label: shortLabelOf(best),
        selector: buildSel(best),
        value: isSecret ? "[REDACTED]" : readBack || appliedValue,
        actualValue: isSecret ? "[REDACTED]" : readBack,
        verified,
        isSecret,
        isDropdown: tag === "select" || role === "combobox" || role === "listbox",
        rect: fillRect,
        url: location.href
      }
    };
  }
  function pageAutoFillForms() {
    const fields = Array.from(
      document.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]), textarea, select')
    ).filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && !/** @type {HTMLInputElement} */
      el.disabled;
    });
    const filled = [];
    for (const el of fields.slice(0, 25)) {
      const tag = el.tagName.toLowerCase();
      const type = (el.getAttribute("type") || "").toLowerCase();
      const label = (el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.getAttribute("name") || tag).trim();
      if (tag === "select") {
        const sel = (
          /** @type {HTMLSelectElement} */
          el
        );
        if (sel.options.length > 1 && sel.selectedIndex <= 0) {
          sel.selectedIndex = 1;
          sel.dispatchEvent(new Event("change", { bubbles: true }));
          filled.push({ label, value: sel.options[1].text || sel.value });
        }
        continue;
      }
      if (type === "checkbox" || type === "radio") {
        const chk = (
          /** @type {HTMLInputElement} */
          el
        );
        if (!chk.checked) {
          chk.checked = true;
          chk.dispatchEvent(new Event("change", { bubbles: true }));
          filled.push({ label, value: "checked" });
        }
        continue;
      }
      const inp = (
        /** @type {HTMLInputElement | HTMLTextAreaElement} */
        el
      );
      if (inp.value && inp.value.trim()) continue;
      const hint = `${type} ${label}`.toLowerCase();
      let val = "Sample text";
      if (type === "email" || /email/.test(hint)) val = "qa.user@example.com";
      else if (type === "tel" || /phone|mobile/.test(hint)) val = "+1-555-019-2834";
      else if (type === "password" || /pass/.test(hint)) val = "TestPass@123";
      else if (type === "url" || /url|web/.test(hint)) val = "https://example.com";
      else if (type === "number" || /age|qty|zip|num/.test(hint)) val = "42";
      else if (type === "date") val = "2026-12-13";
      else if (/name/.test(hint)) val = "Alex Morgan";
      else if (/search|query/.test(hint)) val = "dashboard";
      inp.focus();
      const anyInp = (
        /** @type {any} */
        inp
      );
      const proto = tag === "textarea" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
      if (anyInp._valueTracker?.setValue) anyInp._valueTracker.setValue("__tdm_prev__");
      if (setter) setter.call(inp, val);
      else inp.value = val;
      try {
        inp.dispatchEvent(new InputEvent("input", { bubbles: true, cancelable: true, inputType: "insertText", data: val }));
      } catch (_) {
        inp.dispatchEvent(new Event("input", { bubbles: true }));
      }
      inp.dispatchEvent(new Event("change", { bubbles: true }));
      inp.dispatchEvent(new Event("blur", { bubbles: true }));
      const er = inp.getBoundingClientRect?.() || { left: 0, top: 0, width: 0, height: 0 };
      filled.push({
        label,
        value: type === "password" ? "***" : inp.value || val,
        rect: { x: Math.round(er.left || 0), y: Math.round(er.top || 0), width: Math.round(er.width || 0), height: Math.round(er.height || 0) }
      });
    }
    return { ok: true, count: filled.length, filled, rect: filled[0]?.rect || null };
  }
  function pageRunFullAudit() {
    const abs = (u) => {
      try {
        return new URL(u, location.href).href;
      } catch (_) {
        return u;
      }
    };
    const sel = (el) => {
      if (el.id) return `#${el.id}`;
      const p = [];
      let n = el;
      while (n && n.nodeType === 1 && p.length < 4) {
        let s = n.tagName.toLowerCase();
        if (n.className && typeof n.className === "string") {
          const cls = n.className.trim().split(/\s+/).filter(Boolean).slice(0, 2);
          if (cls.length) s += "." + cls.join(".");
        }
        p.unshift(s);
        n = n.parentElement;
      }
      return p.join(" > ");
    };
    const nav = (
      /** @type {PerformanceNavigationTiming | undefined} */
      performance.getEntriesByType("navigation")[0]
    );
    const paints = {};
    performance.getEntriesByType("paint").forEach((p) => {
      paints[p.name] = Math.round(p.startTime);
    });
    const resources = performance.getEntriesByType("resource").map((r) => {
      const res = (
        /** @type {PerformanceResourceTiming} */
        r
      );
      return { name: res.name, type: res.initiatorType, dur: Math.round(res.duration), size: res.transferSize || 0 };
    });
    const slowRes = resources.filter((r) => r.dur >= 400).sort((a, b) => b.dur - a.dur).slice(0, 5);
    const longTasks = (performance.getEntriesByType("longtask") || []).length;
    const perfMem = (
      /** @type {any} */
      performance.memory
    );
    const mem = perfMem ? { usedMB: Math.round(perfMem.usedJSHeapSize / 1048576), totalMB: Math.round(perfMem.totalJSHeapSize / 1048576) } : null;
    const perf = {
      ttfb: nav ? Math.round(nav.responseStart - nav.requestStart) : null,
      domInteractive: nav ? Math.round(nav.domInteractive) : null,
      domComplete: nav ? Math.round(nav.domComplete) : null,
      loadMs: nav ? Math.round(nav.loadEventEnd) : null,
      transferKB: nav ? Math.round((nav.transferSize || 0) / 1024) : 0,
      protocol: nav?.nextHopProtocol || "",
      fcp: paints["first-contentful-paint"] ?? null,
      fp: paints["first-paint"] ?? null,
      longTasks,
      mem,
      resourceCount: resources.length,
      slowResources: slowRes
    };
    const a11yIssues = [];
    Array.from(document.images).filter((i) => !i.alt && !i.getAttribute("role")).slice(0, 30).forEach(
      (i) => a11yIssues.push({ rule: "img-alt", severity: "high", msg: "Image missing alt text", selector: sel(i), detail: i.currentSrc || i.src })
    );
    Array.from(document.querySelectorAll("input:not([type=hidden]):not([type=submit]):not([type=button]),select,textarea")).filter((e) => {
      const f = (
        /** @type {HTMLInputElement} */
        e
      );
      return !f.labels?.length && !f.getAttribute("aria-label") && !f.getAttribute("aria-labelledby") && !f.getAttribute("title") && !f.getAttribute("placeholder");
    }).slice(0, 30).forEach((e) => a11yIssues.push({ rule: "form-label", severity: "high", msg: "Form field without label", selector: sel(e), detail: e.getAttribute("name") || e.getAttribute("type") || "" }));
    Array.from(document.querySelectorAll("button,[role=button],a[href]")).filter((e) => !/** @type {HTMLElement} */
    (e.innerText || "").trim() && !e.getAttribute("aria-label") && !e.getAttribute("title") && !e.querySelector("img[alt]")).slice(0, 30).forEach((e) => a11yIssues.push({ rule: "control-name", severity: "high", msg: "Button/link missing accessible name", selector: sel(e), detail: e.tagName.toLowerCase() }));
    let lastLvl = 0;
    document.querySelectorAll("h1,h2,h3,h4,h5,h6").forEach((h) => {
      const lvl = Number(h.tagName[1]);
      if (lastLvl && lvl > lastLvl + 1) {
        a11yIssues.push({ rule: "heading-order", severity: "medium", msg: `Heading skips h${lastLvl} \u2192 h${lvl}`, selector: sel(h), detail: (h.textContent || "").trim().slice(0, 50) });
      }
      lastLvl = lvl;
    });
    if (!document.querySelector("h1")) a11yIssues.push({ rule: "h1-missing", severity: "medium", msg: "Missing <h1> heading", selector: "html", detail: "" });
    if (!document.documentElement.lang) a11yIssues.push({ rule: "html-lang", severity: "medium", msg: "<html> missing lang attribute", selector: "html", detail: "" });
    if (!document.querySelector("meta[name=viewport]")) a11yIssues.push({ rule: "viewport", severity: "low", msg: "Missing viewport meta tag", selector: "head", detail: "" });
    const landmarks = ["main", "nav", "header", "footer", "[role=main]", "[role=navigation]"].filter((s) => document.querySelector(s));
    if (!landmarks.length) a11yIssues.push({ rule: "landmarks", severity: "low", msg: "No landmark regions", selector: "body", detail: "" });
    const metaMap = {};
    document.querySelectorAll("meta[name],meta[property]").forEach((x) => {
      const k = x.getAttribute("name") || x.getAttribute("property");
      if (k) metaMap[k] = x.getAttribute("content") || "";
    });
    const seo = {
      title: document.title || "",
      url: location.href,
      lang: document.documentElement.lang || "",
      description: metaMap.description || metaMap["og:description"] || "",
      canonical: document.querySelector("link[rel=canonical]")?.getAttribute("href") || "",
      robots: metaMap.robots || "",
      h1Count: document.querySelectorAll("h1").length,
      totalNodes: document.getElementsByTagName("*").length,
      scripts: document.scripts.length,
      externalScripts: Array.from(document.scripts).filter((s) => !!s.src).map((s) => abs(s.src)).slice(0, 20),
      stylesheets: document.querySelectorAll("link[rel=stylesheet]").length,
      brokenImages: Array.from(document.images).filter((i) => !(i.currentSrc || i.getAttribute("src")) || i.complete && i.naturalWidth === 0).length,
      forms: document.forms.length,
      links: document.links.length
    };
    const readSt = (st) => {
      const o = {};
      try {
        for (let i = 0; i < st.length; i++) {
          const k = st.key(i);
          if (k != null) o[k] = String(st.getItem(k)).slice(0, 500);
        }
      } catch (_) {
      }
      return o;
    };
    const storage = { localStorage: readSt(localStorage), sessionStorage: readSt(sessionStorage) };
    return { perf, a11y: { issues: a11yIssues, landmarks }, seo, storage };
  }
  function pageAttachFile(selector, fileName, mimeType, base64Data) {
    const findDeepInput = () => {
      if (selector) {
        try {
          const direct = document.querySelector(selector);
          if (direct && direct.tagName === "INPUT" && /** @type {HTMLInputElement} */
          direct.type === "file") {
            return (
              /** @type {HTMLInputElement} */
              direct
            );
          }
        } catch (_) {
        }
      }
      const candidates = Array.from(document.querySelectorAll('input[type="file"]'));
      return (
        /** @type {HTMLInputElement | null} */
        candidates[0] || null
      );
    };
    const input = findDeepInput();
    if (!input) return { ok: false, error: 'No <input type="file"> element found on this page.' };
    try {
      const bin = atob(base64Data || "");
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const file = new File([bytes], fileName || "upload.bin", { type: mimeType || "application/octet-stream" });
      const dt = new DataTransfer();
      dt.items.add(file);
      input.files = dt.files;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      const dropTarget = input.closest('[role="button"], form, div');
      if (dropTarget) {
        try {
          dropTarget.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt }));
        } catch (_) {
        }
      }
      return {
        ok: true,
        fileName: file.name,
        size: file.size,
        selector: input.id ? `#${CSS.escape(input.id)}` : 'input[type="file"]',
        attachedCount: input.files?.length || 0
      };
    } catch (err) {
      return { ok: false, error: String(
        /** @type {Error} */
        err?.message || err
      ) };
    }
  }
  function pageInspectElementDetail(queryOrSelector) {
    try {
      const q = String(queryOrSelector || "").trim();
      if (!q) return { ok: false, error: "Missing selector or element label." };
      const isVis = (el) => {
        if (!el || el.nodeType !== 1) return false;
        const st = getComputedStyle(el);
        if (st.display === "none" || st.visibility === "hidden" || Number(st.opacity) === 0) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      };
      const makeSelector = (el) => {
        if (!el || el.nodeType !== 1) return "";
        if (el.id) return `#${CSS.escape(el.id)}`;
        const parts = [];
        let cur = el;
        let depth = 0;
        while (cur && cur.nodeType === 1 && depth < 5) {
          let p = cur.tagName.toLowerCase();
          if (cur.id) {
            parts.unshift(`#${CSS.escape(cur.id)}`);
            break;
          }
          const parent = cur.parentElement;
          if (parent) {
            const curTag = cur.tagName;
            const sameTag = [...parent.children].filter((c) => c.tagName === curTag);
            if (sameTag.length > 1) p += `:nth-of-type(${sameTag.indexOf(cur) + 1})`;
          }
          parts.unshift(p);
          cur = parent;
          depth++;
        }
        return parts.join(" > ");
      };
      const makeXPath = (el) => {
        if (!el || el.nodeType !== 1) return "";
        if (el.id) return `//*[@id="${el.id.replace(/"/g, '\\"')}"]`;
        const parts = [];
        let cur = el;
        while (cur && cur.nodeType === 1 && cur !== document.documentElement) {
          const curTag = cur.tagName;
          const tag = curTag.toLowerCase();
          const siblings = cur.parentElement ? [...cur.parentElement.children].filter((c) => c.tagName === curTag) : [];
          const idx = siblings.length > 1 ? `[${siblings.indexOf(cur) + 1}]` : "";
          parts.unshift(`${tag}${idx}`);
          cur = cur.parentElement;
        }
        return "/" + parts.join("/");
      };
      let target = null;
      try {
        target = document.querySelector(q);
      } catch (_) {
      }
      if (!target) {
        const ql = q.toLowerCase();
        const candidates = [...document.querySelectorAll("a,button,input,select,textarea,[role],[id],[data-testid],[name],[aria-label],h1,h2,h3,section,div,table")];
        let bestScore = 0;
        for (const el of candidates) {
          if (!isVis(el)) continue;
          const lbl = [
            el.getAttribute("aria-label") || "",
            el.getAttribute("placeholder") || "",
            el.getAttribute("name") || "",
            el.getAttribute("data-testid") || "",
            el.id || "",
            /** @type {HTMLElement} */
            (el.innerText || el.textContent || "").trim().slice(0, 120)
          ].join(" ").toLowerCase();
          if (!lbl.includes(ql)) continue;
          let sc = lbl === ql ? 10 : 4;
          if ((el.id || "").toLowerCase() === ql) sc += 5;
          if (/^(INPUT|SELECT|TEXTAREA|BUTTON|A)$/.test(el.tagName)) sc += 2;
          if (sc > bestScore) {
            bestScore = sc;
            target = el;
          }
        }
      }
      if (!target) return { ok: false, error: `No element matched "${q}" on this page.` };
      const htm = (
        /** @type {HTMLElement} */
        target
      );
      htm.scrollIntoView({ behavior: "smooth", block: "center" });
      const prevOutline = htm.style.outline;
      htm.style.outline = "3px solid #38bdf8";
      setTimeout(() => {
        try {
          htm.style.outline = prevOutline;
        } catch (_) {
        }
      }, 2200);
      const rect = htm.getBoundingClientRect();
      const cs = getComputedStyle(htm);
      const attrs = {};
      const dataset = {};
      const aria = {};
      for (const a of [...htm.attributes]) {
        if (a.name.startsWith("data-")) dataset[a.name] = a.value;
        else if (a.name.startsWith("aria-") || a.name === "role") aria[a.name] = a.value;
        else attrs[a.name] = a.value;
      }
      const inp = (
        /** @type {HTMLInputElement} */
        target
      );
      return {
        ok: true,
        url: location.href,
        element: {
          tag: htm.tagName.toLowerCase(),
          id: htm.id || "",
          classes: [...htm.classList],
          selector: makeSelector(htm),
          xpath: makeXPath(htm),
          visible: isVis(htm),
          disabled: Boolean(inp.disabled),
          checked: typeof inp.checked === "boolean" ? inp.checked : null,
          value: "value" in inp ? String(inp.value ?? "") : null,
          text: (htm.innerText || htm.textContent || "").replace(/\s+/g, " ").trim().slice(0, 1500),
          rect: {
            x: Math.round(rect.x),
            y: Math.round(rect.y),
            width: Math.round(rect.width),
            height: Math.round(rect.height)
          },
          attributes: attrs,
          dataset,
          aria,
          styles: {
            display: cs.display,
            position: cs.position,
            visibility: cs.visibility,
            opacity: cs.opacity,
            color: cs.color,
            backgroundColor: cs.backgroundColor,
            fontSize: cs.fontSize,
            fontFamily: cs.fontFamily,
            zIndex: cs.zIndex,
            cursor: cs.cursor
          },
          outerHTML: (htm.outerHTML || "").slice(0, 2500)
        }
      };
    } catch (err) {
      return { ok: false, error: String(
        /** @type {Error} */
        err?.message || err
      ) };
    }
  }
  function pageExtractWebData() {
    try {
      const jsonLd = [];
      const embeddedJson = [];
      const meta = {};
      for (const m of [...document.querySelectorAll("meta")]) {
        const k = m.getAttribute("name") || m.getAttribute("property") || m.getAttribute("http-equiv");
        const v = m.getAttribute("content");
        if (k && v != null) meta[k] = v;
      }
      for (const s of [...document.querySelectorAll("script")]) {
        const t = (s.getAttribute("type") || "").toLowerCase();
        const raw = (s.textContent || "").trim();
        if (!raw) continue;
        if (t === "application/ld+json") {
          try {
            jsonLd.push(JSON.parse(raw));
          } catch (_) {
            jsonLd.push(raw.slice(0, 1200));
          }
        } else if (t === "application/json" || s.id === "__NEXT_DATA__") {
          try {
            embeddedJson.push({ id: s.id || t, data: JSON.parse(raw) });
          } catch (_) {
            embeddedJson.push({ id: s.id || t, raw: raw.slice(0, 1200) });
          }
        }
      }
      const globals = {};
      const globalNames = ["__NEXT_DATA__", "__NUXT__", "__INITIAL_STATE__", "__APP_DATA__", "__PRELOADED_STATE__"];
      for (const name of globalNames) {
        try {
          const val = (
            /** @type {any} */
            window[name]
          );
          if (val !== void 0) {
            globals[name] = JSON.parse(JSON.stringify(val));
          }
        } catch (_) {
        }
      }
      const forms = [...document.querySelectorAll("form")].slice(0, 25).map((f, idx) => ({
        index: idx + 1,
        id: f.id || "",
        action: f.getAttribute("action") || location.pathname,
        method: (f.getAttribute("method") || "GET").toUpperCase(),
        fields: [...f.querySelectorAll("input,select,textarea")].slice(0, 30).map((el) => ({
          name: el.getAttribute("name") || el.id || "",
          type: el.getAttribute("type") || el.tagName.toLowerCase()
        }))
      }));
      const headings = [...document.querySelectorAll("h1,h2,h3")].slice(0, 40).map((h) => ({
        level: h.tagName.toLowerCase(),
        text: (h.textContent || "").replace(/\s+/g, " ").trim().slice(0, 180)
      }));
      const storageKeys = {
        localStorage: (() => {
          try {
            return Object.keys(localStorage).slice(0, 40);
          } catch (_) {
            return [];
          }
        })(),
        sessionStorage: (() => {
          try {
            return Object.keys(sessionStorage).slice(0, 40);
          } catch (_) {
            return [];
          }
        })()
      };
      return {
        ok: true,
        url: location.href,
        title: document.title,
        canonical: document.querySelector('link[rel="canonical"]')?.getAttribute("href") || "",
        meta,
        jsonLd,
        embeddedJson,
        globals,
        forms,
        headings,
        storageKeys
      };
    } catch (err) {
      return { ok: false, error: String(
        /** @type {Error} */
        err?.message || err
      ) };
    }
  }
  function pageFindTextElements(query) {
    try {
      const ql = String(query || "").trim().toLowerCase();
      if (!ql) return { ok: false, error: "Missing text query.", items: [] };
      const isVis = (el) => {
        if (!el || el.nodeType !== 1) return false;
        const st = getComputedStyle(el);
        if (st.display === "none" || st.visibility === "hidden" || Number(st.opacity) === 0) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      };
      const makeSelector = (el) => {
        if (!el || el.nodeType !== 1) return "";
        if (el.id) return `#${CSS.escape(el.id)}`;
        const parts = [];
        let cur = el;
        let depth = 0;
        while (cur && cur.nodeType === 1 && depth < 5) {
          let p = cur.tagName.toLowerCase();
          if (cur.id) {
            parts.unshift(`#${CSS.escape(cur.id)}`);
            break;
          }
          const parent = cur.parentElement;
          if (parent) {
            const curTag = cur.tagName;
            const sameTag = [...parent.children].filter((c) => c.tagName === curTag);
            if (sameTag.length > 1) p += `:nth-of-type(${sameTag.indexOf(cur) + 1})`;
          }
          parts.unshift(p);
          cur = parent;
          depth++;
        }
        return parts.join(" > ");
      };
      const hits = [];
      const seen = /* @__PURE__ */ new Set();
      const candidates = [...document.querySelectorAll('button,a,[role="button"],summary,tr,td,th,li,label,span,p,div,h1,h2,h3,h4,input,select,textarea,pre,code')];
      for (const node of candidates) {
        if (!isVis(node)) continue;
        if (node.closest("#groq-chat-widget-host")) continue;
        const txt = (
          /** @type {HTMLElement} */
          (node.innerText || node.textContent || "").replace(/\s+/g, " ").trim()
        );
        const attrStr = [
          node.getAttribute("aria-label") || "",
          node.getAttribute("title") || "",
          node.getAttribute("placeholder") || "",
          node.getAttribute("data-testid") || "",
          node.id || ""
        ].join(" ");
        const hay = `${txt.slice(0, 240)} ${attrStr}`.toLowerCase();
        if (!hay.includes(ql)) continue;
        if (txt.length > 500 && !/^(TR|BUTTON|A)$/.test(node.tagName)) continue;
        const clickableAncestor = node.closest('button, a, [role="button"], summary, tr[onclick], [tabindex], tr');
        const clickTarget = clickableAncestor || node;
        const sel = makeSelector(node);
        const clickSel = makeSelector(clickTarget);
        if (!sel || seen.has(sel)) continue;
        seen.add(sel);
        let sc = 1;
        if (txt.toLowerCase() === ql) sc += 10;
        else if (txt.length <= ql.length + 25) sc += 5;
        if (/^(BUTTON|A|TD|TR|SUMMARY)$/.test(node.tagName)) sc += 3;
        if (clickTarget !== node) sc += 1;
        hits.push({
          tag: node.tagName.toLowerCase(),
          type: node.getAttribute("type") || "",
          visible: true,
          label: (txt || attrStr || sel).slice(0, 120),
          selector: clickSel || sel,
          clickSelector: clickSel || sel,
          score: sc
        });
      }
      hits.sort((a, b) => b.score - a.score);
      return {
        ok: true,
        url: location.href,
        items: hits.slice(0, 40)
      };
    } catch (err) {
      return { ok: false, error: String(
        /** @type {Error} */
        err?.message || err
      ), items: [] };
    }
  }

  // src/agent/policy-validator.js
  var ALLOWED_ACTIONS = Object.freeze([
    "observe",
    "search",
    "fill",
    "select",
    "click",
    "clickText",
    "clickSelector",
    "scroll",
    "extract",
    "wait",
    "verify",
    "navigate",
    "inspect_api",
    "run_audit",
    "replay_api",
    "ask_user"
  ]);
  var ALLOWED_ACTION_SET = new Set(ALLOWED_ACTIONS);
  var DESTRUCTIVE_RE = /\b(delete|remove|logout|log\s*out|sign\s*out|pay|checkout|purchase|unsubscribe|revoke|destroy|transfer|wire|refund|cancel\s+account|drop\s+table|truncate|submit\s+order|place\s+order|deactivate|terminate|reset\s+password|format|erase)\b/i;
  function isDestructiveTarget(text = "", selector = "", href = "") {
    return DESTRUCTIVE_RE.test(String(text || "")) || DESTRUCTIVE_RE.test(String(selector || "")) || DESTRUCTIVE_RE.test(String(href || ""));
  }

  // src/agent/semantic-observer.js
  function mergeActionMapFrames(execResults, maxItems = 50) {
    const list = Array.isArray(execResults) ? execResults : [];
    const top = list.find((e) => e && e.frameId === 0 && e.result) || list.find((e) => e && e.result) || null;
    const merged = [];
    const summaries = [];
    for (const entry of list) {
      const res = entry?.result;
      if (!res) continue;
      const frameId = typeof entry.frameId === "number" ? entry.frameId : 0;
      if (res.summary) {
        summaries.push(frameId === 0 ? res.summary : `[iframe:${frameId}] ${res.summary.slice(0, 300)}`);
      }
      if (!Array.isArray(res.items)) continue;
      for (const it of res.items) {
        if (!it) continue;
        merged.push({
          ...it,
          frameId,
          isDestructive: Boolean(it.isDestructive) || isDestructiveTarget(it.text || "", it.selector || "", it.href || "")
        });
      }
    }
    merged.sort((a, b) => {
      const aLink = a.tag === "a" || a.role === "link" ? 1 : 0;
      const bLink = b.tag === "a" || b.role === "link" ? 1 : 0;
      if (aLink !== bLink) return aLink - bLink;
      return (a.frameId || 0) - (b.frameId || 0);
    });
    const items = merged.slice(0, maxItems).map((it, idx) => ({ ...it, idx: idx + 1 }));
    return {
      url: top?.result?.url || "",
      title: top?.result?.title || "",
      frameCount: list.filter((e) => e && e.result).length,
      items,
      summary: summaries.join("\n").slice(0, 1200)
    };
  }
  function mergeVerifyFrames(execResults) {
    const list = Array.isArray(execResults) ? execResults : [];
    const hit = list.find((e) => e?.result?.found);
    const top = list.find((e) => e?.frameId === 0 && e?.result) || list.find((e) => e?.result);
    if (hit && hit.result) {
      return {
        found: true,
        frameId: typeof hit.frameId === "number" ? hit.frameId : 0,
        title: top?.result?.title || hit.result.title || "",
        url: top?.result?.url || hit.result.url || ""
      };
    }
    return {
      found: false,
      frameId: typeof top?.frameId === "number" ? top.frameId : 0,
      title: top?.result?.title || "",
      url: top?.result?.url || ""
    };
  }

  // src/background.js
  var settings = { ...DEFAULT_SETTINGS };
  var LIMIT = settings.maxRequests;
  async function loadSettings() {
    try {
      const d = await chrome.storage.local.get("tdm_settings");
      settings = { ...DEFAULT_SETTINGS, ...d.tdm_settings || {} };
    } catch (_) {
      settings = { ...DEFAULT_SETTINGS };
    }
    LIMIT = Math.max(50, Math.min(1e4, parseInt(settings.maxRequests, 10) || 1e3));
  }
  loadSettings();
  var mascotLiveEnabled = false;
  async function loadMascotFlag() {
    try {
      const d = await chrome.storage.local.get("app_ai_config_v3");
      mascotLiveEnabled = Boolean(d?.app_ai_config_v3?.liveAnimations);
    } catch (_) {
      mascotLiveEnabled = false;
    }
  }
  var mascotFlagReady = loadMascotFlag();
  async function emitMascotEvent(tabId, payload) {
    await mascotFlagReady;
    if (!mascotLiveEnabled || !tabId) return;
    try {
      chrome.tabs.sendMessage(tabId, { ...payload, action: "tdmMascotEvent", mascotAction: payload.action || "" }).catch(() => {
      });
    } catch (_) {
    }
  }
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.tdm_settings) loadSettings();
    if (area === "local" && changes.app_ai_config_v3) {
      mascotLiveEnabled = Boolean(changes.app_ai_config_v3.newValue?.liveAnimations);
    }
  });
  function captureAllowedByFilters(req) {
    if (!req) return false;
    if (req.type === "dom-event" && settings.captureDomEvents === false) return false;
    if (req.type === "error" && settings.captureErrors === false) return false;
    const host = hostOf(req.url || "");
    if (host) {
      const inc = settings.includeDomains || [];
      const exc = settings.excludeDomains || [];
      if (inc.length && !inc.some((d) => d && host.includes(d))) return false;
      if (exc.length && exc.some((d) => d && host.includes(d))) return false;
    }
    return true;
  }
  var MAX_CACHED_TABS = 15;
  var tabRequestsMap = /* @__PURE__ */ new Map();
  var tabSeq = /* @__PURE__ */ new Map();
  var dirtyIds = /* @__PURE__ */ new Map();
  var pendingSaves = /* @__PURE__ */ new Map();
  var diagErrors = [];
  function recordDiagError(scope, err) {
    diagErrors.push({ at: Date.now(), scope, message: err?.message || String(err || "Unknown error") });
    if (diagErrors.length > 50) diagErrors.shift();
  }
  function touchTabCache(tabId) {
    if (!tabRequestsMap.has(tabId)) return;
    const val = tabRequestsMap.get(tabId);
    tabRequestsMap.delete(tabId);
    tabRequestsMap.set(tabId, val);
    if (tabRequestsMap.size > MAX_CACHED_TABS) {
      for (const oldestTabId of tabRequestsMap.keys()) {
        if (oldestTabId === tabId) continue;
        if (!dirtyIds.has(oldestTabId) && !pendingSaves.has(oldestTabId)) {
          tabRequestsMap.delete(oldestTabId);
          break;
        }
      }
    }
  }
  function getTabListSync(tabId) {
    if (!tabRequestsMap.has(tabId)) {
      tabRequestsMap.set(tabId, []);
    }
    touchTabCache(tabId);
    return tabRequestsMap.get(tabId);
  }
  function nextSeq(tabId) {
    const s = (tabSeq.get(tabId) || 0) + 1;
    tabSeq.set(tabId, s);
    return s;
  }
  var _notifyTimers = /* @__PURE__ */ new Map();
  function notifyUpdated(tabId) {
    if (_notifyTimers.has(tabId)) return;
    _notifyTimers.set(tabId, setTimeout(() => {
      _notifyTimers.delete(tabId);
      try {
        chrome.runtime.sendMessage({ action: "tdmUpdated", tabId }).catch(() => {
        });
      } catch (_) {
      }
    }, 120));
  }
  function markDirty(tabId, id) {
    if (!dirtyIds.has(tabId)) dirtyIds.set(tabId, /* @__PURE__ */ new Set());
    dirtyIds.get(tabId).add(id);
  }
  function scheduleSaveToSession(tabId) {
    notifyUpdated(tabId);
    if (pendingSaves.has(tabId)) return;
    pendingSaves.set(tabId, setTimeout(async () => {
      pendingSaves.delete(tabId);
      try {
        const list = tabRequestsMap.get(tabId) || [];
        const dirty = dirtyIds.get(tabId);
        dirtyIds.delete(tabId);
        if (!dirty || !dirty.size) return;
        const toPut = [];
        const remaining = new Set(dirty);
        for (let i = 0; i < list.length && remaining.size > 0; i++) {
          const rec = list[i];
          if (remaining.has(rec.id)) {
            toPut.push(rec);
            remaining.delete(rec.id);
          }
        }
        const toDelete = Array.from(remaining);
        await idbPutMany(tabId, toPut);
        await idbDeleteKeys(tabId, toDelete);
      } catch (err) {
        recordDiagError("idbFlush", err);
      }
    }, 80));
  }
  async function ensureTabLoaded(tabId) {
    if (tabRequestsMap.has(tabId)) {
      touchTabCache(tabId);
      return tabRequestsMap.get(tabId);
    }
    try {
      const list = await idbLoadTab(tabId);
      if (!tabRequestsMap.has(tabId)) {
        tabRequestsMap.set(tabId, list);
        tabSeq.set(tabId, list.reduce((m, r) => Math.max(m, r._seq || 0), 0));
      }
    } catch (err) {
      recordDiagError("idbLoadTab", err);
      if (!tabRequestsMap.has(tabId)) tabRequestsMap.set(tabId, []);
    }
    touchTabCache(tabId);
    return tabRequestsMap.get(tabId);
  }
  function applyRetention(tabId, list) {
    let removed = [];
    const mins = parseInt(settings.retentionMinutes, 10) || 0;
    if (mins > 0) {
      const cutoff = Date.now() - mins * 6e4;
      const keep = [];
      for (const r of list) {
        if ((r.timestamp || 0) < cutoff) removed.push(r.id);
        else keep.push(r);
      }
      if (removed.length) list.splice(0, list.length, ...keep);
    }
    if (list.length > LIMIT) {
      removed = removed.concat(list.slice(LIMIT).map((r) => r.id));
      list.length = LIMIT;
    }
    if (removed.length) {
      removed.forEach((id) => markDirty(tabId, id));
      nextSeq(tabId);
      scheduleSaveToSession(tabId);
    }
    return removed.length;
  }
  var getMocks = () => new Promise(
    (resolve) => chrome.storage.local.get("mocks", (d) => resolve(d.mocks || []))
  );
  var setMocks = (mocks) => new Promise(
    (resolve) => chrome.storage.local.set({ mocks }, resolve)
  );
  async function pushMocksToTab(tabId, mocks) {
    if (!tabId) return;
    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        world: "MAIN",
        func: (rules) => {
          window.__API_MOCK_RULES__ = rules;
        },
        args: [mocks]
      });
    } catch (_) {
    }
  }
  var capturePaused = false;
  var blockedUrls = /* @__PURE__ */ new Set();
  var _aiCallInFlight = false;
  async function restoreState() {
    try {
      const d = await chrome.storage.session.get(["capturePaused", "blockedUrls"]);
      capturePaused = d.capturePaused ?? false;
      if (Array.isArray(d.blockedUrls)) d.blockedUrls.forEach((u) => blockedUrls.add(u));
    } catch (_) {
    }
  }
  restoreState();
  function createAiContextMenus() {
    chrome.contextMenus.removeAll(() => {
      if (chrome.runtime.lastError) {
      }
      const menus = [
        { id: "ai-know-selection", title: "Ask AI about selected text", contexts: ["selection"] },
        { id: "ai-know-image", title: "Ask AI about this image", contexts: ["image"] },
        { id: "ai-know-page", title: "Ask AI about this page", contexts: ["page"] }
      ];
      for (const item of menus) {
        chrome.contextMenus.create(item, () => {
          if (chrome.runtime.lastError) {
          }
        });
      }
    });
  }
  async function getPageText(tabId) {
    try {
      const response = await chrome.tabs.sendMessage(tabId, { action: "getPageContext" });
      return response?.text || "";
    } catch (_) {
      return "";
    }
  }
  chrome.runtime.onInstalled.addListener(createAiContextMenus);
  chrome.contextMenus.onClicked.addListener(async (info, tab) => {
    if (!tab?.id) return;
    let prompt = "";
    if (info.menuItemId === "ai-know-selection") {
      prompt = "Explain and help me understand this selected text:\n\n" + (info.selectionText || "");
    } else if (info.menuItemId === "ai-know-image") {
      prompt = "Describe and explain this image.";
    } else if (info.menuItemId === "ai-know-page") {
      const pageText = await getPageText(tab.id);
      prompt = "Summarize and explain this page. Page title: " + (tab.title || "") + "\nPage URL: " + (info.pageUrl || tab.url || "") + (pageText ? "\n\nPage text:\n" + pageText.slice(0, 12e3) : "");
    } else {
      return;
    }
    try {
      const url = chrome.runtime.getURL(`popup.html?tabId=${tab.id}&prompt=${encodeURIComponent(prompt)}`);
      openStandaloneWindow(url);
    } catch (_) {
    }
  });
  function normUrl(url) {
    try {
      const u = new URL(url);
      return u.origin + u.pathname;
    } catch (_) {
      return url;
    }
  }
  var _standaloneWinId = null;
  async function openStandaloneWindow(url) {
    if (_standaloneWinId != null) {
      try {
        const win = await chrome.windows.get(_standaloneWinId);
        if (win) {
          const [tab] = await chrome.tabs.query({ windowId: _standaloneWinId });
          if (tab?.id) {
            await chrome.tabs.update(tab.id, { url, active: true });
          }
          await chrome.windows.update(_standaloneWinId, { focused: true });
          return;
        }
      } catch (_) {
        _standaloneWinId = null;
      }
    }
    const createdWin = await chrome.windows.create({
      url,
      type: "popup",
      width: 1400,
      height: 900,
      focused: true
    });
    _standaloneWinId = createdWin.id;
  }
  chrome.action.onClicked.addListener(async (tab) => {
    const url = chrome.runtime.getURL(`popup.html?tabId=${tab?.id || ""}`);
    openStandaloneWindow(url);
  });
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.action === "openAiContext" && msg.prompt) {
      (async () => {
        try {
          let tabId = msg.tabId || null;
          if (!tabId) {
            const win = await chrome.windows.getLastFocused({ windowTypes: ["normal"] });
            const [tab] = await chrome.tabs.query({ active: true, windowId: win.id });
            tabId = tab?.id ?? null;
          }
          let prompt = String(msg.prompt);
          if (msg.includePageContext && tabId) {
            const pageText = await getPageText(tabId);
            if (pageText) prompt += "\n\nCurrent page text:\n" + pageText.slice(0, 12e3);
          }
          const url = chrome.runtime.getURL(`popup.html?tabId=${tabId || ""}&prompt=${encodeURIComponent(prompt.slice(0, 24e3))}`);
          openStandaloneWindow(url);
          sendResponse({ ok: true });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    function handleCaptureApi(tabId, req, list) {
      if (!req) return false;
      if (blockedUrls.has(normUrl(req.url || ""))) return false;
      if (!captureAllowedByFilters(req)) return false;
      let i = list.findIndex((r) => r.id === req.id);
      if (i < 0 && req.url) {
        const incomingDevtools = !!req.fromDevTools;
        i = list.findIndex(
          (r) => r.url === req.url && r.method === req.method && !!r.fromDevTools !== incomingDevtools && Math.abs((r.timestamp || 0) - (req.timestamp || 0)) < 3500
        );
      }
      const seq = nextSeq(tabId);
      if (i >= 0) {
        const existing = list[i];
        list[i] = {
          ...existing,
          ...req,
          id: existing.id,
          requestHeaders: req.requestHeaders && Object.keys(req.requestHeaders).length ? req.requestHeaders : existing.requestHeaders || {},
          requestBody: req.requestBody != null ? req.requestBody : existing.requestBody,
          statusCode: req.statusCode != null ? req.statusCode : existing.statusCode,
          statusText: req.statusText != null ? req.statusText : existing.statusText,
          responseTime: req.responseTime != null ? req.responseTime : existing.responseTime,
          responseHeaders: req.responseHeaders && Object.keys(req.responseHeaders).length ? req.responseHeaders : existing.responseHeaders || {},
          responseBody: req.responseBody != null ? req.responseBody : existing.responseBody,
          error: req.error != null ? req.error : existing.error,
          initiator: req.initiator || existing.initiator || null,
          _seq: seq
        };
        markDirty(tabId, list[i].id);
      } else {
        req._seq = seq;
        list.unshift(req);
        markDirty(tabId, req.id);
      }
      return true;
    }
    if (msg.action === "captureAPIBatch" && Array.isArray(msg.requests)) {
      const tabId = msg.tabId || sender.tab?.id;
      if (!tabId) {
        sendResponse({ ok: false, error: "No tab id" });
        return true;
      }
      if (capturePaused) {
        sendResponse({ ok: true, skipped: "paused" });
        return true;
      }
      const list = getTabListSync(tabId);
      let captured = 0;
      for (const req of msg.requests) {
        if (handleCaptureApi(tabId, req, list)) captured++;
      }
      if (captured > 0) {
        applyRetention(tabId, list);
        scheduleSaveToSession(tabId);
      }
      sendResponse({ ok: true, captured });
      return true;
    }
    if (msg.action === "captureAPI") {
      const tabId = msg.tabId || sender.tab?.id;
      if (!tabId) {
        sendResponse({ ok: false, error: "No tab id" });
        return true;
      }
      if (capturePaused) {
        sendResponse({ ok: true, skipped: "paused" });
        return true;
      }
      if (!msg.request) {
        sendResponse({ ok: false });
        return true;
      }
      const list = getTabListSync(tabId);
      if (handleCaptureApi(tabId, msg.request, list)) {
        applyRetention(tabId, list);
        scheduleSaveToSession(tabId);
      }
      sendResponse({ ok: true });
      return true;
    }
    if (msg.action === "getAPIs") {
      (async () => {
        let tabId = msg.tabId || null;
        let tabUrl = null;
        if (!tabId) {
          try {
            const win = await chrome.windows.getLastFocused({ windowTypes: ["normal"] });
            const [tab] = await chrome.tabs.query({ active: true, windowId: win.id });
            tabId = tab?.id ?? null;
            tabUrl = tab?.url ?? null;
          } catch (_) {
          }
        } else {
          try {
            const tab = await chrome.tabs.get(tabId);
            tabUrl = tab?.url ?? null;
          } catch (_) {
          }
        }
        const list = tabId ? await ensureTabLoaded(tabId) : [];
        if (tabId) applyRetention(tabId, list);
        const mocks = await getMocks();
        const seq = tabId ? tabSeq.get(tabId) || 0 : 0;
        const base = {
          tabId,
          tabUrl,
          seq,
          paused: capturePaused,
          blockedUrls: [...blockedUrls],
          mocks,
          settings
        };
        const since = Number(msg.sinceSeq);
        if (Number.isFinite(since) && since > 0 && since <= seq) {
          if (since === seq) {
            sendResponse({ ...base, unchanged: true });
            return;
          }
          sendResponse({
            ...base,
            delta: true,
            ids: list.map((r) => r.id),
            changed: list.filter((r) => (r._seq || 0) > since)
          });
          return;
        }
        sendResponse({ ...base, requests: [...list] });
      })();
      return true;
    }
    if (msg.action === "clearAPIs") {
      (async () => {
        let tabId = msg.tabId || null;
        if (!tabId) {
          try {
            const win = await chrome.windows.getLastFocused({ windowTypes: ["normal"] });
            const [tab] = await chrome.tabs.query({ active: true, windowId: win.id });
            tabId = tab?.id ?? null;
          } catch (_) {
          }
        }
        if (tabId) {
          tabRequestsMap.set(tabId, []);
          dirtyIds.delete(tabId);
          clearTimeout(pendingSaves.get(tabId));
          pendingSaves.delete(tabId);
          nextSeq(tabId);
          await idbClearTab(tabId).catch(() => {
          });
          notifyUpdated(tabId);
        }
        sendResponse({ ok: true });
      })();
      return true;
    }
    if (msg.action === "deleteAPIs") {
      (async () => {
        const tabId = msg.tabId;
        const ids = new Set((msg.ids || []).map(String));
        if (!tabId || !ids.size) {
          sendResponse({ ok: false });
          return;
        }
        const list = await ensureTabLoaded(tabId);
        const keep = [];
        const removed = [];
        for (const r of list) {
          if (ids.has(String(r.id))) removed.push(r.id);
          else keep.push(r);
        }
        tabRequestsMap.set(tabId, keep);
        removed.forEach((id) => markDirty(tabId, id));
        nextSeq(tabId);
        scheduleSaveToSession(tabId);
        sendResponse({ ok: true, removed: removed.length });
      })();
      return true;
    }
    if (msg.action === "importAPIs") {
      (async () => {
        const tabId = msg.tabId;
        const items = Array.isArray(msg.requests) ? msg.requests : [];
        if (!tabId || !items.length) {
          sendResponse({ ok: false });
          return;
        }
        const list = await ensureTabLoaded(tabId);
        const existing = new Set(list.map((r) => String(r.id)));
        let added = 0;
        for (const r of items) {
          if (!r || existing.has(String(r.id))) continue;
          r._seq = nextSeq(tabId);
          list.unshift(r);
          markDirty(tabId, r.id);
          added++;
        }
        applyRetention(tabId, list);
        scheduleSaveToSession(tabId);
        sendResponse({ ok: true, added });
      })();
      return true;
    }
    if (msg.action === "getSettings") {
      (async () => {
        const stats = await idbStats();
        sendResponse({ ok: true, settings, defaults: DEFAULT_SETTINGS, storage: stats, tabsTracked: tabRequestsMap.size, diagErrors: diagErrors.slice(-20) });
      })();
      return true;
    }
    if (msg.action === "setSettings") {
      (async () => {
        const next = { ...settings, ...msg.settings || {} };
        await chrome.storage.local.set({ tdm_settings: next }).catch(() => {
        });
        await loadSettings();
        sendResponse({ ok: true, settings });
      })();
      return true;
    }
    if (msg.action === "captureScreenshot") {
      (async () => {
        try {
          let tab = null;
          if (msg.tabId) tab = await chrome.tabs.get(msg.tabId).catch(() => null);
          if (tab && !tab.active) await chrome.tabs.update(tab.id, { active: true }).catch(() => {
          });
          const windowId = tab?.windowId;
          const dataUrl = await chrome.tabs.captureVisibleTab(windowId, { format: "png" });
          sendResponse({ ok: true, dataUrl, title: tab?.title || "", url: tab?.url || "" });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "recorderQuery" && sender.tab?.id) {
      const rec = recordingTabs.get(sender.tab.id);
      sendResponse({ recording: !!rec, opts: rec || null });
      return true;
    }
    if (msg.action === "tabCommand" && msg.tabId) {
      (async () => {
        if (msg.command === "recorderStart") recordingTabs.set(msg.tabId, msg.payload || {});
        if (msg.command === "recorderStop") recordingTabs.delete(msg.tabId);
        const call = () => chrome.tabs.sendMessage(msg.tabId, { action: msg.command, payload: msg.payload || null });
        try {
          sendResponse({ ok: true, result: await call() });
        } catch (_) {
          try {
            await chrome.scripting.executeScript({ target: { tabId: msg.tabId, allFrames: true }, files: ["content.js"] });
            sendResponse({ ok: true, result: await call(), injected: true });
          } catch (err) {
            sendResponse({ ok: false, error: "Page is not reachable (restricted page such as chrome:// or the Web Store): " + String(err?.message || err) });
          }
        }
      })();
      return true;
    }
    if (msg.action === "focusTab" && msg.tabId) {
      (async () => {
        try {
          const tab = await chrome.tabs.update(msg.tabId, { active: true });
          if (tab?.windowId != null) await chrome.windows.update(tab.windowId, { focused: true });
          sendResponse({ ok: true });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "captureFullPage" && msg.tabId) {
      (async () => {
        try {
          const tab = await chrome.tabs.get(msg.tabId);
          if (!tab.active) await chrome.tabs.update(tab.id, { active: true });
          const [{ result: m }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => ({ scrollH: Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight || 0), viewH: innerHeight, viewW: innerWidth, dpr: devicePixelRatio || 1, y: scrollY }) });
          const steps = Math.min(Math.max(1, Math.ceil(m.scrollH / m.viewH)), 25);
          const parts = [];
          for (let i = 0; i < steps; i++) {
            const y = Math.min(i * m.viewH, Math.max(0, m.scrollH - m.viewH));
            await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: (top) => {
              window.scrollTo(0, top);
            }, args: [y] });
            await new Promise((r) => setTimeout(r, i === 0 ? 350 : 600));
            const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "png" });
            parts.push({ y, dataUrl });
            if (y >= m.scrollH - m.viewH) break;
          }
          await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: (top) => {
            window.scrollTo(0, top);
          }, args: [m.y] });
          sendResponse({ ok: true, parts, metrics: m, title: tab.title, url: tab.url });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "tdmPageEvent" && sender.tab?.id) {
      try {
        chrome.runtime.sendMessage({ action: "tdmPageEvent", tabId: sender.tab.id, event: msg.event, payload: msg.payload }).catch(() => {
        });
      } catch (_) {
      }
      sendResponse({ ok: true });
      return true;
    }
    if (msg.action === "tdmPageEventBatch" && sender.tab?.id && Array.isArray(msg.events)) {
      for (const ev of msg.events) {
        try {
          chrome.runtime.sendMessage({ action: "tdmPageEvent", tabId: sender.tab.id, event: ev.event, payload: ev.payload }).catch(() => {
          });
        } catch (_) {
        }
      }
      sendResponse({ ok: true });
      return true;
    }
    if (msg.action === "playRecording" && msg.tabId) {
      (async () => {
        try {
          sendResponse(await playRecording(msg.tabId, Array.isArray(msg.steps) ? msg.steps : [], msg.options || { stopOnFailure: msg.stopOnFailure }));
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "stopPlayback" && msg.tabId) {
      const run = playRuns.get(msg.tabId);
      if (run) run.cancelled = true;
      sendResponse({ ok: true, wasRunning: !!run });
      return true;
    }
    if (msg.action === "resolveSteps" && msg.tabId) {
      (async () => {
        const out = [];
        for (const step of Array.isArray(msg.steps) ? msg.steps : []) {
          if (!/^(click|dblclick|hover|input|select|keydown|scroll|assertSelector|waitFor|assertHidden|assertValue)$/.test(step.type) || !(step.selector || step.locators)) {
            out.push({ skipped: true });
            continue;
          }
          try {
            out.push(await sendStepMessage(msg.tabId, { action: "resolveStep", payload: { step } }, Date.now() + 4e3) || { ok: false, error: "No frame answered" });
          } catch (err) {
            out.push({ ok: false, error: String(err?.message || err) });
          }
        }
        sendResponse({ ok: true, results: out });
      })();
      return true;
    }
    async function resolveHttpTabId(preferredTabId) {
      if (preferredTabId) {
        const t = await chrome.tabs.get(preferredTabId).catch(() => null);
        if (t && /^https?:/i.test(t.url || "")) return t.id;
      }
      const winActive = await chrome.tabs.query({ active: true, currentWindow: true }).catch(() => []);
      if (winActive[0] && /^https?:/i.test(winActive[0].url || "")) return winActive[0].id;
      const allActive = await chrome.tabs.query({ active: true }).catch(() => []);
      const activeHttp = allActive.find((t) => /^https?:/i.test(t.url || ""));
      if (activeHttp?.id) return activeHttp.id;
      const allTabs = await chrome.tabs.query({}).catch(() => []);
      const httpTab = allTabs.find((t) => /^https?:/i.test(t.url || ""));
      return httpTab?.id || null;
    }
    async function waitForTabReady(targetTabId, { text = "", timeoutMs = 4500 } = {}) {
      const start = Date.now();
      const deadline = start + Math.min(1e4, Math.max(800, timeoutMs));
      while (Date.now() < deadline - 600) {
        const list = tabRequestsMap.get(targetTabId) || [];
        const now = Date.now();
        const pending = list.some((r) => (r.type === "fetch" || r.type === "xhr") && r.statusCode == null && !r.error && r.timestamp && now - r.timestamp < 1e4);
        if (!pending) break;
        await new Promise((r) => setTimeout(r, 150));
      }
      const remain = Math.max(500, deadline - Date.now());
      try {
        const res = await chrome.scripting.executeScript({
          target: { tabId: targetTabId },
          world: "ISOLATED",
          func: (wantText, maxWait) => new Promise((resolve) => {
            const want = String(wantText || "").trim().toLowerCase();
            const hasText = () => !want || (document.body?.innerText || "").toLowerCase().includes(want);
            if (want && hasText()) {
              resolve({ settled: true, foundText: true });
              return;
            }
            let settledTimer = null;
            let maxTimer = null;
            const finish = (found) => {
              if (settledTimer) clearTimeout(settledTimer);
              if (maxTimer) clearTimeout(maxTimer);
              try {
                obs.disconnect();
              } catch (_) {
              }
              resolve({ settled: true, foundText: !!found });
            };
            const bump = () => {
              if (want && hasText()) {
                finish(true);
                return;
              }
              if (settledTimer) clearTimeout(settledTimer);
              if (!want) settledTimer = setTimeout(() => finish(true), 350);
            };
            const obs = new MutationObserver(bump);
            if (document.body) obs.observe(document.body, { childList: true, subtree: true, characterData: true });
            bump();
            maxTimer = setTimeout(() => finish(hasText()), maxWait);
          }),
          args: [text, remain]
        });
        return res?.[0]?.result || { settled: true, foundText: false };
      } catch (_) {
        return { settled: false, foundText: false };
      }
    }
    async function openOrFocusHttpTab(rawUrl, opts = {}) {
      let parsed;
      try {
        parsed = new URL(rawUrl);
      } catch (_) {
        parsed = null;
      }
      if (!parsed || !/^https?:$/i.test(parsed.protocol)) {
        throw new Error("Only http(s) URLs are supported");
      }
      const wantNorm = (parsed.origin + parsed.pathname).replace(/\/$/, "").toLowerCase();
      let tid = null;
      let reused = false;
      if (opts.reuseExisting !== false && !opts.forceNew) {
        const existing = await chrome.tabs.query({});
        const match = existing.find((t) => {
          if (!t.url || !/^https?:/i.test(t.url)) return false;
          try {
            const u = new URL(t.url);
            return (u.origin + u.pathname).replace(/\/$/, "").toLowerCase() === wantNorm && (!parsed.search || u.href === parsed.href);
          } catch (_) {
            return false;
          }
        });
        if (match?.id) {
          tid = match.id;
          reused = true;
          if (opts.focus !== false) {
            await chrome.tabs.update(tid, { active: true }).catch(() => {
            });
            if (match.windowId != null) await chrome.windows.update(match.windowId, { focused: true }).catch(() => {
            });
          }
        }
      }
      if (!tid) {
        const tab = await chrome.tabs.create({ url: parsed.href, active: opts.focus !== false });
        tid = tab.id;
        await new Promise((resolve) => {
          let done = false;
          let settleTimer = null;
          const finish = () => {
            if (done) return;
            done = true;
            if (settleTimer) clearTimeout(settleTimer);
            chrome.tabs.onUpdated.removeListener(onUpd);
            resolve();
          };
          const onUpd = (id, info) => {
            if (id !== tid) return;
            if (info.status === "loading" && settleTimer) {
              clearTimeout(settleTimer);
              settleTimer = null;
            }
            if (info.status === "complete") {
              if (settleTimer) clearTimeout(settleTimer);
              settleTimer = setTimeout(finish, 900);
            }
          };
          chrome.tabs.onUpdated.addListener(onUpd);
          setTimeout(finish, 15e3);
        });
      }
      if (tid) await waitForTabReady(tid, { timeoutMs: reused ? 1800 : 3800 });
      return { tabId: tid, reused, url: parsed.href };
    }
    if (msg.action === "aiRunPageAndSearch") {
      (async () => {
        try {
          let targetTabId = msg.tabId || null;
          let reused = false;
          if (msg.url) {
            const opened = await openOrFocusHttpTab(msg.url, { focus: msg.focus !== false, reuseExisting: msg.reuseExisting !== false, forceNew: !!msg.forceNew });
            targetTabId = opened.tabId;
            reused = opened.reused;
          } else {
            targetTabId = await resolveHttpTabId(targetTabId);
          }
          if (!targetTabId) {
            sendResponse({ ok: false, error: "No target tab available" });
            return;
          }
          const exec = await chrome.scripting.executeScript({
            target: { tabId: targetTabId },
            world: "ISOLATED",
            func: (q) => {
              const query = String(q || "").trim().toLowerCase();
              const terms = query ? query.split(/\s+/).filter(Boolean) : [];
              const rawText = (document.body?.innerText || "").trim();
              const lines = rawText.split(/\r?\n+/).map((l) => l.trim()).filter((l) => l.length > 2);
              const matches = terms.length ? lines.filter((l) => {
                const low = l.toLowerCase();
                return terms.some((t) => low.includes(t));
              }).slice(0, 20) : lines.slice(0, 15);
              const allLinks = Array.from(document.querySelectorAll("a[href]")).map((a) => ({
                text: (a.textContent || "").trim().replace(/\s+/g, " ").slice(0, 100),
                href: a.href
              })).filter((l) => /^https?:/i.test(l.href));
              const matchingLinks = terms.length ? allLinks.filter((l) => terms.some((t) => l.text.toLowerCase().includes(t) || l.href.toLowerCase().includes(t))).slice(0, 15) : allLinks.slice(0, 12);
              const tables = Array.from(document.querySelectorAll("table")).slice(0, 3).map(
                (tb) => Array.from(tb.querySelectorAll("tr")).slice(0, 15).map(
                  (tr) => Array.from(tr.children).map((c) => (c.textContent || "").trim().replace(/\s+/g, " ").slice(0, 80))
                )
              );
              return {
                title: document.title || "",
                url: location.href,
                matches,
                matchingLinks,
                tables,
                visibleText: rawText.slice(0, 4e3)
              };
            },
            args: [msg.query || ""]
          });
          sendResponse({ ok: true, tabId: targetTabId, reused, result: exec?.[0]?.result || null });
        } catch (err) {
          sendResponse({ ok: false, error: err?.message || String(err) });
        }
      })();
      return true;
    }
    async function collectTabAuditBundle(targetTabId) {
      const tab = await chrome.tabs.get(targetTabId).catch(() => null);
      const exec = await chrome.scripting.executeScript({
        target: { tabId: targetTabId },
        world: "MAIN",
        func: pageRunFullAudit
      });
      const domAudit = exec?.[0]?.result || { perf: {}, a11y: { issues: [] }, seo: {}, storage: { localStorage: {}, sessionStorage: {} } };
      let cookies = [];
      if (tab?.url && chrome.cookies?.getAll) {
        try {
          cookies = await chrome.cookies.getAll({ url: tab.url });
        } catch (_) {
        }
      }
      let reqs = tabRequestsMap.get(targetTabId) || [];
      if (!reqs.length) {
        try {
          reqs = await idbLoadTab(targetTabId, LIMIT);
        } catch (_) {
        }
      }
      return {
        tabId: targetTabId,
        url: tab?.url || domAudit.seo?.url || "",
        title: tab?.title || domAudit.seo?.title || "",
        audit: {
          ...domAudit,
          cookies,
          requests: reqs.slice(-400)
        }
      };
    }
    if (msg.action === "aiAuditPage") {
      (async () => {
        try {
          let targetTabId = msg.tabId || null;
          if (msg.url) {
            const opened = await openOrFocusHttpTab(msg.url, { focus: msg.focus !== false, reuseExisting: msg.reuseExisting !== false, forceNew: !!msg.forceNew });
            targetTabId = opened.tabId;
          } else {
            targetTabId = await resolveHttpTabId(targetTabId);
          }
          if (!targetTabId) throw new Error("No active http(s) tab found to analyze.");
          const bundle = await collectTabAuditBundle(targetTabId);
          sendResponse({ ok: true, ...bundle });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "aiRunQaPipeline") {
      (async () => {
        try {
          let targetTabId = msg.tabId || null;
          if (msg.url) {
            const opened = await openOrFocusHttpTab(msg.url, { focus: true, reuseExisting: msg.reuseExisting !== false, forceNew: !!msg.forceNew });
            targetTabId = opened.tabId;
          } else {
            targetTabId = await resolveHttpTabId(targetTabId);
          }
          if (!targetTabId) throw new Error("No active http(s) tab found for QA run.");
          let flowResult = null;
          if (Array.isArray(msg.steps) && msg.steps.length) {
            flowResult = await playRecording(targetTabId, msg.steps, { highlight: false });
            await waitForTabReady(targetTabId, { timeoutMs: 2500 });
          }
          const bundle = await collectTabAuditBundle(targetTabId);
          const reqs = bundle.audit.requests || [];
          const err5xx = reqs.filter((r) => r.statusCode >= 500);
          const err4xxOrJs = reqs.filter((r) => r.type === "error" || r.statusCode >= 400 && r.statusCode < 500 || r.statusCode === 0 || !!r.error);
          const highA11y = (bundle.audit.a11y?.issues || []).filter((i) => i.severity === "high");
          const brokenImgs = Number(bundle.audit.seo?.brokenImages || 0);
          const flowFailed = flowResult?.results ? flowResult.results.filter((r) => !r.ok).length : 0;
          const assertions = [
            { name: "Page Loaded & Settled", passed: Boolean(bundle.url), detail: bundle.title || bundle.url },
            ...flowResult ? [{ name: `Automation Flow (${flowResult.results?.length || 0} steps)`, passed: flowFailed === 0, detail: flowFailed ? `${flowFailed} step(s) failed` : "All steps passed" }] : [],
            { name: "Zero 5xx Server Errors", passed: err5xx.length === 0, detail: `${err5xx.length} server error(s)` },
            { name: "Zero 4xx / JS Runtime Errors", passed: err4xxOrJs.length === 0, detail: `${err4xxOrJs.length} error(s)` },
            { name: "Zero Broken Images", passed: brokenImgs === 0, detail: `${brokenImgs} broken image(s)` },
            { name: "Zero High A11y Blockers", passed: highA11y.length === 0, detail: `${highA11y.length} high a11y issue(s)` }
          ];
          const passedAll = assertions.every((a) => a.passed);
          sendResponse({ ok: true, passedAll, assertions, flowResult, ...bundle });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "aiCrawlRoutes") {
      (async () => {
        let crawlerTabId = null;
        try {
          const sourceTabId = await resolveHttpTabId(msg.tabId || null);
          if (!sourceTabId) throw new Error("No active http(s) tab found to crawl.");
          const srcExec = await chrome.scripting.executeScript({
            target: { tabId: sourceTabId },
            world: "ISOLATED",
            func: () => {
              const destructive = /\/(logout|log-out|signout|sign-out|delete|destroy|remove|unsubscribe|revoke)/i;
              const seen = /* @__PURE__ */ new Set([location.href.split("#")[0]]);
              const urls = [location.href.split("#")[0]];
              const candidates = [
                ...document.querySelectorAll("nav a[href], aside a[href], header a[href]"),
                ...document.querySelectorAll("a[href]")
              ];
              for (const a of candidates) {
                if (urls.length >= 7) break;
                try {
                  const u = new URL(a.href, location.href);
                  if (u.origin !== location.origin || !/^https?:$/i.test(u.protocol)) continue;
                  const clean = u.href.split("#")[0];
                  if (destructive.test(clean) || seen.has(clean)) continue;
                  seen.add(clean);
                  urls.push(clean);
                } catch (_) {
                }
              }
              return { origin: location.origin, urls };
            }
          });
          const plan = srcExec?.[0]?.result;
          if (!plan?.urls?.length) throw new Error("No crawlable same-origin routes found.");
          const tempTab = await chrome.tabs.create({ url: plan.urls[0], active: false });
          crawlerTabId = tempTab.id;
          const routeReports = [];
          for (const url of plan.urls) {
            tabRequestsMap.set(crawlerTabId, []);
            await chrome.tabs.update(crawlerTabId, { url });
            await new Promise((resolve) => {
              let done = false;
              const finish = () => {
                if (!done) {
                  done = true;
                  chrome.tabs.onUpdated.removeListener(onU);
                  resolve();
                }
              };
              const onU = (id, info2) => {
                if (id === crawlerTabId && info2.status === "complete") setTimeout(finish, 600);
              };
              chrome.tabs.onUpdated.addListener(onU);
              setTimeout(finish, 9e3);
            });
            await waitForTabReady(crawlerTabId, { timeoutMs: 2200 });
            const exec = await chrome.scripting.executeScript({
              target: { tabId: crawlerTabId },
              world: "MAIN",
              func: () => {
                const nav = performance.getEntriesByType("navigation")[0];
                const brokenImgs = Array.from(document.images).filter((i) => !(i.currentSrc || i.getAttribute("src")) || i.complete && i.naturalWidth === 0).length;
                return {
                  title: document.title || "",
                  finalUrl: location.href,
                  loadMs: nav ? Math.round(nav.loadEventEnd || nav.domComplete) : 0,
                  brokenImgs
                };
              }
            }).catch(() => []);
            const info = exec?.[0]?.result || { title: "", finalUrl: url, loadMs: 0, brokenImgs: 0 };
            const reqs = tabRequestsMap.get(crawlerTabId) || [];
            const errCount = reqs.filter((r) => r.type === "error" || r.statusCode >= 400 || r.statusCode === 0 || !!r.error).length;
            const apiCount = reqs.filter((r) => r.type === "fetch" || r.type === "xhr").length;
            routeReports.push({ url: info.finalUrl || url, title: info.title, loadMs: info.loadMs, apiCount, errCount, brokenImgs: info.brokenImgs });
          }
          sendResponse({ ok: true, origin: plan.origin, routes: routeReports });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        } finally {
          if (crawlerTabId) {
            tabRequestsMap.delete(crawlerTabId);
            chrome.tabs.remove(crawlerTabId).catch(() => {
            });
          }
        }
      })();
      return true;
    }
    if (msg.action === "aiSetViewport") {
      (async () => {
        try {
          const tid = await resolveHttpTabId(msg.tabId || null);
          if (!tid) throw new Error("No active http(s) browser tab found.");
          const tab = await chrome.tabs.get(tid);
          const presets = { mobile: { w: 390, h: 844 }, tablet: { w: 768, h: 1024 }, desktop: { w: 1366, h: 860 } };
          const p = presets[String(msg.preset || "mobile").toLowerCase()] || { w: Number(msg.width) || 390, h: Number(msg.height) || 844 };
          await chrome.windows.update(tab.windowId, { width: p.w, height: p.h, state: "normal" });
          await new Promise((r) => setTimeout(r, 350));
          const res = await chrome.scripting.executeScript({
            target: { tabId: tid },
            world: "ISOLATED",
            func: () => ({
              innerWidth: window.innerWidth,
              innerHeight: window.innerHeight,
              scrollWidth: document.documentElement.scrollWidth,
              horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth + 2
            })
          });
          sendResponse({ ok: true, tabId: tid, preset: msg.preset || "custom", ...res?.[0]?.result || { innerWidth: p.w, innerHeight: p.h } });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "aiSetNetworkMode") {
      (async () => {
        try {
          const tid = await resolveHttpTabId(msg.tabId || null);
          if (!tid) throw new Error("No active http(s) browser tab found.");
          const mode = String(msg.mode || "online").toLowerCase();
          let mocks = (await getMocks()).filter((m) => !m.isNetworkPreset);
          if (mode === "offline" || mode === "timeout") {
            mocks.unshift({
              id: Date.now(),
              enabled: true,
              isNetworkPreset: true,
              method: "ALL",
              matchType: "regex",
              pattern: "^https?://",
              status: 0,
              statusText: mode === "timeout" ? "Timeout" : "Offline",
              delayMs: mode === "timeout" ? 6e3 : 0,
              headers: null,
              body: "",
              mode: mode === "timeout" ? "timeout" : "error",
              headerMatch: "",
              bodyContains: "",
              sequence: null
            });
          }
          await setMocks(mocks);
          await pushMocksToTab(tid, mocks);
          sendResponse({ ok: true, tabId: tid, mode });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "operatorAttachFile") {
      (async () => {
        try {
          const tid = await resolveTargetTabId(msg.tabId);
          if (!tid) throw new Error("No active http(s) browser tab found.");
          const res = await chrome.scripting.executeScript({
            target: { tabId: tid },
            world: "MAIN",
            func: pageAttachFile,
            args: [String(msg.selector || ""), String(msg.fileName || "file.pdf"), String(msg.mimeType || "application/pdf"), String(msg.base64 || "")]
          });
          sendResponse(res?.[0]?.result || { ok: false, error: "File attach failed." });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "aiGoForward") {
      (async () => {
        try {
          let targetTabId = await resolveHttpTabId(msg.tabId || null);
          if (!targetTabId) {
            sendResponse({ ok: false, error: "No target tab available" });
            return;
          }
          await chrome.tabs.goForward(targetTabId);
          await new Promise((r) => setTimeout(r, 900));
          const exec = await chrome.scripting.executeScript({
            target: { tabId: targetTabId },
            world: "ISOLATED",
            func: () => ({
              title: document.title || "",
              url: location.href
            })
          });
          sendResponse({ ok: true, tabId: targetTabId, result: exec?.[0]?.result || null });
        } catch (err) {
          sendResponse({ ok: false, error: err?.message || String(err) });
        }
      })();
      return true;
    }
    if (msg.action === "aiFindElement") {
      (async () => {
        try {
          let targetTabId = await resolveHttpTabId(msg.tabId || null);
          if (!targetTabId) {
            sendResponse({ ok: false, error: "No target tab available" });
            return;
          }
          const exec = await chrome.scripting.executeScript({
            target: { tabId: targetTabId, allFrames: true },
            world: "ISOLATED",
            func: (q) => {
              const query = String(q || "").trim().toLowerCase();
              if (!query) return { matches: [] };
              const terms = query.split(/\s+/).filter(Boolean);
              const queryDeepAll = (sel) => {
                const out = [];
                const walk = (root) => {
                  try {
                    out.push(...root.querySelectorAll(sel));
                  } catch (_) {
                  }
                  for (const el of root.querySelectorAll("*")) {
                    if (el.shadowRoot) walk(el.shadowRoot);
                  }
                };
                walk(document);
                return out;
              };
              const buildSel = (el) => {
                if (el.id) return "#" + CSS.escape(el.id);
                const parts = [];
                let cur = el;
                while (cur && cur.nodeType === 1 && cur !== document.body && parts.length < 5) {
                  let s = cur.tagName.toLowerCase();
                  if (cur.id) {
                    parts.unshift("#" + CSS.escape(cur.id));
                    break;
                  }
                  const sibs = cur.parentElement ? Array.from(cur.parentElement.children).filter((c) => c.tagName === cur.tagName) : [];
                  if (sibs.length > 1) s += `:nth-of-type(${sibs.indexOf(cur) + 1})`;
                  parts.unshift(s);
                  cur = cur.parentElement;
                }
                return parts.join(" > ");
              };
              const stopWords = /* @__PURE__ */ new Set(["to", "the", "a", "an", "on", "in", "of", "for", "and", "or", "click", "button", "link"]);
              const meaningful = terms.filter((t) => !stopWords.has(t));
              const matchTerms = meaningful.length ? meaningful : terms;
              const candidates = queryDeepAll('a[href], button, [role="button"], [role="link"], input[type="submit"], input[type="button"], input[type="file"], label');
              const seen = new Set(candidates);
              const maxArea = Math.max(1, window.innerWidth * window.innerHeight * 0.5);
              for (const el of queryDeepAll("div, span").slice(0, 450)) {
                if (seen.has(el)) continue;
                const r = el.getBoundingClientRect();
                if (r.width <= 0 || r.height <= 0 || r.width * r.height > maxArea) continue;
                const isPointer = getComputedStyle(el).cursor === "pointer" || typeof el.onclick === "function" || el.hasAttribute("onclick");
                if (!isPointer) continue;
                const childHas = Array.from(el.children).some((c) => seen.has(c));
                if (!childHas) {
                  seen.add(el);
                  candidates.push(el);
                }
              }
              const scored = [];
              const destructiveRe = /\b(delete|remove|logout|log\s*out|sign\s*out|pay|checkout|purchase|unsubscribe|revoke|destroy|cancel\s+account)\b/i;
              for (const el of candidates) {
                const rect = el.getBoundingClientRect();
                const isFileInp = el.tagName === "INPUT" && el.type === "file";
                if (!isFileInp && rect.width === 0 && rect.height === 0) continue;
                const txt = (el.textContent || el.value || el.getAttribute("aria-label") || el.getAttribute("title") || (isFileInp ? "upload file input" : "")).trim().replace(/\s+/g, " ");
                const href = el.getAttribute("href") || "";
                const hay = `${txt} ${href}`.toLowerCase();
                const hits = matchTerms.filter((t) => hay.includes(t)).length;
                if (!hits) continue;
                if (matchTerms.length >= 2 && hits < Math.ceil(matchTerms.length / 2) && !hay.includes(query)) continue;
                const exact = txt.toLowerCase() === query || hay.includes(query) ? 10 : 0;
                const shortBonus = txt.length > 0 && txt.length <= 65 ? 1 : 0;
                scored.push({
                  score: hits * 3 + exact + (el.tagName === "BUTTON" || el.tagName === "A" ? 2 : 0) + shortBonus,
                  tag: el.tagName.toLowerCase(),
                  text: txt.slice(0, 100) || href.slice(0, 80),
                  href: el.href || href || "",
                  selector: buildSel(el),
                  isDestructive: destructiveRe.test(txt) || destructiveRe.test(href)
                });
              }
              scored.sort((a, b) => b.score - a.score);
              return { url: location.href, title: document.title, matches: scored.slice(0, 5) };
            },
            args: [msg.query || ""]
          });
          const merged = [];
          for (const frameRes of exec || []) {
            const list = frameRes?.result?.matches || [];
            for (const m of list) merged.push({ ...m, frameId: frameRes.frameId ?? 0 });
          }
          merged.sort((a, b) => b.score - a.score);
          sendResponse({ ok: true, tabId: targetTabId, result: { url: exec?.[0]?.result?.url || "", title: exec?.[0]?.result?.title || "", matches: merged.slice(0, 5) } });
        } catch (err) {
          sendResponse({ ok: false, error: err?.message || String(err) });
        }
      })();
      return true;
    }
    if (msg.action === "aiClickAndResearch") {
      (async () => {
        try {
          let targetTabId = msg.tabId;
          if (!targetTabId || !msg.selector) {
            sendResponse({ ok: false, error: "Missing tabId or selector" });
            return;
          }
          const seqBefore = tabSeq.get(targetTabId) || 0;
          let navSeen = false;
          let spawnedTabId = null;
          const onCreated = (tab) => {
            if (tab.openerTabId === targetTabId && tab.id) spawnedTabId = tab.id;
          };
          chrome.tabs.onCreated.addListener(onCreated);
          const navPromise = new Promise((resolve) => {
            let done = false;
            const finish = () => {
              if (done) return;
              done = true;
              chrome.tabs.onUpdated.removeListener(onUpd);
              resolve();
            };
            const onUpd = (id, info) => {
              const watchId = spawnedTabId || targetTabId;
              if (id === watchId && info.status === "loading") navSeen = true;
              if (id === watchId && info.status === "complete" && navSeen) finish();
            };
            chrome.tabs.onUpdated.addListener(onUpd);
            setTimeout(finish, 6500);
          });
          const clicked = await chrome.scripting.executeScript({
            target: { tabId: targetTabId, frameIds: [msg.frameId != null ? Number(msg.frameId) : 0] },
            world: "ISOLATED",
            func: (sel) => {
              const findDeep = (s) => {
                let hit = null;
                try {
                  hit = document.querySelector(s);
                } catch (_) {
                }
                if (hit) return hit;
                const walk = (root) => {
                  for (const node of root.querySelectorAll("*")) {
                    if (node.shadowRoot) {
                      try {
                        const h = node.shadowRoot.querySelector(s);
                        if (h) return h;
                      } catch (_) {
                      }
                      const deeper = walk(node.shadowRoot);
                      if (deeper) return deeper;
                    }
                  }
                  return null;
                };
                return walk(document);
              };
              const el = findDeep(sel);
              if (!el) return { ok: false, error: "Element no longer found on page" };
              el.scrollIntoView({ behavior: "smooth", block: "center" });
              const rawR = el.getBoundingClientRect();
              const rect = rawR && rawR.width > 0 && rawR.height > 0 ? { x: Math.round(rawR.left), y: Math.round(rawR.top), width: Math.round(rawR.width), height: Math.round(rawR.height) } : null;
              const prevOutline = el.style.outline;
              el.style.outline = "2px solid #5151d3";
              setTimeout(() => {
                try {
                  el.style.outline = prevOutline;
                } catch (_) {
                }
              }, 800);
              el.click();
              return { ok: true, rect };
            },
            args: [String(msg.selector || "")]
          });
          if (!clicked?.[0]?.result?.ok) {
            chrome.tabs.onCreated.removeListener(onCreated);
            emitMascotEvent(targetTabId, { event: "action:failed", action: "click", frameId: msg.frameId != null ? Number(msg.frameId) : 0, verified: false, label: clicked?.[0]?.result?.error || "Click failed" });
            sendResponse({ ok: false, error: clicked?.[0]?.result?.error || "Click failed" });
            return;
          }
          emitMascotEvent(targetTabId, {
            event: "action:verified",
            action: "click",
            frameId: msg.frameId != null ? Number(msg.frameId) : 0,
            rect: clicked?.[0]?.result?.rect || null,
            verified: true,
            label: "Done!"
          });
          await Promise.race([navPromise, new Promise((r) => setTimeout(r, 1600))]);
          chrome.tabs.onCreated.removeListener(onCreated);
          if (spawnedTabId) targetTabId = spawnedTabId;
          await waitForTabReady(targetTabId, { timeoutMs: 3500 });
          const exec = await chrome.scripting.executeScript({
            target: { tabId: targetTabId },
            world: "ISOLATED",
            func: (q) => {
              const query = String(q || "").trim().toLowerCase();
              const terms = query ? query.split(/\s+/).filter(Boolean) : [];
              const rawText = (document.body?.innerText || "").trim();
              const lines = rawText.split(/\r?\n+/).map((l) => l.trim()).filter((l) => l.length > 2);
              const matches = terms.length ? lines.filter((l) => {
                const low = l.toLowerCase();
                return terms.some((t) => low.includes(t));
              }).slice(0, 12) : lines.slice(0, 10);
              const links = Array.from(document.querySelectorAll("a[href]")).slice(0, 10).map((a) => ({
                text: (a.textContent || "").trim().replace(/\s+/g, " ").slice(0, 70),
                href: a.href
              })).filter((l) => /^https?:/i.test(l.href));
              const actionMap = Array.from(document.querySelectorAll('a[href], button, [role="button"]')).filter((el) => {
                const r = el.getBoundingClientRect();
                return r.width > 0 && r.height > 0;
              }).slice(0, 12).map((el, i) => `[${i + 1}] ${el.tagName} "${(el.textContent || el.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 45)}"`);
              return {
                title: document.title || "",
                url: location.href,
                matches,
                matchingLinks: links,
                actionMap,
                visibleText: rawText.slice(0, 1500)
              };
            },
            args: [msg.query || ""]
          });
          const deltaReqs = (tabRequestsMap.get(targetTabId) || []).filter((r) => (r.seq || 0) > seqBefore && (r.type === "fetch" || r.type === "xhr" || r.type === "error"));
          const triggeredApis = {
            total: deltaReqs.length,
            errors: deltaReqs.filter((r) => r.type === "error" || r.statusCode >= 400 || r.statusCode === 0 || !!r.error).length,
            endpoints: deltaReqs.slice(0, 5).map((r) => `${r.method || "ERR"} ${r.statusCode ?? ""} ${String(r.url || "").slice(0, 70)}`.trim())
          };
          sendResponse({ ok: true, tabId: targetTabId, spawnedNewTab: !!spawnedTabId, triggeredApis, result: exec?.[0]?.result || null });
        } catch (err) {
          sendResponse({ ok: false, error: err?.message || String(err) });
        }
      })();
      return true;
    }
    if (msg.action === "aiFillField") {
      (async () => {
        try {
          let targetTabId = await resolveHttpTabId(msg.tabId || null);
          if (!targetTabId) {
            sendResponse({ ok: false, error: "No target tab available" });
            return;
          }
          const runFill = (tid) => chrome.scripting.executeScript({
            target: { tabId: tid, allFrames: true },
            world: "MAIN",
            func: pageFillField,
            args: [msg.fieldQuery || "", msg.value ?? "", !!msg.submit]
          });
          let exec;
          try {
            exec = await runFill(targetTabId);
          } catch (tabErr) {
            if (/No tab with id/i.test(String(tabErr?.message || tabErr))) {
              targetTabId = await resolveHttpTabId(null);
              if (!targetTabId) throw tabErr;
              exec = await runFill(targetTabId);
            } else {
              throw tabErr;
            }
          }
          const hitEntry = (exec || []).find((f) => f?.result?.ok);
          let hit = hitEntry?.result;
          let hitFrameId = Number.isInteger(hitEntry?.frameId) ? hitEntry.frameId : 0;
          if (!hit) {
            await new Promise((r2) => setTimeout(r2, 700));
            exec = await runFill(targetTabId);
            const retryEntry = (exec || []).find((f) => f?.result?.ok);
            hit = retryEntry?.result;
            hitFrameId = Number.isInteger(retryEntry?.frameId) ? retryEntry.frameId : 0;
          }
          const r = hit || exec?.[0]?.result;
          if (!r?.ok) {
            emitMascotEvent(targetTabId, { event: "action:failed", action: "fill", frameId: hitFrameId, label: r?.error || "Fill failed", verified: false });
            sendResponse({ ok: false, error: r?.error || "Fill failed" });
            return;
          }
          const shortLabel = String(r.filled?.label || "").trim().slice(0, 32);
          const isVerified = Boolean(r.filled?.verified);
          emitMascotEvent(targetTabId, {
            event: isVerified ? "action:verified" : "action:failed",
            action: r.filled?.isDropdown ? "select" : "fill",
            frameId: hitFrameId,
            rect: r.filled?.rect || null,
            verified: isVerified,
            label: isVerified ? shortLabel ? `Filled ${shortLabel}` : "" : `Could not verify ${shortLabel || "field"}`
          });
          sendResponse({ ok: true, tabId: targetTabId, frameId: hitFrameId, filled: r.filled });
        } catch (err) {
          sendResponse({ ok: false, error: err?.message || String(err) });
        }
      })();
      return true;
    }
    if (msg.action === "aiInspectSection") {
      (async () => {
        try {
          let targetTabId = await resolveHttpTabId(msg.tabId || null);
          if (!targetTabId) {
            sendResponse({ ok: false, error: "No target tab available" });
            return;
          }
          const exec = await chrome.scripting.executeScript({
            target: { tabId: targetTabId, allFrames: true },
            world: "ISOLATED",
            func: (q) => {
              const query = String(q || "").trim().toLowerCase();
              if (!query) return { url: location.href, title: document.title, sections: [] };
              const terms = query.split(/\s+/).filter(Boolean);
              const buildSel = (el) => {
                if (el.id) return "#" + CSS.escape(el.id);
                const parts = [];
                let cur = el;
                while (cur && cur.nodeType === 1 && cur !== document.body && parts.length < 5) {
                  let s = cur.tagName.toLowerCase();
                  if (cur.id) {
                    parts.unshift("#" + CSS.escape(cur.id));
                    break;
                  }
                  const sibs = cur.parentElement ? Array.from(cur.parentElement.children).filter((c) => c.tagName === cur.tagName) : [];
                  if (sibs.length > 1) s += `:nth-of-type(${sibs.indexOf(cur) + 1})`;
                  parts.unshift(s);
                  cur = cur.parentElement;
                }
                return parts.join(" > ");
              };
              const containers = Array.from(document.querySelectorAll("section, article, form, table, aside, main, div"));
              const scored = [];
              for (const el of containers) {
                if (el === document.body || el === document.documentElement) continue;
                const r = el.getBoundingClientRect();
                if (r.width === 0 || r.height === 0) continue;
                const txt = (el.innerText || "").trim();
                if (!txt || txt.length > 8e3) continue;
                const head = (el.querySelector("h1,h2,h3,h4")?.textContent || "").trim();
                const attrHay = `${el.id || ""} ${typeof el.className === "string" ? el.className : ""} ${el.getAttribute("aria-label") || ""} ${head}`.toLowerCase();
                const textLow = txt.toLowerCase();
                const attrHits = terms.filter((t) => attrHay.includes(t)).length;
                const textHits = terms.filter((t) => textLow.includes(t)).length;
                if (!attrHits && !textHits) continue;
                const specificity = Math.max(0, 4 - Math.floor(txt.length / 800));
                const score = attrHits * 4 + textHits * 2 + specificity;
                scored.push({ el, score, head, txt });
              }
              scored.sort((a, b) => b.score - a.score);
              const picked = [];
              for (const item of scored) {
                if (picked.some((p) => p.el.contains(item.el) || item.el.contains(p.el))) continue;
                picked.push(item);
                if (picked.length >= 3) break;
              }
              const sections = picked.map(({ el, head, txt }) => ({
                tag: el.tagName.toLowerCase(),
                selector: buildSel(el),
                heading: head.slice(0, 100),
                text: txt.slice(0, 2e3),
                links: Array.from(el.querySelectorAll("a[href]")).slice(0, 8).map((a) => ({
                  text: (a.textContent || "").trim().replace(/\s+/g, " ").slice(0, 60),
                  href: a.href
                })).filter((l) => /^https?:/i.test(l.href)),
                fields: Array.from(el.querySelectorAll("input, select, textarea")).slice(0, 12).map((f) => ({
                  name: f.name || f.id || f.placeholder || f.type || f.tagName.toLowerCase(),
                  type: f.type || f.tagName.toLowerCase(),
                  value: f.type === "password" ? "***" : String(f.value || "").slice(0, 60)
                }))
              }));
              return { url: location.href, title: document.title, sections };
            },
            args: [msg.query || ""]
          });
          sendResponse({ ok: true, tabId: targetTabId, result: exec?.[0]?.result || { sections: [] } });
        } catch (err) {
          sendResponse({ ok: false, error: err?.message || String(err) });
        }
      })();
      return true;
    }
    if (msg.action === "aiWaitForReady") {
      (async () => {
        try {
          let targetTabId = await resolveHttpTabId(msg.tabId || null);
          if (!targetTabId) {
            sendResponse({ ok: false, error: "No target tab available" });
            return;
          }
          const result = await waitForTabReady(targetTabId, { text: msg.text || "", timeoutMs: msg.timeoutMs || 6e3 });
          const tab = await chrome.tabs.get(targetTabId).catch(() => null);
          sendResponse({ ok: true, tabId: targetTabId, url: tab?.url || "", title: tab?.title || "", ...result });
        } catch (err) {
          sendResponse({ ok: false, error: err?.message || String(err) });
        }
      })();
      return true;
    }
    if (msg.action === "aiVerifyPage") {
      (async () => {
        try {
          let targetTabId = await resolveHttpTabId(msg.tabId || null);
          if (!targetTabId) {
            sendResponse({ ok: false, error: "No target tab available" });
            return;
          }
          const exec = await chrome.scripting.executeScript({
            target: { tabId: targetTabId, allFrames: true },
            world: "ISOLATED",
            func: (want) => {
              const q = String(want || "").trim().toLowerCase();
              const txt = (document.body?.innerText || "").trim();
              return {
                found: q ? txt.toLowerCase().includes(q) : true,
                title: document.title || "",
                url: location.href
              };
            },
            args: [msg.text || ""]
          });
          const vRes = mergeVerifyFrames(exec);
          emitMascotEvent(targetTabId, {
            event: vRes?.found ? "action:verified" : "action:failed",
            action: "verify",
            frameId: Number.isInteger(vRes?.frameId) ? vRes.frameId : 0,
            verified: Boolean(vRes?.found),
            label: vRes?.found ? "Verified!" : "Not found",
            speak: false
          });
          sendResponse({ ok: true, tabId: targetTabId, result: vRes });
        } catch (err) {
          sendResponse({ ok: false, error: err?.message || String(err) });
        }
      })();
      return true;
    }
    if (msg.action === "aiExtractTables") {
      (async () => {
        try {
          const targetTabId = await resolveHttpTabId(msg.tabId || null);
          if (!targetTabId) {
            sendResponse({ ok: false, error: "No target tab available" });
            return;
          }
          const exec = await chrome.scripting.executeScript({
            target: { tabId: targetTabId, allFrames: true },
            world: "ISOLATED",
            func: () => {
              const tables = [];
              const clean = (s) => String(s || "").trim().replace(/\s+/g, " ").slice(0, 120);
              for (const tb of document.querySelectorAll("table")) {
                const r = tb.getBoundingClientRect();
                if (r.width === 0 && r.height === 0) continue;
                const rows = Array.from(tb.querySelectorAll("tr")).slice(0, 50).map(
                  (tr) => Array.from(tr.querySelectorAll("th, td")).map((c) => clean(c.innerText || c.textContent))
                ).filter((row) => row.some(Boolean));
                if (rows.length >= 1) tables.push({ kind: "table", rows });
                if (tables.length >= 5) break;
              }
              if (tables.length < 5) {
                for (const grid of document.querySelectorAll('[role="table"], [role="grid"]')) {
                  const r = grid.getBoundingClientRect();
                  if (r.width === 0 && r.height === 0) continue;
                  const rowEls = Array.from(grid.querySelectorAll('[role="row"]')).slice(0, 50);
                  const rows = rowEls.map(
                    (rowEl) => Array.from(rowEl.querySelectorAll('[role="columnheader"], [role="rowheader"], [role="cell"], [role="gridcell"]')).map((c) => clean(c.innerText || c.textContent))
                  ).filter((row) => row.some(Boolean));
                  if (rows.length >= 1) tables.push({ kind: "grid", rows });
                  if (tables.length >= 5) break;
                }
              }
              return { url: location.href, title: document.title || "", tables };
            }
          });
          const allTables = [];
          for (const f of exec || []) {
            for (const t of f?.result?.tables || []) allTables.push(t);
          }
          sendResponse({
            ok: true,
            tabId: targetTabId,
            url: exec?.[0]?.result?.url || "",
            title: exec?.[0]?.result?.title || "",
            tables: allTables.slice(0, 5)
          });
        } catch (err) {
          sendResponse({ ok: false, error: err?.message || String(err) });
        }
      })();
      return true;
    }
    if (msg.action === "aiScrollPage") {
      (async () => {
        try {
          const targetTabId = await resolveHttpTabId(msg.tabId || null);
          if (!targetTabId) {
            sendResponse({ ok: false, error: "No target tab available" });
            return;
          }
          const exec = await chrome.scripting.executeScript({
            target: { tabId: targetTabId },
            world: "ISOLATED",
            func: (dir, targetText) => {
              if (targetText) {
                const q = targetText.toLowerCase();
                const candidates = Array.from(document.querySelectorAll("h1,h2,h3,h4,h5,h6,section,article,main,button,a,label,tr,p,span,div")).filter((n) => {
                  const r2 = n.getBoundingClientRect();
                  if (r2.height <= 0 || r2.width <= 0) return false;
                  const t = (n.innerText || "").trim().toLowerCase();
                  return t && t.includes(q);
                });
                candidates.sort((a, b) => (a.innerText?.length || 99999) - (b.innerText?.length || 99999));
                const el = candidates[0];
                if (el) {
                  el.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
                  return { ok: true, msg: `Scrolled to "${targetText}"` };
                }
                return { ok: false, error: `Could not find "${targetText}" to scroll to` };
              }
              const isHoriz = dir === "left" || dir === "right";
              const root = document.scrollingElement || document.documentElement;
              const canScroll = (el, d) => {
                if (!el) return false;
                if (d === "down") return el.scrollHeight > el.clientHeight + 4 && el.scrollTop + el.clientHeight < el.scrollHeight - 2;
                if (d === "up") return el.scrollHeight > el.clientHeight + 4 && el.scrollTop > 2;
                if (d === "top") return el.scrollHeight > el.clientHeight + 4;
                if (d === "bottom") return el.scrollHeight > el.clientHeight + 4;
                if (d === "right") return el.scrollWidth > el.clientWidth + 4 && el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
                if (d === "left") return el.scrollWidth > el.clientWidth + 4 && el.scrollLeft > 2;
                return false;
              };
              let target = canScroll(root, dir) ? root : null;
              if (!target) {
                const pool = Array.from(document.querySelectorAll('main, [role="main"], section, article, aside, div, ul, tbody, pre')).filter((el) => {
                  const st = getComputedStyle(el);
                  const ov = isHoriz ? st.overflowX : st.overflowY;
                  if (!/(auto|scroll|overlay)/i.test(ov)) return false;
                  const r2 = el.getBoundingClientRect();
                  if (r2.width < 100 || r2.height < 80) return false;
                  return isHoriz ? el.scrollWidth > el.clientWidth + 8 : el.scrollHeight > el.clientHeight + 8;
                }).sort((a, b) => {
                  const ca = canScroll(a, dir) ? 1 : 0;
                  const cb = canScroll(b, dir) ? 1 : 0;
                  if (ca !== cb) return cb - ca;
                  const ra = a.getBoundingClientRect();
                  const rb = b.getBoundingClientRect();
                  return rb.width * rb.height - ra.width * ra.height;
                });
                target = pool[0] || root;
              }
              const stepY = Math.max(200, Math.round((target === root ? window.innerHeight : target.clientHeight) * 0.75));
              const stepX = Math.max(200, Math.round((target === root ? window.innerWidth : target.clientWidth) * 0.65));
              if (target === root) {
                if (dir === "top") window.scrollTo({ top: 0, behavior: "smooth" });
                else if (dir === "bottom") window.scrollTo({ top: root.scrollHeight, behavior: "smooth" });
                else if (dir === "up") window.scrollBy({ top: -stepY, behavior: "smooth" });
                else if (dir === "left") window.scrollBy({ left: -stepX, behavior: "smooth" });
                else if (dir === "right") window.scrollBy({ left: stepX, behavior: "smooth" });
                else window.scrollBy({ top: stepY, behavior: "smooth" });
              } else {
                if (dir === "top") target.scrollTo({ top: 0, behavior: "smooth" });
                else if (dir === "bottom") target.scrollTo({ top: target.scrollHeight, behavior: "smooth" });
                else if (dir === "up") target.scrollBy({ top: -stepY, behavior: "smooth" });
                else if (dir === "left") target.scrollBy({ left: -stepX, behavior: "smooth" });
                else if (dir === "right") target.scrollBy({ left: stepX, behavior: "smooth" });
                else target.scrollBy({ top: stepY, behavior: "smooth" });
              }
              const tag = target === root ? "page" : `${target.tagName.toLowerCase()}${target.id ? "#" + target.id : ""}`;
              return { ok: true, msg: `Scrolled ${dir} (${tag})` };
            },
            args: [msg.dir || "down", msg.targetText || ""]
          });
          const r = exec?.[0]?.result;
          sendResponse(r?.ok ? { ok: true, msg: r.msg } : { ok: false, error: r?.error || "Scroll failed" });
        } catch (err) {
          sendResponse({ ok: false, error: err?.message || String(err) });
        }
      })();
      return true;
    }
    if (msg.action === "aiZoomPage") {
      (async () => {
        try {
          const targetTabId = await resolveHttpTabId(msg.tabId || null);
          if (!targetTabId) {
            sendResponse({ ok: false, error: "No target tab available" });
            return;
          }
          const cur = await chrome.tabs.getZoom(targetTabId);
          let next = cur;
          if (msg.mode === "reset") next = 1;
          else if (msg.mode === "in") next = Math.min(5, Math.round((cur + 0.15) * 100) / 100);
          else if (msg.mode === "out") next = Math.max(0.25, Math.round((cur - 0.15) * 100) / 100);
          else if (typeof msg.factor === "number" && Number.isFinite(msg.factor)) {
            next = Math.max(0.25, Math.min(5, Math.round(msg.factor * 100) / 100));
          }
          await chrome.tabs.setZoom(targetTabId, next);
          sendResponse({ ok: true, zoom: next, pct: Math.round(next * 100) });
        } catch (err) {
          sendResponse({ ok: false, error: err?.message || String(err) });
        }
      })();
      return true;
    }
    if (msg.action === "aiCopyPageText") {
      (async () => {
        try {
          const targetTabId = await resolveHttpTabId(msg.tabId || null);
          if (!targetTabId) {
            sendResponse({ ok: false, error: "No target tab available" });
            return;
          }
          const exec = await chrome.scripting.executeScript({
            target: { tabId: targetTabId, allFrames: true },
            world: "ISOLATED",
            func: (mode, query) => {
              const tryCopy = (t) => {
                try {
                  navigator.clipboard?.writeText(t).catch(() => {
                  });
                } catch (_) {
                }
              };
              if (mode === "selection") {
                const sel = window.getSelection()?.toString() || "";
                if (sel.trim()) {
                  tryCopy(sel);
                  return { ok: true, text: sel, label: "Selected text" };
                }
                const ae = document.activeElement;
                if (ae && (ae.tagName === "INPUT" || ae.tagName === "TEXTAREA")) {
                  const start = (
                    /** @type {HTMLInputElement} */
                    ae.selectionStart ?? 0
                  );
                  const end = (
                    /** @type {HTMLInputElement} */
                    ae.selectionEnd ?? 0
                  );
                  const sub = (
                    /** @type {HTMLInputElement} */
                    ae.value?.slice(start, end) || ""
                  );
                  if (sub.trim()) {
                    tryCopy(sub);
                    return { ok: true, text: sub, label: "Selected input text" };
                  }
                }
                return { ok: false, error: "No text is currently selected on the page." };
              }
              const q = String(query || "").trim();
              if (!q) return { ok: false, error: "Specify what text or section to copy." };
              let el = null;
              if (/^[#.\[]/.test(q)) {
                try {
                  el = document.querySelector(q);
                } catch (_) {
                }
              }
              if (!el) {
                const ql = q.toLowerCase();
                const list = Array.from(document.querySelectorAll("section,article,main,aside,header,footer,nav,form,table,h1,h2,h3,h4,h5,h6,p,div,li,td,th,pre,code")).filter((n) => {
                  const r = n.getBoundingClientRect();
                  if (r.height <= 0 || r.width <= 0) return false;
                  const txt = (n.innerText || "").trim().toLowerCase();
                  return txt && txt.includes(ql);
                }).sort((a, b) => (a.innerText?.length || 999999) - (b.innerText?.length || 999999));
                el = list[0] || null;
                if (el && /^H[1-6]$/.test(el.tagName) && el.parentElement && (el.parentElement.innerText || "").length < 8e3) {
                  el = el.parentElement;
                }
              }
              if (!el) return { ok: false, error: `Could not find section or element matching "${q}".` };
              const text = (
                /** @type {HTMLElement} */
                (el.innerText || el.textContent || "").trim()
              );
              if (!text) return { ok: false, error: `Matched element for "${q}" has no text.` };
              tryCopy(text);
              return { ok: true, text, label: `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}` };
            },
            args: [msg.mode || "selection", msg.query || ""]
          });
          const hit = exec?.map((f) => f?.result).find((r) => r?.ok);
          if (hit) sendResponse(hit);
          else {
            const firstErr = exec?.map((f) => f?.result?.error).find(Boolean);
            sendResponse({ ok: false, error: firstErr || "Could not copy text from page" });
          }
        } catch (err) {
          sendResponse({ ok: false, error: err?.message || String(err) });
        }
      })();
      return true;
    }
    if (msg.action === "aiHighlightPage") {
      (async () => {
        try {
          const targetTabId = await resolveHttpTabId(msg.tabId || null);
          if (!targetTabId) {
            sendResponse({ ok: false, error: "No target tab available" });
            return;
          }
          const exec = await chrome.scripting.executeScript({
            target: { tabId: targetTabId, allFrames: true },
            world: "ISOLATED",
            func: (mode, query) => {
              if (mode === "clear") {
                let cleared = 0;
                document.querySelectorAll("mark.tdm-ai-hl").forEach((m) => {
                  const parent = m.parentNode;
                  if (parent) {
                    parent.replaceChild(document.createTextNode(m.textContent || ""), m);
                    parent.normalize();
                    cleared++;
                  }
                });
                document.querySelectorAll("[data-tdm-hl]").forEach((el2) => {
                  const h = (
                    /** @type {HTMLElement} */
                    el2
                  );
                  h.style.outline = h.dataset.tdmPrevOutline || "";
                  h.style.boxShadow = h.dataset.tdmPrevShadow || "";
                  h.style.backgroundColor = h.dataset.tdmPrevBg || "";
                  delete h.dataset.tdmHl;
                  cleared++;
                });
                return { ok: true, count: cleared, msg: `Cleared ${cleared} highlight(s)` };
              }
              if (mode === "selection") {
                const sel = window.getSelection();
                if (!sel || sel.rangeCount === 0 || !sel.toString().trim()) {
                  return { ok: false, error: "No text is currently selected on the page." };
                }
                const range = sel.getRangeAt(0);
                const mark = document.createElement("mark");
                mark.className = "tdm-ai-hl";
                mark.style.cssText = "background:rgba(250,204,21,0.45);color:inherit;outline:2px solid #f59e0b;border-radius:3px;padding:0 2px;";
                try {
                  range.surroundContents(mark);
                  mark.scrollIntoView({ behavior: "smooth", block: "center" });
                  return { ok: true, count: 1, msg: `Highlighted selected text ("${sel.toString().trim().slice(0, 60)}")` };
                } catch (_) {
                  const anc = range.commonAncestorContainer.nodeType === 1 ? (
                    /** @type {HTMLElement} */
                    range.commonAncestorContainer
                  ) : range.commonAncestorContainer.parentElement;
                  if (anc) {
                    anc.dataset.tdmPrevOutline = anc.style.outline || "";
                    anc.dataset.tdmPrevShadow = anc.style.boxShadow || "";
                    anc.dataset.tdmPrevBg = anc.style.backgroundColor || "";
                    anc.dataset.tdmHl = "1";
                    anc.style.outline = "3px solid #f59e0b";
                    anc.style.boxShadow = "0 0 0 6px rgba(245, 158, 11, 0.25)";
                    anc.style.backgroundColor = "rgba(250, 204, 21, 0.14)";
                    anc.scrollIntoView({ behavior: "smooth", block: "center" });
                    return { ok: true, count: 1, msg: "Highlighted selected section" };
                  }
                  return { ok: false, error: "Could not highlight selection" };
                }
              }
              const q = String(query || "").trim();
              if (!q) return { ok: false, error: "Specify what text or section to highlight." };
              const ql = q.toLowerCase();
              const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
              const matches = [];
              let node;
              while (node = walker.nextNode()) {
                const p = node.parentElement;
                if (!p || /^(SCRIPT|STYLE|NOSCRIPT|MARK|TEXTAREA|INPUT)$/i.test(p.tagName)) continue;
                const r = p.getBoundingClientRect();
                if (r.height <= 0 || r.width <= 0) continue;
                const val = node.nodeValue || "";
                const idx = val.toLowerCase().indexOf(ql);
                if (idx >= 0) matches.push({ node, idx });
                if (matches.length >= 20) break;
              }
              if (matches.length > 0) {
                let firstMark = null;
                for (const { node: tn, idx } of matches) {
                  try {
                    const range = document.createRange();
                    range.setStart(tn, idx);
                    range.setEnd(tn, idx + q.length);
                    const mark = document.createElement("mark");
                    mark.className = "tdm-ai-hl";
                    mark.style.cssText = "background:rgba(56,189,248,0.35);color:inherit;outline:2px solid #38bdf8;border-radius:3px;padding:0 2px;";
                    range.surroundContents(mark);
                    if (!firstMark) firstMark = mark;
                  } catch (_) {
                  }
                }
                if (firstMark) {
                  firstMark.scrollIntoView({ behavior: "smooth", block: "center" });
                  return { ok: true, count: matches.length, msg: `Highlighted ${matches.length} match(es) for "${q}"` };
                }
              }
              const el = Array.from(document.querySelectorAll("section,article,main,aside,form,table,h1,h2,h3,h4,p,div,button,a,label")).filter((n) => {
                const r = n.getBoundingClientRect();
                return r.height > 0 && r.width > 0 && (n.innerText || "").toLowerCase().includes(ql);
              }).sort((a, b) => (a.innerText?.length || 999999) - (b.innerText?.length || 999999))[0];
              if (el) {
                const h = (
                  /** @type {HTMLElement} */
                  el
                );
                h.dataset.tdmPrevOutline = h.style.outline || "";
                h.dataset.tdmPrevShadow = h.style.boxShadow || "";
                h.dataset.tdmPrevBg = h.style.backgroundColor || "";
                h.dataset.tdmHl = "1";
                h.style.outline = "3px solid #38bdf8";
                h.style.boxShadow = "0 0 0 6px rgba(56, 189, 248, 0.25)";
                h.scrollIntoView({ behavior: "smooth", block: "center" });
                return { ok: true, count: 1, msg: `Highlighted section matching "${q}"` };
              }
              return { ok: false, error: `Could not find "${q}" on the page to highlight.` };
            },
            args: [msg.mode || "query", msg.query || ""]
          });
          const hit = exec?.map((f) => f?.result).find((r) => r?.ok);
          if (hit) sendResponse(hit);
          else {
            const firstErr = exec?.map((f) => f?.result?.error).find(Boolean);
            sendResponse({ ok: false, error: firstErr || "Highlight failed" });
          }
        } catch (err) {
          sendResponse({ ok: false, error: err?.message || String(err) });
        }
      })();
      return true;
    }
    if (msg.action === "aiSelectPageText") {
      (async () => {
        try {
          const targetTabId = await resolveHttpTabId(msg.tabId || null);
          if (!targetTabId) {
            sendResponse({ ok: false, error: "No target tab available" });
            return;
          }
          const exec = await chrome.scripting.executeScript({
            target: { tabId: targetTabId, allFrames: true },
            world: "ISOLATED",
            func: (query) => {
              const q = String(query || "").trim();
              if (!q) return { ok: false, error: "Specify the text to select." };
              const ql = q.toLowerCase();
              const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
              let node;
              while (node = walker.nextNode()) {
                const p = node.parentElement;
                if (!p || /^(SCRIPT|STYLE|NOSCRIPT)$/i.test(p.tagName)) continue;
                const r = p.getBoundingClientRect();
                if (r.height <= 0 || r.width <= 0) continue;
                const val = node.nodeValue || "";
                const idx = val.toLowerCase().indexOf(ql);
                if (idx >= 0) {
                  const range = document.createRange();
                  range.setStart(node, idx);
                  range.setEnd(node, idx + q.length);
                  const sel = window.getSelection();
                  sel?.removeAllRanges();
                  sel?.addRange(range);
                  p.scrollIntoView({ behavior: "smooth", block: "center" });
                  return { ok: true, text: val.slice(idx, idx + q.length) };
                }
              }
              return { ok: false, error: `Text "${q}" not found on page.` };
            },
            args: [msg.query || ""]
          });
          const hit = exec?.map((f) => f?.result).find((r) => r?.ok);
          sendResponse(hit || { ok: false, error: exec?.map((f) => f?.result?.error).find(Boolean) || "Select failed" });
        } catch (err) {
          sendResponse({ ok: false, error: err?.message || String(err) });
        }
      })();
      return true;
    }
    if (msg.action === "aiToggleCheck") {
      (async () => {
        try {
          const targetTabId = await resolveHttpTabId(msg.tabId || null);
          if (!targetTabId) {
            sendResponse({ ok: false, error: "No target tab available" });
            return;
          }
          const exec = await chrome.scripting.executeScript({
            target: { tabId: targetTabId, allFrames: true },
            world: "ISOLATED",
            func: (query, desired) => {
              const q = String(query || "").trim().toLowerCase();
              const els = Array.from(document.querySelectorAll('input[type="checkbox"], input[type="radio"], [role="checkbox"], [role="switch"]'));
              for (const el of els) {
                const r = el.getBoundingClientRect();
                if (r.width === 0 && r.height === 0) continue;
                const id = el.id;
                const lbl = id && document.querySelector(`label[for="${CSS.escape(id)}"]`) || el.closest("label") || el.parentElement;
                const txt = `${lbl?.textContent || ""} ${el.getAttribute("aria-label") || ""} ${el.name || ""} ${el.id || ""}`.toLowerCase();
                if (!txt.includes(q)) continue;
                const cur = el.tagName === "INPUT" ? !!el.checked : el.getAttribute("aria-checked") === "true";
                const rect = { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) };
                if (desired === null || cur !== desired) el.click();
                const next = el.tagName === "INPUT" ? !!el.checked : el.getAttribute("aria-checked") === "true";
                const verified = desired === null ? true : next === desired;
                return { ok: true, label: (lbl?.textContent || query).trim().slice(0, 60), checked: next, verified, rect };
              }
              return { ok: false, error: `No checkbox/switch matching "${query}"` };
            },
            args: [msg.query || "", msg.desired ?? null]
          });
          const hitEntry = (exec || []).find((f) => f?.result?.ok);
          const hit = hitEntry?.result;
          const hitFrameId = Number.isInteger(hitEntry?.frameId) ? hitEntry.frameId : 0;
          if (hit) {
            emitMascotEvent(targetTabId, {
              event: hit.verified !== false ? "action:verified" : "action:failed",
              action: "checkbox",
              frameId: hitFrameId,
              rect: hit.rect || null,
              verified: hit.verified !== false,
              label: hit.verified !== false ? `${hit.label}: ${hit.checked ? "on" : "off"}` : `Could not toggle ${hit.label}`
            });
            sendResponse({ ok: true, ...hit });
          } else {
            emitMascotEvent(targetTabId, { event: "action:failed", action: "checkbox", verified: false, label: exec?.[0]?.result?.error || "Checkbox not found" });
            sendResponse({ ok: false, error: exec?.[0]?.result?.error || "Checkbox not found" });
          }
        } catch (err) {
          sendResponse({ ok: false, error: err?.message || String(err) });
        }
      })();
      return true;
    }
    if (msg.action === "aiClosePopup") {
      (async () => {
        try {
          const targetTabId = await resolveHttpTabId(msg.tabId || null);
          if (!targetTabId) {
            sendResponse({ ok: false, error: "No target tab available" });
            return;
          }
          const exec = await chrome.scripting.executeScript({
            target: { tabId: targetTabId, allFrames: true },
            world: "ISOLATED",
            func: () => {
              const sels = [
                '[role="dialog"] button[aria-label*="close" i]',
                '[role="dialog"] button[title*="close" i]',
                '[aria-modal="true"] button[aria-label*="close" i]',
                ".modal button.close, .modal .btn-close, .modal-close",
                '[data-dismiss="modal"], [data-bs-dismiss="modal"]',
                'button[aria-label="Close" i], button[title="Close" i]'
              ];
              for (const s of sels) {
                const btns = Array.from(document.querySelectorAll(s)).filter((b) => {
                  const r = b.getBoundingClientRect();
                  return r.width > 0 && r.height > 0;
                });
                if (btns.length) {
                  const btn = btns[btns.length - 1];
                  btn.click();
                  return { ok: true, method: "clicked close button" };
                }
              }
              const dialogs = Array.from(document.querySelectorAll('[role="dialog"], [aria-modal="true"], .modal.show, .modal.open')).filter((d) => {
                const r = d.getBoundingClientRect();
                return r.width > 0 && r.height > 0;
              });
              if (dialogs.length) {
                document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", keyCode: 27, bubbles: true }));
                return { ok: true, method: "dispatched Escape" };
              }
              return { ok: false, error: "No open popup/modal detected" };
            }
          });
          const hit = (exec || []).map((f) => f?.result).find((r) => r?.ok);
          if (!hit) {
            await chrome.scripting.executeScript({
              target: { tabId: targetTabId },
              world: "ISOLATED",
              func: () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", keyCode: 27, bubbles: true }))
            });
            sendResponse({ ok: true, method: "Escape key sent" });
            return;
          }
          sendResponse({ ok: true, method: hit.method });
        } catch (err) {
          sendResponse({ ok: false, error: err?.message || String(err) });
        }
      })();
      return true;
    }
    if (msg.action === "aiReloadTab") {
      (async () => {
        try {
          let targetTabId = await resolveHttpTabId(msg.tabId || null);
          if (!targetTabId) {
            sendResponse({ ok: false, error: "No target tab available" });
            return;
          }
          await chrome.tabs.reload(targetTabId);
          await new Promise((resolve) => {
            let done = false;
            const finish = () => {
              if (done) return;
              done = true;
              chrome.tabs.onUpdated.removeListener(onUpd);
              resolve();
            };
            const onUpd = (id, info) => {
              if (id === targetTabId && info.status === "complete") finish();
            };
            chrome.tabs.onUpdated.addListener(onUpd);
            setTimeout(finish, 8e3);
          });
          const tab = await chrome.tabs.get(targetTabId).catch(() => null);
          sendResponse({ ok: true, tabId: targetTabId, url: tab?.url || "", title: tab?.title || "" });
        } catch (err) {
          sendResponse({ ok: false, error: err?.message || String(err) });
        }
      })();
      return true;
    }
    if (msg.action === "aiGoBack") {
      (async () => {
        try {
          let targetTabId = await resolveHttpTabId(msg.tabId || null);
          if (!targetTabId) {
            sendResponse({ ok: false, error: "No target tab available" });
            return;
          }
          await chrome.tabs.goBack(targetTabId);
          await new Promise((r) => setTimeout(r, 900));
          const exec = await chrome.scripting.executeScript({
            target: { tabId: targetTabId },
            world: "ISOLATED",
            func: () => ({
              title: document.title || "",
              url: location.href,
              visibleText: (document.body?.innerText || "").trim().slice(0, 1200)
            })
          });
          sendResponse({ ok: true, tabId: targetTabId, result: exec?.[0]?.result || null });
        } catch (err) {
          sendResponse({ ok: false, error: err?.message || String(err) });
        }
      })();
      return true;
    }
    if (msg.action === "aiGetActionMap") {
      (async () => {
        try {
          let targetTabId = await resolveHttpTabId(msg.tabId || null);
          if (!targetTabId) {
            sendResponse({ ok: false, error: "No target tab available" });
            return;
          }
          const exec = await chrome.scripting.executeScript({
            target: { tabId: targetTabId, allFrames: true },
            world: "ISOLATED",
            func: () => {
              const buildSel = (el) => {
                if (el.id) return "#" + CSS.escape(el.id);
                const parts = [];
                let cur = el;
                while (cur && cur.nodeType === 1 && cur !== document.body && parts.length < 5) {
                  let s = cur.tagName.toLowerCase();
                  if (cur.id) {
                    parts.unshift("#" + CSS.escape(cur.id));
                    break;
                  }
                  const sibs = cur.parentElement ? Array.from(cur.parentElement.children).filter((c) => c.tagName === cur.tagName) : [];
                  if (sibs.length > 1) s += `:nth-of-type(${sibs.indexOf(cur) + 1})`;
                  parts.unshift(s);
                  cur = cur.parentElement;
                }
                return parts.join(" > ");
              };
              const destructiveRe = /\b(delete|remove|logout|log\s*out|sign\s*out|pay|checkout|purchase|unsubscribe|revoke|destroy)\b/i;
              const rawEls = Array.from(document.querySelectorAll('button, input[type="submit"], input[type="button"], [role="button"], input[type="file"], a[href], [role="link"]')).filter((el) => {
                const r = el.getBoundingClientRect();
                return el.tagName === "INPUT" && el.type === "file" || r.width > 0 && r.height > 0;
              });
              const rawSet = new Set(rawEls);
              const maxArea = Math.max(1, window.innerWidth * window.innerHeight * 0.45);
              for (const el of Array.from(document.querySelectorAll("div, label")).slice(0, 300)) {
                if (rawSet.has(el)) continue;
                const r = el.getBoundingClientRect();
                if (r.width <= 0 || r.height <= 0 || r.width * r.height > maxArea) continue;
                if (getComputedStyle(el).cursor === "pointer" && /upload|select.*file|drop.*file|choose/i.test(el.textContent || "")) {
                  rawSet.add(el);
                  rawEls.push(el);
                }
              }
              rawEls.sort((a, b) => {
                const score = (el) => el.tagName === "A" || el.getAttribute("role") === "link" ? 1 : 0;
                return score(a) - score(b);
              });
              const items = rawEls.slice(0, 40).map((el, i) => {
                const text = (el.textContent || el.value || el.getAttribute("aria-label") || el.getAttribute("title") || "").trim().replace(/\s+/g, " ").slice(0, 60);
                const href = el.href || el.getAttribute("href") || "";
                return {
                  idx: i + 1,
                  tag: el.tagName.toLowerCase(),
                  text: text || href.slice(0, 40),
                  href,
                  selector: buildSel(el),
                  frameId: 0,
                  isDestructive: destructiveRe.test(text) || destructiveRe.test(href)
                };
              });
              return { url: location.href, title: document.title, items, summary: (document.body?.innerText || "").trim().slice(0, 900) };
            }
          });
          sendResponse({ ok: true, tabId: targetTabId, result: mergeActionMapFrames(exec, 50) });
        } catch (err) {
          sendResponse({ ok: false, error: err?.message || String(err) });
        }
      })();
      return true;
    }
    if (msg.action === "analyzePage" && msg.tabId) {
      (async () => {
        try {
          const targetTabId = await resolveHttpTabId(msg.tabId);
          if (!targetTabId) {
            sendResponse({ ok: false, error: "No http(s) tab available" });
            return;
          }
          const res = await chrome.scripting.executeScript({
            target: { tabId: targetTabId },
            world: "MAIN",
            func: (kind) => {
              const abs = (u) => {
                try {
                  return new URL(u, location.href).href;
                } catch (_) {
                  return u;
                }
              };
              if (kind === "links") {
                return [...document.querySelectorAll("a[href]")].slice(0, 2e3).map((a) => ({ text: (a.textContent || "").trim().slice(0, 120), href: abs(a.getAttribute("href")), rel: a.rel || "", target: a.target || "" }));
              }
              if (kind === "images") {
                return [...document.images].slice(0, 1e3).map((i) => ({ src: i.currentSrc || abs(i.getAttribute("src") || ""), alt: i.alt || "", w: i.naturalWidth, h: i.naturalHeight, lazy: i.loading || "" }));
              }
              if (kind === "forms") {
                return [...document.forms].slice(0, 200).map((f) => ({ name: f.name || f.id || "", action: abs(f.getAttribute("action") || ""), method: (f.method || "get").toUpperCase(), fields: [...f.elements].slice(0, 100).map((e) => ({ name: e.name || e.id || "", type: e.type || e.tagName.toLowerCase(), required: !!e.required })) }));
              }
              if (kind === "tables") {
                return [...document.querySelectorAll("table")].slice(0, 50).map((t) => [...t.rows].slice(0, 500).map((r) => [...r.cells].map((c) => (c.textContent || "").trim().slice(0, 200))));
              }
              if (kind === "meta") {
                const m = {};
                document.querySelectorAll("meta[name],meta[property]").forEach((x) => {
                  m[x.getAttribute("name") || x.getAttribute("property")] = x.getAttribute("content") || "";
                });
                return { title: document.title, url: location.href, lang: document.documentElement.lang || "", charset: document.characterSet, meta: m, canonical: document.querySelector("link[rel=canonical]")?.href || "" };
              }
              if (kind === "text") return (document.body?.innerText || "").slice(0, 2e5);
              if (kind === "headings") return [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].slice(0, 500).map((h) => ({ level: Number(h.tagName[1]), text: (h.textContent || "").trim().slice(0, 160), id: h.id || "" }));
              if (kind === "scripts") return [...document.scripts].map((s) => ({ src: s.src ? abs(s.src) : "(inline)", type: s.type || "text/javascript", async: s.async, defer: s.defer, module: s.type === "module", inlineSize: s.src ? 0 : (s.textContent || "").length }));
              if (kind === "storage") {
                const read = (st) => {
                  const o = {};
                  try {
                    for (let i = 0; i < st.length; i++) {
                      const k = st.key(i);
                      o[k] = String(st.getItem(k)).slice(0, 2e3);
                    }
                  } catch (_) {
                  }
                  return o;
                };
                return { localStorage: read(localStorage), sessionStorage: read(sessionStorage) };
              }
              if (kind === "a11y") {
                const sel = (el) => {
                  if (el.id) return "#" + el.id;
                  const p = [];
                  let n = el;
                  while (n && n.nodeType === 1 && p.length < 4) {
                    let s = n.tagName.toLowerCase();
                    if (n.className && typeof n.className === "string") s += "." + n.className.trim().split(/\s+/).slice(0, 2).join(".");
                    p.unshift(s);
                    n = n.parentElement;
                  }
                  return p.join(" > ");
                };
                const issues = [];
                [...document.images].filter((i) => !i.alt && !i.getAttribute("role")).slice(0, 50).forEach((i) => issues.push({ rule: "img-alt", severity: "high", msg: "Image without alt text", selector: sel(i), detail: i.currentSrc || i.src }));
                [...document.querySelectorAll("input:not([type=hidden]):not([type=submit]):not([type=button]),select,textarea")].filter((e) => !e.labels?.length && !e.getAttribute("aria-label") && !e.getAttribute("aria-labelledby") && !e.getAttribute("title") && !e.placeholder).slice(0, 50).forEach((e) => issues.push({ rule: "form-label", severity: "high", msg: "Form control without a label", selector: sel(e), detail: e.name || e.type }));
                [...document.querySelectorAll("button,[role=button],a[href]")].filter((e) => !(e.innerText || "").trim() && !e.getAttribute("aria-label") && !e.getAttribute("title") && !e.querySelector("img[alt]")).slice(0, 50).forEach((e) => issues.push({ rule: "control-name", severity: "high", msg: "Button/link without an accessible name", selector: sel(e), detail: e.tagName.toLowerCase() }));
                let last = 0;
                [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].forEach((h) => {
                  const lvl = Number(h.tagName[1]);
                  if (last && lvl > last + 1) issues.push({ rule: "heading-order", severity: "medium", msg: `Heading level skips from h${last} to h${lvl}`, selector: sel(h), detail: (h.textContent || "").trim().slice(0, 60) });
                  last = lvl;
                });
                if (!document.querySelector("h1")) issues.push({ rule: "h1-missing", severity: "medium", msg: "Page has no <h1>", selector: "html", detail: "" });
                if (document.querySelectorAll("h1").length > 1) issues.push({ rule: "h1-multiple", severity: "low", msg: `Page has ${document.querySelectorAll("h1").length} <h1> elements`, selector: "h1", detail: "" });
                if (!document.documentElement.lang) issues.push({ rule: "html-lang", severity: "medium", msg: "<html> has no lang attribute", selector: "html", detail: "" });
                if (!document.title) issues.push({ rule: "title", severity: "medium", msg: "Document has no <title>", selector: "head", detail: "" });
                if (!document.querySelector("meta[name=viewport]")) issues.push({ rule: "viewport", severity: "low", msg: "No viewport meta tag (mobile scaling)", selector: "head", detail: "" });
                [...document.querySelectorAll("iframe:not([title])")].slice(0, 20).forEach((f) => issues.push({ rule: "iframe-title", severity: "low", msg: "iframe without title", selector: sel(f), detail: f.src || "" }));
                [...document.querySelectorAll("[tabindex]")].filter((e) => Number(e.getAttribute("tabindex")) > 0).slice(0, 20).forEach((e) => issues.push({ rule: "tabindex", severity: "low", msg: "Positive tabindex disrupts focus order", selector: sel(e), detail: "tabindex=" + e.getAttribute("tabindex") }));
                [...document.querySelectorAll('a[href^="http"]')].filter((a) => /^(click here|here|read more|more|link)$/i.test((a.textContent || "").trim())).slice(0, 20).forEach((a) => issues.push({ rule: "link-text", severity: "low", msg: "Non-descriptive link text", selector: sel(a), detail: (a.textContent || "").trim() }));
                const landmarks = ["main", "nav", "header", "footer", "[role=main]", "[role=navigation]"].filter((s) => document.querySelector(s));
                if (!landmarks.length) issues.push({ rule: "landmarks", severity: "low", msg: "No landmark regions (main/nav/header/footer)", selector: "body", detail: "" });
                return { issues, checked: { images: document.images.length, controls: document.querySelectorAll("input,select,textarea").length, buttons: document.querySelectorAll("button,[role=button]").length, links: document.links.length, headings: document.querySelectorAll("h1,h2,h3,h4,h5,h6").length, landmarks } };
              }
              if (kind === "summary") {
                const tags = {};
                document.querySelectorAll("*").forEach((el) => {
                  const t = el.tagName.toLowerCase();
                  tags[t] = (tags[t] || 0) + 1;
                });
                const headings = [...document.querySelectorAll("h1,h2,h3")].slice(0, 200).map((h) => ({ level: h.tagName, text: (h.textContent || "").trim().slice(0, 120) }));
                const scripts = [...document.scripts].map((s) => s.src ? abs(s.src) : "(inline)");
                const styles = [...document.querySelectorAll("link[rel=stylesheet]")].map((l) => l.href);
                const imgsNoAlt = [...document.images].filter((i) => !i.alt).length;
                const inputsNoLabel = [...document.querySelectorAll("input:not([type=hidden]),select,textarea")].filter((e) => !e.labels?.length && !e.getAttribute("aria-label") && !e.getAttribute("aria-labelledby")).length;
                return { title: document.title, url: location.href, totalNodes: document.getElementsByTagName("*").length, tags, headings, scripts, styles, imgsNoAlt, inputsNoLabel, forms: document.forms.length, links: document.links.length, iframes: document.querySelectorAll("iframe").length, readyState: document.readyState };
              }
              if (kind === "perf") {
                const nav = performance.getEntriesByType("navigation")[0];
                const res2 = performance.getEntriesByType("resource").map((r) => ({ name: r.name, type: r.initiatorType, dur: Math.round(r.duration), size: r.transferSize || 0, start: Math.round(r.startTime) }));
                const paints = {};
                performance.getEntriesByType("paint").forEach((p) => {
                  paints[p.name] = Math.round(p.startTime);
                });
                const longTasks = (performance.getEntriesByType("longtask") || []).length;
                const mem = performance.memory ? { usedJSHeap: performance.memory.usedJSHeapSize, totalJSHeap: performance.memory.totalJSHeapSize, limit: performance.memory.jsHeapSizeLimit } : null;
                return {
                  nav: nav ? { dns: Math.round(nav.domainLookupEnd - nav.domainLookupStart), tcp: Math.round(nav.connectEnd - nav.connectStart), tls: nav.secureConnectionStart ? Math.round(nav.connectEnd - nav.secureConnectionStart) : 0, ttfb: Math.round(nav.responseStart - nav.requestStart), download: Math.round(nav.responseEnd - nav.responseStart), domInteractive: Math.round(nav.domInteractive), domComplete: Math.round(nav.domComplete), load: Math.round(nav.loadEventEnd), transferSize: nav.transferSize || 0, protocol: nav.nextHopProtocol || "" } : null,
                  paints,
                  longTasks,
                  mem,
                  resources: res2.slice(0, 1500)
                };
              }
              return null;
            },
            args: [msg.kind || "summary"]
          });
          sendResponse({ ok: true, result: res[0]?.result ?? null });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "listTabs") {
      (async () => {
        try {
          const tabs = await chrome.tabs.query({});
          sendResponse({ ok: true, tabs: tabs.filter((t) => t.url && /^https?:/i.test(t.url)).map((t) => ({ id: t.id, title: t.title || "", url: t.url, active: t.active, windowId: t.windowId, captured: (tabRequestsMap.get(t.id) || []).length })) });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "pauseCapture") {
      capturePaused = true;
      chrome.storage.session.set({ capturePaused: true }).catch(() => {
      });
      sendResponse({ ok: true });
      return;
    }
    if (msg.action === "resumeCapture") {
      capturePaused = false;
      chrome.storage.session.set({ capturePaused: false }).catch(() => {
      });
      sendResponse({ ok: true });
      return;
    }
    if (msg.action === "blockUrl") {
      blockedUrls.add(normUrl(msg.url));
      chrome.storage.session.set({ blockedUrls: [...blockedUrls] }).catch(() => {
      });
      sendResponse({ ok: true, blockedUrls: [...blockedUrls] });
      return;
    }
    if (msg.action === "unblockUrl") {
      blockedUrls.delete(normUrl(msg.url));
      chrome.storage.session.set({ blockedUrls: [...blockedUrls] }).catch(() => {
      });
      sendResponse({ ok: true, blockedUrls: [...blockedUrls] });
      return;
    }
    if (msg.action === "aiCompletion") {
      if (_aiCallInFlight) {
        sendResponse({ ok: false, error: "AI request already in progress, please wait." });
        return true;
      }
      (async () => {
        _aiCallInFlight = true;
        try {
          let apiKey = msg.apiKey;
          let provider = msg.provider || "gemini";
          let model = msg.model;
          let endpointUrl = msg.endpointUrl || "";
          if (provider !== "ollama" && provider !== "custom" && (!apiKey || !apiKey.trim()) || (provider === "copilot" || provider === "custom") && !endpointUrl) {
            const cfg = await new Promise((r) => chrome.storage.local.get("app_ai_config_v3", (d) => r(d.app_ai_config_v3 || null)));
            if (cfg) {
              provider = provider || cfg.activeProvider || "gemini";
              apiKey = apiKey || cfg.keys?.[provider] || "";
              model = model || cfg.models?.[provider];
              endpointUrl = endpointUrl || cfg.endpoints?.[provider] || "";
            }
          }
          const result = await callAiCompletion({
            provider,
            apiKey,
            model,
            endpointUrl,
            messages: msg.messages,
            temperature: msg.temperature,
            webSearch: Boolean(msg.webSearch),
            clientContext: msg.clientContext || null,
            jsonMode: Boolean(msg.jsonMode),
            responseSchema: msg.responseSchema || null
          });
          sendResponse({ ok: true, result });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        } finally {
          _aiCallInFlight = false;
        }
      })();
      return true;
    }
    if (msg.action === "aiTranscribe") {
      (async () => {
        try {
          const cfg = await new Promise((r) => chrome.storage.local.get("app_ai_config_v3", (d) => r(d?.app_ai_config_v3 || null)));
          const sttCfg = cfg?.stt || {};
          let provider = String(msg.provider || sttCfg.provider || "groq").toLowerCase();
          let apiKey = String(msg.apiKey || sttCfg.apiKey || cfg?.keys?.[provider] || "").trim();
          let model = String(msg.model || sttCfg.model || "").trim();
          const endpointUrl = String(msg.endpointUrl || sttCfg.endpointUrl || cfg?.endpoints?.[provider] || "").trim();
          const language = String(msg.language || sttCfg.lang || "").trim();
          if (!apiKey && !sttCfg.apiKey && provider !== "custom") {
            const order = [String(cfg?.activeProvider || "").toLowerCase(), "groq", "openai", "gemini"];
            const fallback = order.find((p) => (p === "groq" || p === "openai" || p === "gemini") && String(cfg?.keys?.[p] || "").trim());
            if (fallback) {
              provider = fallback;
              apiKey = String(cfg.keys[fallback]).trim();
              model = "";
            }
          }
          const result = await callAiTranscribe({
            provider,
            apiKey,
            model,
            endpointUrl,
            audioBase64: msg.audioBase64 || "",
            mimeType: msg.mimeType || "audio/webm",
            language
          });
          sendResponse({ ok: true, result });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "agenticWebSearch") {
      (async () => {
        try {
          const results = await performAgenticWebSearch(msg.query || "", msg.clientContext || null);
          sendResponse({ ok: true, results });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "fetchWebPage") {
      (async () => {
        try {
          const pageData = await fetchWebPageContent(msg.url || "");
          sendResponse({ ok: true, pageData });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "executeDataTool") {
      (async () => {
        try {
          const result = await runZeroKeyDataTool(msg.tool, msg.query, msg.params, msg.clientContext || null);
          sendResponse({ ok: true, result });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "aiGenerateImage") {
      (async () => {
        try {
          let apiKey = msg.apiKey;
          let provider = msg.provider || "gemini";
          let prompt = msg.prompt;
          if (!apiKey || !apiKey.trim()) {
            const cfg = await new Promise((r) => chrome.storage.local.get("app_ai_config_v3", (d) => r(d.app_ai_config_v3 || null)));
            if (cfg) {
              provider = provider || cfg.activeProvider || "gemini";
              apiKey = cfg.keys?.[provider] || "";
            }
          }
          const result = await callAiImageGeneration({
            provider,
            apiKey,
            prompt,
            size: msg.size
          });
          sendResponse({ ok: true, result });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "executeInTab" && msg.tabId) {
      (async () => {
        try {
          const res = await chrome.scripting.executeScript({
            target: { tabId: msg.tabId },
            world: "MAIN",
            func: (fetchArgs) => {
              const [url, opts] = fetchArgs;
              const t0 = performance.now();
              return fetch(url, opts).then(async (r) => {
                const elapsed = Math.round(performance.now() - t0);
                const text = await r.text();
                const rh = {};
                r.headers.forEach((v, k) => {
                  rh[k] = v;
                });
                return { ok: true, status: r.status, statusText: r.statusText, elapsed, text, headers: rh };
              }).catch((e) => ({ ok: false, error: String(e) }));
            },
            args: [msg.fetchArgs]
          });
          sendResponse({ ok: true, result: res[0]?.result });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "getTabStorage") {
      (async () => {
        try {
          const tid = await resolveTargetTabId(msg.tabId);
          if (!tid) throw new Error("No active http(s) browser tab found.");
          const tab = await chrome.tabs.get(tid).catch(() => null);
          const res = await chrome.scripting.executeScript({
            target: { tabId: tid },
            world: "MAIN",
            func: () => {
              const ls = {};
              const ss = {};
              try {
                for (let i = 0; i < localStorage.length; i++) {
                  const k = localStorage.key(i);
                  ls[k] = localStorage.getItem(k);
                }
              } catch (_) {
              }
              try {
                for (let i = 0; i < sessionStorage.length; i++) {
                  const k = sessionStorage.key(i);
                  ss[k] = sessionStorage.getItem(k);
                }
              } catch (_) {
              }
              return { localStorage: ls, sessionStorage: ss };
            }
          });
          let cookies = [];
          if (tab?.url && chrome.cookies?.getAll) {
            try {
              cookies = await chrome.cookies.getAll({ url: tab.url });
            } catch (_) {
            }
          }
          const base = res?.[0]?.result || { localStorage: {}, sessionStorage: {} };
          sendResponse({ ok: true, tabId: tid, data: { ...base, cookies } });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "setTabStorage" && msg.tabId) {
      (async () => {
        try {
          await chrome.scripting.executeScript({
            target: { tabId: msg.tabId },
            world: "MAIN",
            func: (type, key, val) => {
              if (type === "session") sessionStorage.setItem(key, val);
              else localStorage.setItem(key, val);
            },
            args: [String(msg.storageType || "local"), String(msg.key || ""), String(msg.value ?? "")]
          });
          sendResponse({ ok: true });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "removeTabStorage" && msg.tabId) {
      (async () => {
        try {
          await chrome.scripting.executeScript({
            target: { tabId: msg.tabId },
            world: "MAIN",
            func: (type, key) => {
              if (type === "session") sessionStorage.removeItem(key);
              else localStorage.removeItem(key);
            },
            args: [String(msg.storageType || "local"), String(msg.key || "")]
          });
          sendResponse({ ok: true });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "clearTabStorage" && msg.tabId) {
      (async () => {
        try {
          await chrome.scripting.executeScript({
            target: { tabId: msg.tabId },
            world: "MAIN",
            func: (type) => {
              if (type === "session") sessionStorage.clear();
              else localStorage.clear();
            },
            args: [String(msg.storageType || "local")]
          });
          sendResponse({ ok: true });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    const getHeaderRules = () => new Promise((resolve) => chrome.storage.local.get("headerRules", (d) => resolve(d.headerRules || [])));
    const setHeaderRules = (headerRules) => new Promise((resolve) => chrome.storage.local.set({ headerRules }, resolve));
    if (msg.action === "getHeaderRules") {
      getHeaderRules().then((headerRules) => sendResponse({ headerRules }));
      return true;
    }
    if (msg.action === "addHeaderRule") {
      (async () => {
        const rules = await getHeaderRules();
        const rule = { ...msg.rule, id: Date.now(), enabled: true };
        rules.push(rule);
        await setHeaderRules(rules);
        sendResponse({ ok: true, headerRules: rules });
      })();
      return true;
    }
    if (msg.action === "removeHeaderRule") {
      (async () => {
        const rules = (await getHeaderRules()).filter((r) => r.id !== msg.id);
        await setHeaderRules(rules);
        sendResponse({ ok: true, headerRules: rules });
      })();
      return true;
    }
    if (msg.action === "toggleHeaderRule") {
      (async () => {
        const rules = (await getHeaderRules()).map((r) => r.id === msg.id ? { ...r, enabled: !r.enabled } : r);
        await setHeaderRules(rules);
        sendResponse({ ok: true, headerRules: rules });
      })();
      return true;
    }
    if (msg.action === "getMocks") {
      getMocks().then((mocks) => sendResponse({ mocks }));
      return true;
    }
    if (msg.action === "addMock") {
      (async () => {
        const mocks = await getMocks();
        const mock = { ...msg.mock, id: Date.now(), enabled: true };
        mocks.push(mock);
        await setMocks(mocks);
        if (msg.tabId) await pushMocksToTab(msg.tabId, mocks);
        sendResponse({ ok: true, mocks });
      })();
      return true;
    }
    if (msg.action === "removeMock") {
      (async () => {
        const mocks = (await getMocks()).filter((m) => m.id !== msg.id);
        await setMocks(mocks);
        if (msg.tabId) await pushMocksToTab(msg.tabId, mocks);
        sendResponse({ ok: true, mocks });
      })();
      return true;
    }
    if (msg.action === "toggleMock") {
      (async () => {
        const mocks = (await getMocks()).map((m) => m.id === msg.id ? { ...m, enabled: !m.enabled } : m);
        await setMocks(mocks);
        if (msg.tabId) await pushMocksToTab(msg.tabId, mocks);
        sendResponse({ ok: true, mocks });
      })();
      return true;
    }
    const resolveTargetTabId = async (preferredId) => {
      if (preferredId) {
        const existing = await chrome.tabs.get(preferredId).catch(() => null);
        if (existing?.url && /^https?:/i.test(existing.url)) return existing.id;
      }
      const active = await chrome.tabs.query({ active: true });
      const activeHttp = active.find((t) => t.url && /^https?:/i.test(t.url));
      if (activeHttp?.id) return activeHttp.id;
      const all = await chrome.tabs.query({});
      const anyHttp = all.find((t) => t.url && /^https?:/i.test(t.url));
      return anyHttp?.id || null;
    };
    if (msg.action === "execConsoleCode") {
      (async () => {
        try {
          const tid = await resolveTargetTabId(msg.tabId);
          if (!tid) throw new Error("No active http(s) browser tab found.");
          const res = await chrome.scripting.executeScript({
            target: { tabId: tid },
            world: "MAIN",
            func: pageExecConsole,
            args: [String(msg.code || ""), msg.lastApi ?? null]
          });
          sendResponse(res?.[0]?.result || { ok: false, error: "No result from tab." });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "mascotRelay") {
      (async () => {
        try {
          const targetTabId = await resolveHttpTabId(msg.tabId || null);
          if (targetTabId) {
            await mascotFlagReady;
            if (mascotLiveEnabled || msg.command === "stop" || msg.command === "cancelSpeech" || msg.command === "setPausedForInput") {
              chrome.tabs.sendMessage(targetTabId, { ...msg, action: "tdmMascotEvent" }).catch(() => {
              });
            }
          }
          sendResponse({ ok: true });
        } catch (_) {
          sendResponse({ ok: false });
        }
      })();
      return true;
    }
    if (msg.action === "switchTab") {
      (async () => {
        try {
          const tid = msg.tabId || await resolveTargetTabId(null);
          if (!tid) throw new Error("No tab specified.");
          const tab = await chrome.tabs.update(tid, { active: true });
          if (tab?.windowId != null) await chrome.windows.update(tab.windowId, { focused: true }).catch(() => {
          });
          emitMascotEvent(tid, { event: "action:started", action: "switchTab", label: "Switched tab!", decorative: true, speak: false });
          sendResponse({ ok: true, tab });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "closeTab") {
      (async () => {
        try {
          const tid = msg.tabId || await resolveTargetTabId(null);
          if (!tid) throw new Error("No tab specified.");
          await chrome.tabs.remove(tid);
          sendResponse({ ok: true });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "operatorQueryElements") {
      (async () => {
        try {
          const tid = await resolveTargetTabId(msg.tabId);
          if (!tid) throw new Error("No active http(s) browser tab found.");
          const res = await chrome.scripting.executeScript({
            target: { tabId: tid },
            world: "MAIN",
            func: pageQueryElements,
            args: [String(msg.kind || "inputs")]
          });
          sendResponse({ ok: true, tabId: tid, data: res?.[0]?.result || { kind: msg.kind, items: [] } });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "operatorElementAction") {
      (async () => {
        try {
          const tid = await resolveTargetTabId(msg.tabId);
          if (!tid) throw new Error("No active http(s) browser tab found.");
          const res = await chrome.scripting.executeScript({
            target: { tabId: tid },
            world: "MAIN",
            func: pageElementAction,
            args: [String(msg.op || ""), String(msg.selector || ""), msg.value ?? null]
          });
          const actRes = res?.[0]?.result || { ok: false, error: "No action result." };
          const opName = String(msg.op || "");
          if (actRes?.ok) {
            const isFillOp = opName === "fill" || opName === "select";
            const isHighlight = opName === "highlight";
            const isVerified = isFillOp ? actRes.verified !== false : true;
            const actType = actRes.isDropdown ? "select" : actRes.isCheckbox ? "checkbox" : opName || "click";
            emitMascotEvent(tid, {
              event: isHighlight ? "action:target-found" : isVerified ? "action:verified" : "action:failed",
              action: actType,
              frameId: Number.isInteger(actRes.frameDepth) ? actRes.frameDepth : 0,
              rect: actRes.rect || null,
              verified: isVerified,
              label: isHighlight ? "Found it!" : isVerified ? "" : "Action unverified"
            });
          } else {
            emitMascotEvent(tid, {
              event: "action:failed",
              action: opName || "click",
              verified: false,
              label: actRes?.error || "Action failed"
            });
          }
          sendResponse(actRes);
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "operatorFindTextElements") {
      (async () => {
        try {
          const tid = await resolveTargetTabId(msg.tabId);
          if (!tid) throw new Error("No active http(s) browser tab found.");
          const res = await chrome.scripting.executeScript({
            target: { tabId: tid },
            world: "MAIN",
            func: pageFindTextElements,
            args: [String(msg.query || "")]
          });
          sendResponse(res?.[0]?.result || { ok: false, error: "No search result.", items: [] });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err), items: [] });
        }
      })();
      return true;
    }
    if (msg.action === "operatorInspectElement") {
      (async () => {
        try {
          const tid = await resolveTargetTabId(msg.tabId);
          if (!tid) throw new Error("No active http(s) browser tab found.");
          const res = await chrome.scripting.executeScript({
            target: { tabId: tid },
            world: "MAIN",
            func: pageInspectElementDetail,
            args: [String(msg.query || "")]
          });
          sendResponse(res?.[0]?.result || { ok: false, error: "No inspection result." });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "operatorExtractWebData") {
      (async () => {
        try {
          const tid = await resolveTargetTabId(msg.tabId);
          if (!tid) throw new Error("No active http(s) browser tab found.");
          const res = await chrome.scripting.executeScript({
            target: { tabId: tid },
            world: "MAIN",
            func: pageExtractWebData
          });
          sendResponse(res?.[0]?.result || { ok: false, error: "No web data result." });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "injectChatbot") {
      (async () => {
        try {
          const tid = await dockChatbotToTab(msg.tabId, { focusTab: true });
          sendResponse({ ok: true, tabId: tid });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "undockChatbot") {
      (async () => {
        try {
          if (msg.tabId) {
            dockedTabs.delete(msg.tabId);
            await persistDockedTabs();
          }
          sendResponse({ ok: true });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "openChatPopout") {
      (async () => {
        try {
          const url = chrome.runtime.getURL(`chatbot.html?standalone=1&tabId=${msg.tabId || ""}`);
          const win = await chrome.windows.create({
            url,
            type: "popup",
            width: Math.max(360, Math.min(1e3, Number(msg.width) || 500)),
            height: Math.max(480, Math.min(1e3, Number(msg.height) || 760)),
            focused: true
          });
          sendResponse({ ok: true, windowId: win?.id });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "autoFillForm") {
      (async () => {
        try {
          const tid = await resolveTargetTabId(msg.tabId);
          if (!tid) throw new Error("No active http(s) browser tab found.");
          const res = await chrome.scripting.executeScript({
            target: { tabId: tid },
            world: "MAIN",
            func: pageAutoFillForms
          });
          const autoRes = res?.[0]?.result || { ok: false, error: "Auto-fill failed." };
          if (autoRes?.ok && autoRes.count > 0) {
            emitMascotEvent(tid, {
              event: "action:verified",
              action: "fill",
              rect: autoRes.rect || null,
              verified: true,
              label: `Filled ${autoRes.count} fields!`
            });
          }
          sendResponse(autoRes);
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "openMainInspector") {
      (async () => {
        try {
          const qs = new URLSearchParams();
          if (msg.tabId) qs.set("tabId", String(msg.tabId));
          if (msg.reqId) qs.set("reqId", String(msg.reqId));
          if (msg.module) qs.set("module", String(msg.module));
          const url = chrome.runtime.getURL(`popup.html?${qs.toString()}`);
          await openStandaloneWindow(url);
          sendResponse({ ok: true });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
      })();
      return true;
    }
    if (msg.action === "reloadExtension") {
      sendResponse({ ok: true });
      setTimeout(() => {
        try {
          chrome.runtime.reload();
        } catch (_) {
        }
      }, 120);
      return true;
    }
  });
  var dockedTabs = /* @__PURE__ */ new Set();
  var persistDockedTabs = async () => {
    try {
      if (chrome.storage?.session) {
        await chrome.storage.session.set({ tdmDockedTabs: [...dockedTabs] });
      }
    } catch (_) {
    }
  };
  var restoreDockedTabs = (async () => {
    try {
      if (chrome.storage?.session) {
        const r = await chrome.storage.session.get("tdmDockedTabs");
        if (Array.isArray(r?.tdmDockedTabs)) {
          for (const id of r.tdmDockedTabs) dockedTabs.add(id);
        }
      }
    } catch (_) {
    }
  })();
  async function dockChatbotToTab(preferredTabId, opts = {}) {
    await restoreDockedTabs;
    let tid = preferredTabId || null;
    let tabInfo = tid ? await chrome.tabs.get(tid).catch(() => null) : null;
    if (!tabInfo) {
      const active = await chrome.tabs.query({ active: true });
      const activeHttp = active.find((t) => t.url && /^https?:/i.test(t.url));
      if (activeHttp?.id) {
        tid = activeHttp.id;
        tabInfo = activeHttp;
      } else {
        const all = await chrome.tabs.query({});
        const anyHttp = all.find((t) => t.url && /^https?:/i.test(t.url)) || null;
        tid = anyHttp?.id || null;
        tabInfo = anyHttp;
      }
    }
    if (!tid || !tabInfo) throw new Error("No active http(s) browser tab found to dock onto.");
    if (!tabInfo?.url || !/^https?:/i.test(tabInfo.url)) {
      throw new Error(`Cannot dock to restricted URL (${tabInfo?.url || "unknown"}). Switch to an http/https tab.`);
    }
    await chrome.scripting.executeScript({
      target: { tabId: tid },
      func: (tabIdVal) => {
        window.__tdmInjectedChatbot = true;
        window.__tdmInjectedTabId = tabIdVal;
      },
      args: [tid]
    });
    await chrome.scripting.executeScript({
      target: { tabId: tid },
      files: ["tdm-lib.js", "ai-operator.js", "chatbot-widget.js"]
    });
    dockedTabs.add(tid);
    await persistDockedTabs();
    if (opts.focusTab) {
      const tab = await chrome.tabs.update(tid, { active: true }).catch(() => null);
      if (tab?.windowId != null) await chrome.windows.update(tab.windowId, { focused: true }).catch(() => {
      });
    }
    return tid;
  }
  chrome.commands?.onCommand?.addListener((command) => {
    if (command === "toggle-staragent-dock") {
      dockChatbotToTab(null, { focusTab: true }).catch(() => {
      });
    }
  });
  var _notifyTabsChanged = () => {
    try {
      chrome.runtime.sendMessage({ action: "tdmTabsUpdated" }).catch(() => {
      });
    } catch (_) {
    }
  };
  chrome.tabs?.onCreated?.addListener(_notifyTabsChanged);
  chrome.tabs?.onRemoved?.addListener((tabId) => {
    if (dockedTabs.delete(tabId)) persistDockedTabs();
    _notifyTabsChanged();
  });
  chrome.tabs?.onActivated?.addListener((info) => {
    _notifyTabsChanged();
    if (info?.tabId != null) emitMascotEvent(info.tabId, { event: "action:started", action: "tab", label: "Here I am!", decorative: true, speak: false });
  });
  chrome.tabs?.onUpdated?.addListener((tabId, info) => {
    if (info.status === "complete" || info.title) _notifyTabsChanged();
    if (info.status === "complete") {
      emitMascotEvent(tabId, { event: "action:started", action: "navigate", label: "Page ready!", decorative: true, speak: false });
      restoreDockedTabs.then(() => {
        if (dockedTabs.has(tabId)) {
          dockChatbotToTab(tabId, { focusTab: false }).catch(() => {
            dockedTabs.delete(tabId);
            persistDockedTabs();
          });
        }
      });
    }
  });
  var recordingTabs = /* @__PURE__ */ new Map();
  var playRuns = /* @__PURE__ */ new Map();
  var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function sendStepMessage(tabId, message, deadline, navigatedSince = null) {
    let lastErr = "";
    let injected = false;
    while (true) {
      try {
        const mark = navigatedSince ? navigatedSince() : null;
        const r = await chrome.tabs.sendMessage(tabId, message);
        if (r !== void 0) return r;
        if (navigatedSince) {
          await sleep(300);
          let loading = false;
          try {
            loading = (await chrome.tabs.get(tabId)).status === "loading";
          } catch (_) {
          }
          if (navigatedSince() !== mark || loading) return { ok: true, navigating: true, note: "page navigated during the step" };
        }
        lastErr = "No frame handled the step" + (message.payload?.step?.frameUrl ? " (frame not found: " + message.payload.step.frameUrl + ")" : "");
      } catch (err) {
        lastErr = String(err?.message || err);
        if (/message (port|channel) closed/i.test(lastErr) && message.action === "playStep") return { ok: true, navigating: true, note: "page navigated during the step" };
        if (/Receiving end does not exist|Could not establish connection/i.test(lastErr) && !injected) {
          injected = true;
          try {
            await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ["content.js"] });
          } catch (e) {
            lastErr = "Page is not reachable: " + String(e?.message || e);
            if (/chrome:\/\/|Cannot access|extensions gallery|not permitted/i.test(lastErr)) throw new Error(lastErr);
          }
        }
      }
      if (Date.now() >= deadline) throw new Error(lastErr || "Tab not reachable");
      await sleep(250);
    }
  }
  function waitForNavigation(tabId, { startTimeout = 1500, loadTimeout = 25e3, expectStart = false } = {}) {
    return new Promise((resolve) => {
      let started = expectStart;
      let done = false;
      let timer = null;
      const finish = (res) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(onUpd);
        resolve(res);
      };
      const onUpd = (id, info) => {
        if (id !== tabId) return;
        if (info.status === "loading" || info.url) {
          if (!started) {
            started = true;
            clearTimeout(timer);
            timer = setTimeout(() => finish({ navigated: true, loaded: false, timedOut: true }), loadTimeout);
          }
        }
        if (info.status === "complete" && started) finish({ navigated: true, loaded: true });
      };
      chrome.tabs.onUpdated.addListener(onUpd);
      timer = setTimeout(() => finish(started ? { navigated: true, loaded: false, timedOut: true } : { navigated: false }), started ? loadTimeout : startTimeout);
      if (started) chrome.tabs.get(tabId).then((t) => {
        if (t.status === "complete") setTimeout(() => chrome.tabs.get(tabId).then((t2) => {
          if (t2.status === "complete") finish({ navigated: true, loaded: true });
        }).catch(() => finish({ navigated: false })), 300);
      }).catch(() => finish({ navigated: false }));
    });
  }
  var samePath = (a, b) => {
    try {
      const x = new URL(a);
      const y = new URL(b);
      return x.origin === y.origin && x.pathname.replace(/\/$/, "") === y.pathname.replace(/\/$/, "");
    } catch (_) {
      return a === b;
    }
  };
  async function captureTabImage(tabId) {
    try {
      const tab = await chrome.tabs.get(tabId);
      if (!tab.active) {
        await chrome.tabs.update(tabId, { active: true });
        await sleep(250);
      }
      return await chrome.tabs.captureVisibleTab(tab.windowId, { format: "jpeg", quality: 60 });
    } catch (_) {
      return null;
    }
  }
  async function playRecording(tabId, allSteps, options = {}) {
    if (playRuns.has(tabId)) return { ok: false, error: "A playback is already running on this tab" };
    const run = { cancelled: false };
    playRuns.set(tabId, run);
    const steps = allSteps.filter((s) => s && s.enabled !== false);
    const opts = { timeoutMs: Math.max(500, Number(options.timeoutMs) || 8e3), typing: options.typing || "natural", highlight: options.highlight !== false, vars: options.vars || {} };
    const results = [];
    let loading = false;
    let navSeq = 0;
    const trackLoad = (id, info) => {
      if (id !== tabId) return;
      if (info.status === "loading") {
        loading = true;
        navSeq++;
      }
      if (info.status === "complete") loading = false;
    };
    chrome.tabs.onUpdated.addListener(trackLoad);
    const progress = (payload) => {
      try {
        chrome.runtime.sendMessage({ action: "tdmPlayProgress", tabId, ...payload }).catch(() => {
        });
      } catch (_) {
      }
    };
    const t00 = Date.now();
    try {
      for (let i = 0; i < steps.length; i++) {
        if (run.cancelled) {
          results.push({ ok: false, cancelled: true, error: "Stopped by user", step: steps[i], idx: steps[i].idx ?? i, ms: 0 });
          break;
        }
        const step = steps[i];
        const idx = step.idx ?? i;
        progress({ status: "running", idx, i, total: steps.length });
        const t0 = Date.now();
        let res;
        try {
          if (loading) await waitForNavigation(tabId, { expectStart: true, loadTimeout: 25e3 });
          if (step.type === "navigate") {
            const tab = await chrome.tabs.get(tabId);
            if (step.implicit && tab.url && samePath(tab.url, step.url)) res = { ok: true, note: "already on " + step.url, ms: Date.now() - t0, url: tab.url };
            else if (step.implicit) {
              const nav = await waitForNavigation(tabId, { startTimeout: 1200 });
              const t2 = await chrome.tabs.get(tabId);
              if (nav.navigated && t2.url && samePath(t2.url, step.url)) res = { ok: true, note: "arrived", ms: Date.now() - t0, url: t2.url };
              else {
                await chrome.tabs.update(tabId, { url: step.url });
                const n2 = await waitForNavigation(tabId, { expectStart: true });
                res = { ok: n2.loaded !== false, error: n2.loaded === false ? "Page did not finish loading in time" : void 0, forced: true, ms: Date.now() - t0, url: step.url };
              }
            } else {
              await chrome.tabs.update(tabId, { url: step.url });
              const nav = await waitForNavigation(tabId, { expectStart: true });
              res = { ok: nav.loaded !== false, error: nav.loaded === false ? "Page did not finish loading in time" : void 0, ms: Date.now() - t0, url: step.url };
            }
            await sleep(150);
          } else if (step.type === "wait") {
            await sleep(Math.min(6e4, Number(step.delayMs) || 1e3));
            res = { ok: true, ms: Date.now() - t0 };
          } else if (step.type === "screenshot") {
            const dataUrl = await captureTabImage(tabId);
            res = dataUrl ? { ok: true, screenshot: dataUrl, ms: Date.now() - t0 } : { ok: false, error: "Screenshot failed (tab must be visible)", ms: Date.now() - t0 };
          } else {
            const deadline = Date.now() + opts.timeoutMs + 25e3;
            res = await sendStepMessage(tabId, { action: "playStep", payload: { step, opts } }, deadline, () => navSeq);
            if (!res) res = { ok: false, error: "No response from page", ms: Date.now() - t0 };
            if (res.ok && res.navigating) {
              const nav = await waitForNavigation(tabId, { startTimeout: 2500 });
              res.navigated = nav.navigated;
              res.ms = Date.now() - t0;
              if (nav.navigated && nav.loaded === false) {
                res.ok = false;
                res.error = "Navigation after this step did not finish loading in time";
              }
            }
          }
        } catch (err) {
          res = { ok: false, error: String(err?.message || err), ms: Date.now() - t0 };
        }
        const r = { ...res, step, idx, i, ms: res.ms ?? Date.now() - t0 };
        if (!r.ok && options.screenshotOnFail && !r.cancelled) r.screenshot = await captureTabImage(tabId);
        results.push(r);
        progress({ status: "step", idx, i, total: steps.length, result: { ...r, step: void 0 } });
        if (options.stopOnFailure !== false && !r.ok) break;
        await sleep(Math.min(1e4, Number(step.delayMs) || 0) || 150);
      }
    } finally {
      chrome.tabs.onUpdated.removeListener(trackLoad);
      playRuns.delete(tabId);
    }
    const summary = { ok: true, results, passed: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length, total: steps.length, cancelled: run.cancelled, totalMs: Date.now() - t00 };
    progress({ status: "done", summary: { ...summary, results: void 0 } });
    return summary;
  }
  chrome.tabs.onRemoved.addListener((tabId) => {
    recordingTabs.delete(tabId);
    const run = playRuns.get(tabId);
    if (run) run.cancelled = true;
    tabRequestsMap.delete(tabId);
    tabSeq.delete(tabId);
    dirtyIds.delete(tabId);
    if (pendingSaves.has(tabId)) {
      clearTimeout(pendingSaves.get(tabId));
      pendingSaves.delete(tabId);
    }
    idbClearTab(tabId).catch(() => {
    });
    try {
      chrome.storage.local.get("tdm_auto_tab_ctx_v1", (d) => {
        const map = d?.tdm_auto_tab_ctx_v1;
        if (map && map[String(tabId)]) {
          delete map[String(tabId)];
          chrome.storage.local.set({ tdm_auto_tab_ctx_v1: map }).catch(() => {
          });
        }
      });
    } catch (_) {
    }
  });
  chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== "tdm-ai-stream") return;
    const controller = new AbortController();
    let closed = false;
    port.onDisconnect.addListener(() => {
      closed = true;
      controller.abort();
    });
    port.onMessage.addListener(async (msg) => {
      if (!msg || msg.action !== "start") return;
      const safePost = (m) => {
        if (!closed) {
          try {
            port.postMessage(m);
          } catch (_) {
            closed = true;
          }
        }
      };
      try {
        let { provider = "gemini", apiKey, model, endpointUrl = "" } = msg;
        if (provider !== "ollama" && provider !== "custom" && (!apiKey || !apiKey.trim()) || (provider === "copilot" || provider === "custom") && !endpointUrl) {
          const cfg = await new Promise((r) => chrome.storage.local.get("app_ai_config_v3", (d) => r(d.app_ai_config_v3 || null)));
          if (cfg) {
            apiKey = apiKey || cfg.keys?.[provider] || "";
            model = model || cfg.models?.[provider];
            endpointUrl = endpointUrl || cfg.endpoints?.[provider] || "";
          }
        }
        const result = await streamAiCompletion({ provider, apiKey, model, endpointUrl, messages: msg.messages, temperature: msg.temperature }, (text) => safePost({ type: "delta", text }), controller.signal);
        safePost({ type: "done", usage: result.usage });
      } catch (err) {
        safePost({ type: "error", error: String(err?.message || err) });
      }
    });
  });
  chrome.windows.onRemoved.addListener((winId) => {
    if (winId === _standaloneWinId) _standaloneWinId = null;
  });
})();
