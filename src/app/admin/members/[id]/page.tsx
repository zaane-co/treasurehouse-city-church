import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { Cake, CalendarCheck, Lock, Mail, MailCheck, MailX, MapPin, Pencil, Phone, Plus, UserRound, UsersRound } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/permissions";
import { firstParam, formatShortDate } from "@/lib/format";
import { addToGroup, savePastoralNotes, updateMemberStatus } from "../actions";
import { StatusPill } from "../status";
import { Milestones } from "./Milestones";
import { Card, EmptyState, Flash, PageHeader, SelectField, SubmitButton, TextAreaField, buttonClass } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Member" };

function Detail({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface text-muted">
        <Icon className="h-4 w-4" aria-hidden />
      </span>
      <div className="min-w-0">
        <dt className="text-xs font-medium text-muted">{label}</dt>
        <dd className="mt-0.5 break-words text-sm text-foreground">
          {value || <span className="text-muted">Not provided</span>}
        </dd>
      </div>
    </div>
  );
}

export default async function MemberPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const profile = await requireAccess("/admin/members");
  const { id } = await params;
  const sp = await searchParams;
  const db = await createClient();

  const { data: member } = await db
    .from("members")
    .select("*")
    .eq("id", id)
    .eq("organization_id", profile.organizationId)
    .maybeSingle();
  if (!member) notFound();

  const canManage = can.manageMembers.includes(profile.role);
  const canNotes = can.pastoralNotes.includes(profile.role);

  const [{ data: memberships }, { data: allGroups }, { data: attendance }, { data: notes }, { data: milestones, error: milestonesError }] = await Promise.all([
    db.from("group_memberships").select("membership_role, groups(id, name)").eq("member_id", id).is("ended_at", null),
    canManage
      ? db.from("groups").select("id, name").eq("organization_id", profile.organizationId).eq("is_active", true).order("name")
      : Promise.resolve({ data: [] }),
    db
      .from("attendance_records")
      .select("status, check_in_at, attendance_sessions(title, session_date)")
      .eq("member_id", id)
      .order("created_at", { ascending: false })
      .limit(8),
    canNotes
      ? db.from("member_pastoral_notes").select("notes").eq("member_id", id).maybeSingle()
      : Promise.resolve({ data: null }),
    db.from("member_milestones").select("kind, achieved_on").eq("member_id", id),
  ]);

  const address = [member.address_line_1, member.city, member.region, member.country].filter(Boolean).join(", ");
  const fullName = `${member.first_name} ${member.last_name}`;
  const initials = `${member.first_name?.[0] ?? ""}${member.last_name?.[0] ?? ""}`.toUpperCase();
  const groupList = (memberships ?? [])
    .map((m) => ({ role: m.membership_role, group: Array.isArray(m.groups) ? m.groups[0] : m.groups }))
    .filter((m) => m.group);
  const joinedGroupIds = new Set(groupList.map((m) => m.group!.id));
  const addable = (allGroups ?? []).filter((g) => !joinedGroupIds.has(g.id));
  const visits = attendance ?? [];

  return (
    <>
      <PageHeader
        back={{ href: "/admin/members", label: "Members" }}
        title={fullName}
        action={
          canManage ? (
            <Link href={`/admin/members/${id}/edit`} className={buttonClass("secondary")}>
              <Pencil className="h-4 w-4" aria-hidden />
              Edit details
            </Link>
          ) : undefined
        }
      />
      <Flash error={firstParam(sp.error)} notice={firstParam(sp.notice)} />

      <section className="mb-6 overflow-hidden rounded-xl border border-border bg-card">
        <div className="h-16 bg-navy" aria-hidden />
        <div className="flex flex-col gap-4 px-5 pb-5 sm:flex-row sm:items-end">
          <span className="-mt-8 flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border-4 border-card bg-accent text-2xl font-bold text-accent-foreground">
            {initials || "?"}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-foreground">
                {fullName}
                {member.preferred_name && <span className="font-normal text-muted"> ({member.preferred_name})</span>}
              </h2>
              <StatusPill status={member.membership_status} />
            </div>
            <p className="mt-0.5 text-sm text-muted">
              {member.join_date ? `Joined ${formatShortDate(member.join_date)}` : "Join date not recorded"}
              {member.self_updated_at && (
                <span className="font-medium text-accent-ink"> · Updated by the member {formatShortDate(member.self_updated_at)}</span>
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {member.phone && (
              <a
                href={`tel:${member.phone.replace(/[^\d+]/g, "")}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-foreground hover:bg-surface"
              >
                <Phone className="h-4 w-4 text-muted" aria-hidden />
                Call
              </a>
            )}
            {member.email && (
              <a
                href={`mailto:${member.email}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-foreground hover:bg-surface"
              >
                <Mail className="h-4 w-4 text-muted" aria-hidden />
                Email
              </a>
            )}
          </div>
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card title="Profile">
            <dl className="grid gap-5 sm:grid-cols-2">
              <Detail icon={Phone} label="Phone" value={member.phone} />
              <Detail icon={Mail} label="Email" value={member.email} />
              <Detail icon={Cake} label="Date of birth" value={member.date_of_birth && formatShortDate(member.date_of_birth)} />
              <Detail icon={MapPin} label="Address" value={address} />
              <Detail
                icon={member.email_opt_in ? MailCheck : MailX}
                label="Church emails"
                value={member.email_opt_in ? "Happy to receive them" : "Opted out"}
              />
              <Detail icon={UserRound} label="Preferred name" value={member.preferred_name} />
            </dl>
          </Card>

          <Card title="Spiritual milestones" description="The member can see these in their app, and can't change them." flush>
            {milestonesError ? (
              <p className="px-5 py-4 text-sm text-muted">The milestones couldn&apos;t be loaded. Refresh the page to try again.</p>
            ) : (
              <Milestones memberId={member.id} rows={milestones ?? []} canRecord={canManage} />
            )}
          </Card>

          <Card title="Recent attendance" description={visits.length > 0 ? `Last ${visits.length} check-ins.` : undefined} flush>
            {visits.length === 0 ? (
              <EmptyState icon={CalendarCheck} text="No attendance recorded yet." />
            ) : (
              <ul className="divide-y divide-border">
                {visits.map((a, i) => {
                  const s = Array.isArray(a.attendance_sessions) ? a.attendance_sessions[0] : a.attendance_sessions;
                  return (
                    <li key={i} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                      <span className="h-2 w-2 shrink-0 rounded-full bg-success" aria-hidden />
                      <span className="min-w-0 flex-1 truncate text-foreground">{s?.title}</span>
                      <span className="shrink-0 text-muted">{formatShortDate(s?.session_date)}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {canNotes && (
            <Card
              title="Pastoral notes"
              description={
                <span className="inline-flex items-center gap-1">
                  <Lock className="h-3.5 w-3.5" aria-hidden />
                  Private. Only pastoral staff can see these.
                </span>
              }
            >
              <form action={savePastoralNotes} className="space-y-3">
                <input type="hidden" name="id" value={member.id} />
                <TextAreaField label="Notes" name="pastoral_notes" rows={5} defaultValue={notes?.notes ?? ""} />
                <SubmitButton variant="secondary">Save notes</SubmitButton>
              </form>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          {canManage && (
            <Card title="Membership status">
              <form action={updateMemberStatus} className="flex items-end gap-3">
                <input type="hidden" name="id" value={member.id} />
                <div className="flex-1">
                  <SelectField
                    label="Status"
                    name="membership_status"
                    defaultValue={member.membership_status}
                    options={[
                      { value: "active", label: "Active" },
                      { value: "visitor", label: "Visitor" },
                      { value: "inactive", label: "Inactive" },
                      { value: "transferred", label: "Transferred" },
                      { value: "deceased", label: "Deceased" },
                    ]}
                  />
                </div>
                <SubmitButton variant="secondary">Update</SubmitButton>
              </form>
            </Card>
          )}

          <Card title="Groups">
            {groupList.length === 0 ? (
              <p className="flex items-center gap-2 text-sm text-muted">
                <UsersRound className="h-4 w-4" aria-hidden />
                Not in any group yet.
              </p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {groupList.map((m) => (
                  <li key={m.group!.id}>
                    <Link
                      href="/admin/groups"
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-sm font-medium text-foreground hover:border-accent-dark"
                    >
                      {m.group!.name}
                      {m.role && m.role !== "member" && <span className="text-xs capitalize text-muted">· {m.role}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {canManage && addable.length > 0 && (
              <form action={addToGroup} className="mt-5 flex items-end gap-3 border-t border-border pt-5">
                <input type="hidden" name="member_id" value={member.id} />
                <div className="min-w-0 flex-1">
                  <SelectField
                    label="Add to group"
                    name="group_id"
                    required
                    placeholder="Choose a group"
                    options={addable.map((g) => ({ value: g.id, label: g.name }))}
                  />
                </div>
                <SubmitButton variant="secondary">
                  <Plus className="h-4 w-4" aria-hidden />
                  Add
                </SubmitButton>
              </form>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
