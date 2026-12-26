// Loads the King James Version and the World English Bible (both public domain) into
// public.bible_verses (roadmap 1.5). The text comes from eBible.org's verse-per-line files.
//
//   node --env-file=.env scripts/bible.mjs load                 download from eBible.org and load
//   node --env-file=.env scripts/bible.mjs load --from <dir>    use zips or .txt files already downloaded
//   node --env-file=.env scripts/bible.mjs check                count what is loaded
//   node scripts/bible.mjs dry [--from <dir>]                   read the text and count it, without the database
//
// Like scripts/db.mjs it talks to the database through the Supabase Management API, or to
// DATABASE_URL when that is set (CI, or a local `supabase start`). Loading again replaces the text,
// so it is safe to repeat. Never prints the token.
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { inflateRawSync } from "node:zlib";

const sources = {
  kjv: "https://ebible.org/Scriptures/eng-kjv_vpl.zip",
  web: "https://ebible.org/Scriptures/eng-web_vpl.zip",
};

/** eBible's verse-per-line book codes → our OSIS codes. The Apocrypha in the files is left out. */
const books = {
  GEN: "Gen", EXO: "Exod", LEV: "Lev", NUM: "Num", DEU: "Deut", JOS: "Josh", JDG: "Judg", RUT: "Ruth",
  "1SA": "1Sam", "2SA": "2Sam", "1KI": "1Kgs", "2KI": "2Kgs", "1CH": "1Chr", "2CH": "2Chr", EZR: "Ezra",
  NEH: "Neh", EST: "Esth", JOB: "Job", PSA: "Ps", PRO: "Prov", ECC: "Eccl", SOL: "Song", ISA: "Isa",
  JER: "Jer", LAM: "Lam", EZE: "Ezek", DAN: "Dan", HOS: "Hos", JOE: "Joel", AMO: "Amos", OBA: "Obad",
  JON: "Jonah", MIC: "Mic", NAH: "Nah", HAB: "Hab", ZEP: "Zeph", HAG: "Hag", ZEC: "Zech", MAL: "Mal",
  MAT: "Matt", MAR: "Mark", LUK: "Luke", JOH: "John", ACT: "Acts", ROM: "Rom", "1CO": "1Cor", "2CO": "2Cor",
  GAL: "Gal", EPH: "Eph", PHI: "Phil", COL: "Col", "1TH": "1Thess", "2TH": "2Thess", "1TI": "1Tim",
  "2TI": "2Tim", TIT: "Titus", PHM: "Phlm", HEB: "Heb", JAM: "Jas", "1PE": "1Pet", "2PE": "2Pet",
  "1JO": "1John", "2JO": "2John", "3JO": "3John", JUD: "Jude", REV: "Rev",
};

const direct = process.env.DATABASE_URL;
const token = process.env.SUPABASE_ACCESS_TOKEN;
const ref = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://x").hostname.split(".")[0];

let client;
async function query(sql) {
  if (!direct && (!token || !ref || ref === "x")) {
    throw new Error("Set SUPABASE_ACCESS_TOKEN and NEXT_PUBLIC_SUPABASE_URL in .env first (or DATABASE_URL).");
  }
  if (direct) {
    if (!client) {
      const { default: pg } = await import("pg");
      client = new pg.Client({ connectionString: direct });
      await client.connect();
    }
    const result = await client.query(sql);
    const last = Array.isArray(result) ? result[result.length - 1] : result;
    return last?.rows ?? [];
  }
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query: sql }),
    });
    if (res.ok) return res.json();
    if (attempt < 4 && (res.status === 429 || res.status >= 500)) {
      await new Promise((r) => setTimeout(r, attempt * 2000));
      continue;
    }
    throw new Error(`database query failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
  }
}

/** The one .txt file inside an eBible zip, read from the zip's central directory. */
function textFromZip(zip) {
  let end = zip.length - 22;
  while (end >= 0 && zip.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error("not a zip file");
  const count = zip.readUInt16LE(end + 10);
  let at = zip.readUInt32LE(end + 16);
  for (let i = 0; i < count; i++) {
    const method = zip.readUInt16LE(at + 10);
    const size = zip.readUInt32LE(at + 20);
    const nameLength = zip.readUInt16LE(at + 28);
    const extra = zip.readUInt16LE(at + 30);
    const comment = zip.readUInt16LE(at + 32);
    const local = zip.readUInt32LE(at + 42);
    const name = zip.toString("utf8", at + 46, at + 46 + nameLength);
    at += 46 + nameLength + extra + comment;
    if (!name.endsWith("_vpl.txt")) continue;
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const data = zip.subarray(start, start + size);
    return (method === 8 ? inflateRawSync(data) : data).toString("utf8");
  }
  throw new Error("no _vpl.txt file in the zip");
}

/** Lines like "JOH 3:16 For God so loved..." → verses of the 66 books, cleaned. */
export function readVerses(text) {
  const verses = [];
  for (const line of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const m = line.match(/^([1-3]?[A-Z]{2,3}) (\d+):(\d+) (.*)$/);
    if (!m || !books[m[1]]) continue;
    const words = m[4]
      .replace(/[[\]]/g, "") // the KJV's [brackets] mark words added in translation, printed in italics
      .replace(/\u00b6/g, "") // the KJV's paragraph marks
      .replace(/\u00a0/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!words) continue; // a verse some manuscripts leave out
    verses.push({ book: books[m[1]], chapter: Number(m[2]), verse: Number(m[3]), text: words });
  }
  return verses;
}

async function sourceText(translation, from) {
  if (from) {
    const files = await readdir(from, { recursive: true });
    const txt = files.find((f) => path.basename(f) === `eng-${translation}_vpl.txt`);
    if (txt) return readFile(path.join(from, txt), "utf8");
    const zip = files.find((f) => path.basename(f) === `eng-${translation}_vpl.zip`);
    if (zip) return textFromZip(await readFile(path.join(from, zip)));
    throw new Error(`no eng-${translation}_vpl.txt or .zip in ${from}`);
  }
  const res = await fetch(sources[translation]);
  if (!res.ok) throw new Error(`download failed for ${translation}: ${res.status}`);
  return textFromZip(Buffer.from(await res.arrayBuffer()));
}

async function versesOf(translation, from) {
  const verses = readVerses(await sourceText(translation, from));
  const bookCount = new Set(verses.map((v) => v.book)).size;
  if (bookCount !== 66 || verses.length < 31000) {
    throw new Error(`${translation}: expected 66 books and about 31,100 verses, got ${bookCount} and ${verses.length}`);
  }
  const top = verses.reduce((n, v) => Math.max(n, v.verse), 0);
  const longest = verses.reduce((n, v) => Math.max(n, v.text.length), 0);
  console.log(`${translation}: ${verses.length} verses in ${bookCount} books (highest verse number ${top}, longest verse ${longest} characters)`);
  return verses;
}

async function dry(from) {
  for (const translation of Object.keys(sources)) {
    const verses = await versesOf(translation, from);
    const john = verses.find((v) => v.book === "John" && v.chapter === 3 && v.verse === 16);
    console.log(`  John 3:16: ${john?.text}`);
  }
}

async function load(from) {
  for (const translation of Object.keys(sources)) {
    const verses = await versesOf(translation, from);
    console.log("  loading...");
    await query(`delete from public.bible_verses where translation = '${translation}'`);
    const batch = 1500;
    for (let i = 0; i < verses.length; i += batch) {
      const json = JSON.stringify(verses.slice(i, i + batch));
      if (json.includes("$bible$")) throw new Error("unexpected text in the source");
      await query(`insert into public.bible_verses (translation, book, chapter, verse, text)
        select '${translation}', v.book, v.chapter, v.verse, v.text
          from jsonb_to_recordset($bible$${json}$bible$::jsonb) as v(book text, chapter smallint, verse smallint, text text)
        on conflict (translation, book, chapter, verse) do update set text = excluded.text`);
      process.stdout.write(`  ${Math.min(i + batch, verses.length)}\r`);
    }
    console.log(`  done        `);
  }
  await check();
}

async function check() {
  const rows = await query(`select translation, count(*)::int as verses, count(distinct book)::int as books
                              from public.bible_verses group by translation order by translation`);
  for (const r of rows) console.log(`${r.translation}: ${r.verses} verses, ${r.books} books`);
  if (!rows.length) console.log("No Bible text loaded yet. Run: node --env-file=.env scripts/bible.mjs load");
}

const [command, ...args] = process.argv.slice(2);
const fromAt = args.indexOf("--from");
try {
  if (command === "load") await load(fromAt >= 0 ? args[fromAt + 1] : undefined);
  else if (command === "check") await check();
  else if (command === "dry") await dry(fromAt >= 0 ? args[fromAt + 1] : undefined);
  else {
    console.log("Usage: node --env-file=.env scripts/bible.mjs load [--from <dir>] | check");
    process.exitCode = 1;
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await client?.end();
}
