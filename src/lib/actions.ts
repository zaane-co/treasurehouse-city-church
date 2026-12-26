import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { requireAccess, type StaffProfile } from "@/lib/auth";
import type { Role } from "@/lib/permissions";

/**
 * Start of every admin server action. Checks the menu rule for the page, and optionally
 * the stricter rule for the change being made, then hands back the database client. The client
 * is signed in as the staff member, so the database's access rules apply to every change.
 */
export async function actionContext(href: string, allowed?: Role[]) {
  const profile = await requireAccess(href);
  if (allowed && !allowed.includes(profile.role)) {
    backTo(href, { error: "Your role cannot make this change." });
  }
  return { profile, db: await createClient() };
}

export function backTo(path: string, flash: { error?: string; notice?: string }): never {
  const params = new URLSearchParams();
  if (flash.error) params.set("error", flash.error);
  if (flash.notice) params.set("notice", flash.notice);
  redirect(`${path}?${params.toString()}`);
}

export async function audit(
  db: SupabaseClient,
  profile: StaffProfile,
  action: string,
  resourceType: string,
  resourceId: string | null,
  metadata: Record<string, unknown> = {}
) {
  // The audit log takes entries only through log_event, which records the signed-in person as
  // the actor (20261226100100_audit_log.sql). A failed entry never blocks the change itself.
  const { error } = await db.rpc("log_event", {
    p_organization_id: profile.organizationId,
    p_action: action,
    p_resource_type: resourceType,
    p_resource_id: resourceId,
    p_metadata: metadata,
  });
  if (error) console.error(`audit ${action} not recorded: ${error.message}`);
}

export function text(form: FormData, key: string) {
  const value = form.get(key);
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

export function num(form: FormData, key: string) {
  const value = text(form, key);
  if (value === null) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** Strips characters that would break a PostgREST filter string. */
export function searchTerm(value: string | undefined) {
  return (value ?? "").replace(/[,()%*\\"]/g, " ").trim();
}
