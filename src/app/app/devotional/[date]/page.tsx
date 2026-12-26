import type { Metadata } from "next";
import { devotionalOn } from "../../devotionals";
import { DevotionalDay } from "../day-view";

type Props = { params: Promise<{ date: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { date } = await params;
  const d = await devotionalOn(date);
  return { title: d ? d.title : "Devotional" };
}

export default async function DevotionalPage({ params }: Props) {
  const { date } = await params;
  return <DevotionalDay date={date} />;
}
