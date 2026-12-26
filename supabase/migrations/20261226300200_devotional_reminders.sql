-- Daily devotional reminders (roadmap 1.9, P24): a push at the time each person chose, with an
-- in-app copy for anyone without push. Never email (D4).
--
-- pg_cron runs queue_devotional_reminders() every half hour. For a church whose devotional for
-- today is approved, it picks the people whose time has come, writes each one an inbox copy and
-- queues 'devotional.remind' jobs of up to 100 devices for the jobs worker (0.16).
--   * Times are Lagos time, on the hour or half hour. Nobody chose one: 06:00.
--   * One reminder a day each: the inbox copy is the record of it (unique per person and day), so
--     running twice sends nothing twice.
--   * A devotional approved late still reminds people whose time was in the last 2 hours. After
--     that the day is skipped, not sent at an odd hour.
--   * Left out: people who turned Devotional off, and people who already opened today's.
--   * The inbox keeps only the newest reminder, so a year of mornings doesn't bury other messages.
--   * 5 jobs (500 devices) a minute: one worker call runs every job that is due, and has about 2 s
--     of CPU on the free plan, roughly 600 encrypted pushes.

alter table public.notification_preferences
  add column remind_at time,
  add constraint notification_preferences_remind_at check (remind_at is null or (
    category = 'devotional' and remind_at between '04:00' and '22:00'
    and extract(minute from remind_at) in (0, 30) and extract(second from remind_at) = 0));

alter table public.notifications add column devotional_date date;
create unique index notifications_devotional_day_key on public.notifications (profile_id, devotional_date)
  where devotional_date is not null;

-- Today's devices, one row each. Yesterday's are cleared on the next run.
create table public.devotional_pushes (
  day date not null,
  subscription_id uuid not null references public.push_subscriptions(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  job_id uuid references public.jobs(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  status_code integer,
  attempts integer not null default 0,
  primary key (day, subscription_id)
);
create index devotional_pushes_job_idx on public.devotional_pushes (job_id);
create index devotional_pushes_subscription_idx on public.devotional_pushes (subscription_id);
alter table public.devotional_pushes enable row level security;
revoke all on public.devotional_pushes from anon, authenticated;
grant all on public.devotional_pushes to service_role;

create or replace function public.set_devotional_reminder_time(p_time time) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.current_profile_id();
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if p_time is null then raise exception 'choose a time' using errcode = '22023'; end if;
  insert into public.notification_preferences (profile_id, category, remind_at)
  values (me, 'devotional', p_time)
  on conflict (profile_id, category) do update set remind_at = excluded.remind_at, updated_at = now();
end $$;

-- Returns how many people were reminded. p_now is there for the tests.
create or replace function private.queue_devotional_reminders(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  local_now timestamp := p_now at time zone 'Africa/Lagos';
  today date := local_now::date;
  d record;
  n integer;
  total integer := 0;
  new_job uuid;
  batch integer := 0;
begin
  delete from public.devotional_pushes where day < today;
  for d in
    select id, organization_id, topic, memory_verse_ref from public.devotionals
     where status = 'approved' and devotional_date = today
  loop
    with chosen as (
      select p.id, p.member_id
        from public.profiles p
        left join public.members m on m.id = p.member_id
        left join public.notification_preferences np on np.profile_id = p.id and np.category = 'devotional'
       where p.user_id is not null
         and (m.id is null or m.membership_status in ('visitor', 'active'))
         and (m.organization_id = d.organization_id
              or exists (select 1 from public.user_roles ur where ur.profile_id = p.id and ur.organization_id = d.organization_id))
         and coalesce(np.enabled, true)
         and today + coalesce(np.remind_at, '06:00') <= local_now
         and today + coalesce(np.remind_at, '06:00') > local_now - interval '2 hours'
         and not exists (
           select 1 from public.analytics_events e
            where e.profile_id = p.id and e.event in ('devotional.opened', 'devotional.finished')
              and e.received_at >= today::timestamp at time zone 'Africa/Lagos'
              and e.props ->> 'devotional_id' = d.id::text)
    ), told as (
      insert into public.notifications (organization_id, profile_id, member_id, title, body, category, devotional_date)
      select d.organization_id, c.id, c.member_id, 'Today''s devotional',
             d.topic || coalesce(' · ' || nullif(btrim(d.memory_verse_ref), ''), ''), 'devotional', today
        from chosen c
      on conflict (profile_id, devotional_date) where devotional_date is not null do nothing
      returning profile_id
    ), devices as (
      insert into public.devotional_pushes (day, subscription_id, organization_id)
      select today, s.id, d.organization_id
        from told
        join public.profiles p on p.id = told.profile_id
        join public.push_subscriptions s on s.user_id = p.user_id
      on conflict do nothing
    )
    select count(*) into n from told;
    total := total + n;

    delete from public.notifications old
     where old.organization_id = d.organization_id and old.devotional_date < today
       and exists (select 1 from public.notifications new where new.profile_id = old.profile_id and new.devotional_date = today);

    while exists (select 1 from public.devotional_pushes
                   where day = today and organization_id = d.organization_id and job_id is null) loop
      insert into public.jobs (organization_id, kind, payload, run_at)
      values (d.organization_id, 'devotional.remind', jsonb_build_object('devotional_id', d.id), p_now + batch / 5 * interval '1 minute')
      returning id into new_job;
      batch := batch + 1;
      update public.devotional_pushes set job_id = new_job
       where day = today and subscription_id in (
         select subscription_id from public.devotional_pushes
          where day = today and organization_id = d.organization_id and job_id is null
          order by subscription_id limit 100);
    end loop;
  end loop;
  return total;
end $$;

-- What one job still has to send. Checked again at sending time: a devotional a pastor has just
-- taken down is not announced.
create or replace function public.prepare_devotional_pushes(p_job_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  d record;
begin
  perform private.require_server();
  select dv.topic, dv.memory_verse_ref, dv.devotional_date into d
    from public.jobs j join public.devotionals dv on dv.id = (j.payload ->> 'devotional_id')::uuid
   where j.id = p_job_id and dv.status = 'approved';
  if not found then return jsonb_build_object('skip', 'not approved any more'); end if;
  return jsonb_build_object(
    'title', 'Today''s devotional',
    'body', d.topic || coalesce(' · ' || nullif(btrim(d.memory_verse_ref), ''), ''),
    'url', '/app/devotional/' || d.devotional_date,
    'tag', 'devotional',
    'pushes', coalesce((
      select jsonb_agg(jsonb_build_object('subscription_id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
        from public.devotional_pushes dp join public.push_subscriptions s on s.id = dp.subscription_id
       where dp.job_id = p_job_id and dp.status = 'pending'), '[]'::jsonb));
end $$;

-- One device's result, by the same rules as record_push (0.17).
create or replace function public.record_devotional_push(p_job_id uuid, p_subscription_id uuid, p_status_code integer)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  result text;
begin
  perform private.require_server();
  if p_status_code in (404, 410) then
    delete from public.push_subscriptions where id = p_subscription_id;
    return 'gone';
  end if;
  update public.devotional_pushes
     set attempts = attempts + 1, status_code = p_status_code,
         status = case when p_status_code between 200 and 299 then 'sent'
                       when (p_status_code = 429 or p_status_code = 0 or p_status_code >= 500) and attempts + 1 < 3 then 'pending'
                       else 'failed' end
   where job_id = p_job_id and subscription_id = p_subscription_id
  returning status into result;
  if result = 'sent' then
    update public.push_subscriptions set last_used_at = now(), failures = 0 where id = p_subscription_id;
  elsif result is not null then
    update public.push_subscriptions set failures = failures + 1 where id = p_subscription_id;
  end if;
  return result;
end $$;

revoke all on function public.set_devotional_reminder_time(time) from public, anon;
grant execute on function public.set_devotional_reminder_time(time) to authenticated;
revoke all on function private.queue_devotional_reminders(timestamptz) from public, anon, authenticated;
revoke all on function public.prepare_devotional_pushes(uuid), public.record_devotional_push(uuid, uuid, integer)
  from public, anon, authenticated;
grant execute on function public.prepare_devotional_pushes(uuid), public.record_devotional_push(uuid, uuid, integer) to service_role;

-- Lagos is a whole number of hours from UTC, so half hours line up.
select cron.schedule('devotional-reminders', '*/30 * * * *', 'select private.queue_devotional_reminders()');
