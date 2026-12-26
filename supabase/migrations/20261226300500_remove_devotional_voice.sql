-- Takes out the Azure voice files added in 20261226300400 (roadmap 1.6): the church decided on
-- 2026-12-26 to use no outside service for reading aloud. The app reads with the device's own voice.
-- No voice was ever made, so nothing is lost.

drop trigger devotionals_voice on public.devotionals;
drop function private.devotional_wants_voice();
drop function private.queue_devotional_voice(uuid);
drop function public.prepare_devotional_voice(uuid);
drop function public.save_devotional_voice(uuid, text, text, text);
delete from public.jobs where kind = 'devotional.voice';

-- Kept from 300400: an approval stands as it was (who and when) until something a pastor approves
-- changes. Before, adding a devotional to the library counted as approving it again.
create or replace function private.devotional_stamp() returns trigger
language plpgsql set search_path = '' as $$
declare
  me uuid := private.current_profile_id();
  adding boolean := coalesce(current_setting('app.adding_to_library', true), '') = 'on';
  same boolean := false;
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
    same := (new.status, new.devotional_date, new.topic, new.memory_verse_ref, new.memory_verse_text,
             new.bible_reading, new.exhortation, new.prayer_point, new.further_reading)
        is not distinct from (old.status, old.devotional_date, old.topic, old.memory_verse_ref, old.memory_verse_text,
             old.bible_reading, old.exhortation, old.prayer_point, old.further_reading);
  end if;
  new.updated_by_profile_id := coalesce(me, new.updated_by_profile_id);
  if new.status <> 'approved' then
    new.approved_by_profile_id := null;
    new.approved_at := null;
  elsif same then
    new.approved_at := old.approved_at;
    if me is not null then
      new.approved_by_profile_id := old.approved_by_profile_id;
    end if;
  else
    new.approved_by_profile_id := coalesce(me, new.approved_by_profile_id);
    new.approved_at := now();
  end if;
  if new.status <> 'draft' then
    new.review_note := null;
  end if;
  return new;
end $$;

drop function private.devotional_words(public.devotionals);
alter table public.devotionals drop column audio_key, drop column audio_url;
