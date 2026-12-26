/** The 66 books in Protestant order. `id` is the OSIS code, used in the database and in links. */
export type Book = {
  id: string;
  name: string;
  chapters: number;
  testament: "ot" | "nt";
  /** Short forms people write, besides any unique start of the name. Lower case, no dots or spaces. */
  aliases: string[];
};

const ot: [string, string, number, string[]][] = [
  ["Gen", "Genesis", 50, ["gn", "ge"]],
  ["Exod", "Exodus", 40, ["ex", "exo", "exd"]],
  ["Lev", "Leviticus", 27, ["lv", "le"]],
  ["Num", "Numbers", 36, ["nm", "nb", "nu"]],
  ["Deut", "Deuteronomy", 34, ["dt", "deu"]],
  ["Josh", "Joshua", 24, ["jos", "jsh"]],
  ["Judg", "Judges", 21, ["jdg", "jgs", "jdgs"]],
  ["Ruth", "Ruth", 4, ["rth", "ru"]],
  ["1Sam", "1 Samuel", 31, ["1sm", "1sa", "1s"]],
  ["2Sam", "2 Samuel", 24, ["2sm", "2sa", "2s"]],
  ["1Kgs", "1 Kings", 22, ["1kgs", "1ki", "1k", "1kg"]],
  ["2Kgs", "2 Kings", 25, ["2kgs", "2ki", "2k", "2kg"]],
  ["1Chr", "1 Chronicles", 29, ["1ch", "1chr", "1chron"]],
  ["2Chr", "2 Chronicles", 36, ["2ch", "2chr", "2chron"]],
  ["Ezra", "Ezra", 10, ["ezr"]],
  ["Neh", "Nehemiah", 13, ["ne"]],
  ["Esth", "Esther", 10, ["est", "es"]],
  ["Job", "Job", 42, ["jb"]],
  ["Ps", "Psalms", 150, ["ps", "psa", "pss", "psm", "pslm", "psalm"]],
  ["Prov", "Proverbs", 31, ["pr", "prv", "pro"]],
  ["Eccl", "Ecclesiastes", 12, ["ec", "ecc", "eccles", "qoh", "qoheleth"]],
  ["Song", "Song of Solomon", 8, ["song", "sos", "so", "sg", "songofsongs", "canticles", "cant", "ss"]],
  ["Isa", "Isaiah", 66, ["is"]],
  ["Jer", "Jeremiah", 52, ["je", "jr"]],
  ["Lam", "Lamentations", 5, ["la"]],
  ["Ezek", "Ezekiel", 48, ["ezk", "eze"]],
  ["Dan", "Daniel", 12, ["dn", "da"]],
  ["Hos", "Hosea", 14, ["ho"]],
  ["Joel", "Joel", 3, ["jl"]],
  ["Amos", "Amos", 9, ["am"]],
  ["Obad", "Obadiah", 1, ["ob", "obd"]],
  ["Jonah", "Jonah", 4, ["jnh", "jon"]],
  ["Mic", "Micah", 7, ["mi"]],
  ["Nah", "Nahum", 3, ["na"]],
  ["Hab", "Habakkuk", 3, ["hb"]],
  ["Zeph", "Zephaniah", 3, ["zep", "zp"]],
  ["Hag", "Haggai", 2, ["hg"]],
  ["Zech", "Zechariah", 14, ["zec", "zc"]],
  ["Mal", "Malachi", 4, ["ml"]],
];

const nt: [string, string, number, string[]][] = [
  ["Matt", "Matthew", 28, ["mt", "mat"]],
  ["Mark", "Mark", 16, ["mk", "mr", "mrk"]],
  ["Luke", "Luke", 24, ["lk", "luk"]],
  ["John", "John", 21, ["jn", "jhn", "joh"]],
  ["Acts", "Acts", 28, ["ac", "act"]],
  ["Rom", "Romans", 16, ["ro", "rm"]],
  ["1Cor", "1 Corinthians", 16, ["1co", "1cor"]],
  ["2Cor", "2 Corinthians", 13, ["2co", "2cor"]],
  ["Gal", "Galatians", 6, ["ga"]],
  ["Eph", "Ephesians", 6, ["ephes"]],
  ["Phil", "Philippians", 4, ["php", "phil", "pp"]],
  ["Col", "Colossians", 4, ["co"]],
  ["1Thess", "1 Thessalonians", 5, ["1th", "1thes", "1thess"]],
  ["2Thess", "2 Thessalonians", 3, ["2th", "2thes", "2thess"]],
  ["1Tim", "1 Timothy", 6, ["1ti", "1tm"]],
  ["2Tim", "2 Timothy", 4, ["2ti", "2tm"]],
  ["Titus", "Titus", 3, ["tit", "ti"]],
  ["Phlm", "Philemon", 1, ["phm", "philem", "phlm"]],
  ["Heb", "Hebrews", 13, ["he"]],
  ["Jas", "James", 5, ["jas", "jm"]],
  ["1Pet", "1 Peter", 5, ["1pe", "1pt", "1p"]],
  ["2Pet", "2 Peter", 3, ["2pe", "2pt", "2p"]],
  ["1John", "1 John", 5, ["1jn", "1jo", "1jhn", "1j"]],
  ["2John", "2 John", 1, ["2jn", "2jo", "2jhn", "2j"]],
  ["3John", "3 John", 1, ["3jn", "3jo", "3jhn", "3j"]],
  ["Jude", "Jude", 1, ["jud", "jd"]],
  ["Rev", "Revelation", 22, ["rv", "re", "revelations", "apocalypse"]],
];

export const books: Book[] = [
  ...ot.map(([id, name, chapters, aliases]) => ({ id, name, chapters, testament: "ot" as const, aliases })),
  ...nt.map(([id, name, chapters, aliases]) => ({ id, name, chapters, testament: "nt" as const, aliases })),
];

export const bookById = new Map(books.map((b) => [b.id, b]));

/** "1 Corinthians" → "1corinthians"; the form every alias and lookup uses. */
export const squash = (s: string) => s.toLowerCase().replace(/[.\s]/g, "");

const byAlias = new Map<string, Book>();
for (const b of books) {
  byAlias.set(squash(b.name), b);
  byAlias.set(b.id.toLowerCase(), b);
  for (const a of b.aliases) byAlias.set(a, b);
}

/**
 * Finds a book from what someone typed: an alias, or any start of the full name at least two
 * letters long that fits only one book ("Hab" yes, "Ju" no, since Judges and Jude both start so).
 */
export function findBook(typed: string): Book | null {
  const key = squash(typed);
  if (!key) return null;
  const known = byAlias.get(key);
  if (known) return known;
  const letters = key.replace(/^[1-3]/, "");
  if (letters.length < 2) return null;
  const matches = books.filter((b) => squash(b.name).startsWith(key));
  return matches.length === 1 ? matches[0] : null;
}
