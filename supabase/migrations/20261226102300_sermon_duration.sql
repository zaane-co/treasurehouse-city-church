-- A sermon's length (roadmap 1.10). Staff rarely know it, and the video player does, so the first
-- member to play a published sermon fills it in through save_sermon_position. It is set only while
-- empty: a length staff typed is never replaced, and staff can correct one at any time.

create or replace function public.save_sermon_position(
  p_sermon_id uuid, p_position_seconds integer, p_duration_seconds integer default null
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.current_profile_id();
  pos integer := greatest(0, least(coalesce(p_position_seconds, 0), 86400));
  dur integer := case when p_duration_seconds between 1 and 86400 then p_duration_seconds end;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if not exists (select 1 from public.sermons s where s.id = p_sermon_id and s.status = 'published') then
    return false;
  end if;
  if dur is not null then
    update public.sermons set duration_seconds = dur
     where id = p_sermon_id and duration_seconds is null;
  end if;
  insert into public.sermon_positions as sp (profile_id, sermon_id, position_seconds, duration_seconds, finished)
  values (me, p_sermon_id, pos, dur, dur is not null and pos >= dur - 30)
  on conflict (profile_id, sermon_id) do update
    set position_seconds = excluded.position_seconds,
        duration_seconds = coalesce(excluded.duration_seconds, sp.duration_seconds),
        finished = coalesce(excluded.duration_seconds, sp.duration_seconds) is not null
                   and excluded.position_seconds >= coalesce(excluded.duration_seconds, sp.duration_seconds) - 30,
        updated_at = now();
  return true;
end $$;
revoke all on function public.save_sermon_position(uuid, integer, integer) from public, anon;
grant execute on function public.save_sermon_position(uuid, integer, integer) to authenticated, service_role;
