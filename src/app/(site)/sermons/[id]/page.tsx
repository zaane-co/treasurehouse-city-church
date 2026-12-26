import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { SermonPlayer } from "@/components/sermons/SermonPlayer";
import { websiteSermon } from "@/lib/sermon-data";
import { lengthLabel, preachedLabel } from "@/lib/sermon-view";

type Props = { params: Promise<{ id: string }> };

// Each sermon's page is made on its first visit, then refreshed when the sermon is saved.
export const revalidate = 300;
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const sermon = await websiteSermon(id);
  if (!sermon) return { title: "Sermon" };
  return {
    title: sermon.title,
    description: sermon.description?.slice(0, 160) ?? [sermon.speaker, sermon.series].filter(Boolean).join(" · "),
    openGraph: { images: [sermon.video.thumbnailUrl] },
  };
}

/** One sermon on the website: YouTube's privacy-enhanced player, loaded only when play is pressed. */
export default async function WebsiteSermonPage({ params }: Props) {
  const { id } = await params;
  const sermon = await websiteSermon(id);
  if (!sermon) notFound();
  const meta = [sermon.speaker, preachedLabel(sermon.preachedOn), lengthLabel(sermon.durationSeconds)].filter(Boolean).join(" · ");

  return (
    <section className="mx-auto max-w-5xl px-6 pb-24 pt-12">
      <Link href="/sermons" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> All sermons
      </Link>
      <div className="mt-6">
        <SermonPlayer videoId={sermon.video.id} thumbnailUrl={sermon.video.thumbnailUrl} title={sermon.title} />
      </div>
      <div className="mt-8 grid gap-8 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
        <div>
          {sermon.series && <p className="text-sm font-semibold uppercase tracking-[0.2em] text-accent-ink">{sermon.series}</p>}
          <h1 className="mt-3 font-serif text-3xl font-semibold text-foreground sm:text-4xl">{sermon.title}</h1>
          {meta && <p className="mt-3 text-muted">{meta}</p>}
          {sermon.description && (
            <div className="mt-6 flex max-w-[65ch] flex-col gap-4 text-lg leading-relaxed text-foreground">
              {sermon.description.split(/\n{2,}/).map((p, i) => (
                <p key={i} className="whitespace-pre-line">
                  {p}
                </p>
              ))}
            </div>
          )}
        </div>
        <a
          href={sermon.video.watchUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 rounded-full bg-black px-6 py-3 text-sm font-semibold text-white hover:bg-black/85"
        >
          <ExternalLink className="h-4 w-4" aria-hidden /> Open on YouTube
        </a>
      </div>
    </section>
  );
}
