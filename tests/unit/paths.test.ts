import { describe, expect, it } from "vitest";
import { audienceOf, authPaths, forParam, isAudience, withQuery } from "@/app/(auth)/paths";
import { signInPageFor } from "@/lib/supabase/middleware";

describe("sign-in addresses", () => {
  it("keeps staff and member sign-in on different pages", () => {
    expect(authPaths.staff.login).toBe("/admin/login");
    expect(authPaths.member.login).toBe("/login");
    expect(authPaths.staff.home).toBe("/admin");
    expect(authPaths.member.home).toBe("/app");
    expect(authPaths.staff.callback).not.toBe(authPaths.member.callback);
    expect(authPaths.staff.recovery).not.toBe(authPaths.member.recovery);
  });

  it("treats anything but 'staff' as the member side", () => {
    expect(audienceOf("staff")).toBe("staff");
    expect(audienceOf("member")).toBe("member");
    expect(audienceOf(undefined)).toBe("member");
    expect(audienceOf("admin")).toBe("member");
    expect(isAudience("staff")).toBe(true);
    expect(isAudience("member")).toBe(true);
    expect(isAudience("other")).toBe(false);
    expect(forParam("staff")).toBe("staff");
    expect(forParam("member")).toBeUndefined();
  });

  it("builds query strings and drops empty values", () => {
    expect(withQuery("/login")).toBe("/login");
    expect(withQuery("/login", { error: undefined })).toBe("/login");
    expect(withQuery("/forgot-password", { for: "staff", error: "expired" })).toBe("/forgot-password?for=staff&error=expired");
    expect(withQuery("/login", { error: "Supabase is not connected yet" })).toBe("/login?error=Supabase+is+not+connected+yet");
  });
});

describe("where signed-out visitors are sent", () => {
  it.each([
    ["/admin", "/admin/login"],
    ["/admin/members", "/admin/login"],
    ["/admin/finance/123", "/admin/login"],
    ["/app", "/login"],
    ["/app/devotional", "/login"],
  ])("%s goes to %s", (path, login) => {
    expect(signInPageFor(path)).toBe(login);
  });

  it.each(["/admin/login", "/login", "/", "/administrator", "/apple", "/sermons", "/auth/staff/callback"])(
    "%s is left alone",
    (path) => {
      expect(signInPageFor(path)).toBeNull();
    }
  );
});
