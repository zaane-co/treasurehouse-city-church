import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Clapperboard, Radio, Search } from "lucide-react";
import { ComingSoon, ScreenTitle } from "@/components/member/ui";
import { SermonCard } from "@/components/member/SermonCard";
import { progressOf } from "@/lib/sermon-view";
import { continueWatching, positionsFor, publishedSermons, sermonSeries } from "@/lib/sermon-data";

export const metadata: Metadata = { title: "Media" };

type Props = { searchParams: Promise<{ q?: string | string[]; series?: string | string[] }> };

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim().slice(0, 120) : "");

/** The Media tab (roadmap 1.10): sermons to watch, carry on with, or find by series. */
export default async function MediaPage({ searchParams }: Props) {
  const params = await searchParams;
  const q = one(params.q);
  const series = one(params.series);
  const filtered = Boolean(q || series);

  const [sermons, allSeries, carryOn] = await Promise.all([
    publishedSermons({ q, series }),
    sermonSeries(),
    filtered ? Promise.resolve([]) : continueWatching(),
  ]);
  const positions = await positionsFor(sermons.map((s) => s.id));
  const latest = filtered ? undefined : sermons[0];
  const rest = filtered ? sermons : sermons.slice(1);

  const chip = (active: boolean) =>
    `inline-flex min-h-10 shrink-0 items-center rounded-full px-4 text-sm font-semibold transition-colors ${
      active ? "bg-navy text-white" : "bg-(--soft-2) text-foreground hover:bg-(--soft-3)"
    }`;
  const seriesHref = (s?: string) => (s ? `/app/media?series=${encodeURIComponent(s)}` : "/app/media");

  return (
    <>
      <ScreenTitle title="Media" subtitle="Sermons from Treasurehouse, to watch again or catch up on." />

      {sermons.length === 0 && !filtered ? (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex flex-col items-start gap-3 rounded-3xl bg-(--soft-2) p-6 lg:p-8">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-navy text-accent">
              <Clapperboard className="h-6 w-6" aria-hidden />
            </span>
            <p className="text-lg font-semibold text-foreground">Sermons are on their way</p>
            <p className="max-w-sm text-sm text-muted">The media team is adding recent messages. They&apos;ll appear here to watch on your phone.</p>
          </div>
          <ComingSoon icon={Radio} title="Live services" text="Join Sunday and midweek services live from your phone." />
        </div>
      ) : (
        <div className="flex flex-col gap-8">
          {latest && (
            <section aria-label="Latest sermon">
              <SermonCard sermon={latest} size="feature" progress={progressOf(positions.get(latest.id))} />
            </section>
          )}

          {carryOn.length > 0 && (
            <section>
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-muted">Carry on watching</h2>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {carryOn.map(({ sermon, position }) => (
                  <SermonCard key={sermon.id} sermon={sermon} progress={progressOf(position)} />
                ))}
              </div>
            </section>
          )}

          <section className="flex flex-col gap-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <nav aria-label="Series" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                <Link href={seriesHref()} className={chip(!series)} aria-current={!series ? "page" : undefined}>
                  All sermons
                </Link>
                {allSeries.map((s) => (
                  <Link key={s} href={seriesHref(s)} className={chip(series === s)} aria-current={series === s ? "page" : undefined}>
                    {s}
                  </Link>
                ))}
              </nav>
              <Form action="/app/media" role="search" className="flex w-full gap-2 lg:max-w-sm">
                {series && <input type="hidden" name="series" value={series} />}
                <label htmlFor="sermon-search" className="sr-only">
                  Search sermons
                </label>
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" aria-hidden />
                  <input
                    key={q}
                    id="sermon-search"
                    name="q"
                    type="search"
                    maxLength={80}
                    defaultValue={q}
                    placeholder="Title, speaker or series"
                    className="h-11 w-full rounded-xl border border-(--soft-line) bg-card pl-11 pr-3 text-base text-foreground placeholder:text-muted focus:border-accent-dark focus:outline-none focus:ring-2 focus:ring-accent/60"
                  />
                </div>
              </Form>
            </div>

            {filtered && (
              <p role="status" className="flex flex-wrap items-center gap-x-3 px-1 text-sm text-muted">
                <span>
                  {sermons.length === 0 ? "No sermons found" : `${sermons.length} ${sermons.length === 1 ? "sermon" : "sermons"}`}
                  {q && <> for “{q}”</>}
                  {series && <> in {series}</>}
                </span>
                <Link href="/app/media" className="font-medium text-accent-ink hover:underline">
                  Show all
                </Link>
              </p>
            )}

            {rest.length > 0 && (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {rest.map((s) => (
                  <SermonCard key={s.id} sermon={s} progress={progressOf(positions.get(s.id))} />
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}
