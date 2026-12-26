import type { Metadata } from "next";
import Link from "next/link";
import type { ComponentType, ReactNode } from "react";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CalendarCheck,
  CalendarDays,
  Clock,
  Footprints,
  Lock,
  MapPin,
  Minus,
  Plus,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { can, canOpen, roleLabels } from "@/lib/permissions";
import { formatShortDate } from "@/lib/format";
import { formatTotals, totalsByCurrency } from "@/lib/currency";
import { preferredCurrency } from "@/lib/org";
import { stepUpStatus, verifyHref } from "@/lib/step-up";

export const metadata: Metadata = { title: "Overview" };

const TIME_ZONE = "Africa/Lagos";

/** Attendance bars: a deeper shade of the brand orange, checked for contrast on the white card. */
const BAR_COLOR = "#d9661f";

function greeting(now: Date) {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: TIME_ZONE }).format(now));
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export default async function AdminOverview() {
  const profile = await requireAccess("/admin");
  const db = await createClient();
  const org = profile.organizationId;
  const role = profile.role;

  const seesMembers = canOpen(role, "/admin/members");
  const seesGiving = canOpen(role, "/admin/finance");
  // Giving totals need a recent identity check (0.14); without one the database returns nothing.
  const givingVerified = seesGiving ? (await stepUpStatus()).verified : false;

  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const thirtyDaysAgoDate = new Date();
  thirtyDaysAgoDate.setDate(thirtyDaysAgoDate.getDate() - 30);
  const thirtyDaysAgo = thirtyDaysAgoDate.toISOString().slice(0, 10);

  const [active, newMembers, visitors, sessions, events, giving] = await Promise.all([
    seesMembers
      ? db.from("members").select("id", { count: "exact", head: true }).eq("organization_id", org).eq("membership_status", "active")
      : null,
    seesMembers
      ? db
          .from("members")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", org)
          .eq("membership_status", "active")
          .gte("join_date", thirtyDaysAgo)
      : null,
    seesMembers
      ? db.from("members").select("id", { count: "exact", head: true }).eq("organization_id", org).eq("membership_status", "visitor")
      : null,
    seesMembers
      ? db
          .from("attendance_sessions")
          .select("id, title, session_date, attendance_records(count)")
          .eq("organization_id", org)
          .lte("session_date", new Date().toISOString().slice(0, 10))
          .order("session_date", { ascending: false })
          .limit(6)
      : null,
    db
      .from("events")
      .select("id, title, starts_at, location")
      .eq("organization_id", org)
      .gte("starts_at", new Date().toISOString())
      .order("starts_at")
      .limit(4),
    seesGiving
      ? db.from("giving_records").select("amount, currency").eq("organization_id", org).gte("received_at", monthStart.toISOString())
      : null,
  ]);

  const recent = sessions?.data ?? [];
  const latest = recent[0];
  const previous = recent[1];
  const latestCount = latest?.attendance_records?.[0]?.count ?? 0;
  const previousCount = previous?.attendance_records?.[0]?.count ?? 0;
  const delta = latest && previous ? latestCount - previousCount : null;
  const given = seesGiving ? formatTotals(totalsByCurrency(giving?.data ?? [], await preferredCurrency(org))) : "";

  const now = new Date();
  const today = now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: TIME_ZONE });
  const firstName = profile.fullName.split(" ")[0];

  const actions = [
    can.manageMembers.includes(role) && { href: "/admin/members/new", label: "Add member" },
    can.manageServices.includes(role) && { href: "/admin/attendance", label: "Record a service" },
    can.manageEvents.includes(role) && { href: "/admin/events", label: "Add event" },
    can.recordGiving.includes(role) && { href: "/admin/finance", label: "Record giving" },
  ].filter((a): a is { href: string; label: string } => Boolean(a));

  const stats: ReactNode[] = [];
  if (active) stats.push(<Stat key="active" icon={Users} label="Active members" value={active.count ?? 0} />);
  if (newMembers) stats.push(<Stat key="new" icon={UserPlus} label="New in 30 days" value={newMembers.count ?? 0} />);
  if (visitors) stats.push(<Stat key="visitors" icon={Footprints} label="Visitors on record" value={visitors.count ?? 0} />);
  if (latest)
    stats.push(
      <Stat
        key="service"
        icon={CalendarCheck}
        label="Last service"
        value={latestCount}
        hint={delta === null ? latest.title : <Trend delta={delta} against={previous?.title ?? "previous"} />}
      />
    );
  if (seesGiving)
    stats.push(
      givingVerified ? (
        <Stat key="giving" icon={Wallet} label="Given this month" value={given} long />
      ) : (
        <LockedStat key="giving" icon={Wallet} label="Given this month" href={verifyHref("/admin")} />
      ),
    );

  const statCols =
    stats.length >= 5 ? "sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5" : stats.length === 4 ? "sm:grid-cols-2 xl:grid-cols-4" : "sm:grid-cols-2 lg:grid-cols-3";

  const upcoming = events.data ?? [];

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-2xl bg-navy px-6 py-7 text-white sm:px-8 sm:py-8">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-accent/20 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-28 right-40 h-56 w-56 rounded-full bg-orange/20 blur-3xl"
        />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="text-sm text-white/60">{today}</p>
            <h1 className="mt-1 text-2xl font-bold sm:text-3xl">
              {greeting(now)}, {firstName}
            </h1>
            <p className="mt-2 inline-flex items-center rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-semibold text-accent">
              {roleLabels[role]}
            </p>
          </div>
          {actions.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {actions.map((a, i) => (
                <Link
                  key={a.href + a.label}
                  href={a.href}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
                    i === 0
                      ? "bg-accent text-accent-foreground hover:bg-accent-dark"
                      : "bg-white/10 text-white hover:bg-white/20"
                  }`}
                >
                  <Plus className="h-4 w-4" aria-hidden />
                  {a.label}
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {stats.length > 0 && <div className={`grid gap-4 ${statCols}`}>{stats}</div>}

      <div className="grid gap-6 lg:grid-cols-5">
        {seesMembers && (
          <Panel title="Recent attendance" href="/admin/attendance" className="lg:col-span-3">
            {recent.length === 0 ? (
              <Empty icon={CalendarCheck} text="No services recorded yet." />
            ) : (
              <AttendanceChart
                sessions={[...recent].reverse().map((s) => ({
                  id: s.id,
                  title: s.title,
                  date: s.session_date,
                  count: s.attendance_records?.[0]?.count ?? 0,
                }))}
              />
            )}
          </Panel>
        )}

        <Panel
          title="Upcoming events"
          href={canOpen(role, "/admin/events") ? "/admin/events" : undefined}
          className={seesMembers ? "lg:col-span-2" : "lg:col-span-5"}
        >
          {upcoming.length === 0 ? (
            <Empty icon={CalendarDays} text="Nothing scheduled." />
          ) : (
            <ul className="space-y-1">
              {upcoming.map((e) => {
                const start = new Date(e.starts_at);
                return (
                  <li key={e.id} className="flex items-start gap-4 rounded-lg p-2 -mx-2 hover:bg-surface">
                    <div className="flex w-12 shrink-0 flex-col items-center rounded-lg border border-border bg-card py-1.5">
                      <span className="text-[11px] font-semibold uppercase text-orange">
                        {start.toLocaleDateString("en-GB", { month: "short", timeZone: TIME_ZONE })}
                      </span>
                      <span className="text-lg font-bold leading-none text-foreground">
                        {start.toLocaleDateString("en-GB", { day: "numeric", timeZone: TIME_ZONE })}
                      </span>
                    </div>
                    <div className="min-w-0 pt-0.5">
                      <p className="truncate font-semibold text-foreground">{e.title}</p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" aria-hidden />
                          {start.toLocaleString("en-GB", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: TIME_ZONE })}
                        </span>
                        {e.location && (
                          <span className="inline-flex min-w-0 items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
                            <span className="truncate">{e.location}</span>
                          </span>
                        )}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}

type Icon = ComponentType<{ className?: string }>;

function Stat({
  icon: Icon,
  label,
  value,
  hint,
  long = false,
}: {
  icon: Icon;
  label: string;
  value: string | number;
  hint?: ReactNode;
  /** Money totals can run long ("₦120,000.00 + $50.00"), so they get a smaller size. */
  long?: boolean;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-muted">{label}</p>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent/50 text-accent-ink">
          <Icon className="h-[18px] w-[18px]" />
        </span>
      </div>
      <p className={`mt-3 break-words font-bold tracking-tight text-foreground ${long ? "text-2xl" : "text-3xl"}`}>
        {typeof value === "number" ? value.toLocaleString("en-GB") : value}
      </p>
      {hint && <div className="mt-1.5 text-xs text-muted">{hint}</div>}
    </div>
  );
}

/** A stat that needs the identity check first: says so, with the way to do it. */
function LockedStat({ icon: Icon, label, href }: { icon: Icon; label: string; href: string }) {
  return (
    <div className="rounded-xl border border-dashed border-border bg-card p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-muted">{label}</p>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface text-muted">
          <Icon className="h-[18px] w-[18px]" />
        </span>
      </div>
      <Link href={href} className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-accent-ink hover:text-foreground">
        <Lock className="h-4 w-4" aria-hidden />
        Verify to see giving
      </Link>
      <p className="mt-1.5 text-xs text-muted">A quick check keeps church money private.</p>
    </div>
  );
}

/** Up, down or level against the service before, with an icon so it never relies on colour alone. */
function Trend({ delta, against }: { delta: number; against: string }) {
  const tone =
    delta > 0 ? "bg-success/10 text-success" : delta < 0 ? "bg-danger/10 text-danger" : "bg-surface text-muted";
  const TrendIcon = delta > 0 ? ArrowUpRight : delta < 0 ? ArrowDownRight : Minus;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <span className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold ${tone}`}>
        <TrendIcon className="h-3.5 w-3.5" aria-hidden />
        {delta > 0 ? "+" : ""}
        {delta}
      </span>
      <span className="truncate">vs {against}</span>
    </span>
  );
}

function Panel({
  title,
  href,
  className = "",
  children,
}: {
  title: string;
  href?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`flex flex-col rounded-xl border border-border bg-card ${className}`}>
      <div className="flex items-center justify-between px-5 pt-5">
        <h2 className="font-semibold text-foreground">{title}</h2>
        {href && (
          <Link
            href={href}
            className="inline-flex items-center gap-1 text-xs font-semibold text-accent-ink hover:text-foreground"
          >
            View all
            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        )}
      </div>
      <div className="flex-1 p-5">{children}</div>
    </section>
  );
}

function Empty({ icon: Icon, text }: { icon: Icon; text: string }) {
  return (
    <div className="flex h-full min-h-40 flex-col items-center justify-center gap-2 text-center">
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface text-muted">
        <Icon className="h-5 w-5" />
      </span>
      <p className="text-sm text-muted">{text}</p>
    </div>
  );
}

/**
 * One series, oldest to newest. Bars rise from a shared baseline with rounded tops and gaps
 * between them. Only the latest bar is labelled; hovering or focusing any bar shows its service,
 * date and count. A hidden table gives screen readers the same figures.
 */
function AttendanceChart({ sessions }: { sessions: { id: string; title: string; date: string; count: number }[] }) {
  const max = Math.max(1, ...sessions.map((s) => s.count));
  const lastIndex = sessions.length - 1;

  return (
    <figure>
      <div className="flex h-52 items-end gap-2 border-b border-border pt-6 sm:gap-3" aria-hidden>
        {sessions.map((s, i) => {
          const pct = (s.count / max) * 100;
          return (
            <div key={s.id} className="group relative flex h-full flex-1 flex-col items-center justify-end">
              <div
                className="relative w-full max-w-14 rounded-t transition-opacity group-hover:opacity-80"
                style={{ height: `${Math.max(pct, s.count > 0 ? 2 : 0)}%`, backgroundColor: BAR_COLOR }}
              >
                {i === lastIndex && (
                  <span className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 text-xs font-semibold text-foreground">
                    {s.count.toLocaleString("en-GB")}
                  </span>
                )}
              </div>
              <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden w-max max-w-48 -translate-x-1/2 rounded-lg bg-navy px-3 py-2 text-xs text-white shadow-lg group-hover:block">
                <p className="font-semibold">{s.title}</p>
                <p className="text-white/70">{formatShortDate(s.date)}</p>
                <p className="mt-1 font-semibold">{s.count.toLocaleString("en-GB")} attended</p>
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex gap-2 sm:gap-3" aria-hidden>
        {sessions.map((s) => (
          <span key={s.id} className="flex-1 truncate text-center text-[11px] text-muted">
            {new Date(s.date).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
          </span>
        ))}
      </div>
      <figcaption className="sr-only">Attendance at the last {sessions.length} services</figcaption>
      <table className="sr-only">
        <thead>
          <tr>
            <th>Service</th>
            <th>Date</th>
            <th>Attended</th>
          </tr>
        </thead>
        <tbody>
          {sessions.map((s) => (
            <tr key={s.id}>
              <td>{s.title}</td>
              <td>{formatShortDate(s.date)}</td>
              <td>{s.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
