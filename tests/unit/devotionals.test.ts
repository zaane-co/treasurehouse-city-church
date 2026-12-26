import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  addDays,
  calendarDays,
  devotionalFromForm,
  devotionalState,
  firstFreeDay,
  isDay,
  libraryReadyAgain,
  monthOf,
  readiness,
  shiftMonth,
  validateDevotional,
} from "@/lib/devotionals";
import type { Role } from "@/lib/permissions";
import { fakeDb, type Op } from "./fake-db";
import { Redirect, form, redirectOf } from "./helpers";

const state = vi.hoisted(() => ({ db: null as unknown, role: "pastor" as string, audited: [] as string[] }));

vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Redirect(url);
  },
}));
vi.mock("@/lib/actions", async () => {
  const { text } = await vi.importActual<typeof import("@/lib/actions")>("@/lib/actions");
  const backTo = (path: string, flash: Record<string, string>) => {
    throw new Redirect(`${path}?${new URLSearchParams(flash)}`);
  };
  return {
    text,
    backTo,
    actionContext: async (href: string, allowed?: Role[]) => {
      if (allowed && !allowed.includes(state.role as Role)) backTo(href, { error: "Your role cannot make this change." });
      return { profile: { id: "p1", organizationId: "org1", branchId: "b1", role: state.role }, db: state.db };
    },
    audit: async (_db: unknown, _profile: unknown, action: string) => {
      state.audited.push(action);
    },
  };
});

const { saveDevotional, returnToDraft, deleteDevotional, addToLibrary } = await import("@/app/admin/devotionals/actions");

const complete = {
  date: "2030-01-05",
  topic: "Strength",
  memory_verse_ref: "Isaiah 40:31",
  memory_verse_text: "But they that wait upon the LORD",
  bible_reading: "Isaiah 40",
  exhortation: "Wait on him.",
  prayer_point: "Lord, strengthen me.",
};
const existing = { ...complete, id: "d1", updated_at: "2029-12-01T08:00:00.123456+00:00" };

function useDb(answer: (op: Op) => { data?: unknown; error?: unknown }) {
  const { db, ops } = fakeDb(answer);
  state.db = db;
  return ops;
}

beforeEach(() => {
  state.role = "pastor";
  state.audited = [];
});

describe("what a devotional needs", () => {
  it("lets a draft have gaps, but not go for approval", () => {
    const draft = devotionalFromForm(form({ date: "2030-01-05", topic: "Strength" }));
    expect(validateDevotional(draft, "draft")).toEqual({});
    expect(Object.keys(validateDevotional(draft, "review")).sort()).toEqual([
      "bibleReading", "exhortation", "memoryVerseRef", "memoryVerseText", "prayerPoint",
    ]);
  });

  it("never asks for further reading", () => {
    expect(validateDevotional(devotionalFromForm(form(complete)), "approved")).toEqual({});
  });

  it("refuses dates that don't exist and text that is too long", () => {
    const v = devotionalFromForm(form({ ...complete, date: "2030-02-30", topic: "x".repeat(151) }));
    expect(Object.keys(validateDevotional(v, "draft")).sort()).toEqual(["date", "topic"]);
  });

  it("counts a line break once", () => {
    expect(devotionalFromForm(form({ exhortation: "One\r\n\r\nTwo" })).exhortation).toBe("One\n\nTwo");
  });
});

describe("dates", () => {
  it("publishes an approved devotional on its date, not before", () => {
    expect(devotionalState("approved", "2030-01-05", "2030-01-04")).toBe("scheduled");
    expect(devotionalState("approved", "2030-01-05", "2030-01-05")).toBe("published");
    expect(devotionalState("review", "2030-01-05", "2030-01-06")).toBe("review");
  });

  it("shows whole weeks from Sunday, covering the month", () => {
    const days = calendarDays("2026-12");
    expect(days[0]).toBe("2026-11-29");
    expect(days[days.length - 1]).toBe("2027-01-02");
    expect(days.length % 7).toBe(0);
    // A February that starts on Sunday fills exactly four weeks.
    expect(calendarDays("2026-02")).toHaveLength(28);
  });

  it("moves across years and leap days", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(isDay("2027-02-29")).toBe(false);
  });

  it("falls back to this month for a bad address", () => {
    expect(monthOf("2026-13", "2026-12-26")).toBe("2026-12");
    expect(monthOf(undefined, "2026-12-26")).toBe("2026-12");
    expect(monthOf("2027-03", "2026-12-26")).toBe("2027-03");
  });

  it("counts ready days in a row from today and stops at the first gap", () => {
    expect(readiness("2026-12-26", ["2026-12-26", "2026-12-27", "2026-12-29"])).toEqual({ readyDays: 2, firstGap: "2026-12-28" });
    expect(readiness("2026-12-26", ["2026-12-27"])).toEqual({ readyDays: 0, firstGap: "2026-12-26" });
    expect(firstFreeDay("2026-12-31", ["2026-12-31"])).toBe("2027-01-01");
  });
});

describe("saving", () => {
  it("saves a new draft in the staff member's church and keeps it open", async () => {
    const ops = useDb(() => ({ data: { id: "d1" } }));
    const to = await redirectOf(() => saveDevotional({}, form({ date: "2030-01-05", topic: "Strength", intent: "draft" })));
    expect(ops[0]).toMatchObject({ table: "devotionals", action: "insert", values: { organization_id: "org1", status: "draft", exhortation: null } });
    expect(to).toContain("/admin/devotionals/d1?notice=");
    expect(state.audited).toEqual(["devotional.draft"]);
  });

  it("returns problems to the form without touching the database", async () => {
    const ops = useDb(() => ({ data: null }));
    const result = await saveDevotional({}, form({ date: "2030-01-05", topic: "Strength", intent: "review" }));
    expect(result.errors?.exhortation).toBeTruthy();
    expect(ops).toHaveLength(0);
  });

  it("stops an administrator approving, but lets them send it for approval", async () => {
    state.role = "administrator";
    const ops = useDb(() => ({ data: { id: "d1" } }));
    const refused = await saveDevotional({}, form({ ...complete, intent: "approved" }));
    expect(refused.message).toContain("Only a pastor");
    expect(ops).toHaveLength(0);
    await redirectOf(() => saveDevotional({}, form({ ...complete, intent: "review" })));
    expect(state.audited).toEqual(["devotional.submit"]);
  });

  it("approves and goes back to that month", async () => {
    useDb(() => ({ data: { id: "d1" } }));
    const to = await redirectOf(() => saveDevotional({}, form({ ...existing, intent: "approved" })));
    expect(to).toContain("month=2030-01");
    expect(decodeURIComponent(to)).toContain("Members can read it from Saturday");
    expect(state.audited).toEqual(["devotional.approve"]);
  });

  it("won't overwrite or approve a version the person hasn't seen", async () => {
    const ops = useDb(() => ({ data: null }));
    const result = await saveDevotional({}, form({ ...existing, intent: "approved" }));
    expect(ops[0].filters).toContainEqual(["eq", "updated_at", existing.updated_at]);
    expect(result.message).toContain("Someone else changed this devotional");
    expect(state.audited).toEqual([]);
  });

  it("says when the day is already taken", async () => {
    useDb(() => ({ error: { code: "23505" } }));
    const result = await saveDevotional({}, form({ ...complete, intent: "draft" }));
    expect(result.errors?.date).toContain("already has a devotional");
  });

  it("ignores a status it doesn't know", async () => {
    const ops = useDb(() => ({ data: { id: "d1" } }));
    expect((await saveDevotional({}, form({ ...complete, intent: "published" }))).message).toBeTruthy();
    expect(ops).toHaveLength(0);
  });
});

describe("the library", () => {
  it("saves without a date, whatever date is sent", async () => {
    const ops = useDb(() => ({ data: { id: "d1" } }));
    const to = await redirectOf(() => saveDevotional({}, form({ ...complete, library: "1", intent: "approved" })));
    expect(ops[0].values).toMatchObject({ devotional_date: null, status: "approved" });
    expect(to).toContain("/admin/devotionals/library?notice=");
  });

  it("still needs everything else before approval", () => {
    const v = devotionalFromForm(form({ topic: "Strength" }));
    expect(validateDevotional(v, "draft", true)).toEqual({});
    expect(validateDevotional(v, "review", true).exhortation).toBeTruthy();
    expect(validateDevotional(v, "draft").date).toBeTruthy();
  });

  it("is ready again 12 months after its last day", () => {
    expect(devotionalState("approved", null, "2026-12-26")).toBe("ready");
    expect(libraryReadyAgain(undefined, "2026-12-26")).toBeNull();
    expect(libraryReadyAgain("2026-12-20", "2026-12-26")).toBe("2027-12-20");
    expect(libraryReadyAgain("2025-12-26", "2026-12-26")).toBeNull();
    expect(libraryReadyAgain("2028-02-29", "2028-12-26")).toBe("2029-03-01");
  });

  it("lets only a pastor add a published devotional", async () => {
    const ops = useDb(() => ({ data: "lib1" }));
    await redirectOf(() => addToLibrary(form({ id: "d1" })));
    expect(ops[0]).toMatchObject({ table: "rpc:add_devotional_to_library", values: { p_id: "d1" } });
    expect(state.audited).toEqual(["devotional.library_add"]);
    state.role = "administrator";
    expect(await redirectOf(() => addToLibrary(form({ id: "d1" })))).toContain("error=");
    expect(ops).toHaveLength(1);
  });
});

describe("sending back and deleting", () => {
  it("lets a pastor send one back with a note", async () => {
    const ops = useDb(() => ({ data: { id: "d1", devotional_date: "2030-01-05" } }));
    await redirectOf(() => returnToDraft(form({ id: "d1", review_note: "Shorten it" })));
    expect(ops[0].values).toEqual({ status: "draft", review_note: "Shorten it" });
    expect(state.audited).toEqual(["devotional.return"]);
  });

  it("doesn't let an administrator send one back", async () => {
    state.role = "administrator";
    const ops = useDb(() => ({ data: { id: "d1", devotional_date: "2030-01-05" } }));
    expect(await redirectOf(() => returnToDraft(form({ id: "d1" })))).toContain("error=");
    expect(ops).toHaveLength(0);
  });

  it("never deletes an approved one", async () => {
    const ops = useDb(() => ({ data: null }));
    const to = await redirectOf(() => deleteDevotional(form({ id: "d1" })));
    expect(ops[0].filters).toContainEqual(["neq", "status", "approved"]);
    expect(to).toContain("error=");
    expect(state.audited).toEqual([]);
  });
});
