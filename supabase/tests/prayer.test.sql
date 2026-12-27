-- Prayer Wall and Testimonies (roadmap 1.17, P5). Run with: npm run db:test
-- c1 Super Admin, c2 pastor of every branch, c3 pastor of A1, c4 administrator of A1, c5 finance
-- officer, c6 member (A1, in Cell one), c7 leader of Cell one, c8 church B; cc is a member of A2.

create function public.test_refusal(q text) returns text language plpgsql as $$
begin
  execute q;
  return 'ok';
exception when others then
  return sqlerrm;
end $$;
grant execute on function public.test_refusal(text) to authenticated;

update public.members set date_of_birth = '1990-01-01' where id = 'e1000000-0000-4000-8000-000000000001';
insert into public.group_memberships (group_id, member_id, membership_role) values
  ('91000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000001', 'member');
insert into public.members (id, organization_id, branch_id, first_name, last_name, date_of_birth) values
  ('ec000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'Ada', 'Okafor', '1985-05-05');
insert into auth.users (id, email, email_confirmed_at, aud, role) values
  ('cc000000-0000-4000-8000-000000000001', 'ada@a.test', now(), 'authenticated', 'authenticated');
insert into public.profiles (id, open_id, email, full_name, member_id) values
  ('fc000000-0000-4000-8000-000000000001', 'test:ada', 'ada@a.test', 'Ada Okafor', 'ec000000-0000-4000-8000-000000000001');

-- Each church has the two tags; the test church may have been made after they were added.
insert into public.forum_tags (organization_id, name, purpose)
select 'a0000000-0000-4000-8000-000000000001', 'Prayer wall', 'prayer'
 where not exists (select 1 from public.forum_tags where organization_id = 'a0000000-0000-4000-8000-000000000001' and purpose = 'prayer');
insert into public.forum_tags (organization_id, name, purpose, premoderated)
select 'a0000000-0000-4000-8000-000000000001', 'Testimonies', 'testimonies', true
 where not exists (select 1 from public.forum_tags where organization_id = 'a0000000-0000-4000-8000-000000000001' and purpose = 'testimonies');

insert into checks (name, uid, q, want, extra) values
-- Asking privately
  ('a member asks for prayer privately',             'c6000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.submit_prayer_request('9a000000-0000-4000-8000-000000000001', 'Please pray for my mother''s surgery')) x$q$, 1, '{}'),
  ('sending it again makes no copy',                 'c6000000-0000-4000-8000-000000000001', $q$select (public.submit_prayer_request('9a000000-0000-4000-8000-000000000001', 'Please pray for my mother''s surgery') = '9a000000-0000-4000-8000-000000000001')::int$q$, 1, '{}'),
  ('they see it',                                    'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.prayer_requests$q$, 1, '{}'),
  ('nobody else reads the table',                    'c3000000-0000-4000-8000-000000000001', $q$select count(*) from public.prayer_requests$q$, 0, '{}'),
  ('nor writes it',                                  'c6000000-0000-4000-8000-000000000001', $q$with x as (update public.prayer_requests set escalated_at = now() returning 1) select count(*) from x$q$, -1, '{}'),
-- Who reads it (P5)
  ('the pastor of their branch does',                'c3000000-0000-4000-8000-000000000001', $q$select count(*) from jsonb_array_elements(public.pastoral_prayer_requests()) r where r ->> 'id' = '9a000000-0000-4000-8000-000000000001' and r ->> 'seen_as' = 'pastor' and r ->> 'name' = 'Member One'$q$, 1, '{}'),
  ('and that is in the audit log',                   null, $q$select count(*) from public.audit_events where action = 'prayer.view' and resource_id = '9a000000-0000-4000-8000-000000000001' and actor_profile_id = 'f3000000-0000-4000-8000-000000000001'$q$, 1, '{}'),
  ('looking again within the hour',                  'c3000000-0000-4000-8000-000000000001', $q$select jsonb_array_length(public.pastoral_prayer_requests())$q$, 1, '{}'),
  ('adds no second entry',                           null, $q$select count(*) from public.audit_events where action = 'prayer.view' and actor_profile_id = 'f3000000-0000-4000-8000-000000000001'$q$, 1, '{}'),
  ('a pastor of every branch does',                  'c2000000-0000-4000-8000-000000000001', $q$select jsonb_array_length(public.pastoral_prayer_requests())$q$, 1, '{}'),
  ('their branch''s administrator does not',         'c4000000-0000-4000-8000-000000000001', $q$select jsonb_array_length(public.pastoral_prayer_requests())$q$, 0, '{}'),
  ('nor a finance officer',                          'c5000000-0000-4000-8000-000000000001', $q$select jsonb_array_length(public.pastoral_prayer_requests())$q$, 0, '{}'),
  ('nor the Super Admin, until it is escalated',     'c1000000-0000-4000-8000-000000000001', $q$select jsonb_array_length(public.pastoral_prayer_requests())$q$, 0, '{}'),
  ('nor their cell leader, unless they share it',    'c7000000-0000-4000-8000-000000000001', $q$select jsonb_array_length(public.pastoral_prayer_requests())$q$, 0, '{}'),
  ('nor another member',                             'cc000000-0000-4000-8000-000000000001', $q$select jsonb_array_length(public.pastoral_prayer_requests())$q$, 0, '{}'),
  ('nor another church, even naming ours',           'c8000000-0000-4000-8000-000000000001', $q$select jsonb_array_length(public.pastoral_prayer_requests('open', null, 20, 'a0000000-0000-4000-8000-000000000001'))$q$, 0, '{}'),
  ('nobody was logged as seeing it but the pastors', null, $q$select count(distinct actor_profile_id) from public.audit_events where action = 'prayer.view' and resource_id = '9a000000-0000-4000-8000-000000000001'$q$, 2, '{}'),
-- Escalating
  ('an administrator cannot escalate it',            'c4000000-0000-4000-8000-000000000001', $q$select (public.test_refusal($x$select public.escalate_prayer_request('9a000000-0000-4000-8000-000000000001')$x$) = 'not_allowed')::int$q$, 1, '{}'),
  ('the pastor escalates it',                        'c3000000-0000-4000-8000-000000000001', $q$select public.escalate_prayer_request('9a000000-0000-4000-8000-000000000001', 'Needs a hospital visit')::int$q$, 1, '{}'),
  ('now the Super Admin sees it',                    'c1000000-0000-4000-8000-000000000001', $q$select count(*) from jsonb_array_elements(public.pastoral_prayer_requests()) r where r ->> 'seen_as' = 'super_admin' and (r ->> 'escalated')::boolean and r ->> 'escalation_note' = 'Needs a hospital visit'$q$, 1, '{}'),
  ('escalating is logged',                           null, $q$select count(*) from public.audit_events where action = 'prayer.escalate' and resource_id = '9a000000-0000-4000-8000-000000000001'$q$, 1, '{}'),
-- Sharing with the cell leader
  ('a second request, shared with the cell leader',  'c6000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.submit_prayer_request('9a000000-0000-4000-8000-000000000002', 'Pray for a new job', true)) x$q$, 1, '{}'),
  ('the cell leader sees that one only',             'c7000000-0000-4000-8000-000000000001', $q$select count(*) from jsonb_array_elements(public.pastoral_prayer_requests()) r where r ->> 'id' = '9a000000-0000-4000-8000-000000000002' and r ->> 'seen_as' = 'cell_leader'$q$, 1, '{}'),
  ('and nothing else',                               'c7000000-0000-4000-8000-000000000001', $q$select jsonb_array_length(public.pastoral_prayer_requests())$q$, 1, '{}'),
  ('their view is logged too',                       null, $q$select count(*) from public.audit_events where action = 'prayer.view' and actor_profile_id = 'f7000000-0000-4000-8000-000000000001' and metadata ->> 'as' = 'cell_leader'$q$, 1, '{}'),
  ('the member stops sharing it',                    'c6000000-0000-4000-8000-000000000001', $q$select public.update_my_prayer_request('9a000000-0000-4000-8000-000000000002', null, null, false)::int$q$, 1, '{}'),
  ('so the leader no longer sees it',                'c7000000-0000-4000-8000-000000000001', $q$select jsonb_array_length(public.pastoral_prayer_requests())$q$, 0, '{}'),
-- Branches
  ('a member of A2 asks',                            'cc000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.submit_prayer_request('9a000000-0000-4000-8000-000000000003', 'Travelling mercies')) x$q$, 1, '{}'),
  ('the A1 pastor does not see it',                  'c3000000-0000-4000-8000-000000000001', $q$select count(*) from jsonb_array_elements(public.pastoral_prayer_requests()) r where r ->> 'id' = '9a000000-0000-4000-8000-000000000003'$q$, 0, '{}'),
  ('the pastor of every branch does',                'c2000000-0000-4000-8000-000000000001', $q$select count(*) from jsonb_array_elements(public.pastoral_prayer_requests()) r where r ->> 'id' = '9a000000-0000-4000-8000-000000000003'$q$, 1, '{}'),
-- Answered
  ('the member marks it answered',                   'c6000000-0000-4000-8000-000000000001', $q$select public.update_my_prayer_request('9a000000-0000-4000-8000-000000000001', 'answered', 'The surgery went well')::int$q$, 1, '{}'),
  ('the pastor sees it among the answered',          'c3000000-0000-4000-8000-000000000001', $q$select count(*) from jsonb_array_elements(public.pastoral_prayer_requests('answered')) r where r ->> 'answered_note' = 'The surgery went well'$q$, 1, '{}'),
  ('nobody else changes it',                         'c3000000-0000-4000-8000-000000000001', $q$select public.update_my_prayer_request('9a000000-0000-4000-8000-000000000001', 'closed')::int$q$, 0, '{}'),
-- The Prayer Wall and Testimonies
  ('a public request goes up on the wall at once',   'c6000000-0000-4000-8000-000000000001', $q$select (public.create_forum_post('0f200000-0000-4000-8000-000000000001', (select id from public.forum_tags where organization_id = 'a0000000-0000-4000-8000-000000000001' and purpose = 'prayer'), 'Pray for our exams this week') ->> 'status' = 'published')::int$q$, 1, '{}'),
  ('a member''s testimony waits to be checked',      'c6000000-0000-4000-8000-000000000001', $q$select (public.create_forum_post('0f200000-0000-4000-8000-000000000002', (select id from public.forum_tags where organization_id = 'a0000000-0000-4000-8000-000000000001' and purpose = 'testimonies'), 'God healed my mother') ->> 'status' = 'pending')::int$q$, 1, '{}'),
  ('nobody else sees it yet',                        'cc000000-0000-4000-8000-000000000001', $q$select count(*) from public.forum_posts where id = '0f200000-0000-4000-8000-000000000002'$q$, 0, '{}'),
  ('it is in the moderation queue',                  'c3000000-0000-4000-8000-000000000001', $q$select ((public.forum_queue() -> 'pending_posts') @> '[{"id":"0f200000-0000-4000-8000-000000000002"}]')::int$q$, 1, '{}'),
  ('the pastor approves it',                         'c3000000-0000-4000-8000-000000000001', $q$select (public.moderate_forum_post('0f200000-0000-4000-8000-000000000002', 'approve') = 'published')::int$q$, 1, '{}'),
  ('now the church sees it',                         'cc000000-0000-4000-8000-000000000001', $q$select count(*) from public.forum_posts where id = '0f200000-0000-4000-8000-000000000002'$q$, 1, '{}'),
  ('comments on it go up at once',                   'cc000000-0000-4000-8000-000000000001', $q$select (public.add_forum_comment(gen_random_uuid(), '0f200000-0000-4000-8000-000000000002', 'Praise God!') ->> 'status' = 'published')::int$q$, 1, '{}'),
  ('an edited testimony is checked again',           'c6000000-0000-4000-8000-000000000001', $q$select (public.edit_forum_post('0f200000-0000-4000-8000-000000000002', 'God healed my mother, fully') ->> 'status' = 'pending')::int$q$, 1, '{}'),
  ('staff testimonies go up at once',                'c2000000-0000-4000-8000-000000000001', $q$select (public.create_forum_post(gen_random_uuid(), (select id from public.forum_tags where organization_id = 'a0000000-0000-4000-8000-000000000001' and purpose = 'testimonies'), 'Thank you, church') ->> 'status' = 'published')::int$q$, 1, '{}'),
-- Deleting
  ('the member deletes their request',               'c6000000-0000-4000-8000-000000000001', $q$select public.delete_my_prayer_request('9a000000-0000-4000-8000-000000000002')::int$q$, 1, '{}'),
  ('nobody deletes someone else''s',                 'c2000000-0000-4000-8000-000000000001', $q$select public.delete_my_prayer_request('9a000000-0000-4000-8000-000000000003')::int$q$, 0, '{}'),
  ('a signed-out visitor asks nothing',              '00000000-0000-0000-0000-000000000000', $q$select count(*) from (select public.submit_prayer_request(gen_random_uuid(), 'x')) x$q$, -1, '{}');

insert into results (name, got, want)
select name, pg_temp.as_user(uid, q, extra), want from checks order by n;

select name, got, want, case when got = want then 'pass' else 'FAIL' end as result from results order by n;
