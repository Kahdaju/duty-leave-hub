# Duty Leave Hub

A small web app for managing leave on duty days, built for a **24-hours-on / 48-hours-off** rotation that starts on **2 January 2027**.

- **Guests** (no account) see the duty schedule, who is on leave, and can submit a leave request from the Schedule page.
- **Admins** sign in with the **Admin sign in** button in the header. Only admins see the **Requests** and **Personnel** pages, where they edit personnel, approve or reject requests (with a note), and delete requests. Admins also get **Rotation settings** from the Admin menu.

Data lives in [Supabase](https://supabase.com). If no Supabase project is configured the app falls back to a browser-local demo mode.

---

## How the rotation works

| | |
|---|---|
| Duty day | 24 hours on shift |
| Off days | 48 hours off |
| Cycle | 72 hours (3 days) |
| Anchor | First duty day: Saturday 2 January 2027 |

Duty days are every third calendar day from the anchor: 2 Jan, 5 Jan, 8 Jan, 11 Jan, …

A leave request is a **date range**. The app works out which duty days fall inside the range and shows them as chips, so a request from 2 Jan to 11 Jan covers 2, 5, 8 and 11 Jan (4 duty days). Ranges with no duty days are rejected by the form, and overlapping approved or pending requests for the same person are flagged while the form is being filled in.

The anchor date and the on/off day counts live in `rotation_settings` and can be changed by an admin from the Admin menu → **Rotation settings** (defaults: 24/48 from 2 Jan 2027).

---

## Pages

| Route | Who sees it | What it does |
|---|---|---|
| `/` — Schedule | Everyone | Duty calendar (duty days shaded, leave badges, pending dots), today / next-duty summary, upcoming duty days, a **Request leave** dialog, and the leave list for the selected duty day. |
| `/requests` — Requests | Admins only | All requests with status filters and search, plus **Approve / Reject / Delete** with a review note. |
| `/personnel` — Personnel | Admins only | The roster with each person's upcoming approved leave and pending count; add, edit, deactivate or delete people. |

Guests who navigate to `/requests` or `/personnel` directly get an "Admins only" card with the sign-in button — no data is shown. The navigation links to those pages only appear after an admin signs in.

### Admin sign-in

The only admin entry point is the **Admin sign in** button in the header:

- Guests: a dialog asking for the admin email and password (Supabase Auth).
- Once signed in: the button becomes an **Admin** menu with *Rotation settings* and *Sign out*.

There is no Admin page — no connection form, no keys, no setup SQL, no demo-data tools anywhere in the UI.

---

## Roles and permissions

| Action | Guest | Admin (signed in) |
|---|---|---|
| View the duty schedule and leave for each duty day | ✅ | ✅ |
| Submit a leave request | ✅ (always saved as `pending`) | ✅ |
| Open the Requests and Personnel pages | ❌ | ✅ |
| Approve / reject / delete requests | ❌ | ✅ |
| Add, edit, deactivate, delete personnel | ❌ | ✅ |
| Change rotation settings | ❌ | ✅ |

The real enforcement is in Supabase, not in the UI: **row level security** in [`supabase/schema.sql`](supabase/schema.sql) lets the publishable key read the roster and requests and submit a request that is always `pending`, while only authenticated (admin) sessions can update or delete anything. Any authenticated user is treated as an admin, so only create admin accounts yourself.

---

## Supabase setup

1. **Create a project** at [supabase.com](https://supabase.com).
2. **Run the schema.** In the Supabase dashboard open **SQL Editor → New query**, paste the contents of [`supabase/schema.sql`](supabase/schema.sql) and press **Run**. It creates:
   - `personnel` — the roster (name, role, active flag)
   - `leave_requests` — date range, reason, status (`pending` / `approved` / `rejected`), admin note, timestamps
   - `rotation_settings` — single row with the anchor date and on/off days, seeded with `2027-01-02`, `1` on, `2` off
   - Row level security policies for all three tables
3. **Create an admin user.** **Authentication → Users → Add user**, enter an email and password. Then in **Authentication → Sign In / Providers** turn off *Allow new users to sign up* so only accounts you create can sign in.
4. **Configure the connection in the build** (see below), rebuild and deploy.

### Where the connection values live

The Supabase URL and the **publishable** key are part of the build — there is nothing to enter in the app:

- **`src/lib/supabaseConfig.ts`** holds this deployment's built-in values — the project URL and its **publishable key** (`sb_publishable_…`, the replacement for the legacy `anon` key; see [Migrating to publishable and secret API keys](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys)). The app is in-browser-built (Shakespeare), which doesn't inline `.env` files, so the built-in file is what makes the deployed site connect automatically for every visitor. `createClient(url, publishableKey)` works with the publishable key unchanged — the same low privileges as the anon key.
- **`VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`** take precedence when the app is built with Vite or a host that sets environment variables (see [`.env.example`](.env.example); `.env` is gitignored).

Only the **publishable (anon) key** belongs in either place. It is a public identifier: it is sent with every browser request and is readable in the built JavaScript. That is expected — it does not grant any privileged access. What protects the data is the row-level security in the schema plus keeping public sign-ups off. **Never** put the `service_role` / `sb_secret_…` key in the app, and never commit it.

---

## Demo mode

If neither source yields a valid URL and key, the app stores everything in `localStorage` under `dutyhub.demo.*` and seeds a sample roster (6 people) and two sample requests. An amber banner says so, and pages load instantly because no network requests are made. In demo mode the **Admin sign in** dialog offers **Enter demo admin mode** so the admin pages can be tried on that device.

---

## If Supabase seems slow

- Every data request has a **10-second timeout**, and failed queries are **not retried automatically**, so the worst case is a single ~10-second wait before an error with the reason and a **Try again** button.
- Nothing polls in the background; data is fetched when a page needs it and again after any change.
- If a page has been waiting more than about 6 seconds, a notice explains what is going on, also with **Try again**.
- **Paused free projects.** Supabase pauses free projects after about a week without activity; the first request then waits while the project wakes up (up to a minute). Press **Try again** a moment later.
- **"Invalid API key"** means the key doesn't match the project URL. Re-copy both from Supabase (Project Settings → Data API for the URL, API keys → *Publishable and secret API keys* for the publishable key) into `src/lib/supabaseConfig.ts` and rebuild. Copy publishable keys with the dashboard's copy button — they contain a hyphen that is easy to miss when typed by hand.

---

## Development

```bash
npm install
npm run dev      # start Vite dev server
npm run test     # type check + lint + tests + production build
npm run build    # production build into dist/
```

### Project structure

```
src/
  lib/
    dates.ts            date-only helpers (UTC-safe YYYY-MM-DD math + formatting)
    rotation.ts         isDutyDate, dutyDatesInRange, nextDutyDates, defaults
    supabaseConfig.ts   built-in Supabase URL + publishable key for this deployment
    supabase.ts         client; env vars first, then the built-in config
    localStore.ts       localStorage demo backend
    api.ts              unified data access (Supabase or demo), 10s request timeout
    types.ts            Personnel, LeaveRequest, ...
  contexts/adminAuth.ts        admin auth context types
  components/
    AdminAuthProvider.tsx      Supabase Auth session (or demo admin flag)
    AppLayout.tsx              header, nav (admin links only for admins), Admin menu
    AdminSignInDialog.tsx      sign-in dialog + AdminSignInButton
    RotationSettingsDialog.tsx admin dialog for the on/off rotation
    RequireAdmin.tsx           route guard for admin-only pages
    DutyCalendar.tsx           month calendar with duty days + leave flags
    LeaveRequestDialog.tsx     leave request form (with duty-day preview)
    RequestStatusBadge.tsx
    PersonnelFormDialog.tsx
    DbErrorAlert.tsx           error banner with Try again
    SlowConnectionNote.tsx     "still waiting for the database" notice + retry
  hooks/
    useAdminAuth.ts
    useDutyData.ts             TanStack Query hooks + mutations (no polling, no retry)
  pages/
    Index.tsx                  schedule (everyone)
    RequestsPage.tsx           requests + admin review (admins)
    PersonnelPage.tsx          roster (admins)
supabase/schema.sql            database schema + RLS policies
```

Built with React 19, Vite, Tailwind CSS 4, shadcn/ui (Radix), TanStack Query, React Router and `@supabase/supabase-js`.

Vibed with [Shakespeare](https://shakespeare.diy).
