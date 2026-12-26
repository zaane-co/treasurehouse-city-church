-- A phone's notifications end with its session (roadmap 1.1, P18).
--
-- Each push subscription now notes the sign-in session that saved it. When that session ends
-- (Super Admin revoke, "Sign out" on a device, "Sign out everywhere", or signing out on the phone
-- itself), the subscription is removed with it, so a lost phone stops getting notifications at
-- once instead of after 180 days unused. Subscriptions saved before this have no session noted and
-- are left alone; the phone notes its session again the next time it saves its subscription.

alter table public.push_subscriptions add column session_id uuid;
create index push_subscriptions_session_idx on public.push_subscriptions (session_id) where session_id is not null;

create or replace function public.save_push_subscription(
  p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  sid uuid := private.current_session_id();
  sub_id uuid;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if not private.is_push_endpoint(p_endpoint) then
    raise exception 'not a push service address' using errcode = '22023';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent, session_id)
  values (me, p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300), sid)
  on conflict (endpoint) do update
    set user_id = me, p256dh = excluded.p256dh, auth = excluded.auth,
        user_agent = excluded.user_agent, failures = 0, session_id = excluded.session_id
  returning id into sub_id;
  delete from public.push_subscriptions
   where user_id = me and id in (
     select id from public.push_subscriptions where user_id = me
      order by coalesce(last_used_at, created_at) desc offset 10);
  return sub_id;
end $$;
revoke all on function public.save_push_subscription(text, text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated, service_role;

create or replace function private.forget_session_pushes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.push_subscriptions where session_id = old.id and user_id = old.user_id;
  return old;
exception when others then
  -- Never stop a sign-out because of this; housekeeping removes unused subscriptions later.
  raise warning 'forget_session_pushes: % (%)', sqlerrm, sqlstate;
  return old;
end $$;
revoke all on function private.forget_session_pushes() from public, anon, authenticated;

create trigger forget_session_pushes
  after delete on auth.sessions
  for each row execute function private.forget_session_pushes();
