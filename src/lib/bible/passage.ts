import { formatRef, type BibleRef } from "./ref";

/**
 * Reading passages (roadmap 1.5). Works with any Supabase client (server or browser): the text is
 * public, so a signed-out visitor can read it too.
 */

/** Licensed versions only (D6): both are in the public domain. */
export const translations = {
  kjv: { short: "KJV", name: "King James Version" },
  web: { short: "WEB", name: "World English Bible" },
} as const;
export type Translation = keyof typeof translations;
export const isTranslation = (value: unknown): value is Translation =>
  typeof value === "string" && Object.hasOwn(translations, value);

export type Verse = { chapter: number; verse: number; text: string };
export type Passage = { ref: BibleRef; title: string; translation: Translation; verses: Verse[] };

/** The part of a Supabase client this needs, so tests can pass a stand-in. */
type Rpc = {
  rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
};

/** The verses of one reference; an empty list when nothing matches. Throws when the request fails. */
export async function fetchPassage(client: Rpc, translation: Translation, ref: BibleRef): Promise<Passage> {
  const { data, error } = await client.rpc("bible_passage", {
    p_translation: translation,
    p_book: ref.book,
    p_chapter: ref.chapter,
    p_verse_start: ref.verseStart ?? null,
    p_chapter_end: ref.chapterEnd ?? null,
    p_verse_end: ref.verseEnd ?? null,
  });
  if (error) throw new Error(error.message);
  const rows = (Array.isArray(data) ? data : []) as { chapter: number; verse: number; text: string }[];
  return { ref, title: formatRef(ref), translation, verses: rows.map(({ chapter, verse, text }) => ({ chapter, verse, text })) };
}

/**
 * A whole book in one request, for keeping this week's readings on the phone. Psalms is about
 * 250 KB in the KJV.
 */
export async function fetchBook(client: Rpc, translation: Translation, book: string): Promise<Verse[]> {
  const { data, error } = await client.rpc("bible_book", { p_translation: translation, p_book: book });
  if (error) throw new Error(error.message);
  const verses = (data as { verses?: [number, number, string][] } | null)?.verses ?? [];
  return verses.map(([chapter, verse, text]) => ({ chapter, verse, text }));
}

/** The verses of a reference picked out of a book already saved on the phone. */
export function versesFrom(book: Verse[], ref: BibleRef): Verse[] {
  const startVerse = ref.verseStart ?? 1;
  const endChapter = ref.chapterEnd ?? ref.chapter;
  const endVerse = ref.verseEnd ?? (ref.verseStart !== undefined && ref.chapterEnd === undefined ? ref.verseStart : 999);
  const key = (c: number, v: number) => c * 1000 + v;
  const from = key(ref.chapter, startVerse);
  const to = key(endChapter, endVerse);
  return book.filter((v) => key(v.chapter, v.verse) >= from && key(v.chapter, v.verse) <= to);
}

/**
 * The words of one or more passages run together, without verse numbers: what a memory verse
 * shows ("They that wait upon the LORD shall renew their strength..."). Null when nothing came back.
 */
export function verseWords(passages: Pick<Passage, "verses">[]): string | null {
  const words = passages
    .flatMap((p) => p.verses.map((v) => v.text.trim()))
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  return words || null;
}
