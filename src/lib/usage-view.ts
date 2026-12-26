import { addDays } from "@/lib/devotionals";

/**
 * The Usage page (roadmap 0.20, P21): how members use the app, for Super Admins. The figures come
 * from kpi_daily (one row per Lagos day) and kpi_snapshot (where things stand today).
 */

export type KpiDay = {
  day: string;
  active_people: number;
  app_opens: number;
  installs: number;
  devotionals_opened: number;
  devotionals_finished: number;
  unexpected_signouts: number;
  admin_page_views: number;
  devotional_readers?: number;
};

export type KpiSnapshot = {
  people_with_login: number;
  people_with_push: number;
  push_opt_in_rate: number | null;
  people_installed: number;
  install_rate: number | null;
  readers_today: number;
  readers_last_7_days: number;
  people_on_streak: number;
  average_streak: number;
};

export const usageRanges = [7, 30, 90] as const;
export type UsageRange = (typeof usageRanges)[number];

export function usageRange(value: string | undefined): UsageRange {
  const n = Number(value);
  return (usageRanges as readonly number[]).includes(n) ? (n as UsageRange) : 30;
}

/** The first and last day of a range ending today. */
export function rangeDays(range: UsageRange, today: string): { from: string; to: string } {
  return { from: addDays(today, -(range - 1)), to: today };
}

/** Every day in the range, with zeros for days the database didn't return. */
export function fillDays(rows: KpiDay[], from: string, to: string): KpiDay[] {
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const out: KpiDay[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    out.push(
      byDay.get(d) ?? {
        day: d,
        active_people: 0,
        app_opens: 0,
        installs: 0,
        devotionals_opened: 0,
        devotionals_finished: 0,
        unexpected_signouts: 0,
        admin_page_views: 0,
        devotional_readers: 0,
      },
    );
  }
  return out;
}

/** Totals and daily averages over the range. */
export function summarise(days: KpiDay[]) {
  const sum = (pick: (d: KpiDay) => number) => days.reduce((n, d) => n + (pick(d) || 0), 0);
  const count = Math.max(1, days.length);
  const readers = sum((d) => d.devotional_readers ?? 0);
  const opened = sum((d) => d.devotionals_opened);
  const finished = sum((d) => d.devotionals_finished);
  return {
    averageReaders: Math.round((readers / count) * 10) / 10,
    averageActive: Math.round((sum((d) => d.active_people) / count) * 10) / 10,
    opened,
    finished,
    /** Of devotionals opened, how many were read to the end. Null with none opened. */
    finishRate: opened > 0 ? Math.min(1, finished / opened) : null,
    installs: sum((d) => d.installs),
    unexpectedSignouts: sum((d) => d.unexpected_signouts),
    appOpens: sum((d) => d.app_opens),
  };
}

/** 0.4567 → "46%"; null → "–". */
export function percent(rate: number | null | undefined): string {
  return rate == null || !Number.isFinite(rate) ? "–" : `${Math.round(rate * 100)}%`;
}

/** A round number at or above `max` for the top of a chart, and the steps under it. */
export function niceScale(max: number): { top: number; ticks: number[] } {
  if (!(max > 0)) return { top: 4, ticks: [0, 1, 2, 3, 4] };
  const rough = max / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= rough && Number.isInteger(s)) ?? Math.ceil(rough);
  const top = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let t = 0; t <= top; t += step) ticks.push(t);
  return { top, ticks };
}

/** "Mon 21 Dec" for a Lagos day. */
export function shortDay(day: string, withWeekday = true): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", {
    ...(withWeekday ? { weekday: "short" } : {}),
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}
