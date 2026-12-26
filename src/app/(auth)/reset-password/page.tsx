import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { updatePassword } from "../actions";
import { supabaseConfigured } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { firstParam } from "@/lib/format";
import { Field, SubmitButton } from "@/components/admin/ui";
import { AuthShell } from "../AuthShell";
import { audienceOf, forParam, withQuery } from "../paths";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const audience = audienceOf(firstParam(params.for));

  // Only reachable through the link in the reset email, which signs the person in first.
  if (supabaseConfigured) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) redirect(withQuery("/forgot-password", { for: forParam(audience), error: "expired" }));
  }

  return (
    <AuthShell
      staff={audience === "staff"}
      title="Choose a new password"
      subtitle="Use at least 8 characters."
      error={firstParam(params.error)}
    >
      <form action={updatePassword} className="space-y-4">
        {forParam(audience) && <input type="hidden" name="for" value="staff" />}
        <Field label="New password" name="password" type="password" required />
        <Field label="Type it again" name="confirm" type="password" required />
        <div className="pt-2">
          <SubmitButton>Save password</SubmitButton>
        </div>
      </form>
    </AuthShell>
  );
}
