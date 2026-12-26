import { createClient } from "@/lib/supabase/server";
import { DEFAULT_REMINDER_TIME, isReminderTime } from "@/lib/reminder-times";

/** The signed-in person's devotional reminder time, "HH:MM" in Lagos time. */
export async function devotionalReminderTime(): Promise<string> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("notification_preferences")
    .select("remind_at")
    .eq("category", "devotional")
    .maybeSingle();
  // Postgres gives "06:30:00".
  const time = (data?.remind_at as string | null | undefined)?.slice(0, 5);
  return isReminderTime(time) ? time : DEFAULT_REMINDER_TIME;
}
