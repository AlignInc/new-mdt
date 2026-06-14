/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_OPENROUTER_API_KEY?: string;
  readonly VITE_OPENROUTER_MODEL?: string;
  readonly VITE_OPENROUTER_BASE_URL?: string;
  readonly VITE_OPENROUTER_FALLBACK_MODEL?: string;
  readonly VITE_OPENROUTER_APP_TITLE?: string;
  readonly VITE_OPENROUTER_REFERER?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

// Node.js环境变量类型
declare namespace NodeJS {
  interface ProcessEnv {
    readonly API_KEY?: string;
    readonly OPENROUTER_API_KEY?: string;
    readonly OPENROUTER_MODEL?: string;
    readonly OPENROUTER_BASE_URL?: string;
    readonly OPENROUTER_FALLBACK_MODEL?: string;
    readonly OPENROUTER_REASONING_EFFORT?: string;
    readonly OPENROUTER_APP_TITLE?: string;
    readonly OPENROUTER_REFERER?: string;
  }
}
