import { describe, expect, it } from "vitest";
import { cardFileName, fitText, wrapLines } from "@/lib/share-card";

// A stand-in for canvas measuring: every character is half the font size wide.
const measureAt = (size: number) => (s: string) => s.length * size * 0.5;

describe("wrapLines", () => {
  it("fills each line without going over the width", () => {
    const lines = wrapLines("For God so loved the world", 60, (s) => s.length * 6);
    expect(lines).toEqual(["For God so", "loved the", "world"]);
    for (const l of lines) expect(l.length * 6).toBeLessThanOrEqual(60);
  });

  it("keeps a word longer than the line on its own line", () => {
    expect(wrapLines("a Mahershalalhashbaz b", 30, (s) => s.length * 6)).toEqual(["a", "Mahershalalhashbaz", "b"]);
  });

  it("starts a new line at each line break", () => {
    expect(wrapLines("one\ntwo", 1000, (s) => s.length)).toEqual(["one", "two"]);
  });
});

describe("fitText", () => {
  const box = { width: 880, height: 900 };

  it("uses the largest size that fits a short verse", () => {
    const fit = fitText("Jesus wept.", box, measureAt);
    expect(fit.size).toBe(84);
    expect(fit.lines).toEqual(["Jesus wept."]);
  });

  it("steps down for a long verse and still fits the box", () => {
    const verse =
      "For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.";
    const fit = fitText(verse, box, measureAt);
    expect(fit.size).toBeLessThan(84);
    expect(fit.lines.length * fit.lineHeight).toBeLessThanOrEqual(box.height);
    for (const l of fit.lines) expect(measureAt(fit.size)(l)).toBeLessThanOrEqual(box.width);
    expect(fit.lines.join(" ")).toBe(verse);
  });

  it("cuts very long text short with an ellipsis rather than overflowing", () => {
    const long = Array(400).fill("word").join(" ");
    const fit = fitText(long, box, measureAt);
    expect(fit.lines.length * fit.lineHeight).toBeLessThanOrEqual(box.height);
    expect(fit.lines.at(-1)!.endsWith("…")).toBe(true);
  });
});

it("names the file after the reference", () => {
  expect(cardFileName("John 3:16")).toBe("john-3-16.png");
  expect(cardFileName("1 Corinthians 13:4-7")).toBe("1-corinthians-13-4-7.png");
  expect(cardFileName("—")).toBe("verse.png");
});
