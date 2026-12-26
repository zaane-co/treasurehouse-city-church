-- Devotional voice tests (roadmap 1.6, P24): when a voice is asked for, who can set it, and that
-- saving one disturbs neither the approval nor someone who is editing. Run with: npm run db:test

create function pg_temp.t(days integer) returns date language sql stable as $$
  select (now() at time zone 'Africa/Lagos')::date + days
$$;
create function pg_temp.jobs_of(dev uuid) returns bigint language sql stable security definer as $$
  select count(*) from public.jobs where kind = 'devotional.voice' and status = 'queued' and payload ->> 'devotional_id' = dev::text
$$;
create function pg_temp.words(dev uuid) returns text language sql stable security definer as $$
  select private.devotional_words(d) from public.devotionals d where id = dev
$$;
create function pg_temp.row_of(dev uuid) returns public.devotionals language sql stable security definer as $$
  select d from public.devotionals d where id = dev
$$;

-- Voices already waiting on the live site would move the test ones along.
update public.jobs set status = 'cancelled' where kind = 'devotional.voice' and status = 'queued';

insert into public.devotionals (id, organization_id, devotional_date, status, topic, memory_verse_ref, memory_verse_text, bible_reading, exhortation, prayer_point, approved_by_profile_id) values
  ('de000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', pg_temp.t(0),  'review',   'Today', 'Psalm 23:1', 'v', 'b', 'e', 'p', null),
  ('de000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', pg_temp.t(1),  'approved', 'Tomorrow', 'r', 'v', 'b', 'e', 'p', 'f2000000-0000-4000-8000-000000000001'),
  ('de000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001', pg_temp.t(2),  'approved', 'The day after', 'r', 'v', 'b', 'e', 'p', null),
  ('1b000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', null,          'approved', 'Library item', 'r', 'v', 'b', 'e', 'p', null);
-- Approved and last edited yesterday, so a change to either shows.
alter table public.devotionals disable trigger user;
update public.devotionals set approved_at = now() - interval '1 day', updated_at = now() - interval '1 day'
 where id = 'de000000-0000-4000-8000-000000000002';
alter table public.devotionals enable trigger user;

insert into checks (name, uid, q, want) values
-- Asking for one
  ('one waiting for approval has no job',             null, $q$select pg_temp.jobs_of('de000000-0000-4000-8000-000000000001')$q$, 0),
  ('nor does a library item',                         null, $q$select pg_temp.jobs_of('1b000000-0000-4000-8000-000000000001')$q$, 0),
  ('an approved one has one',                         null, $q$select pg_temp.jobs_of('de000000-0000-4000-8000-000000000002')$q$, 1),
  ('two approved together are a minute apart',        null, $q$select extract(epoch from max(run_at) - min(run_at))::int from public.jobs where kind = 'devotional.voice' and status = 'queued'$q$, 60),
  ('the first is due in two minutes',                 null, $q$select count(*) from public.jobs where kind = 'devotional.voice' and status = 'queued' and run_at = now() + interval '2 minutes'$q$, 1),
  ('a pastor approves today''s',                      'c2000000-0000-4000-8000-000000000001', $q$with x as (update public.devotionals set status = 'approved' where id = 'de000000-0000-4000-8000-000000000001' returning 1) select count(*) from x$q$, 1),
  ('... and it gets a job',                           null, $q$select pg_temp.jobs_of('de000000-0000-4000-8000-000000000001')$q$, 1),
  ('a pastor fixes a word before it is made',         'c2000000-0000-4000-8000-000000000001', $q$with x as (update public.devotionals set exhortation = 'e2' where id = 'de000000-0000-4000-8000-000000000001' returning 1) select count(*) from x$q$, 1),
  ('... still one job',                               null, $q$select pg_temp.jobs_of('de000000-0000-4000-8000-000000000001')$q$, 1),

-- Only the server
  ('a Super Admin cannot ask for the words',          'c1000000-0000-4000-8000-000000000001', $q$select count(public.prepare_devotional_voice('de000000-0000-4000-8000-000000000001'))$q$, -1),
  ('... or save a voice',                             'c1000000-0000-4000-8000-000000000001', $q$select count(public.save_devotional_voice('de000000-0000-4000-8000-000000000001', 'x', 'k', 'https://x'))$q$, -1),
  ('... or queue one',                                'c1000000-0000-4000-8000-000000000001', $q$select count(private.queue_devotional_voice('de000000-0000-4000-8000-000000000001'))$q$, -1),
  ('... or put their own link on it',                 'c1000000-0000-4000-8000-000000000001', $q$with x as (update public.devotionals set audio_url = 'https://bad', audio_key = 'bad' where id = 'de000000-0000-4000-8000-000000000001' returning audio_url, audio_key) select count(*) from x where audio_url is not null or audio_key is not null$q$, 0),
  ('... or write a new one with a link',              'c1000000-0000-4000-8000-000000000001', $q$with x as (insert into public.devotionals (organization_id, devotional_date, topic, audio_url, audio_key) values ('a0000000-0000-4000-8000-000000000001', pg_temp.t(40), 'Fake', 'https://bad', 'bad') returning audio_url, audio_key) select count(*) from x where audio_url is not null or audio_key is not null$q$, 0),

-- Making one
  ('the worker gets the words',                       'ffffffff-ffff-ffff-ffff-ffffffffffff', $q$select count(*) where public.prepare_devotional_voice('de000000-0000-4000-8000-000000000001') @> '{"title":"Today","reference":"Psalm 23:1","body":"e2","ready":false}'$q$, 1),
  ('it is skipped for one not approved',              'ffffffff-ffff-ffff-ffff-ffffffffffff', $q$select count(*) where public.prepare_devotional_voice(gen_random_uuid()) ? 'skip'$q$, 1),
  ('... and for a library item',                      'ffffffff-ffff-ffff-ffff-ffffffffffff', $q$select count(*) where public.prepare_devotional_voice('1b000000-0000-4000-8000-000000000001') ? 'skip'$q$, 1),
  ('the voice is saved',                              'ffffffff-ffff-ffff-ffff-ffffffffffff', $q$select count(*) where public.save_devotional_voice('de000000-0000-4000-8000-000000000002', pg_temp.words('de000000-0000-4000-8000-000000000002'), 'k1', 'https://f/k1') = '{"saved":true,"audio_key":null}'$q$, 1),
  ('... the approval stands, who and when',           null, $q$select count(*) from pg_temp.row_of('de000000-0000-4000-8000-000000000002') d where d.approved_by_profile_id = 'f2000000-0000-4000-8000-000000000001' and d.approved_at = now() - interval '1 day'$q$, 1),
  ('... and someone editing it can still save',       null, $q$select count(*) from pg_temp.row_of('de000000-0000-4000-8000-000000000002') d where d.updated_at = now() - interval '1 day'$q$, 1),
  ('the job for it is done',                          null, $q$with x as (update public.jobs set status = 'done' where kind = 'devotional.voice' and status = 'queued' returning 1) select least(count(*), 1) from x$q$, 1),

-- Changes afterwards
  ('a pastor changes only the Bible reading',         'c2000000-0000-4000-8000-000000000001', $q$with x as (update public.devotionals set bible_reading = 'b2' where id = 'de000000-0000-4000-8000-000000000002' returning audio_url) select count(*) from x where audio_url = 'https://f/k1'$q$, 1),
  ('... no new voice is needed',                      null, $q$select pg_temp.jobs_of('de000000-0000-4000-8000-000000000002')$q$, 0),
  ('... but the approval is renewed',                 null, $q$select count(*) from pg_temp.row_of('de000000-0000-4000-8000-000000000002') d where d.approved_at = now()$q$, 1),
  ('a pastor changes the message',                    'c2000000-0000-4000-8000-000000000001', $q$with x as (update public.devotionals set exhortation = 'new' where id = 'de000000-0000-4000-8000-000000000002' returning audio_url) select count(*) from x where audio_url is null$q$, 1),
  ('... a new voice is asked for',                    null, $q$select pg_temp.jobs_of('de000000-0000-4000-8000-000000000002')$q$, 1),
  ('a voice made for the old words is refused',       'ffffffff-ffff-ffff-ffff-ffffffffffff', $q$select count(*) where public.save_devotional_voice('de000000-0000-4000-8000-000000000002', 'old words', 'k2', 'https://f/k2') = '{"saved":false,"audio_key":"k1"}'$q$, 1),
  ('the new one replaces the first file',             'ffffffff-ffff-ffff-ffff-ffffffffffff', $q$select count(*) where public.save_devotional_voice('de000000-0000-4000-8000-000000000002', pg_temp.words('de000000-0000-4000-8000-000000000002'), 'k3', 'https://f/k3') = '{"saved":true,"audio_key":"k1"}'$q$, 1),
  ('a pastor takes it down',                          'c2000000-0000-4000-8000-000000000001', $q$with x as (update public.devotionals set status = 'draft' where id = 'de000000-0000-4000-8000-000000000002' returning audio_url, audio_key) select count(*) from x where audio_url is null and audio_key = 'k3'$q$, 1),
  ('... no voice can be saved then',                  'ffffffff-ffff-ffff-ffff-ffffffffffff', $q$select count(*) where public.save_devotional_voice('de000000-0000-4000-8000-000000000002', pg_temp.words('de000000-0000-4000-8000-000000000002'), 'k4', 'https://f/k4') @> '{"saved":false}'$q$, 1),
  ('... nor for one that is gone',                    'ffffffff-ffff-ffff-ffff-ffffffffffff', $q$select count(*) where public.save_devotional_voice(gen_random_uuid(), 'x', 'k4', 'https://f/k4') = '{"saved":false,"audio_key":null}'$q$, 1),

-- Members
  ('today''s voice is saved',                         'ffffffff-ffff-ffff-ffff-ffffffffffff', $q$select count(*) where public.save_devotional_voice('de000000-0000-4000-8000-000000000001', pg_temp.words('de000000-0000-4000-8000-000000000001'), 'k5', 'https://f/k5') @> '{"saved":true}'$q$, 1),
  ('a member gets its link',                          'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.devotionals where id = 'de000000-0000-4000-8000-000000000001' and audio_url = 'https://f/k5'$q$, 1),
  ('... but not the day after tomorrow''s',           'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.devotionals where id = 'de000000-0000-4000-8000-000000000003'$q$, 0);

insert into results (name, got, want)
select name, pg_temp.as_user(uid, q, extra), want from checks order by n;

select name, got, want, case when got = want then 'pass' else 'FAIL' end as result from results order by n;
