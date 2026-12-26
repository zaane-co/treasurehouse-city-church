-- Usage tracking (roadmap 0.20). Run with: npm run db:test

insert into checks (name, uid, q, want, extra) values
  ('a member''s app events are kept',              'c6000000-0000-4000-8000-000000000001',
   $q$select public.track_events('[{"event":"app.opened","props":{"standalone":true}},{"event":"devotional.opened","props":{"devotional_id":"x"}},{"event":"devotional.finished"}]')$q$, 3, '{}'),
  ('a dashboard page view is kept',                'c1000000-0000-4000-8000-000000000001',
   $q$select public.track_events('[{"event":"admin.page_viewed","props":{"path":"/admin/members"}}]', 'admin')$q$, 1, '{}'),
  ('unknown events are skipped, not stored',       'c6000000-0000-4000-8000-000000000001',
   $q$select public.track_events('[{"event":"member.typed_password"},{"event":"app.opened"}]')$q$, 1, '{}'),
  ('large details are dropped',                    'c6000000-0000-4000-8000-000000000001',
   $q$select count(*) from (select public.track_events(jsonb_build_array(jsonb_build_object('event', 'app.opened', 'props', jsonb_build_object('x', repeat('a', 600)))))) x$q$, 1, '{}'),
  ('more than 25 at a time is refused',            'c6000000-0000-4000-8000-000000000001',
   $q$select public.track_events((select jsonb_agg(jsonb_build_object('event', 'app.opened')) from generate_series(1, 26)))$q$, -1, '{}'),
  ('nobody can claim to be the server',            'c6000000-0000-4000-8000-000000000001',
   $q$select public.track_events('[{"event":"app.opened"}]', 'server')$q$, -1, '{}'),
  ('a signed-out visitor cannot send events',      '00000000-0000-0000-0000-000000000000',
   $q$select public.track_events('[{"event":"app.opened"}]')$q$, -1, '{}'),
  ('nobody can read raw events',                   'c1000000-0000-4000-8000-000000000001', $q$select count(*) from public.analytics_events$q$, -1, '{}'),
  ('nobody can write events directly',             'c6000000-0000-4000-8000-000000000001',
   $q$with x as (insert into public.analytics_events (event, source, occurred_at) values ('app.opened', 'app', now()) returning 1) select count(*) from x$q$, -1, '{}'),
  ('a member cannot see the numbers',              'c6000000-0000-4000-8000-000000000001',
   $q$select count(*) from public.kpi_daily('a0000000-0000-4000-8000-000000000001', current_date - 1, current_date)$q$, -1, '{}'),
  ('nor a pastor',                                 'c2000000-0000-4000-8000-000000000001',
   $q$select (public.kpi_snapshot('a0000000-0000-4000-8000-000000000001') is not null)::int$q$, -1, '{}'),
  ('nor another church''s super admin',            'c8000000-0000-4000-8000-000000000001',
   $q$select count(*) from public.kpi_daily('a0000000-0000-4000-8000-000000000001', current_date - 1, current_date)$q$, -1, '{}'),
  ('a super admin sees one row a day',             'c1000000-0000-4000-8000-000000000001',
   $q$select count(*) from public.kpi_daily('a0000000-0000-4000-8000-000000000001', current_date - 6, current_date)$q$, 7, '{}'),
  ('today counts one active member and three opens','c1000000-0000-4000-8000-000000000001',
   $q$select count(*) from public.kpi_daily('a0000000-0000-4000-8000-000000000001', (now() at time zone 'Africa/Lagos')::date, (now() at time zone 'Africa/Lagos')::date) k
      where k.active_people = 1 and k.app_opens = 3 and k.devotionals_opened = 1 and k.devotionals_finished = 1 and k.admin_page_views = 1$q$, 1, '{}'),
  ('the snapshot counts the people with a login',  'c1000000-0000-4000-8000-000000000001',
   $q$select (public.kpi_snapshot('a0000000-0000-4000-8000-000000000001') ->> 'people_with_login')::int$q$, 7, '{}');

insert into results (name, got, want)
select name, pg_temp.as_user(uid, q, extra), want from checks order by n;

insert into results (name, got, want)
select 'events belong to the sender and their church', count(*), 5 from public.analytics_events
 where profile_id = 'f6000000-0000-4000-8000-000000000001' and organization_id = 'a0000000-0000-4000-8000-000000000001' and source = 'app';
insert into results (name, got, want)
select 'the oversized details were replaced with nothing', count(*), 0 from public.analytics_events where length(props::text) > 500;
-- A wrong clock on the phone doesn't move events to another day
select set_config('request.jwt.claims', '{"sub":"c6000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
select public.track_events('[{"event":"app.installed","at":"2020-01-01T00:00:00Z","props":{"platform":"android"}}]');
reset role;
select set_config('request.jwt.claims', '', true);
insert into results (name, got, want)
select 'a time days off is set to now', count(*), 1 from public.analytics_events
 where event = 'app.installed' and occurred_at > now() - interval '1 minute';

-- A date that can't be real is kept as now, and the rest of the batch is still saved
select set_config('request.jwt.claims', '{"sub":"c6000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
select public.track_events(jsonb_build_array(
  jsonb_build_object('event', 'devotional.opened', 'at', to_char((now() - interval '3 days') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'props', '{"date":"opened-3"}'::jsonb),
  jsonb_build_object('event', 'app.opened', 'at', '2026-13-45T99:99:00Z', 'props', '{"date":"bad"}'::jsonb),
  jsonb_build_object('event', 'app.opened', 'at', to_char((now() - interval '2 hours') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'props', '{"date":"two-hours"}'::jsonb)));
reset role;
select set_config('request.jwt.claims', '', true);
insert into results (name, got, want)
select 'an event 3 days old is set to now', count(*), 1 from public.analytics_events
 where props ->> 'date' = 'opened-3' and occurred_at > now() - interval '1 minute';
insert into results (name, got, want)
select 'an impossible date is kept as now, without failing the rest', count(*), 1 from public.analytics_events
 where props ->> 'date' = 'bad' and occurred_at > now() - interval '1 minute';
insert into results (name, got, want)
select 'an event two hours old keeps its time', count(*), 1 from public.analytics_events
 where props ->> 'date' = 'two-hours' and occurred_at < now() - interval '1 hour';

select name, got, want, case when got = want then 'pass' else 'FAIL' end as result from results order by n;
