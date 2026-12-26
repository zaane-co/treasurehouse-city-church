import Link from "next/link";
import { Play } from "lucide-react";
import { lengthLabel, preachedLabel, type SermonView } from "@/lib/sermon-view";

/** A sermon in the Media tab: YouTube's picture, then the title and who preached it. */
export function SermonCard({ sermon, progress, size = "card" }: { sermon: SermonView; progress?: number | null; size?: "card" | "feature" }) {
  const length = lengthLabel(sermon.durationSeconds);
  const when = preachedLabel(sermon.preachedOn);
  const feature = size === "feature";

  return (
    <Link
      href={`/app/media/${sermon.id}`}
      className={`group flex flex-col overflow-hidden rounded-3xl border border-(--soft-line) bg-card transition-colors hover:border-accent-dark ${
        feature ? "lg:grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]" : ""
      }`}
    >
      <span className="relative block aspect-video overflow-hidden bg-navy">
        {/* YouTube's own picture of the video. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={sermon.video.thumbnailUrl} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
        <span className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/20">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent/95 text-accent-foreground opacity-90 shadow-md">
            <Play className="ml-0.5 h-5 w-5 fill-current" aria-hidden />
          </span>
        </span>
        {length && <span className="absolute bottom-2 right-2 rounded-md bg-black/75 px-1.5 py-0.5 text-xs font-semibold text-white">{length}</span>}
        {progress != null && (
          <span className="absolute inset-x-0 bottom-0 h-1 bg-white/30" aria-hidden>
            <span className="block h-full bg-accent" style={{ width: `${Math.round(progress * 100)}%` }} />
          </span>
        )}
      </span>
      <span className={`flex flex-col gap-1.5 ${feature ? "p-5 lg:justify-center lg:p-8" : "p-4"}`}>
        {sermon.series && <span className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-ink">{sermon.series}</span>}
        <span className={`font-semibold leading-snug text-foreground ${feature ? "text-xl lg:text-2xl" : "line-clamp-2"}`}>{sermon.title}</span>
        <span className="text-sm text-muted">{[sermon.speaker, when].filter(Boolean).join(" · ")}</span>
        {feature && sermon.description && <span className="mt-1 line-clamp-3 text-sm text-muted">{sermon.description}</span>}
        {progress != null && <span className="text-xs font-semibold text-accent-ink">{Math.round(progress * 100)}% watched</span>}
      </span>
    </Link>
  );
}
