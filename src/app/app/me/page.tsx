import type { Metadata } from "next";
import Link from "next/link";
import { Bell, ChevronRight, Footprints, IdCard, LayoutDashboard, NotebookPen, Type, Wallet } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { InstallHelp } from "@/components/member/InstallHelp";
import { SignOutButton } from "@/components/member/SignOutButton";
import { ScreenTitle } from "@/components/member/ui";
import { getMemberSession } from "../session";

export const metadata: Metadata = { title: "Me" };

function Row({ icon: Icon, label, hint }: { icon: LucideIcon; label: string; hint: string }) {
  return (
    <li className="flex items-center gap-3 px-4 py-3.5">
      <Icon className="h-5 w-5 shrink-0 text-muted" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-foreground">{label}</span>
        <span className="block text-xs text-muted">{hint}</span>
      </span>
      <span className="text-xs font-semibold text-accent-ink">Soon</span>
    </li>
  );
}

export default async function MePage() {
  const member = await getMemberSession();

  return (
    <>
      <ScreenTitle title="Me" />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-8">
        <div className="min-w-0">
      <section className="flex items-center gap-4 rounded-2xl border border-(--soft-line) bg-card p-4">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-navy text-lg font-bold text-accent">
          {member.initials}
        </span>
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold text-foreground">{member.name}</p>
          {member.name !== member.email && <p className="truncate text-sm text-muted">{member.email}</p>}
          <p className={`mt-1 text-xs font-semibold ${member.link.status === "linked" ? "text-success" : "text-accent-ink"}`}>
            {member.link.status === "linked"
              ? "Church record linked"
              : member.link.status === "pending"
                ? "Setting up your church record"
                : member.link.status === "unconfirmed"
                  ? "Email not confirmed yet"
                  : "Church record not checked"}
          </p>
        </div>
      </section>

      <Link
        href="/app/me/details"
        className="mt-5 flex items-center gap-3 rounded-2xl border border-(--soft-line) bg-card px-4 py-3.5 hover:border-accent-dark"
      >
        <IdCard className="h-5 w-5 shrink-0 text-muted" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block font-medium text-foreground">My details</span>
          <span className="block text-xs text-muted">Name, phone, birthday and address</span>
        </span>
        <ChevronRight className="h-5 w-5 text-muted" aria-hidden />
      </Link>

      <Link
        href="/app/me/journey"
        className="mt-3 flex items-center gap-3 rounded-2xl border border-(--soft-line) bg-card px-4 py-3.5 hover:border-accent-dark"
      >
        <Footprints className="h-5 w-5 shrink-0 text-muted" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block font-medium text-foreground">My spiritual journey</span>
          <span className="block text-xs text-muted">Salvation, baptism, Foundation School and more</span>
        </span>
        <ChevronRight className="h-5 w-5 text-muted" aria-hidden />
      </Link>

      <Link
        href="/app/me/study"
        className="mt-3 flex items-center gap-3 rounded-2xl border border-(--soft-line) bg-card px-4 py-3.5 hover:border-accent-dark"
      >
        <NotebookPen className="h-5 w-5 shrink-0 text-muted" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block font-medium text-foreground">My notes</span>
          <span className="block text-xs text-muted">Highlights, bookmarks and notes from devotionals</span>
        </span>
        <ChevronRight className="h-5 w-5 text-muted" aria-hidden />
      </Link>

      <Link
        href="/app/me/display"
        className="mt-3 flex items-center gap-3 rounded-2xl border border-(--soft-line) bg-card px-4 py-3.5 hover:border-accent-dark"
      >
        <Type className="h-5 w-5 shrink-0 text-muted" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block font-medium text-foreground">Display</span>
          <span className="block text-xs text-muted">Text size and dark mode</span>
        </span>
        <ChevronRight className="h-5 w-5 text-muted" aria-hidden />
      </Link>

      <Link
        href="/app/me/notifications"
        className="mt-3 flex items-center gap-3 rounded-2xl border border-(--soft-line) bg-card px-4 py-3.5 hover:border-accent-dark"
      >
        <Bell className="h-5 w-5 shrink-0 text-muted" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block font-medium text-foreground">Notifications</span>
          <span className="block text-xs text-muted">Devotional, services and announcements</span>
        </span>
        <ChevronRight className="h-5 w-5 text-muted" aria-hidden />
      </Link>

      <ul className="mt-3 divide-y divide-border overflow-hidden rounded-2xl border border-(--soft-line) bg-card">
        <Row icon={Wallet} label="My giving" hint="Your gifts and receipts" />
      </ul>

      {member.isStaff && (
        <Link
          href="/admin"
          className="mt-5 flex items-center gap-3 rounded-2xl border border-(--soft-line) bg-card px-4 py-3.5 hover:border-accent-dark"
        >
          <LayoutDashboard className="h-5 w-5 shrink-0 text-muted" aria-hidden />
          <span className="flex-1 font-medium text-foreground">Staff dashboard</span>
          <ChevronRight className="h-5 w-5 text-muted" aria-hidden />
        </Link>
      )}

        </div>

        <div className="flex flex-col lg:sticky lg:top-24">
          <InstallHelp variant="card" />
          <SignOutButton userId={member.userId} />
        </div>
      </div>
    </>
  );
}
