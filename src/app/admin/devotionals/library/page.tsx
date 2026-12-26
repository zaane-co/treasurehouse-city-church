import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, LibraryBig, Plus } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { firstParam } from "@/lib/format";
import {
  devotionalState,
  devotionalStateLabels,
  formatDay,
  lagosToday,
  libraryReadyAgain,
  type DevotionalStatus,
} from "@/lib/devotionals";
import { Badge, Card, EmptyState, Flash, LinkButton, PageHeader } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Devotional library" };

const HREF = "/admin/devotionals";
const shortDay = { day: "numeric", month: "short", year: "numeric" } as const;

type Item = { id: string; topic: string; memory_verse_ref: string | null; status: DevotionalStatus };

export default async function DevotionalLibraryPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const profile = await requireAccess(HREF);
  const params = await searchParams;
  const db = await createClient();
  const today = lagosToday();

  const [library, uses] = await Promise.all([
    db
      .from("devotionals")
      .select("id, topic, memory_verse_ref, status")
      .eq("organization_id", profile.organizationId)
      .is("devotional_date", null)
      .order("created_at", { ascending: false })
      .limit(500),
    db
      .from("devotionals")
      .select("library_id, devotional_date")
      .eq("organization_id", profile.organizationId)
      .not("library_id", "is", null)
      .order("devotional_date", { ascending: false })
      .limit(1000),
  ]);

  const failed = Boolean(library.error || uses.error);
  const items = (library.data ?? []) as Item[];
  const lastUsed = new Map<string, string>();
  for (const use of uses.data ?? []) {
    if (!lastUsed.has(use.library_id)) lastUsed.set(use.library_id, use.devotional_date);
  }
  const ready = items.filter((i) => i.status === "approved" && !libraryReadyAgain(lastUsed.get(i.id), today)).length;

  return (
    <>
      <PageHeader
        title="Devotional library"
        description="Devotionals with no date. When a day has no approved devotional, one from here is shown at midnight. None repeats within 12 months."
        back={{ href: HREF, label: "Devotionals" }}
        action={
          <LinkButton href={`${HREF}/new?library=1`}>
            <Plus className="h-4 w-4" aria-hidden />
            Write for the library
          </LinkButton>
        }
      />
      <Flash
        error={failed ? "The library could not be loaded. Reload the page to try again." : firstParam(params.error)}
        notice={firstParam(params.notice)}
      />

      {!failed && (
        <Card
          title="In the library"
          description={items.length > 0 ? `${ready} ready to fill an empty day.` : undefined}
          flush
        >
          {items.length === 0 ? (
            <EmptyState
              icon={LibraryBig}
              title="The library is empty"
              text="Write one here, or open an approved devotional and choose “Add to the library”."
            />
          ) : (
            <ul className="divide-y divide-border">
              {items.map((item) => {
                const state = devotionalState(item.status, null, today);
                const used = lastUsed.get(item.id);
                const again = libraryReadyAgain(used, today);
                return (
                  <li key={item.id}>
                    <Link
                      href={`${HREF}/${item.id}`}
                      className="flex items-center gap-4 px-5 py-3.5 outline-none hover:bg-surface focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-dark"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-foreground">{item.topic}</span>
                        <span className="block text-sm text-muted">
                          {item.memory_verse_ref && `${item.memory_verse_ref} · `}
                          {used ? `Last used ${formatDay(used, shortDay)}` : "Not used yet"}
                        </span>
                      </span>
                      <Badge tone={state === "review" ? "warning" : state === "ready" && !again ? "success" : "neutral"}>
                        {state === "ready" && again ? `Ready again ${formatDay(again, shortDay)}` : devotionalStateLabels[state]}
                      </Badge>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}
    </>
  );
}
