"use client";

import { useId, useState } from "react";
import { setDevotionalReminderTime } from "@/lib/reminder-actions";
import { reminderTimeLabel, reminderTimes } from "@/lib/reminder-times";

/** When the daily devotional reminder arrives. Saved straight away; put back if saving fails. */
export function ReminderTime({ initial }: { initial: string }) {
  const id = useId();
  const [time, setTime] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function change(next: string) {
    const before = time;
    setError(null);
    setTime(next);
    setSaving(true);
    try {
      const result = await setDevotionalReminderTime(next);
      if (!result.ok) throw new Error(result.error);
    } catch (e) {
      setTime(before);
      setError(e instanceof Error && e.message ? e.message : "Could not save that time.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-3xl border border-(--soft-line) bg-card px-4 py-3">
      <div className="flex min-h-11 items-center gap-3">
        <label htmlFor={id} className="min-w-0 flex-1">
          <span className="block font-medium text-foreground">Devotional reminder</span>
          <span className="block text-xs text-muted">Every day at this time, unless you&apos;ve already read it</span>
        </label>
        <select
          id={id}
          value={time}
          disabled={saving}
          onChange={(event) => change(event.target.value)}
          className="h-11 shrink-0 rounded-xl border border-border bg-card px-3 text-base text-foreground focus:border-accent-dark focus:outline-none focus:ring-2 focus:ring-accent/60 disabled:opacity-60"
        >
          {reminderTimes.map((t) => (
            <option key={t} value={t}>
              {reminderTimeLabel(t)}
            </option>
          ))}
        </select>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
    </section>
  );
}
