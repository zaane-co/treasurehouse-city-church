import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardList, Lock, UserPlus } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { firstParam } from "@/lib/format";
import { createMember } from "../actions";
import { Card, Field, Flash, PageHeader, SelectField, SubmitButton, TextAreaField, buttonClass } from "@/components/admin/ui";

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
        <Card title="Personal details">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="First name" name="first_name" required autoComplete="off" />
            <Field label="Last name" name="last_name" required autoComplete="off" />
            <Field label="Preferred name" name="preferred_name" hint="what they like to be called" />
            <Field label="Date of birth" name="date_of_birth" type="date" />
            <Field label="Phone" name="phone" type="tel" placeholder="0803 000 0000" />
            <Field label="Email" name="email" type="email" />
          </div>
        </Card>

        <Card title="Address">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <Field label="Street address" name="address_line_1" />
            </div>
            <Field label="City or area" name="city" />
            <Field label="State" name="region" />
            <Field label="Country" name="country" defaultValue="Nigeria" />
          </div>
        </Card>

        <Card title="Church details">
          <div className="grid gap-4 md:grid-cols-2">
            <SelectField
              label="Status"
              name="membership_status"
              defaultValue="active"
              options={[
                { value: "active", label: "Active member" },
                { value: "visitor", label: "Visitor" },
                { value: "inactive", label: "Inactive" },
                { value: "transferred", label: "Transferred" },
              ]}
            />
            <Field label="Date joined" name="join_date" type="date" />
          </div>
          <label className="mt-4 flex items-start gap-3 rounded-lg border border-border bg-surface/60 p-3 text-sm">
            <input type="checkbox" name="email_opt_in" defaultChecked className="mt-0.5 h-4 w-4 accent-navy" />
            <span>
              <span className="block font-medium text-foreground">Happy to receive church emails</span>
              <span className="block text-xs text-muted">Untick if they would rather not hear from us by email.</span>
            </span>
          </label>
        </Card>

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
