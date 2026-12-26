-- Account linking tests (roadmap task 0.12, P4). Run with: npm run db:test
-- Logins open the member app for the first time and call claim_member_record(). Decided
-- 2026-12-26: nobody waits for staff; a confirmed login always ends linked to a member record.

-- New sign-ups in these tests join church A.
update public.organizations set signup_default = false;
update public.organizations set signup_default = true where id = 'a0000000-0000-4000-8000-000000000001';

insert into public.members (id, organization_id, branch_id, first_name, last_name, email) values
  ('e5000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Only', 'Match', 'One@A.test'),
  ('e7000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Twin', 'A1', 'twin@a.test'),
  ('e8000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'Twin', 'A2', 'TWIN@a.test'),
  ('e9000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'No', 'Email', null),
  ('ea000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Already', 'Taken', 'taken@a.test'),
  ('eb100000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Pat', 'One', 'pair@a.test'),
  ('eb200000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'Pat', 'Two', 'pair@a.test');
-- Someone else's login already claimed "Already Taken".
update public.profiles set member_id = 'ea000000-0000-4000-8000-000000000001' where id = 'fa000000-0000-4000-8000-000000000001';

insert into auth.users (id, email, email_confirmed_at, aud, role, raw_user_meta_data) values
  ('cb000000-0000-4000-8000-000000000001', 'one@a.test',     now(), 'authenticated', 'authenticated', '{"full_name":"Only Match"}'),
  ('cc000000-0000-4000-8000-000000000001', 'twin@a.test',    now(), 'authenticated', 'authenticated', '{}'),
  ('cd000000-0000-4000-8000-000000000001', 'nobody@a.test',  now(), 'authenticated', 'authenticated', '{"name":"No  Body"}'),
  ('ce000000-0000-4000-8000-000000000001', 'later@a.test',   null,  'authenticated', 'authenticated', '{}'),
  ('cf000000-0000-4000-8000-000000000001', 'taken@a.test',   now(), 'authenticated', 'authenticated', '{}'),
  ('c0000000-0000-4000-8000-0000000000f2', 'pair@a.test',    now(), 'authenticated', 'authenticated', '{"full_name":"pat  ONE"}');

insert into checks (name, uid, q, want) values
-- Exactly one unclaimed match: linked to it
  ('one match links straight away',                      'cb000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.claim_member_record() r) x where r ->> 'status' = 'linked' and r ->> 'member_id' = 'e5000000-0000-4000-8000-000000000001'$q$, 1),
  ('the new profile points at the member record',        null, $q$select count(*) from public.profiles where user_id = 'cb000000-0000-4000-8000-000000000001' and member_id = 'e5000000-0000-4000-8000-000000000001' and full_name = 'Only Match'$q$, 1),
  ('linking gives the member role in that church',       null, $q$select count(*) from public.user_roles r join public.profiles p on p.id = r.profile_id where p.user_id = 'cb000000-0000-4000-8000-000000000001' and r.role = 'member' and r.organization_id = 'a0000000-0000-4000-8000-000000000001'$q$, 1),
  ('the linked member sees their own record',            'cb000000-0000-4000-8000-000000000001', $q$select count(*) from public.members$q$, 1),
  ('claiming again changes nothing',                     'cb000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.claim_member_record() r) x where r ->> 'member_id' = 'e5000000-0000-4000-8000-000000000001'$q$, 1),
-- No match: a new visitor record, linked at once
  ('no match makes a record and links it',               'cd000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.claim_member_record() r) x where r ->> 'status' = 'linked' and (r ->> 'created')::boolean$q$, 1),
  ('the new record has their name, email and church',    null, $q$select count(*) from public.members where email = 'nobody@a.test' and first_name = 'No' and last_name = 'Body' and membership_status = 'visitor' and organization_id = 'a0000000-0000-4000-8000-000000000001' and branch_id = 'a1000000-0000-4000-8000-000000000001'$q$, 1),
  ('a new visitor sees their own record',                'cd000000-0000-4000-8000-000000000001', $q$select count(*) from public.members where email = 'nobody@a.test'$q$, 1),
  ('a new visitor sees the church''s events and groups', 'cd000000-0000-4000-8000-000000000001', $q$select count(*) from public.groups$q$, 1),
  ('claiming again makes no second record',              'cd000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.claim_member_record() r) x, public.members m where m.email = 'nobody@a.test'$q$, 1),
  ('sign-up is in the audit log',                        null, $q$select count(*) from public.audit_events where action = 'member.self_signup' and organization_id = 'a0000000-0000-4000-8000-000000000001'$q$, 1),
  ('a record someone else claimed is not a match',       'cf000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.claim_member_record() r) x where (r ->> 'created')::boolean and r ->> 'member_id' <> 'ea000000-0000-4000-8000-000000000001'$q$, 1),
-- Several matches
  ('several matches: the exact name wins',               'c0000000-0000-4000-8000-0000000000f2', $q$select count(*) from (select public.claim_member_record() r) x where r ->> 'member_id' = 'eb100000-0000-4000-8000-000000000001'$q$, 1),
  ('several matches without a name make a new record',   'cc000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.claim_member_record() r) x where (r ->> 'created')::boolean$q$, 1),
  ('neither twin is linked to the newcomer',             null, $q$select count(*) from public.profiles where member_id in ('e7000000-0000-4000-8000-000000000001', 'e8000000-0000-4000-8000-000000000001')$q$, 0),
  ('staff get a possible duplicate to review',           null, $q$select count(*) from public.member_link_requests where login_email = 'twin@a.test' and status = 'needs_review' and cardinality(candidate_member_ids) = 2 and created_member_id is not null$q$, 1),
-- Unconfirmed and signed out
  ('an unconfirmed email never links',                   'ce000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.claim_member_record() r) x where r ->> 'status' = 'unconfirmed'$q$, 1),
  ('an unconfirmed login gets no profile or record',     null, $q$select (select count(*) from public.profiles where user_id = 'ce000000-0000-4000-8000-000000000001') + (select count(*) from public.members where email = 'later@a.test')$q$, 0),
  ('signed-out visitors cannot claim',                   '00000000-0000-0000-0000-000000000000', $q$select count(*) from (select public.claim_member_record() r) x$q$, -1),
-- Duplicate review
  ('administrator sees their church''s review queue',    'c4000000-0000-4000-8000-000000000001', $q$select count(*) from public.member_link_requests where login_email = 'twin@a.test'$q$, 1),
  ('finance officer does not see the queue',             'c5000000-0000-4000-8000-000000000001', $q$select count(*) from public.member_link_requests$q$, 0),
  ('another church does not see the queue',              'c8000000-0000-4000-8000-000000000001', $q$select count(*) from public.member_link_requests where organization_id = 'a0000000-0000-4000-8000-000000000001'$q$, 0),
  ('the newcomer sees their own review row',             'cc000000-0000-4000-8000-000000000001', $q$select count(*) from public.member_link_requests$q$, 1),
  ('A1 pastor cannot move a login to an A2 record',      'c3000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.review_link_request((select id from public.member_link_requests where login_email = 'twin@a.test'), 'e8000000-0000-4000-8000-000000000001')) x$q$, -1),
  ('a member cannot review',                             'cc000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.review_link_request((select id from public.member_link_requests where login_email = 'twin@a.test'), 'e7000000-0000-4000-8000-000000000001')) x$q$, -1),
  ('administrator moves the login to the real record',   'c4000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.review_link_request((select id from public.member_link_requests where login_email = 'twin@a.test'), 'e7000000-0000-4000-8000-000000000001')) x$q$, 1),
  ('the login now points at the real record',            null, $q$select count(*) from public.profiles where user_id = 'cc000000-0000-4000-8000-000000000001' and member_id = 'e7000000-0000-4000-8000-000000000001'$q$, 1),
  ('the record made at sign-up is marked inactive',      null, $q$select count(*) from public.members m join public.member_link_requests r on r.created_member_id = m.id where r.login_email = 'twin@a.test' and m.membership_status = 'inactive'$q$, 1),
  ('a reviewed duplicate cannot be reviewed again',      'c1000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.review_link_request((select id from public.member_link_requests where login_email = 'twin@a.test'))) x$q$, -1),
  ('the review is in the audit log',                     null, $q$select count(*) from public.audit_events where action = 'member.duplicate_review'$q$, 1),
-- Members keep their own details up to date
  ('a member updates their own details',                 'cb000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.update_my_member_details(' Only ', 'Match', 'Onyi', '0803 000 0000', '1990-05-01', '', 'Lagos', null, 'Nigeria', false) ok) x where ok$q$, 1),
  ('the change is saved, trimmed, empty as null',        null, $q$select count(*) from public.members where id = 'e5000000-0000-4000-8000-000000000001' and first_name = 'Only' and preferred_name = 'Onyi' and phone = '0803 000 0000' and address_line_1 is null and city = 'Lagos' and not email_opt_in and self_updated_at is not null$q$, 1),
  ('staff see the change on the record',                 'c4000000-0000-4000-8000-000000000001', $q$select count(*) from public.members where id = 'e5000000-0000-4000-8000-000000000001' and self_updated_at is not null$q$, 1),
  ('the audit entry names fields, not values',           null, $q$select count(*) from public.audit_events where action = 'member.self_update' and resource_id = 'e5000000-0000-4000-8000-000000000001' and metadata -> 'fields' ? 'phone' and metadata::text not like '%0803%'$q$, 1),
  ('their email and status stay as they were',           null, $q$select count(*) from public.members where id = 'e5000000-0000-4000-8000-000000000001' and email = 'One@A.test' and membership_status = 'visitor'$q$, 1),
  ('a name is required',                                 'cb000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.update_my_member_details('  ', 'Match', null, null, null, null, null, null, null, true)) x$q$, -1),
  ('a birthday cannot be in the future',                 'cb000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.update_my_member_details('Only', 'Match', null, null, '2999-01-01', null, null, null, null, true)) x$q$, -1),
  ('a login with no record changes nothing',             'c1000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.update_my_member_details('X', 'Y', null, null, null, null, null, null, null, true) ok) x where not ok$q$, 1),
  ('a member still cannot edit records directly',        'cb000000-0000-4000-8000-000000000001', $q$with x as (update public.members set membership_status = 'active' returning 1) select count(*) from x$q$, 0);

insert into results (name, got, want)
select name, pg_temp.as_user(uid, q, extra), want from checks order by n;

-- With no church marked for sign-ups and several churches, a newcomer waits for staff instead.
update public.organizations set signup_default = false;
insert into auth.users (id, email, email_confirmed_at, aud, role) values
  ('c0000000-0000-4000-8000-0000000000f3', 'lost@x.test', now(), 'authenticated', 'authenticated');
insert into results (name, got, want)
select 'no church to join: the request waits', pg_temp.as_user('c0000000-0000-4000-8000-0000000000f3',
  $q$select count(*) from (select public.claim_member_record() r) x where r ->> 'status' = 'pending'$q$), 1;
insert into results (name, got, want)
select 'super admin links a waiting request', pg_temp.as_user('c1000000-0000-4000-8000-000000000001',
  $q$select count(*) from (select public.resolve_link_request((select id from public.member_link_requests where login_email = 'lost@x.test'), 'e9000000-0000-4000-8000-000000000001')) x$q$), 1;
insert into results (name, got, want)
select 'the waiting login is now linked', count(*), 1 from public.profiles
where user_id = 'c0000000-0000-4000-8000-0000000000f3' and member_id = 'e9000000-0000-4000-8000-000000000001';

select name, got, want, case when got = want then 'pass' else 'FAIL' end as result from results order by n;
