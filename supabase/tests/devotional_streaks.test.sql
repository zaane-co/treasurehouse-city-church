-- Reading streak tests (roadmap 1.9): which day a reading counts for, and what breaks a streak.
-- Run with: npm run db:test

create function pg_temp.t(days integer) returns date language sql stable as $$
  select (now() at time zone 'Africa/Lagos')::date + days
$$;
create function pg_temp.at(days integer, at_time time) returns timestamptz language sql stable as $$
  select (pg_temp.t(days) + at_time) at time zone 'Africa/Lagos'
$$;
create function pg_temp.dev(days integer) returns uuid language sql stable security definer as $$
  select id from public.devotionals where organization_id = 'a0000000-0000-4000-8000-000000000001' and devotional_date = pg_temp.t(days)
$$;
-- The member finishes the devotional of one day at another day and time; it reaches the server later.
create function pg_temp.finish(dev integer, days integer, at_time time, arrives integer default null) returns bigint language sql as $$
  select count(*) from (select private.record_reading('f6000000-0000-4000-8000-000000000001', pg_temp.dev(dev),
    pg_temp.at(days, at_time), pg_temp.at(coalesce(arrives, days), '23:59'))) x
$$;
create function pg_temp.streak(days integer, part text) returns bigint language sql stable as $$
  select (private.reading_streak('f6000000-0000-4000-8000-000000000001', pg_temp.t(days)) ->> part)::bigint
$$;

-- Approved now, so on time for today and later. None on day 3; day 5 is still waiting for approval.
insert into public.devotionals (organization_id, devotional_date, status, topic, memory_verse_ref, memory_verse_text, bible_reading, exhortation, prayer_point)
select 'a0000000-0000-4000-8000-000000000001', pg_temp.t(i), case i when 5 then 'review' else 'approved' end, 'Day ' || i, 'r', 'v', 'b', 'e', 'p'
  from generate_series(-1, 12) i where i <> 3;
insert into public.devotionals (id, organization_id, devotional_date, status, topic, memory_verse_ref, memory_verse_text, bible_reading, exhortation, prayer_point) values
  ('db000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', pg_temp.t(0), 'approved', 'Church B', 'r', 'v', 'b', 'e', 'p');

insert into checks (name, uid, q, want) values
-- Through the app, today
  ('someone new has no streak',                       'c6000000-0000-4000-8000-000000000001', $q$select (public.my_reading_streak() ->> 'current')::int$q$, 0),
  ('finishing today''s makes it 1',                   'c6000000-0000-4000-8000-000000000001', $q$select (public.finish_devotional(pg_temp.dev(0)) ->> 'current')::int$q$, 1),
  ('... and is read today',                           'c6000000-0000-4000-8000-000000000001', $q$select count(*) where (public.my_reading_streak() ->> 'read_today')::boolean$q$, 1),
  ('sending it again changes nothing',                'c6000000-0000-4000-8000-000000000001', $q$select (public.finish_devotional(pg_temp.dev(0)) ->> 'current')::int$q$, 1),
  ('... and it is recorded as one event',             null, $q$select count(*) from public.analytics_events where profile_id = 'f6000000-0000-4000-8000-000000000001' and event = 'devotional.finished' and props ->> 'devotional_id' = pg_temp.dev(0)::text$q$, 1),
  ('someone else''s streak is their own',             'c7000000-0000-4000-8000-000000000001', $q$select (public.my_reading_streak() ->> 'current')::int$q$, 0),
  ('staff can finish one too',                        'c5000000-0000-4000-8000-000000000001', $q$select (public.finish_devotional(pg_temp.dev(0)) ->> 'current')::int$q$, 1),
-- Refused
  ('tomorrow''s cannot be finished yet',              'c6000000-0000-4000-8000-000000000001', $q$select (public.finish_devotional(pg_temp.dev(1)) ->> 'current')::int$q$, -1),
  ('another church''s cannot',                        'c6000000-0000-4000-8000-000000000001', $q$select (public.finish_devotional('db000000-0000-4000-8000-000000000001') ->> 'current')::int$q$, -1),
  ('nor one that doesn''t exist',                     'c6000000-0000-4000-8000-000000000001', $q$select (public.finish_devotional(gen_random_uuid()) ->> 'current')::int$q$, -1),
  ('nor one read over 30 days ago',                   'c7000000-0000-4000-8000-000000000001', $q$select (public.finish_devotional(pg_temp.dev(-1), now() - interval '31 days') ->> 'current')::int$q$, -1),
  ('signed out: nothing to finish',                   '00000000-0000-0000-0000-000000000000', $q$select (public.finish_devotional(gen_random_uuid()) ->> 'current')::int$q$, -1),
  ('signed out: no streak',                           '00000000-0000-0000-0000-000000000000', $q$select (public.my_reading_streak() ->> 'current')::int$q$, -1),
  ('members can''t read the table',                   'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.devotional_readings$q$, -1),
  ('nor can a Super Admin',                           'c1000000-0000-4000-8000-000000000001', $q$select count(*) from public.devotional_readings$q$, -1),
  ('nobody signed in can record for others',          'c1000000-0000-4000-8000-000000000001', $q$select count(*) from (select private.record_reading('f6000000-0000-4000-8000-000000000001', pg_temp.dev(0), now())) x$q$, -1),
  ('... or look up others',                           'c1000000-0000-4000-8000-000000000001', $q$select count(private.reading_streak('f6000000-0000-4000-8000-000000000001', pg_temp.t(0)))$q$, -1),
-- The next days
  ('day 1, not read yet: still 1',                    null, $q$select pg_temp.streak(1, 'current')$q$, 1),
  ('day 1 read',                                     null, $q$select pg_temp.finish(1, 1, '06:10')$q$, 1),
  ('... 2 in a row',                                    null, $q$select pg_temp.streak(1, 'current')$q$, 2),
  ('day 2''s, finished at 00:40, counts for day 2',     null, $q$select pg_temp.finish(2, 3, '00:40')$q$, 1),
  ('... 3 in a row',                                    null, $q$select pg_temp.streak(3, 'current')$q$, 3),
  ('day 3 had none; day 4 read',                  null, $q$select pg_temp.finish(4, 4, '21:00')$q$, 1),
  ('... 4 in a row',                                    null, $q$select pg_temp.streak(4, 'current')$q$, 4),
  ('day 5 was never approved: still 4 on day 6',      null, $q$select pg_temp.streak(6, 'current')$q$, 4),
  ('day 6 missed: back to 0 on day 7',                null, $q$select pg_temp.streak(7, 'current')$q$, 0),
  ('... but the longest stays 4',                     null, $q$select pg_temp.streak(7, 'longest')$q$, 4),
  ('read offline on day 6, sent on day 8: counts',    null, $q$select pg_temp.finish(6, 6, '07:00', 8)$q$, 1),
  ('... so on day 7 it is 5 after all',               null, $q$select pg_temp.streak(7, 'current')$q$, 5),
  ('a past one read on day 7 counts for day 7',         null, $q$select pg_temp.finish(4, 7, '12:00')$q$, 1),
  ('... 6 in a row',                                    null, $q$select pg_temp.streak(7, 'current')$q$, 6),
  ('day 6''s at 03:30 on day 8 is not day 7''s',        null, $q$select pg_temp.finish(6, 8, '03:30')$q$, 1),
  ('... 7 in a row',                                    null, $q$select pg_temp.streak(8, 'current')$q$, 7),
  ('a phone clock a day behind counts for its day',     null, $q$select pg_temp.finish(9, 8, '10:00', 9)$q$, 1),
  ('... 8 in a row',                                    null, $q$select pg_temp.streak(9, 'current')$q$, 8),
  ('a phone clock days ahead counts for today',       null, $q$select count(*) from (select private.record_reading('f6000000-0000-4000-8000-000000000001', pg_temp.dev(10), pg_temp.at(15, '10:00'), pg_temp.at(10, '08:00'))) x$q$, 1),
  ('... 9 in a row',                                  null, $q$select pg_temp.streak(10, 'current')$q$, 9),
  ('... and the days read come with it',              null, $q$select jsonb_array_length(private.reading_streak('f6000000-0000-4000-8000-000000000001', pg_temp.t(10)) -> 'days')$q$, 9),
-- Taken down, and approved too late
  ('day 11 taken down before it was missed',          null, $q$with x as (update public.devotionals set status = 'draft' where id = pg_temp.dev(11) returning 1) select count(*) from x$q$, 1),
  ('... doesn''t break it on day 12',                 null, $q$select pg_temp.streak(12, 'current')$q$, 9),
  ('the leader reads today''s',                       'c7000000-0000-4000-8000-000000000001', $q$select (public.finish_devotional(pg_temp.dev(0)) ->> 'current')::int$q$, 1),
  ('... and had read two days ago',                   null, $q$with x as (insert into public.devotional_readings (profile_id, read_on, organization_id, finished_at) values ('f7000000-0000-4000-8000-000000000001', pg_temp.t(-2), 'a0000000-0000-4000-8000-000000000001', now()) returning 1) select count(*) from x$q$, 1),
  ('yesterday''s, approved only today, isn''t missed', 'c7000000-0000-4000-8000-000000000001', $q$select (public.my_reading_streak() ->> 'current')::int$q$, 2);

insert into results (name, got, want)
select name, pg_temp.as_user(uid, q, extra), want from checks order by n;

select name, got, want, case when got = want then 'pass' else 'FAIL' end as result from results order by n;
