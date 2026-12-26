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

/** The links across the top on computers and tablets. Inbox and Me are the bell and initials. */
export function topNavFor(showLeader: boolean): Tab[] {
  const tabs = tabsFor(showLeader);
  return [tabs[0], { href: "/app/devotional", label: "Devotionals", icon: LibraryBig }, ...tabs.slice(1, -1)];
}

/** Every page, header and tab bar share this width: 90% of a phone, 85% of a laptop, 75% of a big screen. */
const frame = "mx-auto w-[90%] lg:w-[85%] 2xl:w-[75%]";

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
  initials,
  theme,
  showLeader,
  unread,
  children,
}: {
  userId: string;
  name?: string;
  initials: string;
  theme: Theme;
  showLeader: boolean;
  /** Unread inbox messages, shown on the bell. */
  unread: number;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const tabs = tabsFor(showLeader);
  const topNav = topNavFor(showLeader);

  return (
    <OfflineQueueProvider userId={userId}>
      <div data-theme={theme} className="member-app flex min-h-dvh flex-col bg-surface text-foreground">
        <header className="sticky top-0 z-30 border-b border-(--soft-line) bg-card/95 pt-[env(safe-area-inset-top)] backdrop-blur">
          <div className={`${frame} flex h-14 items-center justify-between gap-6 lg:h-16`}>
            <Logo className="h-5 w-auto sm:h-6" />

            {/* Computers and tablets: the links sit in the top bar. Phones use the tabs at the bottom. */}
            <nav aria-label="Member app" className="hidden flex-1 justify-center lg:flex">
              <ul className="flex items-center gap-1 rounded-full bg-(--soft-1) p-1">
                {topNav.map(({ href, label, icon: Icon }) => {
                  const active = isTabActive(href, pathname);
                  return (
                    <li key={href}>
                      <Link
                        href={href}
                        aria-current={active ? "page" : undefined}
                        className={`flex min-h-10 items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors ${
                          active ? "bg-navy text-white shadow-sm" : "text-muted hover:bg-(--soft-2) hover:text-foreground"
                        }`}
                      >
                        <Icon className={`h-4 w-4 ${active ? "text-accent" : ""}`} strokeWidth={active ? 2.4 : 2} aria-hidden />
                        {label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <div className="flex items-center gap-2">
              <WaitingBadge />
              <ThemeToggle theme={theme} />
              <Link
                href="/app/inbox"
                aria-label={unread ? `Inbox, ${unread} unread` : "Inbox"}
                aria-current={isTabActive("/app/inbox", pathname) ? "page" : undefined}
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
                aria-current={isTabActive("/app/me", pathname) ? "page" : undefined}
                className={`flex h-10 w-10 items-center justify-center rounded-full bg-navy text-sm font-bold text-accent ${
                  isTabActive("/app/me", pathname) ? "ring-2 ring-accent-dark ring-offset-2 ring-offset-card" : ""
                }`}
              >
                {initials}
              </Link>
            </div>
          </div>
        </header>

        <main className={`${frame} flex-1 pb-[calc(5rem+env(safe-area-inset-bottom))] pt-5 lg:pb-14 lg:pt-9`}>{children}</main>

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
