import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

vi.mock("@/lib/supabase/server", () => ({ createClient: async () => null }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

const { profileFor } = await import("@/lib/auth");

type Row = Record<string, unknown> | null;

/** A pretend signed-in client: one login, one profile row (as RLS would return it) and the church's branches. */
function client(user: { id: string; email?: string } | null, profile: Row, firstBranch: Row = { id: "branch-first" }) {
  const filters: [string, string, unknown][] = [];
  const query = (table: string) => {
    const q = {
      select: () => q,
      eq: (col: string, val: unknown) => (filters.push([table, col, val]), q),
      order: () => q,
      limit: () => q,
      maybeSingle: async () => ({ data: table === "profiles" ? profile : firstBranch }),
    };
    return q;
  };
  const db = { auth: { getUser: async () => ({ data: { user } }) }, from: vi.fn(query) };
  return { db: db as unknown as SupabaseClient, filters, from: db.from };
}

const branch = (id: string, org: string, created: string, active = true) => ({
  branch_id: id,
  branches: { organization_id: org, is_active: active, created_at: created },
});

describe("staff profile lookup", () => {
  it("is empty when nobody is signed in", async () => {
    const { db, from } = client(null, null);
    expect(await profileFor(db)).toBeNull();
    expect(from).not.toHaveBeenCalled();
  });

  it("finds the profile by the login it is linked to, never by email", async () => {
    const { db, filters } = client({ id: "login-1", email: "pastor@church.test" }, null);
    expect(await profileFor(db)).toBeNull();
    expect(filters).toContainEqual(["profiles", "user_id", "login-1"]);
    expect(filters.some(([, col]) => col === "email")).toBe(false);
  });

  it("is empty for a profile with no role", async () => {
    const { db } = client({ id: "login-1" }, { id: "p1", full_name: "A", email: "a@x.test", user_roles: [], branch_access: [] });
    expect(await profileFor(db)).toBeNull();
  });

  it("uses the highest role and the first branch the person covers", async () => {
    const { db, from } = client(
      { id: "login-1" },
      {
        id: "p1",
        full_name: "Grace",
        email: "grace@church.test",
        user_roles: [
          { role: "finance_officer", organization_id: "org-1" },
          { role: "pastor", organization_id: "org-1" },
        ],
        branch_access: [
          branch("b-late", "org-1", "2026-03-01"),
          branch("b-closed", "org-1", "2025-01-01", false),
          branch("b-other-church", "org-2", "2024-01-01"),
          branch("b-early", "org-1", "2026-01-01"),
        ],
      }
    );
    expect(await profileFor(db)).toEqual({
      id: "p1",
      fullName: "Grace",
      email: "grace@church.test",
      role: "pastor",
      organizationId: "org-1",
      branchId: "b-early",
    });
    expect(from).toHaveBeenCalledTimes(1);
  });

  it("falls back to the church's first active branch for whole-church staff", async () => {
    const { db, filters } = client(
      { id: "login-1", email: "admin@church.test" },
      { id: "p1", full_name: null, email: null, user_roles: [{ role: "super_admin", organization_id: "org-1" }], branch_access: [] }
    );
    const profile = await profileFor(db);
    expect(profile).toMatchObject({ role: "super_admin", branchId: "branch-first", fullName: "admin@church.test", email: "admin@church.test" });
    expect(filters).toContainEqual(["branches", "organization_id", "org-1"]);
    expect(filters).toContainEqual(["branches", "is_active", true]);
  });
});
