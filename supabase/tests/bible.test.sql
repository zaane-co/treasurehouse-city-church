-- Bible text (roadmap 1.5). Run with: npm run db:test
-- A few known verses stand in for the loaded text inside this rolled-back transaction.

delete from public.bible_verses where book in ('John', 'Gen', 'Jude');
insert into public.bible_verses (translation, book, chapter, verse, text) values
  ('kjv', 'John', 3, 16, 'For God so loved the world'),
  ('kjv', 'John', 3, 17, 'For God sent not his Son'),
  ('kjv', 'John', 3, 18, 'He that believeth on him'),
  ('kjv', 'John', 3, 19, 'And this is the condemnation'),
  ('kjv', 'John', 4, 1, 'When therefore the Lord knew'),
  ('kjv', 'Gen', 1, 1, 'In the beginning'),
  ('kjv', 'Gen', 1, 31, 'And God saw every thing'),
  ('kjv', 'Gen', 2, 1, 'Thus the heavens'),
  ('kjv', 'Gen', 2, 3, 'And God blessed the seventh day'),
  ('kjv', 'Gen', 2, 4, 'These are the generations'),
  ('kjv', 'Jude', 1, 3, 'Beloved, when I gave all diligence'),
  ('web', 'John', 3, 16, 'For God so loved the world, that he gave');

insert into checks (name, uid, q, want, extra) values
  ('one verse',                                   null, $q$select count(*) from public.bible_passage('kjv', 'John', 3, 16)$q$, 1, '{}'),
  ('a range in one chapter',                      null, $q$select count(*) from public.bible_passage('kjv', 'John', 3, 16, null, 18)$q$, 3, '{}'),
  ('a whole chapter',                             null, $q$select count(*) from public.bible_passage('kjv', 'John', 3)$q$, 4, '{}'),
  ('chapters 3 to 4',                             null, $q$select count(*) from public.bible_passage('kjv', 'John', 3, null, 4)$q$, 5, '{}'),
  ('Genesis 1:1 to 2:3 stops at 2:3',             null, $q$select count(*) from public.bible_passage('kjv', 'Gen', 1, 1, 2, 3)$q$, 4, '{}'),
  ('in order',                                    null, $q$select (string_agg(chapter || ':' || verse, ' ') = '1:1 1:31 2:1 2:3')::int from public.bible_passage('kjv', 'Gen', 1, 1, 2, 3)$q$, 1, '{}'),
  ('Jude 3',                                      null, $q$select count(*) from public.bible_passage('kjv', 'Jude', 1, 3)$q$, 1, '{}'),
  ('each translation apart',                      null, $q$select count(*) from public.bible_passage('web', 'John', 3)$q$, 1, '{}'),
  ('an unknown translation finds nothing',        null, $q$select count(*) from public.bible_passage('niv', 'John', 3)$q$, 0, '{}'),
  ('a signed-out visitor can read a passage',     '00000000-0000-0000-0000-000000000000', $q$select count(*) from public.bible_passage('kjv', 'John', 3, 16, null, 18)$q$, 3, '{}'),
  ('and the table',                               '00000000-0000-0000-0000-000000000000', $q$select count(*) from public.bible_verses where book = 'John' and translation = 'kjv'$q$, 5, '{}'),
  ('a member can read it',                        'c6000000-0000-4000-8000-000000000001', $q$select count(*) from public.bible_passage('kjv', 'John', 3, 16)$q$, 1, '{}'),
  ('nobody signed in can change the text',        'c1000000-0000-4000-8000-000000000001', $q$with x as (update public.bible_verses set text = 'changed' returning 1) select count(*) from x$q$, -1, '{}'),
  ('nor add to it',                               'c2000000-0000-4000-8000-000000000001', $q$with x as (insert into public.bible_verses values ('kjv', 'John', 3, 99, 'x') returning 1) select count(*) from x$q$, -1, '{}'),
  ('nor a signed-out visitor',                    '00000000-0000-0000-0000-000000000000', $q$with x as (delete from public.bible_verses returning 1) select count(*) from x$q$, -1, '{}'),
  ('a whole book in one answer',                  null, $q$select jsonb_array_length(public.bible_book('kjv', 'Gen') -> 'verses')$q$, 5, '{}'),
  ('in order, as [chapter, verse, text]',         null, $q$select ((public.bible_book('kjv', 'Gen') -> 'verses' -> 4) = '[2, 4, "These are the generations"]'::jsonb)::int$q$, 1, '{}'),
  ('a visitor can save a book too',               '00000000-0000-0000-0000-000000000000', $q$select jsonb_array_length(public.bible_book('kjv', 'John') -> 'verses')$q$, 5, '{}'),
  ('an unknown book is empty, not an error',      null, $q$select jsonb_array_length(public.bible_book('kjv', 'Tobit') -> 'verses')$q$, 0, '{}'),
  ('a book code must look like one',              null, $q$with x as (insert into public.bible_verses values ('kjv', 'john; drop', 1, 1, 'x') returning 1) select count(*) from x$q$, -1, '{}');

insert into results (name, got, want)
select name, pg_temp.as_user(uid, q, extra), want from checks order by n;

select name, got, want, case when got = want then 'pass' else 'FAIL' end as result from results order by n;
