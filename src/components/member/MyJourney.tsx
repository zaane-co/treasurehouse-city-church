import { Check } from "lucide-react";
import { dayLabel } from "@/lib/devotional-view";
import { milestoneKinds, milestoneList } from "@/lib/milestones";

/** The milestones recorded for this member, down a line. What isn't recorded isn't mentioned. */
export function MyJourney({ rows }: { rows: { kind: string; achieved_on: string | null }[] }) {
  const recorded = milestoneList(rows).flatMap((m) => (m.record ? [m.record] : []));
  return (
    <div className="max-w-xl">
      <ol className="rounded-3xl border border-(--soft-line) bg-card p-5 lg:p-6">
        {recorded.map((m, i) => (
          <li key={m.kind} className="relative flex gap-4 pb-6 last:pb-0">
            {i < recorded.length - 1 && <span className="absolute bottom-0 left-[17px] top-9 w-0.5 bg-accent/60" aria-hidden />}
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy text-accent">
              <Check className="h-4 w-4" strokeWidth={3} aria-hidden />
            </span>
            <div className="min-w-0 pt-1">
              <p className="font-semibold text-foreground">{milestoneKinds[m.kind].mine}</p>
              {m.achieved_on && <p className="mt-0.5 text-sm text-muted">{dayLabel(m.achieved_on, { year: true })}</p>}
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-sm text-muted">Something missing or not right? Tell the church office and they&apos;ll put it right.</p>
    </div>
  );
}
