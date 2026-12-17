import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const authUrl = import.meta.env.VITE_SUPABASE_AUTH_URL;
const authKey = import.meta.env.VITE_SUPABASE_AUTH_PUBLISHABLE_KEY;

export const isAuthConfigured = Boolean(authUrl && authKey && !authKey.startsWith("replace_"));

/**
 * Project 1 owns authentication.
 * Project 2 is intentionally NOT connected directly from the browser.
 * Platform data will be accessed through a server-side API/Worker so its
 * privileged key is never shipped to visitors.
 */
export const authClient: SupabaseClient | null = isAuthConfigured && authUrl && authKey
  ? createClient(authUrl, authKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    })
  : null;

export const platformApiUrl = (import.meta.env.VITE_PLATFORM_API_URL ?? "").replace(/\/$/, "");
