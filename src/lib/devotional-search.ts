/** Searching past devotionals (roadmap 1.6): every word has to appear somewhere in the devotional. */

const columns = ["topic", "memory_verse_ref", "memory_verse_text", "bible_reading", "exhortation", "prayer_point", "further_reading"];
const MAX_WORDS = 6;
// "1 Peter", "2 Cor": the number belongs to the book after it.
const numberedBook = /^(sam|kin|kgs|chr|cor|the|tim|pet|jn|joh)/;

/**
 * Splits what was typed into the words to look for. Numbers stay with their book, so "John 3:16"
 * and "1 Peter 2" are each looked for as one piece. Punctuation that means something in a
 * database search is dropped here.
 */
export function searchWords(query: string): string[] {
  const parts = query
    .slice(0, 100)
    .toLowerCase()
    .replace(/[‘’`]/g, "'")
    .replace(/[^\p{L}\p{N}':\-\s]/gu, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^[':-]+|[':-]+$/g, ""))
    .filter(Boolean);
  const bookNumber = (i: number) => /^[1-3]$/.test(parts[i] ?? "") && numberedBook.test(parts[i + 1] ?? "");
  const words: string[] = [];
  parts.forEach((part, i) => {
    const number = /^\d/.test(part);
    const joins = bookNumber(i - 1) || (number && words.length > 0 && !bookNumber(i));
    if (joins) words[words.length - 1] += ` ${part}`;
    else if (number || part.length > 1) words.push(part);
  });
  return words.slice(0, MAX_WORDS);
}

/** One word as a PostgREST `or` filter over every part of a devotional. */
export function searchFilter(word: string) {
  // "_" stands for any one character, so "God's" also finds text written with a curly apostrophe.
  const pattern = `%${word.replace(/'/g, "_")}%`;
  return columns.map((c) => `${c}.ilike."${pattern}"`).join(",");
}
