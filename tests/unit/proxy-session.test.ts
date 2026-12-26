import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { AuthRetryableFetchError, AuthApiError } from "@supabase/supabase-js";

const state = vi.hoisted(() => ({
  result: { data: { user: null as null | { id: string } }, error: null as unknown },
  options: null as null | Record<string, unknown>,
  rpc: [] as { fn: string; args: Record<string, unknown> }[],
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: (_url: string, _key: string, options: Record<string, unknown>) => {
    state.options = options;
    return {
      auth: { getUser: async () => state.result },
      rpc: async (fn: string, args: Record<string, unknown>) => {
        state.rpc.push({ fn, args });
        return { data: null, error: null };
      },
    };
  },
}));

const { updateSession } = await import("@/lib/supabase/middleware");
const visit = (path: string, headers: Record<string, string> = {}) =>
  updateSession(new NextRequest(`http://localhost:3012${path}`, { headers }));

beforeEach(() => {
  state.result = { data: { user: null }, error: null };
  state.rpc = [];
});

describe("the proxy", () => {
  it("sends signed-out visitors to the right sign-in page", async () => {
    state.result.error = new AuthApiError("Auth session missing", 400, "session_not_found");
    expect((await visit("/app/me")).headers.get("location")).toBe("http://localhost:3012/login");
    expect((await visit("/admin/finance")).headers.get("location")).toBe("http://localhost:3012/admin/login");
  });

  it("never sends anyone to sign in because the network failed", async () => {
    state.result.error = new AuthRetryableFetchError("fetch failed", 0);
    for (const path of ["/app", "/app/me", "/admin"]) {
      const res = await visit(path);
      expect(res.headers.get("location")).toBeNull();
      expect(res.status).toBe(200);
    }
  });

  it("lets signed-in people through", async () => {
    state.result.data.user = { id: "u1" };
    expect((await visit("/app")).headers.get("location")).toBeNull();
  });

  it("keeps the session in cookies page scripts can't read", async () => {
    await visit("/");
    expect(state.options?.cookieOptions).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/" });
  });

  it("notes the device once, then not again for 15 minutes", async () => {
    state.result.data.user = { id: "u1" };
    const ua = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36";
    const first = await visit("/app", { "user-agent": ua });
    expect(state.rpc).toEqual([{ fn: "touch_device", args: { p_label: "Chrome on Android", p_user_agent: ua } }]);
    const cookie = first.cookies.get("thcc_device_seen");
    expect(cookie).toMatchObject({ value: "u1", httpOnly: true, maxAge: 900 });

    await visit("/app/me", { "user-agent": ua, cookie: "thcc_device_seen=u1" });
    expect(state.rpc).toHaveLength(1);
    // Someone else signing in on the same browser is noted straight away.
    state.result.data.user = { id: "u2" };
    await visit("/app", { "user-agent": ua, cookie: "thcc_device_seen=u1" });
    expect(state.rpc).toHaveLength(2);
  });

  it("doesn't note devices on public pages", async () => {
    state.result.data.user = { id: "u1" };
    await visit("/about");
    expect(state.rpc).toEqual([]);
  });
});
