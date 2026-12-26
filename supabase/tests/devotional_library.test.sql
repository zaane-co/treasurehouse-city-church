-- Reusable devotional library tests (roadmap 1.4, P7). Run with: npm run db:test

create function pg_temp.t(days integer) returns date language sql stable as $$
  select (now() at time zone 'Africa/Lagos')::date + days
$$;
-- Runs the fill as pg_cron does, with nobody signed in: as_user leaves the last person's id behind.
create function pg_temp.fill(days integer) returns bigint language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '', true);
  return private.fill_devotionals(pg_temp.t(days));
end $$;

-- Live churches are left out of the counts: only the two test churches are looked at.
insert into public.devotionals (id, organization_id, devotional_date, status, topic, memory_verse_ref, memory_verse_text, bible_reading, exhortation, prayer_point, created_at, approved_by_profile_id) values
  ('1b000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', null, 'approved', 'Item one', 'r', 'v', 'b', 'e', 'p', now() - interval '3 days', 'f2000000-0000-4000-8000-000000000001'),
  ('1b000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', null, 'approved', 'Item two', 'r', 'v', 'b', 'e', 'p', now() - interval '2 days', 'f2000000-0000-4000-8000-000000000001'),
  ('1b000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001', null, 'review',   'Not approved', 'r', 'v', 'b', 'e', 'p', now() - interval '9 days', null),
  ('de000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', pg_temp.t(-1), 'approved', 'Own', 'r', 'v', 'b', 'e', 'p', now(), null),
  ('de000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', pg_temp.t(0), 'review', 'Late draft', 'r', 'v', 'b', 'e', 'p', now(), null);

insert into checks (name, uid, q, want) values
  ('members cannot read library items',               'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.devotionals where devotional_date is null$q$, 0),
  ('an administrator adds a library draft',           'c4000000-0000-4000-8000-000000000001', $q$with x as (insert into public.devotionals (organization_id, topic) values ('a0000000-0000-4000-8000-000000000001', 'Undated') returning 1) select count(*) from x$q$, 1),
  ('an administrator cannot approve a library item',  'c4000000-0000-4000-8000-000000000001', $q$with x as (update public.devotionals set status = 'approved' where id = '1b000000-0000-4000-8000-000000000003' returning 1) select count(*) from x$q$, -1),
  ('a library item cannot be given a date',           'c1000000-0000-4000-8000-000000000001', $q$with x as (update public.devotionals set devotional_date = pg_temp.t(9) where id = '1b000000-0000-4000-8000-000000000001' returning 1) select count(*) from x$q$, -1),
  ('nobody signed in can fill days themselves',       'c1000000-0000-4000-8000-000000000001', $q$select private.fill_devotionals()$q$, -1),
  ('nobody can pass their own off as a copy',         'c1000000-0000-4000-8000-000000000001', $q$with x as (insert into public.devotionals (organization_id, devotional_date, topic, from_library) values ('a0000000-0000-4000-8000-000000000001', pg_temp.t(30), 'Fake', true) returning from_library) select count(*) from x where from_library$q$, 0),

-- Filling
  ('a day with its own devotional is left alone',     null, $q$select pg_temp.fill(-1) * 0 + count(*) from public.devotionals where organization_id = 'a0000000-0000-4000-8000-000000000001' and devotional_date = pg_temp.t(-1)$q$, 1),
  ('today is filled although a draft is waiting',     null, $q$select least(pg_temp.fill(0), 1)$q$, 1),
  ('the oldest unused approved item is used',         null, $q$select count(*) from public.devotionals where devotional_date = pg_temp.t(0) and from_library and library_id = '1b000000-0000-4000-8000-000000000001' and status = 'approved'$q$, 1),
  ('the copy keeps the pastor who approved the item', null, $q$select count(*) from public.devotionals where devotional_date = pg_temp.t(0) and from_library and approved_by_profile_id = 'f2000000-0000-4000-8000-000000000001'$q$, 1),
  ('filling again adds nothing',                      null, $q$select pg_temp.fill(0) * 0 + count(*) from public.devotionals where organization_id = 'a0000000-0000-4000-8000-000000000001' and devotional_date = pg_temp.t(0) and from_library$q$, 1),
  ('members read the copy',                           'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.devotionals where devotional_date = pg_temp.t(0) and topic = 'Item one'$q$, 1),
  ('the fill is in the audit log',                    null, $q$select count(*) from public.audit_events where organization_id = 'a0000000-0000-4000-8000-000000000001' and action = 'devotional.library_fill'$q$, 1),
  ('the next empty day uses the next item',           null, $q$select pg_temp.fill(1) * 0 + count(*) from public.devotionals where devotional_date = pg_temp.t(1) and library_id = '1b000000-0000-4000-8000-000000000002'$q$, 0),
  ('... and it is there afterwards',                  null, $q$select count(*) from public.devotionals where devotional_date = pg_temp.t(1) and library_id = '1b000000-0000-4000-8000-000000000002'$q$, 1),
  ('nothing repeats within 12 months',                null, $q$select pg_temp.fill(2) * 0 + count(*) from public.devotionals where organization_id = 'a0000000-0000-4000-8000-000000000001' and devotional_date = pg_temp.t(2)$q$, 0),
  ('... and that day stays empty',                    null, $q$select count(*) from public.devotionals where organization_id = 'a0000000-0000-4000-8000-000000000001' and devotional_date = pg_temp.t(2)$q$, 0),
  ('an item comes round again after 12 months',       null, $q$select least(pg_temp.fill(370), 1)$q$, 1),
  ('church B gets nothing from church A''s library',  null, $q$select count(*) from public.devotionals where organization_id = 'b0000000-0000-4000-8000-000000000001'$q$, 0),

-- The day's own devotional takes over; a copy taken down stays down
  ('a pastor approves the late draft',                'c2000000-0000-4000-8000-000000000001', $q$with x as (update public.devotionals set status = 'approved' where id = 'de000000-0000-4000-8000-000000000002' returning 1) select count(*) from x$q$, 1),
  ('the copy is gone, so members see one',            'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.devotionals where devotional_date = pg_temp.t(0)$q$, 1),
  ('a pastor takes tomorrow''s copy down',            'c2000000-0000-4000-8000-000000000001', $q$with x as (update public.devotionals set status = 'draft' where devotional_date = pg_temp.t(1) and from_library returning 1) select count(*) from x$q$, 1),
  ('it is not filled again',                          null, $q$select pg_temp.fill(1) * 0 + count(*) from public.devotionals where organization_id = 'a0000000-0000-4000-8000-000000000001' and devotional_date = pg_temp.t(1) and status = 'approved'$q$, 0),

-- Adding to the library
  ('an administrator cannot add to the library this way', 'c4000000-0000-4000-8000-000000000001', $q$select count(public.add_devotional_to_library('de000000-0000-4000-8000-000000000001'))$q$, -1),
  ('another church cannot either',                    'c8000000-0000-4000-8000-000000000001', $q$select count(public.add_devotional_to_library('de000000-0000-4000-8000-000000000001'))$q$, -1),
  ('a pastor adds an approved devotional',            'c2000000-0000-4000-8000-000000000001', $q$select count(public.add_devotional_to_library('de000000-0000-4000-8000-000000000001'))$q$, 1),
  ('adding it twice makes one item',                  'c2000000-0000-4000-8000-000000000001', $q$select count(public.add_devotional_to_library('de000000-0000-4000-8000-000000000001'))$q$, 1),
  ('... just one',                                    null, $q$select count(*) from public.devotionals where devotional_date is null and topic = 'Own'$q$, 1),
  ('its own date counts as used',                     null, $q$select count(*) from public.devotionals o join public.devotionals i on i.id = o.library_id where o.id = 'de000000-0000-4000-8000-000000000001' and i.topic = 'Own' and not o.from_library$q$, 1),
  ('so it isn''t repeated the same week',             null, $q$select pg_temp.fill(3) * 0 + count(*) from public.devotionals where organization_id = 'a0000000-0000-4000-8000-000000000001' and devotional_date = pg_temp.t(3)$q$, 0),
  ('... and that day stays empty too',                null, $q$select count(*) from public.devotionals where organization_id = 'a0000000-0000-4000-8000-000000000001' and devotional_date = pg_temp.t(3)$q$, 0),

-- Removing an item keeps the days that used it
  ('a used item goes back to draft',                  'c2000000-0000-4000-8000-000000000001', $q$with x as (update public.devotionals set status = 'draft' where id = '1b000000-0000-4000-8000-000000000002' returning 1) select count(*) from x$q$, 1),
  ('and can then be deleted',                         'c2000000-0000-4000-8000-000000000001', $q$with x as (delete from public.devotionals where id = '1b000000-0000-4000-8000-000000000002' returning 1) select count(*) from x$q$, 1),
  ('the day it filled is still there',                null, $q$select count(*) from public.devotionals where organization_id = 'a0000000-0000-4000-8000-000000000001' and devotional_date = pg_temp.t(1) and from_library and library_id is null$q$, 1);

insert into results (name, got, want)
select name, pg_temp.as_user(uid, q, extra), want from checks order by n;

select name, got, want, case when got = want then 'pass' else 'FAIL' end as result from results order by n;
