import { describe, expect, it } from "vitest";
import { adminNav, can, canOpen, rolePrecedence, staffRoles, type Role } from "@/lib/permissions";

// The access matrix shown in the roles page. If a rule changes on purpose, change it here too.
const opens: Record<Role, string[]> = {
  super_admin: ["/admin", "/admin/members", "/admin/forms", "/admin/link-requests", "/admin/attendance", "/admin/finance", "/admin/groups", "/admin/events", "/admin/devotionals", "/admin/communication", "/admin/settings"],
  pastor: ["/admin", "/admin/members", "/admin/forms", "/admin/link-requests", "/admin/attendance", "/admin/finance", "/admin/groups", "/admin/events", "/admin/devotionals", "/admin/communication"],
  administrator: ["/admin", "/admin/members", "/admin/forms", "/admin/link-requests", "/admin/attendance", "/admin/groups", "/admin/events", "/admin/devotionals", "/admin/communication"],
  finance_officer: ["/admin", "/admin/finance"],
  member: [],
};

describe("dashboard menu by role", () => {
  for (const role of rolePrecedence) {
    it(`${role} opens exactly its pages`, () => {
      // Which pages, not the menu order: the sidebar can be rearranged freely.
      const allowed = adminNav.map((n) => n.href).filter((href) => canOpen(role, href));
      expect([...allowed].sort()).toEqual([...opens[role]].sort());
    });
  }

  it("refuses pages that aren't in the menu", () => {
    expect(canOpen("super_admin", "/admin/unknown")).toBe(false);
  });
});

describe("who may change records", () => {
  it("only Super Admin manages roles", () => {
    expect(can.manageRoles).toEqual(["super_admin"]);
  });
  it("only Super Admin and Finance record giving", () => {
    expect(can.recordGiving).toEqual(["super_admin", "finance_officer"]);
  });
  it("pastoral notes are limited to Super Admin and Pastor", () => {
    expect(can.pastoralNotes).toEqual(["super_admin", "pastor"]);
  });
  it("only Super Admin and Pastor approve devotionals", () => {
    expect(can.approveDevotionals).toEqual(["super_admin", "pastor"]);
  });
  it("no rule lets a member change anything", () => {
    for (const roles of Object.values(can)) expect(roles).not.toContain("member");
    expect(staffRoles).not.toContain("member");
  });
});
