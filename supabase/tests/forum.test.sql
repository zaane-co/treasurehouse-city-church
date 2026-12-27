-- The community forum and its moderation (roadmap 1.14, 1.15; P6). Run with: npm run db:test
-- c1 Super Admin, c2 pastor of every branch, c3 pastor of A1, c4 administrator of A1, c5 finance
-- officer, c6 member (A1, adult once their birthday is added), c7 a 15-year-old (A1), c8 church B.
-- Added here: cc, an adult member of A2, and cb, a 10-year-old.

-- Answers with the refusal's key (or 'ok'), so a check can see why something was refused.
create function public.test_refusal(q text) returns text language plpgsql as $$
begin
  execute q;
  return 'ok';
exception when others then
  return sqlerrm;
end $$;
grant execute on function public.test_refusal(text) to authenticated;

insert into public.members (id, organization_id, branch_id, first_name, last_name, date_of_birth) values
  ('e5000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Little', 'One', current_date - interval '10 years'),
  ('ec000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'Ada', 'Okafor', '1985-05-05');
update public.members set date_of_birth = current_date - interval '15 years' where id = 'e3000000-0000-4000-8000-000000000001';
insert into auth.users (id, email, email_confirmed_at, aud, role) values
  ('cb000000-0000-4000-8000-000000000001', 'child@a.test', now(), 'authenticated', 'authenticated'),
  ('cc000000-0000-4000-8000-000000000001', 'ada@a.test', now(), 'authenticated', 'authenticated');
insert into public.profiles (id, open_id, email, full_name, member_id) values
  ('fb000000-0000-4000-8000-000000000001', 'test:child', 'child@a.test', 'Little One', 'e5000000-0000-4000-8000-000000000001'),
  ('fc000000-0000-4000-8000-000000000001', 'test:ada', 'ada@a.test', 'Ada Okafor', 'ec000000-0000-4000-8000-000000000001');

insert into public.forum_tags (id, organization_id, name, youth, active) values
  ('7a000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'Test talk', false, true),
  ('7a000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'Test youth', true, true),
  ('7a000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001', 'Test retired', false, false);

-- A finished picture of c6's, and one of someone else's.
insert into public.uploads (id, organization_id, owner_profile_id, purpose, visibility, object_key, content_type, byte_size, status, ready_at) values
  ('0a000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'f6000000-0000-4000-8000-000000000001', 'post_image', 'public',
   'public/a0000000-0000-4000-8000-000000000001/post_image/0a000000-0000-4000-8000-000000000001.webp', 'image/webp', 1000, 'ready', now()),
  ('0a000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'fc000000-0000-4000-8000-000000000001', 'post_image', 'public',
   'public/a0000000-0000-4000-8000-000000000001/post_image/0a000000-0000-4000-8000-000000000002.webp', 'image/webp', 1000, 'ready', now());

insert into checks (name, uid, q, want, extra) values
-- Tags
  ('the church sees the tags',                        'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.forum_tags where id::text like '7a000000%'$q$, 3, '{}'),
  ('an administrator adds one',                       'c4000000-0000-4000-8000-000000000001', $q$with x as (insert into public.forum_tags (organization_id, name) values ('a0000000-0000-4000-8000-000000000001', 'Test notices') returning 1) select count(*) from x$q$, 1, '{}'),
  ('a member cannot',                                 'c6000000-0000-4000-8000-000000000001', $q$with x as (insert into public.forum_tags (organization_id, name) values ('a0000000-0000-4000-8000-000000000001', 'Mine') returning 1) select count(*) from x$q$, -1, '{}'),
  ('another church sees none of them',                'c8000000-0000-4000-8000-000000000001', $q$select count(*) from public.forum_tags where organization_id = 'a0000000-0000-4000-8000-000000000001'$q$, 0, '{}'),
-- Who may post (P6)
  ('without a date of birth, it is asked for first',  'c6000000-0000-4000-8000-000000000001', $q$select (public.test_refusal($x$select public.create_forum_post('0f000000-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-000000000001', 'Hello church')$x$) = 'needs_birth_date')::int$q$, 1, '{}'),
  ('they add it in My details',                       null, $q$with x as (update public.members set date_of_birth = '1990-01-01' where id = 'e1000000-0000-4000-8000-000000000001' returning 1) select count(*) from x$q$, 1, '{}'),
  ('once given, an adult''s post appears at once',    'c6000000-0000-4000-8000-000000000001', $q$with d as (select 1) select (public.create_forum_post('0f000000-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-000000000001', '  Hello church  ') ->> 'status' = 'published')::int$q$, 1, '{}'),
  ('sending it again makes no second post',           'c6000000-0000-4000-8000-000000000001', $q$select (public.create_forum_post('0f000000-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-000000000001', 'Hello church') ->> 'id' = '0f000000-0000-4000-8000-000000000001')::int$q$, 1, '{}'),
  ('there is one, trimmed, in the author''s branch',  null, $q$select count(*) from public.forum_posts where id = '0f000000-0000-4000-8000-000000000001' and body = 'Hello church' and branch_id = 'a1000000-0000-4000-8000-000000000001'$q$, 1, '{}'),
  ('the church sees it',                              'cc000000-0000-4000-8000-000000000001', $q$select count(*) from public.forum_posts where id = '0f000000-0000-4000-8000-000000000001'$q$, 1, '{}'),
  ('another church does not',                         'c8000000-0000-4000-8000-000000000001', $q$select count(*) from public.forum_posts$q$, 0, '{}'),
  ('nor can they post into ours',                     'c8000000-0000-4000-8000-000000000001', $q$select (public.test_refusal($x$select public.create_forum_post(gen_random_uuid(), '7a000000-0000-4000-8000-000000000001', 'Hi')$x$) = 'not_found')::int$q$, 1, '{}'),
  ('an under-13 only reads',                          'cb000000-0000-4000-8000-000000000001', $q$select (public.test_refusal($x$select public.create_forum_post(gen_random_uuid(), '7a000000-0000-4000-8000-000000000002', 'Hi')$x$) = 'too_young')::int$q$, 1, '{}'),
  ('a 15-year-old posts only under Youth',            'c7000000-0000-4000-8000-000000000001', $q$select (public.test_refusal($x$select public.create_forum_post(gen_random_uuid(), '7a000000-0000-4000-8000-000000000001', 'Hi')$x$) = 'youth_only')::int$q$, 1, '{}'),
  ('and there it waits for approval',                 'c7000000-0000-4000-8000-000000000001', $q$select (public.create_forum_post('0f000000-0000-4000-8000-000000000002', '7a000000-0000-4000-8000-000000000002', 'Youth night was great') ->> 'status' = 'pending')::int$q$, 1, '{}'),
  ('nobody else sees it yet',                         'cc000000-0000-4000-8000-000000000001', $q$select count(*) from public.forum_posts where id = '0f000000-0000-4000-8000-000000000002'$q$, 0, '{}'),
  ('the writer does',                                 'c7000000-0000-4000-8000-000000000001', $q$select count(*) from public.forum_posts where id = '0f000000-0000-4000-8000-000000000002' and status = 'pending'$q$, 1, '{}'),
  ('a retired tag takes no posts',                    'cc000000-0000-4000-8000-000000000001', $q$select (public.test_refusal($x$select public.create_forum_post(gen_random_uuid(), '7a000000-0000-4000-8000-000000000003', 'Hi')$x$) = 'not_found')::int$q$, 1, '{}'),
  ('a link must be https',                            'cc000000-0000-4000-8000-000000000001', $q$select (public.test_refusal($x$select public.create_forum_post(gen_random_uuid(), '7a000000-0000-4000-8000-000000000001', 'Look', 'javascript:alert(1)')$x$) = 'bad_link')::int$q$, 1, '{}'),
  ('pictures must be your own',                       'cc000000-0000-4000-8000-000000000001', $q$select (public.test_refusal($x$select public.create_forum_post(gen_random_uuid(), '7a000000-0000-4000-8000-000000000001', 'Look', null, '{0a000000-0000-4000-8000-000000000001}')$x$) = 'bad_images')::int$q$, 1, '{}'),
  ('a post with a picture and a link',                'c6000000-0000-4000-8000-000000000001', $q$select (public.create_forum_post('0f000000-0000-4000-8000-000000000003', '7a000000-0000-4000-8000-000000000001', 'Our outreach', 'https://example.com/outreach', '{0a000000-0000-4000-8000-000000000001}') ->> 'status' = 'published')::int$q$, 1, '{}'),
  ('a member of branch A2 posts',                     'cc000000-0000-4000-8000-000000000001', $q$select (public.create_forum_post('0f000000-0000-4000-8000-000000000004', '7a000000-0000-4000-8000-000000000001', 'Greetings from A2', null, '{0a000000-0000-4000-8000-000000000002}') ->> 'status' = 'published')::int$q$, 1, '{}'),
  ('staff post without a date of birth',              'c2000000-0000-4000-8000-000000000001', $q$select (public.create_forum_post('0f000000-0000-4000-8000-000000000005', '7a000000-0000-4000-8000-000000000001', 'Welcome, everyone') ->> 'status' = 'published')::int$q$, 1, '{}'),
  ('nobody writes posts directly',                    'c6000000-0000-4000-8000-000000000001', $q$with x as (insert into public.forum_posts (organization_id, author_profile_id, tag_id, body) values ('a0000000-0000-4000-8000-000000000001', 'f6000000-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-000000000001', 'x') returning 1) select count(*) from x$q$, -1, '{}'),
  ('nor changes them directly',                       'c6000000-0000-4000-8000-000000000001', $q$with x as (update public.forum_posts set amen_count = 999 returning 1) select count(*) from x$q$, -1, '{}'),
-- Approval
  ('the queue shows the waiting post to its branch''s pastor', 'c3000000-0000-4000-8000-000000000001', $q$select ((public.forum_queue() -> 'pending_posts') @> '[{"id":"0f000000-0000-4000-8000-000000000002"}]')::int$q$, 1, '{}'),
  ('a finance officer has no queue',                  'c5000000-0000-4000-8000-000000000001', $q$select jsonb_array_length(public.forum_queue() -> 'pending_posts')$q$, -1, '{}'),
  ('the pastor approves it',                          'c3000000-0000-4000-8000-000000000001', $q$select (public.moderate_forum_post('0f000000-0000-4000-8000-000000000002', 'approve') = 'published')::int$q$, 1, '{}'),
  ('now the church sees it',                          'cc000000-0000-4000-8000-000000000001', $q$select count(*) from public.forum_posts where id = '0f000000-0000-4000-8000-000000000002'$q$, 1, '{}'),
-- Comments and replies
  ('a member comments',                               'cc000000-0000-4000-8000-000000000001', $q$select (public.add_forum_comment('0c000000-0000-4000-8000-000000000001', '0f000000-0000-4000-8000-000000000003', 'Well done!') ->> 'status' = 'published')::int$q$, 1, '{}'),
  ('the author replies',                              'c6000000-0000-4000-8000-000000000001', $q$select (public.add_forum_comment('0c000000-0000-4000-8000-000000000002', '0f000000-0000-4000-8000-000000000003', 'Thank you', '0c000000-0000-4000-8000-000000000001') ->> 'status' = 'published')::int$q$, 1, '{}'),
  ('a reply to a reply',                              'c2000000-0000-4000-8000-000000000001', $q$select (public.add_forum_comment('0c000000-0000-4000-8000-000000000003', '0f000000-0000-4000-8000-000000000003', 'Amen', '0c000000-0000-4000-8000-000000000002') ->> 'status' = 'published')::int$q$, 1, '{}'),
  ('joins the same thread',                           null, $q$select count(*) from public.forum_comments c where c.id = '0c000000-0000-4000-8000-000000000003' and c.parent_id = '0c000000-0000-4000-8000-000000000001'$q$, 1, '{}'),
  ('the post counts three comments',                  'cc000000-0000-4000-8000-000000000001', $q$select comment_count from public.forum_posts where id = '0f000000-0000-4000-8000-000000000003'$q$, 3, '{}'),
  ('a 15-year-old comments only under Youth',         'c7000000-0000-4000-8000-000000000001', $q$select (public.test_refusal($x$select public.add_forum_comment(gen_random_uuid(), '0f000000-0000-4000-8000-000000000003', 'Nice')$x$) = 'youth_only')::int$q$, 1, '{}'),
  ('and their comment there waits too',               'c7000000-0000-4000-8000-000000000001', $q$select (public.add_forum_comment('0c000000-0000-4000-8000-000000000004', '0f000000-0000-4000-8000-000000000002', 'See you Friday') ->> 'status' = 'pending')::int$q$, 1, '{}'),
  ('which others don''t see',                         'cc000000-0000-4000-8000-000000000001', $q$select count(*) from public.forum_comments where id = '0c000000-0000-4000-8000-000000000004'$q$, 0, '{}'),
  ('nor count',                                       'cc000000-0000-4000-8000-000000000001', $q$select comment_count from public.forum_posts where id = '0f000000-0000-4000-8000-000000000002'$q$, 0, '{}'),
-- Reactions
  ('Amen',                                            'cc000000-0000-4000-8000-000000000001', $q$select (public.set_forum_reaction('0f000000-0000-4000-8000-000000000003', 'amen') ->> 'amen_count')::int$q$, 1, '{}'),
  ('twice is still one',                              'cc000000-0000-4000-8000-000000000001', $q$select (public.set_forum_reaction('0f000000-0000-4000-8000-000000000003', 'amen') ->> 'amen_count')::int$q$, 1, '{}'),
  ('and Like',                                        'c2000000-0000-4000-8000-000000000001', $q$select (public.set_forum_reaction('0f000000-0000-4000-8000-000000000003', 'like') ->> 'like_count')::int$q$, 1, '{}'),
  ('taken back',                                      'c2000000-0000-4000-8000-000000000001', $q$select (public.set_forum_reaction('0f000000-0000-4000-8000-000000000003', 'like', false) ->> 'like_count')::int$q$, 0, '{}'),
  ('an under-13 doesn''t react',                      'cb000000-0000-4000-8000-000000000001', $q$select (public.test_refusal($x$select public.set_forum_reaction('0f000000-0000-4000-8000-000000000003', 'amen')$x$) = 'too_young')::int$q$, 1, '{}'),
  ('people see only their own reactions',             'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.forum_reactions$q$, 0, '{}'),
-- Reports
  ('a member reports a post',                         'cc000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.report_forum_content('0f000000-0000-4000-8000-000000000001', 'spam', null, 'Selling things')) x$q$, 1, '{}'),
  ('reporting it again makes no second report',       'cc000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.report_forum_content('0f000000-0000-4000-8000-000000000001', 'offensive')) x$q$, 1, '{}'),
  ('so there is one',                                 null, $q$select count(*) from public.forum_reports where post_id = '0f000000-0000-4000-8000-000000000001'$q$, 1, '{}'),
  ('and a comment',                                   'c6000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.report_forum_content('0f000000-0000-4000-8000-000000000003', 'other', '0c000000-0000-4000-8000-000000000001')) x$q$, 1, '{}'),
  ('nobody reports their own',                        'c6000000-0000-4000-8000-000000000001', $q$select (public.test_refusal($x$select public.report_forum_content('0f000000-0000-4000-8000-000000000001', 'spam')$x$) = 'not_allowed')::int$q$, 1, '{}'),
  ('the reporter sees their report, the author doesn''t', 'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.forum_reports where post_id = '0f000000-0000-4000-8000-000000000001'$q$, 0, '{}'),
  ('the branch''s pastor sees both in the queue',     'c3000000-0000-4000-8000-000000000001', $q$select jsonb_array_length(public.forum_queue() -> 'reports')$q$, 2, '{}'),
-- Branch scope
  ('an A1 pastor cannot moderate an A2 post',         'c3000000-0000-4000-8000-000000000001', $q$select (public.test_refusal($x$select public.moderate_forum_post('0f000000-0000-4000-8000-000000000004', 'pin')$x$) = 'not_allowed')::int$q$, 1, '{}'),
  ('nor sees its reports',                            'c3000000-0000-4000-8000-000000000001', $q$select count(*) from public.forum_reports r join public.forum_posts p on p.id = r.post_id where p.branch_id = 'a2000000-0000-4000-8000-000000000001'$q$, 0, '{}'),
  ('the pastor of every branch can',                  'c2000000-0000-4000-8000-000000000001', $q$select (public.moderate_forum_post('0f000000-0000-4000-8000-000000000004', 'pin') = 'published')::int$q$, 1, '{}'),
  ('a member cannot moderate',                        'c6000000-0000-4000-8000-000000000001', $q$select (public.test_refusal($x$select public.moderate_forum_post('0f000000-0000-4000-8000-000000000003', 'lock')$x$) = 'not_allowed')::int$q$, 1, '{}'),
  ('nor a finance officer',                           'c5000000-0000-4000-8000-000000000001', $q$select (public.test_refusal($x$select public.moderate_forum_post('0f000000-0000-4000-8000-000000000003', 'lock')$x$) = 'not_allowed')::int$q$, 1, '{}'),
-- Remove, lock, restore
  ('the A1 administrator removes the reported post',  'c4000000-0000-4000-8000-000000000001', $q$select (public.moderate_forum_post('0f000000-0000-4000-8000-000000000001', 'remove', 'Advertising is not allowed') = 'removed')::int$q$, 1, '{}'),
  ('which closes its report',                         null, $q$select count(*) from public.forum_reports where post_id = '0f000000-0000-4000-8000-000000000001' and status = 'actioned' and resolved_by_profile_id = 'f4000000-0000-4000-8000-000000000001'$q$, 1, '{}'),
  ('the church no longer sees it',                    'cc000000-0000-4000-8000-000000000001', $q$select count(*) from public.forum_posts where id = '0f000000-0000-4000-8000-000000000001'$q$, 0, '{}'),
  ('the author sees why',                             'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.forum_posts where id = '0f000000-0000-4000-8000-000000000001' and removed_reason = 'Advertising is not allowed'$q$, 1, '{}'),
  ('and it is in the audit log',                      null, $q$select count(*) from public.audit_events where action = 'forum.post.remove' and resource_id = '0f000000-0000-4000-8000-000000000001' and actor_profile_id = 'f4000000-0000-4000-8000-000000000001'$q$, 1, '{}'),
  ('nobody can comment on a removed post',            'c2000000-0000-4000-8000-000000000001', $q$select (public.test_refusal($x$select public.add_forum_comment(gen_random_uuid(), '0f000000-0000-4000-8000-000000000001', 'Hm')$x$) = 'not_found')::int$q$, 1, '{}'),
  ('a removed comment',                               'c3000000-0000-4000-8000-000000000001', $q$select (public.moderate_forum_comment('0c000000-0000-4000-8000-000000000001', 'remove', 'Off topic') = 'removed')::int$q$, 1, '{}'),
  ('leaves the count, and closes its report',         null, $q$select (select comment_count from public.forum_posts where id = '0f000000-0000-4000-8000-000000000003') * 10 + (select count(*) from public.forum_reports where comment_id = '0c000000-0000-4000-8000-000000000001' and status = 'actioned')$q$, 21, '{}'),
  ('a locked post takes no comments',                 'c3000000-0000-4000-8000-000000000001', $q$select (public.moderate_forum_post('0f000000-0000-4000-8000-000000000003', 'lock') = 'published')::int$q$, 1, '{}'),
  ('so a member is told it is locked',                'cc000000-0000-4000-8000-000000000001', $q$select (public.test_refusal($x$select public.add_forum_comment(gen_random_uuid(), '0f000000-0000-4000-8000-000000000003', 'One more')$x$) = 'locked')::int$q$, 1, '{}'),
  ('restored, it is back',                            'c1000000-0000-4000-8000-000000000001', $q$select (public.moderate_forum_post('0f000000-0000-4000-8000-000000000001', 'restore') = 'published')::int$q$, 1, '{}'),
-- Muting
  ('the A1 pastor mutes an A1 member',                'c3000000-0000-4000-8000-000000000001', $q$select public.mute_forum_member('f6000000-0000-4000-8000-000000000001', now() + interval '7 days', 'Cooling off')::int$q$, 1, '{}'),
  ('who can no longer post',                          'c6000000-0000-4000-8000-000000000001', $q$select (public.test_refusal($x$select public.create_forum_post(gen_random_uuid(), '7a000000-0000-4000-8000-000000000001', 'Again')$x$) = 'muted')::int$q$, 1, '{}'),
  ('or comment',                                      'c6000000-0000-4000-8000-000000000001', $q$select (public.test_refusal($x$select public.add_forum_comment(gen_random_uuid(), '0f000000-0000-4000-8000-000000000004', 'Hi')$x$) = 'muted')::int$q$, 1, '{}'),
  ('but still reads and reacts',                      'c6000000-0000-4000-8000-000000000001', $q$select (public.set_forum_reaction('0f000000-0000-4000-8000-000000000004', 'amen') ->> 'amen_count')::int$q$, 1, '{}'),
  ('and sees that they are muted',                    'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.forum_mutes where reason = 'Cooling off'$q$, 1, '{}'),
  ('an A1 pastor cannot mute an A2 member',           'c3000000-0000-4000-8000-000000000001', $q$select (public.test_refusal($x$select public.mute_forum_member('fc000000-0000-4000-8000-000000000001')$x$) = 'not_allowed')::int$q$, 1, '{}'),
  ('nobody mutes staff',                              'c1000000-0000-4000-8000-000000000001', $q$select (public.test_refusal($x$select public.mute_forum_member('f5000000-0000-4000-8000-000000000001')$x$) = 'not_allowed')::int$q$, 1, '{}'),
  ('mutes are logged',                                null, $q$select count(*) from public.audit_events where action = 'forum.mute' and resource_id = 'f6000000-0000-4000-8000-000000000001'$q$, 1, '{}'),
  ('unmuted, they post again',                        'c3000000-0000-4000-8000-000000000001', $q$select public.unmute_forum_member('f6000000-0000-4000-8000-000000000001')::int$q$, 1, '{}'),
  ('and their post goes up',                          'c6000000-0000-4000-8000-000000000001', $q$select (public.create_forum_post('0f000000-0000-4000-8000-000000000006', '7a000000-0000-4000-8000-000000000001', 'Back again') ->> 'status' = 'published')::int$q$, 1, '{}'),
-- Reading
  ('the feed comes a page at a time',                 'cc000000-0000-4000-8000-000000000001', $q$select jsonb_array_length(public.forum_feed(null, null, null, 2) -> 'posts')$q$, 2, '{}'),
  ('with where the next page starts',                 'cc000000-0000-4000-8000-000000000001', $q$select ((public.forum_feed(null, null, null, 2) -> 'next') ? 'before_id')::int$q$, 1, '{}'),
  ('and the next page has the rest',                  'cc000000-0000-4000-8000-000000000001', $q$with f as (select public.forum_feed(null, null, null, 2) -> 'next' n)
      select jsonb_array_length(public.forum_feed(null, (n ->> 'before')::timestamptz, (n ->> 'before_id')::uuid, 50) -> 'posts') from f$q$, 3, '{}'),
  ('the pinned post is on top, not in the list',      'cc000000-0000-4000-8000-000000000001', $q$select (jsonb_array_length(public.forum_feed() -> 'pinned') = 1 and not (public.forum_feed() -> 'posts') @> '[{"id":"0f000000-0000-4000-8000-000000000004"}]')::int$q$, 1, '{}'),
  ('a tag filters the feed',                          'cc000000-0000-4000-8000-000000000001', $q$select jsonb_array_length(public.forum_feed('7a000000-0000-4000-8000-000000000002') -> 'posts')$q$, 1, '{}'),
  ('posts show the author and their pictures',        'cc000000-0000-4000-8000-000000000001', $q$select count(*) from jsonb_array_elements(public.forum_feed() -> 'posts') p
      where p ->> 'id' = '0f000000-0000-4000-8000-000000000003' and p ->> 'author' = 'Member One' and jsonb_array_length(p -> 'images') = 1 and p ->> 'link_url' = 'https://example.com/outreach'$q$, 1, '{}'),
  ('and staff have a badge',                          'cc000000-0000-4000-8000-000000000001', $q$select count(*) from jsonb_array_elements(public.forum_feed() -> 'posts') p where p ->> 'id' = '0f000000-0000-4000-8000-000000000005' and p ->> 'author_role' = 'pastor'$q$, 1, '{}'),
  ('a post opens with its comments',                  'c7000000-0000-4000-8000-000000000001', $q$select jsonb_array_length(public.forum_post('0f000000-0000-4000-8000-000000000003') -> 'comments')$q$, 2, '{}'),
  ('the removed one''s writer still sees it',          'cc000000-0000-4000-8000-000000000001', $q$select count(*) from jsonb_array_elements(public.forum_post('0f000000-0000-4000-8000-000000000003') -> 'comments') c where c ->> 'status' = 'removed' and c ->> 'removed_reason' = 'Off topic'$q$, 1, '{}'),
  ('a moderator also sees the removed one',           'c3000000-0000-4000-8000-000000000001', $q$select jsonb_array_length(public.forum_post('0f000000-0000-4000-8000-000000000003') -> 'comments')$q$, 3, '{}'),
  ('another church cannot open it',                   'c8000000-0000-4000-8000-000000000001', $q$select (public.forum_post('0f000000-0000-4000-8000-000000000003') is null)::int$q$, 1, '{}'),
-- Editing and deleting
  ('the author edits their post',                     'c6000000-0000-4000-8000-000000000001', $q$select (public.edit_forum_post('0f000000-0000-4000-8000-000000000006', 'Back again, edited') ->> 'status' = 'published')::int$q$, 1, '{}'),
  ('nobody else can',                                 'cc000000-0000-4000-8000-000000000001', $q$select (public.test_refusal($x$select public.edit_forum_post('0f000000-0000-4000-8000-000000000006', 'Mine now')$x$) = 'not_found')::int$q$, 1, '{}'),
  ('a 15-year-old''s edit waits for approval again',  'c7000000-0000-4000-8000-000000000001', $q$select (public.edit_forum_post('0f000000-0000-4000-8000-000000000002', 'Youth night was great!') ->> 'status' = 'pending')::int$q$, 1, '{}'),
  ('the author deletes their post',                   'c6000000-0000-4000-8000-000000000001', $q$select public.delete_forum_post('0f000000-0000-4000-8000-000000000003')::int$q$, 1, '{}'),
  ('with its comments',                               null, $q$select count(*) from public.forum_comments where post_id = '0f000000-0000-4000-8000-000000000003'$q$, 0, '{}'),
  ('nobody deletes someone else''s',                  'c6000000-0000-4000-8000-000000000001', $q$select public.delete_forum_post('0f000000-0000-4000-8000-000000000004')::int$q$, 0, '{}');

insert into results (name, got, want)
select name, pg_temp.as_user(uid, q, extra), want from checks order by n;

select name, got, want, case when got = want then 'pass' else 'FAIL' end as result from results order by n;
