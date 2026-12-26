// Session persistence scenarios (roadmap 1.1, P18), run through the real Supabase client in the
// proxy against a stand-in sign-in server. The live server's side (a refresh whose answer never
// reached the phone, and revoking one device) is checked by scripts/session-check.mjs.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const URL_BASE = "https://abcdefghijklmnopqrst.supabase.co";
const COOKIE = "sb-abcdefghijklmnopqrst-auth-token";
process.env.NEXT_PUBLIC_SUPABASE_URL = URL_BASE;
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";

const { updateSession } = await import("@/lib/supabase/middleware");

const user = { id: "11111111-1111-4111-8111-111111111111", aud: "authenticated", role: "authenticated", email: "m@example.com" };

function jwt(expiresAt: number, sessionId = "22222222-2222-4222-8222-222222222222") {
  const part = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${part({ alg: "HS256", typ: "JWT" })}.${part({ sub: user.id, exp: expiresAt, session_id: sessionId, role: "authenticated" })}.sig`;
}

function sessionCookie(expiresAt: number, refreshToken = "refresh-1") {
  const session = {
    access_token: jwt(expiresAt),
    refresh_token: refreshToken,
    token_type: "bearer",
    expires_in: 3600,
    expires_at: expiresAt,
    user,
  };
  return `${COOKIE}=base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
}

type Reply = Response | "offline";
let server: { refresh: () => Reply; user: () => Reply };
const calls: string[] = [];

beforeEach(() => {
  calls.length = 0;
  vi.spyOn(console, "error").mockImplementation(() => {}); // the client logs each refused refresh
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input);
    const what = url.includes("grant_type=refresh_token") ? "refresh" : url.endsWith("/auth/v1/user") ? "user" : "other";
    calls.push(what);
    const reply = what === "refresh" ? server.refresh() : what === "user" ? server.user() : new Response("{}");
    if (reply === "offline") throw new TypeError("fetch failed");
    return reply;
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const now = () => Math.floor(Date.now() / 1000);
const ok = (body: object) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
const refused = (status: number, code: string) =>
  new Response(JSON.stringify({ code: status, error_code: code, msg: code }), { status, headers: { "Content-Type": "application/json" } });
const freshSession = () => ({
  access_token: jwt(now() + 3600),
  refresh_token: "refresh-2",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: now() + 3600,
  user,
});

const visit = (path: string, cookie: string) =>
  updateSession(new NextRequest(`http://localhost:3012${path}`, { headers: { cookie, "user-agent": "Chrome/120 Android" } }));

/** Runs a visit while letting the client's retry timers pass at once. */
async function visitWithTimersRunning(path: string, cookie: string) {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  const pending = visit(path, cookie);
  let done = false;
  pending.finally(() => (done = true));
  for (let i = 0; i < 200 && !done; i++) await vi.advanceTimersByTimeAsync(500);
  return pending;
}

const sessionCookiesCleared = (res: Response) =>
  (res.headers.getSetCookie?.() ?? []).some((c) => c.startsWith(`${COOKIE}=;`) || (c.startsWith(COOKIE) && /Max-Age=0/i.test(c)));

describe("staying signed in", () => {
  it("the phone was offline for three days: the first visit back refreshes quietly", async () => {
    server = { refresh: () => ok(freshSession()), user: () => ok(user) };
    const res = await visit("/app", sessionCookie(now() - 3 * 86400));
    expect(res.headers.get("location")).toBeNull();
    expect(calls).toContain("refresh");
    const set = res.headers.getSetCookie().find((c) => c.startsWith(`${COOKIE}=base64-`));
    expect(set).toBeDefined();
    expect(set).toMatch(/HttpOnly/i);
  });

  it("the sign-in server can't be reached during that refresh: nobody is signed out", async () => {
    server = { refresh: () => "offline", user: () => "offline" };
    const res = await visitWithTimersRunning("/app/me", sessionCookie(now() - 86400));
    expect(res.headers.get("location")).toBeNull();
    expect(sessionCookiesCleared(res)).toBe(false);
  });

  it("and the next visit, with the network back, carries on", async () => {
    server = { refresh: () => ok(freshSession()), user: () => ok(user) };
    const res = await visit("/app/me", sessionCookie(now() - 86400));
    expect(res.headers.get("location")).toBeNull();
  });

  it("the sign-in server fails with a 5xx: nobody is signed out", async () => {
    server = { refresh: () => new Response("upstream error", { status: 502 }), user: () => new Response("x", { status: 503 }) };
    const res = await visitWithTimersRunning("/app", sessionCookie(now() - 86400));
    expect(res.headers.get("location")).toBeNull();
    expect(sessionCookiesCleared(res)).toBe(false);
  });

  it("an access token that is still good needs no refresh", async () => {
    server = { refresh: () => ok(freshSession()), user: () => ok(user) };
    const res = await visit("/app", sessionCookie(now() + 1800));
    expect(res.headers.get("location")).toBeNull();
    expect(calls).not.toContain("refresh");
  });
});

describe("a revoked device", () => {
  it("is sent to sign in once its session is gone", async () => {
    server = { refresh: () => refused(400, "refresh_token_not_found"), user: () => refused(403, "session_not_found") };
    const res = await visit("/app", sessionCookie(now() - 60));
    expect(res.headers.get("location")).toBe("http://localhost:3012/login?ended=1");
  });

  it("so the sign-in page clears what the phone kept", async () => {
    server = { refresh: () => refused(400, "refresh_token_not_found"), user: () => refused(403, "session_not_found") };
    const res = await visit("/admin/members", sessionCookie(now() - 60));
    expect(res.headers.get("location")).toBe("http://localhost:3012/admin/login?ended=1");
    expect(sessionCookiesCleared(res)).toBe(true);
  });

  it("someone who was never signed in is just sent to sign in", async () => {
    server = { refresh: () => ok(freshSession()), user: () => ok(user) };
    const res = await visit("/app", "");
    expect(res.headers.get("location")).toBe("http://localhost:3012/login");
    expect(calls).toEqual([]);
  });

  it("even before its access token runs out", async () => {
    server = { refresh: () => refused(400, "refresh_token_not_found"), user: () => refused(403, "session_not_found") };
    const res = await visit("/app", sessionCookie(now() + 1800));
    expect(res.headers.get("location")).toBe("http://localhost:3012/login?ended=1");
  });
});
