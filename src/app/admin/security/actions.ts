"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const HREF = "/admin/security";

export type Enrolment = { factorId: string; qr: string; secret: string } | { error: string };

/** Starts setting up an authenticator app: returns the QR code to scan. */
export async function startAuthenticator(): Promise<Enrolment> {
  await requireAccess("/admin");
  const supabase = await createClient();
  // A half-finished set-up from before would block a new one.
  const { data: factors } = await supabase.auth.mfa.listFactors();
  for (const f of factors?.all ?? []) {
    if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
  }
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: `Authenticator ${new Date().toISOString().slice(0, 10)}`,
    issuer: "Treasurehouse City Church",
  });
  if (error || !data || data.type !== "totp") return { error: "Could not start the set-up. Try again." };
  return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

/** Confirms the first code from the app. The set-up is then done, and this session is checked. */
export async function finishAuthenticator(factorId: string, code: string): Promise<{ ok: boolean; error?: string }> {
  await requireAccess("/admin");
  const clean = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(clean)) return { ok: false, error: "Enter the 6 digits the app shows." };
  const supabase = await createClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: clean });
  if (error) return { ok: false, error: "That code didn't work. Check the time on your phone, then try the newest code." };
  revalidatePath(HREF);
  return { ok: true };
}

/** Removes an authenticator app. Supabase allows it only right after a check with that app. */
export async function removeAuthenticator(form: FormData) {
  await requireAccess("/admin");
  const factorId = String(form.get("factor_id") ?? "");
  const supabase = await createClient();
  const { error } = await supabase.auth.mfa.unenroll({ factorId });
  if (error) {
    redirect(`/admin/verify?next=${encodeURIComponent(HREF)}&error=${encodeURIComponent("Confirm with the app first, then remove it.")}`);
  }
  revalidatePath(HREF);
  redirect(`${HREF}?notice=${encodeURIComponent("Authenticator app removed.")}`);
}

/** Signs one of your own browsers out. */
export async function signOutDevice(form: FormData) {
  await requireAccess("/admin");
  const supabase = await createClient();
  const { data: ok } = await supabase.rpc("sign_out_device", { p_device_id: String(form.get("device_id") ?? "") });
  revalidatePath(HREF);
  redirect(`${HREF}?${ok ? "notice=Signed+out+on+that+device." : "error=Could+not+sign+that+device+out."}`);
}
