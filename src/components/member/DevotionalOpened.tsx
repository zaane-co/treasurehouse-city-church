"use client";

import { useEffect, useRef } from "react";
import { track } from "@/lib/track";

/**
 * Records that a devotional was opened, once each time its page is shown. The reminder (1.9) skips
 * anyone who has already opened today's. Shows nothing.
 */
export function DevotionalOpened({ id }: { id: string }) {
  const sent = useRef<string | null>(null);
  useEffect(() => {
    if (sent.current === id) return;
    sent.current = id;
    track("devotional.opened", { devotional_id: id });
  }, [id]);
  return null;
}
