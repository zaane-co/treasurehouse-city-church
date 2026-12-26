import type { Metadata } from "next";
import { CalendarDays, HandHeart, UsersRound } from "lucide-react";
import { ComingSoon, ScreenTitle } from "@/components/member/ui";

export const metadata: Metadata = { title: "Community" };

export default function CommunityPage() {
  return (
    <>
      <ScreenTitle title="Community" subtitle="Your cell, your department and church life." />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <ComingSoon icon={CalendarDays} title="Events" text="See what's coming up and let us know you're coming." />
        <ComingSoon icon={UsersRound} title="Your groups" text="Your cell and department, with news from their leaders." />
        <ComingSoon icon={HandHeart} title="Prayer" text="Send a prayer request to the pastoral team." />
      </div>
    </>
  );
}
