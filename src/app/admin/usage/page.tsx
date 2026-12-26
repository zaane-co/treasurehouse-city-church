import type { Metadata } from "next";
import Link from "next/link";
import { Bell, BookOpen, CheckCheck, Flame, LogOut, ShieldAlert, Smartphone, Users } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { firstParam } from "@/lib/format";
import { lagosToday } from "@/lib/devotionals";
import {
  fillDays,
  percent,
  rangeDays,
  shortDay,
  summarise,
  usageRange,
  usageRanges,
  type KpiDay,
  type KpiSnapshot,
} from "@/lib/usage-view";
import { Card, EmptyState, Flash, PageHeader, StatCard, Table, td } from "@/components/admin/ui";
import { DailyBars } from "./DailyBars";

export const metadata: Metadata = { title: "Usage" };

const HREF = "/admin/usage";

type Props = { searchParams: Promise<{ [key: string]: string | string[] | undefined }> };

const count = (n: number) => n.toLocaleString("en-GB");

/** How members use the app (roadmap 0.20): for Super Admins only, by Lagos day. */
export default async function UsagePage({ searchParams }: Props) {
  const profile = await requireAccess(HREF);
  const range = usageRange(firstParam((await searchParams).days));
  const { from, to } = rangeDays(range, lagosToday());
  const db = await createClient();

  const [snapshotResult, dailyResult] = await Promise.all([
    db.rpc("kpi_snapshot", { p_organization_id: profile.organizationId }),
    db.rpc("kpi_daily", { p_organization_id: profile.organizationId, p_from: from, p_to: to }),
  ]);
  const failed = snapshotResult.error ?? dailyResult.error;

  const header = (
    <PageHeader
      title="Usage"
      description="How members use the app. Days are Lagos days, and today's figures fill in as the day goes on."
      action={
        <nav aria-label="Period" className="flex gap-1 rounded-xl border border-border bg-card p-1">
          {usageRanges.map((days) => (
            <Link
              key={days}
              href={days === 30 ? HREF : `${HREF}?days=${days}`}
              aria-current={days === range ? "page" : undefined}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium ${days === range ? "bg-navy text-white" : "text-muted hover:bg-surface hover:text-foreground"}`}
            >
              {days} days
            </Link>
          ))}
        </nav>
      }
    />
  );

  if (failed) {
    if (failed.code === "42501") {
      return (
        <>
          {header}
          <Card>
            <EmptyState icon={ShieldAlert} title="For Super Admins" text="Only a Super Admin can see how members use the app." />
          </Card>
        </>
      );
    }
    console.error("usage figures", failed.code, failed.message);
    return (
      <>
        {header}
        <Flash error="The figures didn't load. Refresh the page to try again." />
      </>
    );
  }

  const snapshot = snapshotResult.data as unknown as KpiSnapshot;
  const days = fillDays((dailyResult.data ?? []) as KpiDay[], from, to);
  const totals = summarise(days);
  const period = `the last ${range} days`;
  const signoutsOk = totals.unexpectedSignouts === 0;

  return (
    <>
      {header}

      <h2 className="mb-3 text-sm font-semibold text-muted">Devotionals</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Readers today" value={snapshot.readers_today} icon={BookOpen} hint={`${count(snapshot.readers_last_7_days)} in the last 7 days`} />
        <StatCard label="Readers a day" value={totals.averageReaders} icon={Users} hint={`On average over ${period}`} />
        <StatCard
          label="Read to the end"
          value={percent(totals.finishRate)}
          icon={CheckCheck}
          hint={totals.opened ? `${count(totals.finished)} of ${count(totals.opened)} opened, over ${period}` : `None opened in ${period}`}
        />
        <StatCard
          label="On a reading streak"
          value={snapshot.people_on_streak}
          icon={Flame}
          hint={snapshot.people_on_streak ? `${Number(snapshot.average_streak).toLocaleString("en-GB", { maximumFractionDigits: 1 })} days on average` : "Nobody yet"}
        />
      </div>

      <h2 className="mb-3 mt-8 text-sm font-semibold text-muted">The app</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="People a day" value={totals.averageActive} icon={Users} hint={`${count(totals.appOpens)} app opens over ${period}`} />
        <StatCard
          label="Notifications on"
          value={percent(snapshot.push_opt_in_rate)}
          icon={Bell}
          hint={`${count(snapshot.people_with_push)} of ${count(snapshot.people_with_login)} people with a sign-in`}
        />
        <StatCard
          label="Installed the app"
          value={percent(snapshot.install_rate)}
          icon={Smartphone}
          hint={`${count(snapshot.people_installed)} people · ${count(totals.installs)} installs over ${period}`}
        />
        <StatCard
          label="Signed out unexpectedly"
          value={totals.unexpectedSignouts}
          icon={LogOut}
          hint={signoutsOk ? `None over ${period}. The aim is none.` : `Over ${period}. The aim is none, so this needs looking into.`}
        />
      </div>

      <div className="mt-8 grid gap-6 xl:grid-cols-2">
        <Card title="Devotional readers per day" description={`People who opened that day's devotional, over ${period}`}>
          <DailyBars label="Devotional readers per day" unit={["reader", "readers"]} bars={days.map((d) => ({ day: d.day, value: d.devotional_readers ?? 0 }))} />
        </Card>
        <Card title="People using the app per day" description={`People who opened the app, over ${period}`}>
          <DailyBars label="People using the app per day" unit={["person", "people"]} bars={days.map((d) => ({ day: d.day, value: d.active_people }))} />
        </Card>
      </div>

      <details className="group mt-6">
        <summary className="cursor-pointer select-none text-sm font-medium text-foreground hover:underline">Show as table</summary>
        <div className="mt-3">
          <Table head={["Day", "Readers", "Opened", "Read to the end", "People", "App opens", "Installs", "Unexpected sign-outs"]}>
            {[...days].reverse().map((d) => (
              <tr key={d.day}>
                <td className={`${td} whitespace-nowrap`}>{shortDay(d.day)}</td>
                <td className={`${td} tabular-nums`}>{count(d.devotional_readers ?? 0)}</td>
                <td className={`${td} tabular-nums`}>{count(d.devotionals_opened)}</td>
                <td className={`${td} tabular-nums`}>{count(d.devotionals_finished)}</td>
                <td className={`${td} tabular-nums`}>{count(d.active_people)}</td>
                <td className={`${td} tabular-nums`}>{count(d.app_opens)}</td>
                <td className={`${td} tabular-nums`}>{count(d.installs)}</td>
                <td className={`${td} tabular-nums`}>{count(d.unexpected_signouts)}</td>
              </tr>
            ))}
          </Table>
        </div>
      </details>

      <p className="mt-6 text-xs text-muted">
        Only Super Admins see this page. It shows counts only, never names.
      </p>
    </>
  );
}
