import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Save } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/permissions";
import { firstParam } from "@/lib/format";
import { updateMember } from "../../actions";
import { MemberFields } from "../../MemberFields";
import { Flash, PageHeader, SubmitButton, buttonClass } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Edit member" };

export default async function EditMemberPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const profile = await requireAccess("/admin/members");
  const { id } = await params;
  const sp = await searchParams;
  if (!can.manageMembers.includes(profile.role)) redirect(`/admin/members/${id}`);
  const db = await createClient();

  const [{ data: member }, { data: branches }] = await Promise.all([
    db
      .from("members")
      .select(
        "id, first_name, last_name, preferred_name, date_of_birth, phone, email, address_line_1, city, region, country, join_date, branch_id, email_opt_in"
      )
      .eq("id", id)
      .eq("organization_id", profile.organizationId)
      .maybeSingle(),
    db.from("branches").select("id, name").eq("organization_id", profile.organizationId).order("name"),
  ]);
  if (!member) notFound();

  return (
    <>
      <PageHeader
        back={{ href: `/admin/members/${id}`, label: `${member.first_name} ${member.last_name}` }}
        title="Edit details"
        description="Status, groups, milestones and pastoral notes are changed on the member's page."
      />
      <Flash error={firstParam(sp.error)} />

      <form action={updateMember} className="mx-auto max-w-4xl space-y-6">
        <input type="hidden" name="id" value={member.id} />
        <MemberFields values={member} branches={branches ?? []} />

        <div className="flex items-center justify-end gap-3 border-t border-border pt-5">
          <Link href={`/admin/members/${id}`} className={buttonClass("ghost")}>
            Cancel
          </Link>
          <SubmitButton>
            <Save className="h-4 w-4" aria-hidden />
            Save details
          </SubmitButton>
        </div>
      </form>
    </>
  );
}
