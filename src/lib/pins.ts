import { LAGOS_OFFSET } from "@/lib/lagos-time";
import { addDays } from "@/lib/devotionals";
import type { Role } from "@/lib/permissions";

/**
 * Pinning announcements to Home (roadmap 1.11). An announcement is pinned while pinned_until is in
 * the future; pin_roles says who sees the pin (null is everyone the announcement reaches).
 * The database's home_pinned() does the choosing; this is the admin form's side.
 */

export const pinAudiences = {
  everyone: { label: "Everyone", roles: null },
  members: { label: "Members only", roles: ["member"] },
  staff: { label: "Staff only", roles: ["super_admin", "pastor", "administrator"] },
} as const satisfies Record<string, { label: string; roles: readonly (Role | "member")[] | null }>;

export type PinAudience = keyof typeof pinAudiences;

export const isPinAudience = (v: unknown): v is PinAudience => typeof v === "string" && Object.hasOwn(pinAudiences, v);

/** The roles to save for a choice in the form. */
export function pinRolesFor(audience: PinAudience): string[] | null {
  const roles = pinAudiences[audience].roles;
  return roles ? [...roles] : null;
}

/** The form's choice for saved roles. Anything that isn't one of the three reads as "everyone". */
export function pinAudienceOf(roles: string[] | null | undefined): PinAudience {
  if (!roles?.length) return "everyone";
  const sorted = [...roles].sort().join(",");
  if (sorted === "member") return "members";
  if (sorted === [...pinAudiences.staff.roles].sort().join(",")) return "staff";
  return "everyone";
}

/** Furthest ahead a pin can last. */
export const MAX_PIN_DAYS = 90;

/**
 * "Pinned until 31 December" means to the end of that day in Lagos. The day must be today or
 * later, and within MAX_PIN_DAYS.
 */
export function pinUntil(day: string | null | undefined, today: string): { iso: string } | { error: string } {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(`${day}T00:00:00Z`))) return { error: "Choose the last day to keep it pinned." };
  if (day < today) return { error: "Choose today or a later day." };
  if (day > addDays(today, MAX_PIN_DAYS)) return { error: `Pin for ${MAX_PIN_DAYS} days at most.` };
  return { iso: new Date(`${day}T23:59:59${LAGOS_OFFSET}`).toISOString() };
}

export const isPinned = (pinnedUntil: string | null | undefined, now: Date = new Date()) =>
  Boolean(pinnedUntil) && new Date(pinnedUntil!).getTime() > now.getTime();

/** The Lagos day a pin ends, for the form's date box: "2026-12-31". */
export function pinDay(pinnedUntil: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(pinnedUntil));
}
