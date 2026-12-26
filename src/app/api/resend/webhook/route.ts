import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifySvix } from "@/lib/webhook-signature";

// Resend reports what happened to each email here (roadmap task 0.18). Set it up in Resend >
// Webhooks with this URL, events email.delivered, email.delivery_delayed, email.bounced and
// email.complained, and put the signing secret in RESEND_WEBHOOK_SECRET.

const states: Record<string, string> = {
  "email.sent": "sent",
  "email.delivered": "delivered",
  "email.delivery_delayed": "delayed",
  "email.bounced": "bounced",
  "email.complained": "complained",
  "email.failed": "failed",
};

type ResendEvent = { type?: string; created_at?: string; data?: { email_id?: string; to?: string[] } };

export async function POST(request: Request) {
  const body = await request.text();
  const ok = verifySvix(
    process.env.RESEND_WEBHOOK_SECRET ?? "",
    {
      id: request.headers.get("svix-id"),
      timestamp: request.headers.get("svix-timestamp"),
      signature: request.headers.get("svix-signature"),
    },
    body
  );
  if (!ok) return NextResponse.json({ error: "bad signature" }, { status: 401 });

  let event: ResendEvent;
  try {
    event = JSON.parse(body) as ResendEvent;
  } catch {
    return NextResponse.json({ error: "bad body" }, { status: 400 });
  }
  const status = event.type ? states[event.type] : undefined;
  const messageId = event.data?.email_id;
  if (!status || !messageId) return NextResponse.json({ ignored: true });

  const db = createAdminClient();
  const eventId = request.headers.get("svix-id");
  const at = event.created_at ?? new Date().toISOString();

  // The same event can arrive twice; provider_event_id is unique, so a repeat changes nothing.
  const { data: seen } = await db.from("email_deliveries").select("id").eq("provider_event_id", eventId).maybeSingle();
  if (seen) return NextResponse.json({ duplicate: true });

  const { data: delivery } = await db
    .from("email_deliveries")
    .select("id, recipient_email, notification_job_id, status")
    .eq("provider_message_id", messageId)
    .maybeSingle();
  if (!delivery) return NextResponse.json({ unknown: true });

  // Bounces and complaints are final; a late "delivered" never hides them.
  const final = delivery.status === "bounced" || delivery.status === "complained";
  await db
    .from("email_deliveries")
    .update({
      ...(final && status !== "complained" ? {} : { status }),
      provider_event_id: eventId,
      last_provider_event_at: at,
      raw_event: event,
      ...(status === "delivered" ? { delivered_at: at } : {}),
      ...(status === "bounced" ? { bounced_at: at } : {}),
    })
    .eq("id", delivery.id);

  // Someone who marks church email as spam gets no more update emails.
  if (status === "complained") {
    const { data: job } = await db
      .from("notification_jobs")
      .select("organization_id")
      .eq("id", delivery.notification_job_id)
      .maybeSingle();
    if (job) {
      await db
        .from("members")
        .update({ email_opt_in: false })
        .eq("organization_id", job.organization_id)
        .ilike("email", delivery.recipient_email.replace(/[\\%_]/g, "\\$&"));
    }
  }

  return NextResponse.json({ ok: true });
}
