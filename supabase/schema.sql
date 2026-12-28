-- Duty Leave Hub — Supabase schema
-- Run this once in your Supabase project: SQL Editor -> New query -> paste -> Run.
--
-- Access model
--   public visitors (anon): read the roster and leave requests, submit a new
--                           request (always saved as 'pending')
--   admins (authenticated): full access — edit personnel, approve/reject/delete
--                           requests, change the rotation settings

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Personnel roster
-- ---------------------------------------------------------------------------
create table if not exists public.personnel (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  role text check (char_length(role) <= 80),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Leave requests (date range; the app works out which duty days it covers)
-- ---------------------------------------------------------------------------
create table if not exists public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  personnel_id uuid not null references public.personnel(id) on delete cascade,
  start_date date not null,
  end_date date not null,
  reason text check (char_length(reason) <= 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  admin_note text check (char_length(admin_note) <= 500),
  going_overseas boolean not null default false,
  ptls_start_date date,
  ptls_end_date date,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  constraint leave_requests_date_order check (end_date >= start_date),
  constraint leave_requests_ptls_check check (
    (going_overseas
       and ptls_start_date is not null
       and ptls_end_date is not null
       and ptls_end_date >= ptls_start_date)
    or
    (not going_overseas
       and ptls_start_date is null
       and ptls_end_date is null)
  )
);

create index if not exists leave_requests_personnel_id_idx on public.leave_requests (personnel_id);
create index if not exists leave_requests_dates_idx on public.leave_requests (start_date, end_date);

-- ---------------------------------------------------------------------------
-- Rotation settings (single row, id = 1)
-- Default: a 24-hour duty day every 3 days, first duty day 2 January 2027
-- ---------------------------------------------------------------------------
create table if not exists public.rotation_settings (
  id integer primary key default 1 check (id = 1),
  anchor_date date not null,
  on_days integer not null check (on_days between 1 and 14),
  off_days integer not null check (off_days between 1 and 28),
  updated_at timestamptz not null default now()
);

insert into public.rotation_settings (id, anchor_date, on_days, off_days)
values (1, date '2027-01-02', 1, 2)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.personnel enable row level security;
alter table public.leave_requests enable row level security;
alter table public.rotation_settings enable row level security;

-- Personnel ------------------------------------------------------------------
drop policy if exists "personnel readable by everyone" on public.personnel;
create policy "personnel readable by everyone"
  on public.personnel for select
  to anon, authenticated
  using (true);

drop policy if exists "personnel managed by admins" on public.personnel;
create policy "personnel managed by admins"
  on public.personnel for all
  to authenticated
  using (true)
  with check (true);

-- Leave requests -------------------------------------------------------------
drop policy if exists "requests readable by everyone" on public.leave_requests;
create policy "requests readable by everyone"
  on public.leave_requests for select
  to anon, authenticated
  using (true);

drop policy if exists "anyone can submit a pending request" on public.leave_requests;
create policy "anyone can submit a pending request"
  on public.leave_requests for insert
  to anon, authenticated
  with check (status = 'pending' and admin_note is null and reviewed_at is null);

drop policy if exists "requests reviewed by admins" on public.leave_requests;
create policy "requests reviewed by admins"
  on public.leave_requests for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists "requests deleted by admins" on public.leave_requests;
create policy "requests deleted by admins"
  on public.leave_requests for delete
  to authenticated
  using (true);

-- Rotation settings ----------------------------------------------------------
drop policy if exists "rotation readable by everyone" on public.rotation_settings;
create policy "rotation readable by everyone"
  on public.rotation_settings for select
  to anon, authenticated
  using (true);

drop policy if exists "rotation managed by admins" on public.rotation_settings;
create policy "rotation managed by admins"
  on public.rotation_settings for all
  to authenticated
  using (true)
  with check (true);

-- ---------------------------------------------------------------------------
-- Upgrades for databases created by an earlier version of this file
-- (the statements are idempotent, so re-running this file is safe)
-- ---------------------------------------------------------------------------
alter table public.leave_requests add column if not exists going_overseas boolean not null default false;
alter table public.leave_requests add column if not exists ptls_start_date date;
alter table public.leave_requests add column if not exists ptls_end_date date;

alter table public.leave_requests drop constraint if exists leave_requests_ptls_check;
alter table public.leave_requests add constraint leave_requests_ptls_check check (
  (going_overseas
     and ptls_start_date is not null
     and ptls_end_date is not null
     and ptls_end_date >= ptls_start_date)
  or
  (not going_overseas
     and ptls_start_date is null
     and ptls_end_date is null)
);

-- Ask PostgREST to pick up new columns immediately.
notify pgrst, 'reload schema';
