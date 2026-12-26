import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, ChevronLeft, Clock3, ExternalLink, Mic2 } from "lucide-react";
import { SermonPlayer } from "@/components/sermons/SermonPlayer";
import { SermonCard } from "@/components/member/SermonCard";
import { ShareButton } from "@/components/member/ShareButton";
import { lengthLabel, preachedLabel, progressOf, resumeFrom } from "@/lib/sermon-view";
import { positionsFor, publishedSermon, publishedSermons } from "@/lib/sermon-data";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const sermon = await publishedSermon(id);
  return { title: sermon?.title ?? "Sermon" };
}

/** One sermon: the player (picking up where the member stopped), its details and more from the series. */
export default async function SermonPage({ params }: Props) {
  const { id } = await params;
  const sermon = await publishedSermon(id);
  if (!sermon) notFound();

  const [positions, related] = await Promise.all([
    positionsFor([sermon.id]),
    sermon.series ? publishedSermons({ series: sermon.series, limit: 7 }) : publishedSermons({ limit: 4 }),
  ]);
  const more = related.filter((s) => s.id !== sermon.id).slice(0, sermon.series ? 6 : 3);
  const relatedPositions = await positionsFor(more.map((s) => s.id));
  const startAt = resumeFrom(positions.get(sermon.id));
  const when = preachedLabel(sermon.preachedOn);
  const length = lengthLabel(sermon.durationSeconds);

  return (
    <div className="flex flex-col gap-6">
      <Link href="/app/media" className="inline-flex items-center gap-1 self-start text-sm font-medium text-accent-ink hover:underline">
        <ChevronLeft className="h-4 w-4" aria-hidden /> All sermons
      </Link>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-10">
        <article className="flex min-w-0 flex-col gap-5">
          <SermonPlayer videoId={sermon.video.id} thumbnailUrl={sermon.video.thumbnailUrl} title={sermon.title} sermonId={sermon.id} startAt={startAt} />

          <header className="flex flex-col gap-2">
            {sermon.series && (
              <Link
                href={`/app/media?series=${encodeURIComponent(sermon.series)}`}
                className="self-start text-xs font-semibold uppercase tracking-[0.14em] text-accent-ink hover:underline"
              >
                {sermon.series}
              </Link>
            )}
            <h1 className="text-[1.6rem] font-semibold leading-tight text-foreground lg:text-[2.1rem]">{sermon.title}</h1>
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
              {sermon.speaker && (
                <span className="inline-flex items-center gap-1.5">
                  <Mic2 className="h-4 w-4" aria-hidden /> {sermon.speaker}
                </span>
              )}
              {when && (
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="h-4 w-4" aria-hidden /> {when}
                </span>
              )}
              {length && (
                <span className="inline-flex items-center gap-1.5">
                  <Clock3 className="h-4 w-4" aria-hidden /> {length}
                </span>
              )}
            </p>
          </header>

          {sermon.description && (
            <div className="flex max-w-[70ch] flex-col gap-3 text-[1.02rem] leading-7 text-foreground">
              {sermon.description.split(/\n{2,}/).map((p, i) => (
                <p key={i} className="whitespace-pre-line">
                  {p}
                </p>
              ))}
            </div>
          )}

          {sermon.tags.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label="Tags">
              {sermon.tags.map((t) => (
                <li key={t}>
                  <Link href={`/app/media?q=${encodeURIComponent(t)}`} className="inline-flex rounded-full bg-(--soft-2) px-3 py-1 text-sm text-foreground hover:bg-(--soft-3)">
                    #{t}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </article>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-24">
          <div className="flex flex-wrap gap-2 lg:flex-col">
            <a
              href={sermon.video.watchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-navy px-5 text-sm font-semibold text-white"
            >
              <ExternalLink className="h-4 w-4" aria-hidden /> Open on YouTube
            </a>
            <ShareButton title={sermon.title} text={`${sermon.title}${sermon.speaker ? `, ${sermon.speaker}` : ""}`} url={`/sermons/${sermon.id}`} label="Share this sermon" />
          </div>

          {more.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">{sermon.series ? `More from ${sermon.series}` : "More sermons"}</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
                {more.map((s) => (
                  <SermonCard key={s.id} sermon={s} progress={progressOf(relatedPositions.get(s.id))} />
                ))}
              </div>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
