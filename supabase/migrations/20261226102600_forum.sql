-- The community forum and its moderation (roadmap 1.14, 1.15; P6).
--
-- Posts are seen by the whole church. Each one belongs to its author's branch, and that branch
-- decides who moderates it: Super Admins everywhere, pastors and administrators in the branches
-- they cover. Posts and comments are written only through the functions below, which check:
--   * that the writer belongs to the church and isn't muted;
--   * age (P6): staff post freely; anyone else needs a date of birth in My details first. Under 13
--     only read; 13 to 17 post and comment only under the Youth tag, and each one waits for a
--     moderator's approval before anyone else sees it;
--   * limits: 10 posts, 60 comments and 20 reports an hour each.
-- Every moderation action is written to the audit log. Refusals carry a short key as their
-- message (needs_birth_date, too_young, youth_only, muted, locked, not_found, rate_limited,
-- bad_link, bad_images, not_allowed), so the app can explain each one.

-- 1. Helpers ----------------------------------------------------------------------------------
create or replace function private.my_org() returns uuid
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select m.organization_id from public.members m where m.id = private.current_member_id()),
    (select ur.organization_id from public.user_roles ur where ur.profile_id = private.current_profile_id()
      order by ur.role limit 1))
$$;

create or replace function private.forum_moderates(org uuid, branch uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.staff(org, branch, '{super_admin,pastor,administrator}')
$$;

-- How a person is shown: preferred or first name and last name from their member record.
create or replace function private.display_name(p_profile_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select coalesce(nullif(btrim(m.preferred_name), ''), m.first_name) || ' ' || m.last_name
       from public.profiles p join public.members m on m.id = p.member_id where p.id = p_profile_id),
    (select nullif(btrim(p.full_name), '') from public.profiles p where p.id = p_profile_id),
    'Church member')
$$;

-- A staff role someone holds in a church (not 'member'), shown as a badge.
create or replace function private.staff_role_of(p_profile_id uuid, org uuid) returns text
language sql stable security definer set search_path = '' as $$
  select ur.role::text from public.user_roles ur
   where ur.profile_id = p_profile_id and ur.organization_id = org and ur.role <> 'member'
   order by ur.role limit 1
$$;

-- 2. Tables -----------------------------------------------------------------------------------
create table public.forum_tags (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 40 and name !~ '[<>]'),
  description text check (length(description) <= 300),
  youth boolean not null default false,  -- the tag 13 to 17 year olds may post under
  position integer not null default 0,
  active boolean not null default true,  -- turned off instead of deleted once used
  created_at timestamptz not null default now()
);
create unique index forum_tags_name_key on public.forum_tags (organization_id, lower(btrim(name)));

create table public.forum_posts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  author_profile_id uuid not null references public.profiles(id) on delete cascade,
  tag_id uuid not null references public.forum_tags(id) on delete restrict,
  body text not null check (length(btrim(body)) between 1 and 5000),
  link_url text check (length(link_url) <= 500 and link_url ~ '^https://[^\s<>"]{3,}$'),
  image_ids uuid[] not null default '{}' check (cardinality(image_ids) <= 4),
  status text not null default 'published' check (status in ('pending', 'published', 'removed')),
  removed_reason text check (length(removed_reason) <= 300),
  pinned_at timestamptz,
  locked_at timestamptz,
  amen_count integer not null default 0,
  like_count integer not null default 0,
  comment_count integer not null default 0,
  created_at timestamptz not null default now(),
  edited_at timestamptz
);
create index forum_posts_feed_idx on public.forum_posts (organization_id, created_at desc, id desc);
create index forum_posts_tag_idx on public.forum_posts (tag_id, created_at desc, id desc);
create index forum_posts_author_idx on public.forum_posts (author_profile_id, created_at desc);
create index forum_posts_pending_idx on public.forum_posts (organization_id) where status = 'pending';

create table public.forum_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.forum_posts(id) on delete cascade,
  parent_id uuid references public.forum_comments(id) on delete cascade,  -- one level of replies
  author_profile_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 2000),
  status text not null default 'published' check (status in ('pending', 'published', 'removed')),
  removed_reason text check (length(removed_reason) <= 300),
  created_at timestamptz not null default now(),
  edited_at timestamptz
);
create index forum_comments_post_idx on public.forum_comments (post_id, created_at);
create index forum_comments_author_idx on public.forum_comments (author_profile_id, created_at desc);
create index forum_comments_pending_idx on public.forum_comments (post_id) where status = 'pending';

create table public.forum_reactions (
  post_id uuid not null references public.forum_posts(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('amen', 'like')),
  created_at timestamptz not null default now(),
  primary key (post_id, profile_id, kind)
);
create index forum_reactions_profile_idx on public.forum_reactions (profile_id);

create table public.forum_reports (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.forum_posts(id) on delete cascade,
  comment_id uuid references public.forum_comments(id) on delete cascade,
  reporter_profile_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (reason in ('spam', 'offensive', 'false_teaching', 'privacy', 'other')),
  note text check (length(note) <= 500),
  status text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  resolved_by_profile_id uuid references public.profiles(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index forum_reports_once_key on public.forum_reports
  (reporter_profile_id, post_id, coalesce(comment_id, '00000000-0000-0000-0000-000000000000'));
create index forum_reports_open_idx on public.forum_reports (post_id) where status = 'open';

create table public.forum_mutes (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  muted_until timestamptz,  -- null: until unmuted
  reason text check (length(reason) <= 300),
  muted_by_profile_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (organization_id, profile_id)
);

-- 3. Who reads what ---------------------------------------------------------------------------
create or replace function private.forum_post_visible(org uuid, branch uuid, author uuid, status text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.in_org(org)
     and (status = 'published' or author = private.current_profile_id() or private.forum_moderates(org, branch))
$$;

alter table public.forum_tags enable row level security;
alter table public.forum_posts enable row level security;
alter table public.forum_comments enable row level security;
alter table public.forum_reactions enable row level security;
alter table public.forum_reports enable row level security;
alter table public.forum_mutes enable row level security;
revoke all on public.forum_tags, public.forum_posts, public.forum_comments, public.forum_reactions,
  public.forum_reports, public.forum_mutes from anon;
revoke insert, update, delete, truncate on public.forum_posts, public.forum_comments, public.forum_reactions,
  public.forum_reports, public.forum_mutes from authenticated;
grant select on public.forum_posts, public.forum_comments, public.forum_reactions,
  public.forum_reports, public.forum_mutes to authenticated;
grant select, insert, update, delete on public.forum_tags to authenticated;
grant all on public.forum_tags, public.forum_posts, public.forum_comments, public.forum_reactions,
  public.forum_reports, public.forum_mutes to service_role;

-- Tags: the church reads them; Super Admins, pastors and administrators keep the list.
create policy forum_tags_read on public.forum_tags for select to authenticated using (private.in_org(organization_id));
create policy forum_tags_insert on public.forum_tags for insert to authenticated
  with check (private.has_role(organization_id, '{super_admin,pastor,administrator}'));
create policy forum_tags_update on public.forum_tags for update to authenticated
  using (private.has_role(organization_id, '{super_admin,pastor,administrator}'))
  with check (private.has_role(organization_id, '{super_admin,pastor,administrator}'));
create policy forum_tags_delete on public.forum_tags for delete to authenticated
  using (private.has_role(organization_id, '{super_admin,pastor,administrator}'));

create policy forum_posts_read on public.forum_posts for select to authenticated
  using (private.forum_post_visible(organization_id, branch_id, author_profile_id, status));
create policy forum_comments_read on public.forum_comments for select to authenticated
  using (exists (
    select 1 from public.forum_posts p
     where p.id = forum_comments.post_id
       and private.forum_post_visible(p.organization_id, p.branch_id, p.author_profile_id, p.status)
       and (forum_comments.status = 'published'
            or forum_comments.author_profile_id = (select private.current_profile_id())
            or private.forum_moderates(p.organization_id, p.branch_id))));
create policy forum_reactions_read on public.forum_reactions for select to authenticated
  using (profile_id = (select private.current_profile_id()));
create policy forum_reports_read on public.forum_reports for select to authenticated
  using (reporter_profile_id = (select private.current_profile_id())
         or exists (select 1 from public.forum_posts p where p.id = forum_reports.post_id
                       and private.forum_moderates(p.organization_id, p.branch_id)));
create policy forum_mutes_read on public.forum_mutes for select to authenticated
  using (profile_id = (select private.current_profile_id())
         or private.has_role(organization_id, '{super_admin,pastor,administrator}'));

-- 4. Writing ----------------------------------------------------------------------------------
-- Whether the signed-in person may write under a tag; returns the status a new post or comment
-- starts with ('published', or 'pending' for 13 to 17 year olds).
create or replace function private.forum_writer_status(org uuid, p_tag_id uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := private.current_profile_id();
  dob date;
  years integer;
begin
  if me is null then raise exception 'sign_in' using errcode = '42501'; end if;
  if org is null or not private.in_org(org) then raise exception 'not_found' using errcode = 'P0002'; end if;
  if exists (select 1 from public.forum_mutes mu where mu.organization_id = org and mu.profile_id = me
              and (mu.muted_until is null or mu.muted_until > now())) then
    raise exception 'muted' using errcode = '42501';
  end if;
  if private.staff_role_of(me, org) is not null then return 'published'; end if;
  select m.date_of_birth into dob from public.members m where m.id = private.current_member_id();
  if dob is null then raise exception 'needs_birth_date' using errcode = '42501'; end if;
  years := extract(year from age(private.church_today(), dob));
  if years < 13 then raise exception 'too_young' using errcode = '42501'; end if;
  if years < 18 then
    if not exists (select 1 from public.forum_tags t where t.id = p_tag_id and t.youth) then
      raise exception 'youth_only' using errcode = '42501';
    end if;
    return 'pending';
  end if;
  return 'published';
end $$;

create or replace function private.forum_recount(p_post_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.forum_posts p set
    amen_count = (select count(*) from public.forum_reactions r where r.post_id = p.id and r.kind = 'amen'),
    like_count = (select count(*) from public.forum_reactions r where r.post_id = p.id and r.kind = 'like'),
    comment_count = (select count(*) from public.forum_comments c where c.post_id = p.id and c.status = 'published')
  where p.id = p_post_id
$$;

-- The images must be the writer's own finished post pictures in this church.
create or replace function private.forum_images(org uuid, p_ids uuid[]) returns uuid[]
language plpgsql stable security definer set search_path = '' as $$
declare
  ids uuid[] := coalesce((select array_agg(distinct x) from unnest(coalesce(p_ids, '{}')) x where x is not null), '{}');
begin
  if cardinality(ids) > 4 then raise exception 'bad_images' using errcode = '22023'; end if;
  if (select count(*) from public.uploads u
       where u.id = any(ids) and u.owner_profile_id = private.current_profile_id()
         and u.organization_id = org and u.purpose = 'post_image' and u.status = 'ready') <> cardinality(ids) then
    raise exception 'bad_images' using errcode = '22023';
  end if;
  -- Keep the order they were given in.
  return coalesce((select array_agg(x order by o) from (
    select x, min(o) as o from unnest(p_ids) with ordinality as t(x, o) where x = any(ids) group by x) s), '{}');
end $$;

create or replace function private.forum_link(p_link text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  l text := nullif(btrim(coalesce(p_link, '')), '');
begin
  if l is not null and (length(l) > 500 or l !~ '^https://[^\s<>"]{3,}$') then
    raise exception 'bad_link' using errcode = '22023';
  end if;
  return l;
end $$;

-- A new post. p_id comes from the phone, so sending it twice makes one post (P11).
-- Returns {id, status}.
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
  if (select count(*) from public.forum_posts where author_profile_id = me and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;
  insert into public.forum_posts (id, organization_id, branch_id, author_profile_id, tag_id, body, link_url, image_ids, status)
  values (coalesce(p_id, gen_random_uuid()), tag.organization_id, private.current_member_branch(), me, p_tag_id,
          btrim(p_body), private.forum_link(p_link_url), private.forum_images(tag.organization_id, p_image_ids), start_status)
  returning id, status into existing;
  return jsonb_build_object('id', existing.id, 'status', existing.status);
end $$;

-- The author's own edit. A 13 to 17 year old's edit waits for approval again. Returns {id, status}.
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
  update public.forum_posts
     set body = btrim(p_body), link_url = private.forum_link(p_link_url), tag_id = new_tag,
         image_ids = private.forum_images(p.organization_id, p_image_ids),
         status = case when start_status = 'pending' then 'pending' else status end,
         edited_at = now()
   where id = p_id
  returning status into start_status;
  return jsonb_build_object('id', p_id, 'status', start_status);
end $$;

-- The author deletes their own post, with its comments.
create or replace function public.delete_forum_post(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.forum_posts where id = p_id and author_profile_id = private.current_profile_id();
  return found;
end $$;

-- A comment, or a reply to one (a reply to a reply joins the same thread). p_id comes from the
-- phone. Returns {id, status}.
create or replace function public.add_forum_comment(p_id uuid, p_post_id uuid, p_body text, p_parent_id uuid default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.current_profile_id();
  p record;
  parent uuid;
  start_status text;
  existing record;
begin
  select id, status into existing from public.forum_comments where id = p_id and author_profile_id = me;
  if found then return jsonb_build_object('id', existing.id, 'status', existing.status); end if;
  select * into p from public.forum_posts where id = p_post_id and status = 'published';
  if not found or not private.in_org(p.organization_id) then raise exception 'not_found' using errcode = 'P0002'; end if;
  if p.locked_at is not null then raise exception 'locked' using errcode = '42501'; end if;
  start_status := private.forum_writer_status(p.organization_id, p.tag_id);
  if (select count(*) from public.forum_comments where author_profile_id = me and created_at > now() - interval '1 hour') >= 60 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;
  if p_parent_id is not null then
    select coalesce(c.parent_id, c.id) into parent from public.forum_comments c
     where c.id = p_parent_id and c.post_id = p_post_id and c.status = 'published';
    if parent is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  end if;
  insert into public.forum_comments (id, post_id, parent_id, author_profile_id, body, status)
  values (coalesce(p_id, gen_random_uuid()), p_post_id, parent, me, btrim(p_body), start_status)
  returning id, status into existing;
  perform private.forum_recount(p_post_id);
  return jsonb_build_object('id', existing.id, 'status', existing.status);
end $$;

create or replace function public.edit_forum_comment(p_id uuid, p_body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.current_profile_id();
  c record;
  start_status text;
begin
  select c2.*, p.organization_id, p.tag_id into c from public.forum_comments c2 join public.forum_posts p on p.id = c2.post_id
   where c2.id = p_id and c2.author_profile_id = me and c2.status <> 'removed';
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  start_status := private.forum_writer_status(c.organization_id, c.tag_id);
  update public.forum_comments
     set body = btrim(p_body), edited_at = now(),
         status = case when start_status = 'pending' then 'pending' else status end
   where id = p_id
  returning status into start_status;
  perform private.forum_recount(c.post_id);
  return jsonb_build_object('id', p_id, 'status', start_status);
end $$;

create or replace function public.delete_forum_comment(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  post uuid;
begin
  delete from public.forum_comments where id = p_id and author_profile_id = private.current_profile_id()
  returning post_id into post;
  if post is null then return false; end if;
  perform private.forum_recount(post);
  return true;
end $$;

-- Amen or Like, on or off. Anyone in the church may react except under 13s. Returns the counts.
create or replace function public.set_forum_reaction(p_post_id uuid, p_kind text, p_on boolean default true) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.current_profile_id();
  p record;
  dob date;
begin
  if me is null then raise exception 'sign_in' using errcode = '42501'; end if;
  if p_kind not in ('amen', 'like') then raise exception 'not_found' using errcode = '22023'; end if;
  select * into p from public.forum_posts where id = p_post_id and status = 'published';
  if not found or not private.in_org(p.organization_id) then raise exception 'not_found' using errcode = 'P0002'; end if;
  select m.date_of_birth into dob from public.members m where m.id = private.current_member_id();
  if private.staff_role_of(me, p.organization_id) is null and dob is not null
     and extract(year from age(private.church_today(), dob)) < 13 then
    raise exception 'too_young' using errcode = '42501';
  end if;
  if p_on then
    insert into public.forum_reactions (post_id, profile_id, kind) values (p_post_id, me, p_kind) on conflict do nothing;
  else
    delete from public.forum_reactions where post_id = p_post_id and profile_id = me and kind = p_kind;
  end if;
  perform private.forum_recount(p_post_id);
  return (select jsonb_build_object('amen_count', amen_count, 'like_count', like_count) from public.forum_posts where id = p_post_id);
end $$;

-- Reports a post, or one of its comments. Reporting the same thing again changes nothing.
create or replace function public.report_forum_content(
  p_post_id uuid, p_reason text, p_comment_id uuid default null, p_note text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.current_profile_id();
  author uuid;
  report_id uuid;
begin
  if me is null then raise exception 'sign_in' using errcode = '42501'; end if;
  if p_reason not in ('spam', 'offensive', 'false_teaching', 'privacy', 'other') then
    raise exception 'not_found' using errcode = '22023';
  end if;
  if p_comment_id is null then
    select p.author_profile_id into author from public.forum_posts p
     where p.id = p_post_id and p.status = 'published' and private.in_org(p.organization_id);
  else
    select c.author_profile_id into author from public.forum_comments c join public.forum_posts p on p.id = c.post_id
     where c.id = p_comment_id and c.post_id = p_post_id and c.status = 'published' and private.in_org(p.organization_id);
  end if;
  if author is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if author = me then raise exception 'not_allowed' using errcode = '42501'; end if;
  select id into report_id from public.forum_reports
   where reporter_profile_id = me and post_id = p_post_id and comment_id is not distinct from p_comment_id;
  if found then return report_id; end if;
  if (select count(*) from public.forum_reports where reporter_profile_id = me and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;
  insert into public.forum_reports (post_id, comment_id, reporter_profile_id, reason, note)
  values (p_post_id, p_comment_id, me, p_reason, nullif(btrim(coalesce(p_note, '')), ''))
  returning id into report_id;
  return report_id;
end $$;

-- 5. Moderating -------------------------------------------------------------------------------
-- approve, pin, unpin, lock, unlock, remove (with a reason the author sees) or restore a post.
create or replace function public.moderate_forum_post(p_post_id uuid, p_action text, p_reason text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  p record;
begin
  select * into p from public.forum_posts where id = p_post_id;
  if not found or not private.forum_moderates(p.organization_id, p.branch_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  case p_action
    when 'approve' then
      if p.status <> 'pending' then raise exception 'not_found' using errcode = 'P0002'; end if;
      update public.forum_posts set status = 'published' where id = p_post_id;
    when 'pin' then update public.forum_posts set pinned_at = coalesce(pinned_at, now()) where id = p_post_id;
    when 'unpin' then update public.forum_posts set pinned_at = null where id = p_post_id;
    when 'lock' then update public.forum_posts set locked_at = coalesce(locked_at, now()) where id = p_post_id;
    when 'unlock' then update public.forum_posts set locked_at = null where id = p_post_id;
    when 'remove' then
      update public.forum_posts set status = 'removed', pinned_at = null,
             removed_reason = nullif(left(btrim(coalesce(p_reason, '')), 300), '') where id = p_post_id;
      update public.forum_reports set status = 'actioned', resolved_by_profile_id = private.current_profile_id(), resolved_at = now()
       where post_id = p_post_id and status = 'open';
    when 'restore' then
      if p.status <> 'removed' then raise exception 'not_found' using errcode = 'P0002'; end if;
      update public.forum_posts set status = 'published', removed_reason = null where id = p_post_id;
    else raise exception 'not_found' using errcode = '22023';
  end case;
  perform public.log_event(p.organization_id, 'forum.post.' || p_action, 'forum_post', p_post_id,
    jsonb_strip_nulls(jsonb_build_object('author', p.author_profile_id, 'reason', nullif(btrim(coalesce(p_reason, '')), ''))));
  return (select status from public.forum_posts where id = p_post_id);
end $$;

-- approve, remove or restore a comment.
create or replace function public.moderate_forum_comment(p_comment_id uuid, p_action text, p_reason text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  c record;
begin
  select c2.*, p.organization_id, p.branch_id into c from public.forum_comments c2 join public.forum_posts p on p.id = c2.post_id
   where c2.id = p_comment_id;
  if not found or not private.forum_moderates(c.organization_id, c.branch_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  case p_action
    when 'approve' then
      if c.status <> 'pending' then raise exception 'not_found' using errcode = 'P0002'; end if;
      update public.forum_comments set status = 'published' where id = p_comment_id;
    when 'remove' then
      update public.forum_comments set status = 'removed', removed_reason = nullif(left(btrim(coalesce(p_reason, '')), 300), '')
       where id = p_comment_id;
      update public.forum_reports set status = 'actioned', resolved_by_profile_id = private.current_profile_id(), resolved_at = now()
       where comment_id = p_comment_id and status = 'open';
    when 'restore' then
      if c.status <> 'removed' then raise exception 'not_found' using errcode = 'P0002'; end if;
      update public.forum_comments set status = 'published', removed_reason = null where id = p_comment_id;
    else raise exception 'not_found' using errcode = '22023';
  end case;
  perform private.forum_recount(c.post_id);
  perform public.log_event(c.organization_id, 'forum.comment.' || p_action, 'forum_comment', p_comment_id,
    jsonb_strip_nulls(jsonb_build_object('post', c.post_id, 'author', c.author_profile_id, 'reason', nullif(btrim(coalesce(p_reason, '')), ''))));
  return (select status from public.forum_comments where id = p_comment_id);
end $$;

-- Closes a report without removing anything ('dismissed'), or notes that it was acted on.
create or replace function public.resolve_forum_report(p_report_id uuid, p_outcome text default 'dismissed') returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  r record;
begin
  if p_outcome not in ('dismissed', 'actioned') then raise exception 'not_found' using errcode = '22023'; end if;
  select fr.id, p.organization_id, p.branch_id into r from public.forum_reports fr join public.forum_posts p on p.id = fr.post_id
   where fr.id = p_report_id;
  if not found or not private.forum_moderates(r.organization_id, r.branch_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.forum_reports set status = p_outcome, resolved_by_profile_id = private.current_profile_id(), resolved_at = now()
   where id = p_report_id and status = 'open';
  if found then
    perform public.log_event(r.organization_id, 'forum.report.' || p_outcome, 'forum_report', p_report_id, '{}');
  end if;
  return found;
end $$;

-- Stops someone posting and commenting (they still read and react), until p_until or until
-- unmuted. Staff can't be muted, nor can you mute yourself.
create or replace function public.mute_forum_member(p_profile_id uuid, p_until timestamptz default null, p_reason text default null)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  org uuid := private.my_org();
  branch uuid;
begin
  select m.organization_id, m.branch_id into org, branch from public.profiles pr join public.members m on m.id = pr.member_id
   where pr.id = p_profile_id;
  if org is null or not private.forum_moderates(org, branch)
     or p_profile_id = private.current_profile_id() or private.staff_role_of(p_profile_id, org) is not null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_until is not null and p_until <= now() then raise exception 'not_found' using errcode = '22023'; end if;
  insert into public.forum_mutes (organization_id, profile_id, muted_until, reason, muted_by_profile_id)
  values (org, p_profile_id, p_until, nullif(left(btrim(coalesce(p_reason, '')), 300), ''), private.current_profile_id())
  on conflict (organization_id, profile_id) do update
    set muted_until = excluded.muted_until, reason = excluded.reason, muted_by_profile_id = excluded.muted_by_profile_id,
        created_at = now();
  perform public.log_event(org, 'forum.mute', 'profile', p_profile_id,
    jsonb_strip_nulls(jsonb_build_object('until', p_until, 'reason', nullif(btrim(coalesce(p_reason, '')), ''))));
  return true;
end $$;

create or replace function public.unmute_forum_member(p_profile_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  org uuid;
  branch uuid;
begin
  select m.organization_id, m.branch_id into org, branch from public.profiles pr join public.members m on m.id = pr.member_id
   where pr.id = p_profile_id;
  if org is null or not private.forum_moderates(org, branch) then raise exception 'not_allowed' using errcode = '42501'; end if;
  delete from public.forum_mutes where organization_id = org and profile_id = p_profile_id;
  if found then perform public.log_event(org, 'forum.unmute', 'profile', p_profile_id, '{}'); end if;
  return found;
end $$;

-- 6. Reading ----------------------------------------------------------------------------------
create or replace function private.forum_post_json(p public.forum_posts) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'tag_id', p.tag_id, 'tag', t.name, 'youth', t.youth,
    'author_profile_id', p.author_profile_id, 'author', private.display_name(p.author_profile_id),
    'author_role', private.staff_role_of(p.author_profile_id, p.organization_id),
    'mine', p.author_profile_id = private.current_profile_id(),
    'body', p.body, 'link_url', p.link_url,
    'images', coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'key', u.object_key) order by i.o)
                          from unnest(p.image_ids) with ordinality as i(id, o)
                          join public.uploads u on u.id = i.id and u.status = 'ready'), '[]'::jsonb),
    'status', p.status, 'removed_reason', p.removed_reason,
    'pinned', p.pinned_at is not null, 'locked', p.locked_at is not null,
    'amen_count', p.amen_count, 'like_count', p.like_count, 'comment_count', p.comment_count,
    'my_reactions', coalesce((select jsonb_agg(r.kind order by r.kind) from public.forum_reactions r
                               where r.post_id = p.id and r.profile_id = private.current_profile_id()), '[]'::jsonb),
    'created_at', p.created_at, 'edited_at', p.edited_at)
  from public.forum_tags t where t.id = p.tag_id
$$;

-- The feed, newest first, p_limit at a time (at most 50). Pass the last post's created_at and id
-- to get the next page. The first page also carries the pinned posts, which the rest leave out.
-- Everyone sees published posts, plus their own waiting or removed ones; moderators find waiting
-- posts in forum_queue. Returns {pinned, posts, next}; next is null on the last page.
create or replace function public.forum_feed(
  p_tag_id uuid default null, p_before timestamptz default null, p_before_id uuid default null,
  p_limit integer default 20, p_organization_id uuid default null
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  org uuid := coalesce(p_organization_id, private.my_org());
  lim integer := greatest(1, least(coalesce(p_limit, 20), 50));
  page jsonb;
  pins jsonb;
  nxt jsonb;
begin
  if org is null or not private.in_org(org) then raise exception 'not_found' using errcode = 'P0002'; end if;
  with visible as (
    select p as post, p.created_at, p.id from public.forum_posts p
     where p.organization_id = org
       and (p_tag_id is null or p.tag_id = p_tag_id)
       and p.pinned_at is null
       and (p.status = 'published' or p.author_profile_id = private.current_profile_id())
       and (p_before is null or (p.created_at, p.id) < (p_before, coalesce(p_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff')))
     order by p.created_at desc, p.id desc
     limit lim)
  select jsonb_agg(private.forum_post_json(v.post) order by v.created_at desc, v.id desc),
         (array_agg(jsonb_build_object('before', v.created_at, 'before_id', v.id) order by v.created_at asc, v.id asc))[1]
    into page, nxt
    from visible v;
  if p_before is null then
    select jsonb_agg(private.forum_post_json(p) order by p.pinned_at desc) into pins
      from public.forum_posts p
     where p.organization_id = org and p.pinned_at is not null and p.status = 'published'
       and (p_tag_id is null or p.tag_id = p_tag_id);
  end if;
  return jsonb_build_object(
    'pinned', coalesce(pins, '[]'::jsonb),
    'posts', coalesce(page, '[]'::jsonb),
    'next', case when jsonb_array_length(coalesce(page, '[]'::jsonb)) = lim then nxt end);
end $$;

-- One post and its comments (oldest first; replies carry parent_id). Null when it can't be seen.
create or replace function public.forum_post(p_post_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  p public.forum_posts;
  mod boolean;
begin
  select * into p from public.forum_posts where id = p_post_id;
  if not found or not private.forum_post_visible(p.organization_id, p.branch_id, p.author_profile_id, p.status) then
    return null;
  end if;
  mod := private.forum_moderates(p.organization_id, p.branch_id);
  return private.forum_post_json(p) || jsonb_build_object(
    'can_moderate', mod,
    'comments', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', c.id, 'parent_id', c.parent_id, 'author_profile_id', c.author_profile_id,
               'author', private.display_name(c.author_profile_id),
               'author_role', private.staff_role_of(c.author_profile_id, p.organization_id),
               'mine', c.author_profile_id = private.current_profile_id(),
               'body', case when c.status = 'removed' and not mod and c.author_profile_id <> private.current_profile_id() then null else c.body end,
               'status', c.status, 'removed_reason', c.removed_reason,
               'created_at', c.created_at, 'edited_at', c.edited_at) order by c.created_at, c.id)
        from public.forum_comments c
       where c.post_id = p.id
         and (c.status = 'published' or c.author_profile_id = private.current_profile_id() or mod)), '[]'::jsonb));
end $$;

-- What moderators need to look at, in the branches they cover: waiting posts and comments, open
-- reports (one entry per post or comment, with how many people reported it and why), and who is
-- muted. Returns {pending_posts, pending_comments, reports, mutes}.
create or replace function public.forum_queue(p_organization_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  org uuid := coalesce(p_organization_id, private.my_org());
begin
  if org is null or not private.has_role(org, '{super_admin,pastor,administrator}') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'pending_posts', coalesce((
      select jsonb_agg(private.forum_post_json(p) order by p.created_at)
        from public.forum_posts p
       where p.organization_id = org and p.status = 'pending' and private.forum_moderates(org, p.branch_id)), '[]'::jsonb),
    'pending_comments', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'post_id', c.post_id, 'author_profile_id', c.author_profile_id,
                                          'author', private.display_name(c.author_profile_id), 'body', c.body,
                                          'created_at', c.created_at) order by c.created_at)
        from public.forum_comments c join public.forum_posts p on p.id = c.post_id
       where p.organization_id = org and c.status = 'pending' and private.forum_moderates(org, p.branch_id)), '[]'::jsonb),
    'reports', coalesce((
      select jsonb_agg(x order by x ->> 'first_reported_at')
        from (select jsonb_build_object(
                       'post_id', r.post_id, 'comment_id', r.comment_id,
                       'report_ids', jsonb_agg(r.id order by r.created_at),
                       'count', count(*), 'reasons', jsonb_agg(distinct r.reason),
                       'notes', coalesce(jsonb_agg(r.note order by r.created_at) filter (where r.note is not null), '[]'::jsonb),
                       'first_reported_at', min(r.created_at),
                       'author_profile_id', coalesce(c.author_profile_id, p.author_profile_id),
                       'author', private.display_name(coalesce(c.author_profile_id, p.author_profile_id)),
                       'body', coalesce(c.body, p.body), 'status', coalesce(c.status, p.status)) as x
                from public.forum_reports r
                join public.forum_posts p on p.id = r.post_id
                left join public.forum_comments c on c.id = r.comment_id
               where p.organization_id = org and r.status = 'open' and private.forum_moderates(org, p.branch_id)
               group by r.post_id, r.comment_id, c.author_profile_id, p.author_profile_id, c.body, p.body, c.status, p.status) s), '[]'::jsonb),
    'mutes', coalesce((
      select jsonb_agg(jsonb_build_object('profile_id', mu.profile_id, 'name', private.display_name(mu.profile_id),
                                          'until', mu.muted_until, 'reason', mu.reason, 'since', mu.created_at) order by mu.created_at desc)
        from public.forum_mutes mu
       where mu.organization_id = org and (mu.muted_until is null or mu.muted_until > now())), '[]'::jsonb));
end $$;

-- 7. Rights -----------------------------------------------------------------------------------
revoke all on function private.my_org(), private.forum_moderates(uuid, uuid), private.display_name(uuid),
  private.staff_role_of(uuid, uuid), private.forum_post_visible(uuid, uuid, uuid, text),
  private.forum_writer_status(uuid, uuid), private.forum_recount(uuid), private.forum_images(uuid, uuid[]),
  private.forum_link(text), private.forum_post_json(public.forum_posts) from public, anon;
grant execute on function private.my_org(), private.forum_moderates(uuid, uuid), private.display_name(uuid),
  private.staff_role_of(uuid, uuid), private.forum_post_visible(uuid, uuid, uuid, text) to authenticated, service_role;

revoke all on function
  public.create_forum_post(uuid, uuid, text, text, uuid[]), public.edit_forum_post(uuid, text, text, uuid[], uuid),
  public.delete_forum_post(uuid), public.add_forum_comment(uuid, uuid, text, uuid), public.edit_forum_comment(uuid, text),
  public.delete_forum_comment(uuid), public.set_forum_reaction(uuid, text, boolean),
  public.report_forum_content(uuid, text, uuid, text), public.moderate_forum_post(uuid, text, text),
  public.moderate_forum_comment(uuid, text, text), public.resolve_forum_report(uuid, text),
  public.mute_forum_member(uuid, timestamptz, text), public.unmute_forum_member(uuid),
  public.forum_feed(uuid, timestamptz, uuid, integer, uuid), public.forum_post(uuid), public.forum_queue(uuid)
  from public, anon;
grant execute on function
  public.create_forum_post(uuid, uuid, text, text, uuid[]), public.edit_forum_post(uuid, text, text, uuid[], uuid),
  public.delete_forum_post(uuid), public.add_forum_comment(uuid, uuid, text, uuid), public.edit_forum_comment(uuid, text),
  public.delete_forum_comment(uuid), public.set_forum_reaction(uuid, text, boolean),
  public.report_forum_content(uuid, text, uuid, text), public.moderate_forum_post(uuid, text, text),
  public.moderate_forum_comment(uuid, text, text), public.resolve_forum_report(uuid, text),
  public.mute_forum_member(uuid, timestamptz, text), public.unmute_forum_member(uuid),
  public.forum_feed(uuid, timestamptz, uuid, integer, uuid), public.forum_post(uuid), public.forum_queue(uuid)
  to authenticated, service_role;

-- A starting set of tags for each church; staff can rename, add or turn them off.
insert into public.forum_tags (organization_id, name, description, youth, position)
select o.id, t.name, t.description, t.youth, t.position
  from public.organizations o
  cross join (values
    ('General', 'Anything for the whole church', false, 1),
    ('Prayer', 'Ask for prayer, or pray for others', false, 2),
    ('Word', 'Thoughts on the Bible and the messages', false, 3),
    ('Youth', 'For young people; posts by under 18s are checked first', true, 4)
  ) as t(name, description, youth, position)
on conflict do nothing;
