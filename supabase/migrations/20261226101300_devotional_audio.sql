-- Recorded audio for devotionals (roadmap 1.3): a new kind of upload.
-- Public like the devotional itself (its address holds a random id), 4 MB at most (about 8 minutes
-- at 64 kbps mono), and only for the roles that write devotionals (writeDevotionals in
-- src/lib/permissions.ts). The server checks the file's first bytes and stores iPhone voice memos
-- (audio/x-m4a) as audio/mp4.

alter table public.uploads drop constraint if exists uploads_purpose_check;
alter table public.uploads add constraint uploads_purpose_check
  check (purpose in ('avatar', 'post_image', 'event_image', 'document', 'devotional_audio'));

create or replace function private.upload_rule(p_purpose text)
returns table (visibility text, max_bytes integer, types text[], roles public.church_role[])
language sql immutable set search_path = '' as $$
  select r.visibility, r.max_bytes, r.types, r.roles from (values
    ('avatar',           'public',  1048576, '{image/jpeg,image/webp,image/png}'::text[], null::public.church_role[]),
    ('post_image',       'public',  1048576, '{image/jpeg,image/webp,image/png}'::text[], null),
    ('event_image',      'public',  2097152, '{image/jpeg,image/webp,image/png}'::text[], '{super_admin,pastor,administrator}'),
    ('document',         'private', 4194304, '{application/pdf,image/jpeg,image/webp,image/png}'::text[], '{super_admin,pastor,administrator}'),
    ('devotional_audio', 'public',  4194304, '{audio/mpeg,audio/mp4,audio/aac,audio/webm}'::text[], '{super_admin,pastor,administrator}')
  ) r (purpose, visibility, max_bytes, types, roles)
  where r.purpose = p_purpose
$$;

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
                             when 'application/pdf' then 'pdf' when 'audio/mpeg' then 'mp3' when 'audio/mp4' then 'm4a'
                             when 'audio/aac' then 'aac' when 'audio/webm' then 'webm' end;
  upload_id := gen_random_uuid();
  key := rule.visibility || '/' || org || '/' || p_purpose || '/' || upload_id || '.' || ext;
  insert into public.uploads (id, organization_id, owner_profile_id, purpose, visibility, object_key, content_type, byte_size)
  values (upload_id, org, me, p_purpose, rule.visibility, key, p_content_type, p_byte_size);
  return jsonb_build_object('id', upload_id, 'object_key', key, 'visibility', rule.visibility);
end $$;
