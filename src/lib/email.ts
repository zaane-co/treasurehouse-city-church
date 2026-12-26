// Server only. The one way the app sends email (roadmap task 0.18): a template from
// message_templates, sent through Resend, logged as a notification_jobs row with its
// email_deliveries row. It uses the service-role key, which D3 keeps for email sending.
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

export type TemplateCategory = "security" | "transactional" | "updates";

export type Template = {
  key: string;
  category: TemplateCategory;
  subject: string;
  html: string;
  body_text: string;
};

export type SendResult =
  | { status: "sent"; jobId: string; providerId: string }
  | { status: "skipped"; jobId: string | null; reason: "opted-out" }
  | { status: "failed"; jobId: string | null; reason: string };

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Fills {{name}} placeholders. In HTML the values are escaped; unknown names become empty. */
export function fill(text: string, vars: Record<string, string | number | null | undefined>, html: boolean) {
  return text.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_, name: string) => {
    const value = vars[name];
    if (value === null || value === undefined) return "";
    return html ? escapeHtml(String(value)) : String(value);
  });
}

/** Wraps a template's HTML in the church's email frame. */
export function frame(inner: string) {
  return `<div style="margin:0;padding:32px 16px;background:#f4f6f9;font-family:Arial,Helvetica,sans-serif;color:#16233c;">
<div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #e3e7ee;border-radius:16px;padding:32px;font-size:15px;line-height:1.6;">
<p style="margin:0 0 24px;font-size:13px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:#8a6414;">Treasurehouse City Church</p>
${inner}
</div></div>`;
}

export const emailConfigured = () => Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM_EMAIL);

/**
 * Sends one templated email.
 * - `security` templates always go and their text is never stored (codes).
 * - `updates` templates skip members who turned email off (members.email_opt_in = false).
 * Without Resend set up, nothing is sent; in development the text is printed to the server log
 * instead, so sign-in codes can still be used locally.
 */
export async function sendEmail(options: {
  organizationId: string;
  to: string;
  template: string;
  vars?: Record<string, string | number | null | undefined>;
  memberId?: string | null;
  idempotencyKey?: string;
}): Promise<SendResult> {
  const db = createAdminClient();
  const to = options.to.trim().toLowerCase();
  const vars = options.vars ?? {};

  const { data: templates } = await db
    .from("message_templates")
    .select("key, category, subject, html, body_text, organization_id")
    .eq("key", options.template)
    .or(`organization_id.is.null,organization_id.eq.${options.organizationId}`);
  // The church's own version wins over the default.
  const template = (templates ?? []).sort((a, b) => (a.organization_id ? -1 : 0) - (b.organization_id ? -1 : 0))[0] as
    | Template
    | undefined;
  if (!template) return { status: "failed", jobId: null, reason: `no template ${options.template}` };

  const subject = fill(template.subject, vars, false);
  const text = fill(template.body_text, vars, false);
  const html = frame(fill(template.html, vars, true));

  let memberId = options.memberId ?? null;
  let optedOut = false;
  if (template.category === "updates") {
    const query = db.from("members").select("id, email_opt_in").eq("organization_id", options.organizationId);
    const { data: members } = memberId ? await query.eq("id", memberId) : await query.ilike("email", to.replace(/[\\%_]/g, "\\$&"));
    optedOut = (members ?? []).some((m) => m.email_opt_in === false);
    memberId = memberId ?? members?.[0]?.id ?? null;
  }

  const { data: job, error: jobError } = await db
    .from("notification_jobs")
    .insert({
      organization_id: options.organizationId,
      channel: "email",
      recipient_member_id: memberId,
      recipient_email: to,
      title: subject,
      body: template.category === "security" ? "(not stored)" : text,
      payload: { template: template.key, category: template.category },
      scheduled_for: new Date().toISOString(),
      status: optedOut ? "cancelled" : "processing",
      idempotency_key: options.idempotencyKey ?? `email:${randomUUID()}`,
      error_message: optedOut ? "member turned email off" : null,
    })
    .select("id")
    .single();
  if (jobError || !job) return { status: "failed", jobId: null, reason: jobError?.message ?? "could not log the email" };
  if (optedOut) return { status: "skipped", jobId: job.id, reason: "opted-out" };

  const finish = async (fields: Record<string, unknown>) => {
    await db.from("notification_jobs").update(fields).eq("id", job.id);
  };

  if (!emailConfigured()) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`[email not sent: Resend is not set up] to ${to}: ${subject}\n${text}`);
    }
    await finish({ status: "failed", failed_at: new Date().toISOString(), error_message: "Resend is not set up" });
    return { status: "failed", jobId: job.id, reason: "Resend is not set up" };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        "Idempotency-Key": options.idempotencyKey ?? job.id,
      },
      body: JSON.stringify({
        from: process.env.RESEND_FROM_EMAIL,
        to: [to],
        subject,
        html,
        text,
        ...(process.env.RESEND_REPLY_TO_EMAIL ? { reply_to: process.env.RESEND_REPLY_TO_EMAIL } : {}),
      }),
      signal: AbortSignal.timeout(10000),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok || !body.id) throw new Error(body.message ?? `Resend answered ${res.status}`);

    const now = new Date().toISOString();
    await finish({ status: "sent", sent_at: now, attempts: 1 });
    await db.from("email_deliveries").insert({
      notification_job_id: job.id,
      provider_message_id: body.id,
      status: "sent",
      recipient_email: to,
      last_provider_event_at: now,
    });
    return { status: "sent", jobId: job.id, providerId: body.id };
  } catch (e) {
    const reason = e instanceof Error ? e.message : String(e);
    await finish({ status: "failed", failed_at: new Date().toISOString(), attempts: 1, error_message: reason.slice(0, 500) });
    return { status: "failed", jobId: job.id, reason };
  }
}
