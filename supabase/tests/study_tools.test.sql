-- Study tools (roadmap 1.7). Run with: npm run db:test
-- The member (c6) syncs from a phone; the leader (c7) is someone else; the pastor (c2) and the
-- super admin (c1) must never see a member's private notes.

create function pg_temp.sync(items text, since text default '0') returns text language sql as $$
  select format($f$select jsonb_array_length(public.sync_study_items(%L::jsonb, %s) -> 'items')$f$, items, since)
$$;

insert into checks (name, uid, q, want, extra) values
  ('a member saves a note, a highlight and a bookmark', 'c6000000-0000-4000-8000-000000000001', pg_temp.sync($j$[
     {"id":"5d000000-0000-4000-8000-000000000001","devotional_date":"2026-12-24","kind":"note","note":"Trust in the Lord","edited_at":"2026-12-24T07:00:00Z"},
     {"id":"5d000000-0000-4000-8000-000000000002","devotional_date":"2026-12-24","kind":"highlight","anchor":"memory_verse","quote":"Be still","color":"yellow","edited_at":"2026-12-24T07:01:00Z"},
     {"id":"5d000000-0000-4000-8000-000000000003","devotional_date":"2026-12-25","kind":"bookmark","edited_at":"2026-12-25T06:00:00Z"}]$j$), 3, '{}'),
  ('they come back on a new phone',                     'c6000000-0000-4000-8000-000000000001', pg_temp.sync('[]'), 3, '{}'),
  ('an older edit from another phone loses',            'c6000000-0000-4000-8000-000000000001',
   $q$select count(*) from (select public.sync_study_items('[{"id":"5d000000-0000-4000-8000-000000000001","devotional_date":"2026-12-24","kind":"note","note":"old text","edited_at":"2026-12-24T06:00:00Z"}]')) x$q$, 1, '{}'),
  ('so the note is unchanged',                          'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.study_items where note = 'Trust in the Lord'$q$, 1, '{}'),
  ('a newer edit wins',                                 'c6000000-0000-4000-8000-000000000001',
   $q$select count(*) from (select public.sync_study_items('[{"id":"5d000000-0000-4000-8000-000000000001","devotional_date":"2026-12-24","kind":"note","note":"Trust in the Lord always","edited_at":"2026-12-24T08:00:00Z"}]')) x$q$, 1, '{}'),
  ('so the note has the new words',                     'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.study_items where note = 'Trust in the Lord always'$q$, 1, '{}'),
  ('a phone''s clock in the future can''t win forever', 'c6000000-0000-4000-8000-000000000001',
   $q$select count(*) from (select public.sync_study_items('[{"id":"5d000000-0000-4000-8000-000000000002","devotional_date":"2026-12-24","kind":"highlight","quote":"Be still","color":"green","edited_at":"2099-01-01T00:00:00Z"}]')) x$q$, 1, '{}'),
  ('its time is set to now',                            'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.study_items where color = 'green' and edited_at <= now()$q$, 1, '{}'),
  ('a deletion is kept as a marker',                    'c6000000-0000-4000-8000-000000000001',
   $q$select count(*) from (select public.sync_study_items('[{"id":"5d000000-0000-4000-8000-000000000003","devotional_date":"2026-12-25","kind":"bookmark","deleted":true,"edited_at":"2026-12-25T09:00:00Z"}]')) x$q$, 1, '{}'),
  ('and other phones hear of it',                       'c6000000-0000-4000-8000-000000000001',
   $q$select count(*) from jsonb_array_elements(public.sync_study_items('[]') -> 'items') i where (i ->> 'deleted')::boolean$q$, 1, '{}'),
  ('a sync from the latest version brings nothing new', 'c6000000-0000-4000-8000-000000000001',
   $q$select jsonb_array_length(public.sync_study_items('[]', (public.sync_study_items('[]') ->> 'version')::bigint) -> 'items')$q$, 0, '{}'),
  ('bad entries are skipped and the rest kept',         'c6000000-0000-4000-8000-000000000001', pg_temp.sync($j$[
     {"id":"not-a-uuid","devotional_date":"2026-12-24","kind":"note","edited_at":"2026-12-24T07:00:00Z"},
     {"id":"5d000000-0000-4000-8000-000000000010","devotional_date":"someday","kind":"note","edited_at":"2026-12-24T07:00:00Z"},
     {"id":"5d000000-0000-4000-8000-000000000011","devotional_date":"2026-12-24","kind":"essay","edited_at":"2026-12-24T07:00:00Z"},
     {"id":"5d000000-0000-4000-8000-000000000012","devotional_date":"2026-12-24","kind":"highlight","color":"black","edited_at":"2026-12-24T07:00:00Z"},
     {"id":"5d000000-0000-4000-8000-000000000013","devotional_date":"2026-12-24","kind":"note","note":"kept","edited_at":"2026-12-24T07:00:00Z"}]$j$), 4, '{}'),
-- Private to their owner
  ('someone else sees none of them',                    'c7000000-0000-4000-8000-000000000001', $q$select count(*) from public.study_items$q$, 0, '{}'),
  ('nor in a sync',                                     'c7000000-0000-4000-8000-000000000001', pg_temp.sync('[]'), 0, '{}'),
  ('and cannot overwrite one by its id',                'c7000000-0000-4000-8000-000000000001',
   $q$select count(*) from (select public.sync_study_items('[{"id":"5d000000-0000-4000-8000-000000000001","devotional_date":"2026-12-24","kind":"note","note":"hijacked","edited_at":"2026-12-26T00:00:00Z"}]')) x$q$, 1, '{}'),
  ('so the owner''s note is safe',                      null, $q$select count(*) from public.study_items where note = 'hijacked'$q$, 0, '{}'),
  ('a pastor cannot read members'' notes',              'c2000000-0000-4000-8000-000000000001', $q$select count(*) from public.study_items$q$, 0, '{}'),
  ('nor a super admin',                                 'c1000000-0000-4000-8000-000000000001', $q$select count(*) from public.study_items$q$, 0, '{}'),
  ('a signed-out visitor cannot sync',                  '00000000-0000-0000-0000-000000000000', pg_temp.sync('[]'), -1, '{}'),
  ('nobody writes the table directly',                  'c6000000-0000-4000-8000-000000000001',
   $q$with x as (update public.study_items set note = 'x' returning 1) select count(*) from x$q$, -1, '{}'),
  ('more than 200 changes at once is refused',          'c6000000-0000-4000-8000-000000000001',
   $q$select count(*) from (select public.sync_study_items((select jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'devotional_date', '2026-12-24', 'kind', 'bookmark', 'edited_at', '2026-12-24T07:00:00Z')) from generate_series(1, 201)))) x$q$, -1, '{}');

insert into results (name, got, want)
select name, pg_temp.as_user(uid, q, extra), want from checks order by n;

insert into results (name, got, want)
select 'the member keeps 3 live items (the deleted bookmark is only a marker)', count(*), 3 from public.study_items
 where profile_id = 'f6000000-0000-4000-8000-000000000001' and not deleted;

select name, got, want, case when got = want then 'pass' else 'FAIL' end as result from results order by n;
