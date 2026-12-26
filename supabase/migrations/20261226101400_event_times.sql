-- A time sent from the phone that isn't a real date (2026-13-45) used to fail the whole batch of
-- events, and the phone would keep sending it. It now counts as the time it arrived. Nothing else
-- changes from 20261226101000_analytics.sql: times more than a day off still become now().
-- (Streaks keep their own record of readings, so they don't depend on these events.)

-- A time from the phone, or null when it isn't one (a bad date no longer fails the whole batch).
create or replace function private.try_timestamptz(p_text text) returns timestamptz
language plpgsql stable set search_path = '' as $$
begin
  if p_text is null or p_text !~ '^\d{4}-\d\d-\d\dT\d\d:\d\d' then return null; end if;
  return p_text::timestamptz;
exception when others then
  return null;
end $$;
revoke all on function private.try_timestamptz(text) from public, anon;
grant execute on function private.try_timestamptz(text) to authenticated, service_role;

create or replace function public.track_events(p_events jsonb, p_source text default 'app') returns integer
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.current_profile_id();
  org uuid;
  kept integer;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if p_source not in ('app', 'admin') then raise exception 'unknown source' using errcode = '22023'; end if;
  if jsonb_typeof(p_events) <> 'array' or jsonb_array_length(p_events) > 25 then
    raise exception 'send at most 25 events at a time' using errcode = '22023';
  end if;
  if (select count(*) from public.analytics_events where profile_id = me and received_at > now() - interval '1 hour') >= 300 then
    return 0;
  end if;
  select coalesce(
    (select m.organization_id from public.members m where m.id = private.current_member_id()),
    (select ur.organization_id from public.user_roles ur where ur.profile_id = me order by ur.role limit 1))
    into org;

  insert into public.analytics_events (organization_id, profile_id, event, source, props, occurred_at)
  select org, me, e ->> 'event', p_source,
         case when jsonb_typeof(e -> 'props') = 'object' and length((e -> 'props')::text) <= 500 then e -> 'props' else '{}' end,
         case when t.at is not null and abs(extract(epoch from (now() - t.at))) < 86400 then t.at else now() end
    from jsonb_array_elements(p_events) e
    cross join lateral (select private.try_timestamptz(e ->> 'at') as at) t
   where jsonb_typeof(e) = 'object' and (e ->> 'event') = any(private.analytics_event_names());
  get diagnostics kept = row_count;
  return kept;
end $$;
