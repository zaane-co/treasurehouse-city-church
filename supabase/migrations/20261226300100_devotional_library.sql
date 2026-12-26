-- The reusable devotional library (roadmap 1.4, P7): approved devotionals with no date, used when a
-- day has no approved devotional of its own.
--
-- A library item is a devotional whose devotional_date is null. It is written and approved like any
-- other, and members can't read it (the read rule needs a date).
--
-- Filling a day copies an item to that date, already approved, with from_library = true. pg_cron
-- does this at the start of every hour: 23:00 UTC is midnight in Lagos, and the other hours make up
-- for a missed run. Running it again changes nothing.
--   * An item is used at most once in 12 months. With nothing left to use, the day stays empty.
--   * A day may hold a copy and an unapproved draft together. Approving the draft removes the copy.
--   * A copy a pastor moves back to draft is not replaced: they took it down on purpose.
--
-- library_id links a dated devotional to its item, so its date counts as the item being used. It is
-- set on copies, and on the original when a pastor adds a published devotional to the library.

alter table public.devotionals alter column devotional_date drop not null;
alter table public.devotionals
  add column from_library boolean not null default false,
  add column library_id uuid references public.devotionals(id) on delete set null,
  add constraint devotionals_library_item check (devotional_date is not null or (not from_library and library_id is null));
create index devotionals_library_idx on public.devotionals (library_id) where library_id is not null;

-- One written devotional and at most one library copy a day.
alter table public.devotionals drop constraint devotionals_one_per_day;
create unique index devotionals_one_written_per_day on public.devotionals (organization_id, devotional_date) where not from_library;
create unique index devotionals_one_copy_per_day on public.devotionals (organization_id, devotional_date) where from_library;

-- As before, plus: the library columns are never taken from a signed-in person's request, a library
-- item can't be given a date (or a dated one lose it), and copies keep the pastor who approved the item.
create or replace function private.devotional_stamp() returns trigger
language plpgsql set search_path = '' as $$
declare
  me uuid := private.current_profile_id();
  adding boolean := coalesce(current_setting('app.adding_to_library', true), '') = 'on';
begin
  if tg_op = 'INSERT' then
    new.created_by_profile_id := coalesce(me, new.created_by_profile_id);
    if me is not null then
      new.from_library := false;
      new.library_id := null;
    end if;
  else
    if (new.devotional_date is null) <> (old.devotional_date is null) then
      raise exception 'a library devotional has no date' using errcode = '23514';
    end if;
    new.organization_id := old.organization_id;
    new.created_by_profile_id := old.created_by_profile_id;
    new.created_at := old.created_at;
    if me is not null then
      new.from_library := old.from_library;
      -- Deleting an item clears library_id through its foreign key; add_to_library sets it.
      if new.library_id is not null and not adding then
        new.library_id := old.library_id;
      end if;
    end if;
  end if;
  new.updated_by_profile_id := coalesce(me, new.updated_by_profile_id);
  if new.status = 'approved' then
    new.approved_by_profile_id := coalesce(me, new.approved_by_profile_id);
    new.approved_at := now();
  else
    new.approved_by_profile_id := null;
    new.approved_at := null;
  end if;
  if new.status <> 'draft' then
    new.review_note := null;
  end if;
  return new;
end $$;

-- Approving a day's own devotional takes over from the library copy.
create or replace function private.devotional_replaces_copy() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.devotionals
   where organization_id = new.organization_id and devotional_date = new.devotional_date and from_library;
  return null;
end $$;
create trigger devotionals_replace_copy after insert or update on public.devotionals
  for each row when (new.status = 'approved' and not new.from_library and new.devotional_date is not null)
  execute function private.devotional_replaces_copy();

-- Fills one day for every church that needs it. Returns how many were filled.
create or replace function private.fill_devotionals(p_day date default private.church_today()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  org uuid;
  item public.devotionals;
  copy_id uuid;
  filled integer := 0;
begin
  for org in
    select distinct l.organization_id from public.devotionals l
     where l.devotional_date is null and l.status = 'approved'
       and not exists (select 1 from public.devotionals d
                        where d.organization_id = l.organization_id and d.devotional_date = p_day
                          and (d.status = 'approved' or d.from_library))
  loop
    -- Never used first, then the one used longest ago.
    select l.* into item from public.devotionals l
      left join lateral (select max(u.devotional_date) as day from public.devotionals u where u.library_id = l.id) used on true
     where l.organization_id = org and l.devotional_date is null and l.status = 'approved'
       and (used.day is null or used.day <= p_day - interval '12 months')
     order by used.day nulls first, l.created_at, l.id
     limit 1;
    continue when not found;
    insert into public.devotionals (organization_id, devotional_date, status, topic, memory_verse_ref, memory_verse_text,
        bible_reading, exhortation, prayer_point, further_reading, from_library, library_id,
        created_by_profile_id, approved_by_profile_id)
    values (org, p_day, 'approved', item.topic, item.memory_verse_ref, item.memory_verse_text,
        item.bible_reading, item.exhortation, item.prayer_point, item.further_reading, true, item.id,
        item.created_by_profile_id, item.approved_by_profile_id)
    on conflict do nothing
    returning id into copy_id;
    if copy_id is not null then
      filled := filled + 1;
      insert into public.audit_events (organization_id, action, resource_type, resource_id, metadata)
      values (org, 'devotional.library_fill', 'devotional', copy_id, jsonb_build_object('date', p_day, 'library_id', item.id));
    end if;
  end loop;
  return filled;
end $$;

-- A pastor keeps an approved devotional for reuse. The original's date counts as its first use.
create or replace function public.add_devotional_to_library(p_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  d public.devotionals;
  item_id uuid;
begin
  select * into d from public.devotionals where id = p_id for update;
  if not found or not private.has_role(d.organization_id, '{super_admin,pastor}') then
    raise exception 'only a pastor can add to the library' using errcode = '42501';
  end if;
  if d.library_id is not null then return d.library_id; end if;
  if d.devotional_date is null or d.status <> 'approved' then
    raise exception 'only an approved, dated devotional can be added' using errcode = '22023';
  end if;
  insert into public.devotionals (organization_id, status, topic, memory_verse_ref, memory_verse_text,
      bible_reading, exhortation, prayer_point, further_reading)
  values (d.organization_id, 'approved', d.topic, d.memory_verse_ref, d.memory_verse_text,
      d.bible_reading, d.exhortation, d.prayer_point, d.further_reading)
  returning id into item_id;
  perform set_config('app.adding_to_library', 'on', true);
  update public.devotionals set library_id = item_id where id = d.id;
  perform set_config('app.adding_to_library', '', true);
  return item_id;
end $$;

revoke all on function private.fill_devotionals(date), private.devotional_replaces_copy() from public, anon, authenticated;
revoke all on function public.add_devotional_to_library(uuid) from public, anon;
grant execute on function public.add_devotional_to_library(uuid) to authenticated;

select cron.schedule('devotional-library', '0 * * * *', 'select private.fill_devotionals()');
