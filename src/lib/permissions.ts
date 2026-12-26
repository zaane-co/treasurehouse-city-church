// Roles come from the existing `church_role` enum in the Supabase project.
export type Role = "super_admin" | "pastor" | "administrator" | "finance_officer" | "member";

export const roleLabels: Record<Role, string> = {
  super_admin: "Super Admin",
  pastor: "Pastor",
  administrator: "Administrator",
  finance_officer: "Finance Officer",
  member: "Member",
};

// Highest first. A person with several roles gets the highest.
export const rolePrecedence: Role[] = ["super_admin", "pastor", "administrator", "finance_officer", "member"];

export const staffRoles: Role[] = ["super_admin", "pastor", "administrator", "finance_officer"];

/** Who may change records, by area. Reading is covered by the menu rules below. */
export const can = {
  manageMembers: ["super_admin", "pastor", "administrator"] as Role[],
  pastoralNotes: ["super_admin", "pastor"] as Role[],
  manageServices: ["super_admin", "pastor", "administrator"] as Role[],
  recordGiving: ["super_admin", "finance_officer"] as Role[],
  manageGroups: ["super_admin", "pastor", "administrator"] as Role[],
  manageEvents: ["super_admin", "pastor", "administrator"] as Role[],
  manageAnnouncements: ["super_admin", "pastor", "administrator"] as Role[],
  /** Daily devotionals: writing them, and passing them for members to read. */
  writeDevotionals: ["super_admin", "pastor", "administrator"] as Role[],
  approveDevotionals: ["super_admin", "pastor"] as Role[],
  /** The sermon library: adding YouTube sermons and publishing them. */
  writeSermons: ["super_admin", "pastor", "administrator"] as Role[],
  manageRoles: ["super_admin"] as Role[],
  /** The Usage page: how members use the app. */
  viewUsage: ["super_admin"] as Role[],
  /** Public intake forms and approving their entries into the member directory. */
  manageForms: ["super_admin", "pastor", "administrator"] as Role[],
};

/** Sidebar sections, in display order. Items with no group sit above the first section. */
export const adminNavGroups = ["People", "Church life", "Finance", "Admin"] as const;
export type AdminNavGroup = (typeof adminNavGroups)[number];

export type AdminNavItem = {
  label: string;
  href: string;
  group?: AdminNavGroup;
  icon:
    | "overview"
    | "members"
    | "forms"
    | "attendance"
    | "finance"
    | "departments"
    | "followup"
    | "events"
    | "devotionals"
    | "sermons"
    | "communication"
    | "usage"
    | "settings";
  roles: Role[];
};

export const adminNav: AdminNavItem[] = [
  { label: "Overview", href: "/admin", icon: "overview", roles: staffRoles },
  { label: "Members", href: "/admin/members", group: "People", icon: "members", roles: ["super_admin", "pastor", "administrator"] },
  { label: "Forms", href: "/admin/forms", group: "People", icon: "forms", roles: ["super_admin", "pastor", "administrator"] },
  { label: "Groups", href: "/admin/groups", group: "People", icon: "departments", roles: ["super_admin", "pastor", "administrator"] },
  { label: "Attendance & Services", href: "/admin/attendance", group: "Church life", icon: "attendance", roles: ["super_admin", "pastor", "administrator"] },
  { label: "Events", href: "/admin/events", group: "Church life", icon: "events", roles: ["super_admin", "pastor", "administrator"] },
  { label: "Devotionals", href: "/admin/devotionals", group: "Church life", icon: "devotionals", roles: ["super_admin", "pastor", "administrator"] },
  { label: "Sermons", href: "/admin/sermons", group: "Church life", icon: "sermons", roles: ["super_admin", "pastor", "administrator"] },
  { label: "Communication", href: "/admin/communication", group: "Church life", icon: "communication", roles: ["super_admin", "pastor", "administrator"] },
  { label: "Giving", href: "/admin/finance", group: "Finance", icon: "finance", roles: ["super_admin", "pastor", "finance_officer"] },
  { label: "Usage", href: "/admin/usage", group: "Admin", icon: "usage", roles: ["super_admin"] },
  { label: "Settings", href: "/admin/settings", group: "Admin", icon: "settings", roles: ["super_admin"] },
];

export function canOpen(role: Role, href: string) {
  const item = adminNav.find((n) => n.href === href);
  return item ? item.roles.includes(role) : false;
}
