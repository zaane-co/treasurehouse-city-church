-- Notifications (roadmap 0.17, D4, P22-P24).
--
-- Three pieces:
--   push_subscriptions        one row per browser or phone that allowed notifications
--   notification_preferences  per person: Devotional, Live Service, Announcements, Department/Cell
--   broadcasts                a message to the whole church, one branch or one group
--
-- Who may send to whom is a database rule (broadcasts_insert):
--   whole church  Super Admins, and Pastors or Administrators not limited to some branches
--   one branch    Pastors and Administrators who cover that branch (and Super Admins)
--   one group     staff over that group's branch, or that group's own leader (Department/Cell
--                 messages only). A cell leader can't reach the whole church.
--
-- Sending is a job (0.16): saving a broadcast queues 'broadcast.send' for its send time. The
-- worker asks prepare_broadcast() for the recipients (people who turned that category off are
-- left out, for push and the inbox), writes each person an in-app copy in `notifications` (the
-- backup when push is off), sends Web Push to each of their devices and reports each result.
-- A device the push service says is gone (404/410) is removed. Running the job twice sends
-- nothing twice: copies are unique per person and each device is sent to once.

-- 1. Preferences --------------------------------------------------------------------------------
create table public.notification_preferences (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  category text not null check (category in ('devotional', 'live_service', 'announcements', 'groups')),
  enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (profile_id, category)
);
alter table public.notification_preferences enable row level security;
create policy notification_preferences_read on public.notification_preferences for select to authenticated
  using (profile_id = (select private.current_profile_id()));
revoke insert, update, delete on public.notification_preferences from anon, authenticated;
grant select on public.notification_preferences to authenticated;
grant all on public.notification_preferences to service_role;

create or replace function public.set_notification_preference(p_category text, p_enabled boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.current_profile_id();
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  insert into public.notification_preferences (profile_id, category, enabled)
  values (me, p_category, coalesce(p_enabled, true))
  on conflict (profile_id, category) do update set enabled = excluded.enabled, updated_at = now();
end $$;

-- 2. Devices ------------------------------------------------------------------------------------
-- Only the big push services are accepted: the worker posts to this address, so it must never be
-- somewhere a member chose (an internal address, someone else's server).
create or replace function private.is_push_endpoint(url text) returns boolean
language sql immutable set search_path = '' as $$
  select url ~ '^https://(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|push\.services\.mozilla\.com|[a-z0-9-]+(\.[a-z0-9-]+)*\.push\.apple\.com|[a-z0-9-]+(\.[a-z0-9-]+)*\.notify\.windows\.com)/'
     and length(url) <= 1000
$$;

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique check (private.is_push_endpoint(endpoint)),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{86,88}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{21,24}$'),
  user_agent text check (length(user_agent) <= 300),
  failures integer not null default 0,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
create policy push_subscriptions_read on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
create policy push_subscriptions_delete on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));
revoke insert, update on public.push_subscriptions from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;
grant all on public.push_subscriptions to service_role;

-- Saves this browser's subscription for the signed-in person. A browser that someone else used
-- before moves to the new person. At most 10 devices each: the oldest go first.
create or replace function public.save_push_subscription(
  p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  sub_id uuid;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if not private.is_push_endpoint(p_endpoint) then
    raise exception 'not a push service address' using errcode = '22023';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (me, p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict (endpoint) do update
    set user_id = me, p256dh = excluded.p256dh, auth = excluded.auth,
        user_agent = excluded.user_agent, failures = 0
  returning id into sub_id;
  delete from public.push_subscriptions
   where user_id = me and id in (
     select id from public.push_subscriptions where user_id = me
      order by coalesce(last_used_at, created_at) desc offset 10);
  return sub_id;
end $$;

-- The VAPID public key the browser needs to subscribe. Public by design; kept in Vault next to
-- the other job settings by scripts/jobs.mjs vapid.
create or replace function public.push_public_key() returns text
language sql stable security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'vapid_public_key'
$$;

-- 3. Broadcasts ---------------------------------------------------------------------------------
create table public.broadcasts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  audience text not null check (audience in ('church', 'branch', 'group')),
  branch_id uuid references public.branches(id) on delete cascade,
  group_id uuid references public.groups(id) on delete cascade,
  category text not null check (category in ('devotional', 'live_service', 'announcements', 'groups')),
  title text not null check (length(btrim(title)) between 1 and 80),
  body text not null check (length(btrim(body)) between 1 and 300),
  -- Where tapping the notification goes: only somewhere in the member app.
  url text check (url ~ '^/app(/[A-Za-z0-9_/-]*)?(\?[A-Za-z0-9_=&%-]*)?$'),
  announcement_id uuid references public.announcements(id) on delete set null,
  send_at timestamptz not null default now(),
  status text not null default 'scheduled' check (status in ('scheduled', 'sending', 'sent', 'cancelled')),
  created_by_profile_id uuid not null references public.profiles(id),
  recipients integer,
  pushed integer,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  check ((audience = 'church' and branch_id is null and group_id is null)
      or (audience = 'branch' and branch_id is not null and group_id is null)
      or (audience = 'group' and group_id is not null))
);
create index broadcasts_org_idx on public.broadcasts (organization_id, created_at desc);

-- Staff whose role reaches every branch of the church.
create or replace function private.covers_all_branches(org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.org_role(org) = 'super_admin'
      or (private.has_role(org, '{pastor,administrator}') and not exists (
            select 1 from public.branch_access ba join public.branches b on b.id = ba.branch_id
             where ba.profile_id = private.current_profile_id() and b.organization_id = org))
$$;

create or replace function private.may_broadcast(
  org uuid, aud text, branch uuid, grp uuid, cat text
) returns boolean
language sql stable security definer set search_path = '' as $$
  select case aud
    when 'church' then private.covers_all_branches(org)
    when 'branch' then private.branch_org(branch) = org
                       and private.staff(org, branch, '{super_admin,pastor,administrator}')
    when 'group' then exists (select 1 from public.groups g where g.id = grp and g.organization_id = org and g.is_active)
                      and (private.group_staff(grp, '{super_admin,pastor,administrator}')
                           or (cat = 'groups' and private.leads_group(grp)))
    else false
  end
$$;

alter table public.broadcasts enable row level security;
create policy broadcasts_read on public.broadcasts for select to authenticated
  using (created_by_profile_id = (select private.current_profile_id())
      or private.has_role(organization_id, '{super_admin,pastor,administrator}'));
create policy broadcasts_insert on public.broadcasts for insert to authenticated
  with check (created_by_profile_id = (select private.current_profile_id())
      and status = 'scheduled' and recipients is null and pushed is null and sent_at is null
      and send_at < now() + interval '60 days'
      and private.may_broadcast(organization_id, audience, branch_id, group_id, category));
revoke update, delete on public.broadcasts from anon, authenticated;
grant select, insert on public.broadcasts to authenticated;
grant all on public.broadcasts to service_role;

-- Saving a broadcast queues its sending, logs it and holds each sender to 10 an hour.
create or replace function private.broadcast_saved() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.role()) is distinct from 'service_role' and (
      select count(*) from public.broadcasts
       where created_by_profile_id = new.created_by_profile_id and created_at > now() - interval '1 hour') > 10 then
    raise exception 'too many messages this hour' using errcode = '53400';
  end if;
  insert into public.jobs (organization_id, kind, payload, run_at, dedupe_key)
  values (new.organization_id, 'broadcast.send', jsonb_build_object('broadcast_id', new.id), new.send_at,
          'broadcast:' || new.id);
  insert into public.audit_events (organization_id, actor_profile_id, action, resource_type, resource_id, metadata)
  values (new.organization_id, new.created_by_profile_id, 'broadcast.create', 'broadcast', new.id,
          jsonb_build_object('audience', new.audience, 'branch_id', new.branch_id, 'group_id', new.group_id,
                             'category', new.category, 'send_at', new.send_at));
  return new;
end $$;
create trigger broadcasts_saved after insert on public.broadcasts
  for each row execute function private.broadcast_saved();

-- Cancels a broadcast that hasn't gone out yet: its sender, or the church's people roles.
create or replace function public.cancel_broadcast(p_broadcast_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  b public.broadcasts;
begin
  select * into b from public.broadcasts where id = p_broadcast_id for update;
  if not found or not (b.created_by_profile_id = private.current_profile_id()
                       or private.has_role(b.organization_id, '{super_admin,pastor,administrator}')) then
    raise exception 'you cannot cancel this message' using errcode = '42501';
  end if;
  if b.status <> 'scheduled' then return false; end if;
  update public.broadcasts set status = 'cancelled' where id = b.id;
  update public.jobs set status = 'cancelled', finished_at = now()
   where dedupe_key = 'broadcast:' || b.id and status = 'queued';
  return true;
end $$;

-- 4. Sending (the worker, as the server) ----------------------------------------------------------
alter table public.notifications add column broadcast_id uuid references public.broadcasts(id) on delete cascade;
create unique index notifications_broadcast_profile_key on public.notifications (broadcast_id, profile_id)
  where broadcast_id is not null;

create table public.push_deliveries (
  broadcast_id uuid not null references public.broadcasts(id) on delete cascade,
  subscription_id uuid not null references public.push_subscriptions(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  status_code integer,
  attempts integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (broadcast_id, subscription_id)
);
alter table public.push_deliveries enable row level security;
revoke all on public.push_deliveries from anon, authenticated;
grant all on public.push_deliveries to service_role;

-- Everyone a broadcast reaches, without those who turned its category off. Only people with a
-- login can be reached; members who are inactive, transferred or deceased are left out.
create or replace function private.broadcast_recipients(p_broadcast_id uuid)
returns table (profile_id uuid, member_id uuid, user_id uuid)
language sql stable security definer set search_path = '' as $$
  select distinct p.id, p.member_id, p.user_id
    from public.broadcasts b
    join public.profiles p on p.user_id is not null
    left join public.members m on m.id = p.member_id
   where b.id = p_broadcast_id
     and (m.id is null or m.membership_status in ('visitor', 'active'))
     and case b.audience
       when 'church' then m.organization_id = b.organization_id
         or exists (select 1 from public.user_roles ur where ur.profile_id = p.id and ur.organization_id = b.organization_id)
       when 'branch' then m.branch_id = b.branch_id
       when 'group' then exists (select 1 from public.group_memberships gm
                                  where gm.group_id = b.group_id and gm.member_id = m.id and gm.ended_at is null)
         or exists (select 1 from public.groups g where g.id = b.group_id and g.leader_member_id = m.id)
     end
     and not exists (select 1 from public.notification_preferences np
                      where np.profile_id = p.id and np.category = b.category and not np.enabled)
$$;

create or replace function public.prepare_broadcast(p_broadcast_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  b public.broadcasts;
begin
  perform private.require_server();
  select * into b from public.broadcasts where id = p_broadcast_id for update;
  if not found then return jsonb_build_object('skip', 'missing'); end if;
  if b.status in ('cancelled', 'sent') then return jsonb_build_object('skip', b.status); end if;
  if b.status = 'scheduled' then
    update public.broadcasts set status = 'sending' where id = b.id;
    insert into public.notifications (organization_id, profile_id, member_id, title, body, category, broadcast_id)
    select b.organization_id, r.profile_id, r.member_id, b.title, b.body, b.category, b.id
      from private.broadcast_recipients(b.id) r
    on conflict (broadcast_id, profile_id) where broadcast_id is not null do nothing;
    insert into public.push_deliveries (broadcast_id, subscription_id)
    select b.id, s.id from public.push_subscriptions s
     where s.user_id in (select r.user_id from public.notifications n
                           join public.profiles r on r.id = n.profile_id
                          where n.broadcast_id = b.id)
    on conflict do nothing;
    update public.broadcasts set recipients = (select count(*) from public.notifications where broadcast_id = b.id)
     where id = b.id;
  end if;
  return jsonb_build_object(
    'title', b.title, 'body', b.body, 'url', coalesce(b.url, '/app'), 'tag', 'broadcast-' || b.id,
    'pushes', coalesce((
      select jsonb_agg(jsonb_build_object('subscription_id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
        from public.push_deliveries d join public.push_subscriptions s on s.id = d.subscription_id
       where d.broadcast_id = b.id and d.status = 'pending'), '[]'::jsonb));
end $$;

-- One device's result. 2xx: sent. 404/410: the device is gone and is removed. 429, 5xx or no
-- answer (0): tried again with the job, up to 3 times. Anything else is our mistake: failed.
create or replace function public.record_push(p_broadcast_id uuid, p_subscription_id uuid, p_status_code integer)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  result text;
begin
  perform private.require_server();
  if p_status_code in (404, 410) then
    delete from public.push_subscriptions where id = p_subscription_id;
    return 'gone';
  end if;
  update public.push_deliveries
     set attempts = attempts + 1, status_code = p_status_code, updated_at = now(),
         status = case when p_status_code between 200 and 299 then 'sent'
                       when (p_status_code = 429 or p_status_code = 0 or p_status_code >= 500) and attempts + 1 < 3 then 'pending'
                       else 'failed' end
   where broadcast_id = p_broadcast_id and subscription_id = p_subscription_id
  returning status into result;
  if result = 'sent' then
    update public.push_subscriptions set last_used_at = now(), failures = 0 where id = p_subscription_id;
  elsif result is not null then
    update public.push_subscriptions set failures = failures + 1 where id = p_subscription_id;
  end if;
  return result;
end $$;

-- 'pending' while some devices are still to be tried again (the job then retries), else 'sent'.
create or replace function public.complete_broadcast(p_broadcast_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_server();
  if exists (select 1 from public.push_deliveries where broadcast_id = p_broadcast_id and status = 'pending') then
    return 'pending';
  end if;
  update public.broadcasts
     set status = 'sent', sent_at = coalesce(sent_at, now()),
         pushed = (select count(*) from public.push_deliveries where broadcast_id = p_broadcast_id and status = 'sent')
   where id = p_broadcast_id and status = 'sending';
  return 'sent';
end $$;

-- 5. Signing someone out everywhere also stops their notifications --------------------------------
create or replace function public.revoke_sessions(p_profile_id uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
  org uuid;
  n integer;
begin
  select p.user_id into target from public.profiles p where p.id = p_profile_id;
  select ur.organization_id into org from public.user_roles ur
  where ur.profile_id = p_profile_id and private.has_role(ur.organization_id, '{super_admin}') limit 1;
  if org is null then
    raise exception 'you cannot sign this person out' using errcode = '42501';
  end if;
  if not private.is_step_up() then
    raise exception 'identity check needed' using errcode = '42501';
  end if;
  if target is null then return 0; end if;
  delete from auth.sessions where user_id = target;
  get diagnostics n = row_count;
  update public.devices set revoked_at = now() where user_id = target and revoked_at is null;
  delete from public.push_subscriptions where user_id = target;
  perform public.log_event(org, 'sessions.revoke', 'profile', p_profile_id, jsonb_build_object('sessions', n));
  return n;
end;
$$;

-- Housekeeping now also drops devices that keep failing or haven't worked in six months.
create or replace function public.run_housekeeping() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  codes integer;
  checks integer;
  old_jobs integer;
  dead integer;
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
  return jsonb_build_object('step_up_codes', codes, 'step_ups', checks, 'jobs', old_jobs, 'push_subscriptions', dead);
end $$;

revoke all on function public.set_notification_preference(text, boolean), public.save_push_subscription(text, text, text, text),
  public.push_public_key(), public.cancel_broadcast(uuid) from public, anon;
grant execute on function public.set_notification_preference(text, boolean), public.save_push_subscription(text, text, text, text),
  public.push_public_key(), public.cancel_broadcast(uuid) to authenticated, service_role;
revoke all on function public.prepare_broadcast(uuid), public.record_push(uuid, uuid, integer),
  public.complete_broadcast(uuid) from public, anon, authenticated;
grant execute on function public.prepare_broadcast(uuid), public.record_push(uuid, uuid, integer),
  public.complete_broadcast(uuid) to service_role;
revoke all on function private.broadcast_recipients(uuid), private.broadcast_saved() from public, anon, authenticated;
grant execute on function private.is_push_endpoint(text), private.covers_all_branches(uuid),
  private.may_broadcast(uuid, text, uuid, uuid, text) to authenticated, service_role;
