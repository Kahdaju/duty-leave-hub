/**
 * Built-in Supabase connection for this deployment.
 *
 * `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` (see .env.example) take
 * precedence when the app is built with Vite. This file is the fallback for
 * builds that don't inline environment variables, such as Shakespeare's
 * in-browser build.
 *
 * The key below is the project's PUBLISHABLE key (`sb_publishable_…`) — the
 * replacement for the legacy `anon` key, and the one Supabase recommends from
 * its new API keys:
 * https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys
 * It carries exactly the same low privileges as the anon key, so the row level
 * security policies in `supabase/schema.sql` behave the same. `src/lib/supabase.ts`
 * passes it straight to `createClient(...)`, as the migration guide describes.
 *
 * It is a public identifier that ships to every browser — not a secret, and
 * expected to be readable in the built JavaScript. Never put a secret /
 * `service_role` / `sb_secret_…` key in this file. When copying a publishable
 * key, copy it with the dashboard's copy button: it contains a hyphen that is
 * easy to miss when typing it by hand.
 */
export const BUILT_IN_SUPABASE: { url: string; anonKey: string } = {
  url: "https://qtpouvrxxueslmyswffi.supabase.co",
  anonKey: "sb_publishable_YlN-vP8GwM4mEobYZQ3szQ_Zuoeqiot",
};
