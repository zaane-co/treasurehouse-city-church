import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LibraryBig, Lock, MessageSquareText, Trash2, Undo2 } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/permissions";
import { firstParam, formatShortDate } from "@/lib/format";
import {
  devotionalState,
  devotionalStateLabels,
  formatDay,
  lagosToday,
  type DevotionalState,
  type DevotionalStatus,
} from "@/lib/devotionals";
import { Badge, Card, Flash, LinkButton, PageHeader, SubmitButton, TextAreaField } from "@/components/admin/ui";
import { DevotionalEditor } from "../DevotionalEditor";
import { addToLibrary, deleteDevotional, returnToDraft } from "../actions";

export const metadata: Metadata = { title: "Devotional" };

const HREF = "/admin/devotionals";

const tone: Record<DevotionalState, "neutral" | "warning" | "accent" | "success"> = {
  draft: "neutral",
  review: "warning",
  scheduled: "accent",
  published: "success",
  ready: "success",
};

type Person = { full_name: string | null } | null;

export default async function DevotionalPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const profile = await requireAccess(HREF);
  const { id } = await params;
  const flash = await searchParams;
  const db = await createClient();

  const { data: d } = await db
    .from("devotionals")
    .select(
      "id, devotional_date, status, topic, memory_verse_ref, memory_verse_text, bible_reading, exhortation, prayer_point, further_reading, review_note, approved_at, updated_at, audio_url, from_library, library_id, writer:profiles!created_by_profile_id(full_name), approver:profiles!approved_by_profile_id(full_name)",
    )
    .eq("id", id)
    .eq("organization_id", profile.organizationId)
    .maybeSingle();
  if (!d) notFound();

  const status = d.status as DevotionalStatus;
  /** Null for a library devotional. */
  const date = d.devotional_date as string | null;
  const today = lagosToday();
  const state = devotionalState(status, date, today);
  const canApprove = can.approveDevotionals.includes(profile.role);
  const writer = (d.writer as unknown as Person)?.full_name;
  const approver = (d.approver as unknown as Person)?.full_name;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={d.topic}
        description={
          <>
            {date ? formatDay(date) : "Library, no date"}
            {d.from_library && " · From the library"}
            {writer && ` · Written by ${writer}`}
            {status === "approved" && ` · Approved ${approver ? `by ${approver} ` : ""}on ${formatShortDate(d.approved_at)}`}
          </>
        }
        back={date ? { href: `${HREF}?month=${date.slice(0, 7)}`, label: "Devotionals" } : { href: `${HREF}/library`, label: "Library" }}
        action={<Badge tone={tone[state]}>{devotionalStateLabels[state]}</Badge>}
      />
      <Flash error={firstParam(flash.error)} notice={firstParam(flash.notice)} />

      {status === "draft" && d.review_note && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-foreground">
          <MessageSquareText className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
          <div>
            <p className="font-semibold">Note from the pastor</p>
            <p className="mt-0.5 whitespace-pre-line">{d.review_note}</p>
          </div>
        </div>
      )}
      {status === "approved" && !canApprove && (
        <p className="mb-6 flex items-start gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          This devotional is approved, so only a pastor or Super Admin can change it.
        </p>
      )}

      {/* The key gives the editor the saved version after each save. */}
      <DevotionalEditor
        key={d.updated_at}
        id={d.id}
        updatedAt={d.updated_at}
        status={status}
        today={today}
        canApprove={canApprove}
        library={!date}
        initial={{
          date: date ?? "",
          topic: d.topic,
          memoryVerseRef: d.memory_verse_ref ?? "",
          memoryVerseText: d.memory_verse_text ?? "",
          bibleReading: d.bible_reading ?? "",
          exhortation: d.exhortation ?? "",
          prayerPoint: d.prayer_point ?? "",
          furtherReading: d.further_reading ?? "",
        }}
      />

      {status === "approved" && date && (
        <Card title="Read aloud" className="mt-6">
          {d.audio_url && (
            <audio controls preload="none" src={d.audio_url} className="mb-3 w-full" aria-label="The devotional read aloud" />
          )}
          <p className="text-sm text-muted">
            {d.audio_url
              ? "This is what members hear when they press Listen. Changing the words makes a new reading."
              : "There is no voice reading for these words yet. Until there is, members hear their device's own voice."}
          </p>
        </Card>
      )}

      {canApprove && status !== "draft" && (
        <Card
          title={status === "review" ? "Send back to the writer" : "Move back to draft"}
          description={
            state === "published"
              ? "Members will stop seeing it until it is approved again."
              : state === "scheduled" || state === "ready"
                ? "It won't be used until it is approved again."
                : "It goes back to draft with your note. Changes typed above are not saved."
          }
          className="mt-6"
        >
          <form action={returnToDraft} className="space-y-4">
            <input type="hidden" name="id" value={d.id} />
            <TextAreaField label="Note" name="review_note" rows={2} hint="(optional)" />
            <SubmitButton variant={state === "published" ? "danger" : "secondary"}>
              <Undo2 className="h-4 w-4" aria-hidden />
              {status === "review" ? "Send back" : "Move back to draft"}
            </SubmitButton>
          </form>
        </Card>
      )}

      {canApprove && status === "approved" && date && (
        <Card
          title="Reuse it"
          description={
            d.library_id
              ? "This devotional is in the library."
              : "Keep a copy in the library to fill an empty day, 12 months or more from its date."
          }
          className="mt-6"
        >
          {d.library_id ? (
            <LinkButton href={`${HREF}/${d.library_id}`} variant="secondary">
              <LibraryBig className="h-4 w-4" aria-hidden />
              Open the library copy
            </LinkButton>
          ) : (
            <form action={addToLibrary}>
              <input type="hidden" name="id" value={d.id} />
              <SubmitButton variant="secondary">
                <LibraryBig className="h-4 w-4" aria-hidden />
                Add to the library
              </SubmitButton>
            </form>
          )}
        </Card>
      )}

      {status !== "approved" && (
        <details className="mt-6 rounded-xl border border-border bg-card px-5 py-4 text-sm">
          <summary className="cursor-pointer font-medium text-muted">Delete this devotional</summary>
          <form action={deleteDevotional} className="mt-4 flex flex-wrap items-center gap-3">
            <input type="hidden" name="id" value={d.id} />
            <p className="text-foreground">This can&apos;t be undone.</p>
            <SubmitButton variant="danger" size="sm">
              <Trash2 className="h-4 w-4" aria-hidden />
              Delete
            </SubmitButton>
          </form>
        </details>
      )}
    </div>
  );
}
