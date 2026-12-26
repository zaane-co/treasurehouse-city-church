-- Daily totals, moving old events to R2, housekeeping and the KPI figures. Run with: npm run db:test
-- c1 Super Admin of church A, c2 pastor, c6 member (f6), c7 leader (f7); the all-f id is the server.

create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Africa/Lagos')::date $$;
create function pg_temp.at(days_ago integer) returns timestamptz language sql as $$
  select ((pg_temp.today() - days_ago) + time '12:00') at time zone 'Africa/Lagos' $$;

-- 100 days ago: three opens by one member, an install, and two devotionals opened by two people.
-- 10 days ago: one open. Old notifications of each kind.
insert into public.analytics_events (organization_id, profile_id, event, source, occurred_at) values
  ('a0000000-0000-4000-8000-000000000001', 'f6000000-0000-4000-8000-000000000001', 'app.opened', 'app', pg_temp.at(100)),
  ('a0000000-0000-4000-8000-000000000001', 'f6000000-0000-4000-8000-000000000001', 'app.opened', 'app', pg_temp.at(100)),
  ('a0000000-0000-4000-8000-000000000001', 'f6000000-0000-4000-8000-000000000001', 'app.opened', 'app', pg_temp.at(100)),
  ('a0000000-0000-4000-8000-000000000001', 'f6000000-0000-4000-8000-000000000001', 'app.installed', 'app', pg_temp.at(100)),
  ('a0000000-0000-4000-8000-000000000001', 'f6000000-0000-4000-8000-000000000001', 'devotional.opened', 'app', pg_temp.at(100)),
  ('a0000000-0000-4000-8000-000000000001', 'f7000000-0000-4000-8000-000000000001', 'devotional.opened', 'app', pg_temp.at(100)),
  ('a0000000-0000-4000-8000-000000000001', 'f6000000-0000-4000-8000-000000000001', 'app.opened', 'app', pg_temp.at(10));

insert into public.notifications (organization_id, profile_id, title, body, category, is_read, created_at) values
  ('a0000000-0000-4000-8000-000000000001', 'f6000000-0000-4000-8000-000000000001', 'test-old-read', 'x', 'announcements', true, now() - interval '100 days'),
  ('a0000000-0000-4000-8000-000000000001', 'f6000000-0000-4000-8000-000000000001', 'test-old-unread', 'x', 'announcements', false, now() - interval '100 days'),
  ('a0000000-0000-4000-8000-000000000001', 'f6000000-0000-4000-8000-000000000001', 'test-ancient', 'x', 'announcements', false, now() - interval '200 days'),
  ('a0000000-0000-4000-8000-000000000001', 'f6000000-0000-4000-8000-000000000001', 'test-recent-read', 'x', 'announcements', true, now() - interval '10 days');

-- Readings: f6 yesterday and today (a streak of 2), f7 today (1).
insert into public.devotional_readings (profile_id, read_on, organization_id, finished_at) values
  ('f6000000-0000-4000-8000-000000000001', pg_temp.today() - 1, 'a0000000-0000-4000-8000-000000000001', now() - interval '1 day'),
  ('f6000000-0000-4000-8000-000000000001', pg_temp.today(), 'a0000000-0000-4000-8000-000000000001', now()),
  ('f7000000-0000-4000-8000-000000000001', pg_temp.today(), 'a0000000-0000-4000-8000-000000000001', now());

insert into checks (name, uid, q, want, extra) values
-- Adding up the days
  ('nothing can be archived before the days are added up', 'ffffffff-ffff-ffff-ffff-ffffffffffff',
   $q$select (public.analytics_archive_next(5000, pg_temp.today()) is null)::int$q$, 1, '{}'),
  ('housekeeping adds up the days',                    'ffffffff-ffff-ffff-ffff-ffffffffffff',
   $q$select ((public.run_housekeeping() ->> 'daily_totals')::int > 0)::int$q$, 1, '{}'),
  ('up to yesterday',                                  null,
   $q$select (rolled_through = pg_temp.today() - 1)::int from public.analytics_rollup_state$q$, 1, '{}'),
  ('a day''s total counts events and people',          null,
   $q$select count(*) from public.analytics_daily where organization_id = 'a0000000-0000-4000-8000-000000000001'
      and day = pg_temp.today() - 100 and event = 'app.opened' and events = 3 and people = 1$q$, 1, '{}'),
  ('nobody reads the totals directly',                 'c1000000-0000-4000-8000-000000000001',
   $q$select count(*) from public.analytics_daily$q$, -1, '{}'),
  ('adding up again changes nothing',                  null,
   $q$select (private.rollup_analytics(pg_temp.today()) > 0)::int
           * (select count(*) from public.analytics_daily where organization_id = 'a0000000-0000-4000-8000-000000000001' and day = pg_temp.today() - 100 and event = 'app.opened' and events = 3)$q$, 1, '{}'),
-- Housekeeping
  ('read notifications go after 90 days, and all after 180', null,
   $q$select count(*) from public.notifications where title like 'test-%'$q$, 2, '{}'),
  ('the ones kept are the unread one and the recent one', null,
   $q$select count(*) from public.notifications where title in ('test-old-unread', 'test-recent-read')$q$, 2, '{}'),
-- Copying old events to R2
  ('only the server asks for files',                   'c1000000-0000-4000-8000-000000000001',
   $q$select (public.analytics_archive_next(5000, pg_temp.today()) is null)::int$q$, -1, '{}'),
  ('the oldest day comes first',                       'ffffffff-ffff-ffff-ffff-ffffffffffff',
   $q$select ((public.analytics_archive_next(5000, pg_temp.today()) ->> 'day')::date = pg_temp.today() - 100)::int$q$, 1, '{}'),
  ('with its events, but not the install',             'ffffffff-ffff-ffff-ffff-ffffffffffff',
   $q$select jsonb_array_length(public.analytics_archive_next(5000, pg_temp.today()) -> 'events')$q$, 5, '{}'),
  ('a file can be made smaller',                       'ffffffff-ffff-ffff-ffff-ffffffffffff',
   $q$select jsonb_array_length(public.analytics_archive_next(2, pg_temp.today()) -> 'events')$q$, 2, '{}'),
  ('a file name that does not match is refused',       'ffffffff-ffff-ffff-ffff-ffffffffffff',
   $q$with f as (select public.analytics_archive_next(5000, pg_temp.today()) j)
      select public.analytics_archive_done((j ->> 'day')::date, (j ->> 'first_id')::bigint, (j ->> 'last_id')::bigint, 'analytics/elsewhere.gz', 100, pg_temp.today()) from f$q$, -1, '{}'),
  ('a day that is too recent is refused',              'ffffffff-ffff-ffff-ffff-ffffffffffff',
   $q$select public.analytics_archive_done(pg_temp.today() - 10, 1, 2, format('analytics/%s/%s-1.ndjson.gz', to_char(pg_temp.today() - 10, 'YYYY/MM'), pg_temp.today() - 10), 100, pg_temp.today())$q$, -1, '{}'),
  ('once stored, the day''s events are removed',       'ffffffff-ffff-ffff-ffff-ffffffffffff',
   $q$with f as (select public.analytics_archive_next(5000, pg_temp.today()) j)
      select public.analytics_archive_done((j ->> 'day')::date, (j ->> 'first_id')::bigint, (j ->> 'last_id')::bigint, j ->> 'key', 300, pg_temp.today()) from f$q$, 5, '{}'),
  ('and the file is noted',                            null,
   $q$select count(*) from public.analytics_archives where day = pg_temp.today() - 100 and events = 5 and object_key like 'analytics/%.ndjson.gz'$q$, 1, '{}'),
  ('the install stays, for the install rate',          null,
   $q$select count(*) from public.analytics_events where organization_id = 'a0000000-0000-4000-8000-000000000001' and occurred_at = pg_temp.at(100)$q$, 1, '{}'),
  ('nothing else is old enough',                       'ffffffff-ffff-ffff-ffff-ffffffffffff',
   $q$select (public.analytics_archive_next(5000, pg_temp.today()) is null)::int$q$, 1, '{}'),
  ('a member cannot remove events',                    'c6000000-0000-4000-8000-000000000001',
   $q$select public.analytics_archive_done(pg_temp.today() - 100, 1, 2, 'x', 1, pg_temp.today())$q$, -1, '{}'),
-- The numbers still add up
  ('an archived day still shows in the numbers',       'c1000000-0000-4000-8000-000000000001',
   $q$select count(*) from public.kpi_daily('a0000000-0000-4000-8000-000000000001', pg_temp.today() - 100, pg_temp.today() - 100) k
      where k.active_people = 1 and k.app_opens = 3 and k.installs = 1 and k.devotionals_opened = 2$q$, 1, '{}'),
  ('a recent day too',                                 'c1000000-0000-4000-8000-000000000001',
   $q$select count(*) from public.kpi_daily('a0000000-0000-4000-8000-000000000001', pg_temp.today() - 10, pg_temp.today() - 10) k where k.app_opens = 1$q$, 1, '{}'),
  ('and today, from the events themselves',            'c6000000-0000-4000-8000-000000000001',
   $q$select public.track_events('[{"event":"app.opened"},{"event":"app.opened"}]')$q$, 2, '{}'),
  ('today counts two opens',                           'c1000000-0000-4000-8000-000000000001',
   $q$select count(*) from public.kpi_daily('a0000000-0000-4000-8000-000000000001', pg_temp.today(), pg_temp.today()) k where k.app_opens = 2 and k.active_people = 1$q$, 1, '{}'),
  ('devotional readers are counted each day',          'c1000000-0000-4000-8000-000000000001',
   $q$select sum(k.devotional_readers) * 10 + max(k.devotional_readers) from public.kpi_daily('a0000000-0000-4000-8000-000000000001', pg_temp.today() - 1, pg_temp.today()) k$q$, 32, '{}'),
  ('readers today',                                    'c1000000-0000-4000-8000-000000000001',
   $q$select (public.kpi_snapshot('a0000000-0000-4000-8000-000000000001') ->> 'readers_today')::int$q$, 2, '{}'),
  ('readers this week',                                'c1000000-0000-4000-8000-000000000001',
   $q$select (public.kpi_snapshot('a0000000-0000-4000-8000-000000000001') ->> 'readers_last_7_days')::int$q$, 2, '{}'),
  ('people on a streak',                               'c1000000-0000-4000-8000-000000000001',
   $q$select (public.kpi_snapshot('a0000000-0000-4000-8000-000000000001') ->> 'people_on_streak')::int$q$, 2, '{}'),
  ('their average streak (1.5 days)',                  'c1000000-0000-4000-8000-000000000001',
   $q$select ((public.kpi_snapshot('a0000000-0000-4000-8000-000000000001') ->> 'average_streak')::numeric * 10)::int$q$, 15, '{}'),
  ('installs are still counted',                       'c1000000-0000-4000-8000-000000000001',
   $q$select (public.kpi_snapshot('a0000000-0000-4000-8000-000000000001') ->> 'people_installed')::int$q$, 1, '{}'),
  ('a pastor does not see the figures',                'c2000000-0000-4000-8000-000000000001',
   $q$select (public.kpi_snapshot('a0000000-0000-4000-8000-000000000001') is not null)::int$q$, -1, '{}'),
  ('the copy to R2 is scheduled each night',           null,
   $q$select count(*) from public.job_schedules where key = 'analytics-archive' and kind = 'analytics.archive' and active$q$, 1, '{}');

-- The checks run as other roles, so they get the dates written in.
update checks set q = replace(replace(q, 'pg_temp.today()', format('%L::date', pg_temp.today())),
                              'pg_temp.at(100)', format('%L::timestamptz', pg_temp.at(100)));

insert into results (name, got, want)
select name, pg_temp.as_user(uid, q, extra), want from checks order by n;

select name, got, want, case when got = want then 'pass' else 'FAIL' end as result from results order by n;
