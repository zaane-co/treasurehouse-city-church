import Link from "next/link";
import { Check, Flame } from "lucide-react";
import type { WeekDay } from "@/app/app/home-data";
import { dayLabel, devotionalHref } from "@/lib/devotional-view";
import { formatDay } from "@/lib/devotionals";
import { streakLabel, type Streak } from "@/lib/streak";

/** Monday to Sunday: a gold tick on each day the member read, today ringed, and their streak (1.9). */
export function WeekStrip({ week, streak, showStreak }: { week: WeekDay[]; streak: Streak; showStreak: boolean }) {
  const readDays = new Set(streak.days);
  const read = week.filter((d) => readDays.has(d.date)).length;
  const available = week.some((d) => d.hasDevotional);

  return (
    <section className="rounded-3xl border border-(--soft-line) bg-card p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-semibold text-foreground">This week</h2>
          {showStreak && streak.current > 0 ? (
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-sm text-muted">
              <Flame className="h-4 w-4 text-accent-ink" aria-hidden />
              <span className="font-semibold text-foreground">{streakLabel(streak.current)}</span>
              {streak.longest > streak.current && <span>· Best: {streak.longest}</span>}
              {!streak.readToday && week.some((d) => d.isToday && d.hasDevotional) && <span>· Read today to keep it</span>}
            </p>
          ) : (
            <p className="text-xs text-muted">
              {read > 0
                ? `${read} ${read === 1 ? "day" : "days"} read so far`
                : available
                  ? "Finish a devotional and its day is ticked here."
                  : "Devotionals for this week will appear here."}
            </p>
          )}
        </div>
        <Link href="/app/devotional/past" className="shrink-0 text-sm font-medium text-accent-ink hover:underline">
          Past days
        </Link>
      </div>
      <ol className="mt-4 grid grid-cols-7 gap-1.5">
        {week.map((d) => {
          const done = readDays.has(d.date);
          const label = `${dayLabel(d.date)}${done ? ", read" : ""}`;
          const dot = (
            <span
              className={`flex h-10 w-10 items-center justify-center rounded-full text-sm font-semibold transition-colors sm:h-11 sm:w-11 ${
                done
                  ? "bg-navy text-accent"
                  : d.hasDevotional
                    ? "border border-accent-dark bg-card text-foreground"
                    : d.isFuture
                      ? "bg-(--soft-1) text-muted/60"
                      : "bg-(--soft-2) text-muted"
              } ${d.isToday ? "ring-2 ring-accent-dark ring-offset-2 ring-offset-card" : ""}`}
            >
              {done ? <Check className="h-4 w-4" strokeWidth={3} aria-hidden /> : Number(d.date.slice(8))}
            </span>
          );
          return (
            <li key={d.date} className="flex flex-col items-center gap-1.5">
              <span className={`text-[0.7rem] font-semibold ${d.isToday ? "text-accent-ink" : "text-muted"}`}>
                {formatDay(d.date, { weekday: "narrow" })}
              </span>
              {d.hasDevotional ? (
                <Link href={devotionalHref(d.date)} aria-label={`Devotional for ${label}`}>
                  {dot}
                </Link>
              ) : (
                <span role="img" aria-label={label}>
                  {dot}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
