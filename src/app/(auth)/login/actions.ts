"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { profileForEmail, supabaseConfigured } from "@/lib/auth";
import { requestOrigin } from "@/lib/origin";

const notConnected = "Supabase%20is%20not%20connected%20yet";

export async function signIn(formData: FormData) {
  if (!supabaseConfigured) redirect(`/login?error=${notConnected}`);

  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) redirect("/login?error=Wrong%20email%20or%20password");

  // A login alone is not enough: the email must belong to a church profile with a staff role.
  const profile = await profileForEmail(email);
  if (!profile || profile.role === "member") {
    await supabase.auth.signOut();
    redirect("/login?error=no-access");
  }

  redirect("/admin");
}

/** Sends the person to Google. They come back through /auth/callback, which checks for a staff role. */
export async function signInWithGoogle() {
  if (!supabaseConfigured) redirect(`/login?error=${notConnected}`);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${await requestOrigin()}/auth/callback`,
      // Church computers are often shared, so always ask which Google account to use.
      queryParams: { prompt: "select_account" },
    },
  });
  if (error || !data.url) redirect("/login?error=google-failed");

  redirect(data.url);
}

/** Emails a reset link. The reply is the same whether or not the email has an account. */
export async function requestPasswordReset(formData: FormData) {
  if (!supabaseConfigured) redirect(`/forgot-password?error=${notConnected}`);

  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!email) redirect("/forgot-password?error=no-email");

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await requestOrigin()}/auth/recovery`,
  });
  if (error?.status === 429) redirect("/forgot-password?error=too-many");

  redirect("/forgot-password?notice=sent");
}

/** Saves the new password for the person signed in by the reset link. */
export async function updatePassword(formData: FormData) {
  if (!supabaseConfigured) redirect(`/login?error=${notConnected}`);

  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password.length < 8) redirect("/reset-password?error=too-short");
  if (password !== confirm) redirect("/reset-password?error=mismatch");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/forgot-password?error=expired");

  const { error } = await supabase.auth.updateUser({ password });
  if (error) redirect(`/reset-password?${new URLSearchParams({ error: error.message })}`);

  // End the reset session so they sign in fresh with the new password.
  await supabase.auth.signOut();
  redirect("/login?notice=password-updated");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
