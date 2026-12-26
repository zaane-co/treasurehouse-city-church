"use server";

import { createClient } from "@/lib/supabase/server";
import { isReminderTime } from "@/lib/reminder-times";

/** Saves when the signed-in person gets their daily devotional reminder. */
export async function setDevotionalReminderTime(time: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isReminderTime(time)) return { ok: false, error: "Choose a time from the list." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_devotional_reminder_time", { p_time: time });
  return error ? { ok: false, error: "Could not save that time." } : { ok: true };
}
