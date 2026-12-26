import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { BookOpen, ChevronRight, Search } from "lucide-react";
import { ScreenTitle } from "@/components/member/ui";
import { devotionalHref } from "@/lib/devotional-view";
import { formatDay, lagosToday } from "@/lib/devotionals";
import { pastDevotionals } from "../../devotionals";

export const metadata: Metadata = { title: "Past devotionals" };

type Props = { searchParams: Promise<{ q?: string | string[] }> };

/** Earlier devotionals, with search. Only shown when the member asks for them. */
export default async function PastDevotionalsPage({ searchParams }: Props) {
  const { q } = await searchParams;
  const search = (typeof q === "string" ? q : "").trim().slice(0, 100);
  const items = await pastDevotionals({ search });
  const today = lagosToday();

  // Group by month, newest first: "December 2026".
  const months = new Map<string, typeof items>();
  for (const item of items) {
    const key = formatDay(item.date, { month: "long", year: "numeric" });
    months.set(key, [...(months.get(key) ?? []), item]);
  }

  return (
    <>
      <ScreenTitle
        title="Past devotionals"
        subtitle="Every day's message, from today back."
        action={
          <Link href="/app/devotional" className="shrink-0 rounded-xl bg-navy px-4 py-2.5 text-sm font-semibold text-white">
            Today&apos;s devotional
          </Link>
        }
      />

      <Form action="/app/devotional/past" role="search" className="mb-6 flex max-w-xl gap-2">
        <label htmlFor="devotional-search" className="sr-only">
          Search devotionals
        </label>
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" aria-hidden />
          <input
            key={search}
            id="devotional-search"
            name="q"
            type="search"
            maxLength={100}
            defaultValue={search}
            placeholder="Topic, word or Bible verse"
            className="h-12 w-full rounded-xl border border-border bg-card pl-11 pr-3 text-base text-foreground placeholder:text-muted focus:border-accent-dark focus:outline-none focus:ring-2 focus:ring-accent/60"
          />
        </div>
        <button type="submit" className="min-h-12 shrink-0 rounded-xl bg-navy px-5 text-sm font-semibold text-accent">
          Search
        </button>
      </Form>

      {search && (
        <p role="status" className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-sm text-muted">
          <span>
            {items.length === 0 ? "Nothing found" : items.length === 60 ? "The latest 60 devotionals" : `${items.length} ${items.length === 1 ? "devotional" : "devotionals"}`} for
            “{search}”
          </span>
          <Link href="/app/devotional/past" className="font-medium text-accent-ink hover:underline">
            Clear search
          </Link>
        </p>
      )}

      {items.length === 0 && search ? (
        <p className="rounded-3xl bg-(--soft-2) p-6 text-sm text-muted">
          Try one word, such as “faith”, or a Bible book, such as “Psalm”.
        </p>
      ) : items.length === 0 ? (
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
