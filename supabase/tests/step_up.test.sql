-- Devices and the identity check (roadmap tasks 0.13 and 0.14). Run with: npm run db:test
-- as_user gives each login a session id 'a0a0a0a0-0000-4000-8000-<last 12 of its id>' and aal1
-- unless a check passes other claims.

insert into auth.sessions (id, user_id, aal) values
  ('a0a0a0a0-0000-4000-8000-000000000001', 'c5000000-0000-4000-8000-000000000001', 'aal1'),
  ('a0a0a0a0-0000-4000-8000-0000000000aa', 'c5000000-0000-4000-8000-000000000001', 'aal1');

create temp table step (name text, code text);

insert into checks (name, uid, q, want, extra) values
-- Without a fresh check, finance tables give nothing
  ('finance officer without the check sees no gifts',    'c5000000-0000-4000-8000-000000000001', $q$select count(*) from public.giving_records$q$, 0, '{}'),
  ('super admin without the check sees no gifts',        'c1000000-0000-4000-8000-000000000001', $q$select count(*) from public.giving_records$q$, 0, '{}'),
  ('without the check a gift cannot be recorded',        'c5000000-0000-4000-8000-000000000001', $q$with x as (insert into public.giving_records (organization_id, branch_id, amount, currency, created_by_profile_id) values ('a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 5, 'NGN', 'f5000000-0000-4000-8000-000000000001') returning 1) select count(*) from x$q$, -1, '{}'),
  ('without the check funds cannot be changed',          'c5000000-0000-4000-8000-000000000001', $q$with x as (insert into public.funds (organization_id, name) values ('a0000000-0000-4000-8000-000000000001', 'Building') returning 1) select count(*) from x$q$, -1, '{}'),
  ('without the check roles cannot be changed',          'c1000000-0000-4000-8000-000000000001', $q$with x as (update public.user_roles set role = 'administrator' where profile_id = 'f2000000-0000-4000-8000-000000000001' returning 1) select count(*) from x$q$, 0, '{}'),
  ('without the check branches cannot be given',         'c1000000-0000-4000-8000-000000000001', $q$with x as (insert into public.branch_access (profile_id, branch_id) values ('f2000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001') returning 1) select count(*) from x$q$, -1, '{}'),
  ('a member still sees their own gifts without it',     'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.giving_records$q$, 1, '{}'),
-- The authenticator-app check counts for 15 minutes
  ('an authenticator check opens finance',               'c5000000-0000-4000-8000-000000000001', $q$select count(*) from public.giving_records$q$, 2, pg_temp.mfa()),
  ('an authenticator check 20 minutes old does not',     'c5000000-0000-4000-8000-000000000001', $q$select count(*) from public.giving_records$q$, 0, jsonb_build_object('aal', 'aal2', 'amr', jsonb_build_array(jsonb_build_object('method', 'totp', 'timestamp', extract(epoch from now())::bigint - 1200)))),
  ('a password-only sign-in does not count',             'c5000000-0000-4000-8000-000000000001', $q$select count(*) from public.giving_records$q$, 0, jsonb_build_object('aal', 'aal1', 'amr', jsonb_build_array(jsonb_build_object('method', 'password', 'timestamp', extract(epoch from now())::bigint)))),
  ('the status says when the check ends',                'c5000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.step_up_status() s) x where (s ->> 'until')::timestamptz > now() + interval '13 minutes'$q$, 1, pg_temp.mfa()),
  ('with no check the status is empty',                  'c5000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.step_up_status() s) x where s -> 'until' = 'null'::jsonb$q$, 1, '{}'),
-- Emailed codes: only the server makes them
  ('a browser cannot make a code for itself',            'c5000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.issue_step_up_code('c5000000-0000-4000-8000-000000000001', 'a0a0a0a0-0000-4000-8000-000000000001')) x$q$, -1, '{}'),
  ('nobody signed in can read codes',                    'c5000000-0000-4000-8000-000000000001', $q$select count(*) from public.step_up_codes$q$, -1, '{}'),
  ('nobody signed in can write a check for themselves',  'c5000000-0000-4000-8000-000000000001', $q$with x as (insert into public.step_ups (user_id, session_id, method, expires_at) values ('c5000000-0000-4000-8000-000000000001', 'a0a0a0a0-0000-4000-8000-000000000001', 'email', now() + interval '1 day') returning 1) select count(*) from x$q$, -1, '{}'),
-- Devices
  ('a page load records the device',                     'c5000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.touch_device('Chrome on Android', 'Mozilla/5.0') d) x where d is not null$q$, 1, '{}'),
  ('a second load is the same device',                   'c5000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.touch_device('Chrome on Android', 'Mozilla/5.0')) x, public.devices d$q$, 1, '{}'),
  ('people see their own devices',                       'c5000000-0000-4000-8000-000000000001', $q$select count(*) from public.devices$q$, 1, '{}'),
  ('super admin sees a staff member''s devices',         'c1000000-0000-4000-8000-000000000001', $q$select count(*) from public.devices where user_id = 'c5000000-0000-4000-8000-000000000001'$q$, 1, '{}'),
  ('a pastor does not',                                  'c2000000-0000-4000-8000-000000000001', $q$select count(*) from public.devices where user_id = 'c5000000-0000-4000-8000-000000000001'$q$, 0, '{}'),
  ('another church''s super admin does not',             'c8000000-0000-4000-8000-000000000001', $q$select count(*) from public.devices$q$, 0, '{}'),
  ('revoking needs the identity check',                  'c1000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.revoke_sessions('f5000000-0000-4000-8000-000000000001')) x$q$, -1, '{}'),
  ('a pastor cannot sign others out',                    'c2000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.revoke_sessions('f5000000-0000-4000-8000-000000000001')) x$q$, -1, pg_temp.mfa()),
  ('another church cannot sign A staff out',             'c8000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.revoke_sessions('f5000000-0000-4000-8000-000000000001')) x$q$, -1, pg_temp.mfa()),
  ('super admin ends all their sessions',                'c1000000-0000-4000-8000-000000000001', $q$select public.revoke_sessions('f5000000-0000-4000-8000-000000000001')::bigint$q$, 2, pg_temp.mfa()),
  ('their sessions are gone',                            null, $q$select count(*) from auth.sessions where user_id = 'c5000000-0000-4000-8000-000000000001'$q$, 0, '{}'),
  ('their device shows as signed out',                   null, $q$select count(*) from public.devices where user_id = 'c5000000-0000-4000-8000-000000000001' and revoked_at is not null$q$, 1, '{}'),
  ('signing someone out is in the audit log',            null, $q$select count(*) from public.audit_events where action = 'sessions.revoke'$q$, 1, '{}');

insert into results (name, got, want)
select name, pg_temp.as_user(uid, q, extra), want from checks order by n;

-- The emailed code, from the server's side (service role) and then the person's.
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
insert into step (name, code)
select 'finance', (select public.issue_step_up_code('c5000000-0000-4000-8000-000000000001', 'a0a0a0a0-0000-4000-8000-000000000001'));
select set_config('request.jwt.claims', '', true);

insert into results (name, got, want) values
  ('a wrong code does not open finance',
   pg_temp.as_user('c5000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.verify_step_up_code('000000x') ok) x where ok$q$), 0),
  ('the code from another session does not count',
   pg_temp.as_user('c5000000-0000-4000-8000-000000000001',
     format($q$select count(*) from (select public.verify_step_up_code(%L) ok) x where ok$q$, (select code from step)),
     '{"session_id":"a0a0a0a0-0000-4000-8000-0000000000aa"}'), 0),
  ('the emailed code opens finance for this session',
   pg_temp.as_user('c5000000-0000-4000-8000-000000000001',
     format($q$select count(*) from (select public.verify_step_up_code(%L) ok) x where ok$q$, (select code from step))), 1);
insert into results (name, got, want) values
  ('the finance officer now sees gifts',
   pg_temp.as_user('c5000000-0000-4000-8000-000000000001', $q$select count(*) from public.giving_records$q$), 2),
  ('but not from their other session',
   pg_temp.as_user('c5000000-0000-4000-8000-000000000001', $q$select count(*) from public.giving_records$q$, '{"session_id":"a0a0a0a0-0000-4000-8000-0000000000aa"}'), 0),
  ('a code works only once',
   pg_temp.as_user('c5000000-0000-4000-8000-000000000001',
     format($q$select count(*) from (select public.verify_step_up_code(%L) ok) x where ok$q$, (select code from step))), 0),
  ('codes are stored hashed, never as typed',
   (select count(*) from public.step_up_codes where encode(code_hash, 'escape') like '%' || (select code from step) || '%'), 0);

-- Five codes an hour at most: one made above, four more, then the sixth is refused.
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
insert into results (name, got, want)
select 'four more codes can be made', count(*), 4 from (
  select public.issue_step_up_code('c5000000-0000-4000-8000-000000000001', 'a0a0a0a0-0000-4000-8000-000000000001') from generate_series(1, 4)
) made;
do $$ begin
  perform public.issue_step_up_code('c5000000-0000-4000-8000-000000000001', 'a0a0a0a0-0000-4000-8000-000000000001');
  insert into results (name, got, want) values ('a sixth code in an hour is refused', 0, 1);
exception when others then
  insert into results (name, got, want) values ('a sixth code in an hour is refused', 1, 1);
end $$;
select set_config('request.jwt.claims', '', true);

select name, got, want, case when got = want then 'pass' else 'FAIL' end as result from results order by n;
