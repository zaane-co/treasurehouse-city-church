-- File uploads (roadmap 0.19). Run with: npm run db:test

create function pg_temp.up(purpose text, type text, size integer) returns text language sql as $$
  select format($f$select count(*) from (select public.begin_upload(%L, %L, %s)) x$f$, purpose, type, size)
$$;

insert into checks (name, uid, q, want, extra) values
-- Who may upload what
  ('a member can upload a profile photo',            'c6000000-0000-4000-8000-000000000001', pg_temp.up('avatar', 'image/webp', 250000), 1, '{}'),
  ('and a photo for a post',                         'c6000000-0000-4000-8000-000000000001', pg_temp.up('post_image', 'image/jpeg', 280000), 1, '{}'),
  ('but not an event picture',                       'c6000000-0000-4000-8000-000000000001', pg_temp.up('event_image', 'image/jpeg', 280000), -1, '{}'),
  ('nor a private document',                         'c6000000-0000-4000-8000-000000000001', pg_temp.up('document', 'application/pdf', 100000), -1, '{}'),
  ('a pastor can upload an event picture',           'c2000000-0000-4000-8000-000000000001', pg_temp.up('event_image', 'image/png', 1500000), 1, '{}'),
  ('and a document',                                 'c2000000-0000-4000-8000-000000000001', pg_temp.up('document', 'application/pdf', 3000000), 1, '{}'),
  ('a finance officer cannot upload documents',      'c5000000-0000-4000-8000-000000000001', pg_temp.up('document', 'application/pdf', 1000), -1, '{}'),
  ('a signed-out visitor cannot upload',             '00000000-0000-0000-0000-000000000000', pg_temp.up('avatar', 'image/webp', 1000), -1, '{}'),
  ('a login with no church cannot upload',           'ca000000-0000-4000-8000-000000000001', pg_temp.up('avatar', 'image/webp', 1000), -1, '{}'),
  ('nobody uploads into another church',             'c6000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.begin_upload('avatar', 'image/webp', 1000, 'b0000000-0000-4000-8000-000000000001')) x$q$, -1, '{}'),
-- What files may be
  ('a photo over 1 MB is refused',                   'c6000000-0000-4000-8000-000000000001', pg_temp.up('avatar', 'image/jpeg', 1048577), -1, '{}'),
  ('a document over 4 MB is refused',                'c2000000-0000-4000-8000-000000000001', pg_temp.up('document', 'application/pdf', 4194305), -1, '{}'),
  ('a web page is not a photo',                      'c6000000-0000-4000-8000-000000000001', pg_temp.up('avatar', 'text/html', 1000), -1, '{}'),
  ('an SVG is not accepted (it can carry scripts)',  'c6000000-0000-4000-8000-000000000001', pg_temp.up('avatar', 'image/svg+xml', 1000), -1, '{}'),
  ('an empty file is refused',                       'c6000000-0000-4000-8000-000000000001', pg_temp.up('avatar', 'image/jpeg', 0), -1, '{}'),
  ('an unknown kind of file is refused',             'c6000000-0000-4000-8000-000000000001', pg_temp.up('sermon_audio', 'audio/mpeg', 1000), -1, '{}'),
-- Devotional audio (1.3): the roles that write devotionals, 4 MB at most
  ('an administrator can upload devotional audio',   'c4000000-0000-4000-8000-000000000001', pg_temp.up('devotional_audio', 'audio/mp4', 3500000), 1, '{}'),
  ('and a pastor, as MP3',                           'c2000000-0000-4000-8000-000000000001', pg_temp.up('devotional_audio', 'audio/mpeg', 2000000), 1, '{}'),
  ('a member cannot',                                'c6000000-0000-4000-8000-000000000001', pg_temp.up('devotional_audio', 'audio/mpeg', 2000000), -1, '{}'),
  ('nor a finance officer',                          'c5000000-0000-4000-8000-000000000001', pg_temp.up('devotional_audio', 'audio/mpeg', 2000000), -1, '{}'),
  ('audio over 4 MB is refused',                     'c4000000-0000-4000-8000-000000000001', pg_temp.up('devotional_audio', 'audio/mpeg', 4194305), -1, '{}'),
  ('a WAV file is not accepted',                     'c4000000-0000-4000-8000-000000000001', pg_temp.up('devotional_audio', 'audio/wav', 1000), -1, '{}'),
  ('audio is not a photo',                           'c6000000-0000-4000-8000-000000000001', pg_temp.up('avatar', 'audio/mpeg', 1000), -1, '{}'),
  ('audio is kept as public .m4a',                   null, $q$select count(*) from public.uploads where purpose = 'devotional_audio' and object_key like 'public/a0000000-0000-4000-8000-000000000001/devotional_audio/%.m4a' and visibility = 'public'$q$, 1, '{}'),
-- Nobody writes the table directly
  ('nobody can add a row directly',                  'c6000000-0000-4000-8000-000000000001', $q$with x as (insert into public.uploads (organization_id, owner_profile_id, purpose, visibility, object_key, content_type, byte_size) values ('a0000000-0000-4000-8000-000000000001', 'f6000000-0000-4000-8000-000000000001', 'avatar', 'public', 'public/x', 'image/jpeg', 1) returning 1) select count(*) from x$q$, -1, '{}'),
  ('nobody can mark a file public directly',         'c2000000-0000-4000-8000-000000000001', $q$with x as (update public.uploads set visibility = 'public' returning 1) select count(*) from x$q$, -1, '{}'),
-- Keys
  ('private files are kept under private/',          null, $q$select count(*) from public.uploads where purpose = 'document' and object_key like 'private/a0000000-0000-4000-8000-000000000001/document/%.pdf' and visibility = 'private'$q$, 1, '{}'),
  ('public files under public/',                     null, $q$select count(*) from public.uploads where purpose = 'avatar' and object_key like 'public/a0000000-0000-4000-8000-000000000001/avatar/%.webp'$q$, 1, '{}'),
-- Finishing
  ('the uploader finishes their own upload',         'c6000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.finish_upload(id) ok from public.uploads where purpose = 'avatar') x where ok$q$, 1, '{}'),
  ('nobody else can finish it',                      'c2000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.finish_upload((select id from public.uploads where purpose = 'post_image')) ok) x where ok$q$, 0, '{}'),
-- Reading
  ('the church sees a finished public photo',        'c7000000-0000-4000-8000-000000000001', $q$select count(*) from public.uploads where purpose = 'avatar'$q$, 1, '{}'),
  ('but not one still uploading',                    'c7000000-0000-4000-8000-000000000001', $q$select count(*) from public.uploads where purpose = 'post_image'$q$, 0, '{}'),
  ('another church sees none of them',               'c8000000-0000-4000-8000-000000000001', $q$select count(*) from public.uploads$q$, 0, '{}'),
  ('a member cannot see a document',                 'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.uploads where purpose = 'document'$q$, 0, '{}'),
  ('nor can a finance officer',                      'c5000000-0000-4000-8000-000000000001', $q$select count(*) from public.uploads where purpose = 'document'$q$, 0, '{}'),
  ('an administrator can',                           'c4000000-0000-4000-8000-000000000001', $q$select count(*) from public.uploads where purpose = 'document'$q$, 1, '{}'),
-- Removing
  ('a member cannot remove someone else''s file',    'c7000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.remove_upload((select id from public.uploads where purpose = 'avatar' limit 1))) x$q$, -1, '{}'),
  ('a member removes their own',                     'c6000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.remove_upload(id) r from public.uploads where purpose = 'post_image') x where r ->> 'visibility' = 'public'$q$, 1, '{}'),
  ('a pastor removes a member''s photo',             'c2000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.remove_upload((select id from public.uploads where purpose = 'avatar'))) x$q$, 1, '{}'),
  ('and that is in the audit log',                   null, $q$select count(*) from public.audit_events where action = 'upload.remove'$q$, 1, '{}'),
  ('a removed file cannot be removed twice',         'c2000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.remove_upload((select id from public.uploads where purpose = 'avatar'))) x$q$, -1, '{}');

insert into results (name, got, want)
select name, pg_temp.as_user(uid, q, extra), want from checks order by n;

-- At most 50 uploads an hour each
do $$
declare
  ok integer := 0;
begin
  perform set_config('request.jwt.claims', '{"sub":"c6000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
  set local role authenticated;
  for i in 1..60 loop
    begin
      perform public.begin_upload('avatar', 'image/jpeg', 1000);
      ok := ok + 1;
    exception when others then null;
    end;
  end loop;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  insert into results (name, got, want) values ('uploads stop at 50 an hour', ok, 48);
end $$;

select name, got, want, case when got = want then 'pass' else 'FAIL' end as result from results order by n;
