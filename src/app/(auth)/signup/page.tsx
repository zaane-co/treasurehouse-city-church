import type { Metadata } from "next";
import Link from "next/link";
import { googleMember, signUpMember } from "../actions";
import { firstParam } from "@/lib/format";
import { turnstileSiteKey } from "@/lib/turnstile";
import { Field, SubmitButton } from "@/components/admin/ui";
import { AuthShell } from "../AuthShell";
import { Turnstile } from "../Turnstile";
import { GoogleMark } from "../SignInForm";

export const metadata: Metadata = { title: "Create your account" };

export default async function MemberSignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;

  return (
    <AuthShell
      title="Create your account"
      subtitle="For members and friends of Treasurehouse City Church."
      error={firstParam(params.error)}
      notice={firstParam(params.notice)}
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-accent-ink hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form action={googleMember}>
        <button
          type="submit"
          className="flex w-full items-center justify-center gap-3 rounded-lg border border-border bg-background px-5 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-surface"
        >
          <GoogleMark />
          Continue with Google
        </button>
      </form>

      <div className="my-6 flex items-center gap-3 text-xs text-muted" aria-hidden="true">
        <span className="h-px flex-1 bg-border" />
        or use your email
        <span className="h-px flex-1 bg-border" />
      </div>

      <form action={signUpMember} className="space-y-4">
        <Field label="Full name" name="full_name" required autoComplete="name" />
        <Field
          label="Email"
          name="email"
          type="email"
          required
          autoComplete="email"
          hint="Use the email the church has for you, so we can find your member record."
        />
        <Field label="Password" name="password" type="password" required autoComplete="new-password" hint="At least 8 characters." />
        <Turnstile siteKey={turnstileSiteKey} />
        <SubmitButton>Create account</SubmitButton>
      </form>
    </AuthShell>
  );
}
