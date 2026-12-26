import { describe, expect, it } from "vitest";
import { isTabActive, memberTabs, tabsFor } from "@/components/member/MemberShell";

describe("member app tabs", () => {
  it("has Home, Media, Community and Me, in that order", () => {
    expect(memberTabs.map((t) => t.label)).toEqual(["Home", "Media", "Community", "Me"]);
  });

  it("lights Home only on /app itself", () => {
    expect(isTabActive("/app", "/app")).toBe(true);
    expect(isTabActive("/app", "/app/media")).toBe(false);
  });

  it("lights a tab on its inner pages too", () => {
    expect(isTabActive("/app/media", "/app/media")).toBe(true);
    expect(isTabActive("/app/media", "/app/media/sermons/123")).toBe(true);
  });

  it("does not light a tab for a path that only starts with the same letters", () => {
    expect(isTabActive("/app/me", "/app/media")).toBe(false);
  });

  it("adds the Leader tab before Me only for leaders", () => {
    expect(tabsFor(false).map((t) => t.label)).toEqual(["Home", "Media", "Community", "Me"]);
    expect(tabsFor(true).map((t) => t.label)).toEqual(["Home", "Media", "Community", "Leader", "Me"]);
  });
});
