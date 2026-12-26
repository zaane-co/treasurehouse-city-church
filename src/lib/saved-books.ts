import { translations, versesFrom, type Passage, type Translation, type Verse } from "@/lib/bible/passage";
import { formatRef } from "@/lib/bible/ref";
import type { DevotionalView } from "@/lib/devotional-view";
import { addDays } from "@/lib/devotionals";
import { panelRefs } from "@/lib/passage-view";
import { onPhone, timesCleared } from "@/lib/saved-devotionals";

/**
 * The Bible books of this week's readings, kept on the phone so the passage panel opens with no
 * connection (roadmap 1.5). A book is 5 to 80 KB to download and is fetched once: it stays while
 * any devotional saved on the phone (1.6) reads from it.
 */
export interface BookStore {
  /** The books kept, as "kjv/Ps". */
  keys(): Promise<string[]>;
  get(key: string): Promise<Verse[] | null>;
  put(key: string, verses: Verse[]): Promise<void>;
  remove(key: string): Promise<void>;
}

const bookKey = (translation: Translation, book: string) => `${translation}/${book}`;

type Day = Pick<DevotionalView, "date" | "keyVerse" | "reading">;

/** The books a day's tappable references are in: its key verse and its Bible reading. */
function booksOf(day: Day): string[] {
  return [day.keyVerse?.reference, day.reading].flatMap((ref) => (ref ? panelRefs(ref).map((r) => r.book) : []));
}

/**
 * Downloads the books missing from the last seven days, newest day first and the reader's own
 * translation before the other one, then removes books no saved day reads from. With the phone's
 * Data Saver on, only the reader's own translation is downloaded.
 */
export async function keepBooks(
  store: BookStore,
  {
    days,
    today,
    translation,
    saveData = false,
    fetch: get = fetch,
  }: { days: Day[]; today: string; translation: Translation; saveData?: boolean; fetch?: typeof fetch },
): Promise<void> {
  const started = timesCleared();
  const all = Object.keys(translations) as Translation[];
  const order = [translation, ...(saveData ? [] : all.filter((t) => t !== translation))];
  const week = [...new Set(days.filter((d) => d.date > addDays(today, -7)).flatMap(booksOf))];
  const kept = new Set(await store.keys());

  for (const t of order) {
    for (const book of week) {
      if (kept.has(bookKey(t, book))) continue;
      const response = await get(`/api/bible/${t}/${book}`, { cache: "no-store" });
      if (!response.ok) continue;
      const { verses } = (await response.json()) as { verses: Verse[] };
      if (timesCleared() !== started) return; // signed out meanwhile
      if (Array.isArray(verses) && verses.length > 0) await store.put(bookKey(t, book), verses);
    }
  }

  const named = new Set(days.flatMap(booksOf));
  for (const key of kept) if (!named.has(key.slice(key.indexOf("/") + 1))) await store.remove(key);
}

/** The passages of a reference from the books on this phone, or null when any of them isn't there. */
export async function passagesOnPhone(store: BookStore, translation: Translation, reference: string): Promise<Passage[] | null> {
  const refs = panelRefs(reference);
  if (refs.length === 0) return null;
  try {
    const books = new Map<string, Verse[]>();
    for (const book of new Set(refs.map((r) => r.book))) {
      const verses = await store.get(bookKey(translation, book));
      if (!verses) return null;
      books.set(book, verses);
    }
    return refs.map((ref) => ({ ref, title: formatRef(ref), translation, verses: versesFrom(books.get(ref.book)!, ref) }));
  } catch {
    return null; // storage is blocked: the server is asked instead
  }
}

const PREFIX = "bible/";

/** Beside the saved devotionals in IndexedDB, so signing out clears both. */
export function idbBookStore(): BookStore {
  return {
    keys: async () =>
      (await onPhone("readonly", (s) => s.getAllKeys()))
        .filter((k): k is string => typeof k === "string" && k.startsWith(PREFIX))
        .map((k) => k.slice(PREFIX.length)),
    get: async (key) => ((await onPhone("readonly", (s) => s.get(PREFIX + key))) as Verse[] | undefined) ?? null,
    put: async (key, verses) => void (await onPhone("readwrite", (s) => s.put(verses, PREFIX + key))),
    remove: async (key) => void (await onPhone("readwrite", (s) => s.delete(PREFIX + key))),
  };
}
