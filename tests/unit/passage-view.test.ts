import { describe, expect, it } from "vitest";
import { chapterGroups, panelRefs, passageText, savedTranslation } from "@/lib/passage-view";

describe("savedTranslation", () => {
  it("keeps a known choice and falls back to the KJV", () => {
    expect(savedTranslation("web")).toBe("web");
    expect(savedTranslation("kjv")).toBe("kjv");
    expect(savedTranslation("niv")).toBe("kjv");
    expect(savedTranslation(null)).toBe("kjv");
  });
});

describe("chapterGroups", () => {
  it("starts a new group where the chapter changes", () => {
    const groups = chapterGroups([
      { chapter: 1, verse: 31, text: "a" },
      { chapter: 2, verse: 1, text: "b" },
      { chapter: 2, verse: 2, text: "c" },
    ]);
    expect(groups.map((g) => [g.chapter, g.verses.length])).toEqual([
      [1, 1],
      [2, 2],
    ]);
  });

  it("is empty for no verses", () => {
    expect(chapterGroups([])).toEqual([]);
  });
});

it("writes the passage out with verse numbers and the translation", () => {
  expect(
    passageText("John 3:16–17", [
      { chapter: 3, verse: 16, text: "For God so loved the world." },
      { chapter: 3, verse: 17, text: "For God sent not his Son." },
    ], "KJV"),
  ).toBe("John 3:16–17 (KJV)\n16 For God so loved the world. 17 For God sent not his Son.");
});

describe("panelRefs", () => {
  it("reads each part, at most six, and nothing from ordinary words", () => {
    expect(panelRefs("Rom 8:28; 12:1-2").map((r) => [r.book, r.chapter])).toEqual([["Rom", 8], ["Rom", 12]]);
    expect(panelRefs("Ps 1; 2; 3; 4; 5; 6; 7; 8")).toHaveLength(6);
    expect(panelRefs("Read with your family")).toEqual([]);
  });
});
