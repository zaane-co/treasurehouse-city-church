import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Megaphone, Radio, Settings2, UsersRound, Bell, type LucideIcon } from "lucide-react";
import { MarkAllRead } from "@/components/member/MarkAllRead";
import { ScreenTitle } from "@/components/member/ui";
import { categoryLabels, inbox, isCategory, type NotificationCategory } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/server";
import { devotionalHref } from "@/lib/devotional-view";

export const metadata: Metadata = { title: "Inbox" };

const icons: Record<NotificationCategory, LucideIcon> = {
  devotional: BookOpen,
  live_service: Radio,
  announcements: Megaphone,
  groups: UsersRound,
};

const TZ = "Africa/Lagos";

function when(iso: string) {
  const d = new Date(iso);
  const day = (x: Date) => x.toLocaleDateString("en-CA", { timeZone: TZ });
  const now = new Date();
  const time = d.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", timeZone: TZ });
  if (day(d) === day(now)) return `Today, ${time}`;
  if (day(d) === day(new Date(now.getTime() - 86_400_000))) return `Yesterday, ${time}`;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: TZ });
}

/** Devotional reminders carry the day they are for, so they can open that day's reading. */
async function devotionalDays(ids: string[]): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  try {
    const supabase = await createClient();
    const { data } = await supabase.from("notifications").select("id, devotional_date").in("id", ids).not("devotional_date", "is", null);
    return new Map((data ?? []).map((r) => [r.id as string, r.devotional_date as string]));
  } catch {
    return new Map();
  }
}

export default async function InboxPage() {
  const { items, unread } = await inbox();
  const days = await devotionalDays(items.map((n) => n.id));

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <ScreenTitle title="Inbox" subtitle={unread ? `${unread} unread` : "You're all caught up."} />
        {unread > 0 && <MarkAllRead />}
      </div>

      {items.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-3xl bg-(--soft-2) p-6 lg:p-8">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-navy text-accent">
            <Bell className="h-6 w-6" aria-hidden />
          </span>
          <p className="font-semibold text-foreground">No messages yet</p>
          <p className="max-w-xs text-sm text-muted">Announcements, service alerts and messages from your leaders will appear here.</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((n) => {
            const Icon = isCategory(n.category) ? icons[n.category] : Bell;
            return (
              <li
                key={n.id}
                className={`flex gap-3 rounded-2xl border px-4 py-3.5 ${
                  n.is_read ? "border-(--soft-line) bg-card" : "border-accent-dark/60 bg-accent/15"
                }`}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-(--soft-2) text-accent-ink">
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="min-w-0 truncate font-semibold text-foreground">{n.title}</p>
                    <span className="shrink-0 text-xs text-muted">{when(n.created_at)}</span>
                  </div>
                  <p className="mt-0.5 whitespace-pre-line text-sm text-foreground/85">{n.body}</p>
                  {days.get(n.id) && (
                    <Link
                      href={devotionalHref(days.get(n.id)!)}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-accent"
                    >
                      <BookOpen className="h-3.5 w-3.5" aria-hidden /> Read the devotional
                    </Link>
                  )}
                  <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted">
                    {!n.is_read && <span className="h-2 w-2 rounded-full bg-accent-dark" aria-label="Unread" />}
                    {isCategory(n.category) ? categoryLabels[n.category] : "Message"}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Link href="/app/me/notifications" className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-accent-ink hover:underline">
        <Settings2 className="h-4 w-4" aria-hidden /> Notification settings
      </Link>
    </>
  );
}
