import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Archive, ArchiveRestore, Save, Trash2 } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/permissions";
import { firstParam } from "@/lib/format";
import { deleteGroup, setGroupActive, updateGroup } from "../actions";
import { GroupFields } from "../GroupFields";
import { Badge, Card, ConfirmButton, Flash, PageHeader, SubmitButton } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Group" };

export default async function GroupPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const profile = await requireAccess("/admin/groups");
  const { id } = await params;
  const sp = await searchParams;
  const db = await createClient();
  const canManage = can.manageGroups.includes(profile.role);

  const { data: group } = await db
    .from("groups")
    .select("id, name, category, description, meeting_day, meeting_time, location, leader_member_id, is_active")
    .eq("id", id)
    .eq("organization_id", profile.organizationId)
    .maybeSingle();
  if (!group) notFound();

  const [{ data: people }, { data: leader }, { count: everCount }, { count: nowCount }] = await Promise.all([
    db
      .from("members")
      .select("id, first_name, last_name")
      .eq("organization_id", profile.organizationId)
      .eq("membership_status", "active")
      .order("last_name")
      .limit(300),
    group.leader_member_id
      ? db.from("members").select("id, first_name, last_name").eq("id", group.leader_member_id).maybeSingle()
      : Promise.resolve({ data: null }),
    db.from("group_memberships").select("id", { count: "exact", head: true }).eq("group_id", id),
    db.from("group_memberships").select("id", { count: "exact", head: true }).eq("group_id", id).is("ended_at", null),
  ]);

  // The current leader stays in the list even if they are no longer active.
  const choices = [...(people ?? [])];
  if (leader && !choices.some((p) => p.id === leader.id)) choices.unshift(leader);
  const hasHistory = (everCount ?? 0) > 0;

  return (
    <>
      <PageHeader
        back={{ href: "/admin/groups", label: "Groups" }}
        title={group.name}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            {(nowCount ?? 0).toLocaleString("en-GB")} {nowCount === 1 ? "member" : "members"}
            {!group.is_active && <Badge tone="warning">Closed</Badge>}
          </span>
        }
      />
      <Flash error={firstParam(sp.error)} notice={firstParam(sp.notice)} />

      {!canManage ? (
        <p className="text-sm text-muted">Only staff who manage groups can change this one.</p>
      ) : (
        <div className="grid max-w-5xl gap-6 lg:grid-cols-2">
          <Card title="Group details">
            <form action={updateGroup} className="space-y-4">
              <input type="hidden" name="id" value={group.id} />
              <GroupFields
                people={choices}
                values={{
                  name: group.name,
                  category: group.category,
                  description: group.description ?? "",
                  leaderId: group.leader_member_id ?? "",
                  meetingDay: group.meeting_day ?? "",
                  meetingTime: group.meeting_time ?? "",
                  location: group.location ?? "",
                }}
              />
              <SubmitButton variant="secondary">
                <Save className="h-4 w-4" aria-hidden />
                Save changes
              </SubmitButton>
            </form>
          </Card>

          <div className="space-y-6">
            <Card
              title={group.is_active ? "Close this group" : "Open this group again"}
              description={
                group.is_active
                  ? "It leaves the groups list and the member app. Who was in it, and when, is kept."
                  : "It comes back to the groups list and the member app, with its members."
              }
            >
              <form action={setGroupActive}>
                <input type="hidden" name="id" value={group.id} />
                <input type="hidden" name="active" value={group.is_active ? "false" : "true"} />
                {group.is_active ? (
                  <ConfirmButton variant="secondary" question={`Close “${group.name}”?`}>
                    <Archive className="h-4 w-4" aria-hidden />
                    Close group
                  </ConfirmButton>
                ) : (
                  <SubmitButton variant="secondary">
                    <ArchiveRestore className="h-4 w-4" aria-hidden />
                    Open again
                  </SubmitButton>
                )}
              </form>
            </Card>

            <Card
              title="Delete this group"
              description={
                hasHistory
                  ? "People have been in this group, so it can only be closed. That keeps their history."
                  : "No one has ever been in it, so it can be deleted for good."
              }
            >
              {!hasHistory && (
                <form action={deleteGroup}>
                  <input type="hidden" name="id" value={group.id} />
                  <ConfirmButton question={`Delete “${group.name}”? This cannot be undone.`}>
                    <Trash2 className="h-4 w-4" aria-hidden />
                    Delete group
                  </ConfirmButton>
                </form>
              )}
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
