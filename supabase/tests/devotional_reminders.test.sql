-- Devotional reminder tests (roadmap 1.9): who is reminded, when, and only once.
-- Run with: npm run db:test

create function pg_temp.t(days integer) returns date language sql stable as $$
  select (now() at time zone 'Africa/Lagos')::date + days
$$;
-- Runs the half-hourly job as if it were this time in Lagos.
create function pg_temp.remind(days integer, at_time time) returns bigint language sql as $$
  select private.queue_devotional_reminders((pg_temp.t(days) + at_time) at time zone 'Africa/Lagos')::bigint
$$;
-- The people of church A reminded for a day, and the id of the job holding a device.
create function pg_temp.told(days integer) returns bigint language sql stable as $$
  select count(*) from public.notifications
   where organization_id = 'a0000000-0000-4000-8000-000000000001' and devotional_date = pg_temp.t(days)
$$;
create function pg_temp.job_of(device uuid) returns uuid language sql stable security definer as $$
  select job_id from public.devotional_pushes where subscription_id = device
$$;

insert into public.devotionals (id, organization_id, devotional_date, status, topic, memory_verse_ref, memory_verse_text, bible_reading, exhortation, prayer_point) values
  ('de000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', pg_temp.t(0), 'approved', 'Strength', 'Isaiah 40:31', 'v', 'b', 'e', 'p'),
  ('de000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', pg_temp.t(1), 'approved', 'Grace', 'John 1:16', 'v', 'b', 'e', 'p'),
  ('de000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001', pg_temp.t(2), 'review', 'Not yet', 'r', 'v', 'b', 'e', 'p'),
  ('de000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000001', pg_temp.t(3), 'approved', 'Many', 'r', 'v', 'b', 'e', 'p');

insert into public.push_subscriptions (id, user_id, endpoint, p256dh, auth) values
  ('5b000000-0000-4000-8000-000000000001', 'c6000000-0000-4000-8000-000000000001', 'https://fcm.googleapis.com/fcm/send/remind-member-1', 'B' || repeat('A', 86), repeat('a', 22)),
  ('5b000000-0000-4000-8000-000000000002', 'c6000000-0000-4000-8000-000000000001', 'https://fcm.googleapis.com/fcm/send/remind-member-2', 'B' || repeat('A', 86), repeat('a', 22)),
  ('5b000000-0000-4000-8000-000000000003', 'c7000000-0000-4000-8000-000000000001', 'https://fcm.googleapis.com/fcm/send/remind-leader', 'B' || repeat('A', 86), repeat('a', 22)),
  ('5b000000-0000-4000-8000-000000000004', 'c5000000-0000-4000-8000-000000000001', 'https://fcm.googleapis.com/fcm/send/remind-finance', 'B' || repeat('A', 86), repeat('a', 22));

-- The finance officer turned Devotional off; the church-wide pastor has already read today's.
insert into public.notification_preferences (profile_id, category, enabled) values
  ('f5000000-0000-4000-8000-000000000001', 'devotional', false);
insert into public.analytics_events (organization_id, profile_id, event, source, props, occurred_at) values
  ('a0000000-0000-4000-8000-000000000001', 'f2000000-0000-4000-8000-000000000001', 'devotional.opened', 'app', '{"devotional_id":"de000000-0000-4000-8000-000000000001"}', now());

insert into checks (name, uid, q, want) values
-- Choosing a time
  ('the leader chooses 07:30',                        'c7000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.set_devotional_reminder_time('07:30')) x$q$, 1),
  ('it is saved, with Devotional still on',           'c7000000-0000-4000-8000-000000000001', $q$select count(*) from public.notification_preferences where category = 'devotional' and remind_at = '07:30' and enabled$q$, 1),
  ('a quarter past is refused',                       'c7000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.set_devotional_reminder_time('07:15')) x$q$, -1),
  ('the middle of the night is refused',              'c7000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.set_devotional_reminder_time('02:00')) x$q$, -1),
  ('a visitor cannot choose one',                     '00000000-0000-0000-0000-000000000000', $q$select count(*) from (select public.set_devotional_reminder_time('07:30')) x$q$, -1),
  ('nobody signed in can send reminders',             'c1000000-0000-4000-8000-000000000001', $q$select private.queue_devotional_reminders()$q$, -1),
  ('nobody signed in sees the device list',           'c1000000-0000-4000-8000-000000000001', $q$select count(*) from public.devotional_pushes$q$, -1),

-- Who and when. Church A has 7 logins: one turned it off, one has read it, one chose 07:30.
  ('before 06:00 nobody is reminded',                 null, $q$select pg_temp.remind(0, '05:30') * 0 + pg_temp.told(0)$q$, 0),
  ('06:00 runs',                                      null, $q$select least(pg_temp.remind(0, '06:00'), 1)$q$, 1),
  ('at 06:00 the people with no chosen time are',     null, $q$select pg_temp.told(0)$q$, 4),
  ('the one who turned it off is not',                null, $q$select count(*) from public.notifications where profile_id = 'f5000000-0000-4000-8000-000000000001' and devotional_date is not null$q$, 0),
  ('the one who already read it is not',              null, $q$select count(*) from public.notifications where profile_id = 'f2000000-0000-4000-8000-000000000001' and devotional_date is not null$q$, 0),
  ('06:30 runs again',                                null, $q$select count(pg_temp.remind(0, '06:30'))$q$, 1),
  ('nobody is reminded twice',                        null, $q$select pg_temp.told(0)$q$, 4),
  ('07:30 runs',                                      null, $q$select count(pg_temp.remind(0, '07:30'))$q$, 1),
  ('the leader is reminded at 07:30',                 null, $q$select count(*) from public.notifications where profile_id = 'f7000000-0000-4000-8000-000000000001' and devotional_date = pg_temp.t(0)$q$, 1),
  ('a member reads their reminder in the inbox',      'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.notifications where body = 'Strength · Isaiah 40:31' and category = 'devotional'$q$, 1),
  ('each device is queued once',                      null, $q$select count(*) from public.devotional_pushes where organization_id = 'a0000000-0000-4000-8000-000000000001' and job_id is not null$q$, 3),
  ('one job per run that had devices',                null, $q$select count(*) from public.jobs where kind = 'devotional.remind' and organization_id = 'a0000000-0000-4000-8000-000000000001'$q$, 2),
  ('church B, with no devotional, gets none',         null, $q$select count(*) from public.notifications where organization_id = 'b0000000-0000-4000-8000-000000000001'$q$, 0),

-- Sending (the worker, as the server)
  ('the worker gets both of the member''s devices',   'ffffffff-ffff-ffff-ffff-ffffffffffff', $q$select jsonb_array_length(public.prepare_devotional_pushes(pg_temp.job_of('5b000000-0000-4000-8000-000000000001')) -> 'pushes')$q$, 2),
  ('the push opens that day''s devotional',           'ffffffff-ffff-ffff-ffff-ffffffffffff', $q$select count(*) where public.prepare_devotional_pushes(pg_temp.job_of('5b000000-0000-4000-8000-000000000001')) ->> 'url' = '/app/devotional/' || pg_temp.t(0)$q$, 1),
  ('a signed-in person cannot ask for it',            'c1000000-0000-4000-8000-000000000001', $q$select count(public.prepare_devotional_pushes(gen_random_uuid()))$q$, -1),
  ('one is sent',                                     'ffffffff-ffff-ffff-ffff-ffffffffffff', $q$select count(*) where public.record_devotional_push(pg_temp.job_of('5b000000-0000-4000-8000-000000000001'), '5b000000-0000-4000-8000-000000000001', 201) = 'sent'$q$, 1),
  ('a busy push service is tried again',              'ffffffff-ffff-ffff-ffff-ffffffffffff', $q$select count(*) where public.record_devotional_push(pg_temp.job_of('5b000000-0000-4000-8000-000000000002'), '5b000000-0000-4000-8000-000000000002', 503) = 'pending'$q$, 1),
  ('only that one is left to send',                   'ffffffff-ffff-ffff-ffff-ffffffffffff', $q$select jsonb_array_length(public.prepare_devotional_pushes(pg_temp.job_of('5b000000-0000-4000-8000-000000000002')) -> 'pushes')$q$, 1),
  ('a phone that is gone is removed',                 'ffffffff-ffff-ffff-ffff-ffffffffffff', $q$select count(*) where public.record_devotional_push(pg_temp.job_of('5b000000-0000-4000-8000-000000000003'), '5b000000-0000-4000-8000-000000000003', 410) = 'gone'$q$, 1),
  ('... from the list of devices',                    null, $q$select count(*) from public.push_subscriptions where id = '5b000000-0000-4000-8000-000000000003'$q$, 0),
  ('a pastor takes today''s down',                    'c2000000-0000-4000-8000-000000000001', $q$with x as (update public.devotionals set status = 'draft' where id = 'de000000-0000-4000-8000-000000000001' returning 1) select count(*) from x$q$, 1),
  ('it is not announced any more',                    'ffffffff-ffff-ffff-ffff-ffffffffffff', $q$select count(*) where public.prepare_devotional_pushes(pg_temp.job_of('5b000000-0000-4000-8000-000000000002')) ? 'skip'$q$, 1),

-- The next days
  ('approved late: 08:30 still reminds the 07:30',    null, $q$select count(pg_temp.remind(1, '08:30'))$q$, 1),
  ('... the leader, but nobody from 06:00',           null, $q$select pg_temp.told(1) * 10 + count(*) from public.notifications where profile_id = 'f7000000-0000-4000-8000-000000000001' and devotional_date = pg_temp.t(1)$q$, 11),
  ('the inbox keeps only the newest reminder',        'c7000000-0000-4000-8000-000000000001', $q$select count(*) from public.notifications where devotional_date is not null$q$, 1),
  ('a day that isn''t approved runs',                 null, $q$select count(pg_temp.remind(2, '06:00'))$q$, 1),
  ('... and reminds nobody',                          null, $q$select pg_temp.told(2)$q$, 0),

-- Many phones: 100 to a job, 5 jobs a minute (the member already has 2)
  ('501 more phones',                                 null, $q$with x as (insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) select 'c6000000-0000-4000-8000-000000000001', 'https://fcm.googleapis.com/fcm/send/remind-many-' || i, 'B' || repeat('A', 86), repeat('a', 22) from generate_series(1, 501) i returning 1) select count(*) from x$q$, 501),
  ('are reminded together',                           null, $q$select count(pg_temp.remind(3, '06:00'))$q$, 1),
  ('... 5 jobs now, the sixth a minute later',        null, $q$select 10 * count(*) filter (where run_at = (pg_temp.t(3) + time '06:00') at time zone 'Africa/Lagos') + count(*) filter (where run_at = (pg_temp.t(3) + time '06:01') at time zone 'Africa/Lagos') from public.jobs where kind = 'devotional.remind' and payload ->> 'devotional_id' = 'de000000-0000-4000-8000-000000000004'$q$, 51),
  ('... with every phone in one of them',             null, $q$select count(*) from public.devotional_pushes where day = pg_temp.t(3) and job_id is not null$q$, 503);

insert into results (name, got, want)
select name, pg_temp.as_user(uid, q, extra), want from checks order by n;

select name, got, want, case when got = want then 'pass' else 'FAIL' end as result from results order by n;
