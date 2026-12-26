-- Devices and remote sign-out (roadmap task 0.13, P18), and the identity check before sensitive
-- actions (task 0.14, P17).
--
-- Sessions: production already rotates refresh tokens with no time box and no inactivity limit,
-- so a member stays signed in on their phone. Each browser a person is signed in on is a row in
-- devices. A Super Admin can end every session of someone in their church (a lost phone): their
-- refresh tokens stop working, so the app signs out at its next refresh (within the hour).
--
-- Identity check ("step-up"): finance and role changes need a fresh check, at most 15 minutes old,
-- enforced in the rules below, not only in the app:
--   an authenticator app code (Supabase MFA: the JWT has aal2 and a recent totp entry in amr), or
--   an emailed 6-digit code (step_up_codes, checked by verify_step_up_code, recorded in step_ups).
-- Both belong to the session (JWT session_id): signing in elsewhere needs a new check.

-- 1. Devices ------------------------------------------------------------------------------------

create table public.devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  profile_id uuid references public.profiles (id) on delete set null,
  session_id uuid not null unique,
  label text,
  user_agent text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index devices_user_id_idx on public.devices (user_id, last_seen_at desc);
create index devices_profile_id_idx on public.devices (profile_id);

alter table public.devices enable row level security;
create policy devices_read on public.devices for select to authenticated
  using (user_id = (select auth.uid())
      or exists (select 1 from public.user_roles ur
                 where ur.profile_id = devices.profile_id and private.has_role(ur.organization_id, '{super_admin}')));
grant select on public.devices to authenticated;
grant all on public.devices to service_role;

-- The current session's id, from the signed-in person's token.
create or replace function private.current_session_id() returns uuid
language sql stable set search_path = '' as $$
  select case when (auth.jwt() ->> 'session_id') ~ '^[0-9a-fA-F-]{36}$' then (auth.jwt() ->> 'session_id')::uuid end
$$;

-- Called by the app on each page load: records this browser, at most every 15 minutes.
create or replace function public.touch_device(p_label text default null, p_user_agent text default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  sid uuid := private.current_session_id();
  dev uuid;
begin
  if auth.uid() is null or sid is null then return null; end if;
  insert into public.devices (user_id, profile_id, session_id, label, user_agent)
  values (auth.uid(), private.current_profile_id(), sid, left(p_label, 80), left(p_user_agent, 300))
  on conflict (session_id) do update
     set last_seen_at = now(),
         profile_id = coalesce(public.devices.profile_id, excluded.profile_id),
         label = coalesce(excluded.label, public.devices.label),
         user_agent = coalesce(excluded.user_agent, public.devices.user_agent)
   where public.devices.last_seen_at < now() - interval '15 minutes'
      or public.devices.profile_id is null
  returning id into dev;
  return coalesce(dev, (select id from public.devices where session_id = sid));
end;
$$;

-- Signs one of your own browsers out.
create or replace function public.sign_out_device(p_device_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  d record;
begin
  select * into d from public.devices where id = p_device_id and user_id = auth.uid();
  if d.id is null then return false; end if;
  delete from auth.sessions where id = d.session_id and user_id = d.user_id;
  update public.devices set revoked_at = now() where id = d.id and revoked_at is null;
  return true;
end;
$$;

-- A Super Admin ends every session of someone in their church. Needs the identity check.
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
  perform public.log_event(org, 'sessions.revoke', 'profile', p_profile_id, jsonb_build_object('sessions', n));
  return n;
end;
$$;

-- 2. Identity check ----------------------------------------------------------------------------

create table public.step_up_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid not null,
  code_hash bytea not null,
  attempts integer not null default 0,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index step_up_codes_user_idx on public.step_up_codes (user_id, created_at desc);
alter table public.step_up_codes enable row level security;
-- No rules: nobody signed in reads codes. Only the functions below touch them.
revoke all on public.step_up_codes from anon, authenticated;
grant all on public.step_up_codes to service_role;

create table public.step_ups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid not null,
  method text not null check (method in ('email', 'totp')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index step_ups_user_session_idx on public.step_ups (user_id, session_id, expires_at desc);
alter table public.step_ups enable row level security;
create policy step_ups_read on public.step_ups for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete on public.step_ups from anon, authenticated;
grant select on public.step_ups to authenticated;
grant all on public.step_ups to service_role;

-- When the current check ends, or null if there is none.
create or replace function private.step_up_until() returns timestamptz
language sql stable security definer set search_path = '' as $$
  select max(t) from (
    select to_timestamp((e ->> 'timestamp')::bigint) + interval '15 minutes' as t
    from jsonb_array_elements(case when jsonb_typeof(auth.jwt() -> 'amr') = 'array' then auth.jwt() -> 'amr' else '[]'::jsonb end) e
    where (auth.jwt() ->> 'aal') = 'aal2' and e ->> 'method' in ('totp', 'webauthn') and (e ->> 'timestamp') ~ '^[0-9]+$'
    union all
    select s.expires_at from public.step_ups s
    where s.user_id = auth.uid() and s.session_id = private.current_session_id()
  ) checks where t > now()
$$;

create or replace function private.is_step_up() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.step_up_until() is not null
$$;

-- For the app: is there a check now, until when, and can this person use an authenticator app.
create or replace function public.step_up_status() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'until', private.step_up_until(),
    'has_authenticator', exists (select 1 from auth.mfa_factors f
                                 where f.user_id = auth.uid() and f.status = 'verified' and f.factor_type = 'totp'))
$$;

-- The server makes an emailed code for a signed-in session and emails it. Only the server
-- (service role) can call this, so the code is never seen by the browser that asked for it.
create or replace function public.issue_step_up_code(p_user_id uuid, p_session_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  code text;
begin
  if (select auth.role()) <> 'service_role' then
    raise exception 'only the server issues codes' using errcode = '42501';
  end if;
  if (select count(*) from public.step_up_codes where user_id = p_user_id and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'too many codes: wait an hour' using errcode = 'P0001';
  end if;
  update public.step_up_codes set used_at = now()
   where user_id = p_user_id and session_id = p_session_id and used_at is null;
  code := lpad(((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 1000000)::text, 6, '0');
  insert into public.step_up_codes (user_id, session_id, code_hash, expires_at)
  values (p_user_id, p_session_id, extensions.digest(p_user_id::text || ':' || code, 'sha256'), now() + interval '10 minutes');
  return code;
end;
$$;

-- The person types the emailed code. Five wrong tries end that code.
create or replace function public.verify_step_up_code(p_code text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sid uuid := private.current_session_id();
  c record;
begin
  if uid is null or sid is null then return false; end if;
  select * into c from public.step_up_codes
   where user_id = uid and session_id = sid and used_at is null and expires_at > now()
   order by created_at desc limit 1 for update;
  if c.id is null or c.attempts >= 5 then return false; end if;
  if c.code_hash <> extensions.digest(uid::text || ':' || trim(coalesce(p_code, '')), 'sha256') then
    update public.step_up_codes set attempts = attempts + 1 where id = c.id;
    return false;
  end if;
  update public.step_up_codes set used_at = now() where id = c.id;
  insert into public.step_ups (user_id, session_id, method, expires_at) values (uid, sid, 'email', now() + interval '15 minutes');
  return true;
end;
$$;

revoke all on function public.issue_step_up_code(uuid, uuid) from public, anon, authenticated;
grant execute on function public.issue_step_up_code(uuid, uuid) to service_role;
revoke all on function public.touch_device(text, text), public.sign_out_device(uuid), public.revoke_sessions(uuid),
  public.verify_step_up_code(text), public.step_up_status() from public, anon;
grant execute on function public.touch_device(text, text), public.sign_out_device(uuid), public.revoke_sessions(uuid),
  public.verify_step_up_code(text), public.step_up_status() to authenticated;
revoke all on function private.current_session_id(), private.step_up_until() from public, anon;
grant execute on function private.current_session_id(), private.step_up_until() to authenticated, service_role;

-- 3. Rules that now need the identity check ------------------------------------------------------
-- Finance: staff reading or recording gifts, and changing funds. Members reading their own gifts
-- don't need it. Roles: changing anyone's role or branches.

drop policy giving_read on public.giving_records;
create policy giving_read on public.giving_records for select to authenticated
  using ((private.staff(organization_id, branch_id, '{super_admin,pastor,finance_officer}') and private.is_step_up())
      or member_id = (select private.current_member_id()));
drop policy giving_insert on public.giving_records;
create policy giving_insert on public.giving_records for insert to authenticated
  with check (private.staff(organization_id, branch_id, '{super_admin,finance_officer}')
      and created_by_profile_id = (select private.current_profile_id())
      and private.is_step_up());

drop policy funds_write on public.funds;
create policy funds_write on public.funds for all to authenticated
  using (private.staff(organization_id, branch_id, '{super_admin,finance_officer}') and private.is_step_up())
  with check (private.staff(organization_id, branch_id, '{super_admin,finance_officer}') and private.is_step_up());

drop policy user_roles_write on public.user_roles;
create policy user_roles_write on public.user_roles for all to authenticated
  using (private.has_role(organization_id, '{super_admin}') and profile_id <> (select private.current_profile_id())
         and private.is_step_up())
  with check (private.has_role(organization_id, '{super_admin}') and profile_id <> (select private.current_profile_id())
              and private.is_step_up());

drop policy branch_access_write on public.branch_access;
create policy branch_access_write on public.branch_access for all to authenticated
  using (private.has_role(private.branch_org(branch_id), '{super_admin}') and private.is_step_up())
  with check (private.has_role(private.branch_org(branch_id), '{super_admin}') and private.is_step_up());
