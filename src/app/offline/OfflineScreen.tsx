"use client";

import { useEffect, useState, type ReactNode } from "react";
import { BookOpen, ChevronRight, LibraryBig, RefreshCw, WifiOff } from "lucide-react";
import { DevotionalReader } from "@/components/member/Devotional";
import { DevotionalFinished } from "@/components/member/DevotionalFinished";
import { OfflineQueueProvider } from "@/components/member/OfflineQueue";
import { devotionalHref, readingMinutes, type DevotionalView } from "@/lib/devotional-view";
import { formatDay, lagosToday } from "@/lib/devotionals";
import { textSizePx } from "@/lib/member-prefs";
import { dayFromPath, idbSavedStore, type SavedDevotionals } from "@/lib/saved-devotionals";
import { noStreak } from "@/lib/streak";

/** Says there's no connection, and offers the live page again as soon as there is one. */
function ConnectionBar() {
  const [back, setBack] = useState(false);
  useEffect(() => {
    const online = () => setBack(true);
    const offline = () => setBack(false);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
    };
  }, []);

  return (
    <header className="sticky top-0 z-30 bg-navy pt-[env(safe-area-inset-top)] text-white">
      <div className="mx-auto flex min-h-14 w-[90%] max-w-3xl items-center justify-between gap-3 py-2">
        <p role="status" className="flex min-w-0 items-center gap-2 text-sm">
          <WifiOff className="h-4 w-4 shrink-0 text-accent" aria-hidden />
          {back ? "You're back online." : "No connection. Reading from this phone."}
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-accent px-3.5 text-sm font-semibold text-accent-foreground"
        >
          <RefreshCw className="h-4 w-4" aria-hidden /> {back ? "Open the app" : "Try again"}
        </button>
      </div>
    </header>
  );
}

// Plain links on purpose: with no connection each one is answered by this same saved page.
function SavedList({ days, today }: { days: DevotionalView[]; today: string }) {
  return (
    <ul className="flex flex-col gap-3">
      {days.map((d) => (
        <li key={d.date}>
          <a
            href={devotionalHref(d.date)}
            className={`flex items-center gap-4 rounded-2xl border px-4 py-3 ${
              d.date === today ? "border-accent-dark bg-accent/25" : "border-(--soft-line) bg-card"
            }`}
          >
            <span className="flex w-11 shrink-0 flex-col items-center rounded-xl bg-(--soft-2) py-1.5 leading-none">
              <span className="text-lg font-bold text-foreground">{Number(d.date.slice(8))}</span>
              <span className="mt-0.5 text-[0.65rem] font-semibold uppercase text-muted">{formatDay(d.date, { month: "short" })}</span>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold text-foreground">{d.title}</span>
              <span className="block truncate text-sm text-muted">
                {d.date === today ? "Today" : formatDay(d.date, { weekday: "long" })}
                {d.keyVerse && ` · ${d.keyVerse.reference}`}
              </span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden />
          </a>
        </li>
      ))}
    </ul>
  );
}

/**
 * The devotionals saved on this phone (roadmap 1.6), shown in place of any app screen opened with
 * no connection. With none saved, `children` (the plain "You're offline" screen) stays.
 */
export function OfflineScreen({ children }: { children: ReactNode }) {
  const [view, setView] = useState<{ saved: SavedDevotionals; day: string | null } | null>(null);

  useEffect(() => {
    idbSavedStore()
      .read()
      .then((saved) => {
        if (saved?.days.length) setView({ saved, day: dayFromPath(window.location.pathname) });
      })
      .catch(() => {
        // Storage is blocked: the plain screen stays.
      });
  }, []);

  if (!view) return children;
  const { saved, day } = view;
  const devotional = day ? saved.days.find((d) => d.date === day) : undefined;
  const today = lagosToday();
  const px = textSizePx[saved.textSize];

  return (
    <div data-theme={saved.theme} className="member-app min-h-dvh bg-surface text-foreground">
      {px !== 16 && <style>{`html{font-size:${px}px}`}</style>}
      <ConnectionBar />
      <main className={`mx-auto w-[90%] pb-12 pt-6 ${devotional ? "max-w-5xl" : "max-w-3xl"}`}>
        {devotional ? (
          <OfflineQueueProvider userId={saved.userId} hold>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- answered by the saved page, not the router */}
            <a href="/app/devotional" className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-accent-ink hover:underline">
              <LibraryBig className="h-4 w-4" aria-hidden /> All saved devotionals
            </a>
            <DevotionalReader
              devotional={devotional}
              shareUrl={devotionalHref(devotional.date)}
              end={<DevotionalFinished id={devotional.id} minutes={readingMinutes(devotional)} streak={noStreak} showStreak={false} />}
            />
          </OfflineQueueProvider>
        ) : (
          <>
            <h1 className="flex items-center gap-2 text-2xl font-semibold">
              <BookOpen className="h-6 w-6 text-accent-ink" aria-hidden /> Saved devotionals
            </h1>
            <p className="mb-5 mt-1 text-sm text-muted">
              {day ? "That day isn't saved on this phone. These are:" : "You can read these with no connection. The rest of the app needs the internet."}
            </p>
            <SavedList days={saved.days} today={today} />
          </>
        )}
      </main>
    </div>
  );
}
