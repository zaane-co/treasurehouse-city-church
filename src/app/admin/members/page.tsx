import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Mail, Phone, Plus, Search, Users, X } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { searchTerm } from "@/lib/actions";
import { can } from "@/lib/permissions";
import { firstParam, formatShortDate } from "@/lib/format";
import { Flash } from "@/components/admin/ui";
import { StatusPill } from "./status";

export const metadata: Metadata = { title: "Members" };

const PAGE_SIZE = 50;

/** Tabs across the top. "deceased" is left out of the tabs but still shows under All. */
const tabs = [
  { value: "", label: "All" },
  { value: "active", label: "Active" },
  { value: "visitor", label: "Visitors" },
  { value: "inactive", label: "Inactive" },
  { value: "transferred", label: "Transferred" },
] as const;

type Params = { [key: string]: string | string[] | undefined };

/** Keeps the current search and tab when building links, dropping empty values. */
function href(base: { q: string; status: string; page?: number }) {
  const qs = new URLSearchParams();
  if (base.q) qs.set("q", base.q);
  if (base.status) qs.set("status", base.status);
  if (base.page && base.page > 1) qs.set("page", String(base.page));
  const s = qs.toString();
  return s ? `/admin/members?${s}` : "/admin/members";
}

export default async function MembersPage({ searchParams }: { searchParams: Promise<Params> }) {
  const profile = await requireAccess("/admin/members");
  const params = await searchParams;
  const q = searchTerm(firstParam(params.q));
  const statusParam = firstParam(params.status) ?? "";
  const status = tabs.some((t) => t.value === statusParam) ? statusParam : "";
  const page = Math.max(1, Number.parseInt(firstParam(params.page) ?? "1", 10) || 1);
  const canManage = can.manageMembers.includes(profile.role);

  const db = await createClient();
  const org = profile.organizationId;

  let query = db
    .from("members")
    .select("id, first_name, last_name, preferred_name, phone, email, membership_status, join_date", { count: "exact" })
    .eq("organization_id", org)
    .order("last_name")
    .order("first_name")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (q) {
    query = query.or(`first_name.ilike.%${q}%,last_name.ilike.%${q}%,phone.ilike.%${q}%,email.ilike.%${q}%`);
  }
  if (status) query = query.eq("membership_status", status);

  // Tab counts ignore the search box, so the tabs always show the size of each group.
  const countFor = (value: string) => {
    let c = db.from("members").select("id", { count: "exact", head: true }).eq("organization_id", org);
    if (value) c = c.eq("membership_status", value);
    return c;
  };

  const [{ data: members, count }, ...tabCounts] = await Promise.all([query, ...tabs.map((t) => countFor(t.value))]);

  const rows = members ?? [];
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);
  const allCount = tabCounts[0]?.count ?? 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Members</h1>
          <p className="mt-1 text-sm text-muted">
            {allCount.toLocaleString("en-GB")} {allCount === 1 ? "person" : "people"} in the directory, members and visitors.
          </p>
        </div>
        {canManage && (
          <Link
            href="/admin/members/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-navy px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-navy/90"
          >
            <Plus className="h-4 w-4" aria-hidden />
            Add member
          </Link>
        )}
      </div>

      <Flash error={firstParam(params.error)} notice={firstParam(params.notice)} />

      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-center lg:justify-between">
          <nav aria-label="Filter by status" className="-mx-1 flex gap-1 overflow-x-auto px-1">
            {tabs.map((t, i) => {
              const active = t.value === status;
              const n = tabCounts[i]?.count ?? 0;
              return (
                <Link
                  key={t.value || "all"}
                  href={href({ q, status: t.value })}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                    active ? "bg-navy text-white" : "text-muted hover:bg-surface hover:text-foreground"
                  }`}
                >
                  {t.label}
                  <span
                    className={`rounded-full px-1.5 text-xs font-semibold ${
                      active ? "bg-white/15 text-white" : "bg-surface text-muted"
                    }`}
                  >
                    {n.toLocaleString("en-GB")}
                  </span>
                </Link>
              );
            })}
          </nav>

          <form role="search" className="relative w-full lg:w-80">
            {status && <input type="hidden" name="status" value={status} />}
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
            <input
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Search name, phone or email"
              aria-label="Search members"
              className="h-10 w-full rounded-lg border border-border bg-surface pl-9 pr-9 text-sm text-foreground placeholder:text-muted focus:border-accent-dark focus:bg-card focus:outline-none focus:ring-2 focus:ring-accent/60"
            />
            {q && (
              <Link
                href={href({ q: "", status })}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </Link>
            )}
          </form>
        </div>

        {rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-surface text-muted">
              <Users className="h-6 w-6" />
            </span>
            <div>
              <p className="font-semibold text-foreground">{q ? `No one matches “${q}”` : "No one here yet"}</p>
              <p className="mt-1 text-sm text-muted">
                {q ? "Try a different name, phone number or email." : "People you add will appear here."}
              </p>
            </div>
            {canManage && !q && (
              <Link
                href="/admin/members/new"
                className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy/90"
              >
                <Plus className="h-4 w-4" aria-hidden />
                Add member
              </Link>
            )}
          </div>
        ) : (
          <>
            {/* Wide screens: a table. Each row links to the person. */}
            <table className="hidden w-full text-left text-sm md:table">
              <thead className="bg-surface/60 text-xs font-semibold uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-5 py-3">Name</th>
                  <th className="px-5 py-3">Contact</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((m) => (
                  <tr key={m.id} className="group relative hover:bg-surface/60">
                    <td className="px-5 py-3">
                      <Link href={`/admin/members/${m.id}`} className="flex items-center gap-3 after:absolute after:inset-0">
                        <Avatar first={m.first_name} last={m.last_name} />
                        <span className="min-w-0">
                          <span className="block truncate font-semibold text-foreground group-hover:text-accent-ink">
                            {m.first_name} {m.last_name}
                          </span>
                          {m.preferred_name && (
                            <span className="block truncate text-xs text-muted">Goes by {m.preferred_name}</span>
                          )}
                        </span>
                      </Link>
                    </td>
                    <td className="px-5 py-3">
                      <Contact phone={m.phone} email={m.email} />
                    </td>
                    <td className="px-5 py-3">
                      <StatusPill status={m.membership_status} />
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-muted">{formatShortDate(m.join_date) || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Phones: one card per person. */}
            <ul className="divide-y divide-border md:hidden">
              {rows.map((m) => (
                <li key={m.id}>
                  <Link href={`/admin/members/${m.id}`} className="flex items-start gap-3 px-4 py-3.5 hover:bg-surface/60">
                    <Avatar first={m.first_name} last={m.last_name} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate font-semibold text-foreground">
                          {m.first_name} {m.last_name}
                        </p>
                        <StatusPill status={m.membership_status} />
                      </div>
                      <div className="mt-1">
                        <Contact phone={m.phone} email={m.email} />
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3 text-sm text-muted">
              <p>
                Showing {from.toLocaleString("en-GB")}–{to.toLocaleString("en-GB")} of {total.toLocaleString("en-GB")}
              </p>
              {pages > 1 && (
                <div className="flex items-center gap-1">
                  <PageLink to={href({ q, status, page: page - 1 })} disabled={page <= 1} label="Previous page">
                    <ChevronLeft className="h-4 w-4" />
                  </PageLink>
                  <span className="px-2">
                    Page {page} of {pages}
                  </span>
                  <PageLink to={href({ q, status, page: page + 1 })} disabled={page >= pages} label="Next page">
                    <ChevronRight className="h-4 w-4" />
                  </PageLink>
                </div>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function Avatar({ first, last }: { first: string | null; last: string | null }) {
  const letters = `${first?.[0] ?? ""}${last?.[0] ?? ""}`.toUpperCase() || "?";
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent/60 text-xs font-bold text-accent-foreground">
      {letters}
    </span>
  );
}

function Contact({ phone, email }: { phone: string | null; email: string | null }) {
  if (!phone && !email) return <span className="text-muted">—</span>;
  return (
    <span className="block min-w-0 space-y-0.5 text-xs text-muted">
      {phone && (
        <span className="flex items-center gap-1.5">
          <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="truncate text-foreground">{phone}</span>
        </span>
      )}
      {email && (
        <span className="flex items-center gap-1.5">
          <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="truncate">{email}</span>
        </span>
      )}
    </span>
  );
}

function PageLink({
  to,
  disabled,
  label,
  children,
}: {
  to: string;
  disabled: boolean;
  label: string;
  children: React.ReactNode;
}) {
  if (disabled) {
    return (
      <span aria-disabled className="rounded-lg border border-border p-1.5 text-muted/40">
        {children}
      </span>
    );
  }
  return (
    <Link href={to} aria-label={label} className="rounded-lg border border-border p-1.5 text-foreground hover:bg-surface">
      {children}
    </Link>
  );
}
