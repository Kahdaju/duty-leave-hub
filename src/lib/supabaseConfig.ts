/**
 * Built-in Supabase connection for this deployment.
 *
 * `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` (see .env.example) take
 * precedence when the app is built with Vite. This file is the fallback for
 * builds that don't inline environment variables, such as Shakespeare's
 * in-browser build.
 *
 * Only the PUBLIC key belongs here (the legacy "anon" JWT, or the newer
 * "publishable" key). It is a public identifier that ships to every browser —
 * it is not a secret, and it is expected to be readable in the built
 * JavaScript. Access is controlled by the row level security policies in
 * `supabase/schema.sql`. Never put a secret / `service_role` key in this file.
 *
 * Note: the publishable key for this project (`sb_publishable_…`) was rejected
 * by Supabase's API gateway with "Invalid API key" (checked 29 Dec 2026), so
 * the project's legacy "anon" key is used here instead. If you rotate keys,
 * replace the value below, run `npm run build`, and commit.
 */
export const BUILT_IN_SUPABASE: { url: string; anonKey: string } = {
  url: "https://qtpouvrxxueslmyswffi.supabase.co",
  anonKey:
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InF0cG91dnJ4eHVlc2xteXN3ZmZpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg0NzAzMjIsImV4cCI6MjExNDA0NjMyMn0.kyXpaASbwE2NAN16rANkq9xUSxF_Rw8iROeqCQYB79Q",
};
