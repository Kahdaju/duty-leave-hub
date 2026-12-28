import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

const CONFIG_KEY = "dutyhub.supabase-config";

/** Validate and normalise a Supabase project URL. Returns null when invalid. */
export function normalizeSupabaseUrl(value: string): string | null {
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
 * Credentials come from build-time env vars when present, otherwise from the
 * connection form on the Admin page (stored in this browser's localStorage).
 * Only the public "anon" key is ever used — never a service-role key.
 */
export function getSupabaseConfig(): SupabaseConfig | null {
  const envUrl = import.meta.env.VITE_SUPABASE_URL;
  const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (envUrl && envKey) {
    const fromEnv = validateConfig({ url: envUrl, anonKey: envKey });
    if (fromEnv) return fromEnv;
  }

  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    return validateConfig(parsed as Partial<SupabaseConfig>);
  } catch {
    return null;
  }
}

export function saveSupabaseConfig(input: { url: string; anonKey: string }): SupabaseConfig {
  const config = validateConfig(input);
  if (!config) {
    throw new Error("Enter a valid https:// Supabase project URL and the project's anon (public) key.");
  }
  localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  return config;
}

export function clearSupabaseConfig(): void {
  localStorage.removeItem(CONFIG_KEY);
}

/** True when the app has credentials for a Supabase project. */
export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

/** True when Supabase env vars are baked into the build. */
export function hasEnvSupabaseConfig(): boolean {
  return Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY);
}

let client: SupabaseClient | null = null;

/**
 * The shared Supabase client, or null when the app is running in local demo
 * mode (no database configured yet).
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
