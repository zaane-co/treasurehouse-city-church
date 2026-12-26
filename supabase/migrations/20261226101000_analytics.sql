-- Usage tracking (roadmap 0.20, P21).
--
-- The member app and the dashboard send small batches of events to /api/events, which records
-- them as the signed-in person through track_events(). Only names on the list below are kept, and
-- each event's details (props) are a small object with no personal data: ids and states, never
-- names, emails or free text.
--
-- Super Admins read the numbers through kpi_daily() and kpi_snapshot(); nobody reads raw events
-- from the app. Days are Lagos days (D7). Events are kept 13 months (housekeeping).

create table public.analytics_events (
  id bigint generated always as identity primary key,
  organization_id uuid references public.organizations(id) on delete cascade,
  profile_id uuid references public.profiles(id) on delete set null,
  event text not null check (event ~ '^[a-z_]+\.[a-z_]+$'),
  source text not null check (source in ('app', 'admin', 'server')),
  props jsonb not null default '{}' check (jsonb_typeof(props) = 'object' and length(props::text) <= 500),
  occurred_at timestamptz not null,
  received_at timestamptz not null default now()
);
create index analytics_events_org_time_idx on public.analytics_events (organization_id, occurred_at);
create index analytics_events_event_idx on public.analytics_events (event, occurred_at);
create index analytics_events_profile_idx on public.analytics_events (profile_id, received_at desc);

alter table public.analytics_events enable row level security;
revoke all on public.analytics_events from anon, authenticated;
grant all on public.analytics_events to service_role;

-- The events we keep. Adding one is a migration, so nothing unplanned is collected.
create or replace function private.analytics_event_names() returns text[]
language sql immutable set search_path = '' as $$
  select array[
    'app.opened',                     -- {standalone: bool}
    'app.installed',                  -- {platform: 'ios'|'android'|'desktop'}
    'install.prompt_shown',           -- {platform}
    'install.prompt_answered',        -- {accepted: bool}
    'notifications.permission',       -- {state: 'granted'|'denied'|'default'}
    'notifications.category_changed', -- {category, enabled: bool}
    'push.opened',                    -- {tag}
    'devotional.opened',              -- {devotional_id}
    'devotional.finished',            -- {devotional_id}
    'session.unexpected_signout',     -- {} sent after signing back in
    'offline.queue_sent',             -- {count}
    'admin.page_viewed'               -- {path} without query
  ]
$$;

-- Records up to 25 events for the signed-in person. Unknown names are skipped, not refused, so
-- an old app version can't break; times more than a day off are set to now. Returns how many were
-- kept. At most 300 an hour each.
create or replace function public.track_events(p_events jsonb, p_source text default 'app') returns integer
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.current_profile_id();
  org uuid;
  kept integer;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if p_source not in ('app', 'admin') then raise exception 'unknown source' using errcode = '22023'; end if;
  if jsonb_typeof(p_events) <> 'array' or jsonb_array_length(p_events) > 25 then
    raise exception 'send at most 25 events at a time' using errcode = '22023';
  end if;
  if (select count(*) from public.analytics_events where profile_id = me and received_at > now() - interval '1 hour') >= 300 then
    return 0;
  end if;
  select coalesce(
    (select m.organization_id from public.members m where m.id = private.current_member_id()),
    (select ur.organization_id from public.user_roles ur where ur.profile_id = me order by ur.role limit 1))
    into org;

  insert into public.analytics_events (organization_id, profile_id, event, source, props, occurred_at)
  select org, me, e ->> 'event', p_source,
         case when jsonb_typeof(e -> 'props') = 'object' and length((e -> 'props')::text) <= 500 then e -> 'props' else '{}' end,
         case when (e ->> 'at') ~ '^\d{4}-\d\d-\d\dT' and abs(extract(epoch from (now() - (e ->> 'at')::timestamptz))) < 86400
              then (e ->> 'at')::timestamptz else now() end
    from jsonb_array_elements(p_events) e
   where jsonb_typeof(e) = 'object' and (e ->> 'event') = any(private.analytics_event_names());
  get diagnostics kept = row_count;
  return kept;
end $$;

-- One row per Lagos day: people who opened the app, opens, installs, devotionals opened and
-- finished, unexpected sign-outs, dashboard page views. Super Admins of that church only.
create or replace function public.kpi_daily(p_organization_id uuid, p_from date, p_to date)
returns table (
  day date, active_people integer, app_opens integer, installs integer,
  devotionals_opened integer, devotionals_finished integer, unexpected_signouts integer, admin_page_views integer
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_role(p_organization_id, '{super_admin}') then
    raise exception 'only Super Admins see usage numbers' using errcode = '42501';
  end if;
  if p_to < p_from or p_to - p_from > 366 then
    raise exception 'pick at most a year' using errcode = '22023';
  end if;
  return query
  with days as (select d::date as day from generate_series(p_from, p_to, interval '1 day') d),
  ev as (
    select (e.occurred_at at time zone 'Africa/Lagos')::date as day, e.event, e.profile_id
      from public.analytics_events e
     where e.organization_id = p_organization_id
       and e.occurred_at >= (p_from::timestamp at time zone 'Africa/Lagos')
       and e.occurred_at < ((p_to + 1)::timestamp at time zone 'Africa/Lagos'))
  select d.day,
         count(distinct ev.profile_id) filter (where ev.event = 'app.opened')::integer,
         count(*) filter (where ev.event = 'app.opened')::integer,
         count(*) filter (where ev.event = 'app.installed')::integer,
         count(*) filter (where ev.event = 'devotional.opened')::integer,
         count(*) filter (where ev.event = 'devotional.finished')::integer,
         count(*) filter (where ev.event = 'session.unexpected_signout')::integer,
         count(*) filter (where ev.event = 'admin.page_viewed')::integer
    from days d left join ev on ev.day = d.day
   group by d.day
   order by d.day;
end $$;

-- Where things stand today: people with a login, how many can get push, and the opt-in rate.
create or replace function public.kpi_snapshot(p_organization_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  people integer;
  with_push integer;
  installed integer;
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
  return jsonb_build_object(
    'people_with_login', people,
    'people_with_push', with_push,
    'push_opt_in_rate', case when people > 0 then round(with_push::numeric / people, 3) end,
    'people_installed', installed,
    'install_rate', case when people > 0 then round(installed::numeric / people, 3) end);
end $$;

revoke all on function public.track_events(jsonb, text), public.kpi_daily(uuid, date, date), public.kpi_snapshot(uuid)
  from public, anon;
grant execute on function public.track_events(jsonb, text), public.kpi_daily(uuid, date, date), public.kpi_snapshot(uuid)
  to authenticated, service_role;
revoke all on function private.analytics_event_names() from public, anon;
grant execute on function private.analytics_event_names() to authenticated, service_role;

-- Housekeeping also drops usage events older than 13 months.
create or replace function public.run_housekeeping() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  codes integer;
  checks integer;
  old_jobs integer;
  dead integer;
  stale integer;
  old_events integer;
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
  delete from public.analytics_events where occurred_at < now() - interval '13 months';
  get diagnostics old_events = row_count;
  return jsonb_build_object('step_up_codes', codes, 'step_ups', checks, 'jobs', old_jobs,
                            'push_subscriptions', dead, 'stale_uploads', stale, 'analytics_events', old_events);
end $$;
