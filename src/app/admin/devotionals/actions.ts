"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { actionContext, audit, backTo, text } from "@/lib/actions";
import { can } from "@/lib/permissions";
import {
  devotionalFromForm,
  devotionalState,
  formatDay,
  isDevotionalStatus,
  lagosToday,
  validateDevotional,
  type DevotionalErrors,
} from "@/lib/devotionals";

const HREF = "/admin/devotionals";
const LIBRARY = `${HREF}/library`;

/** Where a devotional is listed: its month on the calendar, or the library if it has no date. */
const listOf = (date: string | null) => (date ? `${HREF}?month=${date.slice(0, 7)}&` : `${LIBRARY}?`);

export type SaveState = { message?: string; errors?: DevotionalErrors };

const auditActions = { draft: "devotional.draft", review: "devotional.submit", approved: "devotional.approve" } as const;

/**
 * Saves the editor. The button pressed says where it goes: draft, review or approved. Problems
 * come back to the form instead of redirecting, so nothing the writer typed is lost.
 */
export async function saveDevotional(_prev: SaveState, form: FormData): Promise<SaveState> {
  const { profile, db } = await actionContext(HREF, can.writeDevotionals);

  const target = text(form, "intent");
  if (!isDevotionalStatus(target)) return { message: "Choose how to save it." };
  if (target === "approved" && !can.approveDevotionals.includes(profile.role)) {
    return { message: "Only a pastor or Super Admin can approve a devotional." };
  }

  const values = devotionalFromForm(form);
  const library = text(form, "library") === "1";
  const errors = validateDevotional(values, target, library);
  if (Object.keys(errors).length > 0) return { message: "Check the highlighted fields.", errors };

  const row = {
    devotional_date: library ? null : values.date,
    status: target,
    topic: values.topic,
    memory_verse_ref: values.memoryVerseRef || null,
    memory_verse_text: values.memoryVerseText || null,
    bible_reading: values.bibleReading || null,
    exhortation: values.exhortation || null,
    prayer_point: values.prayerPoint || null,
    further_reading: values.furtherReading || null,
  };

  const id = text(form, "id");
  const openedAt = text(form, "updated_at");
  if (id && !openedAt) return { message: "Reload the page and try again." };

  // updated_at must still be what it was when the page opened, so nobody overwrites, or approves,
  // a version they haven't seen.
  const { data, error } = id
    ? await db
        .from("devotionals")
        .update(row)
        .eq("id", id)
        .eq("organization_id", profile.organizationId)
        .eq("updated_at", openedAt)
        .select("id")
        .maybeSingle()
    : await db
        .from("devotionals")
        .insert({ ...row, organization_id: profile.organizationId })
        .select("id")
        .single();

  if (error?.code === "23505") {
    return {
      message: "Check the highlighted fields.",
      errors: { date: `${formatDay(values.date)} already has a devotional. Choose another date.` },
    };
  }
  if (error) return { message: "Could not save the devotional. Try again." };
  if (!data) {
    return {
      message: "Someone else changed this devotional while you had it open. Copy your changes, then reload the page.",
    };
  }

  await audit(db, profile, auditActions[target], "devotional", data.id, { date: row.devotional_date });
  revalidatePath(HREF);

  // A draft stays open to carry on writing. The rest go back to the calendar.
  if (target === "draft") redirect(`${HREF}/${data.id}?notice=${encodeURIComponent("Draft saved")}`);
  const live = devotionalState(target, row.devotional_date, lagosToday()) === "published";
  const notice =
    target === "review"
      ? "Sent for approval"
      : library
        ? "Approved. It can now fill an empty day"
        : live
          ? "Approved. Members can read it now"
          : `Approved. Members can read it from ${formatDay(values.date)}`;
  redirect(`${listOf(row.devotional_date)}notice=${encodeURIComponent(notice)}`);
}

/** A pastor sends one back to draft, with a note for the writer. Members stop seeing it. */
export async function returnToDraft(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.approveDevotionals);
  const id = text(form, "id");
  if (!id) backTo(HREF, { error: "Missing devotional." });
  const note = text(form, "review_note");
  if (note && note.length > 1000) backTo(`${HREF}/${id}`, { error: "Keep the note under 1,000 characters." });

  const { data, error } = await db
    .from("devotionals")
    .update({ status: "draft", review_note: note })
    .eq("id", id)
    .eq("organization_id", profile.organizationId)
    .neq("status", "draft")
    .select("id, devotional_date")
    .maybeSingle();
  if (error || !data) backTo(`${HREF}/${id}`, { error: "Could not send it back. Reload the page and try again." });

  await audit(db, profile, "devotional.return", "devotional", data.id, { date: data.devotional_date });
  revalidatePath(HREF);
  backTo(`${HREF}/${id}`, { notice: "Moved back to draft" });
}

export async function deleteDevotional(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.writeDevotionals);
  const id = text(form, "id");
  if (!id) backTo(HREF, { error: "Missing devotional." });

  const { data, error } = await db
    .from("devotionals")
    .delete()
    .eq("id", id)
    .eq("organization_id", profile.organizationId)
    .neq("status", "approved")
    .select("id, devotional_date, topic")
    .maybeSingle();
  if (error || !data) backTo(`${HREF}/${id}`, { error: "Could not delete it. An approved devotional must go back to draft first." });

  await audit(db, profile, "devotional.delete", "devotional", data.id, { date: data.devotional_date, topic: data.topic });
  revalidatePath(HREF);
  redirect(`${listOf(data.devotional_date)}notice=${encodeURIComponent("Devotional deleted")}`);
}

/** Keeps an approved devotional for reuse. The database makes the copy and links the two. */
export async function addToLibrary(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.approveDevotionals);
  const id = text(form, "id");
  if (!id) backTo(HREF, { error: "Missing devotional." });

  const { data, error } = await db.rpc("add_devotional_to_library", { p_id: id });
  if (error || !data) backTo(`${HREF}/${id}`, { error: "Could not add it to the library. Reload the page and try again." });

  await audit(db, profile, "devotional.library_add", "devotional", data as string, { from: id });
  revalidatePath(HREF);
  backTo(`${HREF}/${id}`, { notice: "Added to the library" });
}
