"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { actionContext, audit, backTo, text } from "@/lib/actions";
import { lagosToday } from "@/lib/devotionals";
import { isMilestoneKind, milestoneDay, milestoneProblem } from "@/lib/milestones";
import { can } from "@/lib/permissions";

const HREF = "/admin/members";
const STATUSES = ["visitor", "active", "inactive", "transferred", "deceased"];

export async function createMember(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.manageMembers);

  const firstName = text(form, "first_name");
  const lastName = text(form, "last_name");
  if (!firstName || !lastName) backTo(`${HREF}/new`, { error: "First and last name are required." });

  const status = text(form, "membership_status") ?? "active";
  if (!STATUSES.includes(status)) backTo(`${HREF}/new`, { error: "Pick a valid status." });

  const { data, error } = await db
    .from("members")
    .insert({
      organization_id: profile.organizationId,
      branch_id: profile.branchId,
      first_name: firstName,
      last_name: lastName,
      preferred_name: text(form, "preferred_name"),
      email: text(form, "email"),
      phone: text(form, "phone"),
      date_of_birth: text(form, "date_of_birth"),
      join_date: text(form, "join_date"),
      membership_status: status,
      address_line_1: text(form, "address_line_1"),
      city: text(form, "city"),
      region: text(form, "region"),
      country: text(form, "country"),
      email_opt_in: form.get("email_opt_in") === "on",
    })
    .select("id")
    .single();

  if (error || !data) backTo(`${HREF}/new`, { error: "Could not save this member. Check the details and try again." });

  // Pastoral notes live in their own table that only Super Admins and Pastors can read.
  const notes = can.pastoralNotes.includes(profile.role) ? text(form, "pastoral_notes") : null;
  if (notes) {
    await db.from("member_pastoral_notes").insert({ member_id: data.id, notes, updated_by_profile_id: profile.id });
  }

  await audit(db, profile, "member.create", "member", data.id);
  revalidatePath(HREF);
  redirect(`${HREF}/${data.id}?notice=Member%20added`);
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Edits a member's details. Status, groups, notes and milestones have their own controls. */
export async function updateMember(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.manageMembers);
  const id = text(form, "id");
  if (!id) backTo(HREF, { error: "Missing member." });
  const back = `${HREF}/${id}/edit`;

  const firstName = text(form, "first_name");
  const lastName = text(form, "last_name");
  if (!firstName || !lastName) backTo(back, { error: "First and last name are required." });
  if (firstName.length > 100 || lastName.length > 100) backTo(back, { error: "Keep each name under 100 characters." });
  const email = text(form, "email");
  if (email && !EMAIL.test(email)) backTo(back, { error: "Enter a valid email address." });
  const dateOfBirth = text(form, "date_of_birth");
  const joinDate = text(form, "join_date");
  if ((dateOfBirth && !DATE.test(dateOfBirth)) || (joinDate && !DATE.test(joinDate))) backTo(back, { error: "Enter valid dates." });
  if (dateOfBirth && dateOfBirth > lagosToday()) backTo(back, { error: "The date of birth cannot be in the future." });

  const changes: Record<string, string | boolean | null> = {
    first_name: firstName,
    last_name: lastName,
    preferred_name: text(form, "preferred_name"),
    email: email ? email.toLowerCase() : null,
    phone: text(form, "phone"),
    date_of_birth: dateOfBirth,
    join_date: joinDate,
    address_line_1: text(form, "address_line_1"),
    city: text(form, "city"),
    region: text(form, "region"),
    country: text(form, "country"),
    email_opt_in: form.get("email_opt_in") === "on",
  };

  // The branch is offered only when the church has more than one, so it changes only when sent.
  if (form.has("branch_id")) {
    const branchId = text(form, "branch_id");
    if (branchId) {
      const { data: branch } = await db
        .from("branches")
        .select("id")
        .eq("id", branchId)
        .eq("organization_id", profile.organizationId)
        .maybeSingle();
      if (!branch) backTo(back, { error: "Choose one of this church's branches." });
    }
    changes.branch_id = branchId;
  }

  const { data, error } = await db
    .from("members")
    .update(changes)
    .eq("id", id)
    .eq("organization_id", profile.organizationId)
    .select("id")
    .maybeSingle();
  if (error || !data) backTo(back, { error: "Could not save these details. Reload the page and try again." });

  // Which fields were sent, not their values: the audit log is not a second copy of personal data.
  await audit(db, profile, "member.update", "member", id, { fields: Object.keys(changes) });
  revalidatePath(HREF);
  revalidatePath(`${HREF}/${id}`);
  redirect(`${HREF}/${id}?notice=${encodeURIComponent("Details saved")}`);
}

export async function updateMemberStatus(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.manageMembers);
  const id = text(form, "id");
  const status = text(form, "membership_status");
  if (!id || !status || !STATUSES.includes(status)) backTo(HREF, { error: "Missing member or status." });

  const { error } = await db
    .from("members")
    .update({ membership_status: status })
    .eq("id", id)
    .eq("organization_id", profile.organizationId);
  if (error) backTo(`${HREF}/${id}`, { error: "Could not update the status." });

  await audit(db, profile, "member.status", "member", id, { status });
  revalidatePath(HREF);
  backTo(`${HREF}/${id}`, { notice: "Status updated" });
}

export async function savePastoralNotes(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.pastoralNotes);
  const id = text(form, "id");
  if (!id) backTo(HREF, { error: "Missing member." });

  const { data: member } = await db
    .from("members")
    .select("id")
    .eq("id", id)
    .eq("organization_id", profile.organizationId)
    .maybeSingle();
  if (!member) backTo(HREF, { error: "Member not found." });

  // Empty notes remove the row, so "no notes" and "notes cleared" look the same.
  const notes = text(form, "pastoral_notes");
  const { error } = notes
    ? await db
        .from("member_pastoral_notes")
        .upsert({ member_id: id, notes, updated_by_profile_id: profile.id }, { onConflict: "member_id" })
    : await db.from("member_pastoral_notes").delete().eq("member_id", id);
  if (error) backTo(`${HREF}/${id}`, { error: "Could not save the notes." });

  await audit(db, profile, "member.pastoral_notes", "member", id);
  backTo(`${HREF}/${id}`, { notice: "Notes saved" });
}

/** Records a spiritual milestone, or changes its date (1.21). The database decides whose members this person covers. */
export async function saveMilestone(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.manageMembers);
  const id = text(form, "id");
  const kind = text(form, "kind");
  if (!id || !isMilestoneKind(kind)) backTo(HREF, { error: "Missing member or milestone." });

  const typed = milestoneDay(text(form, "achieved_on"), form.get("not_known") === "on", lagosToday());
  if ("error" in typed) backTo(`${HREF}/${id}`, { error: typed.error });

  const { error } = await db
    .from("member_milestones")
    .upsert({ member_id: id, kind, achieved_on: typed.day }, { onConflict: "member_id,kind" });
  if (error) backTo(`${HREF}/${id}`, { error: milestoneProblem(error.message) });

  await audit(db, profile, "member.milestone", "member", id, { kind });
  backTo(`${HREF}/${id}`, { notice: "Milestone saved" });
}

export async function removeMilestone(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.manageMembers);
  const id = text(form, "id");
  const kind = text(form, "kind");
  if (!id || !isMilestoneKind(kind)) backTo(HREF, { error: "Missing member or milestone." });

  const { data, error } = await db.from("member_milestones").delete().eq("member_id", id).eq("kind", kind).select("kind");
  if (error || (data ?? []).length === 0) backTo(`${HREF}/${id}`, { error: "Could not remove the milestone." });

  await audit(db, profile, "member.milestone_removed", "member", id, { kind });
  backTo(`${HREF}/${id}`, { notice: "Milestone removed" });
}

export async function addToGroup(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.manageMembers);
  const memberId = text(form, "member_id");
  const groupId = text(form, "group_id");
  if (!memberId || !groupId) backTo(HREF, { error: "Pick a group." });

  const { data: existing } = await db
    .from("group_memberships")
    .select("id")
    .eq("member_id", memberId)
    .eq("group_id", groupId)
    .is("ended_at", null)
    .maybeSingle();
  if (!existing) {
    const { error } = await db.from("group_memberships").insert({ member_id: memberId, group_id: groupId });
    if (error) backTo(`${HREF}/${memberId}`, { error: "Could not add to that group." });
    await audit(db, profile, "group.member_add", "group", groupId, { memberId });
  }

  revalidatePath(`${HREF}/${memberId}`);
  backTo(`${HREF}/${memberId}`, { notice: "Added to group" });
}
