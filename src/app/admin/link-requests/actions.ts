"use server";

import { revalidatePath } from "next/cache";
import { actionContext, backTo, text } from "@/lib/actions";
import { can } from "@/lib/permissions";
import { linkError } from "@/lib/linking";

const HREF = "/admin/link-requests";

/** Links the login behind a request to a member record. The database checks who may do it. */
export async function linkRequest(form: FormData) {
  const { db } = await actionContext(HREF, can.manageMembers);
  const requestId = text(form, "request_id");
  const memberId = text(form, "member_id");
  if (!requestId || !memberId) backTo(HREF, { error: "Choose a member record to link." });

  const { error } = await db.rpc("resolve_link_request", { p_request_id: requestId, p_member_id: memberId });
  if (error) backTo(HREF, { error: linkError(error.message) });

  revalidatePath(HREF);
  backTo(HREF, { notice: "Linked. They'll see their own records next time they open the app." });
}

export async function declineRequest(form: FormData) {
  const { db } = await actionContext(HREF, can.manageMembers);
  const requestId = text(form, "request_id");
  if (!requestId) backTo(HREF, { error: "Missing request." });

  const { error } = await db.rpc("decline_link_request", { p_request_id: requestId, p_note: text(form, "note") });
  if (error) backTo(HREF, { error: linkError(error.message) });

  revalidatePath(HREF);
  backTo(HREF, { notice: "Request declined." });
}

/** A possible duplicate: keep the record made at sign-up, or move the login to an older one. */
export async function reviewDuplicate(form: FormData) {
  const { db } = await actionContext(HREF, can.manageMembers);
  const requestId = text(form, "request_id");
  if (!requestId) backTo(HREF, { error: "Missing request." });
  const memberId = text(form, "member_id");

  const { error } = await db.rpc("review_link_request", { p_request_id: requestId, p_member_id: memberId ?? undefined });
  if (error) backTo(HREF, { error: linkError(error.message) });

  revalidatePath(HREF);
  backTo(HREF, {
    notice: memberId
      ? "Moved. They now see that record; the one made at sign-up is marked inactive."
      : "Kept as a separate person.",
  });
}
