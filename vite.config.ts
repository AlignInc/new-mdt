import path from 'path';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    return {
      define: {
        'process.env.API_KEY': JSON.stringify(env.OPENROUTER_API_KEY || env.GEMINI_API_KEY),
        'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY),
        'process.env.OPENROUTER_API_KEY': JSON.stringify(env.OPENROUTER_API_KEY),
        'process.env.OPENROUTER_MODEL': JSON.stringify(env.OPENROUTER_MODEL || 'openai/gpt-oss-120b'),
        'process.env.OPENROUTER_FALLBACK_MODEL': JSON.stringify(env.OPENROUTER_FALLBACK_MODEL || 'openai/gpt-oss-120b'),
        'process.env.OPENROUTER_BASE_URL': JSON.stringify(env.OPENROUTER_BASE_URL || env.VITE_OPENROUTER_BASE_URL),
        'process.env.VITE_OPENROUTER_BASE_URL': JSON.stringify(env.VITE_OPENROUTER_BASE_URL || env.OPENROUTER_BASE_URL),
        'process.env.OPENROUTER_REASONING_EFFORT': JSON.stringify(env.OPENROUTER_REASONING_EFFORT),
        'process.env.OPENROUTER_PRIMARY_PROVIDER': JSON.stringify(env.OPENROUTER_PRIMARY_PROVIDER || 'baseten/fp4'),
        'process.env.OPENROUTER_SECONDARY_PROVIDER': JSON.stringify(env.OPENROUTER_SECONDARY_PROVIDER || 'groq'),
        'process.env.OPENROUTER_APP_TITLE': JSON.stringify(env.OPENROUTER_APP_TITLE),
        'process.env.OPENROUTER_REFERER': JSON.stringify(env.OPENROUTER_REFERER),
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
