import type { Metadata } from "next";
import { CalendarDays, CalendarPlus, Clock, MapPin, Users } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/permissions";
import { firstParam } from "@/lib/format";
import { createEvent } from "./actions";
import { Badge, Card, EmptyState, Field, Flash, PageHeader, SubmitButton, TextAreaField } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Events" };

const TZ = "Africa/Lagos";

type EventRow = {
  id: string;
  title: string;
  starts_at: string;
  location: string | null;
  capacity: number | null;
  rsvp_enabled: boolean;
  event_rsvps: { count: number }[] | null;
};

export default async function EventsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const profile = await requireAccess("/admin/events");
  const params = await searchParams;
  const db = await createClient();

  const { data: events } = await db
    .from("events")
    .select("id, title, starts_at, location, capacity, rsvp_enabled, event_rsvps(count)")
    .eq("organization_id", profile.organizationId)
    .order("starts_at", { ascending: false })
    .limit(50);

  const now = new Date().getTime();
  const all = (events ?? []) as EventRow[];
  const upcoming = all.filter((e) => new Date(e.starts_at).getTime() >= now).reverse();
  const past = all.filter((e) => new Date(e.starts_at).getTime() < now);
  const canManage = can.manageEvents.includes(profile.role);

  return (
    <>
      <PageHeader title="Events" description="Programmes and gatherings, with RSVPs." />
      <Flash error={firstParam(params.error)} notice={firstParam(params.notice)} />

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card
            title="Upcoming"
            description={upcoming.length > 0 ? `${upcoming.length} coming up, soonest first.` : undefined}
            flush
          >
            {upcoming.length === 0 ? (
              <EmptyState
                icon={CalendarDays}
                title="Nothing scheduled"
                text={canManage ? "Create an event to get it on the calendar." : "No upcoming events."}
              />
            ) : (
              <EventList events={upcoming} />
            )}
          </Card>

          {past.length > 0 && (
            <Card title="Past" description="Most recent first." flush>
              <EventList events={past} past />
            </Card>
          )}
        </div>

        {canManage && (
          <Card title="New event" description="Times are Lagos time.">
            <form action={createEvent} className="space-y-4">
              <Field label="Title" name="title" required placeholder="Youth Conference" />
              <Field label="Starts" name="starts_at" type="datetime-local" required />
              <Field label="Location" name="location" placeholder="Main auditorium" />
              <Field label="Capacity" name="capacity" type="number" hint="Leave empty for no limit." />
              <TextAreaField label="Description" name="description" rows={3} />
              <label className="flex items-start gap-3 rounded-lg border border-border bg-surface/60 p-3 text-sm">
                <input type="checkbox" name="rsvp_enabled" defaultChecked className="mt-0.5 h-4 w-4 accent-navy" />
                <span>
                  <span className="block font-medium text-foreground">Allow RSVPs</span>
                  <span className="block text-xs text-muted">People can say they are coming.</span>
                </span>
              </label>
              <SubmitButton>
                <CalendarPlus className="h-4 w-4" aria-hidden />
                Create event
              </SubmitButton>
            </form>
          </Card>
        )}
      </div>
    </>
  );
}

function EventList({ events, past }: { events: EventRow[]; past?: boolean }) {
  return (
    <ul className="divide-y divide-border">
      {events.map((e) => {
        const start = new Date(e.starts_at);
        const rsvps = e.event_rsvps?.[0]?.count ?? 0;
        const pct = e.capacity ? Math.min(100, Math.round((rsvps / e.capacity) * 100)) : null;
        const full = e.capacity != null && rsvps >= e.capacity;
        return (
          <li key={e.id} className={`flex gap-4 px-5 py-4 ${past ? "opacity-75" : ""}`}>
            <div
              className={`flex w-14 shrink-0 flex-col items-center justify-center rounded-lg py-2 ${
                past ? "border border-border bg-surface" : "bg-navy text-white"
              }`}
            >
              <span className={`text-[11px] font-semibold uppercase ${past ? "text-muted" : "text-accent"}`}>
                {start.toLocaleDateString("en-GB", { month: "short", timeZone: TZ })}
              </span>
              <span className={`text-xl font-bold leading-none ${past ? "text-foreground" : "text-white"}`}>
                {start.toLocaleDateString("en-GB", { day: "numeric", timeZone: TZ })}
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold text-foreground">{e.title}</p>
                {full && <Badge tone="warning">Full</Badge>}
              </div>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" aria-hidden />
                  {start.toLocaleString("en-GB", {
                    weekday: "short",
                    year: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                    timeZone: TZ,
                  })}
                </span>
                {e.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" aria-hidden />
                    {e.location}
                  </span>
                )}
              </div>
            </div>

            <div className="w-28 shrink-0 text-right">
              {e.rsvp_enabled ? (
                <>
                  <p className="inline-flex items-center gap-1 text-sm font-semibold text-foreground">
                    <Users className="h-3.5 w-3.5 text-muted" aria-hidden />
                    {rsvps.toLocaleString("en-GB")}
                    {e.capacity ? <span className="font-normal text-muted"> / {e.capacity.toLocaleString("en-GB")}</span> : null}
                  </p>
                  <p className="text-xs text-muted">{rsvps === 1 ? "RSVP" : "RSVPs"}</p>
                  {pct != null && (
                    <div
                      className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface"
                      role="img"
                      aria-label={`${pct}% of capacity`}
                    >
                      <div className={`h-full rounded-full ${full ? "bg-warning" : "bg-orange"}`} style={{ width: `${pct}%` }} />
                    </div>
                  )}
                </>
              ) : (
                <p className="text-xs text-muted">RSVPs off</p>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
