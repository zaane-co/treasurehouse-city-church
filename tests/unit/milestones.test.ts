import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isMilestoneKind, milestoneDay, milestoneKinds, milestoneList, milestoneProblem } from "@/lib/milestones";

const migration = readFileSync("supabase/migrations/20261226300600_member_milestones.sql", "utf8");

describe("spiritual milestones (1.21)", () => {
  it("knows the same kinds as the database", () => {
    const listed = /check \(kind in\s*\(([^)]+)\)/.exec(migration)![1].match(/\w+/g);
    expect(Object.keys(milestoneKinds)).toEqual(listed);
    expect(isMilestoneKind("decision")).toBe(true);
    expect(isMilestoneKind("toString")).toBe(false);
    expect(isMilestoneKind(null)).toBe(false);
  });

  it("lists all six in order, recorded or not", () => {
    const list = milestoneList([
      { kind: "ordination", achieved_on: null },
      { kind: "decision", achieved_on: "2020-03-01" },
      { kind: "from_a_newer_version", achieved_on: null },
    ]);
    expect(list.map((m) => m.kind)).toEqual(Object.keys(milestoneKinds));
    expect(list.filter((m) => m.record).map((m) => [m.kind, m.record!.achieved_on])).toEqual([["decision", "2020-03-01"], ["ordination", null]]);
  });

  it("takes a real day up to today, or not known", () => {
    const day = (typed: string | null, notKnown = false) => milestoneDay(typed, notKnown, "2026-12-26");
    expect(day("2026-12-26")).toEqual({ day: "2026-12-26" });
    expect(day("2026-12-27")).toEqual({ error: "The date can't be in the future." });
    expect(day("2026-12-27", true)).toEqual({ day: null });
    for (const bad of ["2026-02-30", "0202-01-01", "yesterday"]) expect(day(bad)).toEqual({ error: "Check the date." });
    expect(day(null)).toHaveProperty("error");
  });

  it("explains the database's refusals, by the names it uses", () => {
    for (const name of ["milestone_in_future", "milestone_finish_before_start"]) {
      expect(migration).toContain(`raise exception '${name}'`);
      expect(milestoneProblem(name)).not.toBe(milestoneProblem("anything else"));
    }
  });
});
