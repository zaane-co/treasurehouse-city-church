-- Study tools (roadmap 1.7): highlights, bookmarks and private notes, each linked to a devotional's
-- date. The phone saves them first and syncs later; the latest edit wins. Only their owner ever
-- sees them: not pastors, not Super Admins (they are private notes).
--
-- Sync works with one call, sync_study_items(items, since):
--   * items: what changed on the phone since it last synced, each with its own id (made on the
--     phone) and the time it was edited. A deletion is sent as deleted: true and kept as a marker,
--     so other phones learn of it.
--   * since: the "version" the last sync returned (0 the first time).
-- It answers {"version": <keep this for next time>, "items": [everything of yours changed since]}.

create table public.study_items (
  id uuid primary key,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  devotional_date date not null,
  kind text not null check (kind in ('highlight', 'bookmark', 'note')),
  -- Where in the devotional: "memory_verse", "reading", "exhortation", "John 3:16", or the
  -- character range of a highlight. Up to the app.
  anchor text check (length(anchor) <= 300),
  -- The words highlighted.
  quote text check (length(quote) <= 2000),
  note text check (length(note) <= 10000),
  color text check (color in ('yellow', 'green', 'blue', 'pink', 'purple')),
  deleted boolean not null default false,
  -- When it was edited, by the phone's clock (never later than the server's): the latest wins.
  edited_at timestamptz not null,
  -- Grows with every change the server keeps; phones sync from the last one they saw.
  version bigint not null
);
create sequence public.study_items_version_seq owned by public.study_items.version;
alter table public.study_items alter column version set default nextval('public.study_items_version_seq');
create index study_items_owner_version_idx on public.study_items (profile_id, version);
create index study_items_owner_date_idx on public.study_items (profile_id, devotional_date) where not deleted;

alter table public.study_items enable row level security;
create policy study_items_read on public.study_items for select to authenticated
  using (profile_id = (select private.current_profile_id()));
revoke insert, update, delete on public.study_items from anon, authenticated;
grant select on public.study_items to authenticated;
grant all on public.study_items to service_role;
revoke all on sequence public.study_items_version_seq from anon, authenticated;

create or replace function public.sync_study_items(p_items jsonb default '[]', p_since bigint default 0)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.current_profile_id();
  item jsonb;
  item_id uuid;
  edited timestamptz;
  kept integer;
  current_version bigint;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 200 then
    raise exception 'send at most 200 changes at a time' using errcode = '22023';
  end if;

  for item in select value from jsonb_array_elements(p_items) loop
    -- A change that can't be read is skipped, so one bad entry never blocks the rest.
    begin
      item_id := (item ->> 'id')::uuid;
      edited := least(private.try_timestamptz(item ->> 'edited_at'), now());
      if item_id is null or edited is null
         or (item ->> 'kind') not in ('highlight', 'bookmark', 'note')
         or (item ->> 'devotional_date') !~ '^\d{4}-\d\d-\d\d$' then
        continue;
      end if;
      insert into public.study_items as s (id, profile_id, devotional_date, kind, anchor, quote, note, color, deleted, edited_at)
      values (item_id, me, (item ->> 'devotional_date')::date, item ->> 'kind',
              nullif(item ->> 'anchor', ''), nullif(item ->> 'quote', ''), nullif(item ->> 'note', ''),
              nullif(item ->> 'color', ''), coalesce((item ->> 'deleted')::boolean, false), edited)
      on conflict (id) do update
        set devotional_date = excluded.devotional_date, kind = excluded.kind, anchor = excluded.anchor,
            quote = excluded.quote, note = excluded.note, color = excluded.color,
            deleted = excluded.deleted, edited_at = excluded.edited_at,
            version = nextval('public.study_items_version_seq')
        -- Only your own, and only when this edit is newer than the one kept.
        where s.profile_id = me and excluded.edited_at > s.edited_at;
    exception when others then
      continue;
    end;
  end loop;

  select count(*) into kept from public.study_items where profile_id = me and not deleted;
  if kept > 5000 then
    raise exception 'you have more than 5,000 highlights, bookmarks and notes' using errcode = '53400';
  end if;

  -- Deletion markers are kept 180 days: long enough for every phone to hear of them.
  delete from public.study_items where profile_id = me and deleted and edited_at < now() - interval '180 days';

  select coalesce(max(version), 0) into current_version from public.study_items where profile_id = me;
  return jsonb_build_object(
    'version', greatest(current_version, coalesce(p_since, 0)),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.id, 'devotional_date', s.devotional_date, 'kind', s.kind, 'anchor', s.anchor,
               'quote', s.quote, 'note', s.note, 'color', s.color, 'deleted', s.deleted,
               'edited_at', s.edited_at, 'version', s.version) order by s.version)
        from public.study_items s
       where s.profile_id = me and s.version > coalesce(p_since, 0)), '[]'::jsonb));
end $$;
revoke all on function public.sync_study_items(jsonb, bigint) from public, anon;
grant execute on function public.sync_study_items(jsonb, bigint) to authenticated, service_role;
