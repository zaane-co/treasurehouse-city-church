-- Notifications (roadmap 0.17). Run with: npm run db:test
-- Done when: a cell leader can't send to the whole church; opted-out categories aren't delivered.

create function pg_temp.say(aud text, branch text, grp text, cat text, author text) returns text
language sql as $$
  select format($f$with x as (insert into public.broadcasts (organization_id, audience, branch_id, group_id, category, title, body, created_by_profile_id)
    values ('a0000000-0000-4000-8000-000000000001', %L, %L, %L, %L, 'Hello', 'Service at 9', %L) returning 1) select count(*) from x$f$,
    aud, branch, grp, cat, author)
$$;

insert into checks (name, uid, q, want, extra) values
-- Who may send to whom
  ('a cell leader can message their own cell',          'c7000000-0000-4000-8000-000000000001', pg_temp.say('group', null, '91000000-0000-4000-8000-000000000001', 'groups', 'f7000000-0000-4000-8000-000000000001'), 1, '{}'),
  ('a cell leader cannot message the whole church',     'c7000000-0000-4000-8000-000000000001', pg_temp.say('church', null, null, 'announcements', 'f7000000-0000-4000-8000-000000000001'), -1, '{}'),
  ('a cell leader cannot message their branch',         'c7000000-0000-4000-8000-000000000001', pg_temp.say('branch', 'a1000000-0000-4000-8000-000000000001', null, 'announcements', 'f7000000-0000-4000-8000-000000000001'), -1, '{}'),
  ('a cell leader cannot send their cell an announcement','c7000000-0000-4000-8000-000000000001', pg_temp.say('group', null, '91000000-0000-4000-8000-000000000001', 'announcements', 'f7000000-0000-4000-8000-000000000001'), -1, '{}'),
  ('a cell leader cannot send as someone else',         'c7000000-0000-4000-8000-000000000001', pg_temp.say('group', null, '91000000-0000-4000-8000-000000000001', 'groups', 'f2000000-0000-4000-8000-000000000001'), -1, '{}'),
  ('a member cannot message a cell',                    'c6000000-0000-4000-8000-000000000001', pg_temp.say('group', null, '91000000-0000-4000-8000-000000000001', 'groups', 'f6000000-0000-4000-8000-000000000001'), -1, '{}'),
  ('a finance officer cannot message the church',       'c5000000-0000-4000-8000-000000000001', pg_temp.say('church', null, null, 'announcements', 'f5000000-0000-4000-8000-000000000001'), -1, '{}'),
  ('a branch pastor cannot message the whole church',   'c3000000-0000-4000-8000-000000000001', pg_temp.say('church', null, null, 'announcements', 'f3000000-0000-4000-8000-000000000001'), -1, '{}'),
  ('a branch pastor can message their branch',          'c3000000-0000-4000-8000-000000000001', pg_temp.say('branch', 'a1000000-0000-4000-8000-000000000001', null, 'announcements', 'f3000000-0000-4000-8000-000000000001'), 1, '{}'),
  ('a branch pastor cannot message another branch',     'c3000000-0000-4000-8000-000000000001', pg_temp.say('branch', 'a2000000-0000-4000-8000-000000000001', null, 'announcements', 'f3000000-0000-4000-8000-000000000001'), -1, '{}'),
  ('a branch pastor can message a cell in their branch','c3000000-0000-4000-8000-000000000001', pg_temp.say('group', null, '91000000-0000-4000-8000-000000000001', 'announcements', 'f3000000-0000-4000-8000-000000000001'), 1, '{}'),
  ('a branch administrator cannot message the church',  'c4000000-0000-4000-8000-000000000001', pg_temp.say('church', null, null, 'live_service', 'f4000000-0000-4000-8000-000000000001'), -1, '{}'),
  ('a pastor over every branch can message the church', 'c2000000-0000-4000-8000-000000000001', pg_temp.say('church', null, null, 'live_service', 'f2000000-0000-4000-8000-000000000001'), 1, '{}'),
  ('a super admin can message the church',              'c1000000-0000-4000-8000-000000000001', pg_temp.say('church', null, null, 'announcements', 'f1000000-0000-4000-8000-000000000001'), 1, '{}'),
  ('another church''s super admin cannot',              'c8000000-0000-4000-8000-000000000001', pg_temp.say('church', null, null, 'announcements', 'f8000000-0000-4000-8000-000000000001'), -1, '{}'),
  ('the public cannot send anything',                   '00000000-0000-0000-0000-000000000000', pg_temp.say('church', null, null, 'announcements', 'f1000000-0000-4000-8000-000000000001'), -1, '{}'),
  ('nobody can save a broadcast as already sent',       'c1000000-0000-4000-8000-000000000001', $q$with x as (insert into public.broadcasts (organization_id, audience, category, title, body, created_by_profile_id, status) values ('a0000000-0000-4000-8000-000000000001', 'church', 'announcements', 'Hi', 'There', 'f1000000-0000-4000-8000-000000000001', 'sent') returning 1) select count(*) from x$q$, -1, '{}'),
  ('nobody can link a notification outside the app',    'c1000000-0000-4000-8000-000000000001', $q$with x as (insert into public.broadcasts (organization_id, audience, category, title, body, created_by_profile_id, url) values ('a0000000-0000-4000-8000-000000000001', 'church', 'announcements', 'Hi', 'There', 'f1000000-0000-4000-8000-000000000001', 'https://evil.example') returning 1) select count(*) from x$q$, -1, '{}'),
  ('nobody signed in can change a broadcast',           'c1000000-0000-4000-8000-000000000001', $q$with x as (update public.broadcasts set status = 'sent' returning 1) select count(*) from x$q$, -1, '{}'),
-- Reading
  ('a member sees no broadcasts',                       'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.broadcasts$q$, 0, '{}'),
  ('a cell leader sees only their own',                 'c7000000-0000-4000-8000-000000000001', $q$select count(*) from public.broadcasts$q$, 1, '{}'),
  ('a super admin sees the church''s',                  'c1000000-0000-4000-8000-000000000001', $q$select count(*) from public.broadcasts$q$, 5, '{}'),
  ('another church sees none',                          'c8000000-0000-4000-8000-000000000001', $q$select count(*) from public.broadcasts$q$, 0, '{}'),
  ('nobody signed in can read the delivery log',        'c1000000-0000-4000-8000-000000000001', $q$select count(*) from public.push_deliveries$q$, -1, '{}'),
-- Cancelling
  ('a member cannot cancel the leader''s message',      'c6000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.cancel_broadcast((select id from public.broadcasts where created_by_profile_id = 'f7000000-0000-4000-8000-000000000001'))) x$q$, -1, '{}'),
  ('the leader can cancel their own message',           'c7000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.cancel_broadcast((select id from public.broadcasts where created_by_profile_id = 'f7000000-0000-4000-8000-000000000001')) ok) x where ok$q$, 1, '{}'),
-- Devices
  ('a push address must be a real push service',        'c6000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.save_push_subscription('https://169.254.169.254/latest', 'B' || repeat('A', 86), repeat('a', 22))) x$q$, -1, '{}'),
  ('a look-alike push address is refused',              'c6000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.save_push_subscription('https://fcm.googleapis.com.evil.example/x', 'B' || repeat('A', 86), repeat('a', 22))) x$q$, -1, '{}'),
  ('a member saves their phone',                        'c6000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.save_push_subscription('https://fcm.googleapis.com/fcm/send/member-phone', 'B' || repeat('A', 86), repeat('a', 22), 'Chrome on Android')) x$q$, 1, '{}'),
  ('and sees it',                                       'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.push_subscriptions$q$, 1, '{}'),
  ('nobody else sees it',                               'c7000000-0000-4000-8000-000000000001', $q$select count(*) from public.push_subscriptions$q$, 0, '{}'),
  ('nobody can write a device directly',                'c6000000-0000-4000-8000-000000000001', $q$with x as (insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ('c6000000-0000-4000-8000-000000000001', 'https://evil.example/x', 'B' || repeat('A', 86), repeat('a', 22)) returning 1) select count(*) from x$q$, -1, '{}'),
  ('a signed-out visitor cannot save a device',         '00000000-0000-0000-0000-000000000000', $q$select count(*) from (select public.save_push_subscription('https://fcm.googleapis.com/fcm/send/anon', 'B' || repeat('A', 86), repeat('a', 22))) x$q$, -1, '{}'),
  ('the leader and super admin save theirs',            'c7000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.save_push_subscription('https://web.push.apple.com/leader-iphone', 'B' || repeat('C', 86), repeat('c', 22))) x$q$, 1, '{}'),
  ('',                                                  'c1000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.save_push_subscription('https://updates.push.services.mozilla.com/wpush/v2/super', 'B' || repeat('D', 86), repeat('d', 22))) x$q$, 1, '{}'),
-- Preferences
  ('a member turns off announcements',                  'c6000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.set_notification_preference('announcements', false)) x$q$, 1, '{}'),
  ('and sees that choice',                              'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.notification_preferences where category = 'announcements' and not enabled$q$, 1, '{}'),
  ('nobody else sees it',                               'c7000000-0000-4000-8000-000000000001', $q$select count(*) from public.notification_preferences$q$, 0, '{}'),
  ('an unknown category is refused',                    'c6000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.set_notification_preference('marketing', false)) x$q$, -1, '{}'),
-- Who reaches every branch
  ('a super admin reaches every branch',                'c1000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.covers_all_branches('a0000000-0000-4000-8000-000000000001') ok) x where ok$q$, 1, '{}'),
  ('so does a pastor with no branch limits',            'c2000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.covers_all_branches('a0000000-0000-4000-8000-000000000001') ok) x where ok$q$, 1, '{}'),
  ('a branch pastor does not',                          'c3000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.covers_all_branches('a0000000-0000-4000-8000-000000000001') ok) x where ok$q$, 0, '{}'),
  ('nor a finance officer',                             'c5000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.covers_all_branches('a0000000-0000-4000-8000-000000000001') ok) x where ok$q$, 0, '{}'),
  ('nor another church''s super admin',                 'c8000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.covers_all_branches('a0000000-0000-4000-8000-000000000001') ok) x where ok$q$, 0, '{}'),
-- Sending is for the server only
  ('a signed-in person cannot prepare a send',          'c1000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.prepare_broadcast(gen_random_uuid())) x$q$, -1, '{}'),
  ('a signed-in person cannot record a push',           'c1000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.record_push(gen_random_uuid(), gen_random_uuid(), 201)) x$q$, -1, '{}');

insert into results (name, got, want)
select name, pg_temp.as_user(uid, q, extra), want from checks order by n;
delete from results where name = '';

insert into results (name, got, want)
select 'each broadcast queued its own send job', count(*), 5 from public.jobs j
  join public.broadcasts b on j.dedupe_key = 'broadcast:' || b.id and j.kind = 'broadcast.send';
insert into results (name, got, want)
select 'the cancelled message''s job is cancelled too', count(*), 1 from public.jobs j
  join public.broadcasts b on j.dedupe_key = 'broadcast:' || b.id
 where b.status = 'cancelled' and j.status = 'cancelled';
insert into results (name, got, want)
select 'every broadcast is in the audit log', count(*), 5 from public.audit_events where action = 'broadcast.create';

-- Sending, as the worker ------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
create temp table sent as
select b.id, public.prepare_broadcast(b.id) as prep from public.broadcasts b
 where b.created_by_profile_id = 'f1000000-0000-4000-8000-000000000001';

-- Church A has logins f1-f7 (the late profile has no role or member record). Member one turned
-- announcements off, so 6 people get a copy, and only the super admin's and leader's devices.
insert into results (name, got, want) values
  ('the church message reaches everyone but the member who opted out',
   (select recipients from public.broadcasts where id = (select id from sent)), 6),
  ('the opted-out member gets no inbox copy',
   (select count(*) from public.notifications where broadcast_id = (select id from sent) and profile_id = 'f6000000-0000-4000-8000-000000000001'), 0),
  ('the cell leader gets one',
   (select count(*) from public.notifications where broadcast_id = (select id from sent) and profile_id = 'f7000000-0000-4000-8000-000000000001' and category = 'announcements'), 1),
  ('the opted-out member''s phone is not sent to',
   (select jsonb_array_length(prep -> 'pushes') from sent), 2),
  ('no member''s push address leaves for another phone',
   (select count(*) from sent, jsonb_array_elements(prep -> 'pushes') p where p ->> 'endpoint' like '%member-phone%'), 0);

create temp table again as select public.prepare_broadcast((select id from sent)) as prep;
insert into results (name, got, want) values
  ('preparing twice makes no second copies',
   (select count(*) from public.notifications where broadcast_id = (select id from sent)), 6),
  ('and still lists the two devices to send to', (select jsonb_array_length(prep -> 'pushes') from again), 2);

create temp table outcome as
select p ->> 'endpoint' as endpoint,
       public.record_push((select id from sent), (p ->> 'subscription_id')::uuid,
         case when p ->> 'endpoint' like '%apple%' then 410 else 201 end) as result
  from sent, jsonb_array_elements(prep -> 'pushes') p;
insert into results (name, got, want) values
  ('a delivered push is recorded', (select count(*) from outcome where result = 'sent'), 1),
  ('a phone the push service says is gone is removed',
   (select count(*) from public.push_subscriptions where endpoint like '%leader-iphone%'), 0),
  ('the broadcast is complete', (select count(*) from (select public.complete_broadcast((select id from sent)) s) x where s = 'sent'), 1);
insert into results (name, got, want) values
  ('it counts one push sent', (select pushed from public.broadcasts where id = (select id from sent) and status = 'sent'), 1),
  ('a sent broadcast is never sent again', (select count(*) from (select public.prepare_broadcast((select id from sent)) p) x where p ->> 'skip' = 'sent'), 1),
  ('a cancelled one is never sent',
   (select count(*) from (select public.prepare_broadcast((select id from public.broadcasts where status = 'cancelled')) p) x where p ->> 'skip' = 'cancelled'), 1);

-- A busy push service: tried again, then given up on after 3 tries
select set_config('request.jwt.claims', '', true);
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
values ('c7000000-0000-4000-8000-000000000001', 'https://fcm.googleapis.com/fcm/send/leader-android', 'B' || repeat('E', 86), repeat('e', 22));
insert into public.broadcasts (id, organization_id, audience, group_id, category, title, body, created_by_profile_id)
values ('bc000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'group', '91000000-0000-4000-8000-000000000001',
        'groups', 'Cell tonight', '7pm at the usual place', 'f3000000-0000-4000-8000-000000000001');
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
create temp table cell as select public.prepare_broadcast('bc000000-0000-4000-8000-000000000001') as prep;
insert into results (name, got, want) values
  ('a cell message reaches only that cell''s logins',
   (select recipients from public.broadcasts where id = 'bc000000-0000-4000-8000-000000000001'), 1),
  ('member one, not in the cell, gets nothing',
   (select count(*) from public.notifications where broadcast_id = 'bc000000-0000-4000-8000-000000000001' and profile_id = 'f6000000-0000-4000-8000-000000000001'), 0);
create temp table tries (n int, result text);
insert into tries select 1, public.record_push('bc000000-0000-4000-8000-000000000001', (select (prep -> 'pushes' -> 0 ->> 'subscription_id')::uuid from cell), 503);
insert into results (name, got, want) values
  ('a busy push service is tried again', (select count(*) from tries where n = 1 and result = 'pending'), 1),
  ('so the job is not finished yet', (select count(*) from (select public.complete_broadcast('bc000000-0000-4000-8000-000000000001') s) x where s = 'pending'), 1);
insert into tries select 2, public.record_push('bc000000-0000-4000-8000-000000000001', (select (prep -> 'pushes' -> 0 ->> 'subscription_id')::uuid from cell), 0);
insert into tries select 3, public.record_push('bc000000-0000-4000-8000-000000000001', (select (prep -> 'pushes' -> 0 ->> 'subscription_id')::uuid from cell), 503);
insert into results (name, got, want) values
  ('after three tries it is given up on', (select count(*) from tries where n = 3 and result = 'failed'), 1),
  ('the device is kept but counted as failing', (select failures from public.push_subscriptions where endpoint like '%leader-android%'), 3);
insert into results (name, got, want) values
  ('and the broadcast completes', (select count(*) from (select public.complete_broadcast('bc000000-0000-4000-8000-000000000001') s) x where s = 'sent'), 1);

-- Too many messages
select set_config('request.jwt.claims', '', true);
do $$
begin
  for i in 1..9 loop
    insert into public.broadcasts (organization_id, audience, group_id, category, title, body, created_by_profile_id)
    values ('a0000000-0000-4000-8000-000000000001', 'group', '91000000-0000-4000-8000-000000000001', 'groups', 'Note ' || i, 'x', 'f7000000-0000-4000-8000-000000000001');
  end loop;
  insert into results (name, got, want) values ('ten messages in an hour are allowed', 1, 1);
  begin
    insert into public.broadcasts (organization_id, audience, group_id, category, title, body, created_by_profile_id)
    values ('a0000000-0000-4000-8000-000000000001', 'group', '91000000-0000-4000-8000-000000000001', 'groups', 'One more', 'x', 'f7000000-0000-4000-8000-000000000001');
    insert into results (name, got, want) values ('the eleventh in an hour is refused', 0, 1);
  exception when others then
    insert into results (name, got, want) values ('the eleventh in an hour is refused', 1, 1);
  end;
end $$;

-- Signing someone out everywhere also removes their devices
insert into results (name, got, want)
select 'a super admin signs a member out everywhere',
       pg_temp.as_user('c1000000-0000-4000-8000-000000000001',
         $q$select count(*) from (select public.revoke_sessions('f6000000-0000-4000-8000-000000000001')) x$q$, pg_temp.mfa()), 1;
insert into results (name, got, want)
select 'which removes their devices', count(*), 0 from public.push_subscriptions where user_id = 'c6000000-0000-4000-8000-000000000001';

-- Large broadcasts go out 300 devices at a time
select set_config('request.jwt.claims', '', true);
insert into auth.users (id, email, email_confirmed_at, aud, role)
select ('d0000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid, 'bulk' || i || '@a.test', now(), 'authenticated', 'authenticated'
  from generate_series(1, 320) i;
insert into public.profiles (open_id, email, full_name, user_id)
select 'test:bulk' || i, 'bulk' || i || '@a.test', 'Bulk ' || i, ('d0000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid
  from generate_series(1, 320) i
on conflict do nothing;
insert into public.user_roles (profile_id, organization_id, role)
select p.id, 'a0000000-0000-4000-8000-000000000001', 'member' from public.profiles p
 where p.email like 'bulk%@a.test' and not exists (select 1 from public.user_roles ur where ur.profile_id = p.id);
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
select ('d0000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid, 'https://fcm.googleapis.com/fcm/send/bulk-' || i, 'B' || repeat('F', 86), repeat('f', 22)
  from generate_series(1, 320) i;
insert into public.broadcasts (id, organization_id, audience, category, title, body, created_by_profile_id)
values ('bc000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'church', 'live_service', 'Live now', 'Join us', 'f2000000-0000-4000-8000-000000000001');
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
create temp table bulk1 as select public.prepare_broadcast('bc000000-0000-4000-8000-000000000002') as prep;
insert into results (name, got, want) values
  ('a large broadcast hands over 300 devices at a time', (select jsonb_array_length(prep -> 'pushes') from bulk1), 300),
  ('its job may run 20 times', (select max_attempts from public.jobs where dedupe_key = 'broadcast:bc000000-0000-4000-8000-000000000002'), 20);
select count(*) from (select public.record_push('bc000000-0000-4000-8000-000000000002', (p ->> 'subscription_id')::uuid, 201)
  from bulk1, jsonb_array_elements(prep -> 'pushes') p) x;
insert into results (name, got, want) values
  ('while devices are left it is not finished', (select count(*) from (select public.complete_broadcast('bc000000-0000-4000-8000-000000000002') s) x where s = 'pending'), 1);
create temp table bulk2 as select public.prepare_broadcast('bc000000-0000-4000-8000-000000000002') as prep;
insert into results (name, got, want) values
  ('the next run hands over only the ones left', (select jsonb_array_length(prep -> 'pushes') from bulk2), 22);
select count(*) from (select public.record_push('bc000000-0000-4000-8000-000000000002', (p ->> 'subscription_id')::uuid, 201)
  from bulk2, jsonb_array_elements(prep -> 'pushes') p) x;
insert into results (name, got, want) values
  ('then it is done', (select count(*) from (select public.complete_broadcast('bc000000-0000-4000-8000-000000000002') s) x where s = 'sent'), 1);
insert into results (name, got, want) values
  -- 320 new phones, plus the super admin's browser and the leader's Android from earlier
  ('every device got it once', (select pushed from public.broadcasts where id = 'bc000000-0000-4000-8000-000000000002'), 322);
select set_config('request.jwt.claims', '', true);

select name, got, want, case when got = want then 'pass' else 'FAIL' end as result from results order by n;
