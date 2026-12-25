import { performAgenticWebSearch } from './web-search.js';
import { resolveCopilotRequestConfig, resolveCustomEndpointRequestConfig } from '../chatbot/providers.js';

/* ── Multi-Provider AI Helpers ── */
export async function callAiCompletion({ provider = 'gemini', apiKey, model, endpointUrl = '', messages, temperature = 0.7, webSearch = false, clientContext = null, jsonMode = false, responseSchema = null, timeoutMs = 30000, signal = null }) {
  const timeoutCtrl = new AbortController();
  const timeoutId = setTimeout(() => timeoutCtrl.abort(new Error(`AI request timed out after ${timeoutMs}ms`)), Math.max(1000, timeoutMs));
  const combinedSignal = signal
    ? (typeof AbortSignal.any === 'function' ? AbortSignal.any([signal, timeoutCtrl.signal]) : signal)
    : timeoutCtrl.signal;
  try {
  if (provider !== 'ollama' && provider !== 'custom' && (!apiKey || !apiKey.trim())) {
    throw new Error(`API key for ${provider.toUpperCase()} is missing. Please set it in AI Settings.`);
  }
  if (provider === 'custom' && (!endpointUrl || !String(endpointUrl).trim())) {
    throw new Error('Custom AI Endpoint URL is missing. Please set it in AI Settings.');
  }

  const temporalNotice = clientContext?.date
    ? `[SYSTEM NOTICE: CURRENT REAL-TIME TEMPORAL & GEOGRAPHIC CONTEXT]\n` +
      `Today's Date: ${clientContext.date}\n` +
      `Current Time: ${clientContext.time} (${clientContext.timezone || 'UTC'})\n` +
      `Current Year: ${clientContext.year}\n` +
      `Browser Location: ${clientContext.city || 'Local Location'} (Lat: ${clientContext.latitude}, Lon: ${clientContext.longitude})\n` +
      `You are STARAGENT with live real-time internet search and zero-key API tools enabled. Never claim to lack internet access or current knowledge.\n\n`
    : '';

  if (provider === 'gemini') {
    const contents = [];
    let systemInstruction = null;

    for (const msg of messages || []) {
      if (!msg) continue;
      if (msg.role === 'system') {
        let sysText = typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content);
        if (temporalNotice && !sysText.includes('REAL-TIME TEMPORAL')) {
          sysText = temporalNotice + sysText;
        }
        if (sysText.trim()) {
          systemInstruction = { parts: [{ text: sysText }] };
        }
      } else {
        const role = msg.role === 'assistant' ? 'model' : 'user';
        let parts = [];
        if (typeof msg.content === 'string') {
          if (msg.content.trim()) parts = [{ text: msg.content }];
        } else if (Array.isArray(msg.content)) {
          parts = msg.content.map((c) => {
            if (c.type === 'text') return { text: c.text };
            if (c.type === 'image_url') {
              const url = c.image_url?.url || '';
              const match = url.match(/^data:(image\/[a-zA-Z]+);base64,(.+)$/);
              if (match) {
                return { inline_data: { mime_type: match[1], data: match[2] } };
              }
              return { text: `[Image: ${url}]` };
            }
            return { text: String(c) };
          }).filter((p) => p.text || p.inline_data);
        }
        if (!parts.length) continue;

        if (contents.length > 0 && contents[contents.length - 1].role === role) {
          contents[contents.length - 1].parts.push(...parts);
        } else {
          contents.push({ role, parts });
        }
      }
    }

    if (contents.length === 0) {
      let fallbackText = 'Hello';
      if (systemInstruction?.parts?.[0]?.text) {
        fallbackText = systemInstruction.parts[0].text;
      }
      contents.push({ role: 'user', parts: [{ text: fallbackText }] });
    }

    let geminiModel = model || 'gemini-3.8-flash';

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent`;
    const geminiHeaders = { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey.trim() };
    const payload = { contents };
    if (systemInstruction) payload.systemInstruction = systemInstruction;
    payload.generationConfig = { temperature };
    if (responseSchema || jsonMode) {
      payload.generationConfig.responseMimeType = 'application/json';
      if (responseSchema) payload.generationConfig.responseSchema = responseSchema;
    }
    if (webSearch) {
      payload.tools = [{ googleSearch: {} }];
    }

    let res = await fetch(geminiUrl, {
      method: 'POST',
      headers: geminiHeaders,
      body: JSON.stringify(payload),
      signal: combinedSignal,
    });

    if (!res.ok && (payload.tools || payload.generationConfig.responseMimeType)) {
      // Fallback: retry without tools / structured output if rejected by model
      delete payload.tools;
      delete payload.generationConfig.responseMimeType;
      delete payload.generationConfig.responseSchema;
      res = await fetch(geminiUrl, {
        method: 'POST',
        headers: geminiHeaders,
        body: JSON.stringify(payload),
        signal: combinedSignal,
      });
    }

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson?.error?.message || `Gemini API HTTP ${res.status}`);
    }

    const data = await res.json();
    const candidate = data.candidates?.[0];
    const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
    const reply = parts
      .filter((p) => p && !p.thought && typeof p.text === 'string')
      .map((p) => p.text)
      .join('')
      .trim() || parts.map((p) => p?.text || '').join('').trim();
    if (!reply) throw new Error('Empty response from Gemini API');

    const promptTokens = data.usageMetadata?.promptTokenCount || 0;
    const candidatesTokens = data.usageMetadata?.candidatesTokenCount || 0;
    const totalTokens = data.usageMetadata?.totalTokenCount || (promptTokens + candidatesTokens);

    let grounding = null;
    const gm = candidate?.groundingMetadata;
    if (gm) {
      const queries = gm.webSearchQueries || [];
      const sources = (gm.groundingChunks || []).map((c) => ({
        title: c.web?.title || 'Web Source',
        uri: c.web?.uri || '',
      })).filter((s) => s.uri);
      if (queries.length > 0 || sources.length > 0) {
        grounding = { queries, sources };
      }
    }

    return {
      reply,
      usage: {
        total_tokens: totalTokens,
        prompt_tokens: promptTokens,
        completion_tokens: candidatesTokens,
      },
      grounding,
    };
  }

  /* Groq, OpenAI, Microsoft Copilot (GitHub Models / Azure OpenAI), Ollama, or Custom Endpoint */
  const DEFAULT_MODELS = {
    gemini: 'gemini-3.8-flash',
    groq: 'qwen/qwen3.8-27b',
    openai: 'gpt-4o-mini',
    copilot: 'gpt-4o',
    ollama: 'llama3.2',
    custom: 'gpt-4o-mini',
  };
  const copilotCfg = provider === 'copilot' ? resolveCopilotRequestConfig(apiKey, model || DEFAULT_MODELS.copilot, endpointUrl) : null;
  const customCfg = provider === 'custom' ? resolveCustomEndpointRequestConfig(apiKey, model || DEFAULT_MODELS.custom, endpointUrl) : null;
  const endpointCfg = copilotCfg || customCfg;
  const activeModel = endpointCfg ? endpointCfg.model : (model || DEFAULT_MODELS[provider] || 'llama3.2');

  const endpoint = endpointCfg
    ? endpointCfg.endpoint
    : provider === 'groq'
    ? 'https://api.groq.com/openai/v1/chat/completions'
    : provider === 'ollama'
    ? 'http://localhost:11434/v1/chat/completions'
    : 'https://api.openai.com/v1/chat/completions';

  const validMessages = (messages || []).filter(m => m && typeof m.content === 'string' ? m.content.trim().length > 0 : Boolean(m?.content));
  let finalMessages = validMessages.length > 0 ? [...validMessages] : [...messages];
  let grounding = null;

  if (temporalNotice && !finalMessages.some(m => m.role === 'system' && String(m.content).includes('REAL-TIME TEMPORAL'))) {
    finalMessages = [
      { role: 'system', content: temporalNotice },
      ...finalMessages
    ];
  }

  if (webSearch) {
    const lastUser = [...finalMessages].reverse().find(m => m.role === 'user');
    const userQuery = typeof lastUser?.content === 'string' ? lastUser.content : '';
    if (userQuery) {
      const sources = await performAgenticWebSearch(userQuery, clientContext);
      if (sources.length > 0) {
        grounding = { queries: [userQuery], sources };
        const evidenceSnippet = `[AUTONOMOUS WEB SEARCH EVIDENCE]\n` +
          sources.map((s, idx) => `${idx + 1}. [${s.title}] (${s.uri}):\n${s.snippet}`).join('\n\n') +
          `\n\nUse the verified web evidence above to answer accurately and cite sources with markdown links [Title](URL).`;

        finalMessages = [
          ...finalMessages.slice(0, -1),
          { role: 'system', content: evidenceSnippet },
          lastUser,
        ];
      }
    }
  }

  const headers = endpointCfg
    ? endpointCfg.headers
    : (() => {
        const authHeader = apiKey && apiKey.trim()
          ? `Bearer ${apiKey.trim()}`
          : provider === 'ollama'
          ? 'Bearer ollama'
          : '';
        /** @type {Record<string, string>} */
        const h = { 'Content-Type': 'application/json' };
        if (authHeader) h['Authorization'] = authHeader;
        return h;
      })();

  const reqBody = {
    model: activeModel,
    messages: finalMessages,
    temperature,
    max_tokens: 4096,
  };
  if (responseSchema) {
    reqBody.response_format = {
      type: 'json_schema',
      json_schema: { name: 'tdm_operator_plan', schema: responseSchema, strict: false },
    };
  } else if (jsonMode) {
    reqBody.response_format = { type: 'json_object' };
  }

  let res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(reqBody),
    signal: combinedSignal,
  });

  if (!res.ok && reqBody.response_format) {
    // Fallback for Ollama/custom OpenAI-compatible endpoints without response_format support
    delete reqBody.response_format;
    res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(reqBody),
      signal: combinedSignal,
    });
  }

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody?.error?.message || `${provider.toUpperCase()} API error: HTTP ${res.status}`);
  }

  const data = await res.json();
  const choice = data.choices?.[0] || {};
  const msgObj = choice.message || {};
  let reply = msgObj.content || msgObj.reasoning_content || choice.text || choice.delta?.content || '';
  if (typeof reply === 'object') reply = JSON.stringify(reply);

  if (!reply || !String(reply).trim()) throw new Error(`Empty response payload from ${provider.toUpperCase()} API.`);

  return {
    reply: String(reply).trim(),
    usage: data.usage || { total_tokens: 0, prompt_tokens: 0, completion_tokens: 0 },
    grounding,
  };
  } finally {
    clearTimeout(timeoutId);
  }
}

/* ── Multi-Provider Image / Visual Graphic Generation ── */
export async function callAiImageGeneration({ provider = 'gemini', apiKey, prompt, size = '256x256' }) {
  if (!apiKey || !apiKey.trim()) {
    throw new Error(`API key for ${provider.toUpperCase()} is missing. Please set it in AI Settings.`);
  }

  /* 1. Google Gemini Imagen API */
  if (provider === 'gemini') {
    try {
      const imagenUrl = `https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:predict`;
      const payload = {
        instances: [{ prompt }],
        parameters: { sampleCount: 1, aspectRatio: "1:1" }
      };
      const res = await fetch(imagenUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey.trim() },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        const data = await res.json();
        const b64 = data.predictions?.[0]?.bytesBase64Encoded;
        const mime = data.predictions?.[0]?.mimeType || 'image/png';
        if (b64) {
          return { type: 'image', dataUrl: `data:${mime};base64,${b64}`, prompt, provider: 'gemini' };
        }
      }
    } catch (_) {
      /* Fallback to Gemini SVG vector graphic generation */
    }

    /* Fallback: Gemini Flash generates high-fidelity digital vector SVG graphic */
    const completionRes = await callAiCompletion({
      provider: 'gemini',
      apiKey,
      model: 'gemini-3.8-flash',
      messages: [
        { role: 'system', content: 'You are an elite digital SVG designer. Generate a stunning, modern cyberpunk digital vector SVG graphic for the user prompt. Return ONLY valid XML <svg>...</svg> code with width="100%" height="260" viewBox="0 0 500 350". Do not include markdown code blocks, backticks, or text before/after.' },
        { role: 'user', content: `Generate modern digital vector SVG art for: ${prompt}` }
      ]
    });
    let svg = completionRes.reply || '';
    svg = svg.replace(/^```(xml|svg)?/i, '').replace(/```$/i, '').trim();
    return { type: 'svg', svgCode: svg, prompt, provider: 'gemini' };
  }

  /* 2. OpenAI DALL-E Image Generation */
  if (provider === 'openai') {
    const res = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey.trim()}`
      },
      body: JSON.stringify({
        model: 'dall-e-2',
        prompt,
        n: 1,
        size,
        response_format: 'b64_json'
      })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || `OpenAI Image Gen HTTP ${res.status}`);
    }
    const data = await res.json();
    const b64 = data.data?.[0]?.b64_json;
    if (!b64) throw new Error('No image returned from OpenAI');
    return { type: 'image', dataUrl: `data:image/png;base64,${b64}`, prompt, provider: 'openai' };
  }

  /* 3. Groq / Copilot / OpenAI-compatible SVG digital graphic fallback */
  const completionRes = await callAiCompletion({
    provider: provider === 'copilot' ? 'copilot' : 'groq',
    apiKey,
    model: provider === 'copilot' ? 'gpt-4o' : 'qwen/qwen3.8-27b',
    messages: [
      { role: 'system', content: 'You are an elite digital SVG designer. Generate a clean, modern cyber digital vector SVG graphic for the user prompt. Return ONLY valid XML <svg>...</svg> with width="100%" height="260" viewBox="0 0 500 350". Do not include markdown code blocks, backticks, or explanations.' },
      { role: 'user', content: `Generate modern digital vector SVG art for: ${prompt}` }
    ]
  });
  let svg = completionRes.reply || '';
  svg = svg.replace(/^```(xml|svg)?/i, '').replace(/```$/i, '').trim();
  return { type: 'svg', svgCode: svg, prompt, provider };
}


export async function streamAiCompletion({ provider = 'gemini', apiKey, model, endpointUrl = '', messages, temperature = 0.7 }, onDelta, signal) {
  if (provider !== 'ollama' && provider !== 'custom' && (!apiKey || !apiKey.trim())) {
    throw new Error(`API key for ${provider.toUpperCase()} is missing. Please set it in AI Settings.`);
  }
  if (provider === 'custom' && (!endpointUrl || !String(endpointUrl).trim())) {
    throw new Error('Custom AI Endpoint URL is missing. Please set it in AI Settings.');
  }
  const readSse = async (res, handleLine) => {
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let idx;
      while ((idx = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, idx).trim();
        buf = buf.slice(idx + 1);
        if (line) handleLine(line);
      }
    }
    if (buf.trim()) handleLine(buf.trim());
  };

  if (provider === 'gemini') {
    const contents = [];
    let systemInstruction = null;
    for (const m of messages || []) {
      if (!m) continue;
      const text = typeof m.content === 'string' ? m.content : JSON.stringify(m.content);
      if (m.role === 'system') { if (text.trim()) systemInstruction = { parts: [{ text }] }; continue; }
      const role = m.role === 'assistant' ? 'model' : 'user';
      if (!text.trim()) continue;
      if (contents.length && contents[contents.length - 1].role === role) contents[contents.length - 1].parts.push({ text });
      else contents.push({ role, parts: [{ text }] });
    }
    if (!contents.length) contents.push({ role: 'user', parts: [{ text: 'Hello' }] });
    let geminiModel = model || 'gemini-3.8-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:streamGenerateContent?alt=sse`;
    const payload = { contents, generationConfig: { temperature } };
    if (systemInstruction) payload.systemInstruction = systemInstruction;
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey.trim() }, body: JSON.stringify(payload), signal });
    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson?.error?.message || `Gemini API HTTP ${res.status}`);
    }
    let usage = null;
    let streamedChars = 0;
    await readSse(res, (line) => {
      if (!line.startsWith('data:')) return;
      const json = line.slice(5).trim();
      if (!json || json === '[DONE]') return;
      try {
        const d = JSON.parse(json);
        const parts = d.candidates?.[0]?.content?.parts || [];
        const t = parts
          .filter((p) => p && !p.thought && typeof p.text === 'string')
          .map((p) => p.text)
          .join('');
        if (t) {
          streamedChars += t.length;
          onDelta(t);
        }
        if (d.usageMetadata) usage = { total_tokens: d.usageMetadata.totalTokenCount || 0, prompt_tokens: d.usageMetadata.promptTokenCount || 0, completion_tokens: d.usageMetadata.candidatesTokenCount || 0 };
      } catch (_) {}
    });
    if (!streamedChars) throw new Error('Empty streamed response from Gemini API');
    return { usage };
  }

  const DEFAULT_MODELS = { groq: 'qwen/qwen3.8-27b', openai: 'gpt-4o-mini', copilot: 'gpt-4o', ollama: 'llama3.2', custom: 'gpt-4o-mini' };
  const copilotCfg = provider === 'copilot' ? resolveCopilotRequestConfig(apiKey, model || DEFAULT_MODELS.copilot, endpointUrl) : null;
  const customCfg = provider === 'custom' ? resolveCustomEndpointRequestConfig(apiKey, model || DEFAULT_MODELS.custom, endpointUrl) : null;
  const endpointCfg = copilotCfg || customCfg;
  const endpoint = endpointCfg
    ? endpointCfg.endpoint
    : provider === 'groq'
    ? 'https://api.groq.com/openai/v1/chat/completions'
    : provider === 'ollama'
    ? 'http://localhost:11434/v1/chat/completions'
    : 'https://api.openai.com/v1/chat/completions';
  const headers = endpointCfg
    ? endpointCfg.headers
    : (() => {
        /** @type {Record<string, string>} */
        const h = { 'Content-Type': 'application/json' };
        const auth = apiKey && apiKey.trim() ? `Bearer ${apiKey.trim()}` : (provider === 'ollama' ? 'Bearer ollama' : '');
        if (auth) h.Authorization = auth;
        return h;
      })();
  const res = await fetch(endpoint, {
    method: 'POST', headers, signal,
    body: JSON.stringify({ model: endpointCfg ? endpointCfg.model : (model || DEFAULT_MODELS[provider] || 'llama3.2'), messages, temperature, max_tokens: 4096, stream: true, stream_options: (provider === 'ollama' || provider === 'copilot' || provider === 'custom') ? undefined : { include_usage: true } }),
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody?.error?.message || `${provider.toUpperCase()} API error: HTTP ${res.status}`);
  }
  let usage = null;
  let contentChars = 0;
  let reasoningBuf = '';
  await readSse(res, (line) => {
    if (!line.startsWith('data:')) return;
    const json = line.slice(5).trim();
    if (!json || json === '[DONE]') return;
    try {
      const d = JSON.parse(json);
      const delta = d.choices?.[0]?.delta || {};
      const t = delta.content || '';
      if (t) {
        contentChars += t.length;
        onDelta(t);
      } else if (delta.reasoning_content || delta.reasoning) {
        reasoningBuf += delta.reasoning_content || delta.reasoning;
      }
      if (d.usage) usage = d.usage;
    } catch (_) {}
  });
  if (!contentChars && reasoningBuf.trim()) {
    onDelta(reasoningBuf.trim());
    contentChars = reasoningBuf.trim().length;
  }
  if (!contentChars) throw new Error(`Empty streamed response from ${provider.toUpperCase()} API.`);
  return { usage };
}

/* ── Speech-to-Text (STT) API Transcription: Groq Whisper / OpenAI Whisper / Gemini / Custom ── */
export async function callAiTranscribe({
  provider = 'groq',
  apiKey = '',
  model = '',
  endpointUrl = '',
  audioBase64 = '',
  mimeType = 'audio/webm',
  language = '',
}) {
  if (!audioBase64) throw new Error('Missing audio payload for transcription.');
  const prov = String(provider || 'groq').toLowerCase();
  const key = String(apiKey || '').trim();
  if (prov !== 'custom' && !key) {
    throw new Error(`API key for ${prov.toUpperCase()} STT is missing. Set it in Voice / STT Settings or in AI Provider keys.`);
  }

  // Convert base64 string to Blob for multipart / binary APIs
  const binary = atob(audioBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const safeMime = String(mimeType || 'audio/webm').split(';')[0] || 'audio/webm';
  const ext = safeMime.includes('mp4') ? 'm4a' : safeMime.includes('ogg') ? 'ogg' : safeMime.includes('wav') ? 'wav' : 'webm';

  if (prov === 'gemini') {
    const gModel = model || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${gModel}:generateContent`;
    const langHint = language ? ` Language hint: ${language}.` : '';
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{
          role: 'user',
          parts: [
            { text: `Transcribe this speech accurately into plain text only. Output only the spoken words with no quotes or commentary.${langHint}` },
            { inline_data: { mime_type: safeMime, data: audioBase64 } },
          ],
        }],
        generationConfig: { temperature: 0 },
      }),
    });
    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson?.error?.message || `Gemini STT HTTP ${res.status}`);
    }
    const data = await res.json();
    const text = (data.candidates?.[0]?.content?.parts || [])
      .map((p) => (p && typeof p.text === 'string' ? p.text : ''))
      .join('')
      .trim();
    return { text, provider: 'gemini', model: gModel };
  }

  // OpenAI-compatible multipart Whisper endpoint (Groq / OpenAI / Custom)
  let targetUrl = 'https://api.groq.com/openai/v1/audio/transcriptions';
  let activeModel = model || 'whisper-large-v3-turbo';
  if (prov === 'openai') {
    targetUrl = 'https://api.openai.com/v1/audio/transcriptions';
    activeModel = model || 'whisper-1';
  } else if (prov === 'custom') {
    const raw = String(endpointUrl || '').trim().replace(/\/+$/, '');
    if (!raw) throw new Error('Custom STT Endpoint URL is missing. Set it in Voice / STT Settings.');
    targetUrl = /\/audio\/transcriptions$/i.test(raw) ? raw : `${raw}/audio/transcriptions`;
    activeModel = model || 'whisper-1';
  }

  const form = new FormData();
  form.append('file', new Blob([bytes], { type: safeMime }), `voice.${ext}`);
  form.append('model', activeModel);
  if (language) form.append('language', String(language).split('-')[0].toLowerCase());

  /** @type {Record<string, string>} */
  const headers = {};
  if (key) headers['Authorization'] = `Bearer ${key}`;

  const res = await fetch(targetUrl, { method: 'POST', headers, body: form });
  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(errJson?.error?.message || `${prov.toUpperCase()} STT HTTP ${res.status}`);
  }
  const data = await res.json();
  return { text: String(data?.text || '').trim(), provider: prov, model: activeModel };
}
