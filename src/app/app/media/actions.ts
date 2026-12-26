"use server";

import { createClient } from "@/lib/supabase/server";

const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
const whole = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.round(v))) : null);

/**
 * Saves where the signed-in member is in a sermon (roadmap 1.10), so it can resume there on any
 * phone. The database ignores drafts and unknown sermons. Never throws: a missed save only means
 * resuming from the one before.
 */
export async function saveSermonPosition(sermonId: string, positionSeconds: number, durationSeconds?: number | null) {
  if (!isId(sermonId)) return false;
  const position = whole(positionSeconds, 86400);
  if (position === null) return false;
  const duration = whole(durationSeconds, 86400);
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("save_sermon_position", {
      p_sermon_id: sermonId,
      p_position_seconds: position,
      p_duration_seconds: duration && duration > 0 ? duration : undefined,
    });
    if (error) {
      console.error("[sermons] position not saved", error.message);
      return false;
    }
    return data === true;
  } catch (e) {
    console.error("[sermons] position not saved", e);
    return false;
  }
}
