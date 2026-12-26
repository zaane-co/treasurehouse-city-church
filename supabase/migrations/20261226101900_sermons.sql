-- Sermon library (roadmap 1.10). A sermon is a YouTube or Vimeo video with its title, speaker,
-- series and tags. The church pastes any link or embed code; the app reads the video's id
-- (src/lib/sermons/video.ts) and stores only that, so the player always uses the privacy-enhanced
-- address. Published sermons are public: the member app and the website's /sermons page use the
-- same rows. The people roles write them. Members' places in each video are kept so they can
-- carry on where they stopped.

create table public.sermons (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  status text not null default 'draft' check (status in ('draft', 'published')),
  title text not null check (length(btrim(title)) between 1 and 200),
  speaker text check (length(speaker) <= 120),
  series text check (length(series) <= 120),
  tags text[] not null default '{}' check (cardinality(tags) <= 10),
  preached_on date,
  description text check (length(description) <= 5000),
  provider text not null check (provider in ('youtube', 'vimeo')),
  video_id text not null,
  video_hash text,
  duration_seconds integer check (duration_seconds between 1 and 86400),
  created_by_profile_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  constraint sermons_video_shape check (
    (provider = 'youtube' and video_id ~ '^[A-Za-z0-9_-]{11}$' and video_hash is null)
    or (provider = 'vimeo' and video_id ~ '^\d{6,12}$' and (video_hash is null or video_hash ~ '^[0-9a-f]{6,20}$'))),
  constraint sermons_tags_shape check (array_to_string(tags, '') !~ '[<>]' and length(array_to_string(tags, ',')) <= 400)
);
create index sermons_org_published_idx on public.sermons (organization_id, preached_on desc nulls last) where status = 'published';
create index sermons_series_idx on public.sermons (organization_id, series) where status = 'published';
create index sermons_tags_idx on public.sermons using gin (tags);

-- Keeps the times right, and the tags tidy (trimmed, lower case, no repeats).
create or replace function private.sermon_stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  new.tags := coalesce((select array_agg(distinct t order by t) from (
                  select lower(btrim(x)) as t from unnest(new.tags) x) s
                where t <> '' and length(t) <= 40), '{}');
  if new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published') then
    new.published_at := now();
  elsif new.status <> 'published' then
    new.published_at := null;
  end if;
  if tg_op = 'INSERT' then
    new.created_by_profile_id := coalesce(new.created_by_profile_id, private.current_profile_id());
  end if;
  return new;
end $$;
create trigger sermons_stamp before insert or update on public.sermons
  for each row execute function private.sermon_stamp();

alter table public.sermons enable row level security;
-- Anyone sees published sermons (the website too); the people roles also see drafts.
create policy sermons_read_public on public.sermons for select to anon
  using (status = 'published');
create policy sermons_read on public.sermons for select to authenticated
  using (status = 'published' or private.has_role(organization_id, '{super_admin,pastor,administrator}'));
create policy sermons_insert on public.sermons for insert to authenticated
  with check (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}'));
create policy sermons_update on public.sermons for update to authenticated
  using (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}'))
  with check (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}'));
create policy sermons_delete on public.sermons for delete to authenticated
  using (private.staff(organization_id, branch_id, '{super_admin,pastor,administrator}'));
revoke insert, update, delete, truncate on public.sermons from anon;
grant select on public.sermons to anon, authenticated;
grant insert, update, delete on public.sermons to authenticated;
grant all on public.sermons to service_role;

-- Where each person stopped in each sermon.
create table public.sermon_positions (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  sermon_id uuid not null references public.sermons(id) on delete cascade,
  position_seconds integer not null check (position_seconds between 0 and 86400),
  duration_seconds integer check (duration_seconds between 1 and 86400),
  finished boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (profile_id, sermon_id)
);
create index sermon_positions_recent_idx on public.sermon_positions (profile_id, updated_at desc);
alter table public.sermon_positions enable row level security;
create policy sermon_positions_read on public.sermon_positions for select to authenticated
  using (profile_id = (select private.current_profile_id()));
revoke insert, update, delete, truncate on public.sermon_positions from anon, authenticated;
revoke select on public.sermon_positions from anon;
grant select on public.sermon_positions to authenticated;
grant all on public.sermon_positions to service_role;

-- Saves where the signed-in person is in a sermon. The player calls it every 15 seconds or so and
-- when the page is hidden. Near the end (the last 30 seconds) counts as finished, and the next
-- time it starts from the beginning.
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
