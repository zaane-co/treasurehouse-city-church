import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Trash2 } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/permissions";
import { firstParam } from "@/lib/format";
import { isFormType, parseQuestions } from "@/lib/intake";
import { Flash } from "@/components/admin/ui";
import { deleteForm, updateForm } from "../../actions";
import { FormEditor } from "../../FormEditor";
import { toLagosLocal } from "../../bits";

export const metadata: Metadata = { title: "Edit form" };

export default async function EditFormPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const profile = await requireAccess("/admin/forms");
  if (!can.manageForms.includes(profile.role)) redirect("/admin/forms");
  const { id } = await params;
  const query = await searchParams;

  const db = await createClient();
  const { data: form } = await db
    .from("intake_forms")
    .select("id, title, description, form_type, questions, closes_at")
    .eq("id", id)
    .eq("organization_id", profile.organizationId)
    .maybeSingle();
  if (!form) notFound();

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <Link href={`/admin/forms/${form.id}`} className="inline-flex items-center gap-1 text-sm text-muted hover:text-foreground">
          <ArrowLeft className="h-4 w-4" aria-hidden />
          {form.title}
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-foreground">Edit form</h1>
        <p className="mt-1 text-sm text-muted">Changes show on the form straight away. The link and QR code stay the same.</p>
      </div>
      <Flash error={firstParam(query.error)} notice={firstParam(query.notice)} />
      <FormEditor
        action={updateForm}
        submitLabel="Save changes"
        defaults={{
          id: form.id,
          title: form.title,
          description: form.description,
          form_type: isFormType(form.form_type) ? form.form_type : "visitor",
          closes_at_local: toLagosLocal(form.closes_at),
          questions: parseQuestions(form.questions),
        }}
      />

      <section className="rounded-xl border border-danger/30 bg-card p-5">
        <h2 className="font-semibold text-foreground">Delete form</h2>
        <p className="mt-1 text-sm text-muted">Only a form with no entries can be deleted. To stop new entries, unpublish it instead.</p>
        <form action={deleteForm} className="mt-3">
          <input type="hidden" name="id" value={form.id} />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg border border-danger/40 px-4 py-2 text-sm font-semibold text-danger hover:bg-danger/5"
          >
            <Trash2 className="h-4 w-4" aria-hidden />
            Delete form
          </button>
        </form>
      </section>
    </div>
  );
}
