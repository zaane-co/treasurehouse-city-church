import type { Metadata } from "next";
import Link from "next/link";
import { requestPasswordReset } from "../actions";
import { firstParam } from "@/lib/format";
import { Field, SubmitButton } from "@/components/admin/ui";
import { AuthShell } from "../AuthShell";
import { audienceOf, authPaths, forParam } from "../paths";

export const metadata: Metadata = { title: "Reset your password" };

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const audience = audienceOf(firstParam(params.for));

  return (
    <AuthShell
      staff={audience === "staff"}
      title="Reset your password"
      subtitle="We will email you a link to choose a new one."
      error={firstParam(params.error)}
      notice={firstParam(params.notice)}
    >
      <form action={requestPasswordReset} className="space-y-4">
        {forParam(audience) && <input type="hidden" name="for" value="staff" />}
        <Field label="Email" name="email" type="email" required />
        <div className="flex items-center justify-between gap-4 pt-2">
          <SubmitButton>Send reset link</SubmitButton>
          <Link href={authPaths[audience].login} className="text-sm font-medium text-accent-ink hover:underline">
            Back to sign in
          </Link>
        </div>
      </form>
    </AuthShell>
  );
}
