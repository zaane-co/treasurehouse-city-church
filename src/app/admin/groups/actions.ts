"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { actionContext, audit, backTo, text } from "@/lib/actions";
import { can } from "@/lib/permissions";

const HREF = "/admin/groups";
/** The database accepts only these (20261226100000_church_structure.sql). */
const CATEGORIES = ["cell", "department", "ministry", "team"] as const;
const groupCategory = (value: string | null) =>
  CATEGORIES.find((c) => c === value) ?? "cell";

/** Reads the group form; sends the person back to `back` with a message when it is not valid. */
function groupFields(form: FormData, back: string) {
  const name = text(form, "name");
  if (!name) backTo(back, { error: "Give the group a name." });
  if (name.length > 120) backTo(back, { error: "Keep the name under 120 characters." });
  return {
    name,
    category: groupCategory(text(form, "category")),
    description: text(form, "description"),
    meeting_day: text(form, "meeting_day"),
    meeting_time: text(form, "meeting_time"),
    location: text(form, "location"),
    leader_member_id: text(form, "leader_member_id"),
  };
}

/** A leader must be a member of this church. */
async function leaderBelongs(db: Awaited<ReturnType<typeof actionContext>>["db"], orgId: string, memberId: string | null) {
  if (!memberId) return true;
  const { data } = await db.from("members").select("id").eq("id", memberId).eq("organization_id", orgId).maybeSingle();
  return Boolean(data);
}

export async function createGroup(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.manageGroups);
  const fields = groupFields(form, HREF);
  if (!(await leaderBelongs(db, profile.organizationId, fields.leader_member_id))) backTo(HREF, { error: "Choose a leader from the directory." });

  const { data, error } = await db
    .from("groups")
    .insert({ organization_id: profile.organizationId, branch_id: profile.branchId, ...fields })
    .select("id")
    .single();
  if (error || !data) backTo(HREF, { error: "Could not create the group." });

  await audit(db, profile, "group.create", "group", data.id);
  revalidatePath(HREF);
  backTo(HREF, { notice: "Group created" });
}

export async function updateGroup(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.manageGroups);
  const id = text(form, "id");
  if (!id) backTo(HREF, { error: "Missing group." });
  const back = `${HREF}/${id}`;
  const fields = groupFields(form, back);
  if (!(await leaderBelongs(db, profile.organizationId, fields.leader_member_id))) backTo(back, { error: "Choose a leader from the directory." });

  const { data, error } = await db
    .from("groups")
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organization_id", profile.organizationId)
    .select("id")
    .maybeSingle();
  if (error || !data) backTo(back, { error: "Could not save the group. Reload the page and try again." });

  await audit(db, profile, "group.update", "group", id, { name: fields.name, leader_member_id: fields.leader_member_id });
  revalidatePath(HREF);
  revalidatePath(back);
  backTo(back, { notice: "Group saved" });
}

/**
 * Closes a group (it leaves the list and the member app, and its history
 * stays) or opens it again.
 */
export async function setGroupActive(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.manageGroups);
  const id = text(form, "id");
  if (!id) backTo(HREF, { error: "Missing group." });
  const active = text(form, "active") === "true";

  const { data, error } = await db
    .from("groups")
    .update({ is_active: active, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organization_id", profile.organizationId)
    .select("id")
    .maybeSingle();
  if (error || !data) backTo(`${HREF}/${id}`, { error: "Could not change the group. Reload the page and try again." });

  await audit(db, profile, active ? "group.reopen" : "group.close", "group", id);
  revalidatePath(HREF);
  revalidatePath(`${HREF}/${id}`);
  backTo(`${HREF}/${id}`, { notice: active ? "Group opened again" : "Group closed" });
}

/**
 * Deletes a group that has never had anyone in it. One with history is
 * closed instead, so past memberships are not lost.
 */
export async function deleteGroup(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.manageGroups);
  const id = text(form, "id");
  if (!id) backTo(HREF, { error: "Missing group." });
  const back = `${HREF}/${id}`;

  const { count, error: countError } = await db
    .from("group_memberships")
    .select("id", { count: "exact", head: true })
    .eq("group_id", id);
  if (countError) backTo(back, { error: "Could not delete the group. Reload the page and try again." });
  if ((count ?? 0) > 0) backTo(back, { error: "People have been in this group, so close it instead. Closing keeps their history." });

  const { data, error } = await db
    .from("groups")
    .delete()
    .eq("id", id)
    .eq("organization_id", profile.organizationId)
    .select("id, name")
    .maybeSingle();
  if (error || !data) backTo(back, { error: "Could not delete the group. Reload the page and try again." });

  await audit(db, profile, "group.delete", "group", id, { name: data.name });
  revalidatePath(HREF);
  redirect(`${HREF}?notice=${encodeURIComponent("Group deleted")}`);
}

export async function removeFromGroup(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.manageGroups);
  const membershipId = text(form, "membership_id");
  if (!membershipId) backTo(HREF, { error: "Missing membership." });

  // History is kept: the membership is ended, not deleted.
  await db.from("group_memberships").update({ ended_at: new Date().toISOString() }).eq("id", membershipId);
  await audit(db, profile, "group.member_remove", "group_membership", membershipId);
  revalidatePath(HREF);
  backTo(HREF, { notice: "Removed from group" });
}
