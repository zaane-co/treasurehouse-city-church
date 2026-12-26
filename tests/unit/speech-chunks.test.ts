import { describe, expect, it } from "vitest";
import { speechChunks } from "@/lib/speech-chunks";

describe("speechChunks", () => {
  it("keeps short sentences of a paragraph together", () => {
    expect(speechChunks("Be still. Know that I am God.")).toEqual(["Be still. Know that I am God."]);
  });

  it("starts a new piece for each paragraph", () => {
    expect(speechChunks("First part.\n\nSecond part.")).toEqual(["First part.", "Second part."]);
  });

  it("never makes a piece longer than the limit", () => {
    const text = Array.from({ length: 30 }, (_, i) => `Sentence number ${i} is here.`).join(" ");
    const chunks = speechChunks(text, 80);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(80);
    expect(chunks.join(" ")).toBe(text);
  });

  it("cuts one very long sentence at spaces", () => {
    const long = Array(60).fill("word").join(" ");
    const chunks = speechChunks(long, 50);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(50);
    expect(chunks.join(" ")).toBe(long);
  });

  it("ignores empty text", () => {
    expect(speechChunks("  \n\n  ")).toEqual([]);
  });
});
