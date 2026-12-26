"use server";

import { revalidatePath } from "next/cache";
import { actionContext, audit, backTo, text } from "@/lib/actions";
import { can } from "@/lib/permissions";
import { lagosLocalToIso } from "@/lib/lagos-time";

const HREF = "/admin/communication";

export async function createAnnouncement(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.manageAnnouncements);
  const title = text(form, "title");
  const body = text(form, "body");
  if (!title || !body) backTo(HREF, { error: "Add a title and a message." });

  const groupId = text(form, "group_id");
  const publishAt = lagosLocalToIso(text(form, "publish_at"));
  if (publishAt === undefined) backTo(HREF, { error: "Enter a valid publish time." });
  const notify = form.get("notify") === "on";
  if (notify && (title.length > 80 || body.length > 300)) {
    backTo(HREF, { error: "A notification needs a title under 80 characters and a message under 300. Shorten it, or untick the notification." });
  }

  // "Whole church" from someone whose role reaches every branch is for the whole church; from
  // someone limited to some branches it is for their branch.
  const { data: wholeChurch } = groupId
    ? { data: false }
    : await db.rpc("covers_all_branches", { p_organization_id: profile.organizationId });
  const branchId = wholeChurch ? null : profile.branchId;
  const { data, error } = await db
    .from("announcements")
    .insert({
      organization_id: profile.organizationId,
      branch_id: branchId,
      title,
      body,
      audience_type: groupId ? "group" : "organization",
      audience_reference_id: groupId,
      publish_at: publishAt ?? new Date().toISOString(),
      created_by_profile_id: profile.id,
    })
    .select("id")
    .single();
  if (error || !data) backTo(HREF, { error: "Could not save the announcement." });

  await audit(db, profile, "announcement.create", "announcement", data.id);

  // The notification goes to the same people who can see the announcement, at its publish time.
  // Sending is a job (0.16); the database decides whether this person may reach that audience.
  let notified = false;
  if (notify) {
    const audience = groupId ? "group" : branchId ? "branch" : "church";
    const { error: sendError } = await db.from("broadcasts").insert({
      organization_id: profile.organizationId,
      audience,
      branch_id: audience === "branch" ? branchId : null,
      group_id: groupId,
      category: "announcements",
      title,
      body,
      url: "/app",
      announcement_id: data.id,
      send_at: publishAt ?? new Date().toISOString(),
      created_by_profile_id: profile.id,
    });
    if (sendError) console.error("announcement notification", sendError.message);
    notified = !sendError;
  }

  revalidatePath(HREF);
  const done = publishAt ? "Announcement scheduled" : "Announcement published";
  backTo(
    HREF,
    notify && !notified
      ? { notice: done, error: "The notification could not be sent to that audience." }
      : { notice: notify ? `${done}, and members will be notified` : done },
  );
}
