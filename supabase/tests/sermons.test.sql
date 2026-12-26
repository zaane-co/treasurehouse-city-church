-- Sermon library (roadmap 1.10). Run with: npm run db:test
-- c2 pastor, c3 pastor of branch A1, c4 administrator (A1), c5 finance officer, c6 member,
-- c8 church B's Super Admin; the all-zero id is a signed-out visitor.

create function pg_temp.add(id text, status text, branch text default null, provider text default 'youtube',
                            video text default 'dQw4w9WgXcQ', org text default 'a0000000-0000-4000-8000-000000000001')
returns text language sql as $$
  select format($f$with x as (insert into public.sermons (id, organization_id, branch_id, status, title, speaker, series, tags, preached_on, provider, video_id)
                   values (%L, %L, %L, %L, 'Walking in faith', 'Pastor A', 'Faith', '{" Faith ","faith","Hope",""}', '2026-12-20', %L, %L) returning 1)
                   select count(*) from x$f$, id, org, branch, status, provider, video)
$$;

insert into checks (name, uid, q, want, extra) values
-- Who writes
  ('a pastor adds a published sermon',               'c2000000-0000-4000-8000-000000000001', pg_temp.add('5e000000-0000-4000-8000-000000000001', 'published'), 1, '{}'),
  ('an administrator adds a draft for their branch', 'c4000000-0000-4000-8000-000000000001', pg_temp.add('5e000000-0000-4000-8000-000000000002', 'draft', 'a1000000-0000-4000-8000-000000000001', 'youtube', 'a_B-c1D2e3F'), 1, '{}'),
  ('but not for a branch they don''t cover',         'c4000000-0000-4000-8000-000000000001', pg_temp.add('5e000000-0000-4000-8000-000000000003', 'draft', 'a2000000-0000-4000-8000-000000000001'), -1, '{}'),
  ('a finance officer cannot add sermons',           'c5000000-0000-4000-8000-000000000001', pg_temp.add('5e000000-0000-4000-8000-000000000004', 'published'), -1, '{}'),
  ('nor a member',                                   'c6000000-0000-4000-8000-000000000001', pg_temp.add('5e000000-0000-4000-8000-000000000005', 'published'), -1, '{}'),
  ('nor a signed-out visitor',                       '00000000-0000-0000-0000-000000000000', pg_temp.add('5e000000-0000-4000-8000-000000000006', 'published'), -1, '{}'),
  ('nor another church''s Super Admin, into ours',   'c8000000-0000-4000-8000-000000000001', pg_temp.add('5e000000-0000-4000-8000-000000000007', 'published'), -1, '{}'),
-- What a video may be
  ('a YouTube id must be 11 characters',             null, pg_temp.add('5e000000-0000-4000-8000-000000000008', 'draft', null, 'youtube', 'short'), -1, '{}'),
  ('a YouTube id has no other characters',           null, pg_temp.add('5e000000-0000-4000-8000-000000000009', 'draft', null, 'youtube', 'dQw4w9W<XcQ'), -1, '{}'),
  ('Vimeo is not accepted (YouTube only)',           null, pg_temp.add('5e000000-0000-4000-8000-000000000010', 'draft', null, 'vimeo', '76979871'), -1, '{}'),
  ('nor anything else',                              null, pg_temp.add('5e000000-0000-4000-8000-000000000012', 'draft', null, 'facebook', '123456789'), -1, '{}'),
  ('tags are trimmed, lower case and not repeated',  null, $q$select count(*) from public.sermons where id = '5e000000-0000-4000-8000-000000000001' and tags = '{faith,hope}'$q$, 1, '{}'),
  ('publishing records when',                        null, $q$select count(*) from public.sermons where id = '5e000000-0000-4000-8000-000000000001' and published_at is not null and created_by_profile_id = 'f2000000-0000-4000-8000-000000000001'$q$, 1, '{}'),
-- Who reads
  ('a signed-out visitor sees published sermons',    '00000000-0000-0000-0000-000000000000', $q$select count(*) from public.sermons where id::text like '5e000000%'$q$, 1, '{}'),
  ('a member sees them too, but not drafts',         'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.sermons where id::text like '5e000000%'$q$, 1, '{}'),
  ('the people roles see drafts as well',            'c3000000-0000-4000-8000-000000000001', $q$select count(*) from public.sermons where id::text like '5e000000%'$q$, 2, '{}'),
  ('another church''s Super Admin sees no drafts',   'c8000000-0000-4000-8000-000000000001', $q$select count(*) from public.sermons where id::text like '5e000000%' and status = 'draft'$q$, 0, '{}'),
-- Changing
  ('an administrator publishes their draft',         'c4000000-0000-4000-8000-000000000001', $q$with x as (update public.sermons set status = 'published' where id = '5e000000-0000-4000-8000-000000000002' returning 1) select count(*) from x$q$, 1, '{}'),
  ('a member cannot change a sermon',                'c6000000-0000-4000-8000-000000000001', $q$with x as (update public.sermons set title = 'x' where id::text like '5e000000%' returning 1) select count(*) from x$q$, 0, '{}'),
  ('nor delete one',                                 'c6000000-0000-4000-8000-000000000001', $q$with x as (delete from public.sermons where id::text like '5e000000%' returning 1) select count(*) from x$q$, 0, '{}'),
  ('nor a signed-out visitor',                       '00000000-0000-0000-0000-000000000000', $q$with x as (delete from public.sermons returning 1) select count(*) from x$q$, -1, '{}'),
-- Carrying on where you stopped
  ('a member''s place is saved',                     'c6000000-0000-4000-8000-000000000001', $q$select public.save_sermon_position('5e000000-0000-4000-8000-000000000001', 600, 3600)::int$q$, 1, '{}'),
  ('the first play fills in the sermon''s length',   null, $q$select count(*) from public.sermons where id = '5e000000-0000-4000-8000-000000000001' and duration_seconds = 3600$q$, 1, '{}'),
  ('and updated',                                    'c6000000-0000-4000-8000-000000000001', $q$select public.save_sermon_position('5e000000-0000-4000-8000-000000000001', 1260)::int$q$, 1, '{}'),
  ('they see their own place',                       'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.sermon_positions where position_seconds = 1260 and duration_seconds = 3600 and not finished$q$, 1, '{}'),
  ('nobody else does',                               'c2000000-0000-4000-8000-000000000001', $q$select count(*) from public.sermon_positions$q$, 0, '{}'),
  ('near the end counts as finished',                'c6000000-0000-4000-8000-000000000001', $q$select public.save_sermon_position('5e000000-0000-4000-8000-000000000001', 3590)::int$q$, 1, '{}'),
  ('so it is marked finished',                       'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.sermon_positions where finished$q$, 1, '{}'),
  ('a draft has no place to save',                   'c6000000-0000-4000-8000-000000000001', $q$select public.save_sermon_position('5e000000-0000-4000-8000-000000000099', 10)::int$q$, 0, '{}'),
  ('a silly time is kept within a day',              'c6000000-0000-4000-8000-000000000001', $q$select public.save_sermon_position('5e000000-0000-4000-8000-000000000002', 999999999)::int$q$, 1, '{}'),
  ('a later play does not change the length',        'c6000000-0000-4000-8000-000000000001', $q$select public.save_sermon_position('5e000000-0000-4000-8000-000000000001', 100, 1800)::int$q$, 1, '{}'),
  ('so the sermon keeps its first length',           null, $q$select count(*) from public.sermons where id = '5e000000-0000-4000-8000-000000000001' and duration_seconds = 3600$q$, 1, '{}'),
  ('a signed-out visitor saves nothing',             '00000000-0000-0000-0000-000000000000', $q$select public.save_sermon_position('5e000000-0000-4000-8000-000000000001', 10)::int$q$, -1, '{}'),
  ('nobody writes places directly',                  'c6000000-0000-4000-8000-000000000001', $q$with x as (update public.sermon_positions set position_seconds = 0 returning 1) select count(*) from x$q$, -1, '{}');

insert into results (name, got, want)
select name, pg_temp.as_user(uid, q, extra), want from checks order by n;

select name, got, want, case when got = want then 'pass' else 'FAIL' end as result from results order by n;
