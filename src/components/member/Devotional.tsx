import Link from "next/link";
import { BookOpen, CalendarDays, ChevronRight, Clock3, Sparkles } from "lucide-react";
import { dayLabel, devotionalHref, paragraphs, readingMinutes, type DevotionalView } from "@/lib/devotional-view";
import { ListenButton } from "./ListenButton";
import { ShareButton } from "./ShareButton";
import { ShareCardButton } from "./ShareCardButton";
import { PassageButton } from "./PassageButton";
import { parseRefs } from "@/lib/bible/ref";
import { BookmarkButton, DayNotes, NoteEditor, StudyBar, StudyText } from "./study/StudyTools";
import type { CardContent } from "./draw-share-card";

/** A small grey heading in capitals, as used above each panel. */
function Label({ children, tone = "muted" }: { children: React.ReactNode; tone?: "muted" | "gold" }) {
  return (
    <span className={`text-xs font-semibold uppercase tracking-[0.14em] ${tone === "gold" ? "text-accent" : "text-muted"}`}>
      {children}
    </span>
  );
}

export function KeyVerse({ verse }: { verse: NonNullable<DevotionalView["keyVerse"]> }) {
  return (
    <figure className="flex flex-col gap-3 rounded-3xl bg-(--soft-2) p-5 md:p-6">
      <Label>Key verse</Label>
      <blockquote className="font-verse text-[1.2rem] leading-relaxed text-foreground">
        “<StudyText block="verse" text={verse.text} />”
      </blockquote>
      <figcaption className="text-sm font-semibold text-accent-ink">
        {parseRefs(verse.reference).length > 0 ? (
          <PassageButton
            reference={verse.reference}
            className="font-semibold text-accent-ink underline decoration-accent/60 decoration-2 underline-offset-4 hover:decoration-accent-ink"
          >
            {verse.reference}
          </PassageButton>
        ) : (
          verse.reference
        )}
      </figcaption>
    </figure>
  );
}

function BibleReading({ reference }: { reference: string }) {
  return (
    <div className="flex items-center gap-3 rounded-3xl bg-(--soft-3) px-4 py-3.5 text-[1.02rem]">
      <BookOpen className="h-5 w-5 shrink-0 text-accent-ink" aria-hidden />
      <span className="text-muted">Bible reading:</span>
      {parseRefs(reference).length > 0 ? (
        <PassageButton reference={reference}>{reference}</PassageButton>
      ) : (
        <span className="font-semibold text-foreground">{reference}</span>
      )}
    </div>
  );
}

/**
 * The full devotional for one day (roadmap 1.6). On a phone everything runs down the page; on a
 * computer the reading takes the left and Listen, Share and `aside` (the page's links to other
 * days) stay in a column on the right. `end` comes straight after the last words of the reading.
 */
export function DevotionalReader({
  devotional: d,
  shareUrl,
  aside,
  end,
}: {
  devotional: DevotionalView;
  shareUrl: string;
  aside?: React.ReactNode;
  end?: React.ReactNode;
}) {
  const minutes = readingMinutes(d);
  const shareText = d.keyVerse ? `“${d.keyVerse.text}” ${d.keyVerse.reference}` : d.title;
  const listenText = [d.title, d.keyVerse && `${d.keyVerse.text}. ${d.keyVerse.reference}.`, d.body, d.prayer && `Prayer. ${d.prayer}`]
    .filter(Boolean)
    .join("\n\n");
  const card: CardContent | null = d.keyVerse
    ? { text: d.keyVerse.text, reference: d.keyVerse.reference, title: d.title, day: dayLabel(d.date) }
    : null;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-10">
      <article className="flex min-w-0 flex-col gap-5">
        <header className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-sm text-muted">
              <CalendarDays className="h-4 w-4" aria-hidden />
              {dayLabel(d.date, { year: true })}
            </p>
            <h1 className="mt-1.5 text-[1.6rem] font-semibold leading-tight text-foreground lg:text-[2.2rem]">{d.title}</h1>
            <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted">
              <Clock3 className="h-3.5 w-3.5" aria-hidden />
              {minutes} min read
            </p>
          </div>
          <span className="flex gap-2 lg:hidden">
            <BookmarkButton round />
            {card && <ShareCardButton content={card} round />}
            <ShareButton title={d.title} text={shareText} url={shareUrl} round />
          </span>
        </header>

        <div className="lg:hidden">
          <ListenButton text={listenText} audioUrl={d.audioUrl} />
        </div>

        {d.keyVerse && <KeyVerse verse={d.keyVerse} />}
        {d.reading && <BibleReading reference={d.reading} />}

        <div className="flex max-w-[70ch] flex-col gap-4 px-1 text-[1.05rem] leading-8 text-foreground lg:text-[1.1rem]">
          {paragraphs(d.body).map((p, i) => (
            <p key={i} className="whitespace-pre-line">
              <StudyText block={`body-${i}`} text={p} />
            </p>
          ))}
        </div>

        {d.prayer && (
          <section className="flex flex-col gap-3 rounded-3xl border border-(--soft-line) bg-(--soft-1) p-5 lg:p-6">
            <Label>Prayer</Label>
            {paragraphs(d.prayer).map((p, i) => (
              <p key={i} className="leading-7 text-foreground">
                <StudyText block={`prayer-${i}`} text={p} />
              </p>
            ))}
          </section>
        )}

        {d.furtherReading && (
          <section className="relative overflow-hidden rounded-3xl bg-navy p-6 text-white">
            <Sparkles className="absolute -right-3 -top-3 h-20 w-20 text-accent/15" aria-hidden />
            <Label tone="gold">Further reading</Label>
            <p className="font-verse mt-3 text-[1.15rem] leading-relaxed">
              <StudyText block="further" text={d.furtherReading} />
            </p>
          </section>
        )}

        <DayNotes />

        {end}

        <div className="flex flex-wrap gap-2 lg:hidden">
          <ShareButton title={d.title} text={shareText} url={shareUrl} />
          {card && <ShareCardButton content={card} />}
        </div>
      </article>

      <aside className="flex flex-col gap-4 lg:sticky lg:top-24">
        <div className="hidden lg:block">
          <ListenButton text={listenText} audioUrl={d.audioUrl} />
        </div>
        <div className="hidden flex-col gap-2 lg:flex">
          <BookmarkButton />
          <ShareButton title={d.title} text={shareText} url={shareUrl} />
          {card && <ShareCardButton content={card} />}
        </div>
        {aside}
      </aside>
      <StudyBar />
      <NoteEditor />
    </div>
  );
}

/** The navy card at the top of Home: today's devotional, or a note that it's on its way. */
export function TodayCard({ devotional, today, href }: { devotional?: DevotionalView; today?: string; href?: string }) {
  const isToday = !devotional || devotional.date === today;
  const inner = (
    <>
      <div className="flex items-center justify-between gap-3">
        <span className="font-semibold text-white/90">{isToday ? "Today's devotional" : "Latest devotional"}</span>
        <span className="rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">
          {isToday ? "Today" : dayLabel(devotional.date)}
        </span>
      </div>
      {devotional ? (
        <>
          <p className="mt-4 text-xl font-semibold leading-snug">{devotional.title}</p>
          {devotional.keyVerse && (
            <p className="font-verse mt-3 line-clamp-3 text-white/85">
              “{devotional.keyVerse.text}” <span className="not-italic text-accent">{devotional.keyVerse.reference}</span>
            </p>
          )}
          <span className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-navy">
            {isToday ? "Read today's devotional" : "Read it now"} <ChevronRight className="h-4 w-4" aria-hidden />
          </span>
        </>
      ) : (
        <>
          <p className="mt-4 text-xl font-semibold leading-snug">Fresh each morning</p>
          <p className="mt-2 text-sm text-white/75">
            A key verse, a short message and a prayer, ready when you open the app. The first one is on its way.
          </p>
        </>
      )}
    </>
  );

  const className = "block rounded-3xl bg-navy p-6 text-white shadow-sm lg:p-8";
  if (devotional) {
    return (
      <Link href={href ?? devotionalHref(devotional.date)} className={`${className} transition-transform active:scale-[0.99]`}>
        {inner}
      </Link>
    );
  }
  return <section className={className}>{inner}</section>;
}
