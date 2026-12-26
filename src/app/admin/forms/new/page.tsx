import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { firstParam } from "@/lib/format";
import { Flash } from "@/components/admin/ui";
import { createForm } from "../actions";
import { FormEditor } from "../FormEditor";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "New form" };

export default async function NewFormPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const profile = await requireAccess("/admin/forms");
  if (!can.manageForms.includes(profile.role)) redirect("/admin/forms");
  const params = await searchParams;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <Link href="/admin/forms" className="inline-flex items-center gap-1 text-sm text-muted hover:text-foreground">
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Forms
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-foreground">New form</h1>
        <p className="mt-1 text-sm text-muted">
          Once it&apos;s saved you&apos;ll get a link and a QR code to share. Entries wait for your review before they join Members.
        </p>
      </div>
      <Flash error={firstParam(params.error)} notice={firstParam(params.notice)} />
      <FormEditor action={createForm} submitLabel="Create form" defaults={{}} showPublish />
    </div>
  );
}
