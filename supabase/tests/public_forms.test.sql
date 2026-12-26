-- Public forms without the service-role key. Run with: npm run db:test

insert into public.intake_forms (id, organization_id, branch_id, slug, title, description, form_type, questions, is_published) values
  ('1f000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001',
   'test-visitors', 'Welcome', 'Tell us about you', 'visitor',
   '[{"id":"q1","label":"Service","type":"choice","required":true,"options":["First","Second"]},
     {"id":"q2","label":"Visit again?","type":"yesno","required":false,"options":[]},
     {"id":"q3","label":"Notes","type":"textarea","required":false,"options":[]}]', true),
  ('1f000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', null,
   'test-draft', 'Draft form', 'Secret plans', 'member', '[{"id":"x","label":"Hidden","type":"text","required":true,"options":[]}]', false),
  ('1f000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001', null,
   'test-closed', 'Closed', null, 'visitor', '[]', true);
update public.intake_forms set closes_at = now() - interval '1 day' where slug = 'test-closed';

create function pg_temp.entry(extra jsonb default '{}') returns text language sql as $$
  select format($f$select count(*) from (select public.submit_intake('test-visitors', %L::jsonb) ok) x where ok$f$,
    ('{"first_name":"Ada","last_name":"Obi","phone":"+234 803 000 0000","answers":{"q1":"First"}}'::jsonb || extra)::text)
$$;

insert into checks (name, uid, q, want, extra) values
-- Reading a form
  ('a visitor sees a published form',                 '00000000-0000-0000-0000-000000000000', $q$select jsonb_array_length(public.public_intake_form('test-visitors') -> 'questions')$q$, 3, '{}'),
  ('but not a draft''s questions',                     '00000000-0000-0000-0000-000000000000', $q$select jsonb_array_length(public.public_intake_form('test-draft') -> 'questions')$q$, 0, '{}'),
  ('nor its description',                             '00000000-0000-0000-0000-000000000000', $q$select count(*) from (select public.public_intake_form('test-draft') f) x where f ->> 'description' is null$q$, 1, '{}'),
  ('a visitor still sees no forms directly',          '00000000-0000-0000-0000-000000000000', $q$select count(*) from public.intake_forms$q$, 0, '{}'),
-- Sending an entry
  ('a visitor can send an entry',                     '00000000-0000-0000-0000-000000000000', pg_temp.entry(), 1, '{}'),
  ('a kiosk entry is marked as such',                 '00000000-0000-0000-0000-000000000000', pg_temp.entry('{"source":"kiosk","email":"ADA@x.test","answers":{"q1":"Second","q2":"yes","q3":"Lovely","nope":"dropped"}}'), 1, '{}'),
  ('a closed form takes nothing',                     '00000000-0000-0000-0000-000000000000', $q$select count(*) from (select public.submit_intake('test-closed', '{"first_name":"A","last_name":"B","phone":"08030000000"}')) x$q$, -1, '{}'),
  ('a draft takes nothing',                           '00000000-0000-0000-0000-000000000000', $q$select count(*) from (select public.submit_intake('test-draft', '{"first_name":"A","last_name":"B","phone":"08030000000","answers":{"x":"y"}}')) x$q$, -1, '{}'),
  ('a name is needed',                                '00000000-0000-0000-0000-000000000000', pg_temp.entry('{"first_name":"  "}'), -1, '{}'),
  ('a way to reach them is needed',                   '00000000-0000-0000-0000-000000000000', pg_temp.entry('{"phone":null}'), -1, '{}'),
  ('a required question must be answered',            '00000000-0000-0000-0000-000000000000', pg_temp.entry('{"answers":{}}'), -1, '{}'),
  ('a choice must be one of the options',             '00000000-0000-0000-0000-000000000000', pg_temp.entry('{"answers":{"q1":"Third"}}'), -1, '{}'),
  ('yes or no means yes or no',                       '00000000-0000-0000-0000-000000000000', pg_temp.entry('{"answers":{"q1":"First","q2":"maybe"}}'), -1, '{}'),
  ('a bad email is refused',                          '00000000-0000-0000-0000-000000000000', pg_temp.entry('{"email":"not-an-email"}'), -1, '{}'),
  ('a visitor still cannot write entries directly',   '00000000-0000-0000-0000-000000000000', $q$with x as (insert into public.intake_submissions (organization_id, form_id, first_name, last_name, phone) values ('a0000000-0000-4000-8000-000000000001', '1f000000-0000-4000-8000-000000000001', 'A', 'B', '1') returning 1) select count(*) from x$q$, -1, '{}'),
  ('nor any entries',                                 '00000000-0000-0000-0000-000000000000', $q$select count(*) from public.intake_submissions$q$, 0, '{}'),
-- What was stored
  ('only the form''s own questions are kept',         null, $q$select count(*) from public.intake_submissions where form_id = '1f000000-0000-4000-8000-000000000001' and source = 'kiosk' and answers = '{"q1":"Second","q2":"yes","q3":"Lovely"}' and email = 'ada@x.test'$q$, 1, '{}'),
  ('staff in the branch see both entries',            'c4000000-0000-4000-8000-000000000001', $q$select count(*) from public.intake_submissions where form_id = '1f000000-0000-4000-8000-000000000001'$q$, 2, '{}'),
-- Contact form
  ('a visitor can send a contact message',            '00000000-0000-0000-0000-000000000000', $q$select count(*) from (select public.submit_contact_message('Ada', 'ada@x.test', 'Hello there') ok) x where ok$q$, 1, '{}'),
  ('an empty message is refused',                     '00000000-0000-0000-0000-000000000000', $q$select count(*) from (select public.submit_contact_message('Ada', 'ada@x.test', '   ')) x$q$, -1, '{}'),
  ('a bad email is refused there too',                '00000000-0000-0000-0000-000000000000', $q$select count(*) from (select public.submit_contact_message('Ada', 'nope', 'Hi')) x$q$, -1, '{}'),
  ('a visitor sees no contact messages',              '00000000-0000-0000-0000-000000000000', $q$select count(*) from public.contact_messages$q$, 0, '{}'),
  ('a long message is cut, not refused',              null, $q$select count(*) from (select public.submit_contact_message('Ada', 'ada@x.test', repeat('a', 6000))) x$q$, 1, '{}'),
  ('to 5000 characters',                              null, $q$select max(length(message)) from public.contact_messages$q$, 5000, '{}');

insert into results (name, got, want)
select name, pg_temp.as_user(uid, q, extra), want from checks order by n;

select name, got, want, case when got = want then 'pass' else 'FAIL' end as result from results order by n;
