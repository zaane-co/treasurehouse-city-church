import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, ChevronRight, LayoutDashboard } from "lucide-react";
import { ComingSoon } from "@/components/member/ui";
import { LinkStatusCard } from "@/components/member/LinkStatusCard";
import { InstallHelp } from "@/components/member/InstallHelp";
import { getMemberSession } from "./session";

export const metadata: Metadata = { title: "Home" };

const TZ = "Africa/Lagos";

function greeting(now: Date) {
  const hour = Number(now.toLocaleString("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: TZ }));
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export default async function MemberHome() {
  const member = await getMemberSession();
  const now = new Date();

  return (
    <div className="space-y-5">
      <section className="rounded-2xl bg-navy px-5 py-6 text-white">
        <p className="text-sm text-white/70">
          {now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: TZ })}
        </p>
        <h1 className="mt-1 text-2xl font-bold">
          {greeting(now)}
          {member.firstName ? `, ${member.firstName}` : ""}
        </h1>
        <p className="mt-2 text-sm text-white/80">Welcome to Treasurehouse City Church.</p>
      </section>

      <LinkStatusCard member={member} />

      <InstallHelp variant="banner" />

      <ComingSoon
        icon={BookOpen}
        title="Today's devotional"
        text="A short reading and prayer each morning, ready when you open the app."
      />

      {member.isStaff && (
        <Link
          href="/admin"
          className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-4 hover:border-accent-dark"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface text-foreground">
            <LayoutDashboard className="h-5 w-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold text-foreground">Staff dashboard</span>
            <span className="block text-sm text-muted">You also have a staff role.</span>
          </span>
          <ChevronRight className="h-5 w-5 text-muted" aria-hidden />
        </Link>
      )}
    </div>
  );
}
