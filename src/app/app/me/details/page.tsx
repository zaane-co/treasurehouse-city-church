import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { DetailsForm } from "@/components/member/DetailsForm";
import { LinkStatusCard } from "@/components/member/LinkStatusCard";
import { ScreenTitle } from "@/components/member/ui";
import { getMemberSession } from "../../session";

export const metadata: Metadata = { title: "My details" };

export default async function MyDetailsPage() {
  const member = await getMemberSession();

  const back = (
    <Link href="/app/me" className="mb-3 inline-flex min-h-10 items-center gap-1 text-sm text-muted hover:text-foreground">
      <ArrowLeft className="h-4 w-4" aria-hidden />
      Me
    </Link>
  );

  if (member.link.status !== "linked") {
    return (
      <>
        {back}
        <ScreenTitle title="My details" />
        <LinkStatusCard member={member} />
      </>
    );
  }

  const supabase = await createClient();
  const { data: m } = await supabase
    .from("members")
    .select("first_name, last_name, preferred_name, phone, date_of_birth, address_line_1, city, region, country, email_opt_in")
    .eq("id", member.link.memberId)
    .maybeSingle();

  return (
    <>
      {back}
      <ScreenTitle title="My details" subtitle="Keep these up to date. The church office sees changes straight away." />
      <DetailsForm
        email={member.email}
        initial={{
          firstName: m?.first_name ?? "",
          lastName: m?.last_name ?? "",
          preferredName: m?.preferred_name ?? "",
          phone: m?.phone ?? "",
          dateOfBirth: m?.date_of_birth ?? "",
          addressLine1: m?.address_line_1 ?? "",
          city: m?.city ?? "",
          region: m?.region ?? "",
          country: m?.country ?? "Nigeria",
          emailOptIn: m?.email_opt_in ?? true,
        }}
      />
    </>
  );
}
