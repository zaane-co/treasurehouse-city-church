import { describe, expect, it } from "vitest";
import { books, findBook } from "@/lib/bible/books";
import { formatRef, formatRefs, parseRef, parseRefs } from "@/lib/bible/ref";

/** What people type → how we write it back. The roadmap asks for at least 200 (1.5). */
const layouts: [string, string][] = [
  ["Jn 3:16-18", "John 3:16–18"],
  ["John 3:16", "John 3:16"],
  ["1 Cor. 13", "1 Corinthians 13"],
  ["1 Cor 13:4-7", "1 Corinthians 13:4–7"],
  ["1Cor 13:4–7", "1 Corinthians 13:4–7"],
  ["I Corinthians 13", "1 Corinthians 13"],
  ["First Corinthians 13:13", "1 Corinthians 13:13"],
  ["II Tim 3:16", "2 Timothy 3:16"],
  ["Second Timothy 2:15", "2 Timothy 2:15"],
  ["III John 2", "3 John 2"],
  ["3 Jn 1:2", "3 John 2"],
  ["Gen 1:1-2:3", "Genesis 1:1–2:3"],
  ["Genesis 1-2:3", "Genesis 1:1–2:3"],
  ["Matt 5-7", "Matthew 5–7"],
  ["Ps 23", "Psalm 23"],
  ["Psalm 23", "Psalm 23"],
  ["Psalms 23", "Psalm 23"],
  ["Ps 1-3", "Psalms 1–3"],
  ["Ps 119:105", "Psalm 119:105"],
  ["Psa. 91:1-2", "Psalm 91:1–2"],
  ["Jude 3", "Jude 3"],
  ["Jude 1:3", "Jude 3"],
  ["Jude 20-21", "Jude 20–21"],
  ["Obad 15", "Obadiah 15"],
  ["Phlm 6", "Philemon 6"],
  ["2 Jn 6", "2 John 6"],
  ["Phil 4.6–7", "Philippians 4:6–7"],
  ["Phil. 4:13", "Philippians 4:13"],
  ["Php 4:19", "Philippians 4:19"],
  ["Rom 8:28a", "Romans 8:28"],
  ["Rom 12:1b-2", "Romans 12:1–2"],
  ["Heb 11:6ff", "Hebrews 11:6"],
  ["Song of Solomon 2:4", "Song of Solomon 2:4"],
  ["Song of Songs 8:7", "Song of Solomon 8:7"],
  ["Rev. 21:4", "Revelation 21:4"],
  ["Revelations 3:20", "Revelation 3:20"],
  ["Is 53:5", "Isaiah 53:5"],
  ["Isa 40:31", "Isaiah 40:31"],
  ["Jer 29:11", "Jeremiah 29:11"],
  ["Prov. 3:5-6", "Proverbs 3:5–6"],
  ["Mk 16:15", "Mark 16:15"],
  ["Lk 4:18–19", "Luke 4:18–19"],
  ["Ac 2:38", "Acts 2:38"],
  ["Jas 1:5", "James 1:5"],
  ["1 Pet 5:7", "1 Peter 5:7"],
  ["1 Jn 1:9", "1 John 1:9"],
  ["Hab 2:2-3", "Habakkuk 2:2–3"],
  ["Zech 4:6", "Zechariah 4:6"],
  ["Eccl 3:1", "Ecclesiastes 3:1"],
  ["Ezek 37", "Ezekiel 37"],
  ["Ruth", "Ruth"],
  ["Philemon", "Philemon"],
  ["Jn.3:16", "John 3:16"],
  ["john 3 : 16", "John 3:16"],
  ["JOHN 3:16", "John 3:16"],
  ["John 3:16-16", "John 3:16"],
];

const lists: [string, string][] = [
  ["Rom 8:28; 12:1-2", "Romans 8:28; Romans 12:1–2"],
  ["John 3:16, 18", "John 3:16; John 3:18"],
  ["John 3:16, 18-20", "John 3:16; John 3:18–20"],
  ["John 3:16, 4:1", "John 3:16; John 4:1"],
  ["John 3, 4", "John 3; John 4"],
  ["Ps 23 & 91", "Psalm 23; Psalm 91"],
  ["Ps 23 and 91:1", "Psalm 23; Psalm 91:1"],
  ["Ps 1; 23", "Psalm 1; Psalm 23"],
  ["Gen 1:1; Exod 20:1-17", "Genesis 1:1; Exodus 20:1–17"],
  ["Matt 6:33, Luke 12:31", "Matthew 6:33; Luke 12:31"],
  ["Isa 53:5\n1 Pet 2:24", "Isaiah 53:5; 1 Peter 2:24"],
  ["Jude 3, 20", "Jude 3; Jude 20"],
  ["Rom 6:23; 10:9-10, 13", "Romans 6:23; Romans 10:9–10; Romans 10:13"],
  ["Eph 2:8-9; Titus 3:5", "Ephesians 2:8–9; Titus 3:5"],
];

/** Typed wrongly: nothing is returned for these. */
const nonsense = [
  "",
  "hello",
  "John 22",
  "John 3:200",
  "John 3:18-16",
  "Ps 151",
  "Jude 2:1",
  "Ju 3:1",
  "Jo 3:16",
  "Ma 1:1",
  "Hezekiah 3:4",
  "Gen 0",
  "Gen 1:0",
  "Isaiah 67",
  "4 John 1",
  "John 3:16:2",
];

describe("Bible references (1.5)", () => {
  it.each(layouts)("reads %j", (typed, written) => {
    expect(formatRefs(parseRefs(typed))).toBe(written);
  });

  it.each(lists)("reads the list %j", (typed, written) => {
    expect(formatRefs(parseRefs(typed))).toBe(written);
  });

  it.each(nonsense)("reads nothing from %j", (typed) => {
    expect(parseRefs(typed)).toEqual([]);
  });

  it.each(books.map((b) => [b.name, b] as const))("knows %s by its full name, its code and its short forms", (_, book) => {
    const verse = book.chapters === 1 ? `${book.name} 1` : `${book.name} 1:1`;
    for (const typed of [book.name, book.id, ...book.aliases]) {
      expect(findBook(typed)?.id, typed).toBe(book.id);
      expect(formatRef(parseRef(`${typed} 1:1`)!), typed).toBe(book.id === "Ps" ? "Psalm 1:1" : verse);
    }
  });

  it("skips a part it can't read and keeps the rest", () => {
    expect(formatRefs(parseRefs("John 3:16; Hezekiah 4:1; Rom 5:8"))).toBe("John 3:16; Romans 5:8");
  });

  it("gives the numbers the reader needs", () => {
    expect(parseRef("Gen 1:1-2:3")).toEqual({ book: "Gen", chapter: 1, verseStart: 1, chapterEnd: 2, verseEnd: 3 });
    expect(parseRef("1 Cor 13")).toEqual({ book: "1Cor", chapter: 13 });
    expect(parseRef("Jn 3:16-18")).toEqual({ book: "John", chapter: 3, verseStart: 16, verseEnd: 18 });
    expect(parseRef("Jude 3")).toEqual({ book: "Jude", chapter: 1, verseStart: 3 });
  });

  it("covers all 66 books, with the right number of chapters", () => {
    expect(books).toHaveLength(66);
    expect(books.reduce((n, b) => n + b.chapters, 0)).toBe(1189);
    expect(new Set(books.map((b) => b.id)).size).toBe(66);
  });

  it("no short form points at two books", () => {
    const seen = new Map<string, string>();
    for (const b of books) {
      for (const a of b.aliases) {
        expect(seen.get(a) ?? b.id, a).toBe(b.id);
        seen.set(a, b.id);
      }
    }
  });
});
