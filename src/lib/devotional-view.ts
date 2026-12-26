/**
 * What the member app shows for one day's devotional (roadmap 1.6). The devotionals table
 * (1.3) is mapped into this shape, so the screens don't depend on column names.
 */
export type DevotionalView = {
  id: string;
  /** The day it is for, YYYY-MM-DD in Lagos time. */
  date: string;
  title: string;
  /** The verse printed at the top. */
  keyVerse?: { text: string; reference: string };
  /** The passage to read, as a reference such as "John 3:1-21". */
  reading?: string;
  /** The message; a blank line starts a new paragraph. */
  body: string;
  prayer?: string;
  /** More passages to read, such as "Romans 8; Psalm 23". */
  furtherReading?: string;
  /** The voice file, once there is one for the words as they are now. */
  audioUrl?: string;
};

/** A row of public.devotionals, as the member app reads it. */
export type DevotionalRow = {
  id: string;
  devotional_date: string;
  topic: string;
  memory_verse_ref: string | null;
  memory_verse_text: string | null;
  bible_reading: string | null;
  exhortation: string | null;
  prayer_point: string | null;
  further_reading: string | null;
  audio_url: string | null;
};

export const devotionalColumns =
  "id, devotional_date, topic, memory_verse_ref, memory_verse_text, bible_reading, exhortation, prayer_point, further_reading, audio_url";

const filled = (v: string | null | undefined) => (v && v.trim() ? v.trim() : undefined);

export function toDevotionalView(row: DevotionalRow): DevotionalView {
  const verseText = filled(row.memory_verse_text);
  const verseRef = filled(row.memory_verse_ref);
  return {
    id: row.id,
    date: row.devotional_date,
    title: row.topic.trim(),
    keyVerse: verseText && verseRef ? { text: verseText, reference: verseRef } : undefined,
    reading: filled(row.bible_reading),
    body: row.exhortation ?? "",
    prayer: filled(row.prayer_point),
    furtherReading: filled(row.further_reading),
    audioUrl: filled(row.audio_url),
  };
}

/** Splits text into paragraphs on blank lines; single line breaks stay inside a paragraph. */
export function paragraphs(text: string | undefined): string[] {
  if (!text) return [];
  return text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean);
}

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** "Saturday 26 December" for a YYYY-MM-DD day. The day is a calendar date, so no time zone shifts it. */
export function dayLabel(date: string, opts: { year?: boolean } = {}): string {
  const m = DAY.exec(date);
  if (!m) return date;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12));
  return d.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(opts.year ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });
}

/** Roughly how long it takes to read, at 200 words a minute; never less than one minute. */
export function readingMinutes(d: Pick<DevotionalView, "body" | "prayer" | "keyVerse">): number {
  const words = [d.keyVerse?.text, d.body, d.prayer].join(" ").split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

/** The address of a day's devotional in the app. */
export function devotionalHref(date: string): string {
  return `/app/devotional/${date}`;
}
