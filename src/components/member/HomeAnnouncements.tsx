"use client";

import { useState, useSyncExternalStore } from "react";
import { Check, Megaphone } from "lucide-react";
import { isRead, READ_COOKIE, withRead } from "@/lib/announcements-read";
import { PREF_MAX_AGE } from "@/lib/member-prefs";

export type HomeAnnouncement = { id: string; title: string; body: string; when: string };

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const readCookie = () =>
  document.cookie
    .split("; ")
    .find((c) => c.startsWith(`${READ_COOKIE}=`))
    ?.slice(READ_COOKIE.length + 1) ?? "";

/** Long enough to be cut short until "Read more" is pressed. */
const isLong = (body: string) => body.length > 300 || body.split("\n").length > 4;

/**
 * Church announcements across the top of Home's greeting card (roadmap 1.11), one at a time. "Got it"
 * puts one away on this phone and brings up the next; after the last, the card is as it always was.
 * They all stay in "From the church" further down. `read` is the cookie as the server saw it.
 */
export function HomeAnnouncements({ items, userId, read }: { items: HomeAnnouncement[]; userId: string; read: string }) {
  const cookie = useSyncExternalStore(subscribe, readCookie, () => read);
  const [openId, setOpenId] = useState<string | null>(null);
  const waiting = items.filter((a) => !isRead(cookie, userId, a.id));
  if (waiting.length === 0) return null;

  const [now] = waiting;
  const more = waiting.length - 1;
  const cut = isLong(now.body) && openId !== now.id;

  function putAway() {
    const secure = window.location.protocol === "https:" ? "; secure" : "";
    document.cookie = `${READ_COOKIE}=${withRead(readCookie(), userId, now.id)}; path=/; max-age=${PREF_MAX_AGE}; samesite=lax${secure}`;
    listeners.forEach((tell) => tell());
  }

  return (
    <section
      aria-label="Announcement"
      aria-live="polite"
      className="relative flex flex-col gap-4 bg-accent px-6 py-5 text-accent-foreground lg:flex-row lg:items-center lg:gap-8 lg:px-9"
    >
      <div className="flex min-w-0 flex-1 items-start gap-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-navy text-accent">
          <Megaphone className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0 max-w-[70ch] flex-1">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-foreground/75">Announcement · {now.when}</p>
          <h2 className="mt-1 text-lg font-semibold leading-snug">{now.title}</h2>
          <p className={`mt-1 whitespace-pre-line break-words text-[0.95rem] leading-relaxed ${cut ? "line-clamp-4" : ""}`}>{now.body}</p>
          {cut && (
            <button type="button" onClick={() => setOpenId(now.id)} className="mt-1 min-h-11 text-sm font-semibold underline underline-offset-4">
              Read more
            </button>
          )}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-4 pl-15 lg:flex-row-reverse lg:pl-0">
        <button
          type="button"
          onClick={putAway}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-navy px-5 text-sm font-semibold text-white transition-transform active:scale-[0.98]"
        >
          <Check className="h-4 w-4 text-accent" aria-hidden /> Got it
        </button>
        {more > 0 && <span className="text-sm text-accent-foreground/75">{more} more</span>}
      </div>
    </section>
  );
}
