import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, type LucideIcon } from "lucide-react";

export type ExploreItem = {
  href: string;
  icon: LucideIcon;
  label: string;
  /** A small gold line above the label, such as "Today" or "Latest sermon". */
  eyebrow: string;
  hint: string;
  /** A photo from /public, or a YouTube thumbnail when `remote`. */
  photo: string;
  remote?: boolean;
  /** Where to keep the photo's focus when it is cropped. */
  focus?: string;
};

/** A photo card: the church's own pictures under a navy wash, so the white text always reads. */
export function ExploreCard({ item }: { item: ExploreItem }) {
  const { href, icon: Icon, label, eyebrow, hint, photo, remote, focus = "center" } = item;
  return (
    <Link
      href={href}
      className="group relative isolate flex h-48 flex-col justify-between overflow-hidden rounded-2xl bg-navy p-4 text-white shadow-sm ring-1 ring-black/5 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-dark sm:h-52 lg:h-56 lg:p-5"
    >
      {remote ? (
        // YouTube's own picture of the latest sermon. Its standard size has black bands above and
        // below the video, so it is enlarged by a third to crop them off.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt="" className="absolute inset-0 -z-20 h-full w-full scale-[1.34] object-cover transition-transform duration-500 group-hover:scale-[1.4]" />
      ) : (
        <Image
          src={photo}
          alt=""
          fill
          sizes="(min-width: 1024px) 20vw, (min-width: 768px) 24vw, 48vw"
          className="-z-20 object-cover transition-transform duration-500 group-hover:scale-105"
          style={{ objectPosition: focus }}
        />
      )}
      <span aria-hidden className="absolute inset-0 -z-10 bg-linear-to-t from-navy via-navy/75 to-navy/15" />
      <span className="flex items-start justify-between">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent text-accent-foreground shadow-md">
          <Icon className="h-5 w-5" aria-hidden />
        </span>
        <span
          aria-hidden
          className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
        >
          <ArrowUpRight className="h-4 w-4" />
        </span>
      </span>
      <span className="min-w-0">
        <span className="block text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-accent">{eyebrow}</span>
        <span className="mt-1 block text-lg font-semibold leading-tight">{label}</span>
        <span className="mt-1 line-clamp-2 block text-xs leading-snug text-white/80 lg:text-sm">{hint}</span>
      </span>
    </Link>
  );
}
