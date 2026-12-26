import Link from "next/link";
import { BookOpen, ChevronLeft, ChevronRight, LibraryBig } from "lucide-react";
import { DevotionalReader } from "@/components/member/Devotional";
import { DevotionalFinished } from "@/components/member/DevotionalFinished";
import { DevotionalOpened } from "@/components/member/DevotionalOpened";
import { NotificationPrompt } from "@/components/member/NotificationPrompt";
import { StudyProvider } from "@/components/member/study/StudyProvider";
import { pushPublicKey } from "@/lib/notifications";
import { dayLabel, devotionalHref, readingMinutes } from "@/lib/devotional-view";
import { lagosToday } from "@/lib/devotionals";
import { devotionalOn, neighbours } from "../devotionals";
import { readPreferences } from "../preferences";
import { readingStreak } from "../streak";
import { getMemberSession } from "../session";

/**
 * One day's devotional in full, with the links around it. The Devotionals tab shows today's this
 * way; earlier days are under "Past devotionals" and only shown when asked for.
 */
export async function DevotionalDay({ date }: { date: string }) {
  const devotional = await devotionalOn(date);
  const today = lagosToday();

  if (!devotional) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-3xl bg-(--soft-2) p-6 lg:p-8">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-navy text-accent">
          <BookOpen className="h-6 w-6" aria-hidden />
        </span>
        <h1 className="text-xl font-semibold text-foreground">
          {date === today ? "Today's devotional isn't out yet" : "No devotional for this day"}
        </h1>
        <p className="max-w-sm text-sm text-muted">
          {date === today
            ? "It opens as soon as it's ready. Meanwhile, you can read an earlier one."
            : date > today
              ? "This one isn't ready yet. Each devotional opens at midnight on its day."
              : "There wasn't a devotional on this day."}
        </p>
        <Link href="/app/devotional/past" className="mt-2 rounded-xl bg-navy px-5 py-3 text-sm font-semibold text-white">
          Past devotionals
        </Link>
      </div>
    );
  }

  const [{ previous, next }, publicKey, streak, prefs, session] = await Promise.all([
    neighbours(devotional.date),
    pushPublicKey(),
    readingStreak(),
    readPreferences(),
    getMemberSession(),
  ]);
  const isToday = devotional.date === today;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between text-sm">
        {isToday ? (
          <span className="rounded-full bg-navy px-3 py-1 text-xs font-semibold text-accent">Today</span>
        ) : (
          <Link href="/app/devotional" className="font-medium text-accent-ink hover:underline">
            Back to today
          </Link>
        )}
        <Link
          href="/app/devotional/past"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-(--soft-2) px-4 font-medium text-foreground hover:bg-(--soft-3)"
        >
          <LibraryBig className="h-4 w-4" aria-hidden /> Past devotionals
        </Link>
      </div>

      <DevotionalOpened id={devotional.id} />
      <NotificationPrompt publicKey={publicKey} context="devotional" />
      <StudyProvider userId={session.userId} date={devotional.date}>
      <DevotionalReader
        devotional={devotional}
        shareUrl={devotionalHref(devotional.date)}
        end={
          <DevotionalFinished
            key={devotional.id}
            id={devotional.id}
            minutes={readingMinutes(devotional)}
            streak={streak}
            showStreak={prefs.showStreak}
          />
        }
        aside={
          <nav aria-label="Other days" className="grid grid-cols-2 gap-3 lg:grid-cols-1">
            {previous ? (
              <Link href={devotionalHref(previous)} className="flex items-center gap-2 rounded-2xl bg-(--soft-2) px-4 py-3 hover:bg-(--soft-3)">
                <ChevronLeft className="h-4 w-4 shrink-0 text-muted" aria-hidden />
                <span className="min-w-0">
                  <span className="block text-xs text-muted">Previous day</span>
                  <span className="block truncate text-sm font-semibold text-foreground">{dayLabel(previous)}</span>
                </span>
              </Link>
            ) : (
              <span className="lg:hidden" />
            )}
            {next && (
              <Link
                href={devotionalHref(next)}
                className="flex items-center justify-end gap-2 rounded-2xl bg-(--soft-2) px-4 py-3 text-right hover:bg-(--soft-3) lg:justify-start lg:text-left"
              >
                <ChevronRight className="hidden h-4 w-4 shrink-0 text-muted lg:block" aria-hidden />
                <span className="min-w-0">
                  <span className="block text-xs text-muted">Next day</span>
                  <span className="block truncate text-sm font-semibold text-foreground">{dayLabel(next)}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted lg:hidden" aria-hidden />
              </Link>
            )}
          </nav>
        }
      />
      </StudyProvider>
    </div>
  );
}
