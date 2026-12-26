import { createClient } from "@/lib/supabase/server";
import { addDays, lagosToday } from "@/lib/devotionals";

/*
 * What Home shows besides the devotional, read as the signed-in member. Each read fails quietly
 * to an empty list, so one slow table never takes Home down.
 */

export type WeekDay = { date: string; hasDevotional: boolean; isToday: boolean; isFuture: boolean };
export type HomeEvent = { id: string; title: string; startsAt: string; location: string | null };
export type HomeNews = { id: string; title: string; body: string; publishAt: string };

/** How long an announcement that isn't pinned stays at the top of Home, unless it is put away first. */
const NEWS_DAYS = 14;

type NewsRow = { id: string; title: string; body: string | null; publish_at: string };
const toNews = (n: NewsRow): HomeNews => ({ id: n.id, title: n.title, body: n.body ?? "", publishAt: n.publish_at });

/** Monday to Sunday of the week `today` falls in (Lagos calendar days). */
export function weekOf(today: string): string[] {
  const d = new Date(`${today}T12:00:00Z`);
  const fromMonday = (d.getUTCDay() + 6) % 7;
  const monday = addDays(today, -fromMonday);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export async function homeData() {
  const today = lagosToday();
  const days = weekOf(today);
  const nowIso = new Date().toISOString();

  try {
    const supabase = await createClient();
    const [week, month, unread, events, news, pinned, recent] = await Promise.all([
      supabase
        .from("devotionals")
        .select("devotional_date")
        .eq("status", "approved")
        .gte("devotional_date", days[0])
        .lte("devotional_date", today),
      supabase
        .from("devotionals")
        .select("id", { count: "exact", head: true })
        .eq("status", "approved")
        .gte("devotional_date", `${today.slice(0, 7)}-01`)
        .lte("devotional_date", today),
      supabase.from("notifications").select("id", { count: "exact", head: true }).eq("is_read", false),
      supabase
        .from("events")
        .select("id, title, starts_at, location")
        .gte("starts_at", nowIso)
        .order("starts_at", { ascending: true })
        .limit(3),
      supabase
        .from("announcements")
        .select("id, title, body, publish_at")
        .lte("publish_at", nowIso)
        .order("publish_at", { ascending: false })
        .limit(3),
      supabase.rpc("home_pinned", { p_limit: 5 }),
      // Pinned ones come only from home_pinned(), which knows who and how long each is pinned for.
      supabase
        .from("announcements")
        .select("id, title, body, publish_at")
        .is("pinned_until", null)
        .lte("publish_at", nowIso)
        .gte("publish_at", new Date(Date.now() - NEWS_DAYS * 86_400_000).toISOString())
        .order("publish_at", { ascending: false })
        .limit(5),
    ]);

    const withDevotional = new Set((week.data ?? []).map((r) => r.devotional_date as string));
    return {
      week: days.map((date) => ({ date, hasDevotional: withDevotional.has(date), isToday: date === today, isFuture: date > today })),
      thisMonth: month.count ?? 0,
      unread: unread.count ?? 0,
      events: (events.data ?? []).map((e) => ({
        id: e.id as string,
        title: e.title as string,
        startsAt: e.starts_at as string,
        location: (e.location as string | null) ?? null,
      })),
      news: ((news.data ?? []) as NewsRow[]).map(toNews),
      /** For the top of Home: pinned ones first, then the newest. */
      announcements: ([...(pinned.data ?? []), ...(recent.data ?? [])] as NewsRow[]).map(toNews),
    };
  } catch {
    return {
      week: days.map((date) => ({ date, hasDevotional: false, isToday: date === today, isFuture: date > today })),
      thisMonth: 0,
      unread: 0,
      events: [] as HomeEvent[],
      news: [] as HomeNews[],
      announcements: [] as HomeNews[],
    };
  }
}
