import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { isDay, lagosToday } from "@/lib/devotionals";
import { searchFilter, searchWords } from "@/lib/devotional-search";
import { devotionalColumns, toDevotionalView, type DevotionalRow, type DevotionalView } from "@/lib/devotional-view";

/*
 * Devotional reads for the member app (roadmap 1.6), as the signed-in person. Members can only
 * read approved devotionals dated today or earlier; staff can read every row, so the same limits
 * are always applied here too: staff opening /app see exactly what members see.
 */

/** One day's devotional, or null when there isn't one (or the day is still to come). */
export const devotionalOn = cache(async (day: string): Promise<DevotionalView | null> => {
  if (!isDay(day) || day > lagosToday()) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("devotionals")
    .select(devotionalColumns)
    .eq("status", "approved")
    .eq("devotional_date", day)
    .maybeSingle();
  return data ? toDevotionalView(data as DevotionalRow) : null;
});

/** Today's devotional or, when today has none yet, the latest one before it. */
export const latestDevotional = cache(async (): Promise<DevotionalView | null> => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("devotionals")
    .select(devotionalColumns)
    .eq("status", "approved")
    .lte("devotional_date", lagosToday())
    .order("devotional_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ? toDevotionalView(data as DevotionalRow) : null;
});

export type DevotionalListItem = { date: string; title: string; verseRef?: string };

/** The latest released days in full, for the phone to keep (1.6). Fails loudly: an error isn't "none". */
export async function releasedDevotionals(limit = 14): Promise<DevotionalView[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("devotionals")
    .select(devotionalColumns)
    .eq("status", "approved")
    .lte("devotional_date", lagosToday())
    .order("devotional_date", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return ((data ?? []) as DevotionalRow[]).map(toDevotionalView);
}

/**
 * Released devotionals, newest first: the recent ones, or with `search` those holding every word
 * typed, from the whole archive.
 */
export async function pastDevotionals({ search = "", limit = 60 }: { search?: string; limit?: number } = {}): Promise<DevotionalListItem[]> {
  const words = searchWords(search);
  if (search.trim() && words.length === 0) return [];
  const supabase = await createClient();
  let query = supabase
    .from("devotionals")
    .select("devotional_date, topic, memory_verse_ref")
    .eq("status", "approved")
    .lte("devotional_date", lagosToday());
  for (const word of words) query = query.or(searchFilter(word));
  const { data } = await query.order("devotional_date", { ascending: false }).limit(limit);
  return (data ?? []).map((r) => ({
    date: r.devotional_date as string,
    title: (r.topic as string).trim(),
    verseRef: (r.memory_verse_ref as string | null) ?? undefined,
  }));
}

/** The days either side that have a devotional, for previous and next links. */
export async function neighbours(day: string): Promise<{ previous?: string; next?: string }> {
  const supabase = await createClient();
  const today = lagosToday();
  const [prev, next] = await Promise.all([
    supabase
      .from("devotionals")
      .select("devotional_date")
      .eq("status", "approved")
      .lt("devotional_date", day)
      .order("devotional_date", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("devotionals")
      .select("devotional_date")
      .eq("status", "approved")
      .gt("devotional_date", day)
      .lte("devotional_date", today)
      .order("devotional_date", { ascending: true })
      .limit(1)
      .maybeSingle(),
  ]);
  return {
    previous: (prev.data?.devotional_date as string | undefined) ?? undefined,
    next: (next.data?.devotional_date as string | undefined) ?? undefined,
  };
}
