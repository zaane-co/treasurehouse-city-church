import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { fakeSupabase } from "./helpers";

const state = vi.hoisted(() => ({ supabase: null as unknown, ok: true, profile: null as null | { role: string } }));

vi.mock("@/lib/supabase/link", () => ({ sessionFromLink: async () => ({ supabase: state.supabase, ok: state.ok }) }));
vi.mock("@/lib/auth", () => ({ supabaseConfigured: true, profileFor: vi.fn(async () => state.profile) }));

const callback = await import("@/app/auth/[audience]/callback/route");
const recovery = await import("@/app/auth/[audience]/recovery/route");
let sb: ReturnType<typeof fakeSupabase>;

beforeEach(() => {
  sb = fakeSupabase();
  state.supabase = sb;
  state.ok = true;
  state.profile = null;
});

const call = async (route: typeof callback, audience: string, query = "?code=abc") => {
  const res = await route.GET(new NextRequest(`http://localhost:3012/auth/${audience}/x${query}`), {
    params: Promise.resolve({ audience }),
  });
  return { status: res.status, to: res.headers.get("location")?.replace("http://localhost:3012", "") ?? null };
};

describe("Google return route", () => {
  it("lets staff into the dashboard", async () => {
    state.profile = { role: "administrator" };
    expect(await call(callback, "staff")).toEqual({ status: 307, to: "/admin" });
    const { profileFor } = await import("@/lib/auth");
    expect(profileFor).toHaveBeenCalledWith(sb);
  });

  it("signs out a non-staff Google account on the staff side", async () => {
    expect(await call(callback, "staff")).toEqual({ status: 307, to: "/admin/login?error=no-access" });
    expect(sb.auth.signOut).toHaveBeenCalledOnce();
  });

  it("signs out a member on the staff side", async () => {
    state.profile = { role: "member" };
    expect((await call(callback, "staff")).to).toBe("/admin/login?error=no-access");
  });

  it("lets any Google account into the member app", async () => {
    expect(await call(callback, "member")).toEqual({ status: 307, to: "/app" });
    expect(sb.auth.signOut).not.toHaveBeenCalled();
  });

  it("reports Google's own error on the right page", async () => {
    expect((await call(callback, "staff", "?error=access_denied")).to).toBe("/admin/login?error=google-failed");
    expect((await call(callback, "member", "?error=access_denied")).to).toBe("/login?error=google-failed");
  });

  it("reports a bad or used code", async () => {
    state.ok = false;
    expect((await call(callback, "member")).to).toBe("/login?error=google-failed");
  });

  it("gives 404 for any other audience", async () => {
    expect((await call(callback, "admin")).status).toBe(404);
  });
});

describe("reset link route", () => {
  it("sends staff to choose a password, keeping for=staff", async () => {
    expect((await call(recovery, "staff", "?token_hash=t&type=recovery")).to).toBe("/reset-password?for=staff");
  });

  it("sends members to choose a password", async () => {
    expect((await call(recovery, "member", "?token_hash=t&type=recovery")).to).toBe("/reset-password");
  });

  it("sends an expired link back to ask again", async () => {
    state.ok = false;
    expect((await call(recovery, "staff")).to).toBe("/forgot-password?for=staff&error=expired");
    expect((await call(recovery, "member")).to).toBe("/forgot-password?error=expired");
  });

  it("gives 404 for any other audience", async () => {
    expect((await call(recovery, "x")).status).toBe(404);
  });
});
