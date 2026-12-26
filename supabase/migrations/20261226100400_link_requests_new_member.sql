-- Account linking without waiting for staff (roadmap task 0.12, P4; decided by the church on
-- 2026-12-26: "no matching by hand: members sign up and get access to all modules").
--
-- claim_member_record() runs on every visit to the member app. For a login whose email is
-- confirmed it now always ends linked:
--   already linked                   -> nothing is written
--   exactly one unclaimed match      -> linked to it
--   several unclaimed matches        -> linked to the one whose name matches the sign-up name
--                                       exactly; if none or several do, a new record is made and
--                                       staff get a "possible duplicate" to review. Never linked
--                                       to an arbitrary one, which could show someone another
--                                       person's giving.
--   no match                         -> a new member record (status visitor) is made and linked
-- An unconfirmed email still never links. The church is the matches' church, else the one marked
-- organizations.signup_default, else the only church. Only when none of these tells (several
-- churches, none marked) does it fall back to a pending request for staff.

alter table public.member_link_requests drop constraint member_link_requests_status_check;
alter table public.member_link_requests
  add constraint member_link_requests_status_check check (status in ('pending', 'needs_review', 'linked', 'declined'));
alter table public.member_link_requests
  add column created_member_id uuid references public.members (id) on delete set null;
create index member_link_requests_created_member_idx on public.member_link_requests (created_member_id);

-- The church new sign-ups join when their email matches no record. Set for the only church today.
alter table public.organizations add column signup_default boolean not null default false;
create unique index organizations_one_signup_default on public.organizations (signup_default) where signup_default;
update public.organizations set signup_default = true where (select count(*) from public.organizations) = 1;

-- Squashes a name for comparing: "Ada  Obi" and "ada obi" are the same.
create or replace function private.name_key(t text) returns text
language sql immutable set search_path = '' as $$
  select lower(regexp_replace(coalesce(t, ''), '\s+', '', 'g'))
$$;

-- Makes a member record (visitor) in the church's first active branch from a login's details.
create or replace function private.new_member_for_login(org uuid, full_name text, login_email text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  branch uuid;
  names text[];
  new_member uuid;
begin
  select id into branch from public.branches where organization_id = org and is_active order by created_at, id limit 1;
  if branch is null then return null; end if;
  names := regexp_split_to_array(trim(coalesce(nullif(trim(full_name), ''), split_part(login_email, '@', 1))), '\s+');
  insert into public.members (organization_id, branch_id, first_name, last_name, email, membership_status, join_date)
  values (org, branch, names[1], coalesce(nullif(array_to_string(names[2:], ' '), ''), '-'), lower(login_email),
          'visitor', (now() at time zone 'Africa/Lagos')::date)
  returning id into new_member;
  return new_member;
end;
$$;

create or replace function public.claim_member_record() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  u record;
  prof record;
  login_name text;
  matches uuid[];
  orgs uuid[];
  named uuid[];
  org uuid;
  chosen uuid;
  req uuid;
begin
  if uid is null then return jsonb_build_object('status', 'signed_out'); end if;

  -- The usual case after the first visit: linked, with the role. Nothing to write.
  select p.id, p.member_id, p.full_name into prof from public.profiles p where p.user_id = uid;
  if prof.member_id is not null and exists (
    select 1 from public.user_roles r join public.members m on m.id = prof.member_id
    where r.profile_id = prof.id and r.organization_id = m.organization_id and r.role = 'member'
  ) then
    return jsonb_build_object('status', 'linked', 'member_id', prof.member_id);
  end if;

  select id, email, email_confirmed_at, raw_user_meta_data into u from auth.users where id = uid;
  if u.id is null or u.email is null or u.email_confirmed_at is null then
    return jsonb_build_object('status', 'unconfirmed');
  end if;
  login_name := nullif(trim(coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name')), '');

  if prof.id is null then
    insert into public.profiles (open_id, email, full_name, user_id)
    values ('auth:' || uid, lower(u.email), login_name, uid)
    returning id, member_id, full_name into prof;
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

  if cardinality(matches) > 1 and login_name is not null then
    select coalesce(array_agg(m.id), '{}') into named from public.members m
    where m.id = any (matches) and private.name_key(m.first_name || m.last_name) = private.name_key(login_name);
    if cardinality(named) = 1 then
      perform private.link_profile_to_member(prof.id, named[1]);
      return jsonb_build_object('status', 'linked', 'member_id', named[1]);
    end if;
  end if;

  -- The church: the matches' church, else the one new sign-ups join, else the only church.
  if cardinality(orgs) = 1 then
    org := orgs[1];
  else
    select id into org from public.organizations where signup_default;
    if org is null and (select count(*) from public.organizations) = 1 then
      select id into org from public.organizations;
    end if;
  end if;

  if org is not null then
    chosen := private.new_member_for_login(org, coalesce(login_name, prof.full_name), u.email);
  end if;
  if chosen is not null then
    perform private.link_profile_to_member(prof.id, chosen);
    if cardinality(matches) > 1 then
      -- Not blocking: they're in already. Staff check whether one of the others was them.
      insert into public.member_link_requests
        (organization_id, profile_id, reason, status, login_email, full_name, candidate_member_ids, created_member_id, resolved_member_id, resolved_at)
      values (org, prof.id, 'several_matches', 'needs_review', lower(u.email), login_name, matches, chosen, chosen, now());
    end if;
    -- Written directly (this function is the database's own code): log_event is for staff.
    insert into public.audit_events (organization_id, actor_profile_id, action, resource_type, resource_id, metadata)
    values (org, prof.id, 'member.self_signup', 'member', chosen,
            jsonb_build_object('possible_duplicates', cardinality(matches)));
    return jsonb_build_object('status', 'linked', 'member_id', chosen, 'created', true);
  end if;

  -- The church can't be told apart: a person in staff's queue decides.
  select id into req from public.member_link_requests where profile_id = prof.id and status = 'pending';
  if req is null then
    insert into public.member_link_requests (organization_id, profile_id, reason, login_email, full_name, candidate_member_ids)
    values (null, prof.id, case when cardinality(matches) = 0 then 'no_match' else 'several_matches' end,
            lower(u.email), login_name, matches)
    returning id into req;
  end if;
  return jsonb_build_object('status', 'pending', 'request_id', req);
end;
$$;

-- Staff review of a possible duplicate: keep the new record (p_member_id null), or move the
-- login to one of the other records. The record made at sign-up is then marked inactive.
create or replace function public.review_link_request(p_request_id uuid, p_member_id uuid default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  r record;
begin
  select * into r from public.member_link_requests where id = p_request_id for update;
  if r.id is null or r.status <> 'needs_review' then
    raise exception 'this request is not waiting any more' using errcode = 'P0002';
  end if;
  if r.organization_id is null or not private.has_role(r.organization_id, '{super_admin,pastor,administrator}') then
    raise exception 'you cannot review this request' using errcode = '42501';
  end if;

  if p_member_id is not null and p_member_id is distinct from r.created_member_id then
    if not private.member_staff(p_member_id, '{super_admin,pastor,administrator}')
       or (r.created_member_id is not null and not private.member_staff(r.created_member_id, '{super_admin,pastor,administrator}')) then
      raise exception 'you cannot link to this member record: not a branch you cover' using errcode = '42501';
    end if;
    if private.member_claimed(p_member_id) then
      raise exception 'this member record already belongs to another login' using errcode = '23505';
    end if;
    perform private.link_profile_to_member(r.profile_id, p_member_id);
    if r.created_member_id is not null then
      update public.members set membership_status = 'inactive' where id = r.created_member_id;
    end if;
  end if;

  update public.member_link_requests
     set status = 'linked', resolved_member_id = coalesce(p_member_id, r.created_member_id),
         resolved_by_profile_id = private.current_profile_id(), resolved_at = now()
   where id = r.id;
  perform public.log_event(r.organization_id, 'member.duplicate_review', 'member_link_request', r.id,
                           jsonb_build_object('kept', coalesce(p_member_id, r.created_member_id)));
end;
$$;

-- resolve_link_request and decline_link_request still serve the rare pending request.
revoke all on function private.name_key(text), private.new_member_for_login(uuid, text, text) from public, anon, authenticated;
revoke all on function public.review_link_request(uuid, uuid) from public, anon;
grant execute on function public.review_link_request(uuid, uuid) to authenticated;

-- The member-side form is no longer used.
drop function if exists public.update_my_link_request(text, text, text);

-- Members keep their own details up to date from the app; staff see the change on the member's
-- record (members.self_updated_at, plus an audit entry naming the fields changed, never their
-- values). Email, status, branch, church and dates staff record stay staff only.
alter table public.members add column self_updated_at timestamptz;

create or replace function public.update_my_member_details(
  p_first_name text,
  p_last_name text,
  p_preferred_name text,
  p_phone text,
  p_date_of_birth date,
  p_address_line_1 text,
  p_city text,
  p_region text,
  p_country text,
  p_email_opt_in boolean
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.current_member_id();
  old record;
  clean jsonb;
  changed text[];
  first text := trim(coalesce(p_first_name, ''));
  last text := trim(coalesce(p_last_name, ''));
  field text;
begin
  if me is null then return false; end if;
  if first = '' or last = '' or length(first) > 80 or length(last) > 80 then
    raise exception 'first and last name are required, up to 80 characters each' using errcode = '22023';
  end if;
  if p_date_of_birth is not null and p_date_of_birth > (now() at time zone 'Africa/Lagos')::date then
    raise exception 'date of birth cannot be in the future' using errcode = '22023';
  end if;

  clean := jsonb_build_object(
    'first_name', first,
    'last_name', last,
    'preferred_name', nullif(trim(coalesce(p_preferred_name, '')), ''),
    'phone', nullif(trim(coalesce(p_phone, '')), ''),
    'date_of_birth', p_date_of_birth,
    'address_line_1', nullif(trim(coalesce(p_address_line_1, '')), ''),
    'city', nullif(trim(coalesce(p_city, '')), ''),
    'region', nullif(trim(coalesce(p_region, '')), ''),
    'country', nullif(trim(coalesce(p_country, '')), ''),
    'email_opt_in', coalesce(p_email_opt_in, true));
  if length(coalesce(clean ->> 'phone', '')) > 30 then
    raise exception 'phone is too long' using errcode = '22023';
  end if;
  foreach field in array array['preferred_name', 'address_line_1', 'city', 'region', 'country'] loop
    if length(coalesce(clean ->> field, '')) > 200 then
      raise exception '% is too long', field using errcode = '22023';
    end if;
  end loop;

  select * into old from public.members where id = me for update;
  select coalesce(array_agg(key order by key), '{}') into changed
  from jsonb_each(clean) c
  where c.value is distinct from coalesce(to_jsonb(old) -> c.key, 'null'::jsonb);
  if cardinality(changed) = 0 then return true; end if;

  update public.members set
    first_name = clean ->> 'first_name',
    last_name = clean ->> 'last_name',
    preferred_name = clean ->> 'preferred_name',
    phone = clean ->> 'phone',
    date_of_birth = (clean ->> 'date_of_birth')::date,
    address_line_1 = clean ->> 'address_line_1',
    city = clean ->> 'city',
    region = clean ->> 'region',
    country = clean ->> 'country',
    email_opt_in = (clean ->> 'email_opt_in')::boolean,
    self_updated_at = now()
  where id = me;

  insert into public.audit_events (organization_id, actor_profile_id, action, resource_type, resource_id, metadata)
  values (old.organization_id, private.current_profile_id(), 'member.self_update', 'member', me,
          jsonb_build_object('fields', to_jsonb(changed)));
  return true;
end;
$$;

revoke all on function public.update_my_member_details(text, text, text, text, date, text, text, text, text, boolean) from public, anon;
grant execute on function public.update_my_member_details(text, text, text, text, date, text, text, text, text, boolean) to authenticated;
