// Daily devotionals (roadmap 1.3). Plain rules shared by the dashboard's pages, its form and its
// actions; the same rules are enforced in supabase/migrations/20261226300000_devotionals.sql.
// Days are "YYYY-MM-DD" strings, and "today" is always the day in Lagos.

export { lagosToday } from "@/lib/member-details";

/** Members see an approved devotional from midnight, Lagos time, on its date. */
export type DevotionalStatus = "draft" | "review" | "approved";

export function isDevotionalStatus(value: unknown): value is DevotionalStatus {
  return value === "draft" || value === "review" || value === "approved";
}

/** What a writer fills in. Empty fields are empty strings, never null. */
export type DevotionalValues = {
  /** Empty for a library devotional, which has no date. */
  date: string;
  topic: string;
  memoryVerseRef: string;
  memoryVerseText: string;
  bibleReading: string;
  exhortation: string;
  prayerPoint: string;
  furtherReading: string;
};

export type DevotionalErrors = Partial<Record<keyof DevotionalValues, string>>;

/** Longest text the database accepts for each field. */
export const devotionalLimits = {
  topic: 150,
  memoryVerseRef: 100,
  memoryVerseText: 1000,
  bibleReading: 200,
  exhortation: 20000,
  prayerPoint: 3000,
  furtherReading: 500,
} as const;

/** Fewer days than this ready in a row, and the dashboard warns (P7). */
export const READY_TARGET_DAYS = 14;

export function devotionalFromForm(form: FormData): DevotionalValues {
  const get = (key: string) => {
    const value = form.get(key);
    // Browsers send line breaks as \r\n, which would count twice against the limits.
    return typeof value === "string" ? value.replace(/\r\n?/g, "\n").trim() : "";
  };
  return {
    date: get("date"),
    topic: get("topic"),
    memoryVerseRef: get("memory_verse_ref"),
    memoryVerseText: get("memory_verse_text"),
    bibleReading: get("bible_reading"),
    exhortation: get("exhortation"),
    prayerPoint: get("prayer_point"),
    furtherReading: get("further_reading"),
  };
}

/**
 * A draft needs only a date and a topic. Anything going for approval must be complete. A library
 * devotional (1.4) is the same without the date.
 */
export function validateDevotional(v: DevotionalValues, target: DevotionalStatus, library = false): DevotionalErrors {
  const errors: DevotionalErrors = {};
  if (!library && !isDay(v.date)) errors.date = "Choose a date.";
  if (!v.topic) errors.topic = "Add a topic.";
  if (target !== "draft") {
    if (!v.memoryVerseRef) errors.memoryVerseRef = "Add the memory verse reference.";
    if (!v.memoryVerseText) errors.memoryVerseText = "Add the words of the memory verse.";
    if (!v.bibleReading) errors.bibleReading = "Add the Bible reading.";
    if (!v.exhortation) errors.exhortation = "Add the exhortation.";
    if (!v.prayerPoint) errors.prayerPoint = "Add a prayer point or declaration.";
  }
  for (const [key, max] of Object.entries(devotionalLimits) as [keyof typeof devotionalLimits, number][]) {
    if (v[key].length > max) errors[key] = `Keep this under ${max.toLocaleString("en-GB")} characters.`;
  }
  return errors;
}

export type DevotionalState = "draft" | "review" | "scheduled" | "published" | "ready";

/** What staff see: approved is scheduled until its date, then published. In the library it's ready. */
export function devotionalState(status: DevotionalStatus, date: string | null, today: string): DevotionalState {
  if (status !== "approved") return status;
  if (!date) return "ready";
  return date <= today ? "published" : "scheduled";
}

export const devotionalStateLabels: Record<DevotionalState, string> = {
  draft: "Draft",
  review: "In review",
  scheduled: "Scheduled",
  published: "Published",
  ready: "Ready to use",
};

/** A library devotional isn't used again until this long after its last day. */
export function libraryReadyAgain(lastUsed: string | null | undefined, today: string) {
  if (!lastUsed) return null;
  const year = Number(lastUsed.slice(0, 4)) + 1;
  // 29 February has no match a year later.
  const day = lastUsed.endsWith("-02-29") ? `${year}-03-01` : `${year}${lastUsed.slice(4)}`;
  return day > today ? day : null;
}

// Days -----------------------------------------------------------------------------------------
// Worked out in UTC, so the server's own timezone never shifts a date.

const utc = (day: string) => new Date(`${day}T00:00:00Z`);
const iso = (date: Date) => date.toISOString().slice(0, 10);

export function isDay(value: string | null | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = utc(value);
  return !Number.isNaN(date.getTime()) && iso(date) === value;
}

export function addDays(day: string, days: number) {
  const date = utc(day);
  date.setUTCDate(date.getUTCDate() + days);
  return iso(date);
}

export function formatDay(day: string, options: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long", year: "numeric" }) {
  return utc(day).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
}

/** "2026-12" from a query string, or the month `today` is in. */
export function monthOf(value: string | undefined, today: string) {
  return value && isDay(`${value}-01`) ? value : today.slice(0, 7);
}

export function shiftMonth(month: string, by: number) {
  const date = utc(`${month}-01`);
  date.setUTCMonth(date.getUTCMonth() + by);
  return iso(date).slice(0, 7);
}

/** Every day shown on a month's calendar: whole weeks, Sunday first. */
export function calendarDays(month: string) {
  const first = `${month}-01`;
  const last = addDays(`${shiftMonth(month, 1)}-01`, -1);
  const start = addDays(first, -utc(first).getUTCDay());
  const end = addDays(last, 6 - utc(last).getUTCDay());
  const days: string[] = [];
  for (let day = start; day <= end; day = addDays(day, 1)) days.push(day);
  return days;
}

/** The first day from `from` onwards that isn't in `taken`. */
export function firstFreeDay(from: string, taken: Iterable<string>) {
  const used = new Set(taken);
  let day = from;
  while (used.has(day)) day = addDays(day, 1);
  return day;
}

/** How many days in a row are approved, starting today, and the first day that isn't. */
export function readiness(today: string, approvedDays: Iterable<string>) {
  const firstGap = firstFreeDay(today, approvedDays);
  return { firstGap, readyDays: Math.round((utc(firstGap).getTime() - utc(today).getTime()) / 86_400_000) };
}
