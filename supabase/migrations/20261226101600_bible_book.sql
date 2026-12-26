-- A whole book in one answer, for saving this week's readings on the phone (roadmap 1.5).
-- bible_passage returns rows, and the API stops at 1,000 rows, so Psalms (2,461 verses) would be
-- cut short; this returns one value: {"translation","book","verses":[[chapter, verse, text], ...]}.

create or replace function public.bible_book(p_translation text, p_book text) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
           'translation', p_translation,
           'book', p_book,
           'verses', coalesce(jsonb_agg(jsonb_build_array(v.chapter, v.verse, v.text) order by v.chapter, v.verse), '[]'::jsonb))
    from public.bible_verses v
   where v.translation = p_translation and v.book = p_book
$$;
revoke all on function public.bible_book(text, text) from public;
grant execute on function public.bible_book(text, text) to anon, authenticated, service_role;
