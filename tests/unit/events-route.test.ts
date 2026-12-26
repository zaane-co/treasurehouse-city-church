import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const state = vi.hoisted(() => ({
  rpc: [] as { fn: string; args: Record<string, unknown> }[],
  user: "u1" as string | null,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc: async (fn: string, args: Record<string, unknown>) => {
      state.rpc.push({ fn, args });
      return { data: 1, error: null };
    },
    auth: { getClaims: async () => ({ data: state.user ? { claims: { sub: state.user } } : null }) },
  }),
}));

const { POST } = await import("@/app/api/events/route");

const send = (body: string, headers: Record<string, string> = {}) =>
  POST(
    new NextRequest("http://localhost:3012/api/events", {
      method: "POST",
      body,
      headers: { "content-type": "text/plain;charset=UTF-8", origin: "http://localhost:3012", host: "localhost:3012", "sec-fetch-site": "same-origin", ...headers },
    }),
  );

beforeEach(() => {
  state.rpc = [];
  state.user = "u1";
});

describe("usage events", () => {
  it("records a batch as the signed-in person, sendBeacon style", async () => {
    const res = await send(JSON.stringify({ source: "app", events: [{ event: "app.opened", props: { standalone: true } }] }));
    expect(res.status).toBe(204);
    expect(state.rpc).toEqual([
      { fn: "track_events", args: { p_events: [{ event: "app.opened", props: { standalone: true } }], p_source: "app" } },
    ]);
  });

  it("marks dashboard events as such, and anything else as the app", async () => {
    await send(JSON.stringify({ source: "admin", events: [{ event: "admin.page_viewed" }] }));
    await send(JSON.stringify({ source: "server", events: [{ event: "app.opened" }] }));
    expect(state.rpc.map((c) => c.args.p_source)).toEqual(["admin", "app"]);
  });

  it("sends at most 25 events on", async () => {
    await send(JSON.stringify({ events: Array.from({ length: 40 }, () => ({ event: "app.opened" })) }));
    expect((state.rpc[0].args.p_events as unknown[]).length).toBe(25);
  });

  it("doesn't track signed-out visitors", async () => {
    state.user = null;
    expect((await send(JSON.stringify({ events: [{ event: "app.opened" }] }))).status).toBe(204);
    expect(state.rpc).toEqual([]);
  });

  it("refuses other sites, oversized bodies and broken JSON", async () => {
    expect((await send("{}", { origin: "https://evil.example", "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect((await send("x".repeat(17 * 1024))).status).toBe(413);
    expect((await send("{not json")).status).toBe(400);
    expect(state.rpc).toEqual([]);
  });
});
