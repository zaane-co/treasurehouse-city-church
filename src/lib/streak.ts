import { isDay } from "@/lib/devotionals";

/**
 * A person's reading streak, as finish_devotional() and my_reading_streak() return it (roadmap
 * 1.9). The rules are in supabase/migrations/20261226300300_devotional_streaks.sql.
 */
export type Streak = {
  /** Days in a row up to now. Today counts once it is read, and doesn't break it before then. */
  current: number;
  longest: number;
  readToday: boolean;
  /** The days read in the last two weeks, YYYY-MM-DD. */
  days: string[];
};

export const noStreak: Streak = { current: 0, longest: 0, readToday: false, days: [] };

const count = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v > 0 ? v : 0);

export function parseStreak(data: unknown): Streak {
  if (!data || typeof data !== "object") return noStreak;
  const d = data as Record<string, unknown>;
  return {
    current: count(d.current),
    longest: count(d.longest),
    readToday: d.read_today === true,
    days: Array.isArray(d.days) ? d.days.filter((x): x is string => typeof x === "string" && isDay(x)) : [],
  };
}

/** "1 day" is a start, not a row. */
export const streakLabel = (days: number) => (days === 1 ? "1 day" : `${days} days in a row`);

/** The end of a devotional has to be on screen after at least this long: a quick scroll isn't reading. */
export const readingSeconds = (minutes: number) => Math.max(15, Math.round(minutes * 60 * 0.25));
