import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/permissions";
import { firstParam } from "@/lib/format";
import { firstFreeDay, isDay, lagosToday } from "@/lib/devotionals";
import { PageHeader } from "@/components/admin/ui";
import { DevotionalEditor } from "../DevotionalEditor";

export const metadata: Metadata = { title: "Write a devotional" };

const HREF = "/admin/devotionals";

export default async function NewDevotionalPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const profile = await requireAccess(HREF);
  const query = await searchParams;
  const asked = firstParam(query.date);
  const library = firstParam(query.library) === "1";
  const today = lagosToday();
  const db = await createClient();

  let date: string;
  if (library) {
    date = "";
  } else if (isDay(asked)) {
    // Someone may have written this day since the calendar was opened.
    const { data } = await db
      .from("devotionals")
      .select("id")
      .eq("organization_id", profile.organizationId)
      .eq("devotional_date", asked)
      .eq("from_library", false)
      .maybeSingle();
    if (data) redirect(`${HREF}/${data.id}`);
    date = asked;
  } else {
    const { data } = await db
      .from("devotionals")
      .select("devotional_date")
      .eq("organization_id", profile.organizationId)
      .gte("devotional_date", today)
      .order("devotional_date")
      .limit(400);
    date = firstFreeDay(today, (data ?? []).map((d) => d.devotional_date));
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={library ? "Write for the library" : "Write a devotional"}
        description={
          library
            ? "It has no date. Once a pastor approves it, it can fill any day that has no devotional."
            : "Save a draft at any time. A pastor approves it before members can read it."
        }
        back={library ? { href: `${HREF}/library`, label: "Library" } : { href: `${HREF}?month=${date.slice(0, 7)}`, label: "Devotionals" }}
      />
      <DevotionalEditor
        key={date || "library"}
        status="draft"
        library={library}
        today={today}
        canApprove={can.approveDevotionals.includes(profile.role)}
        initial={{
          date,
          topic: "",
          memoryVerseRef: "",
          memoryVerseText: "",
          bibleReading: "",
          exhortation: "",
          prayerPoint: "",
          furtherReading: "",
        }}
      />
    </div>
  );
}
