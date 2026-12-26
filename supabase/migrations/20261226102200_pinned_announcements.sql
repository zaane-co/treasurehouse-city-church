-- Announcements pinned to Home by role and scope (roadmap 1.11), and the scope rule that makes
-- "each scope sees only its own" true.
--
-- Before this, an announcement for one group (cell, department) was saved with no branch, and the
-- read rule let every member of the church see anything with no branch: a group's message was
-- visible to all. Members now see an announcement only when:
--   * it is for the whole church, or for their own branch, and
--   * it is for everyone, or for a group they belong to (or lead), and
--   * its publish time has come (a scheduled one stays hidden until then).
-- The people roles see what they manage, as before.
--
-- Pinning: pinned_until (pinned while it is in the future) and, optionally, pin_roles: the roles it
-- is pinned for ({member} for members only, {super_admin,pastor,administrator} for staff, ...).
-- Pinned or not, who may read it is the rule above; pin_roles only decides whose Home shows it.

alter table public.announcements
  add column pinned_until timestamptz,
  add column pin_roles public.church_role[],
  add constraint announcements_pin_roles_check check (pin_roles is null or cardinality(pin_roles) between 1 and 5);
create index announcements_pinned_idx on public.announcements (organization_id, pinned_until) where pinned_until is not null;

-- Whether the signed-in member belongs to (or leads) a group.
create or replace function private.in_group(p_group_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_group_id is not null and private.current_member_id() is not null and (
    exists (select 1 from public.group_memberships gm
             where gm.group_id = p_group_id and gm.member_id = private.current_member_id() and gm.ended_at is null)
    or exists (select 1 from public.groups g where g.id = p_group_id and g.leader_member_id = private.current_member_id()))
$$;
revoke all on function private.in_group(uuid) from public, anon;
grant execute on function private.in_group(uuid) to authenticated, service_role;

-- Whether an announcement is meant for the signed-in person as a member: right church, right
-- branch, right group, and published.
create or replace function private.announcement_for_me(
  p_organization_id uuid, p_branch_id uuid, p_audience_type text, p_audience_reference_id uuid, p_publish_at timestamptz
) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.in_org(p_organization_id)
     and p_publish_at <= now()
     and (p_branch_id is null or p_branch_id = private.current_member_branch())
     and (coalesce(p_audience_type, 'organization') <> 'group' or private.in_group(p_audience_reference_id))
$$;
revoke all on function private.announcement_for_me(uuid, uuid, text, uuid, timestamptz) from public, anon;
grant execute on function private.announcement_for_me(uuid, uuid, text, uuid, timestamptz) to authenticated, service_role;

drop policy announcements_read on public.announcements;
create policy announcements_read on public.announcements for select to authenticated
  using (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}')
      or private.announcement_for_me(organization_id, branch_id, audience_type, audience_reference_id, publish_at));

-- What Home pins for the signed-in person: meant for them (the rule above, even for staff, so
-- staff see what their members see), pinned now, and pinned for one of their roles. Newest first.
create or replace function public.home_pinned(p_limit integer default 3)
returns table (id uuid, title text, body text, publish_at timestamptz, pinned_until timestamptz,
               audience_type text, branch_id uuid)
language sql stable security definer set search_path = '' as $$
  select a.id, a.title, a.body, a.publish_at, a.pinned_until, a.audience_type, a.branch_id
    from public.announcements a
   where a.pinned_until > now()
     and private.announcement_for_me(a.organization_id, a.branch_id, a.audience_type, a.audience_reference_id, a.publish_at)
     and (a.pin_roles is null or private.has_role(a.organization_id, a.pin_roles))
   order by a.publish_at desc
   limit greatest(1, least(coalesce(p_limit, 3), 10))
$$;
revoke all on function public.home_pinned(integer) from public, anon;
grant execute on function public.home_pinned(integer) to authenticated, service_role;
