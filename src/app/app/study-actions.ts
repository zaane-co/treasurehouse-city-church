"use server";

import { createClient } from "@/lib/supabase/server";
import { syncStudyItems, type StudyItem, type SyncResult } from "@/lib/study";
import { MAX_SYNC_CHANGES } from "@/lib/study-store";

export type StudySyncAnswer = { ok: true; userId: string; result: SyncResult } | { ok: false; reason: "signed-out" | "failed" };

/**
 * Sends the phone's changed highlights, bookmarks and notes and returns everything changed since
 * `since` (roadmap 1.7). Answers with whose items they are, so a phone that has switched accounts
 * never mixes them. The database keeps each member's items to themselves.
 */
export async function syncStudy(changes: StudyItem[], since: number): Promise<StudySyncAnswer> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, reason: "signed-out" };
  // The app never sends more than this at once; refusing (not trimming) keeps the phone from
  // marking changes as sent that the server never saw.
  if (!Array.isArray(changes) || changes.length > MAX_SYNC_CHANGES) return { ok: false, reason: "failed" };
  try {
    const result = await syncStudyItems(supabase, changes, Number(since) || 0);
    return { ok: true, userId: user.id, result };
  } catch (e) {
    console.error("[study] sync failed", e);
    return { ok: false, reason: "failed" };
  }
}
