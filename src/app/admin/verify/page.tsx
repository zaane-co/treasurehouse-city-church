import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Mail, ShieldCheck, Smartphone } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { safeNext, stepUpStatus } from "@/lib/step-up";
import { firstParam } from "@/lib/format";
import { Card, Field, Flash, PageHeader, SubmitButton } from "@/components/admin/ui";
import { emailCode, verifyEmailCode, verifyWithAuthenticator } from "./actions";

export const metadata: Metadata = { title: "Confirm it's you" };

/**
 * The identity check before giving records and role changes (roadmap 0.14, P17). It lasts 15
 * minutes and belongs to this sign-in only.
 */
export default async function VerifyPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const profile = await requireAccess("/admin");
  const params = await searchParams;
  const next = safeNext(firstParam(params.next));
  const status = await stepUpStatus();
  if (status.verified && !firstParam(params.error)) redirect(next);
  const sent = firstParam(params.sent) === "1";

  return (
    <>
      <PageHeader
        title="Confirm it's you"
        description="Giving records and role changes need a quick check. It lasts 15 minutes on this device."
      />
      <Flash error={firstParam(params.error)} notice={sent ? `A code is on its way to ${profile.email}.` : undefined} />

      <div className="grid max-w-4xl gap-6 lg:grid-cols-2">
        <Card title="Authenticator app" description="The quickest way, and it works without email.">
          {status.hasAuthenticator ? (
            <form action={verifyWithAuthenticator} className="space-y-4">
              <input type="hidden" name="next" value={next} />
              <Field label="6-digit code" name="code" required autoComplete="one-time-code" placeholder="123 456" />
              <SubmitButton>
                <Smartphone className="h-4 w-4" aria-hidden />
                Confirm
              </SubmitButton>
            </form>
          ) : (
            <p className="text-sm text-muted">
              Not set up yet.{" "}
              <Link href="/admin/security" className="font-medium text-accent-ink hover:underline">
                Set up an authenticator app
              </Link>{" "}
              (Google Authenticator, Microsoft Authenticator or similar) so you don&apos;t need email next time.
            </p>
          )}
        </Card>

        <Card title="Emailed code" description={`We send a 6-digit code to ${profile.email}.`}>
          {sent ? (
            <div className="space-y-4">
              <form action={verifyEmailCode} className="space-y-4">
                <input type="hidden" name="next" value={next} />
                <Field label="Code from the email" name="code" required autoComplete="one-time-code" placeholder="123456" />
                <SubmitButton>
                  <ShieldCheck className="h-4 w-4" aria-hidden />
                  Confirm
                </SubmitButton>
              </form>
              <form action={emailCode}>
                <input type="hidden" name="next" value={next} />
                <SubmitButton variant="ghost" size="sm">
                  Send a new code
                </SubmitButton>
              </form>
            </div>
          ) : (
            <form action={emailCode}>
              <input type="hidden" name="next" value={next} />
              <SubmitButton variant="secondary">
                <Mail className="h-4 w-4" aria-hidden />
                Email me a code
              </SubmitButton>
            </form>
          )}
        </Card>
      </div>
    </>
  );
}
