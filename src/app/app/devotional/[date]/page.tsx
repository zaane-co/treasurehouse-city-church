import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, ChevronLeft, ChevronRight, LibraryBig } from "lucide-react";
import { DevotionalReader } from "@/components/member/Devotional";
import { DevotionalFinished } from "@/components/member/DevotionalFinished";
import { DevotionalOpened } from "@/components/member/DevotionalOpened";
import { dayLabel, devotionalHref, readingMinutes } from "@/lib/devotional-view";
import { lagosToday } from "@/lib/devotionals";
import { devotionalOn, neighbours } from "../../devotionals";
import { readPreferences } from "../../preferences";
import { readingStreak } from "../../streak";

type Props = { params: Promise<{ date: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { date } = await params;
  const d = await devotionalOn(date);
  return { title: d ? d.title : "Devotional" };
}

export default async function DevotionalPage({ params }: Props) {
  const { date } = await params;
  const devotional = await devotionalOn(date);

  if (!devotional) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-3xl bg-(--soft-2) p-6 lg:p-8">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-navy text-accent">
          <BookOpen className="h-6 w-6" aria-hidden />
        </span>
        <h1 className="text-xl font-semibold text-foreground">No devotional for this day</h1>
        <p className="max-w-xs text-sm text-muted">
          {date > lagosToday() ? "This one isn't ready yet. Each devotional opens at midnight on its day." : "There wasn't a devotional on this day."}
        </p>
        <Link href="/app/devotional" className="mt-2 rounded-xl bg-navy px-5 py-3 text-sm font-semibold text-white">
          See all devotionals
        </Link>
      </div>
    );
  }

  const [{ previous, next }, streak, prefs] = await Promise.all([
    neighbours(devotional.date),
    readingStreak(),
    readPreferences(),
  ]);
  const isToday = devotional.date === lagosToday();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between text-sm">
        <Link href="/app/devotional" className="inline-flex items-center gap-1.5 font-medium text-accent-ink hover:underline">
          <LibraryBig className="h-4 w-4" aria-hidden /> All devotionals
        </Link>
        {!isToday && (
          <Link href={devotionalHref(lagosToday())} className="font-medium text-accent-ink hover:underline">
            Back to today
          </Link>
        )}
      </div>

      <DevotionalOpened id={devotional.id} />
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
    </div>
  );
}
