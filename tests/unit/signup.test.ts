import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Redirect, fakeSupabase, form, redirectOf } from "./helpers";

const state = vi.hoisted(() => ({ supabase: null as unknown, human: true, token: null as string | null }));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Redirect(url);
  },
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => state.supabase }));
vi.mock("@/lib/origin", () => ({ requestOrigin: async () => "http://localhost:3012" }));
vi.mock("@/lib/auth", () => ({ supabaseConfigured: true, profileFor: vi.fn(async () => null) }));
vi.mock("@/lib/turnstile", () => ({
  verifyTurnstile: vi.fn(async (token: string | null) => {
    state.token = token;
    return state.human;
  }),
}));

const actions = await import("@/app/(auth)/actions");
const { verifyTurnstile } = await import("@/lib/turnstile");
let sb: ReturnType<typeof fakeSupabase>;

beforeEach(() => {
  sb = fakeSupabase();
  state.supabase = sb;
  state.human = true;
  state.token = null;
});

const details = (extra: Record<string, string> = {}) =>
  form({ full_name: " Ada Obi ", email: " Ada@Church.test ", password: "secret123", "cf-turnstile-response": "tok", ...extra });
const errorOf = (to: string) => new URL(to, "http://x").searchParams.get("error");

describe("member sign-up", () => {
  it("creates a login and asks them to confirm their email", async () => {
    expect(await redirectOf(() => actions.signUpMember(details()))).toBe("/login?notice=check-email");
    expect(sb.auth.signUp).toHaveBeenCalledWith({
      email: "ada@church.test",
      password: "secret123",
      options: { emailRedirectTo: "http://localhost:3012/auth/member/callback", data: { full_name: "Ada Obi" } },
    });
    expect(verifyTurnstile).toHaveBeenCalledWith("tok", "203.0.113.9");
  });

  it("only ever makes a member: no role, audience or staff path is taken from the form", async () => {
    await redirectOf(() => actions.signUpMember(details({ role: "super_admin", for: "staff", audience: "staff" })));
    const call = (sb.auth.signUp as unknown as { mock: { calls: [{ options: { data: object; emailRedirectTo: string } }][] } }).mock
      .calls[0][0];
    expect(call.options.data).toEqual({ full_name: "Ada Obi" });
    expect(call.options.emailRedirectTo).toBe("http://localhost:3012/auth/member/callback");
  });

  it("refuses when Turnstile says no, before any login is made", async () => {
    state.human = false;
    expect(errorOf(await redirectOf(() => actions.signUpMember(details())))).toBe("not-verified");
    expect(sb.auth.signUp).not.toHaveBeenCalled();
  });

  it.each([
    [{ full_name: "" }, "no-name"],
    [{ email: "" }, "no-email"],
    [{ password: "short" }, "too-short"],
  ])("checks the form: %o", async (extra, error) => {
    expect(errorOf(await redirectOf(() => actions.signUpMember(details(extra))))).toBe(error);
    expect(sb.auth.signUp).not.toHaveBeenCalled();
  });

  it("explains a rate limit and a weak password", async () => {
    sb.auth.signUp.mockResolvedValueOnce({ data: {}, error: { message: "rate limit", status: 429 } });
    expect(errorOf(await redirectOf(() => actions.signUpMember(details())))).toBe("too-many");
    sb.auth.signUp.mockResolvedValueOnce({ data: {}, error: { message: "Password should be at least 8 characters", status: 422 } });
    expect(errorOf(await redirectOf(() => actions.signUpMember(details())))).toBe("weak-password");
  });
});

describe("Turnstile check", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
  const real = async () => (await vi.importActual<typeof import("@/lib/turnstile")>("@/lib/turnstile")).verifyTurnstile;

  it("asks Cloudflare with the secret and the token", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret-x");
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ success: true })));
    expect(await (await real())("tok", "203.0.113.9")).toBe(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
    expect(Object.fromEntries(init.body as URLSearchParams)).toEqual({ secret: "secret-x", response: "tok", remoteip: "203.0.113.9" });
  });

  it("fails on a refused token, a missing token or a network error", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret-x");
    const verify = await real();
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ success: false })));
    expect(await verify("bad")).toBe(false);
    expect(await verify(null)).toBe(false);
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    expect(await verify("tok")).toBe(false);
  });

  it("without a secret: open in development, closed in production", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    const verify = await real();
    vi.stubEnv("NODE_ENV", "development");
    expect(await verify(null)).toBe(true);
    vi.stubEnv("NODE_ENV", "production");
    expect(await verify("tok")).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("signing in before confirming", () => {
  it("says to confirm the email, only when Supabase says so", async () => {
    sb.auth.signInWithPassword.mockResolvedValueOnce({ error: { message: "Email not confirmed", code: "email_not_confirmed" } });
    expect(await redirectOf(() => actions.signInMember(form({ email: "a@b.test", password: "secret123" })))).toBe(
      "/login?error=email-not-confirmed"
    );
    sb.auth.signInWithPassword.mockResolvedValueOnce({ error: { message: "Invalid login credentials", code: "invalid_credentials" } });
    expect(await redirectOf(() => actions.signInMember(form({ email: "a@b.test", password: "nope" })))).toBe(
      "/login?error=wrong-password"
    );
  });

  it("sends the confirmation link again, with the same reply either way", async () => {
    expect(await redirectOf(() => actions.resendConfirmation(form({ email: " A@B.test " })))).toBe("/login?notice=confirmation-sent");
    expect(sb.auth.resend).toHaveBeenCalledWith({
      type: "signup",
      email: "a@b.test",
      options: { emailRedirectTo: "http://localhost:3012/auth/member/callback" },
    });
    sb.auth.resend.mockResolvedValueOnce({ error: { message: "rate limit", status: 429 } });
    expect(await redirectOf(() => actions.resendConfirmation(form({ email: "a@b.test" })))).toBe("/login?error=too-many");
  });
});
