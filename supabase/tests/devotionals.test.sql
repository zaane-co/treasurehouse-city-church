-- Devotional tests (roadmap 1.3): who writes, who approves, and when members can read.
-- Run with: npm run db:test

-- t(0) is today in Lagos, t(1) tomorrow, and so on.
create function pg_temp.t(days integer) returns date language sql stable as $$
  select (now() at time zone 'Africa/Lagos')::date + days
$$;

insert into public.devotionals (id, organization_id, devotional_date, status, topic, memory_verse_ref, memory_verse_text, bible_reading, exhortation, prayer_point) values
  ('de000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', pg_temp.t(-1), 'approved', 'Yesterday', 'John 3:16', 'For God so loved', 'John 3', 'Text', 'Pray'),
  ('de000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', pg_temp.t(0),  'approved', 'Today',     'John 3:16', 'For God so loved', 'John 3', 'Text', 'Pray'),
  ('de000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001', pg_temp.t(1),  'approved', 'Tomorrow',  'John 3:16', 'For God so loved', 'John 3', 'Text', 'Pray'),
  ('de000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000001', pg_temp.t(-2), 'review',   'Not approved', 'John 3:16', 'For God so loved', 'John 3', 'Text', 'Pray'),
  ('de000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000001', pg_temp.t(-3), 'draft',    'Draft', null, null, null, null, null),
  ('de000000-0000-4000-8000-00000000000b', 'b0000000-0000-4000-8000-000000000001', pg_temp.t(0),  'approved', 'Church B',  'John 3:16', 'For God so loved', 'John 3', 'Text', 'Pray');
-- Tomorrow's was approved by the Super Admin two days ago.
alter table public.devotionals disable trigger user;
update public.devotionals set approved_by_profile_id = 'f1000000-0000-4000-8000-000000000001', approved_at = now() - interval '2 days'
 where id = 'de000000-0000-4000-8000-000000000003';
alter table public.devotionals enable trigger user;

insert into checks (name, uid, q, want) values
-- Reading
  ('a member reads approved devotionals up to today',    'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.devotionals$q$, 2),
  ('a member cannot read tomorrow''s',                   'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.devotionals where topic = 'Tomorrow'$q$, 0),
  ('a member cannot read one that isn''t approved',      'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.devotionals where status <> 'approved'$q$, 0),
  ('a finance officer reads what members read',          'c5000000-0000-4000-8000-000000000001', $q$select count(*) from public.devotionals$q$, 2),
  ('an administrator reads every devotional',            'c4000000-0000-4000-8000-000000000001', $q$select count(*) from public.devotionals$q$, 5),
  ('another church sees only its own',                   'c8000000-0000-4000-8000-000000000001', $q$select count(*) from public.devotionals$q$, 1),
  ('signed-out visitors read nothing',                   '00000000-0000-0000-0000-000000000000', $q$select count(*) from public.devotionals$q$, -1),

-- Writing
  ('a member cannot write one',                          'c6000000-0000-4000-8000-000000000001', $q$with x as (insert into public.devotionals (organization_id, devotional_date, topic) values ('a0000000-0000-4000-8000-000000000001', pg_temp.t(20), 'Mine') returning 1) select count(*) from x$q$, -1),
  ('a finance officer cannot write one',                 'c5000000-0000-4000-8000-000000000001', $q$with x as (insert into public.devotionals (organization_id, devotional_date, topic) values ('a0000000-0000-4000-8000-000000000001', pg_temp.t(20), 'Mine') returning 1) select count(*) from x$q$, -1),
  ('an administrator writes a draft with gaps',          'c4000000-0000-4000-8000-000000000001', $q$with x as (insert into public.devotionals (id, organization_id, devotional_date, topic) values ('de000000-0000-4000-8000-000000000010', 'a0000000-0000-4000-8000-000000000001', pg_temp.t(10), 'New') returning 1) select count(*) from x$q$, 1),
  ('the writer is recorded, whatever the request says',  null, $q$select count(*) from public.devotionals where id = 'de000000-0000-4000-8000-000000000010' and created_by_profile_id = 'f4000000-0000-4000-8000-000000000001'$q$, 1),
  ('one with gaps cannot go for approval',               'c4000000-0000-4000-8000-000000000001', $q$with x as (update public.devotionals set status = 'review' where id = 'de000000-0000-4000-8000-000000000010' returning 1) select count(*) from x$q$, -1),
  ('two devotionals cannot share a day',                 'c1000000-0000-4000-8000-000000000001', $q$with x as (insert into public.devotionals (organization_id, devotional_date, topic) values ('a0000000-0000-4000-8000-000000000001', pg_temp.t(10), 'Clash') returning 1) select count(*) from x$q$, -1),
  ('super admin of B cannot write for church A',         'c8000000-0000-4000-8000-000000000001', $q$with x as (insert into public.devotionals (organization_id, devotional_date, topic) values ('a0000000-0000-4000-8000-000000000001', pg_temp.t(21), 'Not mine') returning 1) select count(*) from x$q$, -1),
  ('super admin of B cannot change church A''s',         'c8000000-0000-4000-8000-000000000001', $q$with x as (update public.devotionals set topic = 'X' where organization_id = 'a0000000-0000-4000-8000-000000000001' returning 1) select count(*) from x$q$, 0),

-- Approving
  ('an administrator cannot approve',                    'c4000000-0000-4000-8000-000000000001', $q$with x as (update public.devotionals set status = 'approved' where id = 'de000000-0000-4000-8000-000000000004' returning 1) select count(*) from x$q$, -1),
  ('an administrator cannot add one already approved',   'c4000000-0000-4000-8000-000000000001', $q$with x as (insert into public.devotionals (organization_id, devotional_date, status, topic, memory_verse_ref, memory_verse_text, bible_reading, exhortation, prayer_point) values ('a0000000-0000-4000-8000-000000000001', pg_temp.t(22), 'approved', 'T', 'r', 'v', 'b', 'e', 'p') returning 1) select count(*) from x$q$, -1),
  ('an administrator cannot change an approved one',     'c4000000-0000-4000-8000-000000000001', $q$with x as (update public.devotionals set topic = 'X' where id = 'de000000-0000-4000-8000-000000000002' returning 1) select count(*) from x$q$, 0),
  ('an administrator cannot un-approve one',             'c4000000-0000-4000-8000-000000000001', $q$with x as (update public.devotionals set status = 'draft' where id = 'de000000-0000-4000-8000-000000000002' returning 1) select count(*) from x$q$, 0),
  ('a pastor sends one back with a note',                'c2000000-0000-4000-8000-000000000001', $q$with x as (update public.devotionals set status = 'draft', review_note = 'Shorten it' where id = 'de000000-0000-4000-8000-000000000004' returning 1) select count(*) from x$q$, 1),
  ('the writer sees the note',                           'c4000000-0000-4000-8000-000000000001', $q$select count(*) from public.devotionals where id = 'de000000-0000-4000-8000-000000000004' and review_note = 'Shorten it'$q$, 1),
  ('an administrator sends it for approval again',       'c4000000-0000-4000-8000-000000000001', $q$with x as (update public.devotionals set status = 'review' where id = 'de000000-0000-4000-8000-000000000004' returning 1) select count(*) from x$q$, 1),
  ('sending it again clears the note',                   null, $q$select count(*) from public.devotionals where id = 'de000000-0000-4000-8000-000000000004' and review_note is null$q$, 1),
  ('a pastor approves it, whoever they say approved',    'c2000000-0000-4000-8000-000000000001', $q$with x as (update public.devotionals set status = 'approved', approved_by_profile_id = 'f1000000-0000-4000-8000-000000000001' where id = 'de000000-0000-4000-8000-000000000004' returning 1) select count(*) from x$q$, 1),
  ('the pastor who approved it is recorded',             null, $q$select count(*) from public.devotionals where id = 'de000000-0000-4000-8000-000000000004' and approved_by_profile_id = 'f2000000-0000-4000-8000-000000000001' and approved_at is not null$q$, 1),
  ('members see it once it is approved',                 'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.devotionals$q$, 3),
  ('a devotional cannot move to another church',         'c1000000-0000-4000-8000-000000000001', $q$with x as (update public.devotionals set organization_id = 'b0000000-0000-4000-8000-000000000001' where id = 'de000000-0000-4000-8000-000000000003' returning organization_id) select count(*) from x where organization_id = 'a0000000-0000-4000-8000-000000000001'$q$, 1),
  ('a pastor saves an approved one with no change',      'c2000000-0000-4000-8000-000000000001', $q$with x as (update public.devotionals set topic = topic, approved_at = now(), approved_by_profile_id = 'f2000000-0000-4000-8000-000000000001' where id = 'de000000-0000-4000-8000-000000000003' returning 1) select count(*) from x$q$, 1),
  ('... adds it to the library',                         'c2000000-0000-4000-8000-000000000001', $q$select count(public.add_devotional_to_library('de000000-0000-4000-8000-000000000003'))$q$, 1),
  ('... and the approval stands, who and when',          null, $q$select count(*) from public.devotionals where id = 'de000000-0000-4000-8000-000000000003' and approved_by_profile_id = 'f1000000-0000-4000-8000-000000000001' and approved_at = now() - interval '2 days'$q$, 1),
  ('a pastor changes a word: that is a new approval',    'c2000000-0000-4000-8000-000000000001', $q$with x as (update public.devotionals set exhortation = 'New text' where id = 'de000000-0000-4000-8000-000000000003' returning 1) select count(*) from x$q$, 1),
  ('... by that pastor, now',                            null, $q$select count(*) from public.devotionals where id = 'de000000-0000-4000-8000-000000000003' and approved_by_profile_id = 'f2000000-0000-4000-8000-000000000001' and approved_at = now()$q$, 1),

-- Deleting
  ('an approved devotional cannot be deleted',           'c1000000-0000-4000-8000-000000000001', $q$with x as (delete from public.devotionals where id = 'de000000-0000-4000-8000-000000000002' returning 1) select count(*) from x$q$, 0),
  ('a member cannot delete one',                         'c6000000-0000-4000-8000-000000000001', $q$with x as (delete from public.devotionals returning 1) select count(*) from x$q$, 0),
  ('an administrator deletes a draft',                   'c4000000-0000-4000-8000-000000000001', $q$with x as (delete from public.devotionals where id = 'de000000-0000-4000-8000-000000000005' returning 1) select count(*) from x$q$, 1);

insert into results (name, got, want)
select name, pg_temp.as_user(uid, q, extra), want from checks order by n;

select name, got, want, case when got = want then 'pass' else 'FAIL' end as result from results order by n;
