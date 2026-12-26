-- Spiritual milestones (roadmap 1.21): who records them, who sees them, and the dates refused.
-- Run with: npm run db:test

create function pg_temp.t(days integer) returns date language sql stable as $$
  select (now() at time zone 'Africa/Lagos')::date + days
$$;

insert into public.member_milestones (member_id, kind, achieved_on) values
  ('e1000000-0000-4000-8000-000000000001', 'decision',      pg_temp.t(-400)),
  ('e2000000-0000-4000-8000-000000000001', 'water_baptism', pg_temp.t(-300)),
  ('e4000000-0000-4000-8000-000000000001', 'ordination',    null),
  ('eb000000-0000-4000-8000-000000000001', 'decision',      pg_temp.t(-10));

insert into checks (name, uid, q, want) values
-- Seeing
  ('a super admin sees every milestone in their church',  'c1000000-0000-4000-8000-000000000001', $q$select count(*) from public.member_milestones$q$, 3),
  ('a pastor of the whole church sees them all',          'c2000000-0000-4000-8000-000000000001', $q$select count(*) from public.member_milestones$q$, 3),
  ('a pastor of branch A1 sees only that branch''s',      'c3000000-0000-4000-8000-000000000001', $q$select count(*) from public.member_milestones$q$, 2),
  ('an administrator of A1 sees only that branch''s',     'c4000000-0000-4000-8000-000000000001', $q$select count(*) from public.member_milestones$q$, 2),
  ('a finance officer sees none',                         'c5000000-0000-4000-8000-000000000001', $q$select count(*) from public.member_milestones$q$, 0),
  ('a member sees only their own',                        'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.member_milestones where member_id = 'e1000000-0000-4000-8000-000000000001'$q$, 1),
  ('... and nobody else''s',                              'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.member_milestones where member_id <> 'e1000000-0000-4000-8000-000000000001'$q$, 0),
  ('a cell leader does not see their members''',          'c7000000-0000-4000-8000-000000000001', $q$select count(*) from public.member_milestones$q$, 0),
  ('another church sees only its own',                    'c8000000-0000-4000-8000-000000000001', $q$select count(*) from public.member_milestones$q$, 1),
  ('signed-out visitors read nothing',                    '00000000-0000-0000-0000-000000000000', $q$select count(*) from public.member_milestones$q$, -1),

-- Recording
  ('a member cannot record their own',                    'c6000000-0000-4000-8000-000000000001', $q$with x as (insert into public.member_milestones (member_id, kind) values ('e1000000-0000-4000-8000-000000000001', 'ordination') returning 1) select count(*) from x$q$, -1),
  ('a member cannot change their own',                    'c6000000-0000-4000-8000-000000000001', $q$with x as (update public.member_milestones set achieved_on = null returning 1) select count(*) from x$q$, 0),
  ('a member cannot remove their own',                    'c6000000-0000-4000-8000-000000000001', $q$with x as (delete from public.member_milestones returning 1) select count(*) from x$q$, 0),
  ('a finance officer cannot record one',                 'c5000000-0000-4000-8000-000000000001', $q$with x as (insert into public.member_milestones (member_id, kind) values ('e1000000-0000-4000-8000-000000000001', 'ordination') returning 1) select count(*) from x$q$, -1),
  ('a cell leader cannot record one',                     'c7000000-0000-4000-8000-000000000001', $q$with x as (insert into public.member_milestones (member_id, kind) values ('e4000000-0000-4000-8000-000000000001', 'decision') returning 1) select count(*) from x$q$, -1),
  ('an administrator records one in their branch',        'c4000000-0000-4000-8000-000000000001', $q$with x as (insert into public.member_milestones (member_id, kind, achieved_on, recorded_by_profile_id) values ('e1000000-0000-4000-8000-000000000001', 'foundation_started', pg_temp.t(-60), 'f1000000-0000-4000-8000-000000000001') returning 1) select count(*) from x$q$, 1),
  ('who recorded it is the administrator, whatever the request says', null, $q$select count(*) from public.member_milestones where kind = 'foundation_started' and recorded_by_profile_id = 'f4000000-0000-4000-8000-000000000001'$q$, 1),
  ('... but not for a member of another branch',          'c4000000-0000-4000-8000-000000000001', $q$with x as (insert into public.member_milestones (member_id, kind) values ('e2000000-0000-4000-8000-000000000001', 'decision') returning 1) select count(*) from x$q$, -1),
  ('... nor move one to a member of another branch',      'c4000000-0000-4000-8000-000000000001', $q$with x as (update public.member_milestones set member_id = 'e2000000-0000-4000-8000-000000000001' where kind = 'foundation_started' returning 1) select count(*) from x$q$, -1),
  ('super admin of B cannot record for church A',         'c8000000-0000-4000-8000-000000000001', $q$with x as (insert into public.member_milestones (member_id, kind) values ('e1000000-0000-4000-8000-000000000001', 'ordination') returning 1) select count(*) from x$q$, -1),

-- Dates
  ('a day still to come is refused',                      'c2000000-0000-4000-8000-000000000001', $q$with x as (insert into public.member_milestones (member_id, kind, achieved_on) values ('e1000000-0000-4000-8000-000000000001', 'water_baptism', pg_temp.t(1)) returning 1) select count(*) from x$q$, -1),
  ('today is accepted',                                   'c2000000-0000-4000-8000-000000000001', $q$with x as (insert into public.member_milestones (member_id, kind, achieved_on) values ('e1000000-0000-4000-8000-000000000001', 'water_baptism', pg_temp.t(0)) returning 1) select count(*) from x$q$, 1),
  ('Foundation School cannot finish before it started',   'c2000000-0000-4000-8000-000000000001', $q$with x as (insert into public.member_milestones (member_id, kind, achieved_on) values ('e1000000-0000-4000-8000-000000000001', 'foundation_finished', pg_temp.t(-61)) returning 1) select count(*) from x$q$, -1),
  ('... it finishes after',                               'c2000000-0000-4000-8000-000000000001', $q$with x as (insert into public.member_milestones (member_id, kind, achieved_on) values ('e1000000-0000-4000-8000-000000000001', 'foundation_finished', pg_temp.t(-5)) returning 1) select count(*) from x$q$, 1),
  ('... and the start cannot move past the finish',       'c2000000-0000-4000-8000-000000000001', $q$with x as (update public.member_milestones set achieved_on = pg_temp.t(-4) where member_id = 'e1000000-0000-4000-8000-000000000001' and kind = 'foundation_started' returning 1) select count(*) from x$q$, -1),
  ('... but can become "date not known"',                 'c2000000-0000-4000-8000-000000000001', $q$with x as (update public.member_milestones set achieved_on = null where member_id = 'e1000000-0000-4000-8000-000000000001' and kind = 'foundation_started' returning 1) select count(*) from x$q$, 1),
  ('an unknown kind is refused',                          'c1000000-0000-4000-8000-000000000001', $q$with x as (insert into public.member_milestones (member_id, kind) values ('e1000000-0000-4000-8000-000000000001', 'wedding') returning 1) select count(*) from x$q$, -1),
  ('each milestone is kept once per member',              'c1000000-0000-4000-8000-000000000001', $q$with x as (insert into public.member_milestones (member_id, kind) values ('e1000000-0000-4000-8000-000000000001', 'decision') returning 1) select count(*) from x$q$, -1),
  ('a pastor removes one recorded by mistake',            'c2000000-0000-4000-8000-000000000001', $q$with x as (delete from public.member_milestones where member_id = 'e1000000-0000-4000-8000-000000000001' and kind = 'water_baptism' returning 1) select count(*) from x$q$, 1),
  ('the old decision date column is gone',                null, $q$select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'members' and column_name = 'decision_date'$q$, 0);

insert into results (name, got, want)
select name, pg_temp.as_user(uid, q, extra), want from checks order by n;

select name, got, want, case when got = want then 'pass' else 'FAIL' end as result from results order by n;
