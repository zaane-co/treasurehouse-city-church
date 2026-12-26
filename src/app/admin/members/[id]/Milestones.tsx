import { Check, ChevronDown } from "lucide-react";
import { SubmitButton } from "@/components/admin/ui";
import { lagosToday } from "@/lib/devotionals";
import { formatShortDate } from "@/lib/format";
import { milestoneKinds, milestoneList } from "@/lib/milestones";
import { removeMilestone, saveMilestone } from "../actions";
import { MilestoneDate } from "./MilestoneDate";

/** The member's spiritual milestones in their usual order (roadmap 1.21). Each opens to record it or change its date. */
export function Milestones({
  memberId,
  rows,
  canRecord,
}: {
  memberId: string;
  rows: { kind: string; achieved_on: string | null }[];
  canRecord: boolean;
}) {
  return (
    <ol className="divide-y divide-border">
      {milestoneList(rows).map(({ kind, record }) => {
        const { label } = milestoneKinds[kind];
        const line = (
          <>
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                record ? "bg-navy text-accent" : "border-2 border-dashed border-border"
              }`}
            >
              {record && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />}
            </span>
            <span className={`min-w-0 flex-1 ${record ? "font-medium text-foreground" : "text-muted"}`}>{label}</span>
            <span className="shrink-0 text-right text-muted">
              {record ? (record.achieved_on ? formatShortDate(record.achieved_on) : "Date not known") : "Not recorded"}
            </span>
          </>
        );
        if (!canRecord) {
          return (
            <li key={kind} className="flex items-center gap-3 px-5 py-3 text-sm">
              {line}
            </li>
          );
        }
        return (
          <li key={kind}>
            <details className="group text-sm">
              <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-3 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/70 [&::-webkit-details-marker]:hidden">
                {line}
                <ChevronDown className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <form action={saveMilestone} className="flex flex-wrap items-end gap-x-4 gap-y-3 px-5 pb-4 pl-14">
                <input type="hidden" name="id" value={memberId} />
                <input type="hidden" name="kind" value={kind} />
                <MilestoneDate
                  key={record?.achieved_on ?? String(record !== null)}
                  day={record?.achieved_on ?? null}
                  notKnown={record !== null && record.achieved_on === null}
                  today={lagosToday()}
                />
                <span className="flex gap-2">
                  <SubmitButton variant="secondary">{record ? "Save" : "Record"}</SubmitButton>
                  {record && (
                    <SubmitButton variant="ghost" formAction={removeMilestone}>
                      Remove
                    </SubmitButton>
                  )}
                </span>
              </form>
            </details>
          </li>
        );
      })}
    </ol>
  );
}
