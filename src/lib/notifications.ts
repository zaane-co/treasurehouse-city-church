import { createClient } from "@/lib/supabase/server";

/**
 * Notifications for the signed-in person (roadmap 0.17). Reads only: changes go through the
 * actions in src/lib/notification-actions.ts. Everything runs as the person, so the database
 * rules decide what they see.
 */

export const notificationCategories = ["devotional", "live_service", "announcements", "groups"] as const;
export type NotificationCategory = (typeof notificationCategories)[number];

export const categoryLabels: Record<NotificationCategory, string> = {
  devotional: "Devotional",
  live_service: "Live service",
  announcements: "Announcements",
  groups: "Department and cell",
};

export const isCategory = (value: unknown): value is NotificationCategory =>
  typeof value === "string" && (notificationCategories as readonly string[]).includes(value);

/** The VAPID public key the browser passes to pushManager.subscribe(). Null until it's set up. */
export async function pushPublicKey(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("push_public_key");
  return typeof data === "string" && data ? data : null;
}

/** Each category on or off. A category nobody has touched is on. */
export async function notificationPreferences(): Promise<Record<NotificationCategory, boolean>> {
  const supabase = await createClient();
  const { data } = await supabase.from("notification_preferences").select("category, enabled");
  const prefs = Object.fromEntries(notificationCategories.map((c) => [c, true])) as Record<NotificationCategory, boolean>;
  for (const row of data ?? []) if (isCategory(row.category)) prefs[row.category] = row.enabled;
  return prefs;
}

export type InboxItem = {
  id: string;
  title: string;
  body: string;
  category: string;
  is_read: boolean;
  created_at: string;
};

/** The in-app inbox, newest first: the backup for anyone without push. */
export async function inbox(limit = 50): Promise<{ items: InboxItem[]; unread: number }> {
  const supabase = await createClient();
  const [{ data }, { count }] = await Promise.all([
    supabase
      .from("notifications")
      .select("id, title, body, category, is_read, created_at")
      .order("created_at", { ascending: false })
      .limit(limit),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("is_read", false),
  ]);
  return { items: (data ?? []) as InboxItem[], unread: count ?? 0 };
}
