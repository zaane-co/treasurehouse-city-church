import type { Metadata } from "next";
import { PlayCircle, Radio } from "lucide-react";
import { ComingSoon, ScreenTitle } from "@/components/member/ui";

export const metadata: Metadata = { title: "Media" };

export default function MediaPage() {
  return (
    <>
      <ScreenTitle title="Media" subtitle="Sermons, worship and live services." />
      <div className="grid gap-4 md:grid-cols-2">
        <ComingSoon icon={Radio} title="Live services" text="Join Sunday and midweek services live from your phone." />
        <ComingSoon icon={PlayCircle} title="Sermons" text="Catch up on past messages, by series or by speaker." />
      </div>
    </>
  );
}
