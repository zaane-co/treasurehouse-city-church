-- Prayer Wall and Testimonies (roadmap 1.17, P5).
--
-- Public prayer requests and testimonies are forum posts under two tags each church has: the
-- prayer wall tag (purpose 'prayer') and the testimonies tag (purpose 'testimonies'). So they
-- follow the forum's rules: age (P6), mutes, reports, the moderation queue, Amen ("I prayed").
-- The testimonies tag is premoderated: every testimony from a member waits for a moderator's
-- approval before anyone else sees it (comments on it don't).
--
-- Private requests are not forum posts. They live in prayer_requests, which nobody reads
-- directly except their own author. Who else may read one (P5):
--   * pastors covering the member's branch (a pastor with no branch list covers every branch);
--   * Super Admins, only once a pastor has escalated it;
--   * the member's cell leader, only if the member ticked "share with my cell leader".
-- Administrators, finance officers and other leaders never see them. Staff read them only through
-- pastoral_prayer_requests(), which writes every view to the audit log.

-- 1. The two tags -----------------------------------------------------------------------------
alter table public.forum_tags add column purpose text check (purpose in ('prayer', 'testimonies'));
alter table public.forum_tags add column premoderated boolean not null default false;
create unique index forum_tags_purpose_key on public.forum_tags (organization_id, purpose) where purpose is not null;

update public.forum_tags t set purpose = 'prayer'
 where t.name = 'Prayer' and not t.is_campaign
   and not exists (select 1 from public.forum_tags x where x.organization_id = t.organization_id and x.purpose = 'prayer');
insert into public.forum_tags (organization_id, name, description, position, purpose)
select o.id, 'Prayer', 'Ask for prayer, or pray for others', 2, 'prayer' from public.organizations o
 where not exists (select 1 from public.forum_tags x where x.organization_id = o.id and x.purpose = 'prayer')
on conflict do nothing;
insert into public.forum_tags (organization_id, name, description, position, purpose, premoderated)
select o.id, 'Testimonies', 'What God has done; checked by the church before it appears', 5, 'testimonies', true
  from public.organizations o
 where not exists (select 1 from public.forum_tags x where x.organization_id = o.id and x.purpose = 'testimonies')
on conflict do nothing;

-- A new post under a premoderated tag waits, unless staff wrote it.
create or replace function private.forum_premoderate(p_tag_id uuid, p_status text) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when p_status = 'published'
     and exists (select 1 from public.forum_tags t where t.id = p_tag_id and t.premoderated
                   and private.staff_role_of(private.current_profile_id(), t.organization_id) is null)
    then 'pending' else p_status end
$$;

create or replace function public.create_forum_post(
  p_id uuid, p_tag_id uuid, p_body text, p_link_url text default null, p_image_ids uuid[] default '{}'
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.current_profile_id();
  tag record;
  start_status text;
  existing record;
begin
  select id, status into existing from public.forum_posts where id = p_id and author_profile_id = me;
  if found then return jsonb_build_object('id', existing.id, 'status', existing.status); end if;
  select id, organization_id into tag from public.forum_tags where id = p_tag_id and active;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  start_status := private.forum_premoderate(p_tag_id, private.forum_writer_status(tag.organization_id, p_tag_id));
  perform private.forum_campaign_gate(p_tag_id);
  if (select count(*) from public.forum_posts where author_profile_id = me and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;
  insert into public.forum_posts (id, organization_id, branch_id, author_profile_id, tag_id, body, link_url, image_ids, status)
  values (coalesce(p_id, gen_random_uuid()), tag.organization_id, private.current_member_branch(), me, p_tag_id,
          btrim(p_body), private.forum_link(p_link_url), private.forum_images(tag.organization_id, p_image_ids), start_status)
  returning id, status into existing;
  return jsonb_build_object('id', existing.id, 'status', existing.status);
end $$;

-- An edited testimony is checked again.
create or replace function public.edit_forum_post(
  p_id uuid, p_body text, p_link_url text default null, p_image_ids uuid[] default '{}', p_tag_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.current_profile_id();
  p record;
  new_tag uuid;
  start_status text;
begin
  select * into p from public.forum_posts where id = p_id and author_profile_id = me and status <> 'removed';
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  new_tag := coalesce(p_tag_id, p.tag_id);
  if not exists (select 1 from public.forum_tags t where t.id = new_tag and t.organization_id = p.organization_id and (t.active or t.id = p.tag_id)) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  start_status := private.forum_premoderate(new_tag, private.forum_writer_status(p.organization_id, new_tag));
  if new_tag <> p.tag_id then perform private.forum_campaign_gate(new_tag); end if;
  update public.forum_posts
     set body = btrim(p_body), link_url = private.forum_link(p_link_url), tag_id = new_tag,
         image_ids = private.forum_images(p.organization_id, p_image_ids),
         status = case when start_status = 'pending' then 'pending' else status end,
         edited_at = now()
   where id = p_id
  returning status into start_status;
  return jsonb_build_object('id', p_id, 'status', start_status);
end $$;

-- 2. Private requests -------------------------------------------------------------------------
create table public.prayer_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  member_id uuid references public.members(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 2000),
  share_with_leader boolean not null default false,
  status text not null default 'open' check (status in ('open', 'answered', 'closed')),
  answered_note text check (length(answered_note) <= 1000),
  escalated_at timestamptz,
  escalated_by_profile_id uuid references public.profiles(id) on delete set null,
  escalation_note text check (length(escalation_note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index prayer_requests_org_idx on public.prayer_requests (organization_id, status, created_at desc);
create index prayer_requests_profile_idx on public.prayer_requests (profile_id, created_at desc);

alter table public.prayer_requests enable row level security;
revoke all on public.prayer_requests from anon;
revoke insert, update, delete, truncate on public.prayer_requests from authenticated;
grant select on public.prayer_requests to authenticated;
grant all on public.prayer_requests to service_role;
-- Only the person who asked reads the table itself.
create policy prayer_requests_own on public.prayer_requests for select to authenticated
  using (profile_id = (select private.current_profile_id()));

-- Why the signed-in person may read a request (P5), or null. 'author', 'pastor', 'super_admin'
-- (escalated only) or 'cell_leader' (shared only).
create or replace function private.prayer_reader(r public.prayer_requests) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when r.profile_id = private.current_profile_id() then 'author'
    when exists (select 1 from public.user_roles ur
                  where ur.profile_id = private.current_profile_id() and ur.organization_id = r.organization_id
                    and ur.role = 'pastor')
     and (r.branch_id is null
          or not exists (select 1 from public.branch_access ba join public.branches b on b.id = ba.branch_id
                          where ba.profile_id = private.current_profile_id() and b.organization_id = r.organization_id)
          or exists (select 1 from public.branch_access ba
                      where ba.profile_id = private.current_profile_id() and ba.branch_id = r.branch_id))
      then 'pastor'
    when r.escalated_at is not null and private.has_role(r.organization_id, '{super_admin}') then 'super_admin'
    when r.share_with_leader and r.member_id is not null and exists (
           select 1 from public.group_memberships gm join public.groups g on g.id = gm.group_id
            where gm.member_id = r.member_id and gm.ended_at is null and g.category = 'cell'
              and g.organization_id = r.organization_id and private.leads_group(g.id))
      then 'cell_leader'
  end
$$;

-- Asks for prayer privately. p_id comes from the phone (P11). Returns the id.
create or replace function public.submit_prayer_request(p_id uuid, p_body text, p_share_with_leader boolean default false)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.current_profile_id();
  org uuid := private.my_org();
  req uuid;
begin
  if me is null then raise exception 'sign_in' using errcode = '42501'; end if;
  if org is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  select id into req from public.prayer_requests where id = p_id and profile_id = me;
  if found then return req; end if;
  if (select count(*) from public.prayer_requests where profile_id = me and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;
  insert into public.prayer_requests (id, organization_id, branch_id, member_id, profile_id, body, share_with_leader)
  values (coalesce(p_id, gen_random_uuid()), org, private.current_member_branch(), private.current_member_id(), me,
          btrim(p_body), coalesce(p_share_with_leader, false))
  returning id into req;
  return req;
end $$;

-- The asker marks it answered (with what happened, if they like), closes it, opens it again, or
-- changes whether their cell leader sees it.
create or replace function public.update_my_prayer_request(
  p_id uuid, p_status text default null, p_answered_note text default null, p_share_with_leader boolean default null
) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_status is not null and p_status not in ('open', 'answered', 'closed') then
    raise exception 'not_found' using errcode = '22023';
  end if;
  update public.prayer_requests
     set status = coalesce(p_status, status),
         answered_note = case when coalesce(p_status, status) = 'answered'
                              then coalesce(nullif(btrim(coalesce(p_answered_note, '')), ''), answered_note) end,
         share_with_leader = coalesce(p_share_with_leader, share_with_leader),
         updated_at = now()
   where id = p_id and profile_id = private.current_profile_id();
  return found;
end $$;

create or replace function public.delete_my_prayer_request(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.prayer_requests where id = p_id and profile_id = private.current_profile_id();
  return found;
end $$;

-- What a pastor, an escalated Super Admin or a sharing member's cell leader may read, newest
-- first, p_limit at a time (at most 50; pass the last one's created_at for the next page). Each
-- request returned is written to the audit log as 'prayer.view' (once an hour per reader).
create or replace function public.pastoral_prayer_requests(
  p_status text default 'open', p_before timestamptz default null, p_limit integer default 20,
  p_organization_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  org uuid := coalesce(p_organization_id, private.my_org());
  me uuid := private.current_profile_id();
  lim integer := greatest(1, least(coalesce(p_limit, 20), 50));
  rows jsonb := '[]'::jsonb;
  r record;
begin
  if me is null then raise exception 'sign_in' using errcode = '42501'; end if;
  if org is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  for r in
    select x.* from (
      select pr.*, private.prayer_reader(pr) as reason
        from public.prayer_requests pr
       where pr.organization_id = org and pr.profile_id <> me
         and (p_status is null or pr.status = p_status)
         and (p_before is null or pr.created_at < p_before)) x
     where x.reason is not null
     order by x.created_at desc
     limit lim
  loop
    if not exists (select 1 from public.audit_events a where a.actor_profile_id = me and a.action = 'prayer.view'
                    and a.resource_id = r.id and a.created_at > now() - interval '1 hour') then
      -- Written directly: log_event() takes entries from staff only, and cell leaders aren't staff.
      insert into public.audit_events (organization_id, actor_profile_id, action, resource_type, resource_id, metadata)
      values (org, me, 'prayer.view', 'prayer_request', r.id, jsonb_build_object('as', r.reason));
    end if;
    rows := rows || jsonb_build_array(jsonb_build_object(
      'id', r.id, 'body', r.body, 'status', r.status, 'answered_note', r.answered_note,
      'member_id', r.member_id, 'name', private.display_name(r.profile_id), 'branch_id', r.branch_id,
      'share_with_leader', r.share_with_leader, 'escalated', r.escalated_at is not null,
      'escalation_note', r.escalation_note, 'seen_as', r.reason,
      'created_at', r.created_at, 'updated_at', r.updated_at));
  end loop;
  return rows;
end $$;

-- A pastor who can read a request passes it to the Super Admins, with a note.
create or replace function public.escalate_prayer_request(p_id uuid, p_note text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  r public.prayer_requests;
begin
  select * into r from public.prayer_requests where id = p_id;
  if not found or private.prayer_reader(r) is distinct from 'pastor' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.prayer_requests
     set escalated_at = coalesce(escalated_at, now()), escalated_by_profile_id = private.current_profile_id(),
         escalation_note = nullif(left(btrim(coalesce(p_note, '')), 500), ''), updated_at = now()
   where id = p_id;
  perform public.log_event(r.organization_id, 'prayer.escalate', 'prayer_request', p_id, '{}');
  return true;
end $$;

-- 3. Rights -----------------------------------------------------------------------------------
revoke all on function private.forum_premoderate(uuid, text), private.prayer_reader(public.prayer_requests)
  from public, anon, authenticated;
revoke all on function public.create_forum_post(uuid, uuid, text, text, uuid[]), public.edit_forum_post(uuid, text, text, uuid[], uuid),
  public.submit_prayer_request(uuid, text, boolean), public.update_my_prayer_request(uuid, text, text, boolean),
  public.delete_my_prayer_request(uuid), public.pastoral_prayer_requests(text, timestamptz, integer, uuid),
  public.escalate_prayer_request(uuid, text) from public, anon;
grant execute on function public.create_forum_post(uuid, uuid, text, text, uuid[]), public.edit_forum_post(uuid, text, text, uuid[], uuid),
  public.submit_prayer_request(uuid, text, boolean), public.update_my_prayer_request(uuid, text, text, boolean),
  public.delete_my_prayer_request(uuid), public.pastoral_prayer_requests(text, timestamptz, integer, uuid),
  public.escalate_prayer_request(uuid, text) to authenticated, service_role;
