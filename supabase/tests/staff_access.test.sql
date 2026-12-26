-- Roles, branch access and devices (roadmap 1.12). Run with: npm run db:test
-- c1 is church A's Super Admin, f4 its administrator (covers branch A1), f6 a member;
-- c8 is church B's Super Admin. pg_temp.mfa() is a session that just passed the identity check.

insert into public.devices (id, user_id, profile_id, session_id, label) values
  ('de000000-0000-4000-8000-000000000004', 'c4000000-0000-4000-8000-000000000001', 'f4000000-0000-4000-8000-000000000001', 'a0a0a0a0-0000-4000-8000-0000000000d4', 'Chrome on Android'),
  ('de000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001', 'f1000000-0000-4000-8000-000000000001', 'a0a0a0a0-0000-4000-8000-0000000000d1', 'Safari on iPhone'),
  ('de000000-0000-4000-8000-000000000008', 'c8000000-0000-4000-8000-000000000001', 'f8000000-0000-4000-8000-000000000001', 'a0a0a0a0-0000-4000-8000-0000000000d8', 'Edge on Windows');

create function pg_temp.ok(q text) returns text language sql as $$ select format('select count(*) from (%s) x', q) $$;

insert into checks (name, uid, q, want, extra) values
-- Roles
  ('without the identity check a role can''t change',  'c1000000-0000-4000-8000-000000000001', pg_temp.ok($q$select public.set_staff_role('f6000000-0000-4000-8000-000000000001', 'administrator')$q$), -1, '{}'),
  ('with it, the Super Admin makes a member an administrator', 'c1000000-0000-4000-8000-000000000001', pg_temp.ok($q$select public.set_staff_role('f6000000-0000-4000-8000-000000000001', 'administrator')$q$), 1, pg_temp.mfa()),
  ('they now have just that role',                     null, $q$select count(*) from public.user_roles where profile_id = 'f6000000-0000-4000-8000-000000000001' and role = 'administrator'$q$, 1, '{}'),
  ('and nothing else',                                 null, $q$select count(*) from public.user_roles where profile_id = 'f6000000-0000-4000-8000-000000000001'$q$, 1, '{}'),
  ('the change is in the audit log, from and to',      null, $q$select count(*) from public.audit_events where action = 'role.change' and resource_id = 'f6000000-0000-4000-8000-000000000001' and metadata ->> 'to' = 'administrator' and metadata -> 'from' = '["member"]'$q$, 1, '{}'),
  ('giving the same role again logs nothing',          'c1000000-0000-4000-8000-000000000001', pg_temp.ok($q$select public.set_staff_role('f6000000-0000-4000-8000-000000000001', 'administrator')$q$), 1, pg_temp.mfa()),
  ('so still one entry',                               null, $q$select count(*) from public.audit_events where action = 'role.change' and resource_id = 'f6000000-0000-4000-8000-000000000001'$q$, 1, '{}'),
  ('a finance officer with two roles ends with one',   'c1000000-0000-4000-8000-000000000001', pg_temp.ok($q$select public.set_staff_role('f5000000-0000-4000-8000-000000000001', 'finance_officer')$q$), 1, pg_temp.mfa()),
  ('just finance officer',                             null, $q$select count(*) from public.user_roles where profile_id = 'f5000000-0000-4000-8000-000000000001'$q$, 1, '{}'),
  ('nobody changes their own role',                    'c1000000-0000-4000-8000-000000000001', pg_temp.ok($q$select public.set_staff_role('f1000000-0000-4000-8000-000000000001', 'pastor')$q$), -1, pg_temp.mfa()),
  ('a pastor cannot change roles',                     'c2000000-0000-4000-8000-000000000001', pg_temp.ok($q$select public.set_staff_role('f6000000-0000-4000-8000-000000000001', 'pastor')$q$), -1, pg_temp.mfa()),
  ('another church''s Super Admin cannot either',      'c8000000-0000-4000-8000-000000000001', pg_temp.ok($q$select public.set_staff_role('f6000000-0000-4000-8000-000000000001', 'member', 'a0000000-0000-4000-8000-000000000001')$q$), -1, pg_temp.mfa()),
  ('a signed-out visitor cannot',                      '00000000-0000-0000-0000-000000000000', pg_temp.ok($q$select public.set_staff_role('f6000000-0000-4000-8000-000000000001', 'super_admin')$q$), -1, '{}'),
-- Branches
  ('the Super Admin gives the new administrator branch A2', 'c1000000-0000-4000-8000-000000000001', pg_temp.ok($q$select public.set_branch_access('f6000000-0000-4000-8000-000000000001', array['a2000000-0000-4000-8000-000000000001']::uuid[])$q$), 1, pg_temp.mfa()),
  ('then A1 and A2 (A2 kept, A1 added)',               'c1000000-0000-4000-8000-000000000001', pg_temp.ok($q$select public.set_branch_access('f6000000-0000-4000-8000-000000000001', array['a1000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001']::uuid[])$q$), 1, pg_temp.mfa()),
  ('they cover exactly two branches',                  null, $q$select count(*) from public.branch_access where profile_id = 'f6000000-0000-4000-8000-000000000001'$q$, 2, '{}'),
  ('both branch changes are logged',                   null, $q$select count(*) from public.audit_events where action = 'branch_access.change' and resource_id = 'f6000000-0000-4000-8000-000000000001'$q$, 2, '{}'),
  ('another church''s branch is refused',              'c1000000-0000-4000-8000-000000000001', pg_temp.ok($q$select public.set_branch_access('f6000000-0000-4000-8000-000000000001', array['b1000000-0000-4000-8000-000000000001']::uuid[])$q$), -1, pg_temp.mfa()),
  ('and left their branches as they were',             null, $q$select count(*) from public.branch_access where profile_id = 'f6000000-0000-4000-8000-000000000001'$q$, 2, '{}'),
  ('branches need the identity check too',             'c1000000-0000-4000-8000-000000000001', pg_temp.ok($q$select public.set_branch_access('f6000000-0000-4000-8000-000000000001', '{}')$q$), -1, '{}'),
  ('someone with no role gets no branches',            'c1000000-0000-4000-8000-000000000001', pg_temp.ok($q$select public.set_branch_access('f7000000-0000-4000-8000-000000000001', array['a1000000-0000-4000-8000-000000000001']::uuid[])$q$), -1, pg_temp.mfa()),
-- Removing a role
  ('removing a role takes its branches too',           'c1000000-0000-4000-8000-000000000001', pg_temp.ok($q$select public.remove_staff_role('f6000000-0000-4000-8000-000000000001')$q$), 1, pg_temp.mfa()),
  ('no roles left',                                    null, $q$select count(*) from public.user_roles where profile_id = 'f6000000-0000-4000-8000-000000000001'$q$, 0, '{}'),
  ('no branches left',                                 null, $q$select count(*) from public.branch_access where profile_id = 'f6000000-0000-4000-8000-000000000001'$q$, 0, '{}'),
  ('and it is logged',                                 null, $q$select count(*) from public.audit_events where action = 'role.remove' and resource_id = 'f6000000-0000-4000-8000-000000000001' and (metadata ->> 'branches_removed')::int = 2$q$, 1, '{}'),
-- Devices
  ('the Super Admin sees staff devices',               'c1000000-0000-4000-8000-000000000001', $q$select count(*) from public.devices where id = 'de000000-0000-4000-8000-000000000004'$q$, 1, '{}'),
  ('but not another church''s',                        'c1000000-0000-4000-8000-000000000001', $q$select count(*) from public.devices where id = 'de000000-0000-4000-8000-000000000008'$q$, 0, '{}'),
  ('signing out a staff device needs the identity check', 'c1000000-0000-4000-8000-000000000001', $q$select public.revoke_device('de000000-0000-4000-8000-000000000004')::int$q$, -1, '{}'),
  ('with it, the lost phone is signed out',            'c1000000-0000-4000-8000-000000000001', $q$select public.revoke_device('de000000-0000-4000-8000-000000000004')::int$q$, 1, pg_temp.mfa()),
  ('a second time changes nothing',                    'c1000000-0000-4000-8000-000000000001', $q$select public.revoke_device('de000000-0000-4000-8000-000000000004')::int$q$, 0, pg_temp.mfa()),
  ('it is marked signed out',                          null, $q$select count(*) from public.devices where id = 'de000000-0000-4000-8000-000000000004' and revoked_at is not null$q$, 1, '{}'),
  ('and logged once',                                  null, $q$select count(*) from public.audit_events where action = 'device.revoke' and resource_id = 'f4000000-0000-4000-8000-000000000001'$q$, 1, '{}'),
  ('another church''s device is out of reach',         'c1000000-0000-4000-8000-000000000001', $q$select public.revoke_device('de000000-0000-4000-8000-000000000008')::int$q$, -1, pg_temp.mfa()),
  ('your own device is signed out elsewhere',          'c1000000-0000-4000-8000-000000000001', $q$select public.revoke_device('de000000-0000-4000-8000-000000000001')::int$q$, -1, pg_temp.mfa()),
  ('an administrator cannot sign others out',          'c4000000-0000-4000-8000-000000000001', $q$select public.revoke_device('de000000-0000-4000-8000-000000000001')::int$q$, -1, pg_temp.mfa());

insert into results (name, got, want)
select name, pg_temp.as_user(uid, q, extra), want from checks order by n;

select name, got, want, case when got = want then 'pass' else 'FAIL' end as result from results order by n;
