import type { Metadata } from "next";
import Link from "next/link";
import { Clock, Crown, MapPin, Plus, UsersRound, X } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/permissions";
import { firstParam } from "@/lib/format";
import { createGroup, removeFromGroup } from "./actions";
import { GroupFields } from "./GroupFields";
import { Badge, Card, EmptyState, Flash, PageHeader, SubmitButton } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Groups" };

type Membership = {
  id: string;
  ended_at: string | null;
  members: { id: string; first_name: string; last_name: string } | { id: string; first_name: string; last_name: string }[] | null;
};

const categoryLabels: Record<string, string> = {
  department: "Department",
  ministry: "Ministry",
  cell: "Cell group",
  team: "Service team",
};

/** Members shown before the rest fold behind "Show all". */
const PREVIEW = 6;

function initials(first: string, last: string) {
  return `${first?.[0] ?? ""}${last?.[0] ?? ""}`.toUpperCase() || "?";
}

export default async function GroupsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const profile = await requireAccess("/admin/groups");
  const params = await searchParams;
  const db = await createClient();
  const canManage = can.manageGroups.includes(profile.role);

  const [{ data: groups }, { data: people }] = await Promise.all([
    db
      .from("groups")
      .select(
        "id, name, category, description, meeting_day, meeting_time, location, members!leader_member_id(first_name, last_name), group_memberships(id, ended_at, members(id, first_name, last_name))"
      )
      .eq("organization_id", profile.organizationId)
      .eq("is_active", true)
      .order("name"),
    canManage
      ? db
          .from("members")
          .select("id, first_name, last_name")
          .eq("organization_id", profile.organizationId)
          .eq("membership_status", "active")
          .order("last_name")
          .limit(300)
      : Promise.resolve({ data: [] }),
  ]);

  const list = groups ?? [];
  const { data: closed } = canManage
    ? await db
        .from("groups")
        .select("id, name")
        .eq("organization_id", profile.organizationId)
        .eq("is_active", false)
        .order("name")
    : { data: [] as { id: string; name: string }[] };

  return (
    <>
      <PageHeader
        title="Groups"
        description="Departments, ministries, cell groups and teams. Add people from their member profile."
      />
      <Flash error={firstParam(params.error)} notice={firstParam(params.notice)} />

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          {list.length === 0 ? (
            <Card flush>
              <EmptyState
                icon={UsersRound}
                title="No groups yet"
                text={canManage ? "Create the first department or cell group." : "Groups will show here once they are set up."}
              />
            </Card>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {list.map((g) => {
                const leader = Array.isArray(g.members) ? g.members[0] : g.members;
                const active = (g.group_memberships as Membership[])
                  .filter((m) => !m.ended_at)
                  .map((gm) => ({ id: gm.id, member: Array.isArray(gm.members) ? gm.members[0] : gm.members }))
                  .filter((gm): gm is { id: string; member: { id: string; first_name: string; last_name: string } } => !!gm.member);
                const when = [g.meeting_day, g.meeting_time].filter(Boolean).join(", ");
                const shown = active.slice(0, PREVIEW);
                const rest = active.slice(PREVIEW);

                const row = (gm: (typeof active)[number]) => (
                  <li key={gm.id} className="group/row flex items-center gap-2.5 py-1.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent/60 text-[11px] font-bold text-accent-foreground">
                      {initials(gm.member.first_name, gm.member.last_name)}
                    </span>
                    <Link
                      href={`/admin/members/${gm.member.id}`}
                      className="min-w-0 flex-1 truncate text-sm text-foreground hover:text-accent-ink"
                    >
                      {gm.member.first_name} {gm.member.last_name}
                    </Link>
                    {canManage && (
                      <form action={removeFromGroup}>
                        <input type="hidden" name="membership_id" value={gm.id} />
                        <button
                          type="submit"
                          aria-label={`Remove ${gm.member.first_name} ${gm.member.last_name} from ${g.name}`}
                          className="rounded-md p-1 text-muted opacity-60 hover:bg-danger/5 hover:text-danger hover:opacity-100 focus-visible:opacity-100"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden />
                        </button>
                      </form>
                    )}
                  </li>
                );

                return (
                  <section key={g.id} className="flex flex-col rounded-xl border border-border bg-card p-5 shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="truncate text-base font-semibold text-foreground">
                          {canManage ? (
                            <Link href={`/admin/groups/${g.id}`} className="hover:text-accent-ink hover:underline">
                              {g.name}
                            </Link>
                          ) : (
                            g.name
                          )}
                        </h2>
                        {g.description && <p className="mt-0.5 line-clamp-2 text-sm text-muted">{g.description}</p>}
                      </div>
                      <Badge tone="neutral">{categoryLabels[g.category] ?? g.category.replace("_", " ")}</Badge>
                    </div>

                    <dl className="mt-4 space-y-1.5 text-sm">
                      <div className="flex items-center gap-2">
                        <dt className="sr-only">Leader</dt>
                        <Crown className="h-4 w-4 shrink-0 text-accent-ink" aria-hidden />
                        <dd className={leader ? "font-medium text-foreground" : "text-muted"}>
                          {leader ? `${leader.first_name} ${leader.last_name}` : "No leader yet"}
                        </dd>
                      </div>
                      {when && (
                        <div className="flex items-center gap-2 text-muted">
                          <dt className="sr-only">Meets</dt>
                          <Clock className="h-4 w-4 shrink-0" aria-hidden />
                          <dd>{when}</dd>
                        </div>
                      )}
                      {g.location && (
                        <div className="flex items-center gap-2 text-muted">
                          <dt className="sr-only">Location</dt>
                          <MapPin className="h-4 w-4 shrink-0" aria-hidden />
                          <dd>{g.location}</dd>
                        </div>
                      )}
                    </dl>

                    <div className="mt-4 border-t border-border pt-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                        {active.length} {active.length === 1 ? "member" : "members"}
                      </p>
                      {active.length === 0 ? (
                        <p className="mt-2 text-sm text-muted">Add people from their member profile.</p>
                      ) : (
                        <>
                          <ul className="mt-1.5">{shown.map(row)}</ul>
                          {rest.length > 0 && (
                            <details className="group/more">
                              <summary className="mt-1 cursor-pointer list-none text-xs font-semibold text-accent-ink hover:text-foreground">
                                <span className="group-open/more:hidden">Show {rest.length} more</span>
                                <span className="hidden group-open/more:inline">Show fewer</span>
                              </summary>
                              <ul>{rest.map(row)}</ul>
                            </details>
                          )}
                        </>
                      )}
                    </div>
                  </section>
                );
              })}
            </div>
          )}

          {(closed ?? []).length > 0 && (
            <details className="mt-6 rounded-xl border border-border bg-card p-5 text-sm">
              <summary className="cursor-pointer font-semibold text-foreground">Closed groups ({(closed ?? []).length})</summary>
              <ul className="mt-3 flex flex-wrap gap-2">
                {(closed ?? []).map((c) => (
                  <li key={c.id}>
                    <Link href={`/admin/groups/${c.id}`} className="rounded-lg border border-border px-3 py-1.5 text-muted hover:text-foreground">
                      {c.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>

        {canManage && (
          <Card title="New group" description="People join from their member profile.">
            <form action={createGroup} className="space-y-4">
              <GroupFields people={people ?? []} />
              <SubmitButton>
                <Plus className="h-4 w-4" aria-hidden />
                Create group
              </SubmitButton>
            </form>
          </Card>
        )}
      </div>
    </>
  );
}
