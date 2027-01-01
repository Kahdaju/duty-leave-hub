# Duty Leave Hub

A small web app for managing leave on duty days, built for a **24-hours-on / 48-hours-off** rotation that starts on **2 January 2027**.

- **Guests** (no account) see the duty schedule, who is on leave, and can submit a leave request from the Schedule page.
- **Admins** sign in with the **Admin sign in** button in the header. Only admins see the **Requests** and **Personnel** pages, where they edit personnel, approve or reject requests (with a note), and delete requests. Admins also get **Schedule settings** from the Admin menu (rotation + leave slots per duty day).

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

The anchor date and the on/off day counts live in `rotation_settings` and can be changed by an admin from the Admin menu → **Schedule settings** (defaults: 24/48 from 2 Jan 2027).

### Leave slots (maximum leave per duty day)

Each duty day has a configurable number of **leave slots** — how many people may be on leave on that duty day. Admins set it in the Admin menu → **Schedule settings** → *Maximum leave slots per duty day* (0–99; default **1**; 0 means no leave at all). It is stored as `rotation_settings.max_leave_slots`.

- A request **holds a slot** while it is `pending` or `approved`; rejected requests don't count. Pending and approved requests each take one slot.
- **Auto-reject:** when a new request covers a duty day whose slots are all taken, it is saved as `rejected` with the note *"Auto-rejected: no leave slots left on DD/MM/YYYY (maximum N per duty day)."* — the visitor sees "Request auto-rejected" straight after submitting, and the request appears as Rejected on the Requests page.
- The rule is enforced **in the database** by a `BEFORE INSERT` trigger (`enforce_leave_slots`), so it applies however a request is submitted; the app mirrors it for the previews and demo mode (`src/lib/leaveSlots.ts`).
- Changing the limit does **not** re-decide requests that already exist.
- **Schedule page:** every duty day shows `used/total` leave slots — on the calendar cells (e.g. `1/2`, red when full) and in the list-style detail below the calendar ("Leave slots: 1 of 2 used · 1 left", with dots). The request form shows each duty day as `date · used/total` and warns when a day is full.
- **Requests page:** rejected auto-rejections keep the explanatory admin note.

#### Raising or lowering the slots for a date range

In **Schedule settings** → *Leave slot changes by date range* an admin can add a date range (DD/MM/YYYY) with its own number of slots — for example 3 slots during a quiet period, or 0 during an exercise. Each range is listed with its change relative to the default (e.g. `3 slots (+2)`) and can be deleted. Ranges may not overlap (the form tells you which range clashes). Stored in `leave_slot_overrides`; the latest matching override wins, dates outside every range use `max_leave_slots`.

The auto-reject trigger and every slot count in the app use the **effective limit for that date**, so a duty day inside a range shows and enforces the range's number. Changing the ranges does not re-decide requests that already exist.

This needs the `leave_slot_overrides` table from [`supabase/migrations/2026-12-31_slot_overrides.sql`](supabase/migrations/2026-12-31_slot_overrides.sql) (it also teaches the auto-reject trigger to use the per-date limit). Until that migration has been run the app keeps using the default limit, and saving a range explains that the table is missing.

### Minimum duty strength (24) and WRO

Each duty day should have at least **24 personnel available** (`MIN_DUTY_PERSONNEL` in `src/lib/dutyStrength.ts`).

- **Available** = active personnel **not on approved leave** for that day. Pending requests don't reduce it, but the Schedule panel notes how many pending requests would.
- **WRO:** personnel whose role is **WRO** (any case) are **not counted** towards the minimum — neither in the headcount nor in a shortfall. They still take leave like everyone else (their leave uses a leave slot) and **their names are still listed in the leave information** on the Schedule page, marked with a small `WRO` tag.
- **Schedule page:** the selected duty day shows *Duty strength — X of 24 minimum* with a **Met** / **Short by N** badge and a line like *"8 active personnel counted · 1 on approved leave · 1 WRO not counted"*. The calendar's **ON** tag turns red when a duty day is below the minimum, and screen readers hear the strength in each day's label.
- The minimum is a fixed rule of 24 (change the constant in `src/lib/dutyStrength.ts` if it ever changes).

### Request form details

- **Dates are entered and shown as DD/MM/YYYY** everywhere — the request form (leave + PTLS), the admin edit dialog and the rotation settings — regardless of the browser's locale. Native date inputs follow the OS language, so `src/components/DateField.tsx` replaces them with a text field plus a custom picker:
  - typing masks the digits into `02/01/2027` as they go, and anything that isn't a real calendar date is rejected;
  - the calendar button opens a built-in month grid (`MonthCalendar.tsx`) — day numbers only, prev/next month, today outlined, selected day marked, Singapore public holidays dotted — which writes straight back as DD/MM/YYYY;
  - picking a start day keeps the end day from falling behind it.
- **Going Overseas.** A checkbox under the dates. When it is ticked, a section titled **"Enter PTLS Start and End date"** appears with *PTLS start date* and *PTLS end date* fields (also DD/MM/YYYY). PTLS dates are required and must be in order when the box is checked; leaving the box unticked submits the request without PTLS dates.
- Stored in `leave_requests` as `going_overseas` (boolean), `ptls_start_date` and `ptls_end_date` (dates, null unless overseas). The database enforces consistency with a check constraint.
- Overseas requests are shown with a "Going overseas · PTLS …" badge on the Schedule page and on the Requests page.

### Singapore public holidays (MOM)

Duty days aside, the Schedule calendar highlights **Singapore public holidays** taken from the Ministry of Manpower's official list (https://www.mom.gov.sg/employment-practices/public-holidays, 2027 table, page last updated 19 June 2026):

| Date | Holiday |
|---|---|
| Fri 1 Jan 2027 | New Year's Day |
| Sat 6 Feb 2027 | Chinese New Year |
| Sun 7 Feb 2027 | Chinese New Year |
| Mon 8 Feb 2027 | Chinese New Year (in lieu — a public holiday if your rest day falls on 7 February 2027) |
| Wed 10 Mar 2027 | Hari Raya Puasa |
| Fri 26 Mar 2027 | Good Friday |
| Sat 1 May 2027 | Labour Day |
| Mon 17 May 2027 | Hari Raya Haji |
| Thu 20 May 2027 | Vesak Day |
| Mon 9 Aug 2027 | National Day |
| Thu 28 Oct 2027 | Deepavali |
| Sat 25 Dec 2027 | Christmas Day |

Holiday dates get a rose tint, a **PH** tag and their own legend entry in the calendar; selecting one shows the holiday name under the date. The list lives in `src/lib/sgHolidays.ts` — add future years there from MOM's page (including any in-lieu footnotes).

---

## Pages

| Route | Who sees it | What it does |
|---|---|---|
| `/` — Schedule | Everyone | Hero with the next duty day, a slim at-a-glance summary strip (today, pending requests, approved leave ahead, roster), a **Check your leave** search, the duty calendar (duty days shaded, `used/total` leave slots, PH tags, pending dots), then below the calendar a list-style detail section for the selected day: leave slots, duty strength, and the **Leave on this duty day** list (approved first, then pending, with WRO / overseas / reason / admin note and status). The hero also has the **Request leave** dialog for guests. |
| `/requests` — Requests | Admins only | One compact row per request (no big cards): name + role + WRO tag, status badge, date range with duty-day count, reason / overseas PTLS / admin note, and **Approve · Reject · Edit · Delete** actions. Status filter pills, a month selector (defaults to the current month) and a search box that matches names, reasons, statuses or any duty date (`05/01/2027`). **Edit** opens a dialog for changing person, dates, reason, overseas/PTLS, status and note — including leave that has already been approved. |
| `/personnel` — Personnel | Admins only | The roster with each person's upcoming approved leave and pending count; add, edit, deactivate or delete people, or **Import CSV** to add several at once. |

Guests who navigate to `/requests` or `/personnel` directly get an "Admins only" card with the sign-in button — no data is shown. The navigation links to those pages only appear after an admin signs in.

### Checking leave (everyone)

Right above the duty calendar there is a **Check your leave** search that needs no sign-in:

- Type a **name** (partial matches are fine) to see that person's approved and pending leave, upcoming first.
- Type a **duty date** as `DD/MM/YYYY`, `D-M-YYYY` or `YYYY-MM-DD` (e.g. `05/01/2027`) to see everyone off on that day, with the holiday name when it is a public holiday.
- Each result row shows status, the date range, the duty days it covers, and reason / *Going overseas · PTLS …* / admin note. WRO staff are tagged.

The same box powers the Requests page search, which additionally filters by month (default: the current month, or **All months**) and can match statuses, reasons and any covered duty date.

### Importing personnel from CSV

On the Personnel page an admin can press **Import CSV** to add several people at once:

- **Upload a file** (`.csv`, up to 512 KB) or **paste the CSV text** into the box.
- Columns are matched by their header: a **name** column (also matched as *full name, personnel, person, staff, officer*) and an optional **role** column (also matched as *rank, position, appointment, title, designation, post*). With no header row, the first column is the name and the second the role. Quoted fields, commas inside quotes, CRLF and a UTF-8 BOM are handled.
- A **preview** shows exactly what will happen before anything is saved: *N to add*, *already on the roster* (skipped by name, case-insensitive), *duplicate rows in the file* (skipped) and any rows skipped with a reason and line number (e.g. a missing name, or a name over 80 characters).
- Pressing **Add N people** inserts them in one go under the admin's session (new people are active); the roster refreshes immediately. Re-importing the same file is harmless — everyone is recognised as already on the roster.

The parsing lives in `src/lib/csv.ts`; the dialog is `src/components/PersonnelImportDialog.tsx`.

### Admin sign-in

The only admin entry point is the **Admin sign in** button in the header:

- Guests: a dialog asking for the admin email and password (Supabase Auth).
- Once signed in: the button becomes an **Admin** menu with *Schedule settings* and *Sign out*.

There is no Admin page — no connection form, no keys, no setup SQL, no demo-data tools anywhere in the UI.

---

## Roles and permissions

| Action | Guest | Admin (signed in) |
|---|---|---|
| View the duty schedule and leave for each duty day | ✅ | ✅ |
| Submit a leave request | ✅ (always saved as `pending`) | ✅ |
| Open the Requests and Personnel pages | ❌ | ✅ |
| Approve / reject / delete requests | ❌ | ✅ |
| Edit an existing request (person, dates, reason, overseas/PTLS, status, note) after approval | ❌ | ✅ |
| Add, edit, deactivate, delete personnel | ❌ | ✅ |
| Change rotation settings | ❌ | ✅ |
| Set the maximum number of leave slots per duty day (and per date range) | ❌ | ✅ |

The real enforcement is in Supabase, not in the UI: **row level security** in [`supabase/schema.sql`](supabase/schema.sql) lets the publishable key read the roster and requests and submit a request that is always `pending`, while only authenticated (admin) sessions can update or delete anything. Any authenticated user is treated as an admin, so only create admin accounts yourself.

---

## Supabase setup

1. **Create a project** at [supabase.com](https://supabase.com).
2. **Run the schema.** In the Supabase dashboard open **SQL Editor → New query**, paste the contents of [`supabase/schema.sql`](supabase/schema.sql) and press **Run**. It creates:
   - `personnel` — the roster (name, role, active flag)
   - `leave_requests` — date range, reason, status (`pending` / `approved` / `rejected`), admin note, `going_overseas`, `ptls_start_date`, `ptls_end_date`, timestamps
   - `rotation_settings` — single row with the anchor date, on/off days and the default `max_leave_slots`
   - `leave_slot_overrides` — date-range changes to the leave-slot limit
   - Row level security policies for all three tables

   **Already created your database earlier?** Run [`supabase/migrations/apply_all.sql`](supabase/migrations/apply_all.sql) once in the SQL Editor — it combines every upgrade below in order and is safe to re-run. Until it has been run, new requests can't be submitted.
   - `2026-12-29_going_overseas.sql` — adds `going_overseas`, `ptls_start_date`, `ptls_end_date` and the PTLS check constraint.
   - `2026-12-29_leave_slots.sql` — adds `rotation_settings.max_leave_slots`, the `enforce_leave_slots` auto-reject trigger, and updates the insert policy so auto-rejected rows are allowed.
   - `2026-12-31_slot_overrides.sql` — adds `leave_slot_overrides` (date-range changes) and updates the auto-reject trigger to use the effective per-date limit.

   Re-running `supabase/schema.sql` also applies the upgrades.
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
    csv.ts              CSV reader + personnel mapping for the roster import
    rotation.ts         isDutyDate, dutyDatesInRange, nextDutyDates, normalizeRotation, defaults
    leaveSlots.ts       leave-slot rules (effective limit per date, slots taken, full dates, auto-reject note)
    dutyStrength.ts     MIN_DUTY_PERSONNEL (24), WRO check, dutyStrengthOn()
    sgHolidays.ts       Singapore public holidays (MOM), getPublicHoliday()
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
    DutyCalendar.tsx           month calendar with duty days, SG public holidays + leave flags
    LeaveRequestDialog.tsx     leave request form (DD/MM/YYYY dates, duty-day preview, Going Overseas/PTLS)
    DateField.tsx              DD/MM/YYYY date input with masking + optional native picker
    RequestStatusBadge.tsx
    PersonnelFormDialog.tsx
    PersonnelImportDialog.tsx  admin CSV import with preview (add / skip / issues)
    DateField.tsx              DD/MM/YYYY input + custom month-grid picker
    MonthCalendar.tsx          month grid used by every date field's calendar button
    LeaveEditDialog.tsx        admin edit of an existing request (incl. approved ones)
    LeaveLookup.tsx            "Check your leave" search on the Schedule page (no sign-in)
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
supabase/migrations/           one-off SQL upgrades for existing databases
```

Built with React 19, Vite, Tailwind CSS 4, shadcn/ui (Radix), TanStack Query, React Router and `@supabase/supabase-js`.

Vibed with [Shakespeare](https://shakespeare.diy).
