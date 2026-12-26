import { beforeEach, describe, expect, it, vi } from "vitest";
import { form } from "./helpers";

const state = vi.hoisted(() => ({
  rpc: [] as { fn: string; args: Record<string, unknown> }[],
  rpcError: null as null | { message: string },
  deletes: [] as { table: string; filters: [string, unknown][] }[],
  inserts: [] as { table: string; row: Record<string, unknown> }[],
  insertError: null as null | { message: string },
  rows: {} as Record<string, unknown>,
  user: "u1" as string | null,
}));

function query(table: string) {
  const filters: [string, unknown][] = [];
  const q = {
    delete: () => ((state.deletes.push({ table, filters }), q)),
    update: () => q,
    select: () => q,
    eq: (col: string, val: unknown) => ((filters.push([col, val]), q)),
    maybeSingle: async () => ({ data: state.rows[table] ?? null, error: null }),
    insert: async (row: Record<string, unknown>) => {
      state.inserts.push({ table, row });
      return { error: state.insertError };
    },
    then: (resolve: (v: unknown) => void) => resolve({ error: null }),
  };
  return q;
}

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "user-agent": "Mozilla/5.0 (iPhone)" }) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc: async (fn: string, args: Record<string, unknown>) => {
      state.rpc.push({ fn, args });
      return { data: null, error: state.rpcError };
    },
    from: query,
    auth: { getClaims: async () => ({ data: state.user ? { claims: { sub: state.user } } : null }) },
  }),
}));

const actions = await import("@/lib/notification-actions");

beforeEach(() => {
  state.rpc = [];
  state.rpcError = null;
  state.deletes = [];
  state.inserts = [];
  state.insertError = null;
  state.rows = { groups: { organization_id: "org1" }, profiles: { id: "p7" } };
  state.user = "u1";
});

const subscription = {
  endpoint: "https://fcm.googleapis.com/fcm/send/abc",
  keys: { p256dh: "B" + "A".repeat(86), auth: "a".repeat(22) },
};

describe("push subscriptions", () => {
  it("saves what the browser gave, with the device name", async () => {
    expect(await actions.savePushSubscription(subscription)).toEqual({ ok: true });
    expect(state.rpc).toEqual([
      {
        fn: "save_push_subscription",
        args: { p_endpoint: subscription.endpoint, p_p256dh: subscription.keys.p256dh, p_auth: subscription.keys.auth, p_user_agent: "Mozilla/5.0 (iPhone)" },
      },
    ]);
  });

  it("refuses an incomplete subscription without calling the database", async () => {
    expect(await actions.savePushSubscription({ endpoint: subscription.endpoint })).toMatchObject({ ok: false });
    expect(state.rpc).toEqual([]);
  });

  it("explains an unsupported push service", async () => {
    state.rpcError = { message: "not a push service address" };
    expect(await actions.savePushSubscription(subscription)).toEqual({ ok: false, error: "This browser's push service isn't supported." });
  });

  it("removes this browser's subscription", async () => {
    expect(await actions.removePushSubscription(subscription.endpoint)).toEqual({ ok: true });
    expect(state.deletes).toEqual([{ table: "push_subscriptions", filters: [["endpoint", subscription.endpoint]] }]);
  });
});

describe("preferences", () => {
  it("saves a known category", async () => {
    expect(await actions.setNotificationPreference("announcements", false)).toEqual({ ok: true });
    expect(state.rpc).toEqual([{ fn: "set_notification_preference", args: { p_category: "announcements", p_enabled: false } }]);
  });

  it("refuses an unknown one", async () => {
    expect(await actions.setNotificationPreference("marketing", false)).toMatchObject({ ok: false });
    expect(state.rpc).toEqual([]);
  });
});

describe("a leader messaging their group", () => {
  it("saves a Department/Cell broadcast for that group, as themselves", async () => {
    const result = await actions.messageMyGroup(form({ group_id: "g1", title: "Cell tonight", body: "7pm as usual" }));
    expect(result).toEqual({ ok: true });
    expect(state.inserts).toEqual([
      {
        table: "broadcasts",
        row: {
          organization_id: "org1",
          audience: "group",
          group_id: "g1",
          category: "groups",
          title: "Cell tonight",
          body: "7pm as usual",
          created_by_profile_id: "p7",
        },
      },
    ]);
  });

  it("keeps messages short enough for a phone", async () => {
    expect(await actions.messageMyGroup(form({ group_id: "g1", title: "x".repeat(81), body: "b" }))).toMatchObject({ ok: false });
    expect(state.inserts).toEqual([]);
  });

  it("says so when the database refuses (not their group)", async () => {
    state.insertError = { message: "new row violates row-level security policy" };
    expect(await actions.messageMyGroup(form({ group_id: "g1", title: "t", body: "b" }))).toEqual({
      ok: false,
      error: "You can only message a group you lead.",
    });
  });

  it("needs a sign-in", async () => {
    state.user = null;
    expect(await actions.messageMyGroup(form({ group_id: "g1", title: "t", body: "b" }))).toEqual({ ok: false, error: "Sign in first." });
  });
});
