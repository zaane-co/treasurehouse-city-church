-- File uploads (roadmap 0.19).
--
-- Files live in Cloudflare R2: public files (photos people post or show on their profile) in the
-- public bucket, private ones (member documents) in a separate private bucket that is never
-- served directly. This table records every file; the database decides who may upload what, how
-- large and how often, and who may open a private file.
--
-- The upload itself goes through the app's server (src/app/api/uploads/route.ts), which checks
-- the file's first bytes match its type before signing the request to R2. Keys never reach the
-- browser. Private files are opened through /api/files/<id>, which checks this table's rules
-- and redirects to a link valid for one minute.

create table public.uploads (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  owner_profile_id uuid not null references public.profiles(id) on delete cascade,
  purpose text not null check (purpose in ('avatar', 'post_image', 'event_image', 'document')),
  visibility text not null check (visibility in ('public', 'private')),
  object_key text not null unique,
  content_type text not null,
  byte_size integer not null check (byte_size > 0),
  status text not null default 'pending' check (status in ('pending', 'ready', 'deleted')),
  created_at timestamptz not null default now(),
  ready_at timestamptz,
  deleted_at timestamptz
);
create index uploads_owner_idx on public.uploads (owner_profile_id, created_at desc);
create index uploads_org_idx on public.uploads (organization_id, purpose, created_at desc);

alter table public.uploads enable row level security;
-- Your own files; the church's public files; and, for the people roles, the church's documents.
create policy uploads_read on public.uploads for select to authenticated
  using (owner_profile_id = (select private.current_profile_id())
      or (visibility = 'public' and status = 'ready' and private.in_org(organization_id))
      or (purpose = 'document' and private.has_role(organization_id, '{super_admin,pastor,administrator}')));
revoke insert, update, delete on public.uploads from anon, authenticated;
grant select on public.uploads to authenticated;
grant all on public.uploads to service_role;

-- What each kind of file may be. Mirrored in src/lib/uploads.ts for the server's own checks.
create or replace function private.upload_rule(p_purpose text)
returns table (visibility text, max_bytes integer, types text[], roles public.church_role[])
language sql immutable set search_path = '' as $$
  select r.visibility, r.max_bytes, r.types, r.roles from (values
    ('avatar',      'public',  1048576, '{image/jpeg,image/webp,image/png}'::text[], null::public.church_role[]),
    ('post_image',  'public',  1048576, '{image/jpeg,image/webp,image/png}'::text[], null),
    ('event_image', 'public',  2097152, '{image/jpeg,image/webp,image/png}'::text[], '{super_admin,pastor,administrator}'),
    ('document',    'private', 4194304, '{application/pdf,image/jpeg,image/webp,image/png}'::text[], '{super_admin,pastor,administrator}')
  ) r (purpose, visibility, max_bytes, types, roles)
  where r.purpose = p_purpose
$$;

-- Starts an upload for the signed-in person: checks the rules and returns where it goes.
-- p_organization_id can be left out by anyone who belongs to one church.
create or replace function public.begin_upload(
  p_purpose text, p_content_type text, p_byte_size integer, p_organization_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.current_profile_id();
  org uuid := p_organization_id;
  rule record;
  ext text;
  key text;
  upload_id uuid;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into rule from private.upload_rule(p_purpose);
  if not found then raise exception 'unknown kind of file' using errcode = '22023'; end if;
  if org is null then
    select coalesce(
      (select m.organization_id from public.members m where m.id = private.current_member_id()),
      (select ur.organization_id from public.user_roles ur where ur.profile_id = me order by ur.role limit 1))
      into org;
  end if;
  if org is null or not private.in_org(org) then
    raise exception 'you cannot upload to this church' using errcode = '42501';
  end if;
  if rule.roles is not null and not private.has_role(org, rule.roles) then
    raise exception 'your role cannot upload this kind of file' using errcode = '42501';
  end if;
  if p_content_type is null or not (p_content_type = any(rule.types)) then
    raise exception 'this kind of file is not accepted' using errcode = '22023';
  end if;
  if p_byte_size is null or p_byte_size < 1 or p_byte_size > rule.max_bytes then
    raise exception 'file too large' using errcode = '22023';
  end if;
  if (select count(*) from public.uploads where owner_profile_id = me and created_at > now() - interval '1 hour') >= 50 then
    raise exception 'too many uploads this hour' using errcode = '53400';
  end if;

  ext := case p_content_type when 'image/jpeg' then 'jpg' when 'image/webp' then 'webp' when 'image/png' then 'png'
                             when 'application/pdf' then 'pdf' end;
  upload_id := gen_random_uuid();
  key := rule.visibility || '/' || org || '/' || p_purpose || '/' || upload_id || '.' || ext;
  insert into public.uploads (id, organization_id, owner_profile_id, purpose, visibility, object_key, content_type, byte_size)
  values (upload_id, org, me, p_purpose, rule.visibility, key, p_content_type, p_byte_size);
  return jsonb_build_object('id', upload_id, 'object_key', key, 'visibility', rule.visibility);
end $$;

-- The server calls this once the file is stored.
create or replace function public.finish_upload(p_upload_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.uploads set status = 'ready', ready_at = now()
   where id = p_upload_id and owner_profile_id = private.current_profile_id() and status = 'pending';
  return found;
end $$;

-- Removes a file: its owner, or the people roles for the church's files. Returns where it was, so
-- the server can delete it from storage.
create or replace function public.remove_upload(p_upload_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u public.uploads;
begin
  select * into u from public.uploads where id = p_upload_id for update;
  if not found or u.status = 'deleted' or not (
      u.owner_profile_id = private.current_profile_id()
      or private.has_role(u.organization_id, '{super_admin,pastor,administrator}')) then
    raise exception 'you cannot remove this file' using errcode = '42501';
  end if;
  update public.uploads set status = 'deleted', deleted_at = now() where id = u.id;
  if u.owner_profile_id <> private.current_profile_id() then
    perform public.log_event(u.organization_id, 'upload.remove', 'upload', u.id,
                             jsonb_build_object('purpose', u.purpose, 'owner', u.owner_profile_id));
  end if;
  return jsonb_build_object('object_key', u.object_key, 'visibility', u.visibility);
end $$;

revoke all on function public.begin_upload(text, text, integer, uuid), public.finish_upload(uuid),
  public.remove_upload(uuid) from public, anon;
grant execute on function public.begin_upload(text, text, integer, uuid), public.finish_upload(uuid),
  public.remove_upload(uuid) to authenticated, service_role;
revoke all on function private.upload_rule(text) from public, anon;
grant execute on function private.upload_rule(text) to authenticated, service_role;

-- Housekeeping also forgets uploads that never finished (the server stopped part way).
create or replace function public.run_housekeeping() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  codes integer;
  checks integer;
  old_jobs integer;
  dead integer;
  stale integer;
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
  return jsonb_build_object('step_up_codes', codes, 'step_ups', checks, 'jobs', old_jobs,
                            'push_subscriptions', dead, 'stale_uploads', stale);
end $$;
