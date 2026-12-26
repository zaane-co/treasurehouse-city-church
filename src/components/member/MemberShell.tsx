"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import {
  Bell,
  Crown,
  House,
  LibraryBig,
  PlayCircle,
  UserRound,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import type { Theme } from "@/lib/member-prefs";
import { OfflineQueueProvider, WaitingBadge } from "./OfflineQueue";
import { ThemeToggle } from "./ThemeToggle";

type Tab = { href: string; label: string; icon: LucideIcon };

/** The member app's tabs, in order. */
export const memberTabs: Tab[] = [
  { href: "/app", label: "Home", icon: House },
  { href: "/app/media", label: "Media", icon: PlayCircle },
  { href: "/app/community", label: "Community", icon: UsersRound },
  { href: "/app/me", label: "Me", icon: UserRound },
];

/** Shown, before Me, only to people who lead a cell, department or other group. */
export const leaderTab: Tab = {
  href: "/app/leader",
  label: "Leader",
  icon: Crown,
};

export function tabsFor(showLeader: boolean): Tab[] {
  return showLeader
    ? [...memberTabs.slice(0, 3), leaderTab, memberTabs[3]]
    : memberTabs;
}

/** Home matches only /app itself; the other tabs also match their inner pages. */
export function isTabActive(href: string, pathname: string) {
  return href === "/app"
    ? pathname === "/app"
    : pathname === href || pathname.startsWith(`${href}/`);
}

/** The wider menu on computers and tablets: the tabs plus Devotionals and Inbox. */
export function sidebarFor(showLeader: boolean): Tab[] {
  const tabs = tabsFor(showLeader);
  return [tabs[0], { href: "/app/devotional", label: "Devotionals", icon: LibraryBig }, ...tabs.slice(1, -1), { href: "/app/inbox", label: "Inbox", icon: Bell }, tabs[tabs.length - 1]];
}

function Logo({ className = "h-5 w-auto sm:h-6" }: { className?: string }) {
  return (
    <Link href="/app" className="flex items-center" aria-label="Treasurehouse City Church, home">
      {/* member-theme.css shows the white logo in dark mode. */}
      <Image src="/logo-black.png" alt="" width={1755} height={187} priority className={`logo-on-light ${className}`} />
      <Image src="/logo-white.png" alt="" width={2050} height={218} priority className={`logo-on-dark hidden ${className}`} />
    </Link>
  );
}

function UnreadDot({ unread }: { unread: number }) {
  if (unread <= 0) return null;
  return (
    <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[0.65rem] font-bold text-white">
      {unread > 9 ? "9+" : unread}
    </span>
  );
}

export function MemberShell({
  userId,
  name,
  initials,
  theme,
  showLeader,
  unread,
  children,
}: {
  userId: string;
  name: string;
  initials: string;
  theme: Theme;
  showLeader: boolean;
  /** Unread inbox messages, shown on the bell. */
  unread: number;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const tabs = tabsFor(showLeader);
  const sidebar = sidebarFor(showLeader);

  return (
    <OfflineQueueProvider userId={userId}>
      <div data-theme={theme} className="member-app min-h-dvh bg-surface text-foreground">
        {/* Computers and tablets: a menu down the left, pages use the rest of the width. */}
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-(--soft-line) bg-card lg:flex">
          <div className="px-6 pb-6 pt-7">
            <Logo className="h-6 w-auto" />
          </div>
          <nav aria-label="Member app" className="flex-1 overflow-y-auto px-3">
            <ul className="flex flex-col gap-1">
              {sidebar.map(({ href, label, icon: Icon }) => {
                const active = isTabActive(href, pathname);
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      aria-current={active ? "page" : undefined}
                      className={`flex min-h-12 items-center gap-3 rounded-xl px-3.5 font-medium transition-colors ${
                        active ? "bg-navy text-white" : "text-muted hover:bg-(--soft-2) hover:text-foreground"
                      }`}
                    >
                      <Icon className={`h-5 w-5 ${active ? "text-accent" : ""}`} strokeWidth={active ? 2.4 : 2} aria-hidden />
                      <span className="flex-1">{label}</span>
                      {href === "/app/inbox" && <UnreadDot unread={unread} />}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="border-t border-(--soft-line) p-3">
            <ThemeToggle theme={theme} variant="row" />
            <WaitingBadge />
            <Link href="/app/me" className="mt-1 flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-(--soft-2)">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-navy text-sm font-bold text-accent">
                {initials}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-foreground">{name}</span>
                <span className="block text-xs text-muted">Your account</span>
              </span>
            </Link>
          </div>
        </aside>

        <div className="flex min-h-dvh flex-col lg:pl-64">
          {/* Phones: a slim top bar and tabs along the bottom. */}
          <header className="sticky top-0 z-30 border-b border-(--soft-line) bg-card/95 pt-[env(safe-area-inset-top)] backdrop-blur lg:hidden">
            <div className="flex h-14 w-full items-center justify-between px-4 sm:px-6">
              <Logo />
              <div className="flex items-center gap-2">
                <WaitingBadge />
                <ThemeToggle theme={theme} />
                <Link
                  href="/app/inbox"
                  aria-label={unread ? `Inbox, ${unread} unread` : "Inbox"}
                  className="relative flex h-10 w-10 items-center justify-center rounded-full bg-(--soft-2) text-foreground hover:bg-(--soft-3)"
                >
                  <Bell className="h-5 w-5" aria-hidden />
                  <span className="absolute -right-0.5 -top-0.5">
                    <UnreadDot unread={unread} />
                  </span>
                </Link>
                <Link
                  href="/app/me"
                  aria-label="Your account"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-navy text-sm font-bold text-accent"
                >
                  {initials}
                </Link>
              </div>
            </div>
          </header>

          <main className="w-full flex-1 px-4 pb-[calc(5rem+env(safe-area-inset-bottom))] pt-5 sm:px-6 lg:px-10 lg:pb-12 lg:pt-9 xl:px-14">
            <div className="w-full max-w-6xl">{children}</div>
          </main>
        </div>

        <nav
          aria-label="Member app tabs"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-(--soft-line) bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
        >
          <ul className={`grid w-full ${tabs.length === 5 ? "grid-cols-5" : "grid-cols-4"}`}>
            {tabs.map(({ href, label, icon: Icon }) => {
              const active = isTabActive(href, pathname);
              return (
                <li key={href} className="min-w-0">
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-16 flex-col items-center justify-center gap-1 px-0.5 text-[0.7rem] font-medium leading-tight transition-colors ${
                      active ? "text-foreground" : "text-muted hover:text-foreground"
                    }`}
                  >
                    <span
                      className={`flex h-8 w-12 items-center justify-center rounded-full transition-colors ${active ? "bg-accent text-accent-foreground" : ""}`}
                    >
                      <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 2} aria-hidden />
                    </span>
                    <span className="max-w-full truncate">{label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </OfflineQueueProvider>
  );
}
