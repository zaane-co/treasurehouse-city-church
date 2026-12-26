// When the daily devotional reminder can be sent (roadmap 1.9). Lagos time, every half hour: the
// same rule is enforced in supabase/migrations/20261226300200_devotional_reminders.sql.

/** Used until a member chooses a time. */
export const DEFAULT_REMINDER_TIME = "06:00";

/** "04:00", "04:30" ... "22:00". */
export const reminderTimes: string[] = Array.from({ length: 37 }, (_, i) => {
  const minutes = 4 * 60 + i * 30;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${minutes % 60 === 0 ? "00" : "30"}`;
});

export const isReminderTime = (value: unknown): value is string =>
  typeof value === "string" && reminderTimes.includes(value);

/** "06:30" as "6:30 am". */
export function reminderTimeLabel(time: string) {
  const [hour, minute] = time.split(":");
  const h = Number(hour);
  return `${h % 12 || 12}:${minute} ${h < 12 ? "am" : "pm"}`;
}
