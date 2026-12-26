"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import {
  Crown,
  House,
  PlayCircle,
  UserRound,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import type { Theme } from "@/lib/member-prefs";
import { OfflineQueueProvider, WaitingBadge } from "./OfflineQueue";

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

export function MemberShell({
  userId,
  initials,
  theme,
  showLeader,
  children,
}: {
  userId: string;
  initials: string;
  theme: Theme;
  showLeader: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const tabs = tabsFor(showLeader);

  return (
    <OfflineQueueProvider userId={userId}>
      <div
        data-theme={theme}
        className="member-app flex min-h-dvh flex-col bg-surface text-foreground"
      >
        <header className="sticky top-0 z-30 border-b border-border bg-card/95 pt-[env(safe-area-inset-top)] backdrop-blur">
          <div className="mx-auto flex h-14 w-full max-w-xl items-center justify-between px-4">
            <Link
              href="/app"
              className="flex items-center"
              aria-label="Treasurehouse City Church, home"
            >
              {/* member-theme.css shows the white logo in dark mode. */}
              <Image
                src="/logo-black.png"
                alt=""
                width={1755}
                height={187}
                priority
                className="logo-on-light h-5 w-auto sm:h-6"
              />
              <Image
                src="/logo-white.png"
                alt=""
                width={2050}
                height={218}
                priority
                className="logo-on-dark hidden h-5 w-auto sm:h-6"
              />
            </Link>
            <div className="flex items-center gap-2">
              <WaitingBadge />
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

        <main className="mx-auto w-full max-w-xl flex-1 px-4 pb-[calc(5rem+env(safe-area-inset-bottom))] pt-5">
          {children}
        </main>

        <nav
          aria-label="Member app"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
        >
          <ul
            className={`mx-auto grid w-full max-w-xl ${tabs.length === 5 ? "grid-cols-5" : "grid-cols-4"}`}
          >
            {tabs.map(({ href, label, icon: Icon }) => {
              const active = isTabActive(href, pathname);
              return (
                <li key={href} className="min-w-0">
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-16 flex-col items-center justify-center gap-1 px-0.5 text-[0.7rem] font-medium leading-tight transition-colors ${
                      active
                        ? "text-foreground"
                        : "text-muted hover:text-foreground"
                    }`}
                  >
                    <span
                      className={`flex h-8 w-12 items-center justify-center rounded-full transition-colors ${active ? "bg-accent text-accent-foreground" : ""}`}
                    >
                      <Icon
                        className="h-5 w-5"
                        strokeWidth={active ? 2.4 : 2}
                        aria-hidden
                      />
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
