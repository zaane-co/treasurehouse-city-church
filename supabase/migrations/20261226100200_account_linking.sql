-- Linking a member's login to their member record (roadmap task 0.12, pitfall P4).
--
-- On first sign-in to the member app, the app calls public.claim_member_record(). It matches the
-- login's confirmed email against members.email, ignoring capitals:
--   exactly one unclaimed match  -> linked straight away (profiles.member_id), with the member role
--   no match, or several         -> a pending row in member_link_requests for staff to sort out
-- The link is always through the login (profiles.user_id), never by email alone, and an
-- unconfirmed email never links.

create table public.member_link_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  reason text not null check (reason in ('no_match', 'several_matches')),
  status text not null default 'pending' check (status in ('pending', 'linked', 'declined')),
  login_email text not null,
  full_name text,
  phone text,
  note text,
  candidate_member_ids uuid[] not null default '{}',
  resolved_member_id uuid references public.members (id) on delete set null,
  resolved_by_profile_id uuid references public.profiles (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index member_link_requests_one_pending on public.member_link_requests (profile_id) where status = 'pending';
create index member_link_requests_org_status_idx on public.member_link_requests (organization_id, status, created_at);
create index member_link_requests_resolved_member_idx on public.member_link_requests (resolved_member_id);
create index member_link_requests_resolved_by_idx on public.member_link_requests (resolved_by_profile_id);
create index if not exists profiles_member_id_idx on public.profiles (member_id);
create index if not exists members_email_lower_idx on public.members (lower(email));

create trigger member_link_requests_set_updated_at before update on public.member_link_requests
  for each row execute function public.set_updated_at();

-- A member record is claimed when some profile already points at it.
create or replace function private.member_claimed(m uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.member_id = m)
$$;

-- Points a profile at a member record and gives it the member role in that church.
create or replace function private.link_profile_to_member(p uuid, m uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  org uuid;
begin
  select organization_id into org from public.members where id = m;
  if org is null then raise exception 'member not found' using errcode = 'P0002'; end if;
  if exists (select 1 from public.profiles where member_id = m and id <> p) then
    raise exception 'this member record already belongs to another login' using errcode = '23505';
  end if;
  update public.profiles set member_id = m where id = p;
  insert into public.user_roles (profile_id, organization_id, role)
  values (p, org, 'member')
  on conflict (profile_id, organization_id, role) do nothing;
end;
$$;

create or replace function public.claim_member_record() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  u record;
  prof record;
  matches uuid[];
  orgs uuid[];
  org uuid;
  req uuid;
begin
  if uid is null then return jsonb_build_object('status', 'signed_out'); end if;
  select id, email, email_confirmed_at, raw_user_meta_data into u from auth.users where id = uid;
  if u.id is null or u.email is null or u.email_confirmed_at is null then
    return jsonb_build_object('status', 'unconfirmed');
  end if;

  select id, member_id into prof from public.profiles where user_id = uid;
  if prof.id is null then
    insert into public.profiles (open_id, email, full_name, user_id)
    values ('auth:' || uid, lower(u.email),
            nullif(coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name'), ''), uid)
    returning id, member_id into prof;
  end if;

  if prof.member_id is not null then
    perform private.link_profile_to_member(prof.id, prof.member_id);
    return jsonb_build_object('status', 'linked', 'member_id', prof.member_id);
  end if;

  select coalesce(array_agg(m.id order by m.created_at), '{}'), coalesce(array_agg(distinct m.organization_id), '{}')
    into matches, orgs
  from public.members m
  where m.email is not null and lower(m.email) = lower(u.email) and not private.member_claimed(m.id);

  if cardinality(matches) = 1 then
    perform private.link_profile_to_member(prof.id, matches[1]);
    return jsonb_build_object('status', 'linked', 'member_id', matches[1]);
  end if;

  select id into req from public.member_link_requests where profile_id = prof.id and status = 'pending';
  if req is null then
    -- Which church's staff should see it: the matches' church, else the only church there is.
    if cardinality(orgs) = 1 then
      org := orgs[1];
    elsif (select count(*) from public.organizations) = 1 then
      select id into org from public.organizations;
    end if;
    insert into public.member_link_requests (organization_id, profile_id, reason, login_email, full_name, candidate_member_ids)
    values (org, prof.id, case when cardinality(matches) = 0 then 'no_match' else 'several_matches' end,
            lower(u.email),
            nullif(coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name'), ''),
            matches)
    returning id into req;
  end if;
  return jsonb_build_object('status', 'pending', 'request_id', req);
end;
$$;

-- The member adds their name and phone so staff can find the right record.
create or replace function public.update_my_link_request(p_full_name text, p_phone text, p_note text default null)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.member_link_requests
     set full_name = nullif(trim(p_full_name), ''),
         phone = nullif(trim(p_phone), ''),
         note = nullif(trim(p_note), '')
   where profile_id = private.current_profile_id() and status = 'pending';
  return found;
end;
$$;

-- Staff who manage the member record (people roles in its branch) link a request to it.
create or replace function public.resolve_link_request(p_request_id uuid, p_member_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  m record;
begin
  select * into r from public.member_link_requests where id = p_request_id for update;
  if r.id is null or r.status <> 'pending' then
    raise exception 'this request is not waiting any more' using errcode = 'P0002';
  end if;
  select id, organization_id into m from public.members where id = p_member_id;
  if m.id is null or not private.member_staff(m.id, '{super_admin,pastor,administrator}') then
    raise exception 'you cannot link to this member record' using errcode = '42501';
  end if;
  if r.organization_id is not null and r.organization_id <> m.organization_id then
    raise exception 'the request belongs to another church' using errcode = '42501';
  end if;
  if private.member_claimed(m.id) then
    raise exception 'this member record already belongs to another login' using errcode = '23505';
  end if;
  perform private.link_profile_to_member(r.profile_id, m.id);
  update public.member_link_requests
     set status = 'linked', organization_id = m.organization_id, resolved_member_id = m.id,
         resolved_by_profile_id = private.current_profile_id(), resolved_at = now()
   where id = r.id;
  perform public.log_event(m.organization_id, 'member.link', 'member', m.id,
                           jsonb_build_object('request_id', r.id, 'profile_id', r.profile_id));
end;
$$;

create or replace function public.decline_link_request(p_request_id uuid, p_note text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  r record;
begin
  select * into r from public.member_link_requests where id = p_request_id for update;
  if r.id is null or r.status <> 'pending' then
    raise exception 'this request is not waiting any more' using errcode = 'P0002';
  end if;
  if not ((r.organization_id is not null and private.has_role(r.organization_id, '{super_admin,pastor,administrator}'))
          or (r.organization_id is null and private.has_role_anywhere('{super_admin}'))) then
    raise exception 'you cannot decline this request' using errcode = '42501';
  end if;
  update public.member_link_requests
     set status = 'declined', note = coalesce(nullif(trim(p_note), ''), note),
         resolved_by_profile_id = private.current_profile_id(), resolved_at = now()
   where id = r.id;
  if r.organization_id is not null then
    perform public.log_event(r.organization_id, 'member.link_declined', 'member_link_request', r.id);
  end if;
end;
$$;

-- Access: the person sees their own request; the people roles see their church's queue (and
-- Super Admins the few that could not be placed in a church). Changes go through the functions.
alter table public.member_link_requests enable row level security;
create policy link_requests_read on public.member_link_requests for select to authenticated
  using (profile_id = (select private.current_profile_id())
      or (organization_id is not null and private.has_role(organization_id, '{super_admin,pastor,administrator}'))
      or (organization_id is null and private.has_role_anywhere('{super_admin}')));

grant select on public.member_link_requests to authenticated;
grant all on public.member_link_requests to service_role;

revoke all on function private.member_claimed(uuid), private.link_profile_to_member(uuid, uuid) from public, anon, authenticated;
revoke all on function public.claim_member_record(), public.update_my_link_request(text, text, text),
  public.resolve_link_request(uuid, uuid), public.decline_link_request(uuid, text) from public, anon;
grant execute on function public.claim_member_record(), public.update_my_link_request(text, text, text),
  public.resolve_link_request(uuid, uuid), public.decline_link_request(uuid, text) to authenticated;
