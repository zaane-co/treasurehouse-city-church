import type { Metadata } from "next";
import Link from "next/link";
import { Play } from "lucide-react";
import { site } from "@/lib/site";
import { websiteSermons } from "@/lib/sermon-data";
import { lengthLabel, preachedLabel } from "@/lib/sermon-view";

export const metadata: Metadata = {
  title: "Sermons",
  description: `Watch and listen to messages from ${site.name}.`,
};

// Refreshed whenever a sermon is saved in the dashboard, and at least every five minutes.
export const revalidate = 300;

/** The website's sermon library (roadmap 1.10), from the same sermons as the member app. */
export default async function SermonsPage() {
  const sermons = await websiteSermons();
  const youtube = site.socials.find((s) => /youtube/i.test(s.href));

  return (
    <>
      <section className="border-b border-border bg-card">
        <div className="mx-auto max-w-4xl px-6 py-24 text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-accent-ink">Messages</p>
          <h1 className="mt-4 font-serif text-4xl font-semibold text-foreground sm:text-5xl">Sermons</h1>
          <p className="mt-6 text-lg text-muted">Catch up on recent messages, or revisit a favourite series.</p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-24">
        {sermons.length === 0 ? (
          <div className="mx-auto max-w-xl rounded-2xl border border-border bg-card p-10 text-center">
            <p className="font-serif text-xl font-semibold text-foreground">Sermons are coming soon</p>
            <p className="mt-3 text-muted">Recent messages will be here to watch shortly.</p>
            {youtube && (
              <a href={youtube.href} target="_blank" rel="noopener noreferrer" className="mt-6 inline-block font-semibold text-accent-ink hover:underline">
                Watch on our YouTube channel
              </a>
            )}
          </div>
        ) : (
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {sermons.map((sermon) => {
              const length = lengthLabel(sermon.durationSeconds);
              return (
                <Link key={sermon.id} href={`/sermons/${sermon.id}`} className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:border-accent-dark">
                  <span className="relative block aspect-video bg-black">
                    {/* YouTube's own picture of the video. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={sermon.video.thumbnailUrl} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                    <span className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-accent text-black transition-transform group-hover:scale-110">
                      <Play className="ml-0.5 h-5 w-5 fill-current" aria-hidden />
                    </span>
                    {length && <span className="absolute bottom-2 right-2 rounded bg-black/75 px-1.5 py-0.5 text-xs font-semibold text-white">{length}</span>}
                  </span>
                  <span className="flex flex-1 flex-col p-6">
                    {sermon.series && <span className="text-sm font-semibold text-accent-ink">{sermon.series}</span>}
                    <span className="mt-2 font-serif text-xl font-semibold text-foreground group-hover:underline">{sermon.title}</span>
                    {sermon.description && <span className="mt-3 line-clamp-3 text-muted">{sermon.description}</span>}
                    <span className="mt-4 text-sm text-muted">{[sermon.speaker, preachedLabel(sermon.preachedOn)].filter(Boolean).join(" · ")}</span>
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
