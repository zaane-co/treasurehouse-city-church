import { bookById, findBook, type Book } from "./books";

/**
 * Bible references (roadmap 1.5): one parser for the devotional editor, the reader's passage panel
 * and the database loader.
 *
 * Reads what people write in a bulletin: "Jn 3:16-18", "1 Cor. 13", "Gen 1:1-2:3",
 * "Rom 8:28; 12:1-2", "John 3:16, 18", "Ps 23 & 91", "Jude 3", "I Peter 5:7", "Phil 4.6–7".
 *
 * After a comma a bare number is another verse in the same chapter (when the last part named a
 * verse); after a semicolon it is another chapter. In a one-chapter book (Obadiah, Philemon,
 * 2 John, 3 John, Jude) a bare number is a verse. A part that can't be read is left out.
 */
export type BibleRef = {
  /** OSIS book code, e.g. "1Cor". */
  book: string;
  chapter: number;
  /** Absent for a whole chapter (or chapters). */
  verseStart?: number;
  /** Set only when the passage runs into a later chapter: "Gen 1:1-2:3" ends in chapter 2. */
  chapterEnd?: number;
  /** Absent for a single verse or a whole chapter. */
  verseEnd?: number;
};

/** Longest chapter in the Bible (Psalm 119); anything higher is a typing mistake. */
const maxVerse = 176;

const prefixPattern = /^(?:([1-3])\s*|(iii|ii|i|first|second|third)\s+)(?=[a-z])/i;
const romans: Record<string, string> = { i: "1", ii: "2", iii: "3", first: "1", second: "2", third: "3" };

/** Splits "1 Cor. 13:4-7" into its book and the numbers after it. */
function splitBook(piece: string): { book: Book | null; spec: string; named: boolean } {
  const text = piece.trim();
  if (/^\d+(?:\s*[:.]\s*\d+)?[a-c]?\s*(?:[-–—]|$|\d)/.test(text) && !/^[1-3]\s*[a-z]/i.test(text)) {
    return { book: null, spec: text, named: false };
  }
  let rest = text;
  let number = "";
  const prefix = rest.match(prefixPattern);
  if (prefix) {
    number = prefix[1] ?? romans[prefix[2].toLowerCase()];
    rest = rest.slice(prefix[0].length);
  }
  const name = rest.match(/^([a-z][a-z.]*(?:\s+(?:of\s+)?[a-z][a-z.]*)*?)\.?\s*(?=\d|$)/i);
  if (!name) return { book: null, spec: "", named: true };
  const book = findBook(number + name[1]);
  return { book, spec: rest.slice(name[0].length).trim(), named: true };
}

type Spec = { c1: number; v1?: number; c2?: number; v2?: number };

/** "3:16-18", "13", "1:1-2:3", "4.6–7", "16b" → numbers, or null. */
function readSpec(spec: string): Spec | null {
  const s = spec.replace(/\s+/g, "").replace(/(\d)[a-c](?=$|[-–—,])/gi, "$1").replace(/(\d)ff?$/i, "$1");
  const m = s.match(/^(\d{1,3})(?:[:.](\d{1,3}))?(?:[-–—](\d{1,3})(?:[:.](\d{1,3}))?)?$/);
  if (!m) return null;
  const n = (x: string | undefined) => (x === undefined ? undefined : Number(x));
  return { c1: Number(m[1]), v1: n(m[2]), c2: n(m[3]), v2: n(m[4]) };
}

/** Turns numbers into a reference, given the book and what came before; null when impossible. */
function toRef(book: Book, spec: Spec | null, versesFollow: boolean, lastChapter: number | null): BibleRef | null {
  const oneChapter = book.chapters === 1;
  if (!spec) {
    // The book's name alone: all of it.
    return book.chapters === 1 ? { book: book.id, chapter: 1 } : { book: book.id, chapter: 1, chapterEnd: book.chapters };
  }
  const { c1, v1, c2, v2 } = spec;
  let ref: BibleRef;
  if (v1 === undefined && (oneChapter || (versesFollow && lastChapter !== null))) {
    // A bare number, or range, of verses: "Jude 3", or the "18" in "John 3:16, 18".
    const chapter = oneChapter ? 1 : (lastChapter as number);
    if (v2 !== undefined) return null;
    ref = { book: book.id, chapter, verseStart: c1, ...(c2 !== undefined ? { verseEnd: c2 } : {}) };
  } else if (v1 === undefined) {
    // Chapters: "1 Cor 13", "Ps 1-3", or "Gen 1-2:3" (chapter 1 to 2:3).
    if (c2 !== undefined && v2 !== undefined) {
      ref = { book: book.id, chapter: c1, verseStart: 1, chapterEnd: c2, verseEnd: v2 };
    } else {
      ref = { book: book.id, chapter: c1, ...(c2 !== undefined && c2 !== c1 ? { chapterEnd: c2 } : {}) };
    }
  } else if (c2 === undefined) {
    ref = { book: book.id, chapter: c1, verseStart: v1 };
  } else if (v2 === undefined) {
    // "3:16-18": verses in one chapter.
    ref = { book: book.id, chapter: c1, verseStart: v1, ...(c2 !== v1 ? { verseEnd: c2 } : {}) };
  } else if (c2 === c1) {
    ref = { book: book.id, chapter: c1, verseStart: v1, ...(v2 !== v1 ? { verseEnd: v2 } : {}) };
  } else {
    ref = { book: book.id, chapter: c1, verseStart: v1, chapterEnd: c2, verseEnd: v2 };
  }
  return valid(book, ref) ? ref : null;
}

function valid(book: Book, r: BibleRef) {
  const lastChapter = r.chapterEnd ?? r.chapter;
  if (r.chapter < 1 || r.chapter > book.chapters || lastChapter > book.chapters || lastChapter < r.chapter) return false;
  for (const v of [r.verseStart, r.verseEnd]) if (v !== undefined && (v < 1 || v > maxVerse)) return false;
  if (r.chapterEnd === undefined && r.verseStart !== undefined && r.verseEnd !== undefined && r.verseEnd < r.verseStart) {
    return false;
  }
  return true;
}

/** Every reference in a line of text, in order. */
export function parseRefs(text: string): BibleRef[] {
  const refs: BibleRef[] = [];
  let book: Book | null = null;
  let lastChapter: number | null = null;
  let lastHadVerse = false;
  // Keep each separator so we know whether a bare number is a verse or a chapter.
  const parts = text
    .replace(/\s+(?:and|&)\s+/gi, ", ")
    .replace(/&/g, ",")
    .split(/([;,\n])/);
  let separator = ";";
  for (const part of parts) {
    if (part === ";" || part === "," || part === "\n") {
      separator = part === "," ? "," : ";";
      continue;
    }
    if (!part.trim()) continue;
    const found = splitBook(part);
    if (found.named) {
      book = found.book;
      lastChapter = null;
      lastHadVerse = false;
      if (!book) continue;
    }
    if (!book) continue;
    const spec = found.spec ? readSpec(found.spec) : null;
    if (found.spec && !spec) continue;
    const versesFollow = !found.named && separator === "," && lastHadVerse;
    const ref = toRef(book, spec, versesFollow, lastChapter);
    if (!ref) continue;
    refs.push(ref);
    lastChapter = ref.chapterEnd ?? ref.chapter;
    lastHadVerse = ref.verseStart !== undefined;
  }
  return refs;
}

/** The first reference in some text, or null. */
export function parseRef(text: string): BibleRef | null {
  return parseRefs(text)[0] ?? null;
}

/** "John 3:16–18", "1 Corinthians 13", "Genesis 1:1–2:3", "Psalm 23". */
export function formatRef(ref: BibleRef): string {
  const book = bookById.get(ref.book);
  if (!book) return "";
  const single = ref.chapterEnd === undefined || ref.chapterEnd === ref.chapter;
  const name = book.id === "Ps" && single ? "Psalm" : book.name;
  const oneChapter = book.chapters === 1;
  if (ref.verseStart === undefined) {
    if (oneChapter) return name;
    if (ref.chapter === 1 && ref.chapterEnd === book.chapters) return name;
    return single ? `${name} ${ref.chapter}` : `${name} ${ref.chapter}–${ref.chapterEnd}`;
  }
  const start = oneChapter ? `${ref.verseStart}` : `${ref.chapter}:${ref.verseStart}`;
  if (!single) return `${name} ${start}–${ref.chapterEnd}:${ref.verseEnd}`;
  return ref.verseEnd === undefined ? `${name} ${start}` : `${name} ${start}–${ref.verseEnd}`;
}

/** Each reference written out, joined with "; ". */
export function formatRefs(refs: BibleRef[]): string {
  return refs.map(formatRef).join("; ");
}
