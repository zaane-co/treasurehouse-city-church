import { describe, expect, it } from "vitest";
import { fillDays, niceScale, percent, rangeDays, shortDay, summarise, usageRange, type KpiDay } from "@/lib/usage-view";

const day = (d: string, over: Partial<KpiDay> = {}): KpiDay => ({
  day: d,
  active_people: 0,
  app_opens: 0,
  installs: 0,
  devotionals_opened: 0,
  devotionals_finished: 0,
  unexpected_signouts: 0,
  admin_page_views: 0,
  devotional_readers: 0,
  ...over,
});

it("reads the range, defaulting to 30 days", () => {
  expect(usageRange("7")).toBe(7);
  expect(usageRange("90")).toBe(90);
  expect(usageRange("365")).toBe(30);
  expect(usageRange(undefined)).toBe(30);
  expect(rangeDays(7, "2026-12-26")).toEqual({ from: "2026-12-20", to: "2026-12-26" });
});

it("fills in days with nothing recorded", () => {
  const days = fillDays([day("2026-12-25", { active_people: 4 })], "2026-12-24", "2026-12-26");
  expect(days.map((d) => [d.day, d.active_people])).toEqual([
    ["2026-12-24", 0],
    ["2026-12-25", 4],
    ["2026-12-26", 0],
  ]);
});

describe("summarise", () => {
  it("adds up the range and averages per day", () => {
    const s = summarise([
      day("2026-12-25", { devotional_readers: 3, active_people: 10, devotionals_opened: 8, devotionals_finished: 6, installs: 1 }),
      day("2026-12-26", { devotional_readers: 4, active_people: 11, devotionals_opened: 2, devotionals_finished: 2, unexpected_signouts: 1 }),
    ]);
    expect(s).toMatchObject({ averageReaders: 3.5, averageActive: 10.5, opened: 10, finished: 8, finishRate: 0.8, installs: 1, unexpectedSignouts: 1 });
  });

  it("has no finish rate when nothing was opened, and handles an empty range", () => {
    expect(summarise([]).finishRate).toBeNull();
    expect(summarise([]).averageReaders).toBe(0);
  });
});

it("formats rates", () => {
  expect(percent(0.4567)).toBe("46%");
  expect(percent(1)).toBe("100%");
  expect(percent(null)).toBe("–");
});

describe("niceScale", () => {
  it("rounds the top up to a tidy step", () => {
    expect(niceScale(37)).toEqual({ top: 40, ticks: [0, 10, 20, 30, 40] });
    expect(niceScale(7)).toEqual({ top: 8, ticks: [0, 2, 4, 6, 8] });
    expect(niceScale(230)).toEqual({ top: 300, ticks: [0, 100, 200, 300] });
  });

  it("still draws an axis with nothing to show", () => {
    expect(niceScale(0)).toEqual({ top: 4, ticks: [0, 1, 2, 3, 4] });
    expect(niceScale(1).top).toBeGreaterThanOrEqual(1);
  });
});

it("labels days", () => {
  expect(shortDay("2026-12-21")).toBe("Mon 21 Dec");
  expect(shortDay("2026-12-21", false)).toBe("21 Dec");
});
