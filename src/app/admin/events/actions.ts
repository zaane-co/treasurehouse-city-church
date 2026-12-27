"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { actionContext, audit, backTo, num, text } from "@/lib/actions";
import { can } from "@/lib/permissions";
import { lagosLocalToIso } from "@/lib/lagos-time";

const HREF = "/admin/events";

/** Reads the event form; sends the person back to `back` with a message when it is not valid. */
function eventFields(form: FormData, back: string) {
  const title = text(form, "title");
  const startsAt = lagosLocalToIso(text(form, "starts_at"));
  const endsAt = lagosLocalToIso(text(form, "ends_at"));
  if (!title || startsAt === null) backTo(back, { error: "Title and start time are required." });
  if (title.length > 200) backTo(back, { error: "Keep the title under 200 characters." });
  if (!startsAt) backTo(back, { error: "Enter a valid start time." });
  if (endsAt === undefined) backTo(back, { error: "Enter a valid end time." });
  if (endsAt && new Date(endsAt) <= new Date(startsAt)) backTo(back, { error: "The end time must be after the start." });

  const capacity = num(form, "capacity");
  return {
    title,
    description: text(form, "description"),
    starts_at: startsAt,
    ends_at: endsAt,
    location: text(form, "location"),
    capacity: capacity && capacity > 0 ? Math.floor(capacity) : null,
    rsvp_enabled: form.get("rsvp_enabled") === "on",
  };
}

export async function createEvent(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.manageEvents);
  const fields = eventFields(form, HREF);
  const { data, error } = await db
    .from("events")
    .insert({ organization_id: profile.organizationId, branch_id: profile.branchId, ...fields })
    .select("id")
    .single();
  if (error || !data) backTo(HREF, { error: "Could not create the event." });

  await audit(db, profile, "event.create", "event", data.id);
  revalidatePath(HREF);
  backTo(HREF, { notice: "Event created" });
}

export async function updateEvent(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.manageEvents);
  const id = text(form, "id");
  if (!id) backTo(HREF, { error: "Missing event." });
  const back = `${HREF}/${id}`;
  const fields = eventFields(form, back);

  const { data, error } = await db
    .from("events")
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organization_id", profile.organizationId)
    .select("id")
    .maybeSingle();
  if (error || !data) backTo(back, { error: "Could not save the event. Reload the page and try again." });

  await audit(db, profile, "event.update", "event", id, { title: fields.title, starts_at: fields.starts_at });
  revalidatePath(HREF);
  revalidatePath(back);
  backTo(back, { notice: "Event saved" });
}

/** Deletes an event and its RSVPs. A service linked to it stays, unlinked. */
export async function deleteEvent(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.manageEvents);
  const id = text(form, "id");
  if (!id) backTo(HREF, { error: "Missing event." });

  const { count } = await db.from("event_rsvps").select("id", { count: "exact", head: true }).eq("event_id", id);
  const { data, error } = await db
    .from("events")
    .delete()
    .eq("id", id)
    .eq("organization_id", profile.organizationId)
    .select("id, title, starts_at")
    .maybeSingle();
  if (error || !data) backTo(`${HREF}/${id}`, { error: "Could not delete the event. Reload the page and try again." });

  await audit(db, profile, "event.delete", "event", id, { title: data.title, starts_at: data.starts_at, rsvps: count ?? 0 });
  revalidatePath(HREF);
  redirect(`${HREF}?notice=${encodeURIComponent("Event deleted")}`);
}
