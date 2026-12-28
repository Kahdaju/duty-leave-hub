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
