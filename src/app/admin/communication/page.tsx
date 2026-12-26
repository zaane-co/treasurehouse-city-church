import type { Metadata } from "next";
import { CalendarClock, Church, Info, Megaphone, Send, UsersRound } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/permissions";
import { firstParam, formatDateTime } from "@/lib/format";
import { createAnnouncement } from "./actions";
import { Badge, Card, EmptyState, Field, Flash, PageHeader, SelectField, SubmitButton, TextAreaField } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Communication" };

export default async function CommunicationPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const profile = await requireAccess("/admin/communication");
  const params = await searchParams;
  const db = await createClient();

  const [{ data: announcements }, { data: groups }] = await Promise.all([
    db
      .from("announcements")
      .select("id, title, body, audience_type, audience_reference_id, publish_at")
      .eq("organization_id", profile.organizationId)
      .order("publish_at", { ascending: false })
      .limit(30),
    db.from("groups").select("id, name").eq("organization_id", profile.organizationId).eq("is_active", true).order("name"),
  ]);

  const groupName = new Map((groups ?? []).map((g) => [g.id, g.name]));
  const now = new Date().getTime();
  const list = announcements ?? [];
  const scheduledCount = list.filter((a) => new Date(a.publish_at).getTime() > now).length;

  return (
    <>
      <PageHeader title="Communication" description="Announcements for the whole church or one group." />
      <Flash error={firstParam(params.error)} notice={firstParam(params.notice)} />

      <div className="mb-6 flex items-start gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent-ink" aria-hidden />
        <p>Email and SMS delivery are not connected yet. Announcements are saved here and will show in the member app.</p>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card
          title="Announcements"
          description={
            list.length > 0
              ? `${list.length} recent${scheduledCount > 0 ? `, ${scheduledCount} scheduled` : ""}.`
              : undefined
          }
          className="xl:col-span-2"
          flush
        >
          {list.length === 0 ? (
            <EmptyState icon={Megaphone} title="No announcements yet" text="Your first one will appear here." />
          ) : (
            <ul className="divide-y divide-border">
              {list.map((a) => {
                const scheduled = new Date(a.publish_at).getTime() > now;
                const isGroup = a.audience_type === "group" && a.audience_reference_id;
                const audience = isGroup ? (groupName.get(a.audience_reference_id!) ?? "Group") : "Whole church";
                const AudienceIcon = isGroup ? UsersRound : Church;
                return (
                  <li key={a.id} className="px-5 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h3 className="font-semibold text-foreground">{a.title}</h3>
                      <Badge tone={scheduled ? "warning" : "success"}>{scheduled ? "Scheduled" : "Published"}</Badge>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                      <span className="inline-flex items-center gap-1">
                        <AudienceIcon className="h-3.5 w-3.5" aria-hidden />
                        {audience}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <CalendarClock className="h-3.5 w-3.5" aria-hidden />
                        {scheduled ? "Goes out " : ""}
                        {formatDateTime(a.publish_at)}
                      </span>
                    </div>
                    <p className="mt-2.5 line-clamp-4 whitespace-pre-line text-sm leading-relaxed text-foreground/90">{a.body}</p>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {can.manageAnnouncements.includes(profile.role) && (
          <Card title="New announcement" className="xl:sticky xl:top-20 xl:self-start">
            <form action={createAnnouncement} className="space-y-4">
              <Field label="Title" name="title" required placeholder="Thanksgiving service this Sunday" />
              <TextAreaField label="Message" name="body" rows={6} required />
              <SelectField
                label="Audience"
                name="group_id"
                placeholder="Whole church"
                options={(groups ?? []).map((g) => ({ value: g.id, label: g.name }))}
              />
              <Field label="Publish at" name="publish_at" type="datetime-local" hint="Leave empty to publish now." />
              <label className="flex items-start gap-2.5 text-sm text-foreground">
                <input type="checkbox" name="notify" defaultChecked className="mt-0.5 h-4 w-4 rounded border-border accent-navy" />
                <span>
                  Also notify members
                  <span className="block text-xs text-muted">
                    A phone notification, and a copy in their app inbox, at the publish time. Members who turned off
                    announcements won&apos;t get it.
                  </span>
                </span>
              </label>
              <SubmitButton>
                <Send className="h-4 w-4" aria-hidden />
                Save announcement
              </SubmitButton>
            </form>
          </Card>
        )}
      </div>
    </>
  );
}
