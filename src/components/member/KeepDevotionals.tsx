"use client";

import { useEffect } from "react";
import type { DevotionalView } from "@/lib/devotional-view";
import { lagosToday } from "@/lib/devotionals";
import type { TextSize, Theme } from "@/lib/member-prefs";
import { savedTranslation, TRANSLATION_KEY } from "@/lib/passage-view";
import { idbBookStore, keepBooks } from "@/lib/saved-books";
import { idbSavedStore, keepDevotionals } from "@/lib/saved-devotionals";

let gettingBooks = false;

/** The Bible books this week's devotionals read from, in the reader's own translation first. */
async function keepThisWeeksBooks() {
  if (gettingBooks) return;
  gettingBooks = true;
  try {
    const saved = await idbSavedStore().read();
    if (saved) await keepBooksFor(saved.days);
  } catch {
    // Storage is blocked or the connection dropped: it tries again when the app is next opened.
  } finally {
    gettingBooks = false;
  }
}

async function keepBooksFor(days: DevotionalView[]) {
  let translation = savedTranslation(null);
  try {
    translation = savedTranslation(localStorage.getItem(TRANSLATION_KEY));
  } catch {}
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  await keepBooks(idbBookStore(), { days, today: lagosToday(), translation, saveData: connection?.saveData === true });
}

/**
 * Keeps the last two weeks of devotionals on this phone for reading offline (roadmap 1.6), and
 * the Bible books of this week's readings (1.5): when the app opens, comes back to the front, or
 * gets its connection back. Shows nothing.
 */
export function KeepDevotionals({ userId, theme, textSize }: { userId: string; theme: Theme; textSize: TextSize }) {
  useEffect(() => {
    let running = false;
    const keep = async () => {
      if (running || !navigator.onLine || document.visibilityState !== "visible") return;
      running = true;
      const result = await keepDevotionals(idbSavedStore(), { userId, prefs: { theme, textSize }, today: lagosToday() });
      running = false;
      // The page that shows them is saved again too, so it matches the app's current version.
      if (result === "saved" && "serviceWorker" in navigator) {
        void navigator.serviceWorker.ready.then((r) => r.active?.postMessage({ type: "keep-offline-page" }));
      }
      if (result !== "failed") void keepThisWeeksBooks();
    };
    const first = window.setTimeout(keep, 1500); // after the screen itself has loaded
    window.addEventListener("online", keep);
    document.addEventListener("visibilitychange", keep);
    return () => {
      window.clearTimeout(first);
      window.removeEventListener("online", keep);
      document.removeEventListener("visibilitychange", keep);
    };
  }, [userId, theme, textSize]);
  return null;
}
