import { cache } from "react";
import { createClient as createPublicClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { searchTerm } from "@/lib/actions";
import { sermonColumns, toSermonView, type Position, type SermonRow, type SermonView } from "@/lib/sermon-view";

/**
 * Reading published sermons (roadmap 1.10), for the member app and the public /sermons page.
 * Published rows are readable by anyone, signed in or not, so the same queries serve both.
 */

export async function publishedSermons({ series, q, limit = 60 }: { series?: string; q?: string; limit?: number } = {}): Promise<SermonView[]> {
  const supabase = await createClient();
  let query = supabase
    .from("sermons")
    .select(sermonColumns)
    .eq("status", "published")
    .order("preached_on", { ascending: false, nullsFirst: false })
    .order("published_at", { ascending: false })
    .limit(limit);
  if (series) query = query.eq("series", series);
  const term = searchTerm(q).slice(0, 80);
  if (term) query = query.or(`title.ilike.%${term}%,speaker.ilike.%${term}%,series.ilike.%${term}%`);
  const { data, error } = await query;
  if (error) console.error("[sermons] list failed", error.message);
  return ((data ?? []) as SermonRow[]).map(toSermonView);
}

export const publishedSermon = cache(async (id: string): Promise<SermonView | null> => {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("sermons").select(sermonColumns).eq("id", id).eq("status", "published").maybeSingle();
  return data ? toSermonView(data as SermonRow) : null;
});

/** Every series name in use, for the filter. */
export async function sermonSeries(): Promise<string[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("sermons").select("series").eq("status", "published").not("series", "is", null).limit(1000);
  return [...new Set((data ?? []).map((r) => r.series as string))].sort((a, b) => a.localeCompare(b));
}

/** The signed-in member's place in each of these sermons. */
export async function positionsFor(ids: string[]): Promise<Map<string, Position>> {
  if (ids.length === 0) return new Map();
  const supabase = await createClient();
  const { data } = await supabase
    .from("sermon_positions")
    .select("sermon_id, position_seconds, duration_seconds, finished")
    .in("sermon_id", ids.slice(0, 200));
  return new Map((data ?? []).map((p) => [p.sermon_id as string, p as Position]));
}

/** Sermons the member started and hasn't finished, most recent first. */
export async function continueWatching(limit = 4): Promise<{ sermon: SermonView; position: Position }[]> {
  const supabase = await createClient();
  const { data: started } = await supabase
    .from("sermon_positions")
    .select("sermon_id, position_seconds, duration_seconds, finished")
    .eq("finished", false)
    .gte("position_seconds", 15)
    .order("updated_at", { ascending: false })
    .limit(limit);
  if (!started?.length) return [];
  const { data: rows } = await supabase
    .from("sermons")
    .select(sermonColumns)
    .eq("status", "published")
    .in(
      "id",
      started.map((s) => s.sermon_id as string),
    );
  const byId = new Map(((rows ?? []) as SermonRow[]).map((r) => [r.id, toSermonView(r)]));
  return started.flatMap((p) => {
    const sermon = byId.get(p.sermon_id as string);
    return sermon ? [{ sermon, position: p as Position }] : [];
  });
}

/* ---------- The public website ---------- */

/**
 * A client with no sign-in, for the website's /sermons pages: published sermons are public, and
 * leaving cookies out lets those pages be cached and refreshed when a sermon is saved.
 */
function publicClient() {
  return createPublicClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function websiteSermons(limit = 60): Promise<SermonView[]> {
  const { data, error } = await publicClient()
    .from("sermons")
    .select(sermonColumns)
    .eq("status", "published")
    .order("preached_on", { ascending: false, nullsFirst: false })
    .order("published_at", { ascending: false })
    .limit(limit);
  if (error) console.error("[sermons] website list failed", error.message);
  return ((data ?? []) as SermonRow[]).map(toSermonView);
}

export const websiteSermon = cache(async (id: string): Promise<SermonView | null> => {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await publicClient().from("sermons").select(sermonColumns).eq("id", id).eq("status", "published").maybeSingle();
  return data ? toSermonView(data as SermonRow) : null;
});
