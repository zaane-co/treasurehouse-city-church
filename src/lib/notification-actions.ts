"use server";

import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { isCategory } from "@/lib/notifications";

/**
 * Server actions for notifications (roadmap 0.17), for the member app and the dashboard. Each runs
 * as the signed-in person; the database checks everything again. They return a result rather
 * than redirecting, so client components can call them directly.
 */

export type ActionResult = { ok: true } | { ok: false; error: string };
const fail = (error: string): ActionResult => ({ ok: false, error });

/** What PushSubscription.toJSON() gives. */
export type BrowserSubscription = { endpoint?: string; keys?: { p256dh?: string; auth?: string } };

/** Saves this browser's push subscription for the signed-in person. */
export async function savePushSubscription(subscription: BrowserSubscription): Promise<ActionResult> {
  const endpoint = subscription?.endpoint;
  const p256dh = subscription?.keys?.p256dh;
  const auth = subscription?.keys?.auth;
  if (typeof endpoint !== "string" || typeof p256dh !== "string" || typeof auth !== "string") {
    return fail("This browser gave an incomplete subscription.");
  }
  const supabase = await createClient();
  const userAgent = (await headers()).get("user-agent")?.slice(0, 300) ?? null;
  const { error } = await supabase.rpc("save_push_subscription", {
    p_endpoint: endpoint,
    p_p256dh: p256dh,
    p_auth: auth,
    p_user_agent: userAgent ?? undefined,
  });
  if (error) return fail(/push service/.test(error.message) ? "This browser's push service isn't supported." : "Could not turn on notifications.");
  return { ok: true };
}

/** Removes this browser's subscription: on sign-out, or when the member turns push off. */
export async function removePushSubscription(endpoint: string): Promise<ActionResult> {
  if (typeof endpoint !== "string" || !endpoint) return fail("No subscription to remove.");
  const supabase = await createClient();
  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  return error ? fail("Could not turn off notifications.") : { ok: true };
}

/** Turns one category on or off, for push and the inbox alike. */
export async function setNotificationPreference(category: string, enabled: boolean): Promise<ActionResult> {
  if (!isCategory(category) || typeof enabled !== "boolean") return fail("Unknown notification type.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_notification_preference", { p_category: category, p_enabled: enabled });
  return error ? fail("Could not save that choice.") : { ok: true };
}

/** Marks inbox items read: one, or all of them when no id is given. */
export async function markNotificationsRead(id?: string): Promise<ActionResult> {
  const supabase = await createClient();
  let query = supabase.from("notifications").update({ is_read: true }).eq("is_read", false);
  if (id) query = query.eq("id", id);
  const { error } = await query;
  return error ? fail("Could not update the inbox.") : { ok: true };
}

/** A cell or department leader messages their own group (staff use the dashboard). */
export async function messageMyGroup(form: FormData): Promise<ActionResult> {
  const groupId = String(form.get("group_id") ?? "");
  const title = String(form.get("title") ?? "").trim();
  const body = String(form.get("body") ?? "").trim();
  if (!groupId || !title || !body) return fail("Add a title and a message.");
  if (title.length > 80 || body.length > 300) return fail("Keep the title under 80 characters and the message under 300.");
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return fail("Sign in first.");
  const [{ data: group }, { data: me }] = await Promise.all([
    supabase.from("groups").select("organization_id").eq("id", groupId).maybeSingle(),
    supabase.from("profiles").select("id").eq("user_id", userId).maybeSingle(),
  ]);
  if (!group || !me) return fail("You can only message a group you lead.");
  const { error } = await supabase.from("broadcasts").insert({
    organization_id: group.organization_id,
    audience: "group",
    group_id: groupId,
    category: "groups",
    title,
    body,
    created_by_profile_id: me.id,
  });
  if (error) {
    return fail(/too many/.test(error.message) ? "That's a lot of messages this hour. Try again later." : "You can only message a group you lead.");
  }
  return { ok: true };
}
