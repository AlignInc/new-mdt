import path from 'path';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    return {
      define: {
        'process.env.API_KEY': JSON.stringify(env.OPENROUTER_API_KEY || env.GEMINI_API_KEY),
        'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY),
        'process.env.OPENROUTER_API_KEY': JSON.stringify(env.OPENROUTER_API_KEY),
        'process.env.OPENROUTER_MODEL': JSON.stringify(env.OPENROUTER_MODEL || 'openai/gpt-5'),
        'process.env.OPENROUTER_FALLBACK_MODEL': JSON.stringify(env.OPENROUTER_FALLBACK_MODEL || 'openai/gpt-4.1-mini'),
        'process.env.OPENROUTER_APP_TITLE': JSON.stringify(env.OPENROUTER_APP_TITLE),
        'process.env.OPENROUTER_REFERER': JSON.stringify(env.OPENROUTER_REFERER),
        'process.env.OPENROUTER_PROXY_URL': JSON.stringify(env.OPENROUTER_PROXY_URL || '/.netlify/functions/openrouter-proxy'),
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
