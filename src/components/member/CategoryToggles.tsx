"use client";

import { useState } from "react";
import { setNotificationPreference } from "@/lib/notification-actions";
import { Switch } from "./Switch";

type Category = { key: string; label: string; hint: string };

/** One switch per kind of message. Saved straight away; put back if saving fails. */
export function CategoryToggles({ categories, initial }: { categories: Category[]; initial: Record<string, boolean> }) {
  const [prefs, setPrefs] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  async function change(key: string, next: boolean) {
    setError(null);
    setPrefs((p) => ({ ...p, [key]: next }));
    try {
      const result = await setNotificationPreference(key, next);
      if (!result.ok) throw new Error(result.error);
    } catch (e) {
      setPrefs((p) => ({ ...p, [key]: !next }));
      setError(e instanceof Error && e.message ? e.message : "Could not save that choice.");
    }
  }

  return (
    <section className="overflow-hidden rounded-3xl border border-(--soft-line) bg-card">
      <ul className="divide-y divide-(--soft-line)">
        {categories.map((c) => (
          <li key={c.key}>
            <Switch checked={prefs[c.key] ?? true} onChange={(next) => change(c.key, next)} label={c.label} hint={c.hint} />
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="border-t border-(--soft-line) px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}
    </section>
  );
}
