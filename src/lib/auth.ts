import { cache } from "react";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { canOpen, rolePrecedence, type Role } from "@/lib/permissions";
import { stepUpPages, stepUpStatus, verifyHref } from "@/lib/step-up";
import { recordDevice } from "@/lib/devices";

export const supabaseConfigured = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

export type StaffProfile = {
  /** profiles.id in the church database */
  id: string;
  fullName: string;
  email: string;
  role: Role;
  organizationId: string;
  /** Branch used when creating records: the first one they cover, or the church's first branch. */
  branchId: string | null;
};

/**
 * The signed-in person's church profile and highest role, read with their own sign-in, so the
 * database's access rules apply (supabase/migrations/20261226000003_access_rules.sql).
 * A profile belongs to a login through profiles.user_id, which the database fills in once the
 * login's email is confirmed. Emails alone are never trusted.
 */
export const getProfile = cache(async (): Promise<StaffProfile | null> => {
  if (!supabaseConfigured) return null;
  return profileFor(await createClient());
});

/**
 * The profile for whoever `supabase` is signed in as. Pass the same client that just signed
 * someone in: it holds the new session for the rest of the request.
 */
export async function profileFor(supabase: SupabaseClient): Promise<StaffProfile | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, email, user_roles(role, organization_id), branch_access(branch_id, branches(organization_id, is_active, created_at))")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!profile) return null;

  const roles = (profile.user_roles ?? []) as { role: Role; organization_id: string }[];
  if (roles.length === 0) return null;
  const best = [...roles].sort((a, b) => rolePrecedence.indexOf(a.role) - rolePrecedence.indexOf(b.role))[0];

  // Records are created in a branch the person covers: their first assigned branch, else the
  // church's first active branch.
  type Access = { branch_id: string; branches: { organization_id: string; is_active: boolean; created_at: string } | null };
  const covered = ((profile.branch_access ?? []) as unknown as Access[])
    .filter((a) => a.branches?.organization_id === best.organization_id && a.branches.is_active)
    .sort((a, b) => (a.branches!.created_at < b.branches!.created_at ? -1 : 1));

  let branchId = covered[0]?.branch_id ?? null;
  if (!branchId) {
    const { data: branch } = await supabase
      .from("branches")
      .select("id")
      .eq("organization_id", best.organization_id)
      .eq("is_active", true)
      .order("created_at")
      .limit(1)
      .maybeSingle();
    branchId = branch?.id ?? null;
  }

  return {
    id: profile.id,
    fullName: profile.full_name || profile.email || user.email || "Staff",
    email: profile.email ?? user.email ?? "",
    role: best.role,
    organizationId: best.organization_id,
    branchId,
  };
}

/**
 * For admin pages and their actions: signed-out users go to login, roles without access go back to
 * the overview, and finance and settings need a fresh identity check (roadmap 0.14) first.
 * Also records the device the request came from (0.13).
 */
export async function requireAccess(href: string): Promise<StaffProfile> {
  const profile = await getProfile();
  if (!profile) redirect("/admin/login");
  if (profile.role === "member") redirect("/admin/login?error=no-access");
  if (!canOpen(profile.role, href)) redirect("/admin");
  if (stepUpPages.includes(href) && !(await stepUpStatus()).verified) redirect(verifyHref(href));
  await recordDevice(await createClient());
  return profile;
}
