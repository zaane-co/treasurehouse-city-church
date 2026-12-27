import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { BellRing, Save, Trash2 } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/permissions";
import { firstParam, formatDateTime } from "@/lib/format";
import { isoToLagosLocal } from "@/lib/lagos-time";
import { deleteAnnouncement, updateAnnouncement } from "../actions";
import { Card, ConfirmButton, Field, Flash, PageHeader, SubmitButton, TextAreaField } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Announcement" };

export default async function AnnouncementPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const profile = await requireAccess("/admin/communication");
  const { id } = await params;
  const sp = await searchParams;
  if (!can.manageAnnouncements.includes(profile.role)) redirect("/admin/communication");
  const db = await createClient();

  const [{ data: a }, { data: broadcasts }] = await Promise.all([
    db
      .from("announcements")
      .select("id, title, body, audience_type, audience_reference_id, publish_at")
      .eq("id", id)
      .eq("organization_id", profile.organizationId)
      .maybeSingle(),
    db.from("broadcasts").select("id, status, send_at, recipients").eq("announcement_id", id).order("created_at", { ascending: false }),
  ]);
  if (!a) notFound();

  const { data: group } =
    a.audience_type === "group" && a.audience_reference_id
      ? await db.from("groups").select("name").eq("id", a.audience_reference_id).maybeSingle()
      : { data: null };
  const scheduled = (broadcasts ?? []).find((b) => b.status === "scheduled");
  const sent = (broadcasts ?? []).find((b) => b.status === "sent" || b.status === "sending");

  return (
    <>
      <PageHeader
        back={{ href: "/admin/communication", label: "Communication" }}
        title="Edit announcement"
        description={`For ${group ? group.name : a.audience_type === "group" ? "a group" : "the whole church"}. The audience cannot be changed; delete it and write a new one instead.`}
      />
      <Flash error={firstParam(sp.error)} notice={firstParam(sp.notice)} />

      <div className="grid max-w-5xl gap-6 lg:grid-cols-3">
        <Card title="Announcement" className="lg:col-span-2">
          <form action={updateAnnouncement} className="space-y-4">
            <input type="hidden" name="id" value={a.id} />
            <Field label="Title" name="title" required defaultValue={a.title} />
            <TextAreaField label="Message" name="body" rows={8} required defaultValue={a.body} />
            <Field label="Publish at" name="publish_at" type="datetime-local" required hint="Lagos time" defaultValue={isoToLagosLocal(a.publish_at)} />
            <SubmitButton>
              <Save className="h-4 w-4" aria-hidden />
              Save changes
            </SubmitButton>
          </form>
        </Card>

        <div className="space-y-6">
          {(scheduled || sent) && (
            <Card title="Notification">
              <p className="flex items-start gap-2 text-sm text-muted">
                <BellRing className="mt-0.5 h-4 w-4 shrink-0 text-accent-ink" aria-hidden />
                {scheduled
                  ? `Goes out ${formatDateTime(scheduled.send_at)}. Saving a new title, message or time sends the new version instead.`
                  : `Sent${sent?.recipients != null ? ` to ${sent.recipients.toLocaleString("en-GB")} people` : ""}. Changes here do not send it again.`}
              </p>
            </Card>
          )}

          <Card
            title="Delete this announcement"
            description={
              scheduled
                ? "Its notification is cancelled too."
                : sent
                  ? "It leaves Home. Notifications already sent stay in members' inboxes."
                  : "It leaves members' Home."
            }
          >
            <form action={deleteAnnouncement}>
              <input type="hidden" name="id" value={a.id} />
              <ConfirmButton question={`Delete “${a.title}”? This cannot be undone.`}>
                <Trash2 className="h-4 w-4" aria-hidden />
                Delete announcement
              </ConfirmButton>
            </form>
          </Card>
        </div>
      </div>
    </>
  );
}
