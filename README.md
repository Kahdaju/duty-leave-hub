# Duty Leave Hub

A small web app for managing leave on duty days, built for a **24-hours-on / 48-hours-off** rotation that starts on **2 January 2027**.

- **Guests** (no sign-in) can view the roster and schedule, and submit leave requests through a form.
- **Admins** sign in and can edit personnel, approve or reject requests (with a note), delete requests, and adjust the rotation.

Everything is stored in [Supabase](https://supabase.com) when a project is connected. Until then the app runs in **demo mode** and keeps its data in the browser's local storage, so you can try every screen before wiring up the database.

---

## How the rotation works

| | |
|---|---|
| Duty day | 24 hours on shift |
| Off days | 48 hours off |
| Cycle | 72 hours (3 days) |
| Anchor | First duty day: Saturday 2 January 2027 |

Duty days are every third calendar day from the anchor: 2 Jan, 5 Jan, 8 Jan, 11 Jan, …

A leave request is a **date range**. The app works out which duty days fall inside the range and shows them as chips, so a request from 2 Jan to 11 Jan covers 2, 5, 8 and 11 Jan (4 duty days). Ranges with no duty days are rejected by the form. Overlapping approved or pending requests for the same person are flagged while the form is being filled in.

The anchor date and the on/off day counts live in `rotation_settings` and can be changed by an admin on the **Admin** page (the defaults are the 24/48 pattern above).

---

## Pages

| Route | What it does |
|---|---|
| `/` | Duty calendar (duty days shaded, leave badges, pending dots), today/next-duty summary, upcoming duty days, and a **Request leave** button. Pick any day to see who is on leave. |
| `/requests` | All requests with status filters and search. Guests can submit requests; admins get **Approve / Reject / Delete** actions and the review note. |
| `/personnel` | The roster with each person's upcoming approved leave and pending count. Admins can add, edit, deactivate or delete people. |
| `/admin` | Admin sign-in. Until Supabase is connected it also holds the connection form, the setup guide with copyable SQL and demo-data reset (so the first connection can be made). Once connected, **only signed-in admins** see the rotation settings, connection details and setup guide — guests get just the sign-in card (plus a "Reset the connection on this device" escape hatch). |

---

## Roles and permissions

| Action | Guest (anon) | Admin (signed in) |
|---|---|---|
| View schedule, roster and requests | ✅ | ✅ |
| Submit a leave request | ✅ (always saved as `pending`) | ✅ |
| Approve / reject / delete requests | ❌ | ✅ |
| Add, edit, deactivate, delete personnel | ❌ | ✅ |
| Change rotation settings | ❌ | ✅ |

In Supabase these rules are enforced by **row level security** on every table — the anon key alone cannot approve a request, edit a name, or insert a request with any status other than `pending`. Any authenticated user is treated as an admin, so only create admin accounts yourself.

---

## Connecting Supabase (about 5 minutes)

1. **Create a project** at [supabase.com](https://supabase.com).
2. **Run the schema.** In the Supabase dashboard open **SQL Editor → New query**, paste the contents of [`supabase/schema.sql`](supabase/schema.sql) (also shown on the app's Admin page with a Copy button) and press **Run**. It creates:
   - `personnel` — the roster (name, role, active flag)
   - `leave_requests` — date range, reason, status (`pending` / `approved` / `rejected`), admin note, timestamps
   - `rotation_settings` — single row with the anchor date and on/off days, seeded with `2027-01-02`, `1` on, `2` off
   - Row level security policies for all three tables
3. **Create an admin user.** **Authentication → Users → Add user**, enter an email and password. Then in **Authentication → Sign In / Providers** turn off *Allow new users to sign up* so only accounts you create can sign in.
4. **Connect the app.** Copy the **Project URL** and the **anon (public) key** from **Project Settings → API keys** into the connection card on the **Admin** page and press **Connect Supabase**. The page reloads and switches from demo mode to Supabase.

### What the Admin tab shows

- **Before Supabase is connected (demo mode):** everything — the connection form, the setup guide (expanded) and demo data reset — because that's where the first connection is made.
- **After it's connected:** signed-in admins see the sign-in card, rotation settings, the connection card (with **Check connection**, **Test connection** and **Disconnect**) and a collapsed setup guide. Guests see only the admin sign-in card. No project URL, key fields, SQL or settings are shown to guests.
- The sign-in card also offers **Reset the connection on this device**, which clears a locally saved connection (never environment-variable credentials) so a broken project can't lock the app.

### Alternative: environment variables

Instead of using the connection form, you can bake the credentials into the build:

```bash
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key
```

See [`.env.example`](.env.example). Only the **anon** key belongs in the browser — never put a `service_role` key in a frontend app or in a `VITE_` variable.

---

## If Supabase seems slow

Nothing probes Supabase on its own: the app makes a request only when a page needs data or after a change, and connection checks happen only when you ask for them. On the Admin page, **Check connection** (next to a saved connection) or **Test connection** (in the form, on the URL/key you typed) reports a line like *"Reachable in 320 ms — key accepted and tables found."*

Things that can make the first connection feel slow:

- **Paused free projects.** Supabase pauses free projects after about a week without activity. The first request then waits while the project wakes up (up to a minute). Try again a moment later — the response time shown on the Admin page will drop.
- **A wrong or incomplete Project URL.** It must be `https://<project-ref>.supabase.co` (Project Settings → Data API / API keys). **Test connection** reports this immediately instead of saving a dead connection.
- **Network restrictions.** Some networks, VPNs or regions delay or block `*.supabase.co`. The test will report "No answer within 10 seconds" in that case.

Every data request has a **10-second timeout**, and failed queries are **not retried automatically** (React Query's default retry-with-backoff would multiply the wait several times over). So the worst case is a single ~10-second wait before you see an error with the reason and a **Try again** button — never a long spinner. If a page has been waiting more than about 6 seconds, a notice appears explaining what's happening, also with **Try again**.

If the test fails but you want to keep the credentials anyway (for example a paused project that is still waking up), use **Save anyway** — each page will try once and tell you if it still can't reach Supabase. **Disconnect** on the Admin page always takes you back to demo mode immediately.

There is **no background polling and no automatic retry**: a page fetches once, and only fetches again after you change something or press **Try again**.

The app also no longer ships the template's Nostr layer (relay connections, login storage, NIP-19 routes) — this is a Supabase-only app, so that code was removed from the shell and the bundle is much smaller.

## Demo mode

When no Supabase project is connected, the app stores everything in `localStorage` under `dutyhub.demo.*` and seeds a sample roster (6 people) and two sample requests. The amber banner at the top and the Admin page make it clear that data is local only. Demo mode makes no network requests at all, so pages load instantly.

The app currently starts **disconnected**: connections saved by earlier builds are forgotten on load (the storage key was moved to `dutyhub.supabase-config.v2`), and a project is only used again once someone connects one from the Admin page.

- **Enter demo admin mode** (Admin page) turns on admin rights for this browser so you can try editing.
- **Reset demo data** restores the sample roster, requests and rotation.

Nothing is sent anywhere in demo mode.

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
    dates.ts        date-only helpers (UTC-safe YYYY-MM-DD math + formatting)
    rotation.ts     isDutyDate, dutyDatesInRange, nextDutyDates, defaults
    supabase.ts     client + connection config (env or localStorage)
    connection.ts   testSupabaseConnection(): latency + reachability diagnostics
    localStore.ts   localStorage demo backend
    api.ts          unified data access (Supabase or demo)
    schemaSql.ts    schema SQL shown on the Admin page
    types.ts        Personnel, LeaveRequest, ...
  contexts/adminAuth.ts        admin auth context
  components/
    AdminAuthProvider.tsx      Supabase Auth session / demo admin flag
    AppLayout.tsx              header, nav, demo banner, footer
    DutyCalendar.tsx           month calendar with duty days + leave flags
    LeaveRequestDialog.tsx     leave request form (with duty-day preview)
    RequestStatusBadge.tsx
    PersonnelFormDialog.tsx
    SlowConnectionNote.tsx     "still waiting for the database" notice + retry
  hooks/
    useAdminAuth.ts
    useDutyData.ts             TanStack Query hooks + mutations
  pages/
    Index.tsx                  schedule / dashboard
    RequestsPage.tsx           requests + admin review
    PersonnelPage.tsx          roster
    AdminPage.tsx              admin access, rotation, connection, setup
supabase/schema.sql            database schema + RLS policies
```

Built with React 19, Vite, Tailwind CSS 4, shadcn/ui (Radix), TanStack Query, React Router and `@supabase/supabase-js`.

Vibed with [Shakespeare](https://shakespeare.diy).
