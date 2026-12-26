import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ClipboardCheck, UsersRound } from "lucide-react";
import { ComingSoon, ScreenTitle } from "@/components/member/ui";
import { getMemberSession } from "../session";

export const metadata: Metadata = { title: "Leader" };

/** For people who lead a cell, department or other group (D8: a duty, not a role). */
export default async function LeaderPage() {
  const member = await getMemberSession();
  if (member.ledGroups.length === 0) redirect("/app");

  return (
    <>
      <ScreenTitle
        title="Leader"
        subtitle={member.ledGroups.length === 1 ? "The group you lead." : `The ${member.ledGroups.length} groups you lead.`}
      />
      <ul className="mb-5 space-y-2">
        {member.ledGroups.map((g) => (
          <li key={g.id} className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent/60 text-accent-ink">
              <UsersRound className="h-5 w-5" aria-hidden />
            </span>
            <span className="min-w-0 flex-1 truncate font-semibold text-foreground">{g.name}</span>
          </li>
        ))}
      </ul>
      <ComingSoon
        icon={ClipboardCheck}
        title="Rosters and weekly reports"
        text="See who is in your group, mark attendance and send your weekly report."
      />
    </>
  );
}
