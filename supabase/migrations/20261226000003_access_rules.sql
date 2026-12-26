-- Access rules (roadmap Phase 0, tasks 0.6, 0.8 and 0.9; decisions D3 and D8).
--
-- The five roles stay as they are (super_admin, pastor, administrator, finance_officer, member).
-- A person's role in a church is the highest one they hold there, as in the app.
-- What narrows a role:
--   * branch_access: a pastor, administrator or finance officer with rows here covers only
--     those branches. No rows means the whole church, as today. Super Admins cover everything.
--     Records with no branch are church-wide and visible to everyone the role allows.
--   * Group leaders (groups.leader_member_id, or group_memberships.membership_role = 'leader')
--     see their group's members, memberships and attendance.
--   * A signed-in member sees their own records.
--
-- Who may do what mirrors src/lib/permissions.ts:
--   people:   super_admin, pastor, administrator   (members, groups, attendance, events, announcements)
--   finance:  read super_admin, pastor, finance_officer; record super_admin, finance_officer
--   pastoral: super_admin, pastor                  (pastoral notes, now their own table)
--   roles:    super_admin
--
-- Policies apply to the `authenticated` role only, so signed-out visitors (anon) get nothing.
-- The dashboard still reads with the service-role key, which skips these rules: nothing changes
-- for staff until pages move to each person's own sign-in (task 0.9, next).
--
-- Not enforced yet: the fresh identity check (aal2) before finance and role changes. The helper
-- private.is_step_up() is here; policies start requiring it with task 0.14, once staff can set
-- up an authenticator app, so nobody is locked out.

-- 1. Link each church profile to its login -------------------------------------------------

alter table public.profiles add column if not exists user_id uuid;
alter table public.profiles add constraint profiles_user_id_key unique (user_id);
alter table public.profiles
  add constraint profiles_user_id_fkey foreign key (user_id) references auth.users(id) on delete set null;

create schema if not exists private;
grant usage on schema private to authenticated, service_role;

-- A login links to the oldest unlinked profile with the same email, once the email is confirmed
-- (by the reset/confirmation email or by Google). Unconfirmed emails never link, so nobody can
-- claim a staff profile by signing up with its address. Errors are swallowed: linking must never
-- stop someone signing in.
create or replace function private.link_login_to_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is not null and new.email_confirmed_at is not null
     and not exists (select 1 from public.profiles where user_id = new.id) then
    update public.profiles set user_id = new.id
    where id = (
      select id from public.profiles
      where user_id is null and lower(email) = lower(new.email)
      order by created_at
      limit 1
    );
  end if;
  return new;
exception when others then
  raise warning 'link_login_to_profile: % (%)', sqlerrm, sqlstate;
  return new;
end;
$$;

create trigger link_login_to_profile
  after insert or update of email, email_confirmed_at on auth.users
  for each row execute function private.link_login_to_profile();

-- The other direction: a profile added in Settings for someone who already has a confirmed login.
create or replace function private.link_profile_to_login()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.user_id is null and new.email is not null then
    select u.id into new.user_id
    from auth.users u
    where lower(u.email) = lower(new.email)
      and u.email_confirmed_at is not null
      and not exists (select 1 from public.profiles p where p.user_id = u.id and p.id <> new.id)
    limit 1;
  end if;
  return new;
end;
$$;

create trigger link_profile_to_login
  before insert or update of email on public.profiles
  for each row execute function private.link_profile_to_login();

-- Link the logins that already exist.
update public.profiles p
set user_id = u.id
from auth.users u
where p.user_id is null
  and u.email_confirmed_at is not null
  and lower(u.email) = lower(p.email)
  and p.id = (
    select p2.id from public.profiles p2
    where p2.user_id is null and lower(p2.email) = lower(u.email)
    order by p2.created_at
    limit 1
  )
  and not exists (select 1 from public.profiles x where x.user_id = u.id);

-- 2. Pastoral notes move to their own table --------------------------------------------------
-- Row rules can't hide one column, so the notes leave members for a table only Super Admins and
-- Pastors can read.

create table public.member_pastoral_notes (
  member_id uuid not null,
  notes text not null,
  updated_by_profile_id uuid,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint member_pastoral_notes_pkey primary key (member_id),
  constraint member_pastoral_notes_member_id_fkey foreign key (member_id) references public.members(id) on delete cascade,
  constraint member_pastoral_notes_updated_by_fkey foreign key (updated_by_profile_id) references public.profiles(id) on delete set null
);

create trigger member_pastoral_notes_set_updated_at before update on public.member_pastoral_notes
  for each row execute function public.set_updated_at();

insert into public.member_pastoral_notes (member_id, notes)
select id, pastoral_notes from public.members where nullif(trim(pastoral_notes), '') is not null;

alter table public.members drop column pastoral_notes;

alter table public.member_pastoral_notes enable row level security;

-- 3. Helpers ---------------------------------------------------------------------------------
-- security definer so a rule on one table can look at another without that table's own rules
-- getting in the way (and without rules calling each other in a loop). search_path is empty, so
-- every name is written out in full.

create or replace function private.current_profile_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.profiles where user_id = auth.uid()
$$;

create or replace function private.current_member_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select member_id from public.profiles where user_id = auth.uid()
$$;

create or replace function private.current_member_branch() returns uuid
language sql stable security definer set search_path = '' as $$
  select m.branch_id from public.members m where m.id = private.current_member_id()
$$;

-- The highest role the signed-in person holds in a church (enum order: super_admin first).
create or replace function private.org_role(org uuid) returns public.church_role
language sql stable security definer set search_path = '' as $$
  select min(ur.role)
  from public.user_roles ur
  join public.profiles p on p.id = ur.profile_id
  where p.user_id = auth.uid() and ur.organization_id = org
$$;

create or replace function private.has_role(org uuid, roles public.church_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.org_role(org) = any(roles), false)
$$;

-- Whether their role in any church is one of these (for tables with no church column).
create or replace function private.has_role_anywhere(roles public.church_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.profiles p on p.id = ur.profile_id
    where p.user_id = auth.uid()
    group by ur.organization_id
    having min(ur.role) = any(roles)
  )
$$;

-- Whether their role reaches this branch. See the header for how branch_access narrows it.
create or replace function private.covers_branch(org uuid, branch uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when private.org_role(org) is null or private.org_role(org) = 'member' then false
    when private.org_role(org) = 'super_admin' then true
    when branch is null then true
    when not exists (
      select 1 from public.branch_access ba
      join public.branches b on b.id = ba.branch_id
      where ba.profile_id = private.current_profile_id() and b.organization_id = org
    ) then true
    else exists (
      select 1 from public.branch_access ba
      where ba.profile_id = private.current_profile_id() and ba.branch_id = branch
    )
  end
$$;

-- Role check and branch check together: the test most rules use.
create or replace function private.staff(org uuid, branch uuid, roles public.church_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_role(org, roles) and private.covers_branch(org, branch)
$$;

-- Signed in and belongs to this church: holds a role there, or their member record is there.
create or replace function private.in_org(org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.org_role(org) is not null
      or exists (select 1 from public.members m where m.id = private.current_member_id() and m.organization_id = org)
$$;

create or replace function private.leads_group(g uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.current_member_id() is not null and (
    exists (select 1 from public.groups gr where gr.id = g and gr.leader_member_id = private.current_member_id())
    or exists (
      select 1 from public.group_memberships gm
      where gm.group_id = g and gm.member_id = private.current_member_id()
        and gm.membership_role = 'leader' and gm.ended_at is null
    )
  )
$$;

-- Leads a group this member currently belongs to.
create or replace function private.leads_member(m uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.group_memberships gm
    where gm.member_id = m and gm.ended_at is null and private.leads_group(gm.group_id)
  )
$$;

-- Scope checks through a parent row, for tables that don't carry a church or branch themselves.
create or replace function private.branch_org(b uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select organization_id from public.branches where id = b
$$;

create or replace function private.member_staff(m uuid, roles public.church_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select private.staff(organization_id, branch_id, roles) from public.members where id = m), false)
$$;

create or replace function private.group_staff(g uuid, roles public.church_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select private.staff(organization_id, branch_id, roles) from public.groups where id = g), false)
$$;

create or replace function private.program_staff(pr uuid, roles public.church_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select private.staff(organization_id, branch_id, roles) from public.programs where id = pr), false)
$$;

create or replace function private.program_in_org(pr uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select private.in_org(organization_id) from public.programs where id = pr), false)
$$;

create or replace function private.course_program(c uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select program_id from public.courses where id = c
$$;

create or replace function private.session_staff(s uuid, roles public.church_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select private.staff(organization_id, branch_id, roles) from public.attendance_sessions where id = s), false)
$$;

create or replace function private.session_led(s uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select group_id is not null and private.leads_group(group_id) from public.attendance_sessions where id = s), false)
$$;

create or replace function private.event_staff(e uuid, roles public.church_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select private.staff(organization_id, branch_id, roles) from public.events where id = e), false)
$$;

create or replace function private.event_in_org(e uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select private.in_org(organization_id) from public.events where id = e), false)
$$;

create or replace function private.family_staff(f uuid, roles public.church_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select private.staff(organization_id, branch_id, roles) from public.family_units where id = f), false)
$$;

create or replace function private.in_family(f uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.family_relationships
    where family_unit_id = f and member_id = private.current_member_id()
  )
$$;

create or replace function private.form_staff(f uuid, roles public.church_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select private.staff(organization_id, branch_id, roles) from public.intake_forms where id = f), false)
$$;

-- A profile Settings may change: no roles yet (a new invite), or roles only in churches where the
-- signed-in person is Super Admin.
create or replace function private.can_manage_profile(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_role_anywhere(array['super_admin']::public.church_role[])
     and not exists (
       select 1 from public.user_roles ur
       where ur.profile_id = p and not private.has_role(ur.organization_id, array['super_admin']::public.church_role[])
     )
$$;

-- Staff may see the profile of anyone with a role in their church, or of a member they may see.
create or replace function private.can_see_profile(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
      select 1 from public.user_roles ur
      where ur.profile_id = p
        and private.has_role(ur.organization_id, array['super_admin','pastor','administrator','finance_officer']::public.church_role[])
    )
    or exists (
      select 1 from public.profiles pr
      where pr.id = p and pr.member_id is not null
        and private.member_staff(pr.member_id, array['super_admin','pastor','administrator','finance_officer']::public.church_role[])
    )
$$;

-- For task 0.14: true once the person has passed the fresh identity check this session.
create or replace function private.is_step_up() returns boolean
language sql stable set search_path = '' as $$
  select coalesce((auth.jwt() ->> 'aal') = 'aal2', false)
$$;

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;

-- 4. Rules, table by table -------------------------------------------------------------------

-- organizations: members of the church see it; Super Admins change its settings.
create policy organizations_read on public.organizations for select to authenticated
  using (private.in_org(id));
create policy organizations_update on public.organizations for update to authenticated
  using (private.has_role(id, '{super_admin}')) with check (private.has_role(id, '{super_admin}'));

-- branches: everyone in the church sees them; Super Admins manage them.
create policy branches_read on public.branches for select to authenticated
  using (private.in_org(organization_id));
create policy branches_write on public.branches for all to authenticated
  using (private.has_role(organization_id, '{super_admin}'))
  with check (private.has_role(organization_id, '{super_admin}'));

-- profiles: your own, and the people your role lets you see; Super Admins manage them.
-- Nobody can edit their own profile directly, so nobody can re-point it at another login or member.
create policy profiles_read on public.profiles for select to authenticated
  using (user_id = (select auth.uid()) or private.can_see_profile(id));
create policy profiles_insert on public.profiles for insert to authenticated
  with check (private.has_role_anywhere('{super_admin}'));
create policy profiles_update on public.profiles for update to authenticated
  using (private.can_manage_profile(id)) with check (private.can_manage_profile(id));
create policy profiles_delete on public.profiles for delete to authenticated
  using (private.can_manage_profile(id) and id <> (select private.current_profile_id()));

-- user_roles: your own; Super Admins manage everyone else's (never their own, so the church
-- can't lose its last Super Admin by accident).
create policy user_roles_read on public.user_roles for select to authenticated
  using (profile_id = (select private.current_profile_id()) or private.has_role(organization_id, '{super_admin}'));
create policy user_roles_write on public.user_roles for all to authenticated
  using (private.has_role(organization_id, '{super_admin}') and profile_id <> (select private.current_profile_id()))
  with check (private.has_role(organization_id, '{super_admin}') and profile_id <> (select private.current_profile_id()));

-- branch_access: your own; Super Admins manage it.
create policy branch_access_read on public.branch_access for select to authenticated
  using (profile_id = (select private.current_profile_id()) or private.has_role(private.branch_org(branch_id), '{super_admin}'));
create policy branch_access_write on public.branch_access for all to authenticated
  using (private.has_role(private.branch_org(branch_id), '{super_admin}'))
  with check (private.has_role(private.branch_org(branch_id), '{super_admin}'));

-- branch_leader_assignments (follow-up head and workers, other branch duties).
create policy branch_leaders_read on public.branch_leader_assignments for select to authenticated
  using (member_id = (select private.current_member_id())
      or private.staff(private.branch_org(branch_id), branch_id, '{super_admin,pastor,administrator}'));
create policy branch_leaders_write on public.branch_leader_assignments for all to authenticated
  using (private.staff(private.branch_org(branch_id), branch_id, '{super_admin,pastor,administrator}'))
  with check (private.staff(private.branch_org(branch_id), branch_id, '{super_admin,pastor,administrator}'));

-- members: all staff roles in their branches (finance officers need names for giving), the
-- member themselves, and leaders of the member's groups. People roles add and change them.
create policy members_read on public.members for select to authenticated
  using (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator,finance_officer}')
      or id = (select private.current_member_id())
      or private.leads_member(id));
create policy members_write on public.members for all to authenticated
  using (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}'))
  with check (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}'));

-- member_pastoral_notes: Super Admins and Pastors only, in their branches.
create policy pastoral_notes_all on public.member_pastoral_notes for all to authenticated
  using (private.member_staff(member_id, '{super_admin,pastor}'))
  with check (private.member_staff(member_id, '{super_admin,pastor}'));

-- family_units and family_relationships: people roles, and the family's own members.
create policy family_units_read on public.family_units for select to authenticated
  using (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}') or private.in_family(id));
create policy family_units_write on public.family_units for all to authenticated
  using (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}'))
  with check (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}'));
create policy family_relationships_read on public.family_relationships for select to authenticated
  using (private.in_family(family_unit_id) or private.family_staff(family_unit_id, '{super_admin,pastor,administrator}'));
create policy family_relationships_write on public.family_relationships for all to authenticated
  using (private.family_staff(family_unit_id, '{super_admin,pastor,administrator}'))
  with check (private.family_staff(family_unit_id, '{super_admin,pastor,administrator}'));

-- groups: people roles manage them; anyone in the church sees active groups; leaders see theirs.
create policy groups_read on public.groups for select to authenticated
  using (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}')
      or (is_active and private.in_org(organization_id))
      or private.leads_group(id));
create policy groups_write on public.groups for all to authenticated
  using (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}'))
  with check (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}'));

create policy group_memberships_read on public.group_memberships for select to authenticated
  using (member_id = (select private.current_member_id())
      or private.group_staff(group_id, '{super_admin,pastor,administrator}')
      or private.leads_group(group_id));
create policy group_memberships_write on public.group_memberships for all to authenticated
  using (private.group_staff(group_id, '{super_admin,pastor,administrator}'))
  with check (private.group_staff(group_id, '{super_admin,pastor,administrator}'));

-- programs, courses and progress: the church sees programs and courses; people roles manage them;
-- members see their own enrolments and completions.
create policy programs_read on public.programs for select to authenticated
  using (private.in_org(organization_id));
create policy programs_write on public.programs for all to authenticated
  using (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}'))
  with check (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}'));
create policy courses_read on public.courses for select to authenticated
  using (private.program_in_org(program_id));
create policy courses_write on public.courses for all to authenticated
  using (private.program_staff(program_id, '{super_admin,pastor,administrator}'))
  with check (private.program_staff(program_id, '{super_admin,pastor,administrator}'));
create policy program_enrollments_read on public.program_enrollments for select to authenticated
  using (member_id = (select private.current_member_id()) or private.program_staff(program_id, '{super_admin,pastor,administrator}'));
create policy program_enrollments_write on public.program_enrollments for all to authenticated
  using (private.program_staff(program_id, '{super_admin,pastor,administrator}'))
  with check (private.program_staff(program_id, '{super_admin,pastor,administrator}'));
create policy course_completions_read on public.course_completions for select to authenticated
  using (member_id = (select private.current_member_id())
      or private.program_staff(private.course_program(course_id), '{super_admin,pastor,administrator}'));
create policy course_completions_write on public.course_completions for all to authenticated
  using (private.program_staff(private.course_program(course_id), '{super_admin,pastor,administrator}'))
  with check (private.program_staff(private.course_program(course_id), '{super_admin,pastor,administrator}'));

-- attendance: people roles in their branches; a group's leader for that group's sessions;
-- members see their own records.
create policy attendance_sessions_read on public.attendance_sessions for select to authenticated
  using (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}')
      or (group_id is not null and private.leads_group(group_id)));
create policy attendance_sessions_write on public.attendance_sessions for all to authenticated
  using (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}'))
  with check (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}'));
create policy attendance_records_read on public.attendance_records for select to authenticated
  using (member_id = (select private.current_member_id())
      or private.session_staff(attendance_session_id, '{super_admin,pastor,administrator}')
      or private.session_led(attendance_session_id));
create policy attendance_records_write on public.attendance_records for all to authenticated
  using (private.session_staff(attendance_session_id, '{super_admin,pastor,administrator}'))
  with check (private.session_staff(attendance_session_id, '{super_admin,pastor,administrator}'));

-- events: the whole church sees them; people roles manage them. Members manage their own RSVPs.
create policy events_read on public.events for select to authenticated
  using (private.in_org(organization_id));
create policy events_write on public.events for all to authenticated
  using (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}'))
  with check (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}'));
create policy event_rsvps_read on public.event_rsvps for select to authenticated
  using (member_id = (select private.current_member_id()) or private.event_staff(event_id, '{super_admin,pastor,administrator}'));
create policy event_rsvps_write on public.event_rsvps for all to authenticated
  using ((member_id = (select private.current_member_id()) and private.event_in_org(event_id))
      or private.event_staff(event_id, '{super_admin,pastor,administrator}'))
  with check ((member_id = (select private.current_member_id()) and private.event_in_org(event_id))
      or private.event_staff(event_id, '{super_admin,pastor,administrator}'));

-- announcements: people roles manage them; members see church-wide ones and their own branch's.
create policy announcements_read on public.announcements for select to authenticated
  using (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}')
      or (private.in_org(organization_id)
          and (branch_id is null or branch_id = (select private.current_member_branch()))));
create policy announcements_write on public.announcements for all to authenticated
  using (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}'))
  with check (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}'));

-- funds: the church sees fund names (to give to them); finance recorders manage them.
create policy funds_read on public.funds for select to authenticated
  using (private.in_org(organization_id));
create policy funds_write on public.funds for all to authenticated
  using (private.staff(organization_id, branch_id, '{super_admin,finance_officer}'))
  with check (private.staff(organization_id, branch_id, '{super_admin,finance_officer}'));

-- giving_records: finance readers in their branches, and members their own gifts. Recorded by
-- Super Admins and Finance Officers, as themselves. Never changed or deleted: no update or
-- delete rule exists, so both are refused for every signed-in role.
create policy giving_read on public.giving_records for select to authenticated
  using (private.staff(organization_id, branch_id, '{super_admin,pastor,finance_officer}')
      or member_id = (select private.current_member_id()));
create policy giving_insert on public.giving_records for insert to authenticated
  with check (private.staff(organization_id, branch_id, '{super_admin,finance_officer}')
      and created_by_profile_id = (select private.current_profile_id()));

-- audit_events: any staff role writes entries as themselves; only Super Admins read them.
-- No update or delete rule: entries can't be changed.
create policy audit_read on public.audit_events for select to authenticated
  using (private.has_role(organization_id, '{super_admin}'));
create policy audit_insert on public.audit_events for insert to authenticated
  with check (private.has_role(organization_id, '{super_admin,pastor,administrator,finance_officer}')
      and actor_profile_id = (select private.current_profile_id()));

-- documents: people roles in their branches; members their own documents.
create policy documents_read on public.documents for select to authenticated
  using (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}')
      or member_id = (select private.current_member_id()));
create policy documents_write on public.documents for all to authenticated
  using (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}'))
  with check (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}'));

-- notifications: each person reads and marks their own. Sending happens on the server.
create policy notifications_read on public.notifications for select to authenticated
  using (profile_id = (select private.current_profile_id()) or member_id = (select private.current_member_id()));
create policy notifications_update on public.notifications for update to authenticated
  using (profile_id = (select private.current_profile_id()) or member_id = (select private.current_member_id()))
  with check (profile_id = (select private.current_profile_id()) or member_id = (select private.current_member_id()));

-- Scheduled sending: Super Admins and Administrators see the queue and manage schedules.
create policy notification_jobs_read on public.notification_jobs for select to authenticated
  using (private.has_role(organization_id, '{super_admin,administrator}'));
create policy notification_schedules_read on public.notification_schedules for select to authenticated
  using (private.has_role(organization_id, '{super_admin,administrator}'));
create policy notification_schedules_write on public.notification_schedules for all to authenticated
  using (private.has_role(organization_id, '{super_admin,administrator}'))
  with check (private.has_role(organization_id, '{super_admin,administrator}'));

-- email_deliveries: no rules. Only the server's email sender (service role) reads or writes it.

-- contact_messages: people roles read them. Messages arrive through the server, which checks
-- for spam first, so there is no insert rule.
create policy contact_messages_read on public.contact_messages for select to authenticated
  using (private.has_role_anywhere('{super_admin,pastor,administrator}'));

-- intake forms and their entries: people roles in the form's branch. The public form itself is
-- served and submitted through the server, so there is no rule for anon.
create policy intake_forms_all on public.intake_forms for all to authenticated
  using (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}'))
  with check (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}'));
create policy intake_submissions_read on public.intake_submissions for select to authenticated
  using (private.form_staff(form_id, '{super_admin,pastor,administrator}'));
create policy intake_submissions_update on public.intake_submissions for update to authenticated
  using (private.form_staff(form_id, '{super_admin,pastor,administrator}'))
  with check (private.form_staff(form_id, '{super_admin,pastor,administrator}'));
create policy intake_submissions_delete on public.intake_submissions for delete to authenticated
  using (private.form_staff(form_id, '{super_admin}'));

-- 5. Indexes the rules lean on ----------------------------------------------------------------

create index if not exists idx_group_memberships_member on public.group_memberships (member_id) where ended_at is null;
create index if not exists idx_groups_leader on public.groups (leader_member_id) where leader_member_id is not null;
create index if not exists idx_family_relationships_member on public.family_relationships (member_id);
create index if not exists idx_attendance_records_member on public.attendance_records (member_id);
create index if not exists idx_giving_records_member on public.giving_records (member_id) where member_id is not null;
create index if not exists idx_profiles_member on public.profiles (member_id) where member_id is not null;
