"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { profileFor, supabaseConfigured } from "@/lib/auth";
import { requestOrigin } from "@/lib/origin";
import { verifyTurnstile } from "@/lib/turnstile";
import { headers } from "next/headers";
import { audienceOf, authPaths, forParam, withQuery, type Audience } from "./paths";

const notConnected = "Supabase is not connected yet";

async function passwordSignIn(audience: Audience, formData: FormData) {
  const { login, home } = authPaths[audience];
  if (!supabaseConfigured) redirect(withQuery(login, { error: notConnected }));

  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  // Supabase says "not confirmed" only when the password was right, so this reveals nothing to
  // someone guessing. Every other failure reads the same, so no one learns which emails exist.
  if (error?.code === "email_not_confirmed") redirect(withQuery(login, { error: "email-not-confirmed" }));
  if (error) redirect(withQuery(login, { error: "wrong-password" }));

  // On the staff page a login alone is not enough: it must be linked to a profile with a staff role.
  // The same client holds the new session, so this reads with the person's own access.
  if (audience === "staff") {
    const profile = await profileFor(supabase);
    if (!profile || profile.role === "member") {
      await supabase.auth.signOut();
      redirect(withQuery(login, { error: "no-access" }));
    }
  }

  redirect(home);
}

/** Sends the person to Google. They come back through /auth/<audience>/callback. */
async function googleSignIn(audience: Audience) {
  const { login, callback } = authPaths[audience];
  if (!supabaseConfigured) redirect(withQuery(login, { error: notConnected }));

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${await requestOrigin()}${callback}`,
      // Church computers and family phones are often shared, so always ask which Google account to use.
      queryParams: { prompt: "select_account" },
    },
  });
  if (error || !data.url) redirect(withQuery(login, { error: "google-failed" }));

  redirect(data.url);
}

async function endSession(audience: Audience) {
  if (supabaseConfigured) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect(authPaths[audience].login);
}

export async function signInStaff(formData: FormData) {
  await passwordSignIn("staff", formData);
}

export async function signInMember(formData: FormData) {
  await passwordSignIn("member", formData);
}

export async function googleStaff() {
  await googleSignIn("staff");
}

export async function googleMember() {
  await googleSignIn("member");
}

export async function signOutStaff() {
  await endSession("staff");
}

export async function signOutMember() {
  await endSession("member");
}

/**
 * Member sign-up with email and password (roadmap task 0.11). Turnstile is checked first, then
 * Supabase sends the confirmation email. The confirmed link signs them in at /auth/member/callback,
 * and their first visit to /app links the login to their member record (claim_member_record).
 * The reply is the same whether or not the email already has an account.
 */
export async function signUpMember(formData: FormData) {
  const back = (params: Record<string, string>) => withQuery("/signup", params);
  if (!supabaseConfigured) redirect(back({ error: notConnected }));

  const fullName = String(formData.get("full_name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!fullName) redirect(back({ error: "no-name" }));
  if (!email) redirect(back({ error: "no-email" }));
  if (password.length < 8) redirect(back({ error: "too-short" }));

  const h = await headers();
  const ip = h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? null;
  const human = await verifyTurnstile(String(formData.get("cf-turnstile-response") ?? "") || null, ip);
  if (!human) redirect(back({ error: "not-verified" }));

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${await requestOrigin()}${authPaths.member.callback}`,
      data: { full_name: fullName },
    },
  });
  if (error?.status === 429) redirect(back({ error: "too-many" }));
  if (error && /password/i.test(error.message)) redirect(back({ error: "weak-password" }));
  if (error) redirect(back({ error: "signup-failed" }));

  redirect(withQuery(authPaths.member.login, { notice: "check-email" }));
}

/**
 * Sends the sign-up confirmation link again. Supabase limits how often; the reply is the same
 * whether or not the email has an unconfirmed account.
 */
export async function resendConfirmation(formData: FormData) {
  const { login, callback } = authPaths.member;
  if (!supabaseConfigured) redirect(withQuery(login, { error: notConnected }));
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!email) redirect(withQuery(login, { error: "no-email" }));

  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: `${await requestOrigin()}${callback}` },
  });
  if (error?.status === 429) redirect(withQuery(login, { error: "too-many" }));
  redirect(withQuery(login, { notice: "confirmation-sent" }));
}

/** Emails a reset link. The reply is the same whether or not the email has an account. */
export async function requestPasswordReset(formData: FormData) {
  const audience = audienceOf(formData.get("for"));
  const back = (params: Record<string, string>) =>
    withQuery("/forgot-password", { for: forParam(audience), ...params });

  if (!supabaseConfigured) redirect(back({ error: notConnected }));

  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!email) redirect(back({ error: "no-email" }));

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await requestOrigin()}${authPaths[audience].recovery}`,
  });
  if (error?.status === 429) redirect(back({ error: "too-many" }));

  redirect(back({ notice: "sent" }));
}

/** Saves the new password for the person signed in by the reset link. */
export async function updatePassword(formData: FormData) {
  const audience = audienceOf(formData.get("for"));
  const { login } = authPaths[audience];
  const again = (error: string) => withQuery("/reset-password", { for: forParam(audience), error });

  if (!supabaseConfigured) redirect(withQuery(login, { error: notConnected }));

  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password.length < 8) redirect(again("too-short"));
  if (password !== confirm) redirect(again("mismatch"));

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(withQuery("/forgot-password", { for: forParam(audience), error: "expired" }));

  const { error } = await supabase.auth.updateUser({ password });
  if (error) redirect(again(error.message));

  // End the reset session so they sign in fresh with the new password.
  await supabase.auth.signOut();
  redirect(withQuery(login, { notice: "password-updated" }));
}
