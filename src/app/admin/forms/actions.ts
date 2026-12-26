"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { actionContext, audit, backTo, text } from "@/lib/actions";
import type { StaffProfile } from "@/lib/auth";
import type { SupabaseClient } from "@supabase/supabase-js";
import { can } from "@/lib/permissions";
import { isFormType, makeSlug, parseQuestions, statusForType, type FormType } from "@/lib/intake";
import { lagosLocalToIso } from "@/lib/lagos-time";
import { findMatches } from "./matching";

const HREF = "/admin/forms";
type Db = SupabaseClient;

/** The close time is typed in Lagos time. */
function closesAt(form: FormData) {
  return lagosLocalToIso(text(form, "closes_at"));
}

function readForm(form: FormData, back: string) {
  const title = text(form, "title");
  const formType = text(form, "form_type");
  if (!title) backTo(back, { error: "Give the form a title." });
  if (!isFormType(formType)) backTo(back, { error: "Pick who the form is for." });
  const closes = closesAt(form);
  if (closes === undefined) backTo(back, { error: "The closing date is not valid." });
  return {
    title: title.slice(0, 120),
    description: text(form, "description")?.slice(0, 1000) ?? null,
    form_type: formType,
    questions: parseQuestions(form.get("questions")),
    closes_at: closes,
  };
}

export async function createForm(form: FormData) {
  const back = `${HREF}/new`;
  const { profile, db } = await actionContext(HREF, can.manageForms);
  const fields = readForm(form, back);

  // The slug is random; on the rare clash, try once more with a fresh one.
  for (let attempt = 0; attempt < 2; attempt++) {
    const { data, error } = await db
      .from("intake_forms")
      .insert({
        ...fields,
        organization_id: profile.organizationId,
        branch_id: profile.branchId,
        slug: makeSlug(fields.title),
        is_published: form.get("publish") === "on",
        created_by: profile.id,
      })
      .select("id")
      .single();
    if (data) {
      await audit(db, profile, "form.create", "intake_form", data.id, { title: fields.title, form_type: fields.form_type });
      revalidatePath(HREF);
      redirect(`${HREF}/${data.id}?notice=${encodeURIComponent("Form created")}`);
    }
    if (error?.code !== "23505") break;
  }
  backTo(back, { error: "Could not create the form. Try again." });
}

export async function updateForm(form: FormData) {
  const id = text(form, "id");
  if (!id) backTo(HREF, { error: "Missing form." });
  const back = `${HREF}/${id}/edit`;
  const { profile, db } = await actionContext(HREF, can.manageForms);
  const fields = readForm(form, back);

  const { error } = await db
    .from("intake_forms")
    .update(fields)
    .eq("id", id)
    .eq("organization_id", profile.organizationId);
  if (error) backTo(back, { error: "Could not save the form." });

  await audit(db, profile, "form.update", "intake_form", id, { title: fields.title });
  revalidatePath(HREF);
  backTo(`${HREF}/${id}`, { notice: "Form saved" });
}

export async function setPublished(form: FormData) {
  const id = text(form, "id");
  const publish = text(form, "publish") === "true";
  if (!id) backTo(HREF, { error: "Missing form." });
  const { profile, db } = await actionContext(HREF, can.manageForms);

  const { error } = await db
    .from("intake_forms")
    .update({ is_published: publish })
    .eq("id", id)
    .eq("organization_id", profile.organizationId);
  if (error) backTo(`${HREF}/${id}`, { error: "Could not change the form." });

  await audit(db, profile, publish ? "form.publish" : "form.unpublish", "intake_form", id);
  revalidatePath(HREF);
  backTo(`${HREF}/${id}`, { notice: publish ? "Form published. The link is live." : "Form unpublished. The link is off." });
}

/** Only an empty form can be deleted, so no entries are ever lost. Otherwise, unpublish it. */
export async function deleteForm(form: FormData) {
  const id = text(form, "id");
  if (!id) backTo(HREF, { error: "Missing form." });
  const { profile, db } = await actionContext(HREF, can.manageForms);

  const { count } = await db
    .from("intake_submissions")
    .select("id", { count: "exact", head: true })
    .eq("form_id", id)
    .eq("organization_id", profile.organizationId);
  if ((count ?? 0) > 0) backTo(`${HREF}/${id}/edit`, { error: "This form has entries, so it can't be deleted. Unpublish it instead." });

  const { error } = await db.from("intake_forms").delete().eq("id", id).eq("organization_id", profile.organizationId);
  if (error) backTo(`${HREF}/${id}/edit`, { error: "Could not delete the form." });

  await audit(db, profile, "form.delete", "intake_form", id);
  revalidatePath(HREF);
  backTo(HREF, { notice: "Form deleted" });
}

type Submission = {
  id: string;
  form_id: string;
  first_name: string;
  last_name: string;
  phone: string | null;
  email: string | null;
  area: string | null;
  created_at: string;
  intake_forms: { form_type: string; branch_id: string | null } | null;
};

async function loadPending(db: Db, profile: StaffProfile, id: string) {
  const { data } = await db
    .from("intake_submissions")
    .select("id, form_id, first_name, last_name, phone, email, area, created_at, intake_forms(form_type, branch_id)")
    .eq("id", id)
    .eq("organization_id", profile.organizationId)
    .eq("status", "pending")
    .maybeSingle();
  return data as Submission | null;
}

/** A new convert's decision for Christ, kept with their milestones (1.21). True when it was added; one already there stays. */
async function recordDecision(db: Db, memberId: string, day: string) {
  const { data, error } = await db
    .from("member_milestones")
    .upsert({ member_id: memberId, kind: "decision", achieved_on: day }, { onConflict: "member_id,kind", ignoreDuplicates: true })
    .select("kind");
  if (error) console.error(`decision for Christ not recorded: ${error.message}`);
  return (data ?? []).length > 0;
}

/**
 * Turns one pending entry into a member. The entry is claimed first (pending -> approved), so two
 * people pressing Approve at once can't create the same member twice.
 */
async function approveOne(db: Db, profile: StaffProfile, sub: Submission) {
  const now = new Date().toISOString();
  const { data: claimed } = await db
    .from("intake_submissions")
    .update({ status: "approved", reviewed_by: profile.id, reviewed_at: now })
    .eq("id", sub.id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  if (!claimed) return false;

  const rawType = sub.intake_forms?.form_type;
  const type: FormType = isFormType(rawType) ? rawType : "visitor";
  const day = sub.created_at.slice(0, 10);
  const { data: member, error } = await db
    .from("members")
    .insert({
      organization_id: profile.organizationId,
      branch_id: sub.intake_forms?.branch_id ?? profile.branchId,
      first_name: sub.first_name,
      last_name: sub.last_name,
      phone: sub.phone,
      email: sub.email,
      city: sub.area,
      membership_status: statusForType[type],
      join_date: type === "member" ? day : null,
    })
    .select("id")
    .single();

  if (error || !member) {
    await db.from("intake_submissions").update({ status: "pending", reviewed_by: null, reviewed_at: null }).eq("id", sub.id);
    return false;
  }

  await db.from("intake_submissions").update({ member_id: member.id }).eq("id", sub.id);
  if (type === "new_convert") await recordDecision(db, member.id, day);
  await audit(db, profile, "intake.approve", "intake_submission", sub.id, { member_id: member.id, form_type: type });
  return true;
}

function reviewBack(form: FormData, formId: string) {
  const status = text(form, "view");
  return status ? `${HREF}/${formId}?status=${encodeURIComponent(status)}` : `${HREF}/${formId}`;
}

function withFlash(path: string, flash: { error?: string; notice?: string }): never {
  const [base, query] = path.split("?");
  const params = new URLSearchParams(query);
  if (flash.error) params.set("error", flash.error);
  if (flash.notice) params.set("notice", flash.notice);
  redirect(`${base}?${params.toString()}`);
}

export async function approveSubmission(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.manageForms);
  const id = text(form, "id");
  const formId = text(form, "form_id") ?? "";
  const back = reviewBack(form, formId);
  const sub = id ? await loadPending(db, profile, id) : null;
  if (!sub) withFlash(back, { error: "That entry was already reviewed." });

  const ok = await approveOne(db, profile, sub);
  revalidatePath(HREF);
  revalidatePath("/admin/members");
  withFlash(back, ok ? { notice: `${sub.first_name} ${sub.last_name} added to Members` } : { error: "Could not add this person. Try again." });
}

/** The person is already in Members: link the entry to them and fill in any details they were missing. */
export async function linkSubmission(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.manageForms);
  const id = text(form, "id");
  const memberId = text(form, "member_id");
  const formId = text(form, "form_id") ?? "";
  const back = reviewBack(form, formId);
  const sub = id ? await loadPending(db, profile, id) : null;
  if (!sub || !memberId) withFlash(back, { error: "That entry was already reviewed." });

  const { data: member } = await db
    .from("members")
    .select("id, phone, email, city")
    .eq("id", memberId)
    .eq("organization_id", profile.organizationId)
    .maybeSingle();
  if (!member) withFlash(back, { error: "That member no longer exists." });

  const { data: claimed } = await db
    .from("intake_submissions")
    .update({ status: "duplicate", member_id: member.id, reviewed_by: profile.id, reviewed_at: new Date().toISOString() })
    .eq("id", sub.id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  if (!claimed) withFlash(back, { error: "That entry was already reviewed." });

  const fill: Record<string, string> = {};
  if (!member.phone && sub.phone) fill.phone = sub.phone;
  if (!member.email && sub.email) fill.email = sub.email;
  if (!member.city && sub.area) fill.city = sub.area;
  if (Object.keys(fill).length > 0) await db.from("members").update(fill).eq("id", member.id);
  const filled = Object.keys(fill);
  if (sub.intake_forms?.form_type === "new_convert" && (await recordDecision(db, member.id, sub.created_at.slice(0, 10)))) filled.push("decision");

  await audit(db, profile, "intake.link", "intake_submission", sub.id, { member_id: member.id, filled });
  revalidatePath(HREF);
  revalidatePath("/admin/members");
  withFlash(back, { notice: `Linked to the existing record for ${sub.first_name} ${sub.last_name}` });
}

export async function rejectSubmission(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.manageForms);
  const id = text(form, "id");
  const formId = text(form, "form_id") ?? "";
  const back = reviewBack(form, formId);
  if (!id) withFlash(back, { error: "Missing entry." });

  const { data } = await db
    .from("intake_submissions")
    .update({ status: "rejected", reviewed_by: profile.id, reviewed_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organization_id", profile.organizationId)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  if (!data) withFlash(back, { error: "That entry was already reviewed." });

  await audit(db, profile, "intake.reject", "intake_submission", id);
  revalidatePath(HREF);
  withFlash(back, { notice: "Entry set aside" });
}

/** Approves every pending entry on a form that doesn't match anyone already in Members. */
export async function approveAllClean(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.manageForms);
  const formId = text(form, "form_id");
  if (!formId) backTo(HREF, { error: "Missing form." });
  const back = `${HREF}/${formId}`;

  const { data } = await db
    .from("intake_submissions")
    .select("id, form_id, first_name, last_name, phone, email, area, created_at, intake_forms(form_type, branch_id)")
    .eq("form_id", formId)
    .eq("organization_id", profile.organizationId)
    .eq("status", "pending")
    .order("created_at")
    .limit(200);
  // Each entry belongs to one form, so PostgREST returns intake_forms as an object, not a list.
  const pending = (data ?? []) as unknown as Submission[];
  const matches = await findMatches(db, profile.organizationId, pending);

  let added = 0;
  let skipped = 0;
  for (const sub of pending) {
    if ((matches.get(sub.id) ?? []).length > 0) {
      skipped++;
      continue;
    }
    if (await approveOne(db, profile, sub)) added++;
  }

  revalidatePath(HREF);
  revalidatePath("/admin/members");
  const notice =
    added === 0 && skipped === 0
      ? "Nothing waiting for review."
      : `${added} added to Members.${skipped ? ` ${skipped} may already be in Members — check those one by one.` : ""}`;
  withFlash(back, { notice });
}
