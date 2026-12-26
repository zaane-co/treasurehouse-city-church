-- Roles, branch access and devices (roadmap 1.12). Each change is one database call that checks
-- the caller, needs the identity check, makes the change and writes the audit entry together, so
-- a change can't happen without its log line, and a role is never left half-changed.
-- Only Super Admins of the church, never on themselves.

-- The church the caller runs as Super Admin, or the one given (when they run several).
create or replace function private.super_admin_org(p_organization_id uuid default null) returns uuid
language sql stable security definer set search_path = '' as $$
  select ur.organization_id from public.user_roles ur
   where ur.profile_id = private.current_profile_id() and ur.role = 'super_admin'
     and (p_organization_id is null or ur.organization_id = p_organization_id)
   order by ur.created_at limit 1
$$;

create or replace function private.check_staff_change(p_profile_id uuid, p_organization_id uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  org uuid := private.super_admin_org(p_organization_id);
begin
  if org is null then raise exception 'only a Super Admin can change this' using errcode = '42501'; end if;
  if p_profile_id is null or not exists (select 1 from public.profiles where id = p_profile_id) then
    raise exception 'no such person' using errcode = '22023';
  end if;
  if p_profile_id = private.current_profile_id() then
    raise exception 'you cannot change your own access' using errcode = '42501';
  end if;
  if not private.is_step_up() then raise exception 'identity check needed' using errcode = '42501'; end if;
  return org;
end $$;

-- Gives someone one role in the church, replacing what they had there.
create or replace function public.set_staff_role(
  p_profile_id uuid, p_role public.church_role, p_organization_id uuid default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  org uuid := private.check_staff_change(p_profile_id, p_organization_id);
  before text[];
begin
  if p_role is null then raise exception 'pick a role' using errcode = '22023'; end if;
  select coalesce(array_agg(role::text order by role), '{}') into before
    from public.user_roles where profile_id = p_profile_id and organization_id = org;
  if before = array[p_role::text] then return; end if;
  delete from public.user_roles where profile_id = p_profile_id and organization_id = org;
  insert into public.user_roles (profile_id, organization_id, role) values (p_profile_id, org, p_role);
  perform public.log_event(org, 'role.change', 'profile', p_profile_id,
                           jsonb_build_object('from', to_jsonb(before), 'to', p_role));
end $$;

-- Takes away someone's role in the church, and the branches it covered.
create or replace function public.remove_staff_role(p_profile_id uuid, p_organization_id uuid default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  org uuid := private.check_staff_change(p_profile_id, p_organization_id);
  before text[];
  branches integer;
begin
  select coalesce(array_agg(role::text order by role), '{}') into before
    from public.user_roles where profile_id = p_profile_id and organization_id = org;
  if before = '{}' then return; end if;
  delete from public.user_roles where profile_id = p_profile_id and organization_id = org;
  delete from public.branch_access ba using public.branches b
   where ba.branch_id = b.id and b.organization_id = org and ba.profile_id = p_profile_id;
  get diagnostics branches = row_count;
  perform public.log_event(org, 'role.remove', 'profile', p_profile_id,
                           jsonb_build_object('from', to_jsonb(before), 'branches_removed', branches));
end $$;

-- Sets exactly which of the church's branches someone covers (an empty list: none, which for most
-- roles means the whole church).
create or replace function public.set_branch_access(
  p_profile_id uuid, p_branch_ids uuid[], p_organization_id uuid default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  org uuid := private.check_staff_change(p_profile_id, p_organization_id);
  wanted uuid[] := coalesce((select array_agg(distinct x order by x) from unnest(p_branch_ids) x where x is not null), '{}');
  before uuid[];
begin
  if exists (select 1 from unnest(wanted) x
              where not exists (select 1 from public.branches b where b.id = x and b.organization_id = org)) then
    raise exception 'that branch is not in this church' using errcode = '22023';
  end if;
  if not exists (select 1 from public.user_roles where profile_id = p_profile_id and organization_id = org) then
    raise exception 'give them a role first' using errcode = '22023';
  end if;
  select coalesce(array_agg(ba.branch_id order by ba.branch_id), '{}') into before
    from public.branch_access ba join public.branches b on b.id = ba.branch_id
   where ba.profile_id = p_profile_id and b.organization_id = org;
  if before = wanted then return; end if;
  delete from public.branch_access ba using public.branches b
   where ba.branch_id = b.id and b.organization_id = org and ba.profile_id = p_profile_id
     and not (ba.branch_id = any(wanted));
  insert into public.branch_access (profile_id, branch_id)
  select p_profile_id, x from unnest(wanted) x
  on conflict (profile_id, branch_id) do nothing;
  perform public.log_event(org, 'branch_access.change', 'profile', p_profile_id,
                           jsonb_build_object('from', to_jsonb(before), 'to', to_jsonb(wanted)));
end $$;

-- Signs one of a staff member's devices out (a lost phone), leaving their others signed in.
create or replace function public.revoke_device(p_device_id uuid, p_organization_id uuid default null)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  d record;
  org uuid := private.super_admin_org(p_organization_id);
begin
  if org is null then raise exception 'only a Super Admin can change this' using errcode = '42501'; end if;
  select dv.* into d from public.devices dv
   where dv.id = p_device_id
     and exists (select 1 from public.user_roles ur where ur.profile_id = dv.profile_id and ur.organization_id = org);
  if d.id is null then raise exception 'no such device in this church' using errcode = '22023'; end if;
  if d.profile_id = private.current_profile_id() then
    raise exception 'use Sign-in and security to sign out your own devices' using errcode = '42501';
  end if;
  if not private.is_step_up() then raise exception 'identity check needed' using errcode = '42501'; end if;
  if d.revoked_at is not null then return false; end if;
  delete from auth.sessions where id = d.session_id and user_id = d.user_id;
  update public.devices set revoked_at = now() where id = d.id;
  perform public.log_event(org, 'device.revoke', 'profile', d.profile_id,
                           jsonb_build_object('device', d.id, 'label', d.label));
  return true;
end $$;

revoke all on function private.super_admin_org(uuid), private.check_staff_change(uuid, uuid) from public, anon;
grant execute on function private.super_admin_org(uuid), private.check_staff_change(uuid, uuid) to authenticated, service_role;
revoke all on function public.set_staff_role(uuid, public.church_role, uuid), public.remove_staff_role(uuid, uuid),
  public.set_branch_access(uuid, uuid[], uuid), public.revoke_device(uuid, uuid) from public, anon;
grant execute on function public.set_staff_role(uuid, public.church_role, uuid), public.remove_staff_role(uuid, uuid),
  public.set_branch_access(uuid, uuid[], uuid), public.revoke_device(uuid, uuid) to authenticated, service_role;
