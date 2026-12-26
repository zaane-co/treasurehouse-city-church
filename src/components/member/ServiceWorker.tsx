"use client";

import { useEffect } from "react";

/**
 * Registers public/sw.js in production builds. In development it removes any worker left over
 * from a production run, so it can't serve stale build files while you edit.
 */
export function ServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") {
      navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister()));
      return;
    }
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      // Not fatal: the app works without it, just not offline.
    });
  }, []);
  return null;
}
