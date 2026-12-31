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
-- Default: a 24-hour duty day every 3 days, first duty day 2 January 2027,
-- and one leave slot per duty day (max_leave_slots: 0-99)
-- ---------------------------------------------------------------------------
create table if not exists public.rotation_settings (
  id integer primary key default 1 check (id = 1),
  anchor_date date not null,
  on_days integer not null check (on_days between 1 and 14),
  off_days integer not null check (off_days between 1 and 28),
  max_leave_slots integer not null default 1 check (max_leave_slots between 0 and 99),
  updated_at timestamptz not null default now()
);

insert into public.rotation_settings (id, anchor_date, on_days, off_days, max_leave_slots)
values (1, date '2027-01-02', 1, 2, 1)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Leave slot overrides (date-range changes to the leave-slot limit)
-- An admin can raise or lower the number of leave slots for specific dates.
-- When ranges overlap, the most recently created one wins; dates outside
-- every range use rotation_settings.max_leave_slots.
-- ---------------------------------------------------------------------------
create table if not exists public.leave_slot_overrides (
  id uuid primary key default gen_random_uuid(),
  start_date date not null,
  end_date date not null,
  max_slots integer not null check (max_slots between 0 and 99),
  created_at timestamptz not null default now(),
  constraint leave_slot_overrides_date_order check (end_date >= start_date)
);

create index if not exists leave_slot_overrides_dates_idx
  on public.leave_slot_overrides (start_date, end_date);

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.personnel enable row level security;
alter table public.leave_requests enable row level security;
alter table public.rotation_settings enable row level security;
alter table public.leave_slot_overrides enable row level security;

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

-- A visitor submits a pending request. The enforce_leave_slots trigger (below)
-- may turn it into an auto-rejected row, so that shape is allowed here too.
drop policy if exists "anyone can submit a pending request" on public.leave_requests;
drop policy if exists "anyone can submit a leave request" on public.leave_requests;
create policy "anyone can submit a leave request"
  on public.leave_requests for insert
  to anon, authenticated
  with check (
    (status = 'pending' and admin_note is null and reviewed_at is null)
    or
    (status = 'rejected'
       and admin_note like 'Auto-rejected:%'
       and reviewed_at is not null)
  );

-- Leave slots: a new pending request that covers a duty day whose slots are
-- already taken (pending + approved requests each hold a slot) is stored as
-- rejected with a note naming the full duty days. The limit for each duty day
-- is the latest matching leave_slot_overrides range, otherwise
-- rotation_settings.max_leave_slots. Runs BEFORE INSERT, so the row returned
-- by INSERT ... RETURNING already shows the outcome.
create or replace function public.enforce_leave_slots()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  cfg record;
  cycle integer;
  day_cursor date;
  day_diff integer;
  taken integer;
  day_limit integer;
  full_days text[] := '{}';
begin
  if new.status <> 'pending' then
    return new;
  end if;

  select anchor_date, on_days, off_days, max_leave_slots
    into cfg
    from public.rotation_settings
   where id = 1;

  if not found then
    return new;
  end if;

  cycle := cfg.on_days + cfg.off_days;
  if cycle <= 0 then
    return new;
  end if;

  day_cursor := new.start_date;
  while day_cursor <= new.end_date loop
    day_diff := day_cursor - cfg.anchor_date;
    if day_diff >= 0 and (day_diff % cycle) < cfg.on_days then
      -- Effective limit for this duty day: the latest matching date-range
      -- override, otherwise the default from rotation_settings.
      select o.max_slots
        into day_limit
        from public.leave_slot_overrides o
       where o.start_date <= day_cursor
         and o.end_date >= day_cursor
       order by o.created_at desc, o.id desc
       limit 1;

      if day_limit is null then
        day_limit := cfg.max_leave_slots;
      end if;

      select count(*)
        into taken
        from public.leave_requests lr
       where lr.status in ('pending', 'approved')
         and lr.start_date <= day_cursor
         and lr.end_date >= day_cursor;

      if day_limit is not null and taken >= day_limit then
        full_days := array_append(full_days, to_char(day_cursor, 'DD/MM/YYYY'));
      end if;
    end if;
    day_cursor := day_cursor + 1;
  end loop;

  if array_length(full_days, 1) > 0 then
    new.status := 'rejected';
    new.admin_note := 'Auto-rejected: no leave slots left on '
      || array_to_string(full_days, ', ') || '.';
    new.reviewed_at := now();
  end if;

  return new;
end;
$$;

drop trigger if exists leave_requests_enforce_slots on public.leave_requests;
create trigger leave_requests_enforce_slots
  before insert on public.leave_requests
  for each row
  execute function public.enforce_leave_slots();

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

-- Leave slot overrides -------------------------------------------------------
drop policy if exists "slot overrides readable by everyone" on public.leave_slot_overrides;
create policy "slot overrides readable by everyone"
  on public.leave_slot_overrides for select
  to anon, authenticated
  using (true);

drop policy if exists "slot overrides managed by admins" on public.leave_slot_overrides;
create policy "slot overrides managed by admins"
  on public.leave_slot_overrides for all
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

-- Leave slots (added after the first release; see supabase/migrations/2026-12-29_leave_slots.sql)
alter table public.rotation_settings
  add column if not exists max_leave_slots integer not null default 1;

alter table public.rotation_settings drop constraint if exists rotation_settings_max_leave_slots_check;
alter table public.rotation_settings
  add constraint rotation_settings_max_leave_slots_check
  check (max_leave_slots between 0 and 99);

-- Ask PostgREST to pick up new columns immediately.
notify pgrst, 'reload schema';
