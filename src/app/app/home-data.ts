import { createClient } from "@/lib/supabase/server";
import { addDays, lagosToday } from "@/lib/devotionals";

/*
 * What Home shows besides the devotional, read as the signed-in member. Each read fails quietly
 * to an empty list, so one slow table never takes Home down.
 */

export type WeekDay = { date: string; hasDevotional: boolean; isToday: boolean; isFuture: boolean };
export type HomeEvent = { id: string; title: string; startsAt: string; location: string | null };
export type HomeNews = { id: string; title: string; body: string; publishAt: string };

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
    const [week, month, unread, events, news] = await Promise.all([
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
      news: (news.data ?? []).map((n) => ({
        id: n.id as string,
        title: n.title as string,
        body: (n.body as string | null) ?? "",
        publishAt: n.publish_at as string,
      })),
    };
  } catch {
    return {
      week: days.map((date) => ({ date, hasDevotional: false, isToday: date === today, isFuture: date > today })),
      thisMonth: 0,
      unread: 0,
      events: [] as HomeEvent[],
      news: [] as HomeNews[],
    };
  }
}
