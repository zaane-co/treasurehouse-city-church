"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { actionContext, audit, backTo, text } from "@/lib/actions";
import { can } from "@/lib/permissions";
import { sermonRow, validateSermon, type SermonErrors, type SermonStatus, type SermonValues } from "@/lib/sermon-view";

const HREF = "/admin/sermons";

export type SermonSaveState = { message?: string; errors?: SermonErrors };

function valuesFrom(form: FormData): SermonValues {
  const get = (key: string) => (typeof form.get(key) === "string" ? String(form.get(key)) : "");
  return {
    link: get("link"),
    title: get("title"),
    speaker: get("speaker"),
    series: get("series"),
    preachedOn: get("preached_on"),
    tags: get("tags"),
    description: get("description"),
  };
}

/**
 * Saves the sermon form (roadmap 1.10). Only the YouTube video's id is stored, read from whatever
 * was pasted. The button pressed says whether it goes live ("published") or stays a draft.
 * Problems come back to the form, so nothing typed is lost.
 */
export async function saveSermon(_prev: SermonSaveState, form: FormData): Promise<SermonSaveState> {
  const { profile, db } = await actionContext(HREF, can.writeSermons);

  const intent = text(form, "intent");
  if (intent !== "draft" && intent !== "published") return { message: "Choose how to save it." };
  const status: SermonStatus = intent;

  const values = valuesFrom(form);
  const errors = validateSermon(values);
  if (Object.keys(errors).length > 0) return { message: "Check the highlighted fields.", errors };
  const row = sermonRow(values, status);

  const id = text(form, "id");
  const openedAt = text(form, "updated_at");
  if (id && !openedAt) return { message: "Reload the page and try again." };

  // updated_at must still be what it was when the form opened, so nobody overwrites a change they haven't seen.
  const { data, error } = id
    ? await db
        .from("sermons")
        .update(row)
        .eq("id", id)
        .eq("organization_id", profile.organizationId)
        .eq("updated_at", openedAt)
        .select("id")
        .maybeSingle()
    : await db
        .from("sermons")
        .insert({ ...row, organization_id: profile.organizationId, created_by_profile_id: profile.id })
        .select("id")
        .single();

  if (error) {
    console.error("[sermons] save failed", error.message);
    return { message: "Could not save the sermon. Try again." };
  }
  if (!data) return { message: "Someone else changed this sermon while you had it open. Copy your changes, then reload the page." };

  await audit(db, profile, status === "published" ? "sermon.publish" : "sermon.draft", "sermon", data.id, { title: row.title, video_id: row.video_id });
  revalidatePath(HREF);
  revalidatePath("/sermons");
  revalidatePath("/sermons/[id]", "page");
  revalidatePath("/");
  revalidatePath("/app/media");

  const notice = status === "published" ? "Published. Members and the website can watch it now" : "Draft saved. Only staff can see it";
  redirect(`${HREF}?notice=${encodeURIComponent(notice)}`);
}

export async function deleteSermon(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.writeSermons);
  const id = text(form, "id");
  if (!id) backTo(HREF, { error: "Missing sermon." });

  const { data, error } = await db
    .from("sermons")
    .delete()
    .eq("id", id)
    .eq("organization_id", profile.organizationId)
    .select("id, title")
    .maybeSingle();
  if (error || !data) backTo(`${HREF}/${id}`, { error: "Could not delete it. Reload the page and try again." });

  await audit(db, profile, "sermon.delete", "sermon", data.id, { title: data.title });
  revalidatePath(HREF);
  revalidatePath("/sermons");
  revalidatePath("/sermons/[id]", "page");
  revalidatePath("/");
  revalidatePath("/app/media");
  redirect(`${HREF}?notice=${encodeURIComponent("Sermon deleted")}`);
}
