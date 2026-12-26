"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { parseStreak, type Streak } from "@/lib/streak";

export type FinishResult = { ok: true; streak: Streak } | { ok: false; message: string; retryable: boolean };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Records that the signed-in person finished a devotional, at `at` on their phone. Also called by
 * the offline queue; the database keeps one reading a day, so sending one twice is harmless.
 */
export async function finishDevotional(devotionalId: string, at: string): Promise<FinishResult> {
  const time = typeof at === "string" ? Date.parse(at) : NaN;
  if (!UUID.test(String(devotionalId)) || Number.isNaN(time)) {
    return { ok: false, message: "That reading couldn't be counted.", retryable: false };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("finish_devotional", {
    p_devotional_id: devotionalId,
    p_at: new Date(time).toISOString(),
  });
  if (error) {
    // P0002: that devotional is gone. 22023: read more than 30 days ago. Anything else may pass.
    const refused = error.code === "P0002" || error.code === "22023";
    return {
      ok: false,
      message: refused ? "That reading couldn't be counted." : "We couldn't save that yet.",
      retryable: !refused,
    };
  }
  revalidatePath("/app");
  return { ok: true, streak: parseStreak(data) };
}
