"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, CloudUpload, Flame, Loader2 } from "lucide-react";
import { finishDevotional } from "@/lib/streak-actions";
import { readingSeconds, streakLabel, type Streak } from "@/lib/streak";
import { useOfflineQueue } from "./OfflineQueue";

type Status = "reading" | "saving" | "done" | "waiting" | "unsaved" | "refused";

/**
 * The end of a devotional (roadmap 1.9). Reaching it after a fair reading time records the reading
 * by itself; the button is for people who listened, or read it another way. With no connection
 * the reading waits on this phone and still counts for the day it was read.
 */
export function DevotionalFinished({
  id,
  minutes,
  streak,
  showStreak,
}: {
  id: string;
  /** Roughly how long this devotional takes to read. */
  minutes: number;
  streak: Streak;
  /** Off when the member has hidden the counter: readings are still recorded. */
  showStreak: boolean;
}) {
  const { enqueue, hold } = useOfflineQueue();
  const end = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  const [status, setStatus] = useState<Status>(streak.readToday ? "done" : "reading");
  const [now, setNow] = useState(streak);

  const finish = useCallback(async () => {
    if (started.current) return;
    started.current = true;
    const at = new Date().toISOString();
    setStatus("saving");
    if (navigator.onLine && !hold) {
      try {
        const result = await finishDevotional(id, at);
        if (result.ok) {
          setNow(result.streak);
          setStatus("done");
          return;
        }
        if (!result.retryable) {
          setStatus("refused");
          return;
        }
      } catch {
        // Couldn't reach the server: keep it on the phone.
      }
    }
    try {
      await enqueue("devotional-finished", { devotionalId: id, at });
      setStatus("waiting");
    } catch {
      // This browser keeps nothing: offer the button again.
      started.current = false;
      setStatus("unsaved");
    }
  }, [id, enqueue, hold]);

  useEffect(() => {
    if (status !== "reading" || !end.current || !("IntersectionObserver" in window)) return;
    const readyAt = Date.now() + readingSeconds(minutes) * 1000;
    let timer: number | undefined;
    const observer = new IntersectionObserver(([entry]) => {
      window.clearTimeout(timer);
      if (entry.isIntersecting) timer = window.setTimeout(() => void finish(), Math.max(1000, readyAt - Date.now()));
    });
    observer.observe(end.current);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [status, minutes, finish]);

  const counted = showStreak && now.current > 0;
  const text = {
    reading: { title: "Finished reading?", hint: "Reaching the end counts for today." },
    saving: { title: "Saving", hint: "Just a moment." },
    done: {
      title: counted ? streakLabel(now.current) : "Finished for today",
      hint: counted && now.current === 1 ? "Read again tomorrow to keep it going." : "Well done. See you tomorrow.",
    },
    waiting: { title: "Finished", hint: "Saved on this phone. It counts for today once you're back online." },
    unsaved: { title: "Not saved yet", hint: "Check your connection, then try again." },
    refused: { title: "This one couldn't be counted", hint: "Your other readings are safe." },
  }[status];
  const Icon = status === "saving" ? Loader2 : status === "waiting" ? CloudUpload : status === "done" && counted ? Flame : Check;

  return (
    <div ref={end} className="flex items-center gap-4 rounded-3xl border border-(--soft-line) bg-(--soft-1) p-4 lg:p-5">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-navy text-accent">
        <Icon className={`h-6 w-6 ${status === "saving" ? "animate-spin" : ""}`} aria-hidden />
      </span>
      <p role="status" className="min-w-0 flex-1">
        <span className="block font-semibold text-foreground">{text.title}</span>
        <span className="block text-sm text-muted">{text.hint}</span>
      </p>
      {(status === "reading" || status === "unsaved") && (
        <button
          type="button"
          onClick={() => void finish()}
          className="min-h-11 shrink-0 rounded-xl bg-navy px-4 text-sm font-semibold text-accent"
        >
          {status === "unsaved" ? "Try again" : "Mark as read"}
        </button>
      )}
    </div>
  );
}
