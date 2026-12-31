-- Duty Leave Hub — apply ALL pending upgrades in one go
-- Run once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- Combines, in order:
--   1. 2026-12-29_going_overseas.sql  (going_overseas, ptls dates)
--   2. 2026-12-29_leave_slots.sql     (max_leave_slots, auto-reject trigger, insert policy)
--   3. 2026-12-31_slot_overrides.sql  (leave_slot_overrides, trigger uses per-date limits)
-- Every statement is idempotent, so this is safe to run more than once.

-- Add "Going Overseas" and PTLS dates to leave requests.
-- Run once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- Safe to run more than once.

alter table public.leave_requests
  add column if not exists going_overseas boolean not null default false;

alter table public.leave_requests
  add column if not exists ptls_start_date date;

alter table public.leave_requests
  add column if not exists ptls_end_date date;

alter table public.leave_requests
  drop constraint if exists leave_requests_ptls_check;

alter table public.leave_requests
  add constraint leave_requests_ptls_check check (
    (going_overseas
       and ptls_start_date is not null
       and ptls_end_date is not null
       and ptls_end_date >= ptls_start_date)
    or
    (not going_overseas
       and ptls_start_date is null
       and ptls_end_date is null)
  );

-- Ask PostgREST to pick up the new columns immediately.
notify pgrst, 'reload schema';

-- Maximum leave slots per duty day + automatic rejection of requests that
-- would exceed the limit.
--
-- Run once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- Safe to run more than once.

-- 1. The setting: how many people may be on leave on the same duty day.
alter table public.rotation_settings
  add column if not exists max_leave_slots integer not null default 1;

alter table public.rotation_settings
  drop constraint if exists rotation_settings_max_leave_slots_check;

alter table public.rotation_settings
  add constraint rotation_settings_max_leave_slots_check
  check (max_leave_slots between 0 and 99);

-- 2. Auto-reject. A new pending request that covers a duty day whose leave
--    slots are already taken (pending + approved requests both hold a slot)
--    is stored as rejected, with a note naming the full duty days.
--    The trigger runs BEFORE INSERT, so INSERT ... RETURNING already shows
--    the auto-rejected row to the app.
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
  full_days text[] := '{}';
begin
  -- Only new pending requests are subject to the cap; admin decisions pass through.
  if new.status <> 'pending' then
    return new;
  end if;

  select anchor_date, on_days, off_days, max_leave_slots
    into cfg
    from public.rotation_settings
   where id = 1;

  if not found or cfg.max_leave_slots is null then
    return new;
  end if;

  cycle := cfg.on_days + cfg.off_days;
  if cycle <= 0 then
    return new;
  end if;

  day_cursor := new.start_date;
  while day_cursor <= new.end_date loop
    day_diff := day_cursor - cfg.anchor_date;
    -- Duty day when on/after the anchor and inside the first `on_days` of the cycle.
    if day_diff >= 0 and (day_diff % cycle) < cfg.on_days then
      select count(*)
        into taken
        from public.leave_requests lr
       where lr.status in ('pending', 'approved')
         and lr.start_date <= day_cursor
         and lr.end_date >= day_cursor;
      if taken >= cfg.max_leave_slots then
        full_days := array_append(full_days, to_char(day_cursor, 'DD/MM/YYYY'));
      end if;
    end if;
    day_cursor := day_cursor + 1;
  end loop;

  if array_length(full_days, 1) > 0 then
    new.status := 'rejected';
    new.admin_note := 'Auto-rejected: no leave slots left on '
      || array_to_string(full_days, ', ')
      || ' (maximum ' || cfg.max_leave_slots || ' per duty day).';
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

-- 3. Insert policy. A visitor may still submit a pending request, and the
--    trigger above may turn it into an auto-rejected one. Row level security
--    is checked after BEFORE INSERT triggers, so the auto-rejected shape has
--    to be allowed here as well.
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

-- Ask PostgREST to pick up the new column immediately.
notify pgrst, 'reload schema';

-- Leave-slot changes by date range + auto-reject that honours them.
-- Run once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- Safe to run more than once.

-- 1. Date-range overrides: an admin can raise or lower the number of leave
--    slots for specific dates. The latest matching override wins; dates
--    outside every range use rotation_settings.max_leave_slots.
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

alter table public.leave_slot_overrides enable row level security;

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

-- 2. Auto-reject now uses the effective limit for each duty day: the latest
--    matching override, otherwise rotation_settings.max_leave_slots.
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

-- Ask PostgREST to pick up the new table immediately.
notify pgrst, 'reload schema';
