import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { AuthRetryableFetchError, AuthApiError } from "@supabase/supabase-js";

const state = vi.hoisted(() => ({
  result: { data: { user: null as null | { id: string } }, error: null as unknown },
  options: null as null | Record<string, unknown>,
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: (_url: string, _key: string, options: Record<string, unknown>) => {
    state.options = options;
    return { auth: { getUser: async () => state.result } };
  },
}));

const { updateSession } = await import("@/lib/supabase/middleware");
const visit = (path: string) => updateSession(new NextRequest(`http://localhost:3012${path}`));

beforeEach(() => {
  state.result = { data: { user: null }, error: null };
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
});
