import { parseVideo, videoFromSaved, type Video } from "@/lib/sermons/video";

/**
 * Sermons as the screens use them (roadmap 1.10): the admin form's checks, and what the member
 * app and the public /sermons page show. The database side is 20261226101900_sermons.sql.
 */

export const sermonColumns = "id, status, title, speaker, series, tags, preached_on, description, video_id, duration_seconds, published_at";

export type SermonStatus = "draft" | "published";

export type SermonRow = {
  id: string;
  status: string;
  title: string;
  speaker: string | null;
  series: string | null;
  tags: string[] | null;
  preached_on: string | null;
  description: string | null;
  video_id: string;
  duration_seconds: number | null;
  published_at: string | null;
};

export type SermonView = {
  id: string;
  status: SermonStatus;
  title: string;
  speaker?: string;
  series?: string;
  tags: string[];
  preachedOn?: string;
  description?: string;
  video: Video;
  durationSeconds?: number;
};

export function toSermonView(row: SermonRow): SermonView {
  return {
    id: row.id,
    status: row.status === "published" ? "published" : "draft",
    title: row.title,
    speaker: row.speaker ?? undefined,
    series: row.series ?? undefined,
    tags: row.tags ?? [],
    preachedOn: row.preached_on ?? undefined,
    description: row.description ?? undefined,
    video: videoFromSaved(row.video_id),
    durationSeconds: row.duration_seconds ?? undefined,
  };
}

/* ---------- The admin form ---------- */

export const sermonLimits = { title: 200, speaker: 120, series: 120, description: 5000, tags: 10, tag: 40 } as const;

export type SermonValues = {
  link: string;
  title: string;
  speaker: string;
  series: string;
  preachedOn: string;
  tags: string;
  description: string;
};

export type SermonErrors = Partial<Record<keyof SermonValues, string>>;

/** "Faith, healing,  Faith" → ["faith", "healing"]: trimmed, lower case, no repeats, as the database keeps them. */
export function parseTags(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(/[,\n]/)) {
    const tag = raw.trim().replace(/^#/, "").replace(/\s+/g, " ").toLowerCase();
    if (tag && !out.includes(tag)) out.push(tag);
  }
  return out;
}

const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

/** What's wrong with the form, field by field. An empty object means it can be saved. */
export function validateSermon(v: SermonValues): SermonErrors {
  const errors: SermonErrors = {};
  if (!v.link.trim()) errors.link = "Paste the sermon's YouTube link.";
  else if (!parseVideo(v.link)) errors.link = "That isn't a YouTube video link. Copy it from the video's Share button and paste it again.";
  if (!v.title.trim()) errors.title = "Give the sermon a title.";
  else if (v.title.trim().length > sermonLimits.title) errors.title = `Keep the title under ${sermonLimits.title} characters.`;
  if (v.speaker.trim().length > sermonLimits.speaker) errors.speaker = `Keep the speaker under ${sermonLimits.speaker} characters.`;
  if (v.series.trim().length > sermonLimits.series) errors.series = `Keep the series under ${sermonLimits.series} characters.`;
  if (v.preachedOn && !isDate(v.preachedOn)) errors.preachedOn = "Choose a date.";
  const tags = parseTags(v.tags);
  if (tags.length > sermonLimits.tags) errors.tags = `Use ${sermonLimits.tags} tags at most.`;
  else if (tags.some((t) => t.length > sermonLimits.tag || /[<>]/.test(t))) errors.tags = `Keep each tag short (under ${sermonLimits.tag} characters).`;
  if (v.description.trim().length > sermonLimits.description) errors.description = "The description is too long.";
  return errors;
}

/** The row to save, from checked values. Only the video's id is kept, never the pasted text. */
export function sermonRow(v: SermonValues, status: SermonStatus) {
  const video = parseVideo(v.link);
  if (!video) throw new Error("validate first");
  return {
    status,
    title: v.title.trim(),
    speaker: v.speaker.trim() || null,
    series: v.series.trim() || null,
    preached_on: v.preachedOn || null,
    tags: parseTags(v.tags),
    description: v.description.trim() || null,
    video_id: video.id,
  };
}

/* ---------- Watching ---------- */

export type Position = { position_seconds: number; duration_seconds: number | null; finished: boolean };

/**
 * Where to start playing: a few seconds before where the member stopped, so they catch the last
 * words again. From the start when they finished it or had barely begun.
 */
export function resumeFrom(p: Position | null | undefined): number {
  if (!p || p.finished || p.position_seconds < 15) return 0;
  if (p.duration_seconds && p.position_seconds >= p.duration_seconds - 30) return 0;
  return Math.max(0, p.position_seconds - 3);
}

/** How far through, 0 to 1, for the bar on a sermon card. Null when it hasn't been started. */
export function progressOf(p: Position | null | undefined): number | null {
  if (!p || p.finished || !p.duration_seconds || p.position_seconds < 15) return null;
  return Math.min(1, p.position_seconds / p.duration_seconds);
}

/** 3725 → "1:02:05", 65 → "1:05". */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** 3725 → "1 hr 2 min", 600 → "10 min". */
export function lengthLabel(seconds: number | null | undefined): string | null {
  if (!seconds) return null;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${Math.max(1, minutes)} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} hr ${m} min` : `${h} hr`;
}

/** "Sunday, 21 December 2026". */
export function preachedLabel(day: string | undefined): string | null {
  if (!day || !isDate(day)) return null;
  return new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${day}T12:00:00Z`),
  );
}
