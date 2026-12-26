import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, CalendarCheck2, CalendarX2, ChevronLeft, ChevronRight, ClipboardCheck, LibraryBig, PenLine, Plus } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/permissions";
import { firstParam } from "@/lib/format";
import {
  addDays,
  calendarDays,
  devotionalState,
  devotionalStateLabels,
  formatDay,
  lagosToday,
  monthOf,
  readiness,
  READY_TARGET_DAYS,
  shiftMonth,
  type DevotionalState,
  type DevotionalStatus,
} from "@/lib/devotionals";
import { buttonClass, Card, Flash, LinkButton, PageHeader, StatCard } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Devotionals" };

const HREF = "/admin/devotionals";
/** How far ahead to look for the first empty day. */
const LOOK_AHEAD_DAYS = 90;

type Row = { id: string; devotional_date: string; topic: string; status: DevotionalStatus; from_library: boolean };
type Waiting = { id: string; devotional_date: string | null; topic: string };

const dot: Record<DevotionalState, string> = {
  draft: "bg-muted",
  review: "bg-warning",
  scheduled: "bg-navy",
  published: "bg-success",
  ready: "bg-success",
};

export default async function DevotionalsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const profile = await requireAccess(HREF);
  const params = await searchParams;
  const db = await createClient();

  const today = lagosToday();
  const month = monthOf(firstParam(params.month), today);
  const days = calendarDays(month);
  const canApprove = can.approveDevotionals.includes(profile.role);

  const [shown, ahead, waiting, library] = await Promise.all([
    db
      .from("devotionals")
      .select("id, devotional_date, topic, status, from_library")
      .eq("organization_id", profile.organizationId)
      .gte("devotional_date", days[0])
      .lte("devotional_date", days[days.length - 1]),
    db
      .from("devotionals")
      .select("devotional_date")
      .eq("organization_id", profile.organizationId)
      .eq("status", "approved")
      .gte("devotional_date", today)
      .lte("devotional_date", addDays(today, LOOK_AHEAD_DAYS)),
    db
      .from("devotionals")
      .select("id, devotional_date, topic")
      .eq("organization_id", profile.organizationId)
      .eq("status", "review")
      .order("devotional_date")
      .limit(100),
    db
      .from("devotionals")
      .select("id")
      .eq("organization_id", profile.organizationId)
      .is("devotional_date", null)
      .eq("status", "approved")
      .limit(1),
  ]);

  const header = (
    <PageHeader
      title="Devotionals"
      description="One for each day. Members read it from midnight on its date, once a pastor approves it."
      action={
        <>
          <LinkButton href={`${HREF}/library`} variant="secondary">
            <LibraryBig className="h-4 w-4" aria-hidden />
            Library
          </LinkButton>
          <LinkButton href={`${HREF}/new`}>
            <Plus className="h-4 w-4" aria-hidden />
            Write a devotional
          </LinkButton>
        </>
      }
    />
  );

  // An error must not look like an empty calendar.
  if (shown.error || ahead.error || waiting.error || library.error) {
    return (
      <>
        {header}
        <Flash error="The devotionals could not be loaded. Reload the page to try again." />
      </>
    );
  }

  // A day can hold a library copy and an unapproved devotional of its own: show the one being
  // written, and say that the library is covering for it.
  const written = new Map<string, Row>();
  const copies = new Map<string, Row>();
  for (const d of shown.data as Row[]) (d.from_library ? copies : written).set(d.devotional_date, d);
  const dayProps = (day: string) => ({
    day,
    today,
    devotional: written.get(day) ?? copies.get(day),
    covered: written.has(day) && copies.get(day)?.status === "approved",
  });
  const inReview = waiting.data as Waiting[];
  const hasLibrary = library.data.length > 0;
  const { readyDays, firstGap } = readiness(today, (ahead.data as Row[]).map((d) => d.devotional_date));
  const monthLabel = formatDay(`${month}-01`, { month: "long", year: "numeric" });

  return (
    <>
      {header}
      <Flash error={firstParam(params.error)} notice={firstParam(params.notice)} />

      {readyDays < READY_TARGET_DAYS && (
        <p className="mb-6 flex items-start gap-3 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-foreground">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
          <span>
            {readyDays === 0
              ? "There is no approved devotional for today. "
              : `Approved devotionals run out after ${formatDay(addDays(firstGap, -1), { weekday: "long", day: "numeric", month: "long" })}. `}
            Aim to keep at least {READY_TARGET_DAYS} days ready.{" "}
            {hasLibrary
              ? "The library covers empty days for as long as it has unused devotionals."
              : "The library is empty, so members would see nothing new on an empty day."}
          </span>
        </p>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Days ready in a row"
          value={readyDays > LOOK_AHEAD_DAYS ? `${LOOK_AHEAD_DAYS}+` : readyDays}
          hint="Approved, counting from today"
          icon={CalendarCheck2}
        />
        <StatCard
          label="Next day to fill"
          value={formatDay(firstGap, { day: "numeric", month: "short" })}
          hint={formatDay(firstGap, { weekday: "long" })}
          icon={CalendarX2}
        />
        <StatCard
          label="In review"
          value={inReview.length}
          hint={canApprove ? "Waiting for you or another pastor" : "Waiting for a pastor"}
          icon={ClipboardCheck}
        />
      </div>

      {inReview.length > 0 && (
        <Card title="In review" description="Soonest first. Open one to read it before approving." className="mb-6" flush>
          <ul className="max-h-80 divide-y divide-border overflow-y-auto">
            {inReview.map((d) => (
              <li key={d.id}>
                <Link href={`${HREF}/${d.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3 hover:bg-surface">
                  <span className="min-w-0 truncate font-medium text-foreground">{d.topic}</span>
                  {d.devotional_date ? (
                    <span className={`text-sm ${d.devotional_date <= today ? "font-semibold text-danger" : "text-muted"}`}>
                      {formatDay(d.devotional_date, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}
                    </span>
                  ) : (
                    <span className="text-sm text-muted">For the library</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card
        title={monthLabel}
        flush
        action={
          <nav aria-label="Month" className="flex items-center gap-1.5">
            <Link href={`${HREF}?month=${shiftMonth(month, -1)}`} aria-label="Previous month" className={buttonClass("secondary", "sm")}>
              <ChevronLeft className="h-4 w-4" aria-hidden />
            </Link>
            <Link href={HREF} className={buttonClass("secondary", "sm")}>
              This month
            </Link>
            <Link href={`${HREF}?month=${shiftMonth(month, 1)}`} aria-label="Next month" className={buttonClass("secondary", "sm")}>
              <ChevronRight className="h-4 w-4" aria-hidden />
            </Link>
          </nav>
        }
      >
        {/* Wide screens: a month grid. Phones: the same days as a list. */}
        <div className="hidden md:block">
          <div className="grid grid-cols-7 border-b border-border bg-surface/60 text-xs font-semibold uppercase tracking-wide text-muted">
            {days.slice(0, 7).map((day) => (
              <div key={day} className="px-3 py-2">
                {formatDay(day, { weekday: "short" })}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-px bg-border">
            {days.map((day) => (
              <div key={day} className={`min-h-28 ${day.startsWith(month) ? "bg-card" : "bg-surface"}`}>
                <DayCell {...dayProps(day)} />
              </div>
            ))}
          </div>
        </div>
        <ul className="divide-y divide-border md:hidden">
          {days
            .filter((day) => day.startsWith(month))
            .map((day) => (
              <li key={day}>
                <DayRow {...dayProps(day)} />
              </li>
            ))}
        </ul>
      </Card>
    </>
  );
}

function StateLabel({ devotional, today, covered }: { devotional: Row; today: string; covered: boolean }) {
  const state = devotionalState(devotional.status, devotional.devotional_date, today);
  return (
    <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
      <span className={`h-2 w-2 shrink-0 rounded-full ${dot[state]}`} aria-hidden />
      {devotionalStateLabels[state]}
      {devotional.from_library && " · from library"}
      {covered && " · library shown"}
    </span>
  );
}

type DayProps = {
  day: string;
  today: string;
  devotional?: Row;
  /** Members see a library copy while this day's own devotional isn't approved. */
  covered: boolean;
};

const focus = "outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-dark";

function DayCell({ day, today, devotional, covered }: DayProps) {
  const number = (
    <span
      className={`inline-flex h-6 min-w-6 items-center justify-center self-start rounded-full px-1.5 text-xs font-semibold ${
        day === today ? "bg-navy text-white" : "text-muted"
      }`}
    >
      {Number(day.slice(8))}
      {day === today && <span className="sr-only"> (today)</span>}
    </span>
  );
  if (devotional) {
    return (
      <Link href={`${HREF}/${devotional.id}`} className={`flex h-full flex-col gap-1.5 p-2 hover:bg-accent/20 ${focus}`}>
        {number}
        <span className="line-clamp-2 break-words text-sm font-medium leading-snug text-foreground">{devotional.topic}</span>
        <span className="mt-auto">
          <StateLabel devotional={devotional} today={today} covered={covered} />
        </span>
      </Link>
    );
  }
  if (day < today) return <div className="p-2">{number}</div>;
  return (
    <Link href={`${HREF}/new?date=${day}`} className={`group flex h-full flex-col gap-1.5 p-2 hover:bg-accent/20 ${focus}`}>
      {number}
      <span className="mt-auto inline-flex items-center gap-1 text-xs text-muted group-hover:text-foreground">
        <PenLine className="h-3.5 w-3.5" aria-hidden />
        Write
        <span className="sr-only"> for {formatDay(day)}</span>
      </span>
    </Link>
  );
}

function DayRow({ day, today, devotional, covered }: DayProps) {
  const label = (
    <span className={`w-16 shrink-0 text-sm ${day === today ? "font-bold text-foreground" : "text-muted"}`}>
      {formatDay(day, { weekday: "short", day: "numeric" })}
    </span>
  );
  if (devotional) {
    return (
      <Link href={`${HREF}/${devotional.id}`} className={`flex items-center gap-3 px-5 py-3 hover:bg-surface ${focus}`}>
        {label}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-foreground">{devotional.topic}</span>
          <StateLabel devotional={devotional} today={today} covered={covered} />
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden />
      </Link>
    );
  }
  if (day < today) {
    return (
      <div className="flex items-center gap-3 px-5 py-3">
        {label}
        <span className="text-sm text-muted">No devotional</span>
      </div>
    );
  }
  return (
    <Link href={`${HREF}/new?date=${day}`} className={`flex items-center gap-3 px-5 py-3 hover:bg-surface ${focus}`}>
      {label}
      <span className="inline-flex items-center gap-1.5 text-sm text-muted">
        <PenLine className="h-3.5 w-3.5" aria-hidden />
        Write
      </span>
    </Link>
  );
}
