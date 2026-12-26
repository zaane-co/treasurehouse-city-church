import type { Metadata } from "next";
import { Footprints } from "lucide-react";
import { ScreenTitle } from "@/components/member/ui";
import { MyJourney } from "@/components/member/MyJourney";
import { createClient } from "@/lib/supabase/server";
import { getMemberSession } from "../../session";

export const metadata: Metadata = { title: "My spiritual journey" };

/** The member's own milestones, read only (roadmap 1.21). Staff record them on the member's page. */
export default async function JourneyPage() {
  const member = await getMemberSession();
  // Staff may read other people's, so this asks for the member's own by name.
  const result =
    member.link.status === "linked"
      ? await (await createClient()).from("member_milestones").select("kind, achieved_on").eq("member_id", member.link.memberId)
      : null;

  return (
    <>
      <ScreenTitle title="My spiritual journey" subtitle="Only you and the church's pastors and administrators can see this." />
      {!result ? (
        <Note text="This opens once your church record is linked to your sign-in." />
      ) : result.error ? (
        <Note text="Your milestones couldn't be loaded. Check your connection and try again." />
      ) : result.data.length === 0 ? (
        <Note text="Nothing is recorded yet. If you've given your life to Christ, been baptised or been to Foundation School, tell the church office and they'll add it." />
      ) : (
        <MyJourney rows={result.data} />
      )}
    </>
  );
}

function Note({ text }: { text: string }) {
  return (
    <div className="flex max-w-xl items-start gap-4 rounded-3xl border border-(--soft-line) bg-(--soft-1) p-5">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-navy text-accent">
        <Footprints className="h-5 w-5" aria-hidden />
      </span>
      <p className="text-foreground">{text}</p>
    </div>
  );
}
