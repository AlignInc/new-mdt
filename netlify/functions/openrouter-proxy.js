const { ProxyAgent } = require('undici');

const ALLOWED_METHODS = ['POST', 'OPTIONS'];
const pickEnv = (...keys) => {
  for (const key of keys) {
    const value = process.env[key];
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }
  return undefined;
};

const baseUrl = (pickEnv('OPENROUTER_BASE_URL') || 'https://openrouter.ai/api/v1').replace(/\/+$/, '');

let proxyAgent = null;
const proxyUrl = pickEnv('OPENROUTER_PROXY_URL', 'HTTPS_PROXY', 'https_proxy', 'ALL_PROXY', 'all_proxy', 'HTTP_PROXY', 'http_proxy');
if (proxyUrl) {
  try {
    proxyAgent = new ProxyAgent(proxyUrl);
  } catch (error) {
    console.warn('Failed to configure proxy for OpenRouter:', error instanceof Error ? error.message : error);
  }
}

exports.handler = async (event) => {
  if (!ALLOWED_METHODS.includes(event.httpMethod || '')) {
    return {
      statusCode: 405,
      headers: corsHeaders(),
      body: 'Method Not Allowed',
    };
  }

  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 204,
      headers: corsHeaders(),
      body: '',
    };
  }

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 500,
      headers: corsHeaders(),
      body: JSON.stringify({ error: 'Missing OPENROUTER_API_KEY on server' }),
    };
  }

  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'X-Title': process.env.OPENROUTER_APP_TITLE || 'Preoperative MDT System',
        'X-Referer': process.env.OPENROUTER_REFERER || (process.env.URL || ''),
      },
      body: event.body,
      dispatcher: proxyAgent || undefined,
    });

    const text = await response.text();

    return {
      statusCode: response.status,
      headers: {
        ...corsHeaders(),
        'Content-Type': 'application/json',
      },
      body: text,
    };
  } catch (error) {
    return {
      statusCode: 500,
      headers: corsHeaders(),
      body: JSON.stringify({ error: error.message || String(error) }),
    };
  }
};

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization',
  };
}
