import type { Metadata } from "next";
import Link from "next/link";
import { CalendarCheck, CalendarPlus, ChevronRight, Users } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/permissions";
import { firstParam } from "@/lib/format";
import { createSession } from "./actions";
import { Badge, Card, EmptyState, Field, Flash, PageHeader, SelectField, SubmitButton } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Attendance & Services" };

const categoryLabels: Record<string, string> = {
  service: "Sunday service",
  midweek: "Midweek",
  special: "Special programme",
};

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const profile = await requireAccess("/admin/attendance");
  const params = await searchParams;
  const db = await createClient();

  const { data: sessions } = await db
    .from("attendance_sessions")
    .select("id, title, category, session_date, attendance_records(count)")
    .eq("organization_id", profile.organizationId)
    .order("session_date", { ascending: false })
    .limit(30);

  const rows = sessions ?? [];
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" });
  const canManage = can.manageServices.includes(profile.role);

  return (
    <>
      <PageHeader title="Attendance & Services" description="Set up services, then check people in as they arrive." />
      <Flash error={firstParam(params.error)} notice={firstParam(params.notice)} />

      <div className="grid gap-6 xl:grid-cols-3">
        <Card
          title="Services"
          description={rows.length > 0 ? `The last ${rows.length} services, newest first.` : undefined}
          className="xl:col-span-2"
          flush
        >
          {rows.length === 0 ? (
            <EmptyState icon={CalendarCheck} title="No services yet" text="Create one to start checking people in." />
          ) : (
            <ul className="divide-y divide-border">
              {rows.map((s) => {
                const date = new Date(`${s.session_date}T12:00:00`);
                const count = s.attendance_records?.[0]?.count ?? 0;
                const upcoming = s.session_date > today;
                const isToday = s.session_date === today;
                return (
                  <li key={s.id}>
                    <Link href={`/admin/attendance/${s.id}`} className="group flex items-center gap-4 px-5 py-3.5 hover:bg-surface/60">
                      <div className="flex w-12 shrink-0 flex-col items-center rounded-lg border border-border bg-card py-1.5">
                        <span className="text-[11px] font-semibold uppercase text-orange">
                          {date.toLocaleDateString("en-GB", { month: "short" })}
                        </span>
                        <span className="text-lg font-bold leading-none text-foreground">{date.getDate()}</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-foreground group-hover:text-accent-ink">{s.title}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                          <span>{date.toLocaleDateString("en-GB", { weekday: "long", year: "numeric" })}</span>
                          <span aria-hidden>·</span>
                          <span>{categoryLabels[s.category] ?? s.category}</span>
                          {isToday && <Badge tone="success">Today</Badge>}
                          {upcoming && <Badge tone="accent">Upcoming</Badge>}
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-bold text-foreground">{count.toLocaleString("en-GB")}</p>
                        <p className="text-xs text-muted">present</p>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {canManage ? (
          <Card title="New service" description="It appears in the list, ready for check-in.">
            <form action={createSession} className="space-y-4">
              <Field label="Name" name="title" required placeholder="Sunday Worship Service" />
              <SelectField
                label="Type"
                name="category"
                defaultValue="service"
                options={[
                  { value: "service", label: "Sunday service" },
                  { value: "midweek", label: "Midweek service" },
                  { value: "special", label: "Special programme" },
                ]}
              />
              <Field label="Date" name="session_date" type="date" required defaultValue={today} />
              <SubmitButton>
                <CalendarPlus className="h-4 w-4" aria-hidden />
                Create service
              </SubmitButton>
            </form>
          </Card>
        ) : (
          <Card title="Checking people in">
            <p className="flex items-start gap-2 text-sm text-muted">
              <Users className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              Open a service to see who attended.
            </p>
          </Card>
        )}
      </div>
    </>
  );
}
