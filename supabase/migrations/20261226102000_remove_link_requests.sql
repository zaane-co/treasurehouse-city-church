-- Removes the link-request queue (decided 2026-12-26: no longer used). Since 20261226100400 every
-- confirmed sign-up is linked straight away, to its one matching record or to a new one, so the
-- queue only collected "possible duplicate" notes nobody needed. claim_member_record() keeps
-- everything else exactly as it was:
--   already linked / one match / several matches with the exact name  -> linked
--   otherwise                                                        -> a new member record, linked
--   no church to join (several churches, none marked signup_default) -> 'pending', and nothing is
--                                                                        written; marking a church
--                                                                        for sign-ups links them on
--                                                                        their next visit.
-- An unconfirmed email still never links.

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
    -- Written directly (this function is the database's own code): log_event is for staff.
    -- possible_duplicates stays in the log, so staff can still find them in the audit trail.
    insert into public.audit_events (organization_id, actor_profile_id, action, resource_type, resource_id, metadata)
    values (org, prof.id, 'member.self_signup', 'member', chosen,
            jsonb_build_object('possible_duplicates', cardinality(matches)));
    return jsonb_build_object('status', 'linked', 'member_id', chosen, 'created', true);
  end if;

  -- No church to join yet (or it has no active branch): nothing is written; the next visit tries again.
  return jsonb_build_object('status', 'pending');
end;
$$;

drop function if exists public.review_link_request(uuid, uuid);
drop function if exists public.resolve_link_request(uuid, uuid);
drop function if exists public.decline_link_request(uuid, text);
drop function if exists public.update_my_link_request(text, text, text);
drop table if exists public.member_link_requests;
