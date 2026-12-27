import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardList, Lock, UserPlus } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { firstParam } from "@/lib/format";
import { createMember } from "../actions";
import { MemberFields } from "../MemberFields";
import { Card, Flash, PageHeader, SubmitButton, TextAreaField, buttonClass } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Add member" };

export default async function NewMemberPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const profile = await requireAccess("/admin/members");
  const params = await searchParams;
  const canForms = can.manageForms.includes(profile.role);

  return (
    <>
      <PageHeader
        back={{ href: "/admin/members", label: "Members" }}
        title="Add member"
        description="Register a member or a first-time visitor. Only first and last name are required."
      />
      <Flash error={firstParam(params.error)} />

      {canForms && (
        <div className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm">
          <ClipboardList className="h-4 w-4 shrink-0 text-accent-ink" aria-hidden />
          <p className="flex-1 text-muted">Registering many people at once? Share a form and review the entries.</p>
          <Link href="/admin/forms" className="font-semibold text-accent-ink hover:text-foreground">
            Go to Forms
          </Link>
        </div>
      )}

      <form action={createMember} className="mx-auto max-w-4xl space-y-6">
        <MemberFields withStatus />

        {can.pastoralNotes.includes(profile.role) && (
          <Card
            title="Pastoral notes"
            description={
              <span className="inline-flex items-center gap-1">
                <Lock className="h-3.5 w-3.5" aria-hidden />
                Private. Only pastoral staff can see these.
              </span>
            }
          >
            <TextAreaField label="Notes" name="pastoral_notes" rows={3} />
          </Card>
        )}

        <div className="flex items-center justify-end gap-3 border-t border-border pt-5">
          <Link href="/admin/members" className={buttonClass("ghost")}>
            Cancel
          </Link>
          <SubmitButton>
            <UserPlus className="h-4 w-4" aria-hidden />
            Save member
          </SubmitButton>
        </div>
      </form>
    </>
  );
}
