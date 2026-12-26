/**
 * Small browser helpers for the installed member app (roadmap 0.21). Client-side only.
 */

import { forgetDevotionals } from "@/lib/saved-devotionals";

/** Asks the service worker and the browser to forget every saved file and devotional. Used on sign-out. */
export async function clearOfflineData() {
  try {
    navigator.serviceWorker?.controller?.postMessage({ type: "clear-caches" });
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch {
    // Nothing to clear, or storage is blocked: signing out still goes ahead.
  }
  await forgetDevotionals().catch(() => {});
}

/** True when the app is running from the home screen rather than a browser tab. */
export function isStandalone() {
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** iPhone or iPad, including iPads that report themselves as a Mac. */
export function isIos(userAgent: string, maxTouchPoints: number) {
  return /iphone|ipad|ipod/i.test(userAgent) || (/macintosh/i.test(userAgent) && maxTouchPoints > 1);
}
