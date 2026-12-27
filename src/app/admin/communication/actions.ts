"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { actionContext, audit, backTo, text } from "@/lib/actions";
import { can } from "@/lib/permissions";
import { lagosLocalToIso } from "@/lib/lagos-time";
import { lagosToday } from "@/lib/devotionals";
import { isPinAudience, pinRolesFor, pinUntil } from "@/lib/pins";
import type { Database } from "@/lib/database.types";

type ChurchRole = Database["public"]["Enums"]["church_role"];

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
  const pin = form.get("pin") === "on" ? readPin(form) : null;
  if (pin && "error" in pin) backTo(HREF, { error: pin.error });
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
      ...(pin ? { pinned_until: pin.until, pin_roles: pin.roles } : {}),
    })
    .select("id")
    .single();
  if (error || !data) backTo(HREF, { error: "Could not save the announcement." });

  await audit(db, profile, "announcement.create", "announcement", data.id, pin ? { pinned_until: pin.until, pin_roles: pin.roles } : {});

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

/** The pin fields of a form: the last day to keep it on Home, and who sees the pin. */
function readPin(form: FormData): { until: string; roles: ChurchRole[] | null } | { error: string } {
  const audience = text(form, "pin_for") ?? "everyone";
  if (!isPinAudience(audience)) return { error: "Choose who sees the pinned announcement." };
  const until = pinUntil(text(form, "pin_until"), lagosToday());
  if ("error" in until) return until;
  return { until: until.iso, roles: pinRolesFor(audience) as ChurchRole[] | null };
}

/** Pins an announcement to Home until the end of the chosen day, for everyone, members or staff. */
export async function pinAnnouncement(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.manageAnnouncements);
  const id = text(form, "id");
  if (!id) backTo(HREF, { error: "Missing announcement." });
  const pin = readPin(form);
  if ("error" in pin) backTo(HREF, { error: pin.error });

  const { data, error } = await db
    .from("announcements")
    .update({ pinned_until: pin.until, pin_roles: pin.roles })
    .eq("id", id)
    .eq("organization_id", profile.organizationId)
    .select("id")
    .maybeSingle();
  if (error || !data) backTo(HREF, { error: "Could not pin it. You can pin announcements for the branches you look after." });

  await audit(db, profile, "announcement.pin", "announcement", data.id, { pinned_until: pin.until, pin_roles: pin.roles });
  revalidatePath(HREF);
  revalidatePath("/app");
  backTo(HREF, { notice: "Pinned to Home" });
}

export async function unpinAnnouncement(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.manageAnnouncements);
  const id = text(form, "id");
  if (!id) backTo(HREF, { error: "Missing announcement." });

  const { data, error } = await db
    .from("announcements")
    .update({ pinned_until: null, pin_roles: null })
    .eq("id", id)
    .eq("organization_id", profile.organizationId)
    .select("id")
    .maybeSingle();
  if (error || !data) backTo(HREF, { error: "Could not unpin it. Reload the page and try again." });

  await audit(db, profile, "announcement.unpin", "announcement", data.id);
  revalidatePath(HREF);
  revalidatePath("/app");
  backTo(HREF, { notice: "Unpinned. It no longer shows at the top of Home" });
}

type Db = Awaited<ReturnType<typeof actionContext>>["db"];

/** Notifications for this announcement that have not gone out yet. */
async function scheduledBroadcasts(db: Db, announcementId: string) {
  const { data } = await db
    .from("broadcasts")
    .select("id, audience, branch_id, group_id, title, body, send_at")
    .eq("announcement_id", announcementId)
    .eq("status", "scheduled");
  return data ?? [];
}

/**
 * Edits an announcement's title, message and publish time. Its audience stays as it was. A
 * notification that has not gone out yet is replaced, so it carries the new wording and time.
 */
export async function updateAnnouncement(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.manageAnnouncements);
  const id = text(form, "id");
  if (!id) backTo(HREF, { error: "Missing announcement." });
  const back = `${HREF}/${id}`;
  const title = text(form, "title");
  const body = text(form, "body");
  if (!title || !body) backTo(back, { error: "Add a title and a message." });
  if (title.length > 200) backTo(back, { error: "Keep the title under 200 characters." });
  const publishAt = lagosLocalToIso(text(form, "publish_at"));
  if (!publishAt) backTo(back, { error: "Enter a valid publish time." });

  const { data: before } = await db
    .from("announcements")
    .select("id, title, body, publish_at")
    .eq("id", id)
    .eq("organization_id", profile.organizationId)
    .maybeSingle();
  if (!before) backTo(HREF, { error: "That announcement no longer exists." });

  const pending = await scheduledBroadcasts(db, id);
  const changed = before.title !== title || before.body !== body || new Date(before.publish_at).getTime() !== new Date(publishAt).getTime();
  if (pending.length > 0 && changed && (title.length > 80 || body.length > 300)) {
    backTo(back, { error: "Its notification has not gone out yet, so the title must stay under 80 characters and the message under 300." });
  }

  const { data, error } = await db
    .from("announcements")
    .update({ title, body, publish_at: publishAt, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organization_id", profile.organizationId)
    .select("id")
    .maybeSingle();
  if (error || !data) backTo(back, { error: "Could not save it. You can edit announcements for the branches you look after." });

  let renotifyFailed = false;
  if (changed) {
    for (const b of pending) {
      const { data: cancelled } = await db.rpc("cancel_broadcast", { p_broadcast_id: b.id });
      if (!cancelled) continue; // It started sending meanwhile.
      const { error: sendError } = await db.from("broadcasts").insert({
        organization_id: profile.organizationId,
        audience: b.audience,
        branch_id: b.branch_id,
        group_id: b.group_id,
        category: "announcements",
        title,
        body,
        url: "/app",
        announcement_id: id,
        send_at: new Date(publishAt).getTime() > Date.now() ? publishAt : new Date().toISOString(),
        created_by_profile_id: profile.id,
      });
      if (sendError) {
        console.error("announcement renotify", sendError.message);
        renotifyFailed = true;
      }
    }
  }

  await audit(db, profile, "announcement.update", "announcement", id, { publish_at: publishAt, notifications_replaced: changed ? pending.length : 0 });
  revalidatePath(HREF);
  revalidatePath(back);
  revalidatePath("/app");
  backTo(
    back,
    renotifyFailed
      ? { notice: "Announcement saved", error: "Its notification was cancelled and could not be scheduled again." }
      : { notice: "Announcement saved" },
  );
}

/** Deletes an announcement and cancels any notification for it that has not gone out yet. */
export async function deleteAnnouncement(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.manageAnnouncements);
  const id = text(form, "id");
  if (!id) backTo(HREF, { error: "Missing announcement." });
  const back = `${HREF}/${id}`;

  const pending = await scheduledBroadcasts(db, id);
  for (const b of pending) {
    const { error: cancelError } = await db.rpc("cancel_broadcast", { p_broadcast_id: b.id });
    if (cancelError) backTo(back, { error: "Could not cancel its notification, so nothing was deleted." });
  }

  const { data, error } = await db
    .from("announcements")
    .delete()
    .eq("id", id)
    .eq("organization_id", profile.organizationId)
    .select("id, title")
    .maybeSingle();
  if (error || !data) backTo(back, { error: "Could not delete it. You can delete announcements for the branches you look after." });

  await audit(db, profile, "announcement.delete", "announcement", id, { title: data.title, notifications_cancelled: pending.length });
  revalidatePath(HREF);
  revalidatePath("/app");
  redirect(`${HREF}?notice=${encodeURIComponent("Announcement deleted")}`);
}
