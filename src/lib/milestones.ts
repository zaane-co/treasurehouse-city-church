/**
 * Spiritual milestones (roadmap 1.21): what staff record on a member's page and the member reads
 * in the app. Kept in public.member_milestones, one row per kind.
 */
export const milestoneKinds = {
  decision: { label: "Decision for Christ", mine: "Gave my life to Christ" },
  water_baptism: { label: "Water baptism", mine: "Baptised in water" },
  spirit_baptism: { label: "Holy Spirit baptism", mine: "Baptised in the Holy Spirit" },
  foundation_started: { label: "Foundation School started", mine: "Started Foundation School" },
  foundation_finished: { label: "Foundation School finished", mine: "Finished Foundation School" },
  ordination: { label: "Ordained as a worker", mine: "Ordained as a worker" },
} as const;

export type MilestoneKind = keyof typeof milestoneKinds;
/** achieved_on is empty when it happened but the day isn't known. */
export type Milestone = { kind: MilestoneKind; achieved_on: string | null };

export const isMilestoneKind = (value: unknown): value is MilestoneKind =>
  typeof value === "string" && Object.hasOwn(milestoneKinds, value);

/** Every milestone in the usual order, with the member's own record of each where there is one. */
export function milestoneList(rows: { kind: string; achieved_on: string | null }[]): { kind: MilestoneKind; record: Milestone | null }[] {
  return (Object.keys(milestoneKinds) as MilestoneKind[]).map((kind) => {
    const row = rows.find((r) => r.kind === kind);
    return { kind, record: row ? { kind, achieved_on: row.achieved_on } : null };
  });
}

/** The day typed for a milestone, or what to tell the person. "Not known" wins over a day. */
export function milestoneDay(typed: string | null, notKnown: boolean, today: string): { day: string | null } | { error: string } {
  if (notKnown) return { day: null };
  if (!typed) return { error: "Choose the date, or tick “Date not known”." };
  const date = /^\d{4}-\d{2}-\d{2}$/.test(typed) ? new Date(`${typed}T00:00:00Z`) : null;
  if (!date || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== typed || typed < "1900") return { error: "Check the date." };
  if (typed > today) return { error: "The date can't be in the future." };
  return { day: typed };
}

/** The database's refusals (20261226300600) as a sentence. */
export function milestoneProblem(message: string): string {
  if (message.includes("milestone_in_future")) return "The date can't be in the future.";
  if (message.includes("milestone_finish_before_start")) return "Foundation School can't finish before it started. Check both dates.";
  return "Could not save the milestone. Try again.";
}
