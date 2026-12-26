"use server";

import { redirect } from "next/navigation";
import { requireAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { safeNext } from "@/lib/step-up";

const back = (next: string, params: Record<string, string>) =>
  `/admin/verify?${new URLSearchParams({ next, ...params }).toString()}`;

/** The code from an authenticator app (Supabase MFA). The session becomes aal2. */
export async function verifyWithAuthenticator(form: FormData) {
  await requireAccess("/admin");
  const next = safeNext(form.get("next"));
  const code = String(form.get("code") ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) redirect(back(next, { error: "Enter the 6 digits from your authenticator app." }));

  const supabase = await createClient();
  const { data } = await supabase.auth.mfa.listFactors();
  const factor = data?.totp?.[0];
  if (!factor) redirect(back(next, { error: "No authenticator app is set up yet. Use an emailed code instead." }));

  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
  if (error) redirect(back(next, { error: "That code didn't work. Check the time on your phone, then try the newest code." }));
  redirect(next);
}

/**
 * Emails a 6-digit code. The server makes it (the browser never sees it until it arrives) for
 * this sign-in session only, through the email layer. Sending uses the service-role key, which
 * D3 keeps for email.
 */
export async function emailCode(form: FormData) {
  const profile = await requireAccess("/admin");
  const next = safeNext(form.get("next"));
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims as { sub?: string; session_id?: string; email?: string } | undefined;
  if (!claims?.sub || !claims.session_id) redirect("/admin/login");

  const { data: code, error } = await createAdminClient().rpc("issue_step_up_code", {
    p_user_id: claims.sub,
    p_session_id: claims.session_id,
  });
  if (error || typeof code !== "string") {
    redirect(back(next, { error: /too many/i.test(error?.message ?? "") ? "Too many codes. Wait an hour, or use an authenticator app." : "Could not make a code. Try again." }));
  }

  const sent = await sendEmail({
    organizationId: profile.organizationId,
    to: claims.email ?? profile.email,
    template: "step_up.code",
    vars: { code },
  });
  if (sent.status !== "sent" && process.env.NODE_ENV === "production") {
    redirect(back(next, { error: "The email could not be sent. Try again, or use an authenticator app." }));
  }
  redirect(back(next, { sent: "1" }));
}

export async function verifyEmailCode(form: FormData) {
  await requireAccess("/admin");
  const next = safeNext(form.get("next"));
  const code = String(form.get("code") ?? "").replace(/\s/g, "");
  const supabase = await createClient();
  const { data: ok } = await supabase.rpc("verify_step_up_code", { p_code: code });
  if (!ok) redirect(back(next, { sent: "1", error: "That code didn't work, or it has expired. Ask for a new one." }));
  redirect(next);
}
