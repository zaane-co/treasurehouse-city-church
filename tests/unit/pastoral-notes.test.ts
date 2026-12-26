import { beforeEach, describe, expect, it, vi } from "vitest";
import { Redirect, form, redirectOf } from "./helpers";

type Call = { table: string; op: string; row?: unknown; options?: unknown; filters: [string, unknown][] };
const state = vi.hoisted(() => ({ calls: [] as Call[], memberFound: true, role: "pastor" }));

vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Redirect(url);
  },
}));
vi.mock("@/lib/actions", async () => {
  const real = await vi.importActual<typeof import("@/lib/actions")>("@/lib/actions");
  // A chainable stand-in for the Supabase query builder that records what was asked.
  const builder = (table: string) => {
    const call: Call = { table, op: "select", filters: [] };
    const chain: Record<string, unknown> = {
      select: () => chain,
      eq: (k: string, v: unknown) => (call.filters.push([k, v]), chain),
      maybeSingle: async () => ({ data: state.memberFound ? { id: "m1" } : null }),
      single: async () => ({ data: { id: "m-new" }, error: null }),
      insert: (row: unknown) => (Object.assign(call, { op: "insert", row }), state.calls.push(call), chain),
      upsert: (row: unknown, options: unknown) => (Object.assign(call, { op: "upsert", row, options }), state.calls.push(call), Promise.resolve({ error: null })),
      delete: () => (Object.assign(call, { op: "delete" }), state.calls.push(call), chain),
      then: (resolve: (v: unknown) => void) => resolve({ error: null }),
    };
    return chain;
  };
  return {
    text: real.text,
    actionContext: async () => ({
      profile: { id: "p1", organizationId: "org1", branchId: "b1", role: state.role },
      db: { from: builder },
    }),
    audit: async () => {},
    backTo: (path: string, flash: Record<string, string>) => {
      throw new Redirect(`${path}?${new URLSearchParams(flash)}`);
    },
  };
});

const members = await import("@/app/admin/members/actions");

beforeEach(() => {
  state.calls = [];
  state.memberFound = true;
  state.role = "pastor";
});

describe("pastoral notes", () => {
  it("are saved in their own table, not on the member", async () => {
    await redirectOf(() => members.savePastoralNotes(form({ id: "m1", pastoral_notes: "Visited on Sunday" })));
    const write = state.calls.find((c) => c.op === "upsert");
    expect(write?.table).toBe("member_pastoral_notes");
    expect(write?.row).toEqual({ member_id: "m1", notes: "Visited on Sunday", updated_by_profile_id: "p1" });
    expect(write?.options).toEqual({ onConflict: "member_id" });
    expect(state.calls.some((c) => c.table === "members" && c.op !== "select")).toBe(false);
  });

  it("clearing the notes deletes the row", async () => {
    await redirectOf(() => members.savePastoralNotes(form({ id: "m1", pastoral_notes: "  " })));
    const del = state.calls.find((c) => c.op === "delete");
    expect(del?.table).toBe("member_pastoral_notes");
    expect(del?.filters).toContainEqual(["member_id", "m1"]);
  });

  it("refuses a member from another church", async () => {
    state.memberFound = false;
    const to = await redirectOf(() => members.savePastoralNotes(form({ id: "m9", pastoral_notes: "x" })));
    expect(to).toContain("Member+not+found");
    expect(state.calls).toHaveLength(0);
  });

  it("a new member's notes go to the notes table when a pastor adds them", async () => {
    await redirectOf(() =>
      members.createMember(form({ first_name: "Ada", last_name: "Obi", membership_status: "active", pastoral_notes: "New convert" }))
    );
    const member = state.calls.find((c) => c.table === "members" && c.op === "insert");
    expect(member?.row).not.toHaveProperty("pastoral_notes");
    expect(state.calls.find((c) => c.table === "member_pastoral_notes")?.row).toEqual({
      member_id: "m-new",
      notes: "New convert",
      updated_by_profile_id: "p1",
    });
  });

  it("an administrator's notes on a new member are dropped", async () => {
    state.role = "administrator";
    await redirectOf(() =>
      members.createMember(form({ first_name: "Ada", last_name: "Obi", membership_status: "active", pastoral_notes: "Should not save" }))
    );
    expect(state.calls.some((c) => c.table === "member_pastoral_notes")).toBe(false);
  });
});
