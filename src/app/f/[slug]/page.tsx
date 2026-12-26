import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { supabaseConfigured } from "@/lib/auth";
import { formState, parseQuestions } from "@/lib/intake";
import { site } from "@/lib/site";
import { IntakeForm } from "./IntakeForm";

// Always read the form fresh: it can be unpublished or edited at any moment.
export const dynamic = "force-dynamic";

const loadForm = cache(async (slug: string) => {
  if (!supabaseConfigured || !/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  // Visitors aren't signed in: public_intake_form() shows a published form's questions and
  // nothing of a draft beyond its title.
  const supabase = await createClient();
  const { data } = await supabase.rpc("public_intake_form", { p_slug: slug });
  return (data ?? null) as {
    slug: string;
    title: string;
    description: string | null;
    form_type: string;
    questions: unknown;
    is_published: boolean;
    closes_at: string | null;
  } | null;
});

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const form = await loadForm((await params).slug);
  return {
    title: form && form.is_published ? form.title : "Form",
    robots: { index: false, follow: false },
  };
}

export default async function PublicFormPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { slug } = await params;
  const query = await searchParams;
  const form = await loadForm(slug);
  const state = form ? formState(form) : "draft";
  if (!form || state === "draft") notFound();

  const kiosk = query.mode === "kiosk";

  return (
    <main className="flex-1 bg-surface">
      <div className="mx-auto w-full max-w-xl px-4 py-8 sm:py-12">
        <div className="mb-6 text-center">
          <Image src="/logo-black.png" alt={site.name} width={2050} height={218} className="mx-auto h-6 w-auto" priority />
          <h1 className="mt-6 text-2xl font-bold text-foreground sm:text-3xl">{form.title}</h1>
          {form.description && <p className="mx-auto mt-2 max-w-md whitespace-pre-line text-muted">{form.description}</p>}
        </div>

        {state === "closed" ? (
          <div className="rounded-2xl border border-border bg-white p-8 text-center shadow-sm">
            <h2 className="text-lg font-semibold text-foreground">This form is closed</h2>
            <p className="mt-2 text-muted">It&apos;s no longer taking entries. Please speak to someone at the welcome desk.</p>
          </div>
        ) : (
          <IntakeForm slug={form.slug} formType={form.form_type} questions={parseQuestions(form.questions)} kiosk={kiosk} />
        )}

        <p className="mt-8 text-center text-xs text-muted">{site.name}</p>
      </div>
    </main>
  );
}
