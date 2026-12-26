import { beforeEach, describe, expect, it, vi } from "vitest";
import { Redirect, form, redirectOf } from "./helpers";

const state = vi.hoisted(() => ({
  rpc: [] as { fn: string; args: unknown; admin?: boolean }[],
  rpcResult: { data: null as unknown, error: null as null | { message: string } },
  factors: [] as { id: string }[],
  verifyError: null as null | { message: string },
  claims: { sub: "u1", session_id: "s1", email: "pastor@example.org" } as Record<string, string> | null,
  emails: [] as Record<string, unknown>[],
  emailStatus: "sent",
  status: { verified: false, until: null as string | null, hasAuthenticator: false },
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Redirect(url);
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/auth", () => ({
  requireAccess: async () => ({ id: "p1", organizationId: "org1", email: "pastor@example.org", role: "pastor" }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc: async (fn: string, args: unknown) => {
      state.rpc.push({ fn, args });
      return state.rpcResult;
    },
    auth: {
      getClaims: async () => ({ data: state.claims ? { claims: state.claims } : null }),
      mfa: {
        listFactors: async () => ({ data: { totp: state.factors, all: state.factors } }),
        challengeAndVerify: async () => ({ data: null, error: state.verifyError }),
      },
    },
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    rpc: async (fn: string, args: unknown) => {
      state.rpc.push({ fn, args, admin: true });
      return state.rpcResult;
    },
  }),
}));
vi.mock("@/lib/email", () => ({
  sendEmail: async (input: Record<string, unknown>) => {
    state.emails.push(input);
    return { status: state.emailStatus };
  },
}));

const { safeNext, verifyHref } = await import("@/lib/step-up");
const { deviceLabel } = await import("@/lib/devices");
const verify = await import("@/app/admin/verify/actions");

const params = (to: string) => new URL(to, "http://x").searchParams;

beforeEach(() => {
  state.rpc = [];
  state.rpcResult = { data: null, error: null };
  state.factors = [];
  state.verifyError = null;
  state.claims = { sub: "u1", session_id: "s1", email: "pastor@example.org" };
  state.emails = [];
  state.emailStatus = "sent";
});

describe("where the check sends you back", () => {
  it("keeps dashboard pages", () => {
    expect(safeNext("/admin")).toBe("/admin");
    expect(safeNext("/admin/finance")).toBe("/admin/finance");
    expect(safeNext("/admin/members/abc-123?tab=giving")).toBe("/admin/members/abc-123?tab=giving");
  });

  it("refuses anything else", () => {
    for (const bad of ["https://evil.example", "//evil.example", "/administrator", "/app", "/admin/../app", "/admin\\evil", null, 42]) {
      expect(safeNext(bad)).toBe("/admin");
    }
  });

  it("builds the verify link", () => {
    expect(verifyHref("/admin/finance")).toBe("/admin/verify?next=%2Fadmin%2Ffinance");
  });
});

describe("device names", () => {
  it.each([
    ["Mozilla/5.0 (Linux; Android 14; SM-A146) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36", "Chrome on Android"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1", "Safari on iPhone"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0", "Edge on Windows"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 14.6; rv:133.0) Gecko/20100101 Firefox/133.0", "Firefox on Mac"],
    ["Mozilla/5.0 (Linux; Android 13; SAMSUNG SM-S911B) AppleWebKit/537.36 SamsungBrowser/26.0 Chrome/122.0 Mobile Safari/537.36", "Samsung Internet on Android"],
    ["curl/8.4", "Unknown device"],
    [null, "Unknown device"],
  ])("%s", (ua, label) => {
    expect(deviceLabel(ua)).toBe(label);
  });
});

describe("checking with an authenticator app", () => {
  it("wants six digits", async () => {
    const to = await redirectOf(() => verify.verifyWithAuthenticator(form({ next: "/admin/finance", code: "12a" })));
    expect(params(to).get("error")).toMatch(/6 digits/);
    expect(params(to).get("next")).toBe("/admin/finance");
  });

  it("says so when no app is set up", async () => {
    const to = await redirectOf(() => verify.verifyWithAuthenticator(form({ next: "/admin/finance", code: "123 456" })));
    expect(params(to).get("error")).toMatch(/No authenticator app/);
  });

  it("goes back to the page on a good code", async () => {
    state.factors = [{ id: "f1" }];
    const to = await redirectOf(() => verify.verifyWithAuthenticator(form({ next: "/admin/finance", code: "123 456" })));
    expect(to).toBe("/admin/finance");
  });

  it("never follows a link to another site", async () => {
    state.factors = [{ id: "f1" }];
    const to = await redirectOf(() => verify.verifyWithAuthenticator(form({ next: "https://evil.example", code: "123456" })));
    expect(to).toBe("/admin");
  });

  it("explains a wrong code", async () => {
    state.factors = [{ id: "f1" }];
    state.verifyError = { message: "Invalid TOTP code entered" };
    const to = await redirectOf(() => verify.verifyWithAuthenticator(form({ next: "/admin", code: "123456" })));
    expect(params(to).get("error")).toMatch(/didn't work/);
  });
});

describe("emailed codes", () => {
  it("makes the code on the server for this session and emails it", async () => {
    state.rpcResult = { data: "482913", error: null };
    const to = await redirectOf(() => verify.emailCode(form({ next: "/admin/settings" })));
    expect(state.rpc).toEqual([{ fn: "issue_step_up_code", args: { p_user_id: "u1", p_session_id: "s1" }, admin: true }]);
    expect(state.emails).toEqual([
      { organizationId: "org1", to: "pastor@example.org", template: "step_up.code", vars: { code: "482913" } },
    ]);
    expect(params(to).get("sent")).toBe("1");
    expect(to).not.toContain("482913");
  });

  it("explains the hourly limit", async () => {
    state.rpcResult = { data: null, error: { message: "too many codes, try again later" } };
    const to = await redirectOf(() => verify.emailCode(form({ next: "/admin" })));
    expect(params(to).get("error")).toMatch(/Too many codes/);
    expect(state.emails).toEqual([]);
  });

  it("sends a signed-out session to sign in", async () => {
    state.claims = null;
    const to = await redirectOf(() => verify.emailCode(form({ next: "/admin" })));
    expect(to).toBe("/admin/login");
  });

  it("checks the code in the database", async () => {
    state.rpcResult = { data: true, error: null };
    const to = await redirectOf(() => verify.verifyEmailCode(form({ next: "/admin/finance", code: " 482 913 " })));
    expect(state.rpc).toEqual([{ fn: "verify_step_up_code", args: { p_code: "482913" } }]);
    expect(to).toBe("/admin/finance");
  });

  it("keeps the code box open after a wrong code", async () => {
    state.rpcResult = { data: false, error: null };
    const to = await redirectOf(() => verify.verifyEmailCode(form({ next: "/admin/finance", code: "000000" })));
    expect(params(to).get("sent")).toBe("1");
    expect(params(to).get("error")).toMatch(/expired/);
  });
});
