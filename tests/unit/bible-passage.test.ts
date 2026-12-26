import { describe, expect, it } from "vitest";
import { fetchBook, fetchPassage, isTranslation, verseWords, versesFrom, type Verse } from "@/lib/bible/passage";
import { parseRef } from "@/lib/bible/ref";

const stub = (data: unknown, error: { message: string } | null = null) => {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  return {
    calls,
    rpc: (fn: string, args: Record<string, unknown>) => {
      calls.push({ fn, args });
      return Promise.resolve({ data, error });
    },
  };
};

describe("reading passages (1.5)", () => {
  it("asks the database for exactly the reference's verses", async () => {
    const client = stub([{ book: "Gen", chapter: 1, verse: 1, text: "In the beginning" }]);
    const passage = await fetchPassage(client, "kjv", parseRef("Gen 1:1-2:3")!);
    expect(client.calls[0]).toEqual({
      fn: "bible_passage",
      args: { p_translation: "kjv", p_book: "Gen", p_chapter: 1, p_verse_start: 1, p_chapter_end: 2, p_verse_end: 3 },
    });
    expect(passage.title).toBe("Genesis 1:1–2:3");
    expect(passage.verses).toEqual([{ chapter: 1, verse: 1, text: "In the beginning" }]);
  });

  it("sends nulls for a whole chapter", async () => {
    const client = stub([]);
    await fetchPassage(client, "web", parseRef("Ps 23")!);
    expect(client.calls[0].args).toEqual({
      p_translation: "web", p_book: "Ps", p_chapter: 23, p_verse_start: null, p_chapter_end: null, p_verse_end: null,
    });
  });

  it("passes a failure on", async () => {
    await expect(fetchPassage(stub(null, { message: "offline" }), "kjv", parseRef("Jn 3:16")!)).rejects.toThrow("offline");
  });

  it("reads a whole book", async () => {
    const verses = await fetchBook(stub({ verses: [[1, 1, "a"], [1, 2, "b"]] }), "kjv", "Jude");
    expect(verses).toEqual([{ chapter: 1, verse: 1, text: "a" }, { chapter: 1, verse: 2, text: "b" }]);
    expect(await fetchBook(stub(null), "kjv", "Jude")).toEqual([]);
  });

  it("picks a reference out of a saved book", () => {
    const book: Verse[] = [];
    for (let c = 1; c <= 3; c++) for (let v = 1; v <= 30; v++) book.push({ chapter: c, verse: v, text: `${c}:${v}` });
    const pick = (ref: string) => versesFrom(book, parseRef(`Gen ${ref}`)!).map((v) => v.text);
    expect(pick("2:5")).toEqual(["2:5"]);
    expect(pick("2:5-7")).toEqual(["2:5", "2:6", "2:7"]);
    expect(pick("2")).toHaveLength(30);
    expect(pick("1:29-2:2")).toEqual(["1:29", "1:30", "2:1", "2:2"]);
    expect(pick("2-3")).toHaveLength(60);
  });

  it("knows its translations", () => {
    expect(isTranslation("kjv")).toBe(true);
    expect(isTranslation("web")).toBe(true);
    expect(isTranslation("niv")).toBe(false);
    expect(isTranslation("toString")).toBe(false);
  });

  it("runs a memory verse's words together without verse numbers", () => {
    const v = (verse: number, text: string) => ({ chapter: 40, verse, text });
    expect(verseWords([{ verses: [v(31, "But they that wait upon the LORD")] }])).toBe("But they that wait upon the LORD");
    expect(verseWords([{ verses: [v(30, " Even the youths shall faint, "), v(31, "But they that wait")] }])).toBe(
      "Even the youths shall faint, But they that wait",
    );
    expect(verseWords([{ verses: [v(1, "a")] }, { verses: [v(5, "b")] }])).toBe("a b");
    expect(verseWords([{ verses: [] }])).toBeNull();
  });
});
