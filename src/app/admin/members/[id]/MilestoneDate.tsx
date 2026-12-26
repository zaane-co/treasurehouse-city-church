"use client";

import { useState } from "react";
import { inputClass } from "@/components/admin/ui";

/** A date or "Date not known": choosing one clears the other, so what is saved is what was meant last. */
export function MilestoneDate({ day, notKnown, today }: { day: string | null; notKnown: boolean; today: string }) {
  const [value, setValue] = useState({ day: day ?? "", notKnown });
  return (
    <>
      <label className="block text-sm font-medium text-foreground">
        Date
        <input
          name="achieved_on"
          type="date"
          max={today}
          value={value.day}
          onChange={(e) => setValue({ day: e.target.value, notKnown: false })}
          className={inputClass}
        />
      </label>
      <label className="flex items-center gap-2 py-2.5 text-sm text-foreground">
        <input
          type="checkbox"
          name="not_known"
          checked={value.notKnown}
          onChange={(e) => setValue({ day: "", notKnown: e.target.checked })}
          className="h-4 w-4 accent-navy"
        />
        Date not known
      </label>
    </>
  );
}
