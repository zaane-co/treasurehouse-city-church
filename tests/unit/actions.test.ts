import { beforeEach, describe, expect, it, vi } from "vitest";
import { Redirect, fakeSupabase, form, redirectOf } from "./helpers";

const state = vi.hoisted(() => ({ supabase: null as unknown, profile: null as null | { role: string } }));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Redirect(url);
  },
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => state.supabase }));
vi.mock("@/lib/origin", () => ({ requestOrigin: async () => "http://localhost:3012" }));
vi.mock("@/lib/auth", () => ({
  supabaseConfigured: true,
  profileFor: vi.fn(async () => state.profile),
}));

const actions = await import("@/app/(auth)/actions");
let sb: ReturnType<typeof fakeSupabase>;

beforeEach(() => {
  sb = fakeSupabase();
  state.supabase = sb;
  state.profile = null;
});

const creds = form({ email: " Pastor@Church.test ", password: "secret123" });

describe("staff sign-in", () => {
  it("lets staff into the dashboard", async () => {
    state.profile = { role: "pastor" };
    expect(await redirectOf(() => actions.signInStaff(creds))).toBe("/admin");
    expect(sb.auth.signInWithPassword).toHaveBeenCalledWith({ email: "Pastor@Church.test", password: "secret123" });
    expect(sb.auth.signOut).not.toHaveBeenCalled();
    // The staff check reads with the client that just signed in, not by email with the service key.
    const { profileFor } = await import("@/lib/auth");
    expect(profileFor).toHaveBeenCalledWith(sb);
  });

  it("signs out and refuses an account with no church profile", async () => {
    expect(await redirectOf(() => actions.signInStaff(creds))).toBe("/admin/login?error=no-access");
    expect(sb.auth.signOut).toHaveBeenCalledOnce();
  });

  it("signs out and refuses a member", async () => {
    state.profile = { role: "member" };
    expect(await redirectOf(() => actions.signInStaff(creds))).toBe("/admin/login?error=no-access");
    expect(sb.auth.signOut).toHaveBeenCalledOnce();
  });

  it("reports a wrong password on the staff page", async () => {
    sb.auth.signInWithPassword.mockResolvedValueOnce({ error: { message: "Invalid login credentials" } });
    expect(await redirectOf(() => actions.signInStaff(creds))).toBe("/admin/login?error=wrong-password");
  });

  it("sends Google back to the staff return route", async () => {
    expect(await redirectOf(() => actions.googleStaff())).toBe("https://accounts.google.test/o");
    expect(sb.auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: { redirectTo: "http://localhost:3012/auth/staff/callback", queryParams: { prompt: "select_account" } },
    });
  });

  it("signs staff out to the staff page", async () => {
    expect(await redirectOf(() => actions.signOutStaff())).toBe("/admin/login");
    expect(sb.auth.signOut).toHaveBeenCalledOnce();
  });
});

describe("member sign-in", () => {
  it("lets any account in, with no staff check", async () => {
    expect(await redirectOf(() => actions.signInMember(creds))).toBe("/app");
    expect(sb.auth.signOut).not.toHaveBeenCalled();
  });

  it("lets staff use the member side too", async () => {
    state.profile = { role: "super_admin" };
    expect(await redirectOf(() => actions.signInMember(creds))).toBe("/app");
  });

  it("reports a wrong password on the member page", async () => {
    sb.auth.signInWithPassword.mockResolvedValueOnce({ error: { message: "Invalid login credentials" } });
    expect(await redirectOf(() => actions.signInMember(creds))).toBe("/login?error=wrong-password");
  });

  it("sends Google back to the member return route", async () => {
    await redirectOf(() => actions.googleMember());
    expect(sb.auth.signInWithOAuth).toHaveBeenCalledWith(
      expect.objectContaining({
        options: expect.objectContaining({ redirectTo: "http://localhost:3012/auth/member/callback" }),
      })
    );
  });

  it("reports a Google failure on the member page", async () => {
    sb.auth.signInWithOAuth.mockResolvedValueOnce({ data: { url: null }, error: null });
    expect(await redirectOf(() => actions.googleMember())).toBe("/login?error=google-failed");
  });

  it("signs members out to the member page", async () => {
    expect(await redirectOf(() => actions.signOutMember())).toBe("/login");
  });
});

describe("forgot password", () => {
  it("member reset link returns to the member recovery route", async () => {
    expect(await redirectOf(() => actions.requestPasswordReset(form({ email: " A@B.test " })))).toBe(
      "/forgot-password?notice=sent"
    );
    expect(sb.auth.resetPasswordForEmail).toHaveBeenCalledWith("a@b.test", {
      redirectTo: "http://localhost:3012/auth/member/recovery",
    });
  });

  it("staff reset link returns to the staff recovery route and keeps for=staff", async () => {
    expect(await redirectOf(() => actions.requestPasswordReset(form({ email: "a@b.test", for: "staff" })))).toBe(
      "/forgot-password?for=staff&notice=sent"
    );
    expect(sb.auth.resetPasswordForEmail).toHaveBeenCalledWith("a@b.test", {
      redirectTo: "http://localhost:3012/auth/staff/recovery",
    });
  });

  it("asks for an email when the field is blank", async () => {
    expect(await redirectOf(() => actions.requestPasswordReset(form({ email: "  ", for: "staff" })))).toBe(
      "/forgot-password?for=staff&error=no-email"
    );
    expect(sb.auth.resetPasswordForEmail).not.toHaveBeenCalled();
  });

  it("says the same thing whether or not the account exists", async () => {
    sb.auth.resetPasswordForEmail.mockResolvedValueOnce({ error: { status: 400 } });
    expect(await redirectOf(() => actions.requestPasswordReset(form({ email: "nobody@b.test" })))).toBe(
      "/forgot-password?notice=sent"
    );
  });

  it("asks people to wait when Supabase rate-limits", async () => {
    sb.auth.resetPasswordForEmail.mockResolvedValueOnce({ error: { status: 429 } });
    expect(await redirectOf(() => actions.requestPasswordReset(form({ email: "a@b.test" })))).toBe(
      "/forgot-password?error=too-many"
    );
  });
});

describe("choosing a new password", () => {
  it("rejects a short password", async () => {
    expect(await redirectOf(() => actions.updatePassword(form({ password: "short", confirm: "short", for: "staff" })))).toBe(
      "/reset-password?for=staff&error=too-short"
    );
    expect(sb.auth.updateUser).not.toHaveBeenCalled();
  });

  it("rejects passwords that don't match", async () => {
    expect(await redirectOf(() => actions.updatePassword(form({ password: "longenough1", confirm: "longenough2" })))).toBe(
      "/reset-password?error=mismatch"
    );
  });

  it("sends people with no reset session back to ask again", async () => {
    sb.auth.getUser.mockResolvedValueOnce({ data: { user: null } });
    expect(await redirectOf(() => actions.updatePassword(form({ password: "longenough1", confirm: "longenough1" })))).toBe(
      "/forgot-password?error=expired"
    );
  });

  it("saves, signs out, and returns staff to the staff page", async () => {
    expect(
      await redirectOf(() => actions.updatePassword(form({ password: "longenough1", confirm: "longenough1", for: "staff" })))
    ).toBe("/admin/login?notice=password-updated");
    expect(sb.auth.updateUser).toHaveBeenCalledWith({ password: "longenough1" });
    expect(sb.auth.signOut).toHaveBeenCalledOnce();
  });

  it("returns members to the member page", async () => {
    expect(await redirectOf(() => actions.updatePassword(form({ password: "longenough1", confirm: "longenough1" })))).toBe(
      "/login?notice=password-updated"
    );
  });
});
