import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, ChevronRight } from "lucide-react";
import { ScreenTitle } from "@/components/member/ui";
import { devotionalHref } from "@/lib/devotional-view";
import { formatDay, lagosToday } from "@/lib/devotionals";
import { pastDevotionals } from "../devotionals";

export const metadata: Metadata = { title: "Devotionals" };

export default async function DevotionalsPage() {
  const items = await pastDevotionals();
  const today = lagosToday();

  // Group by month, newest first: "December 2026".
  const months = new Map<string, typeof items>();
  for (const item of items) {
    const key = formatDay(item.date, { month: "long", year: "numeric" });
    months.set(key, [...(months.get(key) ?? []), item]);
  }

  return (
    <>
      <ScreenTitle title="Devotionals" subtitle="Every day's message, from today back." />

      {items.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-3xl bg-(--soft-2) p-6 lg:p-8">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-navy text-accent">
            <BookOpen className="h-6 w-6" aria-hidden />
          </span>
          <p className="font-semibold text-foreground">The first devotional is on its way</p>
          <p className="max-w-xs text-sm text-muted">Each one opens at midnight on its day.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {[...months].map(([month, list]) => (
            <section key={month}>
              <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-[0.14em] text-muted">{month}</h2>
              <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {list.map((d) => {
                  const isToday = d.date === today;
                  return (
                    <li key={d.date}>
                      <Link
                        href={devotionalHref(d.date)}
                        className={`flex items-center gap-4 rounded-2xl border px-4 py-3 transition-colors ${
                          isToday ? "border-accent-dark bg-accent/25" : "border-(--soft-line) bg-card hover:border-accent-dark"
                        }`}
                      >
                        <span className="flex w-11 shrink-0 flex-col items-center rounded-xl bg-(--soft-2) py-1.5 leading-none">
                          <span className="text-lg font-bold text-foreground">{Number(d.date.slice(8))}</span>
                          <span className="mt-0.5 text-[0.65rem] font-semibold uppercase text-muted">
                            {formatDay(d.date, { weekday: "short" })}
                          </span>
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="truncate font-semibold text-foreground">{d.title}</span>
                            {isToday && (
                              <span className="shrink-0 rounded-full bg-navy px-2 py-0.5 text-[0.65rem] font-semibold text-accent">Today</span>
                            )}
                          </span>
                          {d.verseRef && <span className="block truncate text-sm text-muted">{d.verseRef}</span>}
                        </span>
                        <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
