-- Pinned announcements and their scope (roadmap 1.11). Run with: npm run db:test
-- c6 is a member in branch A1, not in Cell one; c7 leads Cell one (A1); c3 is A1's pastor;
-- c1 is church A's Super Admin; c8 church B's.

insert into public.announcements (id, organization_id, branch_id, title, body, audience_type, audience_reference_id, publish_at, pinned_until, pin_roles) values
  ('a5000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', null, 'Church-wide, pinned', 'x', 'organization', null, now() - interval '1 hour', now() + interval '7 days', null),
  ('a5000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'Branch A2, pinned', 'x', 'organization', null, now() - interval '1 hour', now() + interval '7 days', null),
  ('a5000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001', null, 'Cell one, pinned', 'x', 'group', '91000000-0000-4000-8000-000000000001', now() - interval '1 hour', now() + interval '7 days', null),
  ('a5000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000001', null, 'Staff only, pinned', 'x', 'organization', null, now() - interval '1 hour', now() + interval '7 days', '{super_admin,pastor,administrator}'),
  ('a5000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000001', null, 'Scheduled, pinned', 'x', 'organization', null, now() + interval '1 day', now() + interval '7 days', null),
  ('a5000000-0000-4000-8000-000000000006', 'a0000000-0000-4000-8000-000000000001', null, 'Pin ended', 'x', 'organization', null, now() - interval '3 days', now() - interval '1 day', null),
  ('a5000000-0000-4000-8000-000000000007', 'a0000000-0000-4000-8000-000000000001', null, 'Not pinned', 'x', 'organization', null, now() - interval '1 hour', null, null),
  ('a5000000-0000-4000-8000-000000000008', 'b0000000-0000-4000-8000-000000000001', null, 'Church B, pinned', 'x', 'organization', null, now() - interval '1 hour', now() + interval '7 days', null),
  ('a5000000-0000-4000-8000-000000000009', 'a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Branch A1, members only', 'x', 'organization', null, now() - interval '2 hours', now() + interval '7 days', '{member}');

create function pg_temp.pinned(ids text) returns text language sql as $$
  select format($f$select count(*) from public.home_pinned(10) p where p.id::text like 'a5000000%%' and p.title in (%s)$f$, ids)
$$;

insert into checks (name, uid, q, want, extra) values
-- Who may read an announcement at all
  ('a member reads church-wide ones and their branch''s', 'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.announcements where id::text like 'a5000000%'$q$, 5, '{}'),
  ('not another branch''s',                                'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.announcements where id = 'a5000000-0000-4000-8000-000000000002'$q$, 0, '{}'),
  ('not a group they''re not in',                          'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.announcements where id = 'a5000000-0000-4000-8000-000000000003'$q$, 0, '{}'),
  ('not one scheduled for later',                         'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.announcements where id = 'a5000000-0000-4000-8000-000000000005'$q$, 0, '{}'),
  ('not another church''s',                               'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.announcements where id = 'a5000000-0000-4000-8000-000000000008'$q$, 0, '{}'),
  ('the cell''s leader reads the cell''s',                 'c7000000-0000-4000-8000-000000000001', $q$select count(*) from public.announcements where id = 'a5000000-0000-4000-8000-000000000003'$q$, 1, '{}'),
  ('staff still read what they manage, scheduled too',     'c1000000-0000-4000-8000-000000000001', $q$select count(*) from public.announcements where id::text like 'a5000000%' and organization_id = 'a0000000-0000-4000-8000-000000000001'$q$, 8, '{}'),
  ('a signed-out visitor reads none',                      '00000000-0000-0000-0000-000000000000', $q$select count(*) from public.announcements$q$, 0, '{}'),
-- What Home pins
  ('a member''s Home: church-wide and members-only',       'c6000000-0000-4000-8000-000000000001', pg_temp.pinned($p$'Church-wide, pinned', 'Branch A1, members only'$p$), 2, '{}'),
  ('and nothing else',                                     'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.home_pinned(10) where id::text like 'a5000000%'$q$, 2, '{}'),
  ('the cell leader also sees the cell''s pin',            'c7000000-0000-4000-8000-000000000001', pg_temp.pinned($p$'Cell one, pinned'$p$), 1, '{}'),
  ('the Super Admin sees the staff pin, not members-only', 'c1000000-0000-4000-8000-000000000001', $q$select count(*) from public.home_pinned(10) where id::text like 'a5000000%'$q$, 2, '{}'),
  ('which are church-wide and staff only',                 'c1000000-0000-4000-8000-000000000001', pg_temp.pinned($p$'Church-wide, pinned', 'Staff only, pinned'$p$), 2, '{}'),
  ('nobody''s Home shows a pin that ended',                'c6000000-0000-4000-8000-000000000001', pg_temp.pinned($p$'Pin ended'$p$), 0, '{}'),
  ('nor one not yet published',                            'c1000000-0000-4000-8000-000000000001', pg_temp.pinned($p$'Scheduled, pinned'$p$), 0, '{}'),
  ('another church sees only its own',                     'c8000000-0000-4000-8000-000000000001', $q$select count(*) from public.home_pinned(10) where id::text like 'a5000000%'$q$, 1, '{}'),
  ('at most 10 a time',                                    'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.home_pinned(500)$q$, 2, '{}'),
  ('a signed-out visitor gets no pins',                    '00000000-0000-0000-0000-000000000000', $q$select count(*) from public.home_pinned()$q$, -1, '{}'),
-- Who pins
  ('a member cannot pin',                                  'c6000000-0000-4000-8000-000000000001', $q$with x as (update public.announcements set pinned_until = now() + interval '1 day' where id = 'a5000000-0000-4000-8000-000000000007' returning 1) select count(*) from x$q$, 0, '{}'),
  ('a pastor can',                                         'c2000000-0000-4000-8000-000000000001', $q$with x as (update public.announcements set pinned_until = now() + interval '1 day' where id = 'a5000000-0000-4000-8000-000000000007' returning 1) select count(*) from x$q$, 1, '{}'),
  ('then members see it pinned',                           'c6000000-0000-4000-8000-000000000001', pg_temp.pinned($p$'Not pinned'$p$), 1, '{}'),
  ('a pin needs at least one role, when roles are given',  null, $q$with x as (update public.announcements set pin_roles = '{}' where id = 'a5000000-0000-4000-8000-000000000007' returning 1) select count(*) from x$q$, -1, '{}');

insert into results (name, got, want)
select name, pg_temp.as_user(uid, q, extra), want from checks order by n;

select name, got, want, case when got = want then 'pass' else 'FAIL' end as result from results order by n;
