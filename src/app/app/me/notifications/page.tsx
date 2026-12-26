import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, Inbox } from "lucide-react";
import { CategoryToggles } from "@/components/member/CategoryToggles";
import { PushToggle } from "@/components/member/PushToggle";
import { ReminderTime } from "@/components/member/ReminderTime";
import { devotionalReminderTime } from "@/lib/reminders";
import { ScreenTitle } from "@/components/member/ui";
import { categoryLabels, notificationCategories, notificationPreferences, pushPublicKey, type NotificationCategory } from "@/lib/notifications";

export const metadata: Metadata = { title: "Notifications" };

const hints: Record<NotificationCategory, string> = {
  devotional: "A daily reminder at the time you choose",
  live_service: "When a service starts streaming",
  announcements: "News and events from the church",
  groups: "Messages from your department or cell leader",
};

export default async function NotificationsPage() {
  const [publicKey, prefs, reminderAt] = await Promise.all([pushPublicKey(), notificationPreferences(), devotionalReminderTime()]);

  return (
    <>
      <Link href="/app/me" className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-accent-ink hover:underline">
        <ChevronLeft className="h-4 w-4" aria-hidden /> Me
      </Link>
      <ScreenTitle title="Notifications" subtitle="Choose what the church can tell you about." />

      <div className="grid gap-5 lg:grid-cols-2 lg:items-start lg:gap-8">
        <div className="flex flex-col gap-5">
          <PushToggle publicKey={publicKey} />
          <ReminderTime initial={reminderAt} />

        </div>
        <div>
          <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-[0.14em] text-muted">What to send me</h2>
          <CategoryToggles
            categories={notificationCategories.map((c) => ({ key: c, label: categoryLabels[c], hint: hints[c] }))}
            initial={prefs}
          />
          <p className="mt-2 px-1 text-xs text-muted">
            Turning one off stops it on every phone and in your inbox.
          </p>
        </div>

        <Link
          href="/app/inbox"
          className="flex items-center gap-3 rounded-2xl bg-(--soft-2) px-4 py-3.5 text-sm font-semibold text-foreground hover:bg-(--soft-3)"
        >
          <Inbox className="h-5 w-5 text-accent-ink" aria-hidden /> Open your inbox
        </Link>
      </div>
    </>
  );
}
