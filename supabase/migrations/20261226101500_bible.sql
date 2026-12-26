-- Bible text (roadmap 1.5, decision D6): the King James Version and the World English Bible, both
-- in the public domain, stored here so passages open fast and can be kept on the phone.
-- The text is loaded by scripts/bible.mjs, not by this migration (about 62,000 verses).
-- References are read by src/lib/bible/ref.ts; this table is only asked for the verses.

create table public.bible_verses (
  translation text not null check (translation in ('kjv', 'web')),
  book text not null check (book ~ '^[1-3]?[A-Z][a-z]+$'),   -- OSIS code, e.g. 1Cor
  chapter smallint not null check (chapter between 1 and 150),
  verse smallint not null check (verse between 1 and 176),
  text text not null check (length(text) between 1 and 2000),
  primary key (translation, book, chapter, verse)
);

alter table public.bible_verses enable row level security;
-- Anyone may read it: the public sermon pages use it too.
create policy bible_verses_read on public.bible_verses for select to anon, authenticated using (true);
revoke insert, update, delete on public.bible_verses from anon, authenticated;
grant select on public.bible_verses to anon, authenticated;
grant all on public.bible_verses to service_role;

-- The verses of one passage, in order. Leave out the verses for whole chapters; give
-- p_chapter_end for a passage that runs into later chapters ("Gen 1:1-2:3").
create or replace function public.bible_passage(
  p_translation text, p_book text, p_chapter integer,
  p_verse_start integer default null, p_chapter_end integer default null, p_verse_end integer default null
) returns table (book text, chapter smallint, verse smallint, text text)
language sql stable set search_path = '' as $$
  select v.book, v.chapter, v.verse, v.text
    from public.bible_verses v
   where v.translation = p_translation
     and v.book = p_book
     and (v.chapter, v.verse) >= (p_chapter, coalesce(p_verse_start, 1))
     and (v.chapter, v.verse) <= (
           coalesce(p_chapter_end, p_chapter),
           coalesce(p_verse_end,
                    case when p_verse_start is not null and p_chapter_end is null then p_verse_start else 999 end))
   order by v.chapter, v.verse
$$;
revoke all on function public.bible_passage(text, text, integer, integer, integer, integer) from public;
grant execute on function public.bible_passage(text, text, integer, integer, integer, integer) to anon, authenticated, service_role;
