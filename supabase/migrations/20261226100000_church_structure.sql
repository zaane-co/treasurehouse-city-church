-- Church structure on the existing tables (roadmap task 0.7).
--
-- Cells and departments are groups. A group's category is one of cell, department, ministry or
-- team (the dashboard used to call cells "small_group"). Cells sit in an area, and areas in a
-- zone, inside one branch: branch > zone > area > cell.

update public.groups set category = 'cell' where category = 'small_group';
alter table public.groups
  add constraint groups_category_check check (category in ('cell', 'department', 'ministry', 'team'));

create table public.zones (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  name text not null,
  leader_member_id uuid references public.members (id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (branch_id, name)
);

create table public.areas (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  zone_id uuid not null references public.zones (id) on delete cascade,
  name text not null,
  leader_member_id uuid references public.members (id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (zone_id, name)
);

alter table public.groups
  add column zone_id uuid references public.zones (id) on delete set null,
  add column area_id uuid references public.areas (id) on delete set null;

create index zones_organization_id_idx on public.zones (organization_id);
create index zones_branch_id_idx on public.zones (branch_id);
create index zones_leader_member_id_idx on public.zones (leader_member_id);
create index areas_organization_id_idx on public.areas (organization_id);
create index areas_branch_id_idx on public.areas (branch_id);
create index areas_zone_id_idx on public.areas (zone_id);
create index areas_leader_member_id_idx on public.areas (leader_member_id);
create index groups_zone_id_idx on public.groups (zone_id);
create index groups_area_id_idx on public.groups (area_id);
create index groups_category_idx on public.groups (organization_id, category);

-- Keep the levels consistent: an area belongs to its zone's branch and church, and a group placed
-- in an area takes that area's zone. Only cells are placed in zones and areas.
create or replace function private.check_structure() returns trigger
language plpgsql set search_path = '' as $$
declare
  z record;
  a record;
begin
  if tg_table_name = 'zones' then
    if not exists (select 1 from public.branches b where b.id = new.branch_id and b.organization_id = new.organization_id) then
      raise exception 'zone branch belongs to another church';
    end if;
  elsif tg_table_name = 'areas' then
    select organization_id, branch_id into z from public.zones where id = new.zone_id;
    if z.organization_id is distinct from new.organization_id or z.branch_id is distinct from new.branch_id then
      raise exception 'area must be in its zone''s branch';
    end if;
  elsif tg_table_name = 'groups' then
    if (new.zone_id is not null or new.area_id is not null) and new.category <> 'cell' then
      raise exception 'only cells are placed in zones and areas';
    end if;
    if new.area_id is not null then
      select zone_id, organization_id, branch_id into a from public.areas where id = new.area_id;
      new.zone_id := a.zone_id;
    end if;
    if new.zone_id is not null then
      select organization_id, branch_id into z from public.zones where id = new.zone_id;
      if z.organization_id is distinct from new.organization_id or z.branch_id is distinct from new.branch_id then
        raise exception 'cell must be in its zone''s branch';
      end if;
    end if;
  end if;
  return new;
end;
$$;

create trigger zones_check_structure before insert or update on public.zones
  for each row execute function private.check_structure();
create trigger areas_check_structure before insert or update on public.areas
  for each row execute function private.check_structure();
create trigger groups_check_structure before insert or update of zone_id, area_id, category, branch_id, organization_id on public.groups
  for each row execute function private.check_structure();

create trigger zones_set_updated_at before update on public.zones
  for each row execute function public.set_updated_at();
create trigger areas_set_updated_at before update on public.areas
  for each row execute function public.set_updated_at();

-- Access: everyone in the church sees the structure (members pick their cell's area); the people
-- roles manage it in the branches they cover.
alter table public.zones enable row level security;
alter table public.areas enable row level security;

create policy zones_read on public.zones for select to authenticated
  using (private.in_org(organization_id));
create policy zones_write on public.zones for all to authenticated
  using (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}'))
  with check (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}'));
create policy areas_read on public.areas for select to authenticated
  using (private.in_org(organization_id));
create policy areas_write on public.areas for all to authenticated
  using (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}'))
  with check (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}'));

grant select, insert, update, delete on public.zones, public.areas to authenticated;
grant all on public.zones, public.areas to service_role;
