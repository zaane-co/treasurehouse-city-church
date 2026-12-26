import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ClipboardList, Plus } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/permissions";
import { firstParam, formatShortDate } from "@/lib/format";
import { formState, formTypeLabels, isFormType } from "@/lib/intake";
import { Flash } from "@/components/admin/ui";
import { FormStateBadge } from "./bits";

export const metadata: Metadata = { title: "Forms" };

export default async function FormsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const profile = await requireAccess("/admin/forms");
  const params = await searchParams;
  const db = await createClient();
  const canManage = can.manageForms.includes(profile.role);

  const [{ data: forms }, { data: entries }] = await Promise.all([
    db
      .from("intake_forms")
      .select("id, title, form_type, is_published, closes_at, created_at")
      .eq("organization_id", profile.organizationId)
      .order("created_at", { ascending: false }),
    db.from("intake_submissions").select("form_id, status").eq("organization_id", profile.organizationId),
  ]);

  const counts = new Map<string, { total: number; pending: number }>();
  for (const e of entries ?? []) {
    const c = counts.get(e.form_id) ?? { total: 0, pending: 0 };
    c.total++;
    if (e.status === "pending") c.pending++;
    counts.set(e.form_id, c);
  }
  const waiting = [...counts.values()].reduce((n, c) => n + c.pending, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Forms</h1>
          <p className="mt-1 text-sm text-muted">
            Share a link or QR code to collect details from visitors, new converts and members.
            {waiting > 0 && (
              <>
                {" "}
                <span className="font-semibold text-accent-ink">{waiting} waiting for review.</span>
              </>
            )}
          </p>
        </div>
        {canManage && (
          <Link
            href="/admin/forms/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy/90"
          >
            <Plus className="h-4 w-4" aria-hidden />
            New form
          </Link>
        )}
      </div>

      <Flash error={firstParam(params.error)} notice={firstParam(params.notice)} />

      {(forms ?? []).length === 0 ? (
        <section className="flex flex-col items-center justify-center gap-3 rounded-xl border border-border bg-card px-6 py-16 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-surface text-muted">
            <ClipboardList className="h-6 w-6" />
          </span>
          <div>
            <p className="font-semibold text-foreground">No forms yet</p>
            <p className="mt-1 max-w-sm text-sm text-muted">
              Make a form for Sunday first-timers, then put its QR code on the screen or at the welcome desk.
            </p>
          </div>
          {canManage && (
            <Link
              href="/admin/forms/new"
              className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy/90"
            >
              <Plus className="h-4 w-4" aria-hidden />
              New form
            </Link>
          )}
        </section>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {(forms ?? []).map((f) => {
            const c = counts.get(f.id) ?? { total: 0, pending: 0 };
            return (
              <li key={f.id}>
                <Link
                  href={`/admin/forms/${f.id}`}
                  className="group flex h-full flex-col rounded-xl border border-border bg-card p-5 transition-shadow hover:shadow-md"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                      {isFormType(f.form_type) ? formTypeLabels[f.form_type] : f.form_type}
                    </p>
                    <FormStateBadge state={formState(f)} />
                  </div>
                  <h2 className="mt-2 font-semibold text-foreground group-hover:text-accent-ink">{f.title}</h2>
                  <p className="mt-1 text-xs text-muted">Created {formatShortDate(f.created_at)}</p>
                  <div className="mt-auto flex items-end justify-between pt-5">
                    <div className="flex gap-5 text-sm">
                      <span>
                        <span className="block text-lg font-bold text-foreground">{c.total}</span>
                        <span className="text-xs text-muted">entries</span>
                      </span>
                      <span>
                        <span className={`block text-lg font-bold ${c.pending ? "text-accent-ink" : "text-foreground"}`}>
                          {c.pending}
                        </span>
                        <span className="text-xs text-muted">to review</span>
                      </span>
                    </div>
                    <ArrowRight className="h-4 w-4 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
