import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { BUILT_IN_SUPABASE } from "./supabaseConfig";

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

/** Validate and normalise a Supabase project URL. Returns null when invalid. */
function normalizeSupabaseUrl(value: string): string | null {
  const trimmed = value.trim().replace(/\/+$/, "");
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    return url.origin;
  } catch {
    return null;
  }
}

function validateConfig(config: Partial<SupabaseConfig>): SupabaseConfig | null {
  const url = normalizeSupabaseUrl(config.url ?? "");
  const anonKey = (config.anonKey ?? "").trim();
  if (!url || anonKey.length < 20) return null;
  return { url, anonKey };
}

/**
 * The Supabase connection is configured at build time — there is no in-app
 * connection form:
 *
 *   1. `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` environment variables,
 *      when the build inlines them (Vite, or a host that sets them).
 *   2. Otherwise the built-in values in `supabaseConfig.ts`.
 *
 * Only the publishable (anon) key is ever used — never a service_role key.
 * When neither source is valid the app runs in local demo mode.
 */
export function getSupabaseConfig(): SupabaseConfig | null {
  const envUrl = import.meta.env.VITE_SUPABASE_URL;
  const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (envUrl && envKey) {
    const fromEnv = validateConfig({ url: envUrl, anonKey: envKey });
    if (fromEnv) return fromEnv;
  }

  return validateConfig(BUILT_IN_SUPABASE);
}

/** True when the app has credentials for a Supabase project. */
export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

let client: SupabaseClient | null = null;

/**
 * The shared Supabase client, or null when the app is running in local demo
 * mode (no database configured).
 */
export function getSupabase(): SupabaseClient | null {
  if (client) return client;
  const config = getSupabaseConfig();
  if (!config) return null;
  client = createClient(config.url, config.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      storageKey: "dutyhub-auth",
    },
  });
  return client;
}
