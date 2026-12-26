import type { Metadata } from "next";
import { StudyProvider } from "@/components/member/study/StudyProvider";
import { StudyList } from "@/components/member/study/StudyList";
import { ScreenTitle } from "@/components/member/ui";
import { lagosToday } from "@/lib/devotionals";
import { createClient } from "@/lib/supabase/server";
import { getMemberSession } from "../../session";

export const metadata: Metadata = { title: "My notes" };

/** The titles of the devotionals the member has saved something on, so the list can name them. */
async function titlesForMyDays(): Promise<Record<string, string>> {
  const supabase = await createClient();
  const { data: days } = await supabase.from("study_items").select("devotional_date").eq("deleted", false).limit(5000);
  const dates = [...new Set((days ?? []).map((d) => d.devotional_date as string))];
  if (dates.length === 0) return {};
  const { data } = await supabase
    .from("devotionals")
    .select("devotional_date, topic")
    .eq("status", "approved")
    .lte("devotional_date", lagosToday())
    .in("devotional_date", dates.slice(0, 1000));
  return Object.fromEntries((data ?? []).map((d) => [d.devotional_date as string, d.topic as string]));
}

export default async function StudyPage() {
  const [member, titles] = await Promise.all([getMemberSession(), titlesForMyDays()]);
  return (
    <>
      <ScreenTitle title="My notes" subtitle="Your highlights, bookmarks and notes. Only you can see them." />
      <StudyProvider userId={member.userId}>
        <StudyList titles={titles} />
      </StudyProvider>
    </>
  );
}
