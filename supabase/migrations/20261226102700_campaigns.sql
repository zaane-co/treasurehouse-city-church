-- Campaigns (roadmap 1.16): a church-wide season of posts, such as 21 days of prayer.
--
-- Each campaign has a title, a description, a banner picture, start and end dates (Lagos days)
-- and its own forum tag, made with it. Posting mode 'open' lets anyone who may post use the tag;
-- 'leaders' lets only staff and group leaders start posts (everyone may still comment). Posts go
-- under the tag only while the campaign is on. current_campaigns() gives what the forum pins on
-- top, with "day X of N". The night after the last day, housekeeping archives the campaign and
-- turns its tag off; past_campaigns() searches the archive, and its posts stay readable.
-- Super Admins, pastors and administrators run campaigns; each change is in the audit log.

alter table public.forum_tags add column is_campaign boolean not null default false;

create table public.forum_campaigns (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  tag_id uuid not null unique references public.forum_tags(id) on delete restrict,
  title text not null check (length(btrim(title)) between 1 and 120 and title !~ '[<>]'),
  description text check (length(description) <= 2000),
  banner_upload_id uuid references public.uploads(id) on delete set null,
  starts_on date not null,
  ends_on date not null,
  posting_mode text not null default 'open' check (posting_mode in ('open', 'leaders')),
  archived_at timestamptz,
  created_by_profile_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on >= starts_on and ends_on - starts_on <= 365)
);
create index forum_campaigns_org_idx on public.forum_campaigns (organization_id, starts_on desc);

alter table public.forum_campaigns enable row level security;
revoke all on public.forum_campaigns from anon;
revoke insert, update, delete, truncate on public.forum_campaigns from authenticated;
grant select on public.forum_campaigns to authenticated;
grant all on public.forum_campaigns to service_role;
create policy forum_campaigns_read on public.forum_campaigns for select to authenticated
  using (private.in_org(organization_id));

-- Leads an active group (a cell, department, ministry or team).
create or replace function private.leads_any_group() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.current_member_id() is not null and (
    exists (select 1 from public.groups g where g.leader_member_id = private.current_member_id())
    or exists (select 1 from public.group_memberships gm
                where gm.member_id = private.current_member_id() and gm.membership_role = 'leader' and gm.ended_at is null))
$$;

-- Whether a new post may go under this tag now: a campaign's tag only while it is on, and in
-- 'leaders' mode only from staff and group leaders.
create or replace function private.forum_campaign_gate(p_tag_id uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  c record;
  today date := private.church_today();
begin
  select * into c from public.forum_campaigns where tag_id = p_tag_id;
  if not found then return; end if;
  if c.archived_at is not null or today < c.starts_on or today > c.ends_on then
    raise exception 'campaign_closed' using errcode = '42501';
  end if;
  if c.posting_mode = 'leaders' and private.staff_role_of(private.current_profile_id(), c.organization_id) is null
     and not private.leads_any_group() then
    raise exception 'leaders_only' using errcode = '42501';
  end if;
end $$;

create or replace function private.campaign_json(c public.forum_campaigns) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id, 'title', c.title, 'description', c.description, 'tag_id', c.tag_id,
    'banner', (select jsonb_build_object('id', u.id, 'key', u.object_key) from public.uploads u
                where u.id = c.banner_upload_id and u.status = 'ready' and u.visibility = 'public'),
    'starts_on', c.starts_on, 'ends_on', c.ends_on, 'posting_mode', c.posting_mode,
    'day', greatest(0, least(private.church_today(), c.ends_on) - c.starts_on + 1),
    'days', c.ends_on - c.starts_on + 1,
    'state', case when c.archived_at is not null or private.church_today() > c.ends_on then 'past'
                  when private.church_today() < c.starts_on then 'upcoming' else 'current' end,
    'posts', (select count(*) from public.forum_posts p where p.tag_id = c.tag_id and p.status = 'published'),
    'archived_at', c.archived_at)
$$;

-- Adds a campaign (p_id null) or changes one. Returns its id. A campaign that has ended can be
-- brought back by moving its end date on.
create or replace function public.save_campaign(
  p_id uuid, p_title text, p_starts_on date, p_ends_on date, p_posting_mode text default 'open',
  p_description text default null, p_banner_upload_id uuid default null, p_organization_id uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  org uuid := coalesce(p_organization_id, private.my_org());
  prev public.forum_campaigns;
  v_title text := btrim(coalesce(p_title, ''));
  tag_name text;
  new_tag uuid;
  n integer := 1;
  camp uuid;
begin
  if p_id is not null then
    select * into prev from public.forum_campaigns where id = p_id;
    if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
    org := prev.organization_id;
  end if;
  if org is null or not private.has_role(org, '{super_admin,pastor,administrator}') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_posting_mode not in ('open', 'leaders') or p_starts_on is null or p_ends_on is null
     or p_ends_on < p_starts_on or p_ends_on - p_starts_on > 365 then
    raise exception 'bad_dates' using errcode = '22023';
  end if;
  if p_ends_on < private.church_today() and (prev.id is null or prev.ends_on <> p_ends_on) then
    raise exception 'bad_dates' using errcode = '22023';
  end if;
  if p_banner_upload_id is not null and not exists (
    select 1 from public.uploads u where u.id = p_banner_upload_id and u.organization_id = org
       and u.purpose in ('event_image', 'post_image') and u.visibility = 'public' and u.status = 'ready') then
    raise exception 'bad_images' using errcode = '22023';
  end if;

  -- The tag is named after the campaign; a clash with another tag gets a number.
  tag_name := left(v_title, 40);
  while exists (select 1 from public.forum_tags t where t.organization_id = org and lower(btrim(t.name)) = lower(tag_name)
                  and (prev.id is null or t.id <> prev.tag_id)) loop
    n := n + 1;
    tag_name := left(v_title, 36) || ' ' || n;
  end loop;

  if prev.id is null then
    insert into public.forum_tags (organization_id, name, description, is_campaign, position, active)
    values (org, tag_name, left(nullif(btrim(coalesce(p_description, '')), ''), 300), true, 0, true)
    returning id into new_tag;
    insert into public.forum_campaigns (organization_id, tag_id, title, description, banner_upload_id, starts_on, ends_on,
                                        posting_mode, created_by_profile_id)
    values (org, new_tag, v_title, nullif(btrim(coalesce(p_description, '')), ''), p_banner_upload_id, p_starts_on, p_ends_on,
            p_posting_mode, private.current_profile_id())
    returning id into camp;
    perform public.log_event(org, 'campaign.create', 'forum_campaign', camp,
      jsonb_build_object('title', v_title, 'starts_on', p_starts_on, 'ends_on', p_ends_on, 'posting_mode', p_posting_mode));
  else
    update public.forum_campaigns
       set title = v_title, description = nullif(btrim(coalesce(p_description, '')), ''),
           banner_upload_id = p_banner_upload_id, starts_on = p_starts_on, ends_on = p_ends_on, posting_mode = p_posting_mode,
           archived_at = case when p_ends_on >= private.church_today() then null else archived_at end,
           updated_at = now()
     where id = prev.id;
    update public.forum_tags
       set name = tag_name, description = left(nullif(btrim(coalesce(p_description, '')), ''), 300),
           active = (p_ends_on >= private.church_today())
     where id = prev.tag_id;
    camp := prev.id;
    perform public.log_event(org, 'campaign.update', 'forum_campaign', camp,
      jsonb_build_object('title', v_title, 'starts_on', p_starts_on, 'ends_on', p_ends_on, 'posting_mode', p_posting_mode));
  end if;
  return camp;
end $$;

-- Removes a campaign that has no posts yet, with its tag. One with posts is ended instead.
create or replace function public.delete_campaign(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  c public.forum_campaigns;
begin
  select * into c from public.forum_campaigns where id = p_id;
  if not found or not private.has_role(c.organization_id, '{super_admin,pastor,administrator}') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if exists (select 1 from public.forum_posts where tag_id = c.tag_id) then
    raise exception 'has_posts' using errcode = '42501';
  end if;
  delete from public.forum_campaigns where id = p_id;
  delete from public.forum_tags where id = c.tag_id;
  perform public.log_event(c.organization_id, 'campaign.delete', 'forum_campaign', p_id, jsonb_build_object('title', c.title));
  return true;
end $$;

-- What the forum pins on top: campaigns on today, soonest to end first, and the ones starting in
-- the next 7 days (state 'upcoming').
create or replace function public.current_campaigns(p_organization_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  org uuid := coalesce(p_organization_id, private.my_org());
  today date := private.church_today();
begin
  if org is null or not private.in_org(org) then raise exception 'not_found' using errcode = 'P0002'; end if;
  return coalesce((
    select jsonb_agg(private.campaign_json(c) order by (c.starts_on > today), c.ends_on, c.starts_on)
      from public.forum_campaigns c
     where c.organization_id = org and c.archived_at is null
       and c.ends_on >= today and c.starts_on <= today + 7), '[]'::jsonb);
end $$;

-- The Past Campaigns archive, newest first, p_limit at a time (at most 50). p_query searches the
-- title and description; pass the last one's ends_on and id for the next page.
create or replace function public.past_campaigns(
  p_query text default null, p_before date default null, p_before_id uuid default null,
  p_limit integer default 20, p_organization_id uuid default null
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  org uuid := coalesce(p_organization_id, private.my_org());
  today date := private.church_today();
  q text := nullif(btrim(coalesce(p_query, '')), '');
  lim integer := greatest(1, least(coalesce(p_limit, 20), 50));
begin
  if org is null or not private.in_org(org) then raise exception 'not_found' using errcode = 'P0002'; end if;
  return coalesce((
    select jsonb_agg(private.campaign_json(x.camp) order by x.ends_on desc, x.id desc)
      from (select c as camp, c.ends_on, c.id from public.forum_campaigns c
             where c.organization_id = org and (c.archived_at is not null or c.ends_on < today)
               and (q is null or c.title ilike '%' || replace(replace(q, '%', '\%'), '_', '\_') || '%'
                    or c.description ilike '%' || replace(replace(q, '%', '\%'), '_', '\_') || '%')
               and (p_before is null or (c.ends_on, c.id) < (p_before, coalesce(p_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff')))
             order by c.ends_on desc, c.id desc
             limit lim) x), '[]'::jsonb);
end $$;

-- Archives every campaign whose last day is over, and turns its tag off. Run by housekeeping.
create or replace function private.archive_campaigns(p_today date default private.church_today()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  done integer;
begin
  with ended as (
    update public.forum_campaigns set archived_at = now(), updated_at = now()
     where archived_at is null and ends_on < p_today
    returning tag_id)
  update public.forum_tags t set active = false from ended where t.id = ended.tag_id;
  get diagnostics done = row_count;
  return done;
end $$;

-- Posting under a campaign's tag follows the campaign's rules.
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
  start_status := private.forum_writer_status(tag.organization_id, p_tag_id);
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
  start_status := private.forum_writer_status(p.organization_id, new_tag);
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

-- Housekeeping now also archives campaigns (otherwise as in 20261226102400).
create or replace function public.run_housekeeping() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  codes integer;
  checks integer;
  old_jobs integer;
  dead integer;
  stale integer;
  rolled integer;
  old_events integer;
  old_notes integer;
  old_pushes integer;
  campaigns integer;
begin
  perform private.require_server();
  delete from public.step_up_codes where expires_at < now() - interval '1 day';
  get diagnostics codes = row_count;
  delete from public.step_ups where expires_at < now() - interval '1 day';
  get diagnostics checks = row_count;
  delete from public.jobs where status in ('done', 'cancelled') and finished_at < now() - interval '30 days';
  get diagnostics old_jobs = row_count;
  delete from public.push_subscriptions
   where failures >= 10 or coalesce(last_used_at, created_at) < now() - interval '180 days';
  get diagnostics dead = row_count;
  delete from public.uploads where status = 'pending' and created_at < now() - interval '1 day';
  get diagnostics stale = row_count;
  -- Add up the days first, so no event is removed before it is counted.
  rolled := private.rollup_analytics();
  delete from public.analytics_events where occurred_at < now() - interval '13 months' and event <> 'app.installed';
  get diagnostics old_events = row_count;
  delete from public.notifications
   where created_at < now() - interval '180 days' or (is_read and created_at < now() - interval '90 days');
  get diagnostics old_notes = row_count;
  delete from public.push_deliveries where updated_at < now() - interval '30 days';
  get diagnostics old_pushes = row_count;
  campaigns := private.archive_campaigns();
  return jsonb_build_object('step_up_codes', codes, 'step_ups', checks, 'jobs', old_jobs,
                            'push_subscriptions', dead, 'stale_uploads', stale, 'daily_totals', rolled,
                            'analytics_events', old_events, 'notifications', old_notes, 'push_deliveries', old_pushes,
                            'campaigns_archived', campaigns);
end $$;

revoke all on function private.leads_any_group(), private.forum_campaign_gate(uuid),
  private.campaign_json(public.forum_campaigns), private.archive_campaigns(date) from public, anon, authenticated;
grant execute on function private.archive_campaigns(date) to service_role;
revoke all on function public.save_campaign(uuid, text, date, date, text, text, uuid, uuid), public.delete_campaign(uuid),
  public.current_campaigns(uuid), public.past_campaigns(text, date, uuid, integer, uuid),
  public.create_forum_post(uuid, uuid, text, text, uuid[]), public.edit_forum_post(uuid, text, text, uuid[], uuid)
  from public, anon;
grant execute on function public.save_campaign(uuid, text, date, date, text, text, uuid, uuid), public.delete_campaign(uuid),
  public.current_campaigns(uuid), public.past_campaigns(text, date, uuid, integer, uuid),
  public.create_forum_post(uuid, uuid, text, text, uuid[]), public.edit_forum_post(uuid, text, text, uuid[], uuid)
  to authenticated, service_role;
