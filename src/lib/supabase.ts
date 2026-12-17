import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const defaultAuthUrl = "https://sofmvizqagxbliankdgk.supabase.co";
const defaultAuthPublishableKey = "sb_publishable_iTJ-5NN656eK5U_hBQQLrw_m5ESVgFu";

const authUrl = import.meta.env.VITE_SUPABASE_AUTH_URL ?? defaultAuthUrl;
const authKey = import.meta.env.VITE_SUPABASE_AUTH_PUBLISHABLE_KEY ?? defaultAuthPublishableKey;

export const isAuthConfigured = Boolean(authUrl && authKey && !authKey.startsWith("replace_"));

/**
 * Project 1 owns identity and authentication.
 * Project 2 is accessed only through the Cloudflare Worker.
 * This is a publishable key, intended for browser use with RLS enabled.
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

export const platformApiUrl = (import.meta.env.VITE_PLATFORM_API_URL ?? "http://localhost:8787/api").replace(/\/$/, "");
