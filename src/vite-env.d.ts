/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_AUTH_URL?: string;
  readonly VITE_SUPABASE_AUTH_PUBLISHABLE_KEY?: string;
  readonly VITE_PLATFORM_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
