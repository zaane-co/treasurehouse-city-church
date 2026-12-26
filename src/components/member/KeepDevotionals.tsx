"use client";

import { useEffect } from "react";
import { lagosToday } from "@/lib/devotionals";
import type { TextSize, Theme } from "@/lib/member-prefs";
import { idbSavedStore, keepDevotionals } from "@/lib/saved-devotionals";

/**
 * Keeps the last two weeks of devotionals on this phone for reading offline (roadmap 1.6): when
 * the app opens, comes back to the front, or gets its connection back. Shows nothing.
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
