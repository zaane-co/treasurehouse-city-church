"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { actionContext, audit, backTo, text } from "@/lib/actions";
import { can, roleLabels, type Role } from "@/lib/permissions";
import { currencyLabels, isCurrency, toCurrency } from "@/lib/currency";

const HREF = "/admin/settings";
const roles = Object.keys(roleLabels) as Role[];

/** The database's refusal in words for the person. */
function roleError(message: string) {
  if (/identity check/.test(message)) return "Confirm it's you first (Sign-in and security), then try again.";
  if (/your own/.test(message)) return "You cannot change your own role.";
  return "Could not change the role.";
}

export async function updateRole(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.manageRoles);
  const id = text(form, "id");
  const role = text(form, "role") as Role | null;
  if (!id || !role || !roles.includes(role)) backTo(HREF, { error: "Invalid role." });
  if (id === profile.id) backTo(HREF, { error: "You cannot change your own role." });

  // One role per person. The database replaces what they had in one step, checks the identity
  // check, and writes the audit entry itself.
  const { error } = await db.rpc("set_staff_role", {
    p_profile_id: id as string,
    p_role: role as Role,
    p_organization_id: profile.organizationId,
  });
  if (error) backTo(HREF, { error: roleError(error.message) });
  revalidatePath(HREF);
  backTo(HREF, { notice: "Role updated" });
}

export async function addStaff(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.manageRoles);
  const email = text(form, "email")?.toLowerCase();
  const name = text(form, "full_name");
  const role = text(form, "role") as Role | null;
  if (!email || !role || !roles.includes(role)) backTo(HREF, { error: "Enter an email and pick a role." });

  const { data: existing } = await db.from("profiles").select("id").eq("email", email).maybeSingle();
  let profileId: string | null = existing?.id ?? null;
  if (!profileId) {
    // open_id is required by the existing table and is only a placeholder. The database links this
    // profile to their login once that login's email is confirmed (profiles.user_id).
    const { data, error } = await db
      .from("profiles")
      .insert({ open_id: `invite:${randomUUID()}`, email, full_name: name })
      .select("id")
      .single();
    if (error || !data) backTo(HREF, { error: "Could not add this person." });
    profileId = data.id;
  }
  if (!profileId) backTo(HREF, { error: "Could not add this person." });

  const { error } = await db.rpc("set_staff_role", {
    p_profile_id: profileId as string,
    p_role: role as Role,
    p_organization_id: profile.organizationId,
  });
  if (error) backTo(HREF, { error: roleError(error.message) });

  await audit(db, profile, "staff.add", "profile", profileId, { email, role });
  revalidatePath(HREF);
  backTo(HREF, { notice: `Added ${email}. They can sign in with Google using this email now.` });
}

/** Signs a staff member out on every device: for a lost phone or someone leaving. */
export async function revokeSessions(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.manageRoles);
  const id = text(form, "id");
  if (!id) backTo(HREF, { error: "Pick a person." });
  if (id === profile.id) backTo(HREF, { error: "Use Sign-in and security to sign yourself out." });
  // The database checks the caller is a Super Admin of this person's church, and logs it.
  const { data, error } = await db.rpc("revoke_sessions", { p_profile_id: id });
  if (error) backTo(HREF, { error: "Could not sign them out." });
  revalidatePath(HREF);
  backTo(HREF, { notice: data ? `Signed out of ${data} session${data === 1 ? "" : "s"}.` : "They weren't signed in anywhere." });
}

/** Sets exactly which branches a staff member covers; none means the whole church. */
export async function setBranchAccess(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.manageRoles);
  const id = text(form, "id");
  if (!id) backTo(HREF, { error: "Pick a person." });
  const branches = form.getAll("branch").filter((b): b is string => typeof b === "string" && b.length > 0);
  // The database checks the branches are this church's, the identity check, and logs the change.
  const { error } = await db.rpc("set_branch_access", {
    p_profile_id: id as string,
    p_branch_ids: branches,
    p_organization_id: profile.organizationId,
  });
  if (error) backTo(HREF, { error: /identity check/.test(error.message) ? roleError(error.message) : "Could not change their branches." });
  revalidatePath(HREF);
  backTo(HREF, { notice: branches.length ? "Branches updated" : "They now cover the whole church" });
}

/** Signs one staff device out (a lost phone), leaving their others signed in. */
export async function revokeDevice(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.manageRoles);
  const device = text(form, "device");
  if (!device) backTo(HREF, { error: "Pick a device." });
  const { data, error } = await db.rpc("revoke_device", { p_device_id: device as string, p_organization_id: profile.organizationId });
  if (error) backTo(HREF, { error: /identity check/.test(error.message) ? roleError(error.message) : "Could not sign that device out." });
  revalidatePath(HREF);
  backTo(HREF, { notice: data ? "Device signed out" : "That device was already signed out." });
}

/** Sets the church's preferred currency: the giving form's default and the first total shown. */
export async function setPreferredCurrency(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.manageRoles);
  if (!isCurrency(text(form, "currency"))) backTo(HREF, { error: "Choose naira or US dollars." });
  const currency = toCurrency(text(form, "currency"));

  const { error } = await db.from("organizations").update({ currency }).eq("id", profile.organizationId);
  if (error) {
    backTo(HREF, {
      error: "The database isn't ready for this yet: run the preferred_currency migration first.",
    });
  }

  await audit(db, profile, "settings.currency", "organization", profile.organizationId, { currency });
  revalidatePath("/admin", "layout");
  backTo(HREF, { notice: `Preferred currency is now ${currencyLabels[currency]}.` });
}
