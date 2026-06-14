import fs from 'fs';
import path from 'path';
import { ProxyAgent, setGlobalDispatcher } from 'undici';

const scriptDir = path.dirname(decodeURIComponent(new URL(import.meta.url).pathname));
const projectRoot = path.resolve(scriptDir, '..');
const envFile = path.join(projectRoot, '.env.local');

if (fs.existsSync(envFile)) {
  const lines = fs.readFileSync(envFile, 'utf-8').split(/\r?\n/);
  for (const line of lines) {
    if (!line || line.trim().startsWith('#')) continue;
    const idx = line.indexOf('=');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

const pickEnv = (...keys) => {
  for (const key of keys) {
    const value = process.env[key];
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }
  return undefined;
};

const configureProxy = () => {
  const proxyUrl = pickEnv('OPENROUTER_PROXY_URL', 'HTTPS_PROXY', 'https_proxy', 'ALL_PROXY', 'all_proxy', 'HTTP_PROXY', 'http_proxy');
  if (!proxyUrl) return;
  try {
    const dispatcher = new ProxyAgent(proxyUrl);
    setGlobalDispatcher(dispatcher);
    let safeProxy = proxyUrl;
    try {
      const parsed = new URL(proxyUrl);
      if (parsed.username || parsed.password) {
        parsed.username = '';
        parsed.password = '';
        safeProxy = `${parsed.protocol}//${parsed.host}`;
      }
    } catch {}
    console.log('ℹ️ Using proxy for OpenRouter connectivity:', safeProxy);
  } catch (error) {
    console.warn('⚠️ Failed to configure proxy agent:', error instanceof Error ? error.message : error);
  }
};

configureProxy();

const apiKey = process.env.OPENROUTER_API_KEY;
const model = process.env.OPENROUTER_MODEL || 'openai/gpt-oss-120b';
const baseUrl = (pickEnv('OPENROUTER_BASE_URL') || 'https://openrouter.ai/api/v1').replace(/\/+$/, '');
const endpoint = `${baseUrl}/chat/completions`;
const isOpenRouterEndpoint = new URL(baseUrl).hostname.endsWith('openrouter.ai');
const reasoningEffort = pickEnv('OPENROUTER_REASONING_EFFORT');

if (!apiKey) {
  console.error('❌ OPENROUTER_API_KEY not set.');
  process.exit(1);
}

const headers = {
  'Authorization': `Bearer ${apiKey}`,
  'Content-Type': 'application/json',
  'Accept': 'application/json',
  'X-Title': 'Preoperative MDT System CLI',
  'X-Referer': process.env.OPENROUTER_REFERER || 'https://mdt.local/ci'
};

const providerOrder = [process.env.OPENROUTER_PRIMARY_PROVIDER || 'baseten/fp4', process.env.OPENROUTER_SECONDARY_PROVIDER || 'groq']
  .filter((value, index, arr) => value && arr.indexOf(value) === index);

const secondaryFirstProviderOrder = [process.env.OPENROUTER_SECONDARY_PROVIDER || 'groq', process.env.OPENROUTER_PRIMARY_PROVIDER || 'baseten/fp4']
  .filter((value, index, arr) => value && arr.indexOf(value) === index);

const buildProviderExtra = (order) => (isOpenRouterEndpoint && order.length ? { provider: { order, allow_fallbacks: true } } : {});

const buildPayload = (targetModel, preferSecondary = false) => ({
  model: targetModel,
  messages: [
    { role: 'system', content: 'You are a system health check agent. Return the final reply in JSON field "markdown".' },
    { role: 'user', content: 'Reply with the single word "pong".' }
  ],
  max_tokens: 32,
  temperature: 0.0,
  response_format: {
    type: 'json_schema',
    json_schema: {
      name: 'health_check',
      schema: {
        type: 'object',
        properties: {
          markdown: { type: 'string' }
        },
        required: ['markdown'],
        additionalProperties: false
      }
    }
  },
  include_reasoning: false,
  tool_choice: 'none',
  ...(reasoningEffort ? { reasoning_effort: reasoningEffort } : {}),
  ...buildProviderExtra(preferSecondary ? secondaryFirstProviderOrder : providerOrder)
});

const runCheck = async (targetModel, preferSecondary = false) => {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(buildPayload(targetModel, preferSecondary)),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`OpenRouter responded with ${response.status}: ${errText}`);
  }

  return response.json();
};

const fallbackModel = process.env.OPENROUTER_FALLBACK_MODEL || 'openai/gpt-oss-120b';

try {
  let usedModel = model;
  let data = await runCheck(model);
  const raw = data.choices?.[0]?.message?.content?.trim();
  const extractFromReasoning = (reasoning, details) => {
    const summaryDetail = Array.isArray(details) ? details.find((d) => typeof d?.summary === 'string') : null;
    const source = typeof reasoning === 'string' ? reasoning : summaryDetail?.summary;
    if (!source) return null;
    const match = source.match(/"([^"\n]+)"/g);
    if (match && match.length) {
      return match[match.length - 1].replace(/"/g, '').trim();
    }
    return source.trim().split(/\n+/).pop();
  };

  let content = raw;
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.markdown === 'string') {
        content = parsed.markdown;
      }
    } catch {}
  }
  if (!content) {
    content = extractFromReasoning(data.choices?.[0]?.message?.reasoning, data.choices?.[0]?.message?.reasoning_details);
  }

  if (!content && fallbackModel && fallbackModel !== model) {
    console.warn('Primary model returned no content, trying fallback model:', fallbackModel);
    data = await runCheck(fallbackModel, true);
    const rawFallback = data.choices?.[0]?.message?.content?.trim();
    let fallbackContent = rawFallback;
    if (rawFallback) {
      try {
        const parsed = JSON.parse(rawFallback);
        if (parsed && typeof parsed.markdown === 'string') {
          fallbackContent = parsed.markdown;
        }
      } catch {}
    }
    if (!fallbackContent) {
      fallbackContent = extractFromReasoning(data.choices?.[0]?.message?.reasoning, data.choices?.[0]?.message?.reasoning_details);
    }
    content = fallbackContent;
    usedModel = fallbackModel;
  }

  if (!content) {
    console.error('❌ OpenRouter response missing content. Raw payload:', JSON.stringify(data));
    process.exit(1);
  }

  console.log('✅ OpenRouter reachable. Model:', usedModel, 'Reply:', content.trim());
} catch (error) {
  console.error('❌ Failed to contact OpenRouter:', error);
  process.exit(1);
}
