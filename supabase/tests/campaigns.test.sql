-- Campaigns (roadmap 1.16). Run with: npm run db:test
-- c2 pastor of every branch, c4 administrator of A1, c6 member, c7 leader of Cell one, c8 church B.

create function public.test_refusal(q text) returns text language plpgsql as $$
begin
  execute q;
  return 'ok';
exception when others then
  return sqlerrm;
end $$;
grant execute on function public.test_refusal(text) to authenticated;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Africa/Lagos')::date $$;

update public.members set date_of_birth = '1990-01-01'
 where id in ('e1000000-0000-4000-8000-000000000001', 'e3000000-0000-4000-8000-000000000001');
insert into public.uploads (id, organization_id, owner_profile_id, purpose, visibility, object_key, content_type, byte_size, status, ready_at) values
  ('0b000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'f2000000-0000-4000-8000-000000000001', 'event_image', 'public',
   'public/a0000000-0000-4000-8000-000000000001/event_image/0b000000-0000-4000-8000-000000000001.webp', 'image/webp', 1000, 'ready', now());


insert into checks (name, uid, q, want, extra) values
-- Who runs campaigns
  ('a member cannot start one',                       'c6000000-0000-4000-8000-000000000001', $q$select (public.test_refusal($x$select public.save_campaign(null, 'Mine', pg_temp.today(), pg_temp.today() + 3)$x$) = 'not_allowed')::int$q$, 1, '{}'),
  ('a pastor starts 21 days of prayer',               'c2000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.save_campaign(null, '21 Days of Prayer', pg_temp.today() - 2, pg_temp.today() + 18, 'open', 'Pray with us every morning', '0b000000-0000-4000-8000-000000000001')) x$q$, 1, '{}'),
  ('it gets its own tag',                             null, $q$select count(*) from public.forum_tags t join public.forum_campaigns c on c.tag_id = t.id where c.title = '21 Days of Prayer' and t.name = '21 Days of Prayer' and t.is_campaign and t.active$q$, 1, '{}'),
  ('an administrator starts one for leaders',         'c4000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.save_campaign(null, 'Leaders Week', pg_temp.today(), pg_temp.today() + 6, 'leaders')) x$q$, 1, '{}'),
  ('and one that starts in three days',               'c2000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.save_campaign(null, 'Harvest', pg_temp.today() + 3, pg_temp.today() + 10)) x$q$, 1, '{}'),
  ('an end date already past is refused',             'c2000000-0000-4000-8000-000000000001', $q$select (public.test_refusal($x$select public.save_campaign(null, 'Late', pg_temp.today() - 10, pg_temp.today() - 1)$x$) = 'bad_dates')::int$q$, 1, '{}'),
  ('so is one before the start',                      'c2000000-0000-4000-8000-000000000001', $q$select (public.test_refusal($x$select public.save_campaign(null, 'Backwards', pg_temp.today() + 5, pg_temp.today() + 1)$x$) = 'bad_dates')::int$q$, 1, '{}'),
  ('two campaigns with one name get two tags',        'c2000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.save_campaign(null, 'Revival', pg_temp.today(), pg_temp.today() + 30), public.save_campaign(null, 'Revival', pg_temp.today(), pg_temp.today() + 30)) x$q$, 1, '{}'),
  ('named apart',                                     null, $q$select count(*) from public.forum_tags where organization_id = 'a0000000-0000-4000-8000-000000000001' and name in ('Revival', 'Revival 2')$q$, 2, '{}'),
  ('nobody changes campaigns directly',               'c2000000-0000-4000-8000-000000000001', $q$with x as (update public.forum_campaigns set title = 'x' returning 1) select count(*) from x$q$, -1, '{}'),
  ('it is in the audit log',                          null, $q$select count(*) from public.audit_events where action = 'campaign.create' and metadata ->> 'title' = '21 Days of Prayer'$q$, 1, '{}'),
-- On top of the forum
  ('the church sees what is on, and what is coming',  'c6000000-0000-4000-8000-000000000001', $q$select jsonb_array_length(public.current_campaigns())$q$, 5, '{}'),
  ('day 3 of 21, with its banner',                    'c6000000-0000-4000-8000-000000000001', $q$select count(*) from jsonb_array_elements(public.current_campaigns()) c
      where c ->> 'title' = '21 Days of Prayer' and (c ->> 'day')::int = 3 and (c ->> 'days')::int = 21 and c ->> 'state' = 'current' and c -> 'banner' ->> 'key' like 'public/%'$q$, 1, '{}'),
  ('the one to come says so',                         'c6000000-0000-4000-8000-000000000001', $q$select count(*) from jsonb_array_elements(public.current_campaigns()) c where c ->> 'title' = 'Harvest' and c ->> 'state' = 'upcoming' and (c ->> 'day')::int = 0$q$, 1, '{}'),
  ('another church sees none',                        'c8000000-0000-4000-8000-000000000001', $q$select count(*) from public.forum_campaigns$q$, 0, '{}'),
-- Posting under a campaign
  ('a member posts in an open campaign',              'c6000000-0000-4000-8000-000000000001', $q$select (public.create_forum_post('0f100000-0000-4000-8000-000000000001', (select tag_id from public.forum_campaigns where title = '21 Days of Prayer'), 'Day 3: praying for our city') ->> 'status' = 'published')::int$q$, 1, '{}'),
  ('but not in one for leaders',                      'c6000000-0000-4000-8000-000000000001', $q$select (public.test_refusal($x$select public.create_forum_post(gen_random_uuid(), (select tag_id from public.forum_campaigns where title = 'Leaders Week'), 'Hi')$x$) = 'leaders_only')::int$q$, 1, '{}'),
  ('a cell leader can',                               'c7000000-0000-4000-8000-000000000001', $q$select (public.create_forum_post('0f100000-0000-4000-8000-000000000002', (select tag_id from public.forum_campaigns where title = 'Leaders Week'), 'Leaders, let us pray') ->> 'status' = 'published')::int$q$, 1, '{}'),
  ('and so can staff',                                'c2000000-0000-4000-8000-000000000001', $q$select (public.create_forum_post('0f100000-0000-4000-8000-000000000003', (select tag_id from public.forum_campaigns where title = 'Leaders Week'), 'Thank you, leaders') ->> 'status' = 'published')::int$q$, 1, '{}'),
  ('everyone may comment there',                      'c6000000-0000-4000-8000-000000000001', $q$select (public.add_forum_comment(gen_random_uuid(), '0f100000-0000-4000-8000-000000000002', 'Amen!') ->> 'status' = 'published')::int$q$, 1, '{}'),
  ('nobody posts before a campaign starts',           'c2000000-0000-4000-8000-000000000001', $q$select (public.test_refusal($x$select public.create_forum_post(gen_random_uuid(), (select tag_id from public.forum_campaigns where title = 'Harvest'), 'Early')$x$) = 'campaign_closed')::int$q$, 1, '{}'),
  ('nor moves a post into one that hasn''t',          'c6000000-0000-4000-8000-000000000001', $q$select (public.test_refusal($x$select public.edit_forum_post('0f100000-0000-4000-8000-000000000001', 'Moved', null, '{}', (select tag_id from public.forum_campaigns where title = 'Harvest'))$x$) = 'campaign_closed')::int$q$, 1, '{}'),
-- The night after the last day
  ('the night after, they are archived',              null, $q$select private.archive_campaigns(pg_temp.today() + 19)$q$, 3, '{}'),
  ('so only what is still on shows on top',           'c6000000-0000-4000-8000-000000000001', $q$select jsonb_array_length(public.current_campaigns())$q$, 2, '{}'),
  ('the tag is turned off',                           null, $q$select count(*) from public.forum_tags t join public.forum_campaigns c on c.tag_id = t.id where c.title = '21 Days of Prayer' and not t.active$q$, 1, '{}'),
  ('so nobody posts there any more',                  'c6000000-0000-4000-8000-000000000001', $q$select (public.test_refusal($x$select public.create_forum_post(gen_random_uuid(), (select tag_id from public.forum_campaigns where title = '21 Days of Prayer'), 'Late')$x$) = 'not_found')::int$q$, 1, '{}'),
  ('archiving again changes nothing',                 null, $q$select private.archive_campaigns(pg_temp.today() + 19)$q$, 0, '{}'),
-- Past Campaigns
  ('the archive lists them',                          'c6000000-0000-4000-8000-000000000001', $q$select jsonb_array_length(public.past_campaigns())$q$, 3, '{}'),
  ('and finds one by a word',                         'c6000000-0000-4000-8000-000000000001', $q$select count(*) from jsonb_array_elements(public.past_campaigns('prayer')) c where c ->> 'title' = '21 Days of Prayer' and (c ->> 'posts')::int = 1 and c ->> 'state' = 'past'$q$, 1, '{}'),
  ('or in its description',                           'c6000000-0000-4000-8000-000000000001', $q$select jsonb_array_length(public.past_campaigns('every morning'))$q$, 1, '{}'),
  ('a page at a time',                                'c6000000-0000-4000-8000-000000000001', $q$select jsonb_array_length(public.past_campaigns(null, null, null, 2))$q$, 2, '{}'),
  ('its posts can still be read',                     'c6000000-0000-4000-8000-000000000001', $q$select jsonb_array_length(public.forum_feed((select tag_id from public.forum_campaigns where title = '21 Days of Prayer')) -> 'posts')$q$, 1, '{}'),
-- Changing, ending, deleting
  ('moving the end date on brings it back',           'c2000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.save_campaign((select id from public.forum_campaigns where title = '21 Days of Prayer'), '21 Days of Prayer', pg_temp.today() - 2, pg_temp.today() + 25, 'open', 'Pray with us every morning')) x$q$, 1, '{}'),
  ('with its tag on again',                           null, $q$select count(*) from public.forum_tags t join public.forum_campaigns c on c.tag_id = t.id where c.title = '21 Days of Prayer' and t.active and c.archived_at is null$q$, 1, '{}'),
  ('a campaign with posts is not deleted',            'c2000000-0000-4000-8000-000000000001', $q$select (public.test_refusal($x$select public.delete_campaign((select id from public.forum_campaigns where title = 'Leaders Week'))$x$) = 'has_posts')::int$q$, 1, '{}'),
  ('one without posts is, with its tag',              'c2000000-0000-4000-8000-000000000001', $q$select public.delete_campaign((select c.id from public.forum_campaigns c join public.forum_tags t on t.id = c.tag_id where t.name = 'Revival 2'))::int$q$, 1, '{}'),
  ('so the tag is gone',                              null, $q$select count(*) from public.forum_tags where organization_id = 'a0000000-0000-4000-8000-000000000001' and name = 'Revival 2'$q$, 0, '{}'),
  ('a member cannot delete one',                      'c6000000-0000-4000-8000-000000000001', $q$select (public.test_refusal($x$select public.delete_campaign((select id from public.forum_campaigns where title = 'Revival'))$x$) = 'not_allowed')::int$q$, 1, '{}'),
  ('housekeeping archives them each night',           'ffffffff-ffff-ffff-ffff-ffffffffffff', $q$select (public.run_housekeeping() ? 'campaigns_archived')::int$q$, 1, '{}');

-- The checks run as other roles, so they get the dates and tags written in.
update checks set q = replace(q, 'pg_temp.today()', format('%L::date', pg_temp.today()));

insert into results (name, got, want)
select name, pg_temp.as_user(uid, q, extra), want from checks order by n;

select name, got, want, case when got = want then 'pass' else 'FAIL' end as result from results order by n;
