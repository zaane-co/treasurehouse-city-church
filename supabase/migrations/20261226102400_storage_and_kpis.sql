-- Keeping the database small (Supabase's 500 MB plan), and the KPI figures (roadmap 0.20, 1.9).
--
-- Usage events are the one table that grows fast (a few hundred MB a year at 1,000 members), so:
--   * Every night housekeeping adds up each finished Lagos day into analytics_daily: one row per
--     church, day and event, with how many events and how many people. Days are worked out again
--     for 35 days, because a reading finished offline can arrive up to 30 days late.
--   * Events older than 60 days, once their day is added up, are copied to the private R2 bucket
--     as one compressed file per day (analytics/YYYY/MM/<day>-<first id>.ndjson.gz) by the worker's
--     analytics.archive job, and then removed here. Until the private bucket is set up nothing is
--     copied, and the 13-month limit below still applies.
--   * 'app.installed' events stay, so the install rate keeps counting everyone who ever installed.
-- The KPI functions read analytics_daily for added-up days and the events for the rest.
--
-- Housekeeping also removes notifications people have read after 90 days and any notification
-- after 180, and the push results of broadcasts after 30 days. (A devotional reminder's push
-- results are already cleared each day.)

-- 1. Daily totals ------------------------------------------------------------------------------
create table public.analytics_daily (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  day date not null,
  event text not null,
  events integer not null,
  people integer not null,
  primary key (organization_id, day, event)
);
alter table public.analytics_daily enable row level security;
revoke all on public.analytics_daily from anon, authenticated;
grant all on public.analytics_daily to service_role;

-- One row: the last Lagos day added up.
create table public.analytics_rollup_state (
  id boolean primary key default true check (id),
  rolled_through date not null
);
alter table public.analytics_rollup_state enable row level security;
revoke all on public.analytics_rollup_state from anon, authenticated;
grant all on public.analytics_rollup_state to service_role;

-- What has been copied to R2, so a file can be found again.
create table public.analytics_archives (
  id bigint generated always as identity primary key,
  day date not null,
  first_id bigint not null,
  last_id bigint not null,
  events integer not null,
  bytes integer not null,
  object_key text not null unique,
  archived_at timestamptz not null default now()
);
create index analytics_archives_day_idx on public.analytics_archives (day);
alter table public.analytics_archives enable row level security;
revoke all on public.analytics_archives from anon, authenticated;
grant all on public.analytics_archives to service_role;

create index analytics_events_time_idx on public.analytics_events (occurred_at);

-- Today in Lagos. 20261226300000 creates it too, but on a new database that file runs after this one.
create or replace function private.church_today() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'Africa/Lagos')::date
$$;
revoke all on function private.church_today() from public, anon;
grant execute on function private.church_today() to authenticated, service_role;

-- Adds up every day from the last one done (or the first event) through yesterday, and the last
-- 35 days again. Returns how many total rows were written. p_today is there for the tests.
create or replace function private.rollup_analytics(p_today date default private.church_today()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  through date := p_today - 1;
  prev date;
  first_day date;
  written integer;
begin
  select rolled_through into prev from public.analytics_rollup_state;
  if prev is null then
    select (min(occurred_at) at time zone 'Africa/Lagos')::date into first_day from public.analytics_events;
  else
    first_day := prev + 1;
  end if;
  first_day := least(coalesce(first_day, through), p_today - 35);

  delete from public.analytics_daily where day between first_day and through;
  insert into public.analytics_daily (organization_id, day, event, events, people)
  select e.organization_id, (e.occurred_at at time zone 'Africa/Lagos')::date, e.event,
         count(*)::integer, count(distinct e.profile_id)::integer
    from public.analytics_events e
   where e.organization_id is not null
     and e.occurred_at >= (first_day::timestamp at time zone 'Africa/Lagos')
     and e.occurred_at < ((through + 1)::timestamp at time zone 'Africa/Lagos')
   group by 1, 2, 3;
  get diagnostics written = row_count;

  insert into public.analytics_rollup_state (id, rolled_through) values (true, through)
  on conflict (id) do update set rolled_through = greatest(public.analytics_rollup_state.rolled_through, excluded.rolled_through);
  return written;
end $$;

-- 2. Copying old events to R2 (the worker, as the server) --------------------------------------
-- The next file to write: up to p_limit events of the oldest day that is both added up and over
-- 60 days old, in id order. Null when there is nothing to copy. Asking again before
-- analytics_archive_done gives the same file, so a worker that stops halfway does no harm.
create or replace function public.analytics_archive_next(p_limit integer default 5000, p_today date default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  today date := coalesce(p_today, private.church_today());
  through date;
  cutoff timestamptz;
  oldest timestamptz;
  the_day date;
  file jsonb;
begin
  perform private.require_server();
  select rolled_through into through from public.analytics_rollup_state;
  if through is null then return null; end if;
  cutoff := (least(today - 60, through + 1)::timestamp at time zone 'Africa/Lagos');

  select min(occurred_at) into oldest from public.analytics_events
   where occurred_at < cutoff and event <> 'app.installed';
  if oldest is null then return null; end if;
  the_day := (oldest at time zone 'Africa/Lagos')::date;

  with picked as (
    select e.* from public.analytics_events e
     where e.event <> 'app.installed'
       and e.occurred_at >= (the_day::timestamp at time zone 'Africa/Lagos')
       and e.occurred_at < ((the_day + 1)::timestamp at time zone 'Africa/Lagos')
     order by e.id
     limit greatest(1, least(coalesce(p_limit, 5000), 20000))
  )
  select jsonb_build_object(
           'day', the_day,
           'first_id', min(id),
           'last_id', max(id),
           'key', format('analytics/%s/%s-%s.ndjson.gz', to_char(the_day, 'YYYY/MM'), the_day, min(id)),
           'events', jsonb_agg(jsonb_build_object(
              'id', id, 'organization_id', organization_id, 'profile_id', profile_id, 'event', event,
              'source', source, 'props', props, 'occurred_at', occurred_at, 'received_at', received_at) order by id))
    into file
    from picked;
  return file;
end $$;

-- After the file is stored: notes it and removes those events. Returns how many were removed.
create or replace function public.analytics_archive_done(
  p_day date, p_first_id bigint, p_last_id bigint, p_key text, p_bytes integer, p_today date default null
) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  today date := coalesce(p_today, private.church_today());
  through date;
  removed integer;
begin
  perform private.require_server();
  select rolled_through into through from public.analytics_rollup_state;
  if through is null or p_day > least(today - 61, through) then
    raise exception 'that day is not ready to archive' using errcode = '22023';
  end if;
  if p_key is distinct from format('analytics/%s/%s-%s.ndjson.gz', to_char(p_day, 'YYYY/MM'), p_day, p_first_id)
     or p_first_id > p_last_id or coalesce(p_bytes, 0) < 1 then
    raise exception 'that is not the file asked for' using errcode = '22023';
  end if;

  delete from public.analytics_events
   where id between p_first_id and p_last_id
     and event <> 'app.installed'
     and occurred_at >= (p_day::timestamp at time zone 'Africa/Lagos')
     and occurred_at < ((p_day + 1)::timestamp at time zone 'Africa/Lagos');
  get diagnostics removed = row_count;

  insert into public.analytics_archives (day, first_id, last_id, events, bytes, object_key)
  values (p_day, p_first_id, p_last_id, removed, p_bytes, p_key)
  on conflict (object_key) do update set events = public.analytics_archives.events + excluded.events,
                                         archived_at = now();
  return removed;
end $$;

-- 3. Housekeeping -----------------------------------------------------------------------------
create or replace function public.run_housekeeping() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  codes integer;
  checks integer;
  old_jobs integer;
  dead integer;
  stale integer;
  rolled integer;
  old_events integer;
  old_notes integer;
  old_pushes integer;
begin
  perform private.require_server();
  delete from public.step_up_codes where expires_at < now() - interval '1 day';
  get diagnostics codes = row_count;
  delete from public.step_ups where expires_at < now() - interval '1 day';
  get diagnostics checks = row_count;
  delete from public.jobs where status in ('done', 'cancelled') and finished_at < now() - interval '30 days';
  get diagnostics old_jobs = row_count;
  delete from public.push_subscriptions
   where failures >= 10 or coalesce(last_used_at, created_at) < now() - interval '180 days';
  get diagnostics dead = row_count;
  delete from public.uploads where status = 'pending' and created_at < now() - interval '1 day';
  get diagnostics stale = row_count;
  -- Add up the days first, so no event is removed before it is counted.
  rolled := private.rollup_analytics();
  delete from public.analytics_events where occurred_at < now() - interval '13 months' and event <> 'app.installed';
  get diagnostics old_events = row_count;
  delete from public.notifications
   where created_at < now() - interval '180 days' or (is_read and created_at < now() - interval '90 days');
  get diagnostics old_notes = row_count;
  delete from public.push_deliveries where updated_at < now() - interval '30 days';
  get diagnostics old_pushes = row_count;
  return jsonb_build_object('step_up_codes', codes, 'step_ups', checks, 'jobs', old_jobs,
                            'push_subscriptions', dead, 'stale_uploads', stale, 'daily_totals', rolled,
                            'analytics_events', old_events, 'notifications', old_notes, 'push_deliveries', old_pushes);
end $$;

-- 4. KPI figures (Super Admins of that church only) -------------------------------------------
-- One row per Lagos day. devotional_readers is how many people finished a devotional that day.
drop function public.kpi_daily(uuid, date, date);
create function public.kpi_daily(p_organization_id uuid, p_from date, p_to date)
returns table (
  day date, active_people integer, app_opens integer, installs integer,
  devotionals_opened integer, devotionals_finished integer, unexpected_signouts integer, admin_page_views integer,
  devotional_readers integer
)
language plpgsql stable security definer set search_path = '' as $$
declare
  through date;
begin
  if not private.has_role(p_organization_id, '{super_admin}') then
    raise exception 'only Super Admins see usage numbers' using errcode = '42501';
  end if;
  if p_to < p_from or p_to - p_from > 366 then
    raise exception 'pick at most a year' using errcode = '22023';
  end if;
  select rolled_through into through from public.analytics_rollup_state;
  return query
  with days as (select d::date as day from generate_series(p_from, p_to, interval '1 day') d),
  live as (
    select (e.occurred_at at time zone 'Africa/Lagos')::date as day, e.event,
           count(*)::integer as events, count(distinct e.profile_id)::integer as people
      from public.analytics_events e
     where e.organization_id = p_organization_id
       and e.occurred_at >= (greatest(p_from, coalesce(through + 1, p_from))::timestamp at time zone 'Africa/Lagos')
       and e.occurred_at < ((p_to + 1)::timestamp at time zone 'Africa/Lagos')
     group by 1, 2),
  rolled as (
    select a.day, a.event, a.events, a.people from public.analytics_daily a
     where a.organization_id = p_organization_id and through is not null
       and a.day between p_from and p_to and a.day <= through),
  ev as (select * from live union all select * from rolled),
  readers as (
    select r.read_on as day, count(*)::integer as n from public.devotional_readings r
     where r.organization_id = p_organization_id and r.read_on between p_from and p_to
     group by 1)
  select d.day,
         coalesce(sum(ev.people) filter (where ev.event = 'app.opened'), 0)::integer,
         coalesce(sum(ev.events) filter (where ev.event = 'app.opened'), 0)::integer,
         coalesce(sum(ev.events) filter (where ev.event = 'app.installed'), 0)::integer,
         coalesce(sum(ev.events) filter (where ev.event = 'devotional.opened'), 0)::integer,
         coalesce(sum(ev.events) filter (where ev.event = 'devotional.finished'), 0)::integer,
         coalesce(sum(ev.events) filter (where ev.event = 'session.unexpected_signout'), 0)::integer,
         coalesce(sum(ev.events) filter (where ev.event = 'admin.page_viewed'), 0)::integer,
         coalesce(max(r.n), 0)::integer
    from days d
    left join ev on ev.day = d.day
    left join readers r on r.day = d.day
   group by d.day
   order by d.day;
end $$;

-- Where things stand today. Adds, to the earlier figures:
--   readers_today        people who finished a devotional today (Lagos)
--   readers_last_7_days  people who finished one in the last 7 days, today included
--   people_on_streak     people whose current reading streak is at least one day
--   average_streak       their average current streak, in days
create or replace function public.kpi_snapshot(p_organization_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  today date := private.church_today();
  people integer;
  with_push integer;
  installed integer;
  readers_today integer;
  readers_week integer;
  on_streak integer;
  avg_streak numeric;
begin
  if not private.has_role(p_organization_id, '{super_admin}') then
    raise exception 'only Super Admins see usage numbers' using errcode = '42501';
  end if;
  select count(distinct p.id) into people
    from public.profiles p
    left join public.members m on m.id = p.member_id
   where p.user_id is not null
     and (m.organization_id = p_organization_id
          or exists (select 1 from public.user_roles ur where ur.profile_id = p.id and ur.organization_id = p_organization_id));
  select count(distinct p.id) into with_push
    from public.profiles p
    join public.push_subscriptions s on s.user_id = p.user_id
    left join public.members m on m.id = p.member_id
   where m.organization_id = p_organization_id
      or exists (select 1 from public.user_roles ur where ur.profile_id = p.id and ur.organization_id = p_organization_id);
  select count(distinct e.profile_id) into installed
    from public.analytics_events e
   where e.organization_id = p_organization_id and e.event = 'app.installed';

  select count(*) filter (where r.read_on = today), count(distinct r.profile_id) filter (where r.read_on > today - 7)
    into readers_today, readers_week
    from public.devotional_readings r
   where r.organization_id = p_organization_id and r.read_on > today - 7;
  -- A streak survives days with no devotional, so look back a month for anyone still on one.
  select count(*) filter (where s.current > 0), round(avg(s.current) filter (where s.current > 0), 1)
    into on_streak, avg_streak
    from (select (private.reading_streak(x.profile_id, today) ->> 'current')::integer as current
            from (select distinct r.profile_id from public.devotional_readings r
                   where r.organization_id = p_organization_id and r.read_on > today - 31) x) s;

  return jsonb_build_object(
    'people_with_login', people,
    'people_with_push', with_push,
    'push_opt_in_rate', case when people > 0 then round(with_push::numeric / people, 3) end,
    'people_installed', installed,
    'install_rate', case when people > 0 then round(installed::numeric / people, 3) end,
    'readers_today', readers_today,
    'readers_last_7_days', readers_week,
    'people_on_streak', on_streak,
    'average_streak', coalesce(avg_streak, 0));
end $$;

revoke all on function private.rollup_analytics(date) from public, anon, authenticated;
grant execute on function private.rollup_analytics(date) to service_role;
revoke all on function public.analytics_archive_next(integer, date),
  public.analytics_archive_done(date, bigint, bigint, text, integer, date) from public, anon, authenticated;
grant execute on function public.analytics_archive_next(integer, date),
  public.analytics_archive_done(date, bigint, bigint, text, integer, date) to service_role;
revoke all on function public.kpi_daily(uuid, date, date), public.kpi_snapshot(uuid) from public, anon;
grant execute on function public.kpi_daily(uuid, date, date), public.kpi_snapshot(uuid) to authenticated, service_role;

-- The copy to R2 runs after housekeeping has added up yesterday.
insert into public.job_schedules (key, kind, local_time) values ('analytics-archive', 'analytics.archive', '03:30')
on conflict (key) do nothing;
