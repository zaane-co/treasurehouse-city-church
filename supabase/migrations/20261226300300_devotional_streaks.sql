-- Reading streaks (roadmap 1.9, PRD 3.1): how many days in a row a person has finished a devotional.
--
-- One row per person per day read, kept for good: usage events (0.20) are cleared after 13 months.
-- What counts:
--   * A day counts when the person finishes any devotional that day, in Lagos time.
--   * Until 03:00 the day before's devotional still counts for the day before, for late readers.
--   * A day with no devotional, or one approved after its day was over, never breaks a streak.
--   * Today never breaks a streak until it is over.
--   * A reading finished offline counts for the day it was read, if it arrives within 30 days.
-- A person sees only their own streak. Nobody reads who read what: the table is server only.

create table public.devotional_readings (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  read_on date not null,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  devotional_id uuid references public.devotionals(id) on delete set null,
  finished_at timestamptz not null,
  recorded_at timestamptz not null default now(),
  primary key (profile_id, read_on)
);
create index devotional_readings_org_day_idx on public.devotional_readings (organization_id, read_on);
create index devotional_readings_devotional_idx on public.devotional_readings (devotional_id);
alter table public.devotional_readings enable row level security;
revoke all on public.devotional_readings from anon, authenticated;
grant all on public.devotional_readings to service_role;

-- Saves one finished reading. Saving it again changes nothing, so the app can safely resend.
-- p_now is there for the tests.
create or replace function private.record_reading(
  p_profile_id uuid, p_devotional_id uuid, p_at timestamptz, p_now timestamptz default now()
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  d record;
  finished timestamptz := least(coalesce(p_at, p_now), p_now); -- a phone clock can run ahead
  local_finished timestamp := finished at time zone 'Africa/Lagos';
  day date := local_finished::date;
begin
  -- It may have been taken down since it was read: the reading still counts.
  select id, organization_id, devotional_date into d from public.devotionals
   where id = p_devotional_id and devotional_date <= (p_now at time zone 'Africa/Lagos')::date;
  if not found then raise exception 'no such devotional' using errcode = 'P0002'; end if;
  if finished < p_now - interval '30 days' then
    raise exception 'read too long ago to count' using errcode = '22023';
  end if;
  if local_finished::time < '03:00' and d.devotional_date = day - 1 then day := d.devotional_date; end if;
  day := greatest(day, d.devotional_date); -- nobody reads one before its day: that clock runs behind

  insert into public.devotional_readings (profile_id, read_on, organization_id, devotional_id, finished_at)
  values (p_profile_id, day, d.organization_id, d.id, finished)
  on conflict (profile_id, read_on) do nothing;
  if found then
    insert into public.analytics_events (organization_id, profile_id, event, source, props, occurred_at)
    values (d.organization_id, p_profile_id, 'devotional.finished', 'app', jsonb_build_object('devotional_id', d.id), finished);
  end if;
end $$;

-- {current, longest, read_today, days}: days are the ones read in the last two weeks.
create or replace function private.reading_streak(p_profile_id uuid, p_today date) returns jsonb
language sql stable security definer set search_path = '' as $$
  with mine as (
    select read_on, organization_id from public.devotional_readings where profile_id = p_profile_id
  ), days as (
    select read_on as day, true as was_read from mine
    union all
    -- Days this person could have read and didn't.
    select d.devotional_date, false from public.devotionals d
     where d.organization_id = (select organization_id from mine order by read_on desc limit 1)
       and d.status = 'approved'
       and (d.approved_at at time zone 'Africa/Lagos')::date <= d.devotional_date
       and d.devotional_date > (select min(read_on) from mine)
       and d.devotional_date < p_today
       and not exists (select 1 from mine where read_on = d.devotional_date)
  ), marked as (
    select was_read, count(*) filter (where not was_read) over (order by day) as missed from days
  ), runs as (
    select missed, count(*) filter (where was_read) as length from marked group by missed
  )
  select jsonb_build_object(
    'current', coalesce((select length from runs order by missed desc limit 1), 0),
    'longest', coalesce((select max(length) from runs), 0),
    'read_today', exists (select 1 from mine where read_on = p_today),
    'days', coalesce((select jsonb_agg(read_on order by read_on) from mine where read_on > p_today - 14), '[]'::jsonb))
$$;

create or replace function public.my_reading_streak() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := private.current_profile_id();
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  return private.reading_streak(me, private.church_today());
end $$;

-- The app calls this at the end of a devotional; p_at is when it was finished on the phone.
create or replace function public.finish_devotional(p_devotional_id uuid, p_at timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.current_profile_id();
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if not exists (select 1 from public.devotionals d where d.id = p_devotional_id and private.in_org(d.organization_id)) then
    raise exception 'no such devotional' using errcode = 'P0002';
  end if;
  perform private.record_reading(me, p_devotional_id, p_at);
  return private.reading_streak(me, private.church_today());
end $$;

revoke all on function private.record_reading(uuid, uuid, timestamptz, timestamptz), private.reading_streak(uuid, date)
  from public, anon, authenticated;
revoke all on function public.my_reading_streak(), public.finish_devotional(uuid, timestamptz) from public, anon;
grant execute on function public.my_reading_streak(), public.finish_devotional(uuid, timestamptz) to authenticated;
