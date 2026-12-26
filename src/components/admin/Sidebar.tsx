"use client";

import Image from "next/image";
import Link from "next/link";
import {
  LayoutDashboard,
  Users,
  ClipboardList,
  CalendarCheck,
  Wallet,
  Network,
  HeartHandshake,
  CalendarDays,
  BookOpen,
  Clapperboard,
  Megaphone,
  ChartColumn,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { adminNavGroups, type AdminNavItem } from "@/lib/permissions";

const icons = {
  overview: LayoutDashboard,
  members: Users,
  forms: ClipboardList,
  attendance: CalendarCheck,
  finance: Wallet,
  departments: Network,
  followup: HeartHandshake,
  events: CalendarDays,
  devotionals: BookOpen,
  sermons: Clapperboard,
  communication: Megaphone,
  usage: ChartColumn,
  settings: Settings,
};

/** The menu item for the current page: Overview only on /admin itself, others by path prefix. */
export function activeItem(items: AdminNavItem[], pathname: string) {
  return items
    .filter((item) => (item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href)))
    .sort((a, b) => b.href.length - a.href.length)[0];
}

/** Ungrouped items first, then each section in the order set in permissions.ts. Empty sections are dropped. */
function sections(items: AdminNavItem[]) {
  const top = items.filter((item) => !item.group);
  const grouped = adminNavGroups
    .map((group) => ({ group, items: items.filter((item) => item.group === group) }))
    .filter((section) => section.items.length > 0);
  return [{ group: null, items: top }, ...grouped].filter((section) => section.items.length > 0);
}

export function Sidebar({
  items,
  pathname,
  collapsed = false,
  onNavigate,
  onToggleCollapsed,
}: {
  items: AdminNavItem[];
  pathname: string;
  /** Icons only. Only used on wide screens; the phone menu always shows labels. */
  collapsed?: boolean;
  onNavigate?: () => void;
  /** Shown as the collapse button at the bottom when given. */
  onToggleCollapsed?: () => void;
}) {
  const current = activeItem(items, pathname);

  return (
    <div className="flex h-full flex-col">
      <Link
        href="/admin"
        onClick={onNavigate}
        className={`flex h-16 shrink-0 items-center ${collapsed ? "justify-center" : "px-5"}`}
        aria-label="Treasurehouse dashboard"
      >
        {collapsed ? (
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-sm font-bold text-accent-foreground">
            T
          </span>
        ) : (
          <Image src="/logo-white.png" alt="Treasurehouse" width={2050} height={218} className="h-5 w-auto" />
        )}
      </Link>

      <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Dashboard">
        {sections(items).map((section, index) => (
          <div key={section.group ?? "top"} className={index === 0 ? "" : "mt-5"}>
            {section.group &&
              (collapsed ? (
                <div className="mx-auto mb-2 h-px w-6 bg-white/15" aria-hidden />
              ) : (
                <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-white/45">
                  {section.group}
                </p>
              ))}
            <ul className="space-y-0.5">
              {section.items.map((item) => {
                const Icon = icons[item.icon];
                const active = item.href === current?.href;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      title={collapsed ? item.label : undefined}
                      aria-current={active ? "page" : undefined}
                      className={`relative flex items-center gap-3 rounded-lg py-2 text-sm font-medium transition-colors ${
                        collapsed ? "justify-center px-0" : "px-3"
                      } ${
                        active
                          ? "bg-white/10 text-white"
                          : "text-white/70 hover:bg-white/5 hover:text-white"
                      }`}
                    >
                      {active && (
                        <span className="absolute inset-y-1.5 left-0 w-1 rounded-r bg-accent" aria-hidden />
                      )}
                      <Icon className={`h-[18px] w-[18px] shrink-0 ${active ? "text-accent" : ""}`} />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {onToggleCollapsed && (
        <div className="border-t border-white/10 p-3">
          <button
            type="button"
            onClick={onToggleCollapsed}
            title={collapsed ? "Expand menu" : "Collapse menu"}
            aria-label={collapsed ? "Expand menu" : "Collapse menu"}
            className={`flex w-full items-center gap-3 rounded-lg py-2 text-sm font-medium text-white/60 transition-colors hover:bg-white/5 hover:text-white ${
              collapsed ? "justify-center" : "px-3"
            }`}
          >
            {collapsed ? <PanelLeftOpen className="h-[18px] w-[18px]" /> : <PanelLeftClose className="h-[18px] w-[18px]" />}
            {!collapsed && <span>Collapse</span>}
          </button>
        </div>
      )}
    </div>
  );
}
