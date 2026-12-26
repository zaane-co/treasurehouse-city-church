"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronRight, ExternalLink, LogOut, Menu, Search, ShieldCheck } from "lucide-react";
import type { AdminNavItem } from "@/lib/permissions";
import { activeItem } from "@/components/admin/Sidebar";

/** "People › Members › New" from the current path. Pages keep their own big title. */
function trail(items: AdminNavItem[], pathname: string) {
  const item = activeItem(items, pathname);
  if (!item) return ["Dashboard"];
  const crumbs: string[] = item.group ? [item.group, item.label] : [item.label];
  const rest = pathname.slice(item.href.length).split("/").filter(Boolean);
  if (rest.length > 0) crumbs.push(rest[0] === "new" ? "New" : "Details");
  return crumbs;
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] ?? "?").slice(0, 2);
  return letters.toUpperCase();
}

export function TopBar({
  items,
  pathname,
  name,
  email,
  roleLabel,
  canSearchMembers,
  signOut,
  onOpenMenu,
}: {
  items: AdminNavItem[];
  pathname: string;
  name: string;
  email: string;
  roleLabel: string;
  canSearchMembers: boolean;
  signOut: () => Promise<void>;
  onOpenMenu: () => void;
}) {
  const crumbs = trail(items, pathname);

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-card/90 px-4 backdrop-blur sm:px-6">
      <button
        type="button"
        onClick={onOpenMenu}
        aria-label="Open menu"
        className="-ml-1 rounded-lg p-2 text-foreground hover:bg-surface md:hidden"
      >
        <Menu className="h-5 w-5" />
      </button>

      <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
        <ol className="flex items-center gap-1.5 text-sm">
          {crumbs.map((crumb, i) => {
            const last = i === crumbs.length - 1;
            return (
              <li key={`${crumb}-${i}`} className={`flex min-w-0 items-center gap-1.5 ${last ? "" : "hidden sm:flex"}`}>
                <span className={`truncate ${last ? "font-semibold text-foreground" : "text-muted"}`}>{crumb}</span>
                {!last && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted/60" aria-hidden />}
              </li>
            );
          })}
        </ol>
      </nav>

      {canSearchMembers && (
        <>
          <form action="/admin/members" role="search" className="relative hidden lg:block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
            <input
              type="search"
              name="q"
              placeholder="Search members"
              aria-label="Search members"
              className="h-9 w-64 rounded-lg border border-border bg-surface pl-9 pr-3 text-sm text-foreground placeholder:text-muted focus:border-accent-dark focus:bg-card focus:outline-none focus:ring-2 focus:ring-accent/60"
            />
          </form>
          <Link
            href="/admin/members"
            aria-label="Search members"
            className="rounded-lg p-2 text-muted hover:bg-surface hover:text-foreground lg:hidden"
          >
            <Search className="h-5 w-5" />
          </Link>
        </>
      )}

      <Link
        href="/"
        target="_blank"
        className="hidden items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-muted hover:bg-surface hover:text-foreground sm:flex"
      >
        View site
        <ExternalLink className="h-3.5 w-3.5" aria-hidden />
      </Link>

      <AccountMenu name={name} email={email} roleLabel={roleLabel} signOut={signOut} />
    </header>
  );
}

function AccountMenu({
  name,
  email,
  roleLabel,
  signOut,
}: {
  name: string;
  email: string;
  roleLabel: string;
  signOut: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2 rounded-lg p-1 pr-2 hover:bg-surface"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-navy text-xs font-semibold text-white">
          {initials(name)}
        </span>
        <span className="hidden text-left md:block">
          <span className="block max-w-40 truncate text-sm font-semibold leading-tight text-foreground">{name}</span>
          <span className="block text-xs leading-tight text-muted">{roleLabel}</span>
        </span>
        <ChevronDown className="hidden h-4 w-4 text-muted md:block" aria-hidden />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full mt-2 w-64 overflow-hidden rounded-xl border border-border bg-card shadow-lg"
        >
          <div className="border-b border-border px-4 py-3">
            <p className="truncate text-sm font-semibold text-foreground">{name}</p>
            <p className="truncate text-xs text-muted">{email}</p>
            <p className="mt-1.5 inline-block rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-accent-foreground">
              {roleLabel}
            </p>
          </div>
          <div className="p-1.5">
            <Link
              href="/admin/security"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-foreground hover:bg-surface"
            >
              <ShieldCheck className="h-4 w-4 text-muted" />
              Sign-in and security
            </Link>
            <Link
              href="/"
              target="_blank"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-foreground hover:bg-surface"
            >
              <ExternalLink className="h-4 w-4 text-muted" />
              View public site
            </Link>
            <form action={signOut}>
              <button
                type="submit"
                role="menuitem"
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-danger hover:bg-surface"
              >
                <LogOut className="h-4 w-4" />
                Sign out
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
