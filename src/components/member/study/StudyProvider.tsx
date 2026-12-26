"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { StudyItem } from "@/lib/study";
import { createStudyStore, idbStudyBackend, memoryStudyBackend, type StudyStore } from "@/lib/study-store";
import { syncStudy } from "@/app/app/study-actions";

/** What the member has picked in the text, or a highlight they tapped. */
export type Picked =
  | { type: "selection"; block: string; start: number; end: number; quote: string }
  | { type: "mark"; id: string };

type StudyContext = {
  /** Undefined on the list of everything; a date inside one devotional. */
  date?: string;
  items: StudyItem[];
  ready: boolean;
  waiting: number;
  save: StudyStore["save"];
  remove: StudyStore["remove"];
  picked: Picked | null;
  setPicked: React.Dispatch<React.SetStateAction<Picked | null>>;
  /** Opens the note editor for an item (a new one when `item` has no id yet). */
  editNote: (item: Partial<StudyItem> & Pick<StudyItem, "kind" | "devotional_date">) => void;
  noteDraft: (Partial<StudyItem> & Pick<StudyItem, "kind" | "devotional_date">) | null;
  closeNote: () => void;
};

const Context = createContext<StudyContext | null>(null);

/** The study tools of the nearest StudyProvider, or null outside one (the text then shows plain). */
export function useStudy() {
  return useContext(Context);
}

const stores = new Map<string, StudyStore>();

function storeFor(userId: string): StudyStore {
  let store = stores.get(userId);
  if (!store) {
    let backend;
    try {
      backend = typeof indexedDB === "undefined" ? memoryStudyBackend() : idbStudyBackend(userId);
    } catch {
      backend = memoryStudyBackend();
    }
    store = createStudyStore(backend);
    stores.set(userId, store);
  }
  return store;
}

/** Sends this phone's waiting changes, for a signed-in member. False if they couldn't go. */
export function syncNow(userId: string) {
  return storeFor(userId).sync(async (changes, since) => {
    const answer = await syncStudy(changes, since);
    if (!answer.ok || answer.userId !== userId) throw new Error(answer.ok ? "account changed" : answer.reason);
    return answer.result;
  });
}

/**
 * Highlights, bookmarks and notes for one member (roadmap 1.7). They're kept on the phone first,
 * so they work offline and show at once, then synced when the page opens, the connection comes
 * back, the member leaves the page, and shortly after each change.
 */
export function StudyProvider({ userId, date, children }: { userId: string; date?: string; children: React.ReactNode }) {
  const store = useMemo(() => storeFor(userId), [userId]);
  const [items, setItems] = useState<StudyItem[]>([]);
  const [ready, setReady] = useState(false);
  const [waiting, setWaiting] = useState(0);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [noteDraft, setNoteDraft] = useState<StudyContext["noteDraft"]>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [list, count] = await Promise.all([store.items(date), store.waiting()]);
      setItems(list);
      setWaiting(count);
    } finally {
      setReady(true);
    }
  }, [store, date]);

  const sync = useCallback(() => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    void syncNow(userId).then(refresh);
  }, [userId, refresh]);

  useEffect(() => {
    void refresh();
    sync();
    const stop = store.subscribe(() => {
      void refresh();
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(sync, 1500);
    });
    const onHide = () => document.visibilityState === "hidden" && sync();
    window.addEventListener("online", sync);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      stop();
      if (timer.current) clearTimeout(timer.current);
      window.removeEventListener("online", sync);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [store, refresh, sync]);

  const value = useMemo<StudyContext>(
    () => ({
      date,
      items,
      ready,
      waiting,
      save: store.save,
      remove: store.remove,
      picked,
      setPicked,
      editNote: setNoteDraft,
      noteDraft,
      closeNote: () => setNoteDraft(null),
    }),
    [date, items, ready, waiting, store, picked, noteDraft],
  );

  return <Context.Provider value={value}>{children}</Context.Provider>;
}
