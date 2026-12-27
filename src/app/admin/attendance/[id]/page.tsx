import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, Save, Search, Trash2, UserPlus, Users, UserRoundCheck, X } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { searchTerm } from "@/lib/actions";
import { can } from "@/lib/permissions";
import { firstParam, formatShortDate } from "@/lib/format";
import { checkIn, deleteSession, guestCheckIn, undoCheckIn, updateSession } from "../actions";
import { Badge, Card, ConfirmButton, EmptyState, Field, Flash, PageHeader, SelectField, SubmitButton, buttonClass } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Check-in" };

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

function Avatar({ name, guest }: { name: string; guest?: boolean }) {
  return (
    <span
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
        guest ? "bg-orange/15 text-accent-ink" : "bg-accent/60 text-accent-foreground"
      }`}
    >
      {initials(name)}
    </span>
  );
}

export default async function ServiceCheckInPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const profile = await requireAccess("/admin/attendance");
  const { id } = await params;
  const sp = await searchParams;
  const q = searchTerm(firstParam(sp.q));
  const db = await createClient();

  const { data: session } = await db
    .from("attendance_sessions")
    .select("*")
    .eq("id", id)
    .eq("organization_id", profile.organizationId)
    .maybeSingle();
  if (!session) notFound();

  const { data: present } = await db
    .from("attendance_records")
    .select("id, member_id, guest_name, check_in_at, members(first_name, last_name, membership_status)")
    .eq("attendance_session_id", id)
    .order("check_in_at", { ascending: false });

  const checkedInIds = new Set((present ?? []).map((p) => p.member_id).filter(Boolean));

  let results: { id: string; first_name: string; last_name: string; phone: string | null }[] = [];
  if (q) {
    const { data } = await db
      .from("members")
      .select("id, first_name, last_name, phone")
      .eq("organization_id", profile.organizationId)
      .in("membership_status", ["active", "visitor", "inactive"])
      .or(`first_name.ilike.%${q}%,last_name.ilike.%${q}%,phone.ilike.%${q}%`)
      .order("last_name")
      .limit(15);
    results = data ?? [];
  }

  const canEdit = can.manageServices.includes(profile.role);
  const list = (present ?? []).map((p) => {
    const m = Array.isArray(p.members) ? p.members[0] : p.members;
    return {
      id: p.id,
      name: m ? `${m.first_name} ${m.last_name}` : (p.guest_name ?? "Guest"),
      kind: !m ? ("guest" as const) : m.membership_status === "visitor" ? ("visitor" as const) : ("member" as const),
      at: p.check_in_at as string | null,
    };
  });
  const members = list.filter((p) => p.kind === "member").length;
  const newcomers = list.length - members;

  return (
    <>
      <PageHeader
        back={{ href: "/admin/attendance", label: "Attendance & Services" }}
        title={session.title}
        description={formatShortDate(session.session_date)}
        action={
          <Link href="/admin/members/new" className={buttonClass("secondary")}>
            <UserPlus className="h-4 w-4" aria-hidden />
            Register a visitor
          </Link>
        }
      />
      <Flash error={firstParam(sp.error)} notice={firstParam(sp.notice)} />

      <div className="mb-6 grid grid-cols-3 gap-3 sm:gap-4">
        <Count label="Checked in" value={list.length} strong />
        <Count label="Members" value={members} />
        <Count label="Visitors & guests" value={newcomers} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          {canEdit && (
            <Card title="Check someone in" description="Search the directory by name or phone number.">
              <form role="search" className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
                  <input
                    type="search"
                    name="q"
                    defaultValue={q}
                    placeholder="Search by name or phone"
                    aria-label="Search members"
                    autoFocus
                    className="h-11 w-full rounded-lg border border-border bg-surface pl-9 pr-3 text-sm text-foreground placeholder:text-muted focus:border-accent-dark focus:bg-card focus:outline-none focus:ring-2 focus:ring-accent/60"
                  />
                </div>
                <button type="submit" className={buttonClass("primary")}>
                  Search
                </button>
              </form>

              {q && (
                <ul className="mt-4 divide-y divide-border rounded-lg border border-border">
                  {results.length === 0 && (
                    <li className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm text-muted">
                      No one found for “{q}”.
                      <Link href="/admin/members/new" className="font-semibold text-accent-ink hover:text-foreground">
                        Register them
                      </Link>
                    </li>
                  )}
                  {results.map((m) => (
                    <li key={m.id} className="flex items-center gap-3 px-4 py-2.5">
                      <Avatar name={`${m.first_name} ${m.last_name}`} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-foreground">
                          {m.first_name} {m.last_name}
                        </span>
                        {m.phone && <span className="block text-xs text-muted">{m.phone}</span>}
                      </span>
                      {checkedInIds.has(m.id) ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-success">
                          <Check className="h-4 w-4" aria-hidden />
                          Checked in
                        </span>
                      ) : (
                        <form action={checkIn}>
                          <input type="hidden" name="session_id" value={id} />
                          <input type="hidden" name="member_id" value={m.id} />
                          <input type="hidden" name="q" value={q} />
                          <SubmitButton size="sm">
                            <UserRoundCheck className="h-3.5 w-3.5" aria-hidden />
                            Check in
                          </SubmitButton>
                        </form>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}

          <Card title={`Checked in (${list.length})`} flush>
            {list.length === 0 ? (
              <EmptyState icon={Users} text="No one checked in yet." />
            ) : (
              <ul className="divide-y divide-border">
                {list.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 px-5 py-2.5">
                    <Avatar name={p.name} guest={p.kind !== "member"} />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold text-foreground">{p.name}</span>
                        {p.kind === "visitor" && <Badge tone="accent">Visitor</Badge>}
                        {p.kind === "guest" && <Badge tone="accent">Guest</Badge>}
                      </span>
                      {p.at && (
                        <span className="block text-xs text-muted">
                          {new Date(p.at).toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos" })}
                        </span>
                      )}
                    </span>
                    {canEdit && (
                      <form action={undoCheckIn}>
                        <input type="hidden" name="session_id" value={id} />
                        <input type="hidden" name="record_id" value={p.id} />
                        <button
                          type="submit"
                          aria-label={`Undo check-in for ${p.name}`}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-muted hover:bg-danger/5 hover:text-danger"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden />
                          Undo
                        </button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        {canEdit && (
          <div className="space-y-6">
            <Card title="Add a guest" description="For someone not in the directory. Only their name is kept.">
              <form action={guestCheckIn} className="space-y-4">
                <input type="hidden" name="session_id" value={id} />
                <Field label="Guest name" name="guest_name" required />
                <SubmitButton>
                  <UserPlus className="h-4 w-4" aria-hidden />
                  Add guest
                </SubmitButton>
              </form>
            </Card>

            <Card title="Service details">
              <form action={updateSession} className="space-y-4">
                <input type="hidden" name="id" value={id} />
                <Field label="Name" name="title" required defaultValue={session.title} />
                <SelectField
                  label="Type"
                  name="category"
                  defaultValue={session.category}
                  options={[
                    { value: "service", label: "Sunday service" },
                    { value: "midweek", label: "Midweek service" },
                    { value: "special", label: "Special programme" },
                  ]}
                />
                <Field label="Date" name="session_date" type="date" required defaultValue={session.session_date} />
                <SubmitButton variant="secondary">
                  <Save className="h-4 w-4" aria-hidden />
                  Save changes
                </SubmitButton>
              </form>
            </Card>

            <Card
              title="Delete this service"
              description={
                list.length > 0
                  ? `Its ${list.length.toLocaleString("en-GB")} check-in${list.length === 1 ? "" : "s"} are deleted with it.`
                  : "No one is checked in yet."
              }
            >
              <form action={deleteSession}>
                <input type="hidden" name="id" value={id} />
                <ConfirmButton
                  question={
                    list.length > 0
                      ? `Delete “${session.title}” and its ${list.length} check-in${list.length === 1 ? "" : "s"}? This cannot be undone.`
                      : `Delete “${session.title}”? This cannot be undone.`
                  }
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                  Delete service
                </ConfirmButton>
              </form>
            </Card>
          </div>
        )}
      </div>
    </>
  );
}

function Count({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className={`rounded-xl border p-4 ${strong ? "border-navy bg-navy text-white" : "border-border bg-card"}`}>
      <p className={`text-2xl font-bold sm:text-3xl ${strong ? "text-white" : "text-foreground"}`}>{value.toLocaleString("en-GB")}</p>
      <p className={`mt-0.5 text-xs sm:text-sm ${strong ? "text-white/70" : "text-muted"}`}>{label}</p>
    </div>
  );
}
