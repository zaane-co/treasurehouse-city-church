"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { CloudUpload } from "lucide-react";
import { submitMyDetails } from "@/app/app/me/details/actions";
import type { MemberDetails } from "@/lib/member-details";
import { finishDevotional } from "@/lib/streak-actions";
import { createQueue, idbQueueStore, memoryQueueStore, type Handlers, type OfflineQueue } from "@/lib/offline-queue";

/**
 * How each kind of waiting change is sent. Add a kind here when a screen starts saving offline.
 * A change is dropped only when the server refuses it for good; anything else is tried again.
 */
const handlers: Handlers = {
  "my-details": async (payload) => {
    const result = await submitMyDetails(payload as MemberDetails);
    if (result.ok) return "sent";
    if (result.retryable) return "retry";
    return { rejected: result.message ?? "Your details couldn't be saved." };
  },
  "devotional-finished": async (payload) => {
    const { devotionalId, at } = payload as { devotionalId: string; at: string };
    const result = await finishDevotional(devotionalId, at);
    if (result.ok) return "sent";
    return result.retryable ? "retry" : { rejected: result.message };
  },
};

type QueueContext = {
  /** Changes on this phone that the server hasn't confirmed yet. */
  waiting: number;
  /** A change the server refused while sending in the background, to show once. */
  notice: string | null;
  enqueue: (kind: string, payload: unknown, opts?: { latestWins?: boolean }) => Promise<void>;
  flush: () => Promise<void>;
  /** Changes are only collected here; the app sends them when it next opens. */
  hold: boolean;
};

const Context = createContext<QueueContext | null>(null);

export function useOfflineQueue() {
  const ctx = useContext(Context);
  if (!ctx) throw new Error("useOfflineQueue needs <OfflineQueueProvider>");
  return ctx;
}

function openQueue(userId: string): OfflineQueue {
  try {
    if (typeof indexedDB !== "undefined") return createQueue(idbQueueStore(userId));
  } catch {
    // IndexedDB blocked (some private modes): fall back to memory for this visit.
  }
  return createQueue(memoryQueueStore());
}

/**
 * Sends waiting changes when the app opens, when the connection returns and when it comes back to
 * the front. With `hold` (the offline page) it only collects them.
 */
export function OfflineQueueProvider({ userId, hold = false, children }: { userId: string; hold?: boolean; children: ReactNode }) {
  const queue = useMemo(() => (typeof window === "undefined" ? null : openQueue(userId)), [userId]);
  const [waiting, setWaiting] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  const flush = useCallback(async () => {
    if (!queue) return;
    try {
      const report = navigator.onLine && !hold ? await queue.flush(handlers) : null;
      if (report?.rejected.length) setNotice(report.rejected[0].reason);
      setWaiting((await queue.pending()).length);
    } catch {
      // Storage unavailable: nothing to send.
    }
  }, [queue, hold]);

  const enqueue = useCallback<QueueContext["enqueue"]>(
    async (kind, payload, opts) => {
      if (!queue) return;
      await queue.enqueue(kind, payload, opts);
      setWaiting((await queue.pending()).length);
    },
    [queue],
  );

  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && void flush();
    // First send happens on the next tick, after the app has painted.
    const first = window.setTimeout(() => void flush(), 0);
    window.addEventListener("online", flush);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(first);
      window.removeEventListener("online", flush);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [flush]);

  const value = useMemo(() => ({ waiting, notice, enqueue, flush, hold }), [waiting, notice, enqueue, flush, hold]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** "2 waiting to send", in the top bar, until the server has them (P25). */
export function WaitingBadge() {
  const { waiting } = useOfflineQueue();
  if (waiting === 0) return null;
  return (
    <span
      role="status"
      className="inline-flex items-center gap-1.5 rounded-full bg-accent/40 px-2.5 py-1 text-xs font-semibold text-accent-ink"
    >
      <CloudUpload className="h-3.5 w-3.5" aria-hidden />
      {waiting} waiting to send
    </span>
  );
}
