/* ── AI Provider Model Definitions ── */
export const PROVIDER_MODELS = {
  gemini: [
    { id: 'gemini-hydrogen', name: 'Gemini Hydrogen (Latest)' },
    { id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash (Recommended - Active)' },
    { id: 'gemini-3.8-pro', name: 'Gemini 3.8 Pro (Deep Reasoning)' },
    { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash' },
    { id: 'gemini-2.5-pro', name: 'Gemini 2.5 Pro' },
    { id: 'gemini-2.0-flash', name: 'Gemini 2.0 Flash' },
    { id: 'gemini-1.5-flash', name: 'Gemini 1.5 Flash (Legacy)' },
  ],
  groq: [
    { id: 'qwen/qwen3.8-27b', name: 'Qwen 3.8 27B (Recommended - Active)' },
    { id: 'llama-3.1-8b-instant', name: 'Llama 3.1 8B Instant (Ultra Fast)' },
    { id: 'llama-3.1-70b-versatile', name: 'Llama 3.1 70B Versatile' },
    { id: 'meta-llama/llama-prompt-guard-2-86m', name: 'Llama Prompt Guard 2 86M' },
    { id: 'meta-llama/llama-prompt-guard-2-22m', name: 'Llama Prompt Guard 2 22M' },
    { id: 'deepseek-r1-distill-llama-70b', name: 'DeepSeek R1 Distill 70B' },
    { id: 'mixtral-8x7b-32768', name: 'Mixtral 8x7B' },
    { id: 'gemma2-9b-it', name: 'Gemma 2 9B IT' },
  ],
  openai: [
    { id: 'gpt-4o-mini', name: 'GPT-4o Mini (Recommended)' },
    { id: 'gpt-4o', name: 'GPT-4o (Omni)' },
    { id: 'gpt-4-turbo', name: 'GPT-4 Turbo' },
  ],
  copilot: [
    { id: 'gpt-4o', name: 'Copilot GPT-4o (Recommended)' },
    { id: 'gpt-4o-mini', name: 'Copilot GPT-4o Mini (Fast)' },
    { id: 'o3-mini', name: 'Copilot o3-mini (Reasoning)' },
    { id: 'Phi-4', name: 'Microsoft Phi-4' },
  ],
  ollama: [
    { id: 'llama3.2', name: 'Llama 3.2 (Localhost)' },
    { id: 'deepseek-r1:8b', name: 'DeepSeek R1 8B (Localhost)' },
    { id: 'qwen2.5-coder', name: 'Qwen 2.5 Coder (Localhost)' },
    { id: 'mistral', name: 'Mistral (Localhost)' },
  ],
  custom: [
    { id: 'custom-model', name: 'Custom Endpoint Model' },
  ],
};

export const DEFAULT_COPILOT_ENDPOINT = 'https://models.inference.ai.azure.com/chat/completions';

/**
 * Resolve endpoint URL, auth headers, and model for a Custom OpenAI-compatible AI endpoint.
 * @param {string} apiKey
 * @param {string} [model]
 * @param {string} [endpointUrl]
 */
export function resolveCustomEndpointRequestConfig(apiKey, model = '', endpointUrl = '') {
  let cleanUrl = String(endpointUrl || '').trim();
  if (cleanUrl && /\/v1\/?$/i.test(cleanUrl)) {
    cleanUrl = cleanUrl.replace(/\/+$/, '') + '/chat/completions';
  }
  const key = String(apiKey || '').trim();
  const isAzureOpenAi = /\.openai\.azure\.com/i.test(cleanUrl) || /api-version=/i.test(cleanUrl);
  /** @type {Record<string, string>} */
  const headers = { 'Content-Type': 'application/json' };
  if (key) {
    if (isAzureOpenAi) headers['api-key'] = key;
    else headers['Authorization'] = `Bearer ${key}`;
  }
  return {
    endpoint: cleanUrl,
    headers,
    model: String(model || '').trim() || 'gpt-4o-mini',
    isAzureOpenAi,
  };
}

/**
 * Resolve endpoint URL, auth headers, and model for Microsoft Copilot (GitHub Models or Azure OpenAI).
 * @param {string} apiKey
 * @param {string} [model]
 * @param {string} [endpointUrl]
 */
export function resolveCopilotRequestConfig(apiKey, model = 'gpt-4o', endpointUrl = '') {
  const cleanUrl = String(endpointUrl || '').trim() || DEFAULT_COPILOT_ENDPOINT;
  const key = String(apiKey || '').trim();
  const isAzureOpenAi = /\.openai\.azure\.com/i.test(cleanUrl) || /api-version=/i.test(cleanUrl);
  /** @type {Record<string, string>} */
  const headers = { 'Content-Type': 'application/json' };
  if (key) {
    if (isAzureOpenAi) headers['api-key'] = key;
    else headers['Authorization'] = `Bearer ${key}`;
  }
  return {
    endpoint: cleanUrl,
    headers,
    model: String(model || 'gpt-4o').trim() || 'gpt-4o',
    isAzureOpenAi,
  };
}
