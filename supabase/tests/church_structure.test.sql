-- Church structure tests (roadmap task 0.7): zones, areas and cells. Run with: npm run db:test

insert into public.zones (id, organization_id, branch_id, name) values
  ('20000000-0000-4000-8000-0000000000a1', 'a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Zone A1'),
  ('20000000-0000-4000-8000-0000000000a2', 'a0000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'Zone A2');
insert into public.areas (id, organization_id, branch_id, zone_id, name) values
  ('21000000-0000-4000-8000-0000000000a1', 'a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-0000000000a1', 'Area A1');
update public.groups set area_id = '21000000-0000-4000-8000-0000000000a1' where id = '91000000-0000-4000-8000-000000000001';

insert into checks (name, uid, q, want) values
  ('a cell placed in an area takes its zone',            null, $q$select count(*) from public.groups where id = '91000000-0000-4000-8000-000000000001' and zone_id = '20000000-0000-4000-8000-0000000000a1'$q$, 1),
  ('a department cannot sit in a zone',                  'c1000000-0000-4000-8000-000000000001', $q$with x as (insert into public.groups (organization_id, branch_id, name, category, zone_id) values ('a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Choir', 'department', '20000000-0000-4000-8000-0000000000a1') returning 1) select count(*) from x$q$, -1),
  ('a cell cannot sit in another branch''s zone',        'c1000000-0000-4000-8000-000000000001', $q$with x as (insert into public.groups (organization_id, branch_id, name, category, zone_id) values ('a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Cell x', 'cell', '20000000-0000-4000-8000-0000000000a2') returning 1) select count(*) from x$q$, -1),
  ('an area must be in its zone''s branch',              'c1000000-0000-4000-8000-000000000001', $q$with x as (insert into public.areas (organization_id, branch_id, zone_id, name) values ('a0000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-0000000000a1', 'Wrong') returning 1) select count(*) from x$q$, -1),
  ('unknown group types are refused',                    'c1000000-0000-4000-8000-000000000001', $q$with x as (insert into public.groups (organization_id, branch_id, name, category) values ('a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Odd', 'small_group') returning 1) select count(*) from x$q$, -1),
  ('a member sees their church''s zones',                'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.zones$q$, 2),
  ('another church sees no A zones',                     'c8000000-0000-4000-8000-000000000001', $q$select count(*) from public.zones$q$, 0),
  ('a member cannot add a zone',                         'c6000000-0000-4000-8000-000000000001', $q$with x as (insert into public.zones (organization_id, branch_id, name) values ('a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Mine') returning 1) select count(*) from x$q$, -1),
  ('A1 administrator adds an area in A1',                'c4000000-0000-4000-8000-000000000001', $q$with x as (insert into public.areas (organization_id, branch_id, zone_id, name) values ('a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-0000000000a1', 'Area two') returning 1) select count(*) from x$q$, 1),
  ('A1 administrator cannot add a zone in A2',           'c4000000-0000-4000-8000-000000000001', $q$with x as (insert into public.zones (organization_id, branch_id, name) values ('a0000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'Not mine') returning 1) select count(*) from x$q$, -1);

insert into results (name, got, want)
select name, pg_temp.as_user(uid, q, extra), want from checks order by n;

select name, got, want, case when got = want then 'pass' else 'FAIL' end as result from results order by n;
