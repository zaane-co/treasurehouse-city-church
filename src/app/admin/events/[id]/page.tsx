import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Save, Trash2, Users } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/permissions";
import { firstParam } from "@/lib/format";
import { isoToLagosLocal } from "@/lib/lagos-time";
import { deleteEvent, updateEvent } from "../actions";
import { EventFields } from "../EventFields";
import { Badge, Card, ConfirmButton, EmptyState, Flash, PageHeader, SubmitButton } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Event" };

const TZ = "Africa/Lagos";

const statusLabel: Record<string, string> = {
  going: "Going",
  pending: "Not sure",
  waitlist: "Waiting list",
  not_going: "Not going",
};

type Rsvp = {
  id: string;
  status: string;
  guest_count: number;
  members: { first_name: string; last_name: string } | null;
};

export default async function EventPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const profile = await requireAccess("/admin/events");
  const { id } = await params;
  const sp = await searchParams;
  const db = await createClient();

  const { data: event } = await db
    .from("events")
    .select("id, title, description, starts_at, ends_at, location, capacity, rsvp_enabled")
    .eq("id", id)
    .eq("organization_id", profile.organizationId)
    .maybeSingle();
  if (!event) notFound();

  const { data: rsvpRows } = await db
    .from("event_rsvps")
    .select("id, status, guest_count, members(first_name, last_name)")
    .eq("event_id", id)
    .order("created_at", { ascending: true })
    .limit(500);
  const rsvps = (rsvpRows ?? []) as unknown as Rsvp[];
  const going = rsvps.filter((r) => r.status === "going");
  const goingCount = going.reduce((n, r) => n + 1 + (r.guest_count ?? 0), 0);
  const canManage = can.manageEvents.includes(profile.role);

  const when = new Date(event.starts_at).toLocaleString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: TZ,
  });

  return (
    <>
      <PageHeader
        back={{ href: "/admin/events", label: "Events" }}
        title={event.title}
        description={event.location ? `${when} · ${event.location}` : when}
      />
      <Flash error={firstParam(sp.error)} notice={firstParam(sp.notice)} />

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card
            title="RSVPs"
            description={
              event.rsvp_enabled
                ? `${goingCount.toLocaleString("en-GB")} going, counting guests${event.capacity ? `, of ${event.capacity.toLocaleString("en-GB")} places` : ""}.`
                : "RSVPs are off for this event."
            }
            flush
          >
            {rsvps.length === 0 ? (
              <EmptyState icon={Users} text="No one has replied yet." />
            ) : (
              <ul className="divide-y divide-border">
                {rsvps.map((r) => (
                  <li key={r.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                    <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                      {r.members ? `${r.members.first_name} ${r.members.last_name}` : "Member"}
                      {r.guest_count > 0 && <span className="font-normal text-muted"> +{r.guest_count}</span>}
                    </span>
                    <Badge tone={r.status === "going" ? "success" : r.status === "waitlist" ? "warning" : "neutral"}>
                      {statusLabel[r.status] ?? r.status}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        {canManage && (
          <div className="space-y-6">
            <Card title="Event details" description="Times are Lagos time.">
              <form action={updateEvent} className="space-y-4">
                <input type="hidden" name="id" value={event.id} />
                <EventFields
                  values={{
                    title: event.title,
                    startsAt: isoToLagosLocal(event.starts_at),
                    endsAt: isoToLagosLocal(event.ends_at),
                    location: event.location ?? "",
                    capacity: event.capacity,
                    description: event.description ?? "",
                    rsvpEnabled: event.rsvp_enabled,
                  }}
                />
                <SubmitButton variant="secondary">
                  <Save className="h-4 w-4" aria-hidden />
                  Save changes
                </SubmitButton>
              </form>
            </Card>

            <Card
              title="Delete this event"
              description={rsvps.length > 0 ? `Its ${rsvps.length.toLocaleString("en-GB")} RSVP${rsvps.length === 1 ? "" : "s"} are deleted with it.` : undefined}
            >
              <form action={deleteEvent}>
                <input type="hidden" name="id" value={event.id} />
                <ConfirmButton question={`Delete “${event.title}”${rsvps.length > 0 ? ` and its ${rsvps.length} RSVPs` : ""}? This cannot be undone.`}>
                  <Trash2 className="h-4 w-4" aria-hidden />
                  Delete event
                </ConfirmButton>
              </form>
            </Card>
          </div>
        )}
      </div>
    </>
  );
}
