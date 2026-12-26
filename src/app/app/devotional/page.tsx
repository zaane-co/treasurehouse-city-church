import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { lagosToday } from "@/lib/devotionals";
import { DevotionalDay } from "./day-view";

export const metadata: Metadata = { title: "Today's devotional" };

type Props = { searchParams: Promise<{ q?: string | string[] }> };

/**
 * The Devotionals tab: today's devotional straight away. Earlier days are one tap away under
 * "Past devotionals" (/app/devotional/past) and aren't listed here.
 */
export default async function TodaysDevotionalPage({ searchParams }: Props) {
  // Searches used to live here; send old links to where search is now.
  const { q } = await searchParams;
  if (typeof q === "string" && q.trim()) redirect(`/app/devotional/past?q=${encodeURIComponent(q.trim().slice(0, 100))}`);
  return <DevotionalDay date={lagosToday()} />;
}
