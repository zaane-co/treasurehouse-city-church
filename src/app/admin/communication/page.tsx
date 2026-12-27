import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, Church, Info, Megaphone, Pencil, Pin, PinOff, Send, UsersRound } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/permissions";
import { firstParam, formatDateTime } from "@/lib/format";
import { createAnnouncement, pinAnnouncement, unpinAnnouncement } from "./actions";
import { addDays, formatDay, lagosToday } from "@/lib/devotionals";
import { isPinned, MAX_PIN_DAYS, pinAudienceOf, pinAudiences, pinDay, type PinAudience } from "@/lib/pins";
import { Badge, Card, EmptyState, Field, Flash, PageHeader, SelectField, SubmitButton, TextAreaField, inputClass } from "@/components/admin/ui";

const audienceOptions = (Object.keys(pinAudiences) as PinAudience[]).map((value) => ({ value, label: pinAudiences[value].label }));

/** "Pin until" and "who sees it", shared by the new announcement form and each announcement's Pin form. */
function PinFields({ today, day, audience }: { today: string; day: string; audience: PinAudience }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block text-sm font-medium text-foreground">
        Pinned until
        <input type="date" name="pin_until" defaultValue={day} min={today} max={addDays(today, MAX_PIN_DAYS)} className={inputClass} />
      </label>
      <label className="block text-sm font-medium text-foreground">
        Who sees the pin
        <select name="pin_for" defaultValue={audience} className={inputClass}>
          {audienceOptions.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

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
      .select("id, title, body, audience_type, audience_reference_id, publish_at, pinned_until, pin_roles")
      .eq("organization_id", profile.organizationId)
      .order("publish_at", { ascending: false })
      .limit(30),
    db.from("groups").select("id, name").eq("organization_id", profile.organizationId).eq("is_active", true).order("name"),
  ]);

  const canManage = can.manageAnnouncements.includes(profile.role);
  const groupName = new Map((groups ?? []).map((g) => [g.id, g.name]));
  const now = new Date().getTime();
  const today = lagosToday();
  const weekAhead = addDays(today, 7);
  // Pinned ones first, so it's clear what is at the top of Home right now.
  const list = [...(announcements ?? [])].sort((a, b) => Number(isPinned(b.pinned_until)) - Number(isPinned(a.pinned_until)));
  const pinnedCount = list.filter((a) => isPinned(a.pinned_until)).length;
  const scheduledCount = list.filter((a) => new Date(a.publish_at).getTime() > now).length;

  return (
    <>
      <PageHeader title="Communication" description="Announcements for the whole church or one group." />
      <Flash error={firstParam(params.error)} notice={firstParam(params.notice)} />

      <div className="mb-6 flex items-start gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent-ink" aria-hidden />
        <p>
          Announcements show at the top of members&apos; Home for two weeks, or until each member presses &ldquo;Got it&rdquo;.
          A pinned one stays first until the end of its pin day, and only for the people you pin it for. They are not
          sent by email or SMS.
        </p>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card
          title="Announcements"
          description={
            list.length > 0
              ? `${list.length} recent${scheduledCount > 0 ? `, ${scheduledCount} scheduled` : ""}${pinnedCount > 0 ? `, ${pinnedCount} pinned to Home` : ""}.`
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
                const pinned = isPinned(a.pinned_until);
                const pinAudience = pinAudienceOf(a.pin_roles);
                return (
                  <li key={a.id} className="px-5 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h3 className="font-semibold text-foreground">{a.title}</h3>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {pinned && <Badge tone="accent">Pinned</Badge>}
                        <Badge tone={scheduled ? "warning" : "success"}>{scheduled ? "Scheduled" : "Published"}</Badge>
                        {canManage && (
                          <Link
                            href={`/admin/communication/${a.id}`}
                            aria-label={`Edit or delete “${a.title}”`}
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-muted hover:bg-surface hover:text-foreground"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit
                          </Link>
                        )}
                      </div>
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
                    {canManage &&
                      (pinned ? (
                        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-orange/5 px-3 py-2 text-xs text-accent-ink">
                          <span className="inline-flex items-center gap-1.5 font-semibold">
                            <Pin className="h-3.5 w-3.5" aria-hidden />
                            On Home until {formatDay(pinDay(a.pinned_until!), { weekday: "short", day: "numeric", month: "short" })} · {pinAudiences[pinAudience].label}
                          </span>
                          <form action={unpinAnnouncement} className="ml-auto">
                            <input type="hidden" name="id" value={a.id} />
                            <SubmitButton variant="ghost" size="sm">
                              <PinOff className="h-3.5 w-3.5" aria-hidden /> Unpin
                            </SubmitButton>
                          </form>
                          <details className="w-full">
                            <summary className="cursor-pointer font-medium hover:underline">Change the pin</summary>
                            <form action={pinAnnouncement} className="mt-3 space-y-3 text-foreground">
                              <input type="hidden" name="id" value={a.id} />
                              <PinFields today={today} day={pinDay(a.pinned_until!)} audience={pinAudience} />
                              <SubmitButton size="sm">Save pin</SubmitButton>
                            </form>
                          </details>
                        </div>
                      ) : (
                        <details className="mt-3 text-xs">
                          <summary className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-muted hover:text-foreground">
                            <Pin className="h-3.5 w-3.5" aria-hidden /> Pin to Home
                          </summary>
                          <form action={pinAnnouncement} className="mt-3 space-y-3">
                            <input type="hidden" name="id" value={a.id} />
                            <PinFields today={today} day={weekAhead} audience="everyone" />
                            <SubmitButton size="sm">
                              <Pin className="h-3.5 w-3.5" aria-hidden /> Pin to Home
                            </SubmitButton>
                          </form>
                        </details>
                      ))}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {canManage && (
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
              <details className="rounded-lg border border-border px-3 py-2.5">
                <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium text-foreground">
                  <Pin className="h-4 w-4 text-accent-ink" aria-hidden /> Pin to the top of Home
                </summary>
                <div className="mt-3 space-y-3">
                  <label className="flex items-start gap-2.5 text-sm text-foreground">
                    <input type="checkbox" name="pin" className="mt-0.5 h-4 w-4 rounded border-border accent-navy" />
                    <span>
                      Pin it
                      <span className="block text-xs text-muted">It stays first on members&apos; Home until the end of the day you choose.</span>
                    </span>
                  </label>
                  <PinFields today={today} day={weekAhead} audience="everyone" />
                </div>
              </details>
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
