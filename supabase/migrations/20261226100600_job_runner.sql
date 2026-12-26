-- Job runner (roadmap 0.16, D7).
--
-- pg_cron ticks every minute. Each tick turns due schedules into rows in `jobs`, then, only when
-- something is due, calls the `jobs-worker` Edge Function through pg_net. The worker claims jobs
-- with a lease, runs them and reports back.
--
-- Safe to run twice:
--   * a schedule makes one job per local day: jobs.dedupe_key is unique;
--   * a claimed job is leased, and `for update skip locked` stops two workers taking the same one;
--   * finishing a job that is not running any more does nothing.
-- A failed job is tried again after 30 s, 1, 2, 4 ... minutes (at most an hour), up to max_attempts.
--
-- Schedules run at a wall-clock time in their own timezone (Africa/Lagos by default), so midnight
-- means midnight in Lagos, not in UTC.
--
-- Until the worker's address and secret are in Vault (scripts/jobs.mjs setup), ticks still queue
-- jobs but call nothing. Local databases and CI never call out.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade,
  kind text not null check (kind ~ '^[a-z][a-z0-9_.]*$' and length(kind) <= 60),
  payload jsonb not null default '{}',
  run_at timestamptz not null default now(),
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed', 'cancelled')),
  attempts integer not null default 0,
  max_attempts integer not null default 5 check (max_attempts between 1 and 20),
  locked_until timestamptz,
  dedupe_key text unique,
  last_error text,
  result jsonb,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index jobs_due_idx on public.jobs (run_at) where status in ('queued', 'running');
create index jobs_kind_idx on public.jobs (kind, created_at desc);

create table public.job_schedules (
  key text primary key check (key ~ '^[a-z][a-z0-9_.-]*$'),
  organization_id uuid references public.organizations(id) on delete cascade,
  kind text not null check (kind ~ '^[a-z][a-z0-9_.]*$'),
  payload jsonb not null default '{}',
  local_time time not null,
  timezone text not null default 'Africa/Lagos'
    check ((timestamptz '2000-01-01 00:00+00' at time zone timezone) is not null),
  active boolean not null default true,
  -- The local date of the last job made, so a day never gets two.
  last_run_for date,
  created_at timestamptz not null default now()
);

-- Only the server sees jobs: they can carry addresses and message text.
alter table public.jobs enable row level security;
alter table public.job_schedules enable row level security;
revoke all on public.jobs, public.job_schedules from anon, authenticated;
grant all on public.jobs, public.job_schedules to service_role;

create or replace function private.require_server() returns void
language plpgsql stable set search_path = '' as $$
begin
  if (select auth.role()) is distinct from 'service_role' then
    raise exception 'only the server can run jobs' using errcode = '42501';
  end if;
end $$;

-- Turns due schedules into jobs. p_now is there for the tests.
-- A run missed by more than 6 hours (say the database was paused) is skipped, not run late.
create or replace function private.enqueue_due(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  s record;
  local_now timestamp;
  made integer := 0;
begin
  for s in select * from public.job_schedules where active order by key for update skip locked loop
    local_now := p_now at time zone s.timezone;
    if local_now::time >= s.local_time and (s.last_run_for is null or s.last_run_for < local_now::date) then
      if local_now::time - s.local_time <= interval '6 hours' then
        insert into public.jobs (organization_id, kind, payload, run_at, dedupe_key)
        values (s.organization_id, s.kind, s.payload, (local_now::date + s.local_time) at time zone s.timezone,
                s.key || ':' || local_now::date)
        on conflict (dedupe_key) do nothing;
        if found then made := made + 1; end if;
      end if;
      update public.job_schedules set last_run_for = local_now::date where key = s.key;
    end if;
  end loop;
  return made;
end $$;

-- Queues one job from the app's server. With a dedupe key, asking twice gives the same job.
create or replace function public.enqueue_job(
  p_kind text,
  p_payload jsonb default '{}',
  p_run_at timestamptz default now(),
  p_dedupe_key text default null,
  p_organization_id uuid default null,
  p_max_attempts integer default 5
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  job_id uuid;
begin
  perform private.require_server();
  insert into public.jobs (kind, payload, run_at, dedupe_key, organization_id, max_attempts)
  values (p_kind, coalesce(p_payload, '{}'), coalesce(p_run_at, now()), p_dedupe_key, p_organization_id, p_max_attempts)
  on conflict (dedupe_key) do nothing
  returning id into job_id;
  if job_id is null then
    select id into job_id from public.jobs where dedupe_key = p_dedupe_key;
  end if;
  return job_id;
end $$;

-- The worker takes up to p_limit due jobs and holds them for p_lease_seconds. A job whose worker
-- died is taken again once its lease runs out, or marked failed if it has no tries left.
create or replace function public.claim_jobs(p_limit integer default 10, p_lease_seconds integer default 120)
returns setof public.jobs
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_server();
  update public.jobs
     set status = 'failed', finished_at = now(), locked_until = null,
         last_error = coalesce(last_error, 'the worker stopped before finishing')
   where status = 'running' and locked_until < now() and attempts >= max_attempts;

  return query
  update public.jobs j
     set status = 'running',
         attempts = j.attempts + 1,
         locked_until = now() + make_interval(secs => least(greatest(p_lease_seconds, 10), 900))
   where j.id in (
     select id from public.jobs
      where (status = 'queued' and run_at <= now()) or (status = 'running' and locked_until < now())
      order by run_at
      limit least(greatest(p_limit, 1), 50)
      for update skip locked)
  returning j.*;
end $$;

-- The worker reports a result. Returns the job's new status, or null when it wasn't running
-- (already finished by another worker): reporting twice changes nothing.
create or replace function public.finish_job(
  p_id uuid,
  p_ok boolean,
  p_error text default null,
  p_result jsonb default null,
  p_retry boolean default true
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  new_status text;
begin
  perform private.require_server();
  update public.jobs
     set status = case when p_ok then 'done'
                       when not p_retry or attempts >= max_attempts then 'failed'
                       else 'queued' end,
         run_at = case when p_ok or not p_retry or attempts >= max_attempts then run_at
                       else now() + least(interval '1 hour', interval '30 seconds' * power(2, attempts - 1)) end,
         locked_until = null,
         last_error = case when p_ok then last_error else left(coalesce(p_error, 'failed'), 500) end,
         result = coalesce(p_result, result),
         finished_at = case when p_ok or not p_retry or attempts >= max_attempts then now() end
   where id = p_id and status = 'running'
  returning status into new_status;
  return new_status;
end $$;

-- Daily tidy-up, run as a job: old identity-check codes and finished jobs.
create or replace function public.run_housekeeping() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  codes integer;
  checks integer;
  old_jobs integer;
begin
  perform private.require_server();
  delete from public.step_up_codes where expires_at < now() - interval '1 day';
  get diagnostics codes = row_count;
  delete from public.step_ups where expires_at < now() - interval '1 day';
  get diagnostics checks = row_count;
  delete from public.jobs where status in ('done', 'cancelled') and finished_at < now() - interval '30 days';
  get diagnostics old_jobs = row_count;
  return jsonb_build_object('step_up_codes', codes, 'step_ups', checks, 'jobs', old_jobs);
end $$;

-- What pg_cron runs every minute.
create or replace function private.jobs_tick() returns void
language plpgsql security definer set search_path = '' as $$
declare
  worker_url text;
  worker_secret text;
begin
  perform private.enqueue_due(now());
  if not exists (
    select 1 from public.jobs
     where (status = 'queued' and run_at <= now()) or (status = 'running' and locked_until < now())
  ) then
    return;
  end if;
  select decrypted_secret into worker_url from vault.decrypted_secrets where name = 'jobs_worker_url';
  select decrypted_secret into worker_secret from vault.decrypted_secrets where name = 'jobs_worker_secret';
  if worker_url is null or worker_secret is null then
    return;
  end if;
  perform net.http_post(
    url := worker_url,
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-jobs-secret', worker_secret),
    timeout_milliseconds := 5000
  );
end $$;

revoke all on function private.require_server(), private.enqueue_due(timestamptz), private.jobs_tick() from public, anon, authenticated;
revoke all on function public.enqueue_job(text, jsonb, timestamptz, text, uuid, integer),
  public.claim_jobs(integer, integer), public.finish_job(uuid, boolean, text, jsonb, boolean),
  public.run_housekeeping() from public, anon, authenticated;
grant execute on function public.enqueue_job(text, jsonb, timestamptz, text, uuid, integer),
  public.claim_jobs(integer, integer), public.finish_job(uuid, boolean, text, jsonb, boolean),
  public.run_housekeeping() to service_role;
grant execute on function private.require_server() to service_role;

-- The heartbeat is the 0.16 check: one job at 00:00 Lagos time each day, and only one.
insert into public.job_schedules (key, kind, local_time) values
  ('heartbeat', 'test.ping', '00:00'),
  ('housekeeping', 'housekeeping', '03:00')
on conflict (key) do nothing;

select cron.schedule('jobs-tick', '* * * * *', 'select private.jobs_tick()');
