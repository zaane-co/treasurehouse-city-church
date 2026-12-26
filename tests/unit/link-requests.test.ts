import { beforeEach, describe, expect, it, vi } from "vitest";
import { Redirect, form, redirectOf } from "./helpers";
import { linkError } from "@/lib/linking";

const state = vi.hoisted(() => ({
  calls: [] as { fn: string; args: Record<string, unknown> }[],
  error: null as null | { message: string },
  allowed: [] as string[],
}));

vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/actions", async () => {
  const real = await vi.importActual<typeof import("@/lib/actions")>("@/lib/actions");
  const db = {
    rpc: async (fn: string, args: Record<string, unknown>) => {
      state.calls.push({ fn, args });
      return { data: null, error: state.error };
    },
  };
  return {
    text: real.text,
    actionContext: async (_href: string, allowed: string[]) => {
      state.allowed = allowed;
      return { profile: { id: "p1", organizationId: "org1", branchId: "b1", role: "administrator" }, db };
    },
    backTo: (path: string, flash: { error?: string; notice?: string }) => {
      throw new Redirect(`${path}?${new URLSearchParams(flash as Record<string, string>)}`);
    },
  };
});

const actions = await import("@/app/admin/link-requests/actions");

beforeEach(() => {
  state.calls = [];
  state.error = null;
});

describe("linking a request", () => {
  it("asks the database to link, as the people roles", async () => {
    const to = await redirectOf(() => actions.linkRequest(form({ request_id: "r1", member_id: "m1" })));
    expect(state.calls).toEqual([{ fn: "resolve_link_request", args: { p_request_id: "r1", p_member_id: "m1" } }]);
    expect(state.allowed).toEqual(["super_admin", "pastor", "administrator"]);
    expect(to).toContain("notice=Linked");
  });

  it("needs a member record", async () => {
    const to = await redirectOf(() => actions.linkRequest(form({ request_id: "r1" })));
    expect(state.calls).toEqual([]);
    expect(new URL(to, "http://x").searchParams.get("error")).toBe("Choose a member record to link.");
  });

  it("explains a refusal in plain words", async () => {
    state.error = { message: "this member record already belongs to another login" };
    const to = await redirectOf(() => actions.linkRequest(form({ request_id: "r1", member_id: "m1" })));
    expect(new URL(to, "http://x").searchParams.get("error")).toBe("That member record already belongs to another login.");
  });

  it("declines with an optional note", async () => {
    await redirectOf(() => actions.declineRequest(form({ request_id: "r1", note: "Visitor" })));
    expect(state.calls).toEqual([{ fn: "decline_link_request", args: { p_request_id: "r1", p_note: "Visitor" } }]);
  });
});

describe("link error wording", () => {
  it.each([
    ["this request is not waiting any more", "Someone has already dealt with this request."],
    ["you cannot link to this member record", "You can only link to members in the branches you cover."],
    ["the request belongs to another church", "You can only link to members in the branches you cover."],
    ["you cannot decline this request", "You cannot change this request."],
    ["you cannot review this request", "You cannot change this request."],
    ["something else", "Could not link this account."],
    [undefined, "Could not link this account."],
  ])("%s", (message, words) => {
    expect(linkError(message)).toBe(words);
  });
});

describe("reviewing a possible duplicate", () => {
  it("keeps the new record", async () => {
    const to = await redirectOf(() => actions.reviewDuplicate(form({ request_id: "r1" })));
    expect(state.calls).toEqual([{ fn: "review_link_request", args: { p_request_id: "r1", p_member_id: undefined } }]);
    expect(new URL(to, "http://x").searchParams.get("notice")).toBe("Kept as a separate person.");
  });

  it("moves the login to the older record", async () => {
    const to = await redirectOf(() => actions.reviewDuplicate(form({ request_id: "r1", member_id: "m2" })));
    expect(state.calls).toEqual([{ fn: "review_link_request", args: { p_request_id: "r1", p_member_id: "m2" } }]);
    expect(new URL(to, "http://x").searchParams.get("notice")).toContain("Moved");
  });
});
