-- A voice for each devotional (roadmap 1.6, P24): the text read by an Azure Nigerian voice, made
-- once by the jobs worker (0.16) and stored as an MP3, so every member hears the same reading.
--
-- When a dated devotional is approved, or its words change while approved, a 'devotional.voice' job
-- is queued for two minutes later. Until the file is ready, members hear their phone's own voice.
--   * Library items get no voice; the copy made for a day does.
--   * Jobs are a minute apart, so approving a whole month at once doesn't pile up in one worker call.
--   * audio_url is empty whenever there is no file for the words as they are now. audio_key keeps the
--     last file's name, so the worker can reuse it if the words are the same, or delete it.
--   * A devotional that is deleted leaves its file (1 to 2 MB) in storage. Nothing links to it.

alter table public.devotionals add column audio_key text, add column audio_url text;

-- As before, plus: only the server sets the voice, and approval stands as it was (who and when)
-- until something a pastor approves changes. Saving a voice isn't an edit, so updated_at stays too:
-- the editor uses it to notice that someone else changed the devotional.
create or replace function private.devotional_stamp() returns trigger
language plpgsql set search_path = '' as $$
declare
  me uuid := private.current_profile_id();
  adding boolean := coalesce(current_setting('app.adding_to_library', true), '') = 'on';
  same_words boolean := false;
  same boolean := false;
begin
  if tg_op = 'INSERT' then
    new.created_by_profile_id := coalesce(me, new.created_by_profile_id);
    if me is not null then
      new.from_library := false;
      new.library_id := null;
    end if;
    new.audio_key := null;
    new.audio_url := null;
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
      new.audio_key := old.audio_key;
      new.audio_url := old.audio_url;
    end if;
    same_words := private.devotional_words(new) = private.devotional_words(old);
    same := same_words and new.status = old.status
      and (new.devotional_date, new.bible_reading, new.further_reading)
          is not distinct from (old.devotional_date, old.bible_reading, old.further_reading);
    if new.status <> 'approved' or not same_words then
      new.audio_url := null;
    end if;
    if me is null and same and (new.audio_key, new.audio_url) is distinct from (old.audio_key, old.audio_url) then
      new.updated_at := old.updated_at;
    end if;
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

-- A fingerprint of the words that are read aloud: the same words give the same value.
create function private.devotional_words(d public.devotionals) returns text
language sql immutable set search_path = '' as $$
  select md5(jsonb_build_array(d.topic, d.memory_verse_ref, d.memory_verse_text, d.exhortation, d.prayer_point)::text)
$$;

-- Asks for a voice, unless one is already waiting to be made. Returns the job, or null.
create function private.queue_devotional_voice(p_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  org uuid;
  new_job uuid;
begin
  select organization_id into org from public.devotionals
   where id = p_id and status = 'approved' and devotional_date is not null;
  if not found or exists (select 1 from public.jobs where kind = 'devotional.voice' and status = 'queued'
                            and payload ->> 'devotional_id' = p_id::text) then
    return null;
  end if;
  insert into public.jobs (organization_id, kind, payload, run_at)
  values (org, 'devotional.voice', jsonb_build_object('devotional_id', p_id),
    greatest(now() + interval '2 minutes',
             (select max(run_at) + interval '1 minute' from public.jobs
               where kind = 'devotional.voice' and status = 'queued' and attempts = 0)))
  returning id into new_job;
  return new_job;
end $$;

create function private.devotional_wants_voice() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.queue_devotional_voice(new.id);
  return null;
end $$;
create trigger devotionals_voice after insert or update on public.devotionals
  for each row when (new.status = 'approved' and new.devotional_date is not null and new.audio_url is null)
  execute function private.devotional_wants_voice();

-- What the worker reads aloud, or a reason to skip it.
create function public.prepare_devotional_voice(p_devotional_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  d public.devotionals;
begin
  perform private.require_server();
  select * into d from public.devotionals
   where id = p_devotional_id and status = 'approved' and devotional_date is not null;
  if not found then return jsonb_build_object('skip', 'not approved any more'); end if;
  return jsonb_build_object(
    'organization_id', d.organization_id, 'title', d.topic, 'verse', d.memory_verse_text,
    'reference', d.memory_verse_ref, 'body', d.exhortation, 'prayer', d.prayer_point,
    'words', private.devotional_words(d), 'audio_key', d.audio_key, 'ready', d.audio_url is not null);
end $$;

-- Links a finished file, if the devotional is still approved with the same words. Either way it
-- gives back the file name held before, so the worker can delete the one nobody needs.
create function public.save_devotional_voice(p_devotional_id uuid, p_words text, p_key text, p_url text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  d public.devotionals;
begin
  perform private.require_server();
  select * into d from public.devotionals where id = p_devotional_id for update;
  if not found or d.status <> 'approved' or private.devotional_words(d) <> p_words then
    return jsonb_build_object('saved', false, 'audio_key', d.audio_key);
  end if;
  update public.devotionals set audio_key = p_key, audio_url = p_url where id = d.id;
  return jsonb_build_object('saved', true, 'audio_key', d.audio_key);
end $$;

revoke all on function private.queue_devotional_voice(uuid), private.devotional_wants_voice(),
  private.devotional_words(public.devotionals) from public, anon, authenticated;
-- devotional_stamp runs as the person saving.
grant execute on function private.devotional_words(public.devotionals) to authenticated, service_role;
revoke all on function public.prepare_devotional_voice(uuid), public.save_devotional_voice(uuid, text, text, text)
  from public, anon, authenticated;
grant execute on function public.prepare_devotional_voice(uuid), public.save_devotional_voice(uuid, text, text, text)
  to service_role;
