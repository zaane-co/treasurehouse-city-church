-- A sample church for local development and CI (roadmap 0.2). LOCAL AND CI ONLY.
--
-- `supabase start` and `supabase db reset` load this after the migrations (supabase/config.jsonc,
-- db.seed). Nothing in scripts/ runs it, and it must never be run against production: the names
-- are made up, and production holds real people.
--
-- 2 branches, 3 zones, 6 areas, 12 cells, 6 departments and 300 members, each in a cell, some in
-- a department too; funds and three months of gifts. Ids are fixed (md5 of a label), so
-- loading it twice changes nothing.

create or replace function pg_temp.sid(label text) returns uuid language sql immutable as $$ select md5('seed:' || label)::uuid $$;

insert into public.organizations (id, name, timezone, signup_default)
values (pg_temp.sid('church'), 'Sample Church (local)', 'Africa/Lagos', true)
on conflict (id) do nothing;

insert into public.branches (id, organization_id, name)
values (pg_temp.sid('branch:1'), pg_temp.sid('church'), 'Main Campus, Lagos'),
       (pg_temp.sid('branch:2'), pg_temp.sid('church'), 'Abuja')
on conflict (id) do nothing;

-- Zones: two in Lagos, one in Abuja. Two areas in each zone.
insert into public.zones (id, organization_id, branch_id, name)
values (pg_temp.sid('zone:1'), pg_temp.sid('church'), pg_temp.sid('branch:1'), 'Ikeja Zone'),
       (pg_temp.sid('zone:2'), pg_temp.sid('church'), pg_temp.sid('branch:1'), 'Lekki Zone'),
       (pg_temp.sid('zone:3'), pg_temp.sid('church'), pg_temp.sid('branch:2'), 'Wuse Zone')
on conflict (id) do nothing;

insert into public.areas (id, organization_id, branch_id, zone_id, name)
select pg_temp.sid('area:' || z || ':' || a), pg_temp.sid('church'),
       pg_temp.sid('branch:' || case when z = 3 then 2 else 1 end), pg_temp.sid('zone:' || z),
       (array['Ikeja', 'Lekki', 'Wuse'])[z] || ' Area ' || a
  from generate_series(1, 3) z, generate_series(1, 2) a
on conflict (id) do nothing;

-- 300 members: about two thirds in Lagos.
insert into public.members (id, organization_id, branch_id, first_name, last_name, email, phone, membership_status, join_date, city, country)
select pg_temp.sid('member:' || i), pg_temp.sid('church'),
       pg_temp.sid('branch:' || case when i % 3 = 0 then 2 else 1 end),
       (array['Adaeze','Chinedu','Funmilayo','Tunde','Ngozi','Emeka','Aisha','Ibrahim','Kemi','Segun',
              'Blessing','Femi','Halima','Obinna','Yetunde','Uche','Zainab','Kunle','Amaka','Dayo'])[1 + i % 20],
       (array['Okafor','Adeyemi','Bello','Eze','Ogunleye','Nwosu','Abubakar','Balogun','Okonkwo','Afolabi',
              'Danjuma','Ibe','Lawal','Ugwu','Oladipo'])[1 + (i / 20) % 15],
       'member' || i || '@sample.local',
       '+234 80' || lpad((10000000 + i * 7919 % 89999999)::text, 8, '0'),
       (case when i % 10 = 0 then 'visitor' when i % 23 = 0 then 'inactive' else 'active' end)::public.member_status,
       date '2018-01-01' + (i * 13 % 3000),
       case when i % 3 = 0 then 'Abuja' else 'Lagos' end, 'Nigeria'
  from generate_series(1, 300) i
on conflict (id) do nothing;

-- 12 cells, two in each area, each led by its first member.
insert into public.groups (id, organization_id, branch_id, name, category, zone_id, area_id, meeting_day, meeting_time, leader_member_id)
select pg_temp.sid('cell:' || c), pg_temp.sid('church'),
       pg_temp.sid('branch:' || case when (c - 1) / 4 = 2 then 2 else 1 end),
       'Cell ' || c, 'cell',
       pg_temp.sid('zone:' || (1 + (c - 1) / 4)),
       pg_temp.sid('area:' || (1 + (c - 1) / 4) || ':' || (1 + ((c - 1) / 2) % 2)),
       (array['Tuesday', 'Wednesday', 'Thursday'])[1 + c % 3], '18:30', null
  from generate_series(1, 12) c
on conflict (id) do nothing;

-- Six departments for the whole church.
insert into public.groups (id, organization_id, branch_id, name, category)
select pg_temp.sid('dept:' || d), pg_temp.sid('church'), null, name, 'department'
  from unnest(array['Choir', 'Ushering', 'Media', 'Children''s Church', 'Prayer', 'Hospitality']) with ordinality t(name, d)
on conflict (id) do nothing;

-- Each member joins a cell in their own branch: Lagos members spread over cells 1-8, Abuja
-- members over cells 9-12. The first member placed in each cell leads it.
drop table if exists seed_cells;
create temp table seed_cells as
select m.id as member_id,
       case when i % 3 = 0 then 9 + (i / 3) % 4 else 1 + (i - i / 3) % 8 end as cell
  from generate_series(1, 300) i
  join public.members m on m.id = pg_temp.sid('member:' || i);

insert into public.group_memberships (group_id, member_id, membership_role)
select pg_temp.sid('cell:' || cell), member_id,
       case when row_number() over (partition by cell order by member_id) = 1 then 'leader' else 'member' end
  from seed_cells
 where not exists (select 1 from public.group_memberships gm where gm.member_id = seed_cells.member_id
                     and gm.group_id = pg_temp.sid('cell:' || seed_cells.cell));

update public.groups g set leader_member_id = gm.member_id
  from public.group_memberships gm
 where gm.group_id = g.id and gm.membership_role = 'leader' and g.organization_id = pg_temp.sid('church')
   and g.category = 'cell' and g.leader_member_id is null;

-- About two in five members also serve in a department.
insert into public.group_memberships (group_id, member_id, membership_role)
select pg_temp.sid('dept:' || (1 + i % 6)), pg_temp.sid('member:' || i), 'member'
  from generate_series(1, 300) i
 where i % 5 in (1, 3)
   and not exists (select 1 from public.group_memberships gm
                    where gm.member_id = pg_temp.sid('member:' || i) and gm.group_id = pg_temp.sid('dept:' || (1 + i % 6)));

-- Funds and three months of gifts, mostly in naira.
insert into public.funds (id, organization_id, name)
values (pg_temp.sid('fund:tithe'), pg_temp.sid('church'), 'Tithe'),
       (pg_temp.sid('fund:offering'), pg_temp.sid('church'), 'Offering'),
       (pg_temp.sid('fund:building'), pg_temp.sid('church'), 'Building')
on conflict (id) do nothing;

insert into public.giving_records (id, organization_id, branch_id, member_id, fund_id, amount, currency, received_at)
select pg_temp.sid('gift:' || g), pg_temp.sid('church'),
       pg_temp.sid('branch:' || case when g % 3 = 0 then 2 else 1 end),
       pg_temp.sid('member:' || (1 + g * 37 % 300)),
       pg_temp.sid('fund:' || (array['tithe', 'offering', 'building'])[1 + g % 3]),
       case when g % 17 = 0 then 20 + g % 80 else 1000 * (1 + g * 7 % 50) end,
       case when g % 17 = 0 then 'USD' else 'NGN' end,
       now() - make_interval(days => g % 90)
  from generate_series(1, 600) g
on conflict (id) do nothing;
