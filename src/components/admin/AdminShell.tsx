"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { AdminNavItem } from "@/lib/permissions";
import { Sidebar } from "@/components/admin/Sidebar";
import { TopBar } from "@/components/admin/TopBar";
import { SIDEBAR_COOKIE } from "@/components/admin/constants";

export function AdminShell({
  items,
  name,
  email,
  roleLabel,
  canSearchMembers,
  initialCollapsed,
  signOut,
  children,
}: {
  items: AdminNavItem[];
  name: string;
  email: string;
  roleLabel: string;
  canSearchMembers: boolean;
  initialCollapsed: boolean;
  signOut: () => Promise<void>;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [menuOpen, setMenuOpen] = useState(false);

  function toggleCollapsed() {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "collapsed" : "open"}; path=/admin; max-age=31536000; samesite=lax`;
  }

  // Phone menu: close with Escape, and stop the page behind it from scrolling.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [menuOpen]);

  return (
    <div className="flex min-h-screen bg-surface">
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 bg-navy transition-[width] duration-200 md:block ${
          collapsed ? "w-[72px]" : "w-64"
        }`}
      >
        <Sidebar items={items} pathname={pathname} collapsed={collapsed} onToggleCollapsed={toggleCollapsed} />
      </aside>

      {menuOpen && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setMenuOpen(false)}
            className="absolute inset-0 bg-black/60"
          />
          <aside className="absolute inset-y-0 left-0 w-72 bg-navy shadow-xl">
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              aria-label="Close menu"
              className="absolute right-3 top-4 z-10 rounded-lg p-1.5 text-white/80 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
            <Sidebar items={items} pathname={pathname} onNavigate={() => setMenuOpen(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          items={items}
          pathname={pathname}
          name={name}
          email={email}
          roleLabel={roleLabel}
          canSearchMembers={canSearchMembers}
          signOut={signOut}
          onOpenMenu={() => setMenuOpen(true)}
        />
        <main className="min-w-0 flex-1 p-5 sm:p-8">{children}</main>
      </div>
    </div>
  );
}
