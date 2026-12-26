import { describe, expect, it } from "vitest";
import { dayLabel, devotionalHref, paragraphs, readingMinutes, toDevotionalView } from "@/lib/devotional-view";

describe("paragraphs", () => {
  it("splits on blank lines and keeps single line breaks inside a paragraph", () => {
    expect(paragraphs("One\nstill one\n\nTwo\r\n\r\n  \n\nThree  words ")).toEqual(["One\nstill one", "Two", "Three words"]);
  });

  it("gives nothing for empty text", () => {
    expect(paragraphs(undefined)).toEqual([]);
    expect(paragraphs("  \n\n ")).toEqual([]);
  });
});

describe("dayLabel", () => {
  it("names the day without shifting it across time zones", () => {
    expect(dayLabel("2026-12-26")).toBe("Saturday 26 December");
    expect(dayLabel("2027-01-01", { year: true })).toBe("Friday, 1 January 2027");
  });

  it("leaves anything that isn't a day alone", () => {
    expect(dayLabel("soon")).toBe("soon");
  });
});

describe("readingMinutes", () => {
  it("counts the verse, message and prayer at 200 words a minute", () => {
    const words = (n: number) => Array(n).fill("word").join(" ");
    expect(readingMinutes({ body: words(10) })).toBe(1);
    expect(readingMinutes({ body: words(500), prayer: words(80), keyVerse: { text: words(20), reference: "x" } })).toBe(3);
  });
});

it("links to a day's devotional", () => {
  expect(devotionalHref("2026-12-26")).toBe("/app/devotional/2026-12-26");
});

describe("toDevotionalView", () => {
  const row = {
    id: "d1",
    devotional_date: "2026-12-26",
    topic: " Grace for today ",
    memory_verse_ref: "Lamentations 3:22-23",
    memory_verse_text: "His compassions fail not. They are new every morning.",
    bible_reading: "Lamentations 3:19-33",
    exhortation: "One.\n\nTwo.",
    prayer_point: "Lord, renew me.",
    further_reading: null,
    audio_url: null,
  };

  it("maps the columns to what the screens show", () => {
    expect(toDevotionalView(row)).toEqual({
      id: "d1",
      date: "2026-12-26",
      title: "Grace for today",
      keyVerse: { text: "His compassions fail not. They are new every morning.", reference: "Lamentations 3:22-23" },
      reading: "Lamentations 3:19-33",
      body: "One.\n\nTwo.",
      prayer: "Lord, renew me.",
      furtherReading: undefined,
      audioUrl: undefined,
    });
  });

  it("passes on the voice file once there is one", () => {
    expect(toDevotionalView({ ...row, audio_url: "https://files.test/a.mp3" }).audioUrl).toBe("https://files.test/a.mp3");
    expect(toDevotionalView({ ...row, audio_url: null }).audioUrl).toBeUndefined();
  });

  it("leaves out a verse that has no text or no reference", () => {
    expect(toDevotionalView({ ...row, memory_verse_ref: " " }).keyVerse).toBeUndefined();
  });
});
