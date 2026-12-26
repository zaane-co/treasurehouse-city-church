import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import {
  ArrowLeft,
  Check,
  Download,
  ExternalLink,
  Inbox,
  Link2,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Tablet,
  UserCheck,
  X,
} from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/permissions";
import { firstParam, formatDateTime } from "@/lib/format";
import { requestOrigin } from "@/lib/origin";
import { formState, formTypeLabels, isFormType, parseQuestions, publicPath } from "@/lib/intake";
import { Flash } from "@/components/admin/ui";
import { CopyButton } from "@/components/admin/CopyButton";
import { approveAllClean, approveSubmission, linkSubmission, rejectSubmission, setPublished } from "../actions";
import { findMatches, type MemberMatch } from "../matching";
import { FormStateBadge } from "../bits";

export const metadata: Metadata = { title: "Form" };

const views = [
  { value: "pending", label: "To review" },
  { value: "approved", label: "Added" },
  { value: "duplicate", label: "Already in Members" },
  { value: "rejected", label: "Set aside" },
] as const;

export default async function FormDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const profile = await requireAccess("/admin/forms");
  const { id } = await params;
  const query = await searchParams;
  const viewParam = firstParam(query.status) ?? "pending";
  const view = views.some((v) => v.value === viewParam) ? viewParam : "pending";
  const canManage = can.manageForms.includes(profile.role);

  const db = await createClient();
  const org = profile.organizationId;
  const { data: form } = await db
    .from("intake_forms")
    .select("id, title, description, form_type, slug, questions, is_published, closes_at")
    .eq("id", id)
    .eq("organization_id", org)
    .maybeSingle();
  if (!form) notFound();

  const [{ data: entries }, { data: all }] = await Promise.all([
    db
      .from("intake_submissions")
      .select("id, first_name, last_name, phone, email, gender, area, heard_about, prayer_request, answers, source, status, member_id, created_at")
      .eq("form_id", form.id)
      .eq("organization_id", org)
      .eq("status", view)
      .order("created_at", { ascending: view === "pending" })
      .limit(100),
    db.from("intake_submissions").select("status").eq("form_id", form.id).eq("organization_id", org),
  ]);

  const counts: Record<string, number> = {};
  for (const e of all ?? []) counts[e.status] = (counts[e.status] ?? 0) + 1;

  const rows = entries ?? [];
  const matches = view === "pending" ? await findMatches(db, org, rows) : new Map<string, MemberMatch[]>();
  const questions = parseQuestions(form.questions);
  const state = formState(form);

  const origin = await requestOrigin();
  const link = origin + publicPath(form.slug);
  const kioskLink = origin + publicPath(form.slug, true);
  const qrSvg = await QRCode.toString(link, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#101b30", light: "#ffffff" } });
  const qrDownload = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrSvg)}`;

  return (
    <div className="space-y-5">
      <div>
        <Link href="/admin/forms" className="inline-flex items-center gap-1 text-sm text-muted hover:text-foreground">
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Forms
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-foreground">{form.title}</h1>
              <FormStateBadge state={state} />
            </div>
            <p className="mt-1 text-sm text-muted">
              For {isFormType(form.form_type) ? formTypeLabels[form.form_type].toLowerCase() : form.form_type}
              {form.closes_at && ` · ${state === "closed" ? "Closed" : "Closes"} ${formatDateTime(form.closes_at)}`}
            </p>
          </div>
          {canManage && (
            <div className="flex flex-wrap gap-2">
              <Link
                href={`/admin/forms/${form.id}/edit`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground hover:bg-surface"
              >
                <Pencil className="h-4 w-4" aria-hidden />
                Edit
              </Link>
              <form action={setPublished}>
                <input type="hidden" name="id" value={form.id} />
                <input type="hidden" name="publish" value={form.is_published ? "false" : "true"} />
                <button
                  type="submit"
                  className={`rounded-lg px-4 py-2 text-sm font-semibold ${
                    form.is_published
                      ? "border border-border bg-card text-foreground hover:bg-surface"
                      : "bg-navy text-white hover:bg-navy/90"
                  }`}
                >
                  {form.is_published ? "Unpublish" : "Publish"}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>

      <Flash error={firstParam(query.error)} notice={firstParam(query.notice)} />

      <section className="grid gap-6 rounded-xl border border-border bg-card p-5 sm:p-6 lg:grid-cols-[1fr_auto]">
        <div className="min-w-0 space-y-5">
          <div>
            <h2 className="font-semibold text-foreground">Share</h2>
            <p className="mt-1 text-sm text-muted">
              {state === "open"
                ? "The form is live. Anyone with the link or QR code can fill it in."
                : state === "closed"
                  ? "The closing date has passed, so the form no longer takes entries."
                  : "This form is a draft. Publish it to switch the link on."}
            </p>
          </div>
          <ShareRow icon={Link2} title="Link for phones" help="Send on WhatsApp, or put the QR code on the screen." url={link} openable={state === "open"} />
          <ShareRow
            icon={Tablet}
            title="Usher mode"
            help="For a tablet at the welcome desk: after each entry it clears for the next person."
            url={kioskLink}
            openable={state === "open"}
          />
        </div>
        <div className="flex flex-col items-center gap-3">
          <div
            className="h-44 w-44 rounded-lg border border-border p-2 [&_svg]:h-full [&_svg]:w-full"
            role="img"
            aria-label={`QR code for ${link}`}
            dangerouslySetInnerHTML={{ __html: qrSvg }}
          />
          <a
            href={qrDownload}
            download={`${form.slug}-qr.svg`}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent-ink hover:text-foreground"
          >
            <Download className="h-4 w-4" aria-hidden />
            Download QR code
          </a>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <nav aria-label="Entries by status" className="-mx-1 flex gap-1 overflow-x-auto px-1">
            {views.map((v) => {
              const active = v.value === view;
              return (
                <Link
                  key={v.value}
                  href={v.value === "pending" ? `/admin/forms/${form.id}` : `/admin/forms/${form.id}?status=${v.value}`}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium ${
                    active ? "bg-navy text-white" : "text-muted hover:bg-surface hover:text-foreground"
                  }`}
                >
                  {v.label}
                  <span className={`rounded-full px-1.5 text-xs font-semibold ${active ? "bg-white/15" : "bg-surface"}`}>
                    {counts[v.value] ?? 0}
                  </span>
                </Link>
              );
            })}
          </nav>
          {canManage && view === "pending" && rows.length > 0 && (
            <form action={approveAllClean}>
              <input type="hidden" name="form_id" value={form.id} />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy/90"
              >
                <Check className="h-4 w-4" aria-hidden />
                Add all without a match
              </button>
            </form>
          )}
        </div>

        {rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-muted">
              <Inbox className="h-5 w-5" />
            </span>
            <p className="text-sm text-muted">
              {view === "pending" ? "Nothing waiting. New entries will appear here." : "Nothing here yet."}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((e) => {
              const found = matches.get(e.id) ?? [];
              const answers = (e.answers ?? {}) as Record<string, unknown>;
              const answered = questions.filter((q) => answers[q.id] !== undefined && answers[q.id] !== "");
              return (
                <li key={e.id} className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground">
                        {e.first_name} {e.last_name}
                        {e.gender && <span className="ml-2 text-xs font-normal capitalize text-muted">{e.gender}</span>}
                      </p>
                      <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                        {e.phone && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-3.5 w-3.5" aria-hidden />
                            <span className="text-foreground">{e.phone}</span>
                          </span>
                        )}
                        {e.email && (
                          <span className="inline-flex items-center gap-1">
                            <Mail className="h-3.5 w-3.5" aria-hidden />
                            {e.email}
                          </span>
                        )}
                        {e.area && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5" aria-hidden />
                            {e.area}
                          </span>
                        )}
                      </p>
                      <p className="mt-1 text-xs text-muted">
                        {formatDateTime(e.created_at)} · {e.source === "kiosk" ? "Entered by an usher" : "Filled in themselves"}
                      </p>
                    </div>

                    {canManage && view === "pending" && (
                      <div className="flex flex-wrap gap-2">
                        <form action={approveSubmission}>
                          <input type="hidden" name="id" value={e.id} />
                          <input type="hidden" name="form_id" value={form.id} />
                          <button
                            type="submit"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-navy px-3.5 py-2 text-sm font-semibold text-white hover:bg-navy/90"
                          >
                            <Check className="h-4 w-4" aria-hidden />
                            {found.length > 0 ? "Add as new person" : "Add to Members"}
                          </button>
                        </form>
                        <form action={rejectSubmission}>
                          <input type="hidden" name="id" value={e.id} />
                          <input type="hidden" name="form_id" value={form.id} />
                          <button
                            type="submit"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3.5 py-2 text-sm font-semibold text-muted hover:bg-surface hover:text-foreground"
                          >
                            <X className="h-4 w-4" aria-hidden />
                            Set aside
                          </button>
                        </form>
                      </div>
                    )}
                    {e.member_id && view !== "pending" && (
                      <Link
                        href={`/admin/members/${e.member_id}`}
                        className="inline-flex items-center gap-1 text-sm font-semibold text-accent-ink hover:text-foreground"
                      >
                        View in Members
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                      </Link>
                    )}
                  </div>

                  {(e.heard_about || e.prayer_request || answered.length > 0) && (
                    <dl className="mt-3 grid gap-x-6 gap-y-2 rounded-lg bg-surface/70 p-3.5 text-sm sm:grid-cols-2">
                      {e.heard_about && <Answer label="Heard about us" value={e.heard_about} />}
                      {answered.map((q) => (
                        <Answer
                          key={q.id}
                          label={q.label}
                          value={q.type === "yesno" ? (answers[q.id] === "yes" ? "Yes" : "No") : String(answers[q.id])}
                        />
                      ))}
                      {e.prayer_request && <Answer label="Prayer request" value={e.prayer_request} wide />}
                    </dl>
                  )}

                  {found.length > 0 && canManage && (
                    <div className="mt-3 rounded-lg border border-accent-dark/60 bg-accent/20 p-3.5">
                      <p className="text-sm font-semibold text-foreground">
                        Possibly already in Members
                      </p>
                      <ul className="mt-2 space-y-2">
                        {found.map((m) => (
                          <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 text-sm">
                            <span>
                              <Link href={`/admin/members/${m.id}`} className="font-semibold text-foreground hover:text-accent-ink">
                                {m.first_name} {m.last_name}
                              </Link>
                              <span className="text-muted">
                                {" "}
                                · {m.membership_status} · same {m.on.join(" and ")}
                              </span>
                            </span>
                            <form action={linkSubmission}>
                              <input type="hidden" name="id" value={e.id} />
                              <input type="hidden" name="form_id" value={form.id} />
                              <input type="hidden" name="member_id" value={m.id} />
                              <button
                                type="submit"
                                className="inline-flex items-center gap-1.5 rounded-lg bg-card px-3 py-1.5 text-xs font-semibold text-foreground ring-1 ring-border hover:bg-surface"
                              >
                                <UserCheck className="h-3.5 w-3.5" aria-hidden />
                                Same person
                              </button>
                            </form>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function ShareRow({
  icon: Icon,
  title,
  help,
  url,
  openable,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  help: string;
  url: string;
  openable: boolean;
}) {
  return (
    <div>
      <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <Icon className="h-4 w-4 text-muted" aria-hidden />
        {title}
      </p>
      <p className="mt-0.5 text-xs text-muted">{help}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-lg border border-border bg-surface px-3 py-2 font-mono text-xs text-foreground">
          {url}
        </code>
        <CopyButton value={url} />
        {openable && (
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-sm font-medium text-foreground hover:bg-surface"
          >
            <ExternalLink className="h-4 w-4" aria-hidden />
            Open
          </a>
        )}
      </div>
    </div>
  );
}

function Answer({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={wide ? "sm:col-span-2" : ""}>
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd className="whitespace-pre-line text-foreground">{value}</dd>
    </div>
  );
}
