-- Large broadcasts in batches (roadmap 0.17). An Edge Function call has about 2 s of CPU on the
-- free plan, roughly 600 encrypted pushes. prepare_broadcast now hands the worker at most 300
-- devices at a time; while some are left, complete_broadcast says 'pending' and the job runs again
-- (30 s, then 1, 2, 4 ... minutes). Broadcast jobs get 20 tries instead of 5, which covers several
-- thousand devices.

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
      select jsonb_agg(jsonb_build_object('subscription_id', x.id, 'endpoint', x.endpoint, 'p256dh', x.p256dh, 'auth', x.auth))
        from (select s.id, s.endpoint, s.p256dh, s.auth
                from public.push_deliveries d join public.push_subscriptions s on s.id = d.subscription_id
               where d.broadcast_id = b.id and d.status = 'pending'
               order by d.attempts, s.id
               limit 300) x), '[]'::jsonb));
end $$;

create or replace function private.broadcast_saved() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.role()) is distinct from 'service_role' and (
      select count(*) from public.broadcasts
       where created_by_profile_id = new.created_by_profile_id and created_at > now() - interval '1 hour') > 10 then
    raise exception 'too many messages this hour' using errcode = '53400';
  end if;
  insert into public.jobs (organization_id, kind, payload, run_at, dedupe_key, max_attempts)
  values (new.organization_id, 'broadcast.send', jsonb_build_object('broadcast_id', new.id), new.send_at,
          'broadcast:' || new.id, 20);
  insert into public.audit_events (organization_id, actor_profile_id, action, resource_type, resource_id, metadata)
  values (new.organization_id, new.created_by_profile_id, 'broadcast.create', 'broadcast', new.id,
          jsonb_build_object('audience', new.audience, 'branch_id', new.branch_id, 'group_id', new.group_id,
                             'category', new.category, 'send_at', new.send_at));
  return new;
end $$;

update public.jobs set max_attempts = 20
 where kind = 'broadcast.send' and status in ('queued', 'running') and max_attempts < 20;
