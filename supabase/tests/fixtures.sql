-- Shared test fixtures: the runner (npm run db:test) puts this file in front of every
-- supabase/tests/*.test.sql file, inside the same transaction that always rolls back.
--
-- Two churches (A and B), branches A1, A2 and B1, and one login per kind of person. Each check
-- signs in as someone, counts what they can see or change, and compares it with what they should.
-- A test file adds rows to `checks`, then ends with the two statements at the end of
-- access_rules.test.sql that run them and report the results.

-- who: null runs the check as the database owner (for facts about the data itself),
-- the all-zero id as a signed-out visitor, the all-f id as the server (service role), any other
-- id as that signed-in login. extra adds JWT claims, for example {"aal":"aal2"} or a session_id.
-- A check refused with an error counts -1.
create function pg_temp.as_user(who uuid, q text, extra jsonb default '{}') returns bigint
language plpgsql as $$
declare
  n bigint;
  claims jsonb;
begin
  if who is null then
    begin
      execute q into n;
    exception when others then
      n := -1;
    end;
    return n;
  end if;
  claims := case
    when who = '00000000-0000-0000-0000-000000000000' then '{"role":"anon"}'::jsonb
    when who = 'ffffffff-ffff-ffff-ffff-ffffffffffff' then '{"role":"service_role"}'::jsonb
    else jsonb_build_object('sub', who, 'role', 'authenticated', 'aal', 'aal1',
                            'session_id', 'a0a0a0a0-0000-4000-8000-' || right(who::text, 12)) end || extra;
  perform set_config('request.jwt.claims', claims::text, true);
  perform set_config('request.jwt.claim.sub', coalesce(claims ->> 'sub', ''), true);
  execute format('set local role %I', claims ->> 'role');
  begin
    execute q into n;
  exception when others then
    n := -1; -- refused with an error (for example a failed rule check on insert)
  end;
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  return n;
end;
$$;

-- JWT claims for a session that passed the authenticator-app check a minute ago (step-up, 0.14).
create function pg_temp.mfa() returns jsonb language sql as $$
  select jsonb_build_object('aal', 'aal2', 'amr',
    jsonb_build_array(jsonb_build_object('method', 'totp', 'timestamp', extract(epoch from now())::bigint - 60)))
$$;

-- A shorter way to write "run this as that person": pg_temp.as_user(who, q) for 'checks' rows.
create temp table checks (n serial, name text, uid uuid, q text, want bigint, extra jsonb not null default '{}');

create temp table results (n serial, name text, got bigint, want bigint);

-- Fixtures ---------------------------------------------------------------------------------

insert into public.organizations (id, name) values
  ('a0000000-0000-4000-8000-000000000001', 'Test church A'),
  ('b0000000-0000-4000-8000-000000000001', 'Test church B');

insert into public.branches (id, organization_id, name) values
  ('a1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'A1'),
  ('a2000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'A2'),
  ('b1000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'B1');

insert into public.members (id, organization_id, branch_id, first_name, last_name) values
  ('e1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Member', 'One'),
  ('e2000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'Member', 'Two'),
  ('e3000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Cell', 'Leader'),
  ('e4000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Cell', 'Member'),
  ('eb000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 'Other', 'Church');

-- Logins. Profiles are added first and link to their login when its email is confirmed.
insert into public.profiles (id, open_id, email, full_name, member_id) values
  ('f1000000-0000-4000-8000-000000000001', 'test:super',    'super@a.test',    'Super A', null),
  ('f2000000-0000-4000-8000-000000000001', 'test:pastor',   'pastor@a.test',   'Pastor all', null),
  ('f3000000-0000-4000-8000-000000000001', 'test:pastora1', 'pastora1@a.test', 'Pastor A1', null),
  ('f4000000-0000-4000-8000-000000000001', 'test:admina1',  'admina1@a.test',  'Admin A1', null),
  ('f5000000-0000-4000-8000-000000000001', 'test:fin',      'fin@a.test',      'Finance A', null),
  ('f6000000-0000-4000-8000-000000000001', 'test:member',   'member@a.test',   'Member One', 'e1000000-0000-4000-8000-000000000001'),
  ('f7000000-0000-4000-8000-000000000001', 'test:leader',   'leader@a.test',   'Cell Leader', 'e3000000-0000-4000-8000-000000000001'),
  ('f8000000-0000-4000-8000-000000000001', 'test:outsider', 'super@b.test',    'Super B', null),
  ('f9000000-0000-4000-8000-000000000001', 'test:invite',   'Invite@A.test',   'Not yet confirmed', null);

insert into auth.users (id, email, email_confirmed_at, aud, role) values
  ('c1000000-0000-4000-8000-000000000001', 'super@a.test',    now(), 'authenticated', 'authenticated'),
  ('c2000000-0000-4000-8000-000000000001', 'pastor@a.test',   now(), 'authenticated', 'authenticated'),
  ('c3000000-0000-4000-8000-000000000001', 'pastora1@a.test', now(), 'authenticated', 'authenticated'),
  ('c4000000-0000-4000-8000-000000000001', 'admina1@a.test',  now(), 'authenticated', 'authenticated'),
  ('c5000000-0000-4000-8000-000000000001', 'fin@a.test',      now(), 'authenticated', 'authenticated'),
  ('c6000000-0000-4000-8000-000000000001', 'MEMBER@a.test',   now(), 'authenticated', 'authenticated'),
  ('c7000000-0000-4000-8000-000000000001', 'leader@a.test',   now(), 'authenticated', 'authenticated'),
  ('c8000000-0000-4000-8000-000000000001', 'super@b.test',    now(), 'authenticated', 'authenticated'),
  ('c9000000-0000-4000-8000-000000000001', 'invite@a.test',   null,  'authenticated', 'authenticated');

-- A profile added after its login already exists links straight away.
insert into auth.users (id, email, email_confirmed_at, aud, role) values
  ('ca000000-0000-4000-8000-000000000001', 'late@a.test', now(), 'authenticated', 'authenticated');
insert into public.profiles (id, open_id, email, full_name) values
  ('fa000000-0000-4000-8000-000000000001', 'test:late', 'Late@a.test', 'Added later');

insert into public.user_roles (profile_id, organization_id, role) values
  ('f1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'super_admin'),
  ('f2000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'pastor'),
  ('f3000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'pastor'),
  ('f4000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'administrator'),
  ('f5000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'finance_officer'),
  ('f5000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'member'),
  ('f6000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'member'),
  ('f8000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'super_admin');

insert into public.branch_access (profile_id, branch_id) values
  ('f3000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001'),
  ('f4000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001');

insert into public.groups (id, organization_id, branch_id, name, category, leader_member_id) values
  ('91000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Cell one', 'cell', 'e3000000-0000-4000-8000-000000000001');
insert into public.group_memberships (group_id, member_id, membership_role) values
  ('91000000-0000-4000-8000-000000000001', 'e3000000-0000-4000-8000-000000000001', 'leader'),
  ('91000000-0000-4000-8000-000000000001', 'e4000000-0000-4000-8000-000000000001', 'member');

insert into public.member_pastoral_notes (member_id, notes) values
  ('e1000000-0000-4000-8000-000000000001', 'Note on member one'),
  ('e2000000-0000-4000-8000-000000000001', 'Note on member two');

insert into public.giving_records (id, organization_id, branch_id, member_id, amount, currency) values
  ('d1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000001', 1000, 'NGN'),
  ('d2000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'e2000000-0000-4000-8000-000000000001', 50, 'USD'),
  ('db000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 'eb000000-0000-4000-8000-000000000001', 700, 'NGN');

insert into public.audit_events (organization_id, actor_profile_id, action, resource_type) values
  ('a0000000-0000-4000-8000-000000000001', 'f1000000-0000-4000-8000-000000000001', 'test.event', 'test');

insert into public.contact_messages (id, name, email, message) values
  ('7c000000-0000-4000-8000-000000000001', 'Test visitor', 'visitor@x.test', 'Hello');

-- Who is who --------------------------------------------------------------------------------
-- c1 super (A, Super Admin)        c2 pastor (A, whole church)    c3 pastor (A, branch A1 only)
-- c4 administrator (A1 only)       c5 finance officer (A)         c6 member (member one, A1)
-- c7 cell leader (member, leads Cell one in A1)                   c8 Super Admin of church B
-- c9 login whose email isn't confirmed (matches the 'invite' profile)

