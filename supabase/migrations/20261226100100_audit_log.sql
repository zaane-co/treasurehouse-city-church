-- The audit log (roadmap task 0.15). audit_events is the log: entries are added only through
-- public.log_event and can never be changed or deleted, by any role, the database owner included.

create or replace function private.audit_events_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'audit entries cannot be changed or deleted' using errcode = '42501';
end;
$$;

create trigger audit_events_no_update before update or delete on public.audit_events
  for each row execute function private.audit_events_append_only();
create trigger audit_events_no_truncate before truncate on public.audit_events
  for each statement execute function private.audit_events_append_only();

-- log_event(church, action, target type, target id, details): the one way to write an entry.
-- Signed-in staff write as themselves. The server (service role), for scheduled jobs and payment
-- notifications, may name the actor, or leave it empty for the system.
create or replace function public.log_event(
  p_organization_id uuid,
  p_action text,
  p_resource_type text,
  p_resource_id uuid default null,
  p_metadata jsonb default '{}'::jsonb,
  p_actor_profile_id uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid;
  new_id uuid;
begin
  if coalesce(p_action, '') = '' or coalesce(p_resource_type, '') = '' then
    raise exception 'action and resource type are required' using errcode = '22023';
  end if;
  if (select auth.role()) = 'service_role' then
    actor := p_actor_profile_id;
  else
    actor := private.current_profile_id();
    if actor is null or not private.has_role(p_organization_id, '{super_admin,pastor,administrator,finance_officer}') then
      raise exception 'only staff of this church write to its audit log' using errcode = '42501';
    end if;
  end if;
  insert into public.audit_events (organization_id, actor_profile_id, action, resource_type, resource_id, metadata)
  values (p_organization_id, actor, p_action, p_resource_type, p_resource_id, coalesce(p_metadata, '{}'::jsonb))
  returning id into new_id;
  return new_id;
end;
$$;

revoke all on function public.log_event(uuid, text, text, uuid, jsonb, uuid) from public, anon;
grant execute on function public.log_event(uuid, text, text, uuid, jsonb, uuid) to authenticated, service_role;

-- Direct inserts are no longer allowed; log_event checks the writer instead.
drop policy if exists audit_insert on public.audit_events;
revoke insert, update, delete, truncate on public.audit_events from anon, authenticated;

create index if not exists audit_events_org_created_idx on public.audit_events (organization_id, created_at desc);
