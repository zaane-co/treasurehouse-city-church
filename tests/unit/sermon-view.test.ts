import { describe, expect, it } from "vitest";
import {
  clock,
  lengthLabel,
  parseTags,
  preachedLabel,
  progressOf,
  resumeFrom,
  sermonRow,
  toSermonView,
  validateSermon,
  type SermonValues,
} from "@/lib/sermon-view";

const values = (over: Partial<SermonValues> = {}): SermonValues => ({
  link: "https://youtu.be/dQw4w9WgXcQ",
  title: "Walking by faith",
  speaker: "Pastor Ade",
  series: "Faith",
  preachedOn: "2026-12-20",
  tags: "Faith, prayer",
  description: "",
  ...over,
});

describe("parseTags", () => {
  it("trims, lower-cases and drops repeats and empty parts", () => {
    expect(parseTags(" Faith, #Prayer,, faith ,\nHoly  Spirit")).toEqual(["faith", "prayer", "holy spirit"]);
    expect(parseTags("")).toEqual([]);
  });
});

describe("validateSermon", () => {
  it("accepts a filled-in form", () => {
    expect(validateSermon(values())).toEqual({});
  });

  it("asks for a YouTube link and a title", () => {
    const errors = validateSermon(values({ link: "", title: " " }));
    expect(errors.link).toMatch(/Paste/);
    expect(errors.title).toMatch(/title/);
  });

  it("refuses links that aren't YouTube videos", () => {
    expect(validateSermon(values({ link: "https://vimeo.com/76979871" })).link).toMatch(/isn't a YouTube/);
    expect(validateSermon(values({ link: "https://www.youtube.com/@church" })).link).toMatch(/isn't a YouTube/);
  });

  it("accepts a whole embed code", () => {
    const embed = '<iframe width="560" height="315" src="https://www.youtube.com/embed/dQw4w9WgXcQ?si=abc" title="YouTube video player"></iframe>';
    expect(validateSermon(values({ link: embed }))).toEqual({});
  });

  it("checks lengths, dates and tags", () => {
    const errors = validateSermon(
      values({ title: "x".repeat(201), preachedOn: "2026-13-40", tags: Array.from({ length: 11 }, (_, i) => `t${i}`).join(",") }),
    );
    expect(Object.keys(errors).sort()).toEqual(["preachedOn", "tags", "title"]);
    expect(validateSermon(values({ tags: "<script>" })).tags).toBeDefined();
  });
});

it("keeps only the video's id, never the pasted text", () => {
  const row = sermonRow(values({ link: '<iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"></iframe>', speaker: " " }), "published");
  expect(row).toMatchObject({ video_id: "dQw4w9WgXcQ", status: "published", speaker: null, tags: ["faith", "prayer"] });
  expect(JSON.stringify(row)).not.toContain("iframe");
});

it("turns a row into what the screens show", () => {
  const view = toSermonView({
    id: "s1",
    status: "published",
    title: "T",
    speaker: null,
    series: "Acts",
    tags: null,
    preached_on: "2026-12-20",
    description: null,
    video_id: "dQw4w9WgXcQ",
    duration_seconds: 3600,
    published_at: null,
  });
  expect(view).toMatchObject({ id: "s1", series: "Acts", tags: [], speaker: undefined, durationSeconds: 3600 });
  expect(view.video.embedUrl).toContain("youtube-nocookie.com/embed/dQw4w9WgXcQ");
});

describe("resumeFrom", () => {
  it("starts a few seconds before where the member stopped", () => {
    expect(resumeFrom({ position_seconds: 1200, duration_seconds: 3600, finished: false })).toBe(1197);
  });

  it("starts from the beginning when finished, barely begun, near the end or never watched", () => {
    expect(resumeFrom({ position_seconds: 3500, duration_seconds: 3600, finished: true })).toBe(0);
    expect(resumeFrom({ position_seconds: 10, duration_seconds: 3600, finished: false })).toBe(0);
    expect(resumeFrom({ position_seconds: 3590, duration_seconds: 3600, finished: false })).toBe(0);
    expect(resumeFrom(null)).toBe(0);
  });
});

it("shows how far through a sermon is", () => {
  expect(progressOf({ position_seconds: 900, duration_seconds: 3600, finished: false })).toBe(0.25);
  expect(progressOf({ position_seconds: 900, duration_seconds: null, finished: false })).toBeNull();
  expect(progressOf({ position_seconds: 3600, duration_seconds: 3600, finished: true })).toBeNull();
});

it("formats times and lengths", () => {
  expect(clock(65)).toBe("1:05");
  expect(clock(3725)).toBe("1:02:05");
  expect(lengthLabel(600)).toBe("10 min");
  expect(lengthLabel(3725)).toBe("1 hr 2 min");
  expect(lengthLabel(7200)).toBe("2 hr");
  expect(lengthLabel(null)).toBeNull();
  expect(preachedLabel("2026-12-20")).toBe("Sunday, 20 December 2026");
  expect(preachedLabel("nope")).toBeNull();
});
