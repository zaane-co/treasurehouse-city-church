-- Access rule tests (roadmap task 0.10). Run with: npm run db:test
-- The runner puts fixtures.sql (test churches, logins and the as_user helper) in front of this
-- file and wraps both in a transaction that always rolls back, so nothing here stays.

insert into checks (name, uid, q, want) values
-- Linking logins to profiles
  ('confirmed logins link to their profiles',            null, $q$select count(*) from public.profiles where open_id like 'test:%' and user_id is not null$q$, 9),
  ('email case does not matter when linking',            null, $q$select count(*) from public.profiles where id = 'f6000000-0000-4000-8000-000000000001' and user_id = 'c6000000-0000-4000-8000-000000000001'$q$, 1),
  ('an unconfirmed email does not link',                 null, $q$select count(*) from public.profiles where id = 'f9000000-0000-4000-8000-000000000001' and user_id is null$q$, 1),
  ('a profile added after the login links at once',      null, $q$select count(*) from public.profiles where id = 'fa000000-0000-4000-8000-000000000001' and user_id = 'ca000000-0000-4000-8000-000000000001'$q$, 1),
  ('unconfirmed login cannot see its profile',           'c9000000-0000-4000-8000-000000000001', $q$select count(*) from public.profiles where id = 'f9000000-0000-4000-8000-000000000001'$q$, 0),

-- Signed-out visitors
  ('anon sees no members',                               '00000000-0000-0000-0000-000000000000', $q$select count(*) from public.members$q$, 0),
  ('anon sees no giving',                                '00000000-0000-0000-0000-000000000000', $q$select count(*) from public.giving_records$q$, 0),

-- Members table
  ('super admin sees all church A members',              'c1000000-0000-4000-8000-000000000001', $q$select count(*) from public.members where organization_id = 'a0000000-0000-4000-8000-000000000001'$q$, 4),
  ('super admin of A sees no church B members',          'c1000000-0000-4000-8000-000000000001', $q$select count(*) from public.members where organization_id = 'b0000000-0000-4000-8000-000000000001'$q$, 0),
  ('church-wide pastor sees all A members',              'c2000000-0000-4000-8000-000000000001', $q$select count(*) from public.members where organization_id = 'a0000000-0000-4000-8000-000000000001'$q$, 4),
  ('A1 pastor sees only A1 members',                     'c3000000-0000-4000-8000-000000000001', $q$select count(*) from public.members where organization_id = 'a0000000-0000-4000-8000-000000000001'$q$, 3),
  ('A1 administrator sees only A1 members',              'c4000000-0000-4000-8000-000000000001', $q$select count(*) from public.members$q$, 3),
  ('finance officer sees members (for gift names)',      'c5000000-0000-4000-8000-000000000001', $q$select count(*) from public.members$q$, 4),
  ('a member sees only themselves',                      'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.members$q$, 1),
  ('a cell leader sees themselves and their cell',       'c7000000-0000-4000-8000-000000000001', $q$select count(*) from public.members$q$, 2),
  ('church B super admin sees no A members',             'c8000000-0000-4000-8000-000000000001', $q$select count(*) from public.members where organization_id = 'a0000000-0000-4000-8000-000000000001'$q$, 0),
  ('A1 administrator can add a member in A1',            'c4000000-0000-4000-8000-000000000001', $q$with x as (insert into public.members (organization_id, branch_id, first_name, last_name) values ('a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'New', 'A1') returning 1) select count(*) from x$q$, 1),
  ('A1 administrator cannot add a member in A2',         'c4000000-0000-4000-8000-000000000001', $q$with x as (insert into public.members (organization_id, branch_id, first_name, last_name) values ('a0000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'New', 'A2') returning 1) select count(*) from x$q$, -1),
  ('A1 administrator cannot move a member to A2',        'c4000000-0000-4000-8000-000000000001', $q$with x as (update public.members set branch_id = 'a2000000-0000-4000-8000-000000000001' where id = 'e1000000-0000-4000-8000-000000000001' returning 1) select count(*) from x$q$, -1),
  ('finance officer cannot change a member',             'c5000000-0000-4000-8000-000000000001', $q$with x as (update public.members set first_name = 'X' returning 1) select count(*) from x$q$, 0),
  ('a member cannot change their own record',            'c6000000-0000-4000-8000-000000000001', $q$with x as (update public.members set first_name = 'X' returning 1) select count(*) from x$q$, 0),

-- Pastoral notes
  ('super admin sees all pastoral notes',                'c1000000-0000-4000-8000-000000000001', $q$select count(*) from public.member_pastoral_notes$q$, 2),
  ('church-wide pastor sees all pastoral notes',         'c2000000-0000-4000-8000-000000000001', $q$select count(*) from public.member_pastoral_notes$q$, 2),
  ('A1 pastor sees only A1 notes',                       'c3000000-0000-4000-8000-000000000001', $q$select count(*) from public.member_pastoral_notes$q$, 1),
  ('administrator sees no pastoral notes',               'c4000000-0000-4000-8000-000000000001', $q$select count(*) from public.member_pastoral_notes$q$, 0),
  ('finance officer sees no pastoral notes',             'c5000000-0000-4000-8000-000000000001', $q$select count(*) from public.member_pastoral_notes$q$, 0),
  ('a member cannot read notes about themselves',        'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.member_pastoral_notes$q$, 0),
  ('administrator cannot write pastoral notes',          'c4000000-0000-4000-8000-000000000001', $q$with x as (insert into public.member_pastoral_notes (member_id, notes) values ('e4000000-0000-4000-8000-000000000001', 'x') returning 1) select count(*) from x$q$, -1),
  ('pastor can write pastoral notes',                    'c2000000-0000-4000-8000-000000000001', $q$with x as (insert into public.member_pastoral_notes (member_id, notes) values ('e4000000-0000-4000-8000-000000000001', 'x') returning 1) select count(*) from x$q$, 1),

-- Giving
  ('super admin sees church A gifts only',               'c1000000-0000-4000-8000-000000000001', $q$select count(*) from public.giving_records$q$, 2),
  ('church-wide pastor sees church A gifts',             'c2000000-0000-4000-8000-000000000001', $q$select count(*) from public.giving_records$q$, 2),
  ('A1 pastor sees only A1 gifts',                       'c3000000-0000-4000-8000-000000000001', $q$select count(*) from public.giving_records$q$, 1),
  ('administrator sees no gifts',                        'c4000000-0000-4000-8000-000000000001', $q$select count(*) from public.giving_records$q$, 0),
  ('finance officer sees church A gifts',                'c5000000-0000-4000-8000-000000000001', $q$select count(*) from public.giving_records$q$, 2),
  ('a member sees only their own gifts',                 'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.giving_records$q$, 1),
  ('a cell leader sees no gifts but their own',          'c7000000-0000-4000-8000-000000000001', $q$select count(*) from public.giving_records$q$, 0),
  ('finance officer records a gift as themselves',       'c5000000-0000-4000-8000-000000000001', $q$with x as (insert into public.giving_records (organization_id, branch_id, amount, currency, created_by_profile_id) values ('a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 10, 'USD', 'f5000000-0000-4000-8000-000000000001') returning 1) select count(*) from x$q$, 1),
  ('a gift recorded as someone else is refused',         'c5000000-0000-4000-8000-000000000001', $q$with x as (insert into public.giving_records (organization_id, branch_id, amount, currency, created_by_profile_id) values ('a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 10, 'NGN', 'f1000000-0000-4000-8000-000000000001') returning 1) select count(*) from x$q$, -1),
  ('pastor cannot record a gift',                        'c2000000-0000-4000-8000-000000000001', $q$with x as (insert into public.giving_records (organization_id, branch_id, amount, currency, created_by_profile_id) values ('a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 10, 'NGN', 'f2000000-0000-4000-8000-000000000001') returning 1) select count(*) from x$q$, -1),
  ('nobody can change a gift, not even super admin',     'c1000000-0000-4000-8000-000000000001', $q$with x as (update public.giving_records set amount = 1 returning 1) select count(*) from x$q$, 0),
  ('nobody can delete a gift, not even super admin',     'c1000000-0000-4000-8000-000000000001', $q$with x as (delete from public.giving_records returning 1) select count(*) from x$q$, 0),
  ('a gift in another currency is refused',              'c5000000-0000-4000-8000-000000000001', $q$with x as (insert into public.giving_records (organization_id, branch_id, amount, currency, created_by_profile_id) values ('a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 10, 'EUR', 'f5000000-0000-4000-8000-000000000001') returning 1) select count(*) from x$q$, -1),

-- Roles and branch access
  ('a member sees only their own role',                  'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.user_roles$q$, 1),
  ('super admin sees every role in church A',            'c1000000-0000-4000-8000-000000000001', $q$select count(*) from public.user_roles$q$, 7),
  ('pastor cannot change anyone''s role',                'c2000000-0000-4000-8000-000000000001', $q$with x as (update public.user_roles set role = 'super_admin' returning 1) select count(*) from x$q$, 0),
  ('super admin cannot change their own role',           'c1000000-0000-4000-8000-000000000001', $q$with x as (update public.user_roles set role = 'member' where profile_id = 'f1000000-0000-4000-8000-000000000001' returning 1) select count(*) from x$q$, 0),
  ('super admin can change another person''s role',      'c1000000-0000-4000-8000-000000000001', $q$with x as (update public.user_roles set role = 'administrator' where profile_id = 'f2000000-0000-4000-8000-000000000001' returning 1) select count(*) from x$q$, 1),
  ('super admin of B cannot touch church A roles',       'c8000000-0000-4000-8000-000000000001', $q$with x as (delete from public.user_roles where organization_id = 'a0000000-0000-4000-8000-000000000001' returning 1) select count(*) from x$q$, 0),
  ('administrator cannot give themselves a branch',      'c4000000-0000-4000-8000-000000000001', $q$with x as (insert into public.branch_access (profile_id, branch_id) values ('f4000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001') returning 1) select count(*) from x$q$, -1),
  ('a member cannot re-point their profile',             'c6000000-0000-4000-8000-000000000001', $q$with x as (update public.profiles set member_id = 'e2000000-0000-4000-8000-000000000001' returning 1) select count(*) from x$q$, 0),

-- Audit log
  ('only super admin reads the audit log',               'c2000000-0000-4000-8000-000000000001', $q$select count(*) from public.audit_events$q$, 0),
  ('super admin reads the audit log',                    'c1000000-0000-4000-8000-000000000001', $q$select count(*) from public.audit_events where organization_id = 'a0000000-0000-4000-8000-000000000001'$q$, 1),
  ('staff write audit entries as themselves',            'c4000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.log_event('a0000000-0000-4000-8000-000000000001', 'test', 'test')) x$q$, 1),
  ('the entry staff wrote is theirs',                    null, $q$select count(*) from public.audit_events where action = 'test' and actor_profile_id = 'f4000000-0000-4000-8000-000000000001'$q$, 1),
  ('nobody inserts audit entries directly',              'c1000000-0000-4000-8000-000000000001', $q$with x as (insert into public.audit_events (organization_id, actor_profile_id, action, resource_type) values ('a0000000-0000-4000-8000-000000000001', 'f1000000-0000-4000-8000-000000000001', 'test', 'test') returning 1) select count(*) from x$q$, -1),
  ('a member cannot write to the audit log',             'c6000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.log_event('a0000000-0000-4000-8000-000000000001', 'test', 'test')) x$q$, -1),
  ('staff cannot write to another church''s log',        'c1000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.log_event('b0000000-0000-4000-8000-000000000001', 'test', 'test')) x$q$, -1),
  ('the server writes entries for the system',           'ffffffff-ffff-ffff-ffff-ffffffffffff', $q$select count(*) from (select public.log_event('a0000000-0000-4000-8000-000000000001', 'job.run', 'job')) x$q$, 1),
  ('audit entries cannot be deleted',                    'c1000000-0000-4000-8000-000000000001', $q$with x as (delete from public.audit_events returning 1) select count(*) from x$q$, -1),
  ('super admin cannot change an audit entry',           'c1000000-0000-4000-8000-000000000001', $q$with x as (update public.audit_events set action = 'x' returning 1) select count(*) from x$q$, -1),
  ('not even the owner can change an audit entry',       null, $q$with x as (update public.audit_events set action = 'x' returning 1) select count(*) from x$q$, -1),
  ('not even the owner can delete an audit entry',       null, $q$with x as (delete from public.audit_events returning 1) select count(*) from x$q$, -1),
  ('not even the server can delete an audit entry',      'ffffffff-ffff-ffff-ffff-ffffffffffff', $q$with x as (delete from public.audit_events returning 1) select count(*) from x$q$, -1),

-- Groups and church data
  ('a member sees the church''s active groups',          'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.groups$q$, 1),
  ('a cell leader sees their cell''s memberships',       'c7000000-0000-4000-8000-000000000001', $q$select count(*) from public.group_memberships$q$, 2),
  ('a member sees their own church only',                'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.organizations$q$, 1),
  ('a member sees their church''s branches',             'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.branches$q$, 2),
  ('a member cannot rename the church',                  'c6000000-0000-4000-8000-000000000001', $q$with x as (update public.organizations set name = 'X' returning 1) select count(*) from x$q$, 0),
  ('super admin can set the church currency',            'c1000000-0000-4000-8000-000000000001', $q$with x as (update public.organizations set currency = 'USD' where id = 'a0000000-0000-4000-8000-000000000001' returning 1) select count(*) from x$q$, 1),
  ('administrator sees contact messages',                'c4000000-0000-4000-8000-000000000001', $q$select count(*) from public.contact_messages where id = '7c000000-0000-4000-8000-000000000001'$q$, 1),
  ('finance officer sees no contact messages',           'c5000000-0000-4000-8000-000000000001', $q$select count(*) from public.contact_messages where id = '7c000000-0000-4000-8000-000000000001'$q$, 0),
  ('a member cannot post a contact message directly',    'c6000000-0000-4000-8000-000000000001', $q$with x as (insert into public.contact_messages (name, email, message) values ('x', 'x@x.test', 'x') returning 1) select count(*) from x$q$, -1),

-- The dashboard signs in as the staff member (20261226000004_dashboard_access.sql)
  ('a staff login reads its own profile',                'c3000000-0000-4000-8000-000000000001', $q$select count(*) from public.profiles where user_id = 'c3000000-0000-4000-8000-000000000001'$q$, 1),
  ('a staff login reads its own role',                   'c3000000-0000-4000-8000-000000000001', $q$select count(*) from public.user_roles where profile_id = 'f3000000-0000-4000-8000-000000000001'$q$, 1),
  ('a staff login reads its own branch access',          'c3000000-0000-4000-8000-000000000001', $q$select count(*) from public.branch_access where profile_id = 'f3000000-0000-4000-8000-000000000001'$q$, 1),
  ('super admin adds staff and reads the new profile',   'c1000000-0000-4000-8000-000000000001', $q$with x as (insert into public.profiles (open_id, email, full_name) values ('invite:test-new', 'new@a.test', 'New staff') returning id) select count(*) from x$q$, 1),
  ('super admin sees a profile that has no role yet',    'c1000000-0000-4000-8000-000000000001', $q$select count(*) from public.profiles where open_id = 'invite:test-new'$q$, 1),
  ('a pastor cannot add staff',                          'c2000000-0000-4000-8000-000000000001', $q$with x as (insert into public.profiles (open_id, email) values ('invite:test-pastor', 'p@a.test') returning id) select count(*) from x$q$, -1),
  ('a pastor does not see profiles with no role',        'c2000000-0000-4000-8000-000000000001', $q$select count(*) from public.profiles where open_id = 'invite:test-new'$q$, 0),
  ('another church''s super admin sees no A staff',       'c8000000-0000-4000-8000-000000000001', $q$select count(*) from public.profiles where id in ('f2000000-0000-4000-8000-000000000001', 'f4000000-0000-4000-8000-000000000001')$q$, 0);

-- Staff reading or recording gifts and changing roles need the identity check (0.14): these
-- checks run as a session that has just passed it. step_up.test.sql checks the same without it.
update checks set extra = pg_temp.mfa() where name in (
  'super admin sees church A gifts only', 'church-wide pastor sees church A gifts', 'A1 pastor sees only A1 gifts',
  'administrator sees no gifts', 'finance officer sees church A gifts', 'finance officer records a gift as themselves',
  'a gift recorded as someone else is refused', 'pastor cannot record a gift', 'a gift in another currency is refused',
  'pastor cannot change anyone''s role', 'super admin cannot change their own role', 'super admin can change another person''s role',
  'super admin of B cannot touch church A roles', 'administrator cannot give themselves a branch');

insert into results (name, got, want)
select name, pg_temp.as_user(uid, q, extra), want from checks order by n;

-- Unconfirmed login confirms its email: now it links.
update auth.users set email_confirmed_at = now() where id = 'c9000000-0000-4000-8000-000000000001';
insert into results (name, got, want)
select 'confirming the email links the profile', count(*), 1 from public.profiles
where id = 'f9000000-0000-4000-8000-000000000001' and user_id = 'c9000000-0000-4000-8000-000000000001';

select name, got, want, case when got = want then 'pass' else 'FAIL' end as result from results order by n;
