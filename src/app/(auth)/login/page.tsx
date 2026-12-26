import type { Metadata } from "next";
import Link from "next/link";
import { googleMember, resendConfirmation, signInMember } from "../actions";
import { Field, SubmitButton } from "@/components/admin/ui";
import { firstParam } from "@/lib/format";
import { AuthShell } from "../AuthShell";
import { SignInForm } from "../SignInForm";
import { EndedOnThisPhone } from "./EndedOnThisPhone";

export const metadata: Metadata = { title: "Member sign in" };

export default async function MemberLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const ended = firstParam(params.ended) === "1";

  return (
    <AuthShell
      title="Member sign in"
      subtitle="For members of Treasurehouse City Church."
      error={firstParam(params.error)}
      notice={ended ? "ended" : firstParam(params.notice)}
      footer={
        <>
          New here?{" "}
          <Link href="/signup" className="font-medium text-accent-ink hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      {ended && <EndedOnThisPhone />}
      <SignInForm google={googleMember} password={signInMember} forgotHref="/forgot-password" />
      {firstParam(params.error) === "email-not-confirmed" && (
        <form action={resendConfirmation} className="mt-6 space-y-3 border-t border-border pt-6">
          <Field label="No email? Send the link again" name="email" type="email" required autoComplete="email" hint="Check the spam folder first." />
          <SubmitButton variant="secondary">Send the link again</SubmitButton>
        </form>
      )}
    </AuthShell>
  );
}
