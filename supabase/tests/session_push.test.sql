-- A phone's notifications end with its session (roadmap 1.1, P18). Run with: npm run db:test
-- c6 is a member; as_user gives each login the session a0a0a0a0-0000-4000-8000-<last 12 of its id>.

-- Two sessions for c6: this phone (the one as_user signs in with) and another one.
insert into auth.sessions (id, user_id) values
  ('a0a0a0a0-0000-4000-8000-000000000001', 'c6000000-0000-4000-8000-000000000001'),
  ('a0a0a0a0-0000-4000-8000-0000000000f2', 'c6000000-0000-4000-8000-000000000001');

insert into checks (name, uid, q, want, extra) values
  ('a member saves this phone''s subscription',     'c6000000-0000-4000-8000-000000000001',
   $q$select count(*) from (select public.save_push_subscription('https://fcm.googleapis.com/fcm/send/phone-one', 'B' || repeat('A', 86), repeat('a', 22), 'Chrome on Android')) x$q$, 1, '{}'),
  ('and another phone''s',                          'c6000000-0000-4000-8000-000000000001',
   $q$select count(*) from (select public.save_push_subscription('https://fcm.googleapis.com/fcm/send/phone-two', 'B' || repeat('A', 86), repeat('a', 22), 'Safari on iPhone')) x$q$, 1,
   '{"session_id":"a0a0a0a0-0000-4000-8000-0000000000f2"}'),
  ('each notes the session that saved it',          null,
   $q$select count(*) from public.push_subscriptions where endpoint like '%/phone-%' and session_id is not null$q$, 2, '{}'),
  ('the session ends (revoked, or signed out)',      null,
   $q$with x as (delete from auth.sessions where id = 'a0a0a0a0-0000-4000-8000-0000000000f2' returning 1) select count(*) from x$q$, 1, '{}'),
  ('so that phone''s subscription goes with it',    null,
   $q$select count(*) from public.push_subscriptions where endpoint like '%/phone-two'$q$, 0, '{}'),
  ('the other phone keeps getting notifications',   null,
   $q$select count(*) from public.push_subscriptions where endpoint like '%/phone-one'$q$, 1, '{}'),
  ('a subscription saved before keeps working',     null,
   $q$with x as (insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ('c6000000-0000-4000-8000-000000000001', 'https://fcm.googleapis.com/fcm/send/older', 'B' || repeat('A', 86), repeat('a', 22)) returning 1),
           y as (delete from auth.sessions where id = 'a0a0a0a0-0000-4000-8000-000000000001' returning 1)
      select (select count(*) from x) + (select count(*) from y)$q$, 2, '{}'),
  ('until its own session is known',                null,
   $q$select count(*) from public.push_subscriptions where endpoint like '%/older'$q$, 1, '{}'),
  ('and the phone whose session ended loses its own', null,
   $q$select count(*) from public.push_subscriptions where endpoint like '%/phone-one'$q$, 0, '{}'),
  ('moving a phone to someone else notes the new session', 'c7000000-0000-4000-8000-000000000001',
   $q$select count(*) from (select public.save_push_subscription('https://fcm.googleapis.com/fcm/send/older', 'B' || repeat('A', 86), repeat('a', 22))) x$q$, 1, '{}'),
  ('so it is theirs, with their session',           null,
   $q$select count(*) from public.push_subscriptions where endpoint like '%/older' and user_id = 'c7000000-0000-4000-8000-000000000001' and session_id = 'a0a0a0a0-0000-4000-8000-000000000001'$q$, 1, '{}');

insert into results (name, got, want)
select name, pg_temp.as_user(uid, q, extra), want from checks order by n;

select name, got, want, case when got = want then 'pass' else 'FAIL' end as result from results order by n;
