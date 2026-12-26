"use client";

import { useEffect } from "react";
import { clearOfflineData } from "@/components/member/pwa";
import { deleteAllQueues } from "@/lib/offline-queue";
import { currentSubscription } from "@/lib/push-client";
import { deleteAllStudyData } from "@/lib/study-store";

/**
 * This phone's session was ended elsewhere (a lost phone revoked by a Super Admin, or "Sign out
 * everywhere"). Removes what it kept for offline use and stops its notifications, as signing out
 * here would have (roadmap 1.1, P18). The server already removed its push subscription.
 */
export function EndedOnThisPhone() {
  useEffect(() => {
    void (async () => {
      await Promise.all([
        clearOfflineData(),
        deleteAllQueues(),
        deleteAllStudyData(),
        currentSubscription()
          .then((sub) => sub?.unsubscribe())
          .catch(() => {}),
      ]);
      window.history.replaceState(null, "", "/login?notice=ended");
    })();
  }, []);
  return null;
}
