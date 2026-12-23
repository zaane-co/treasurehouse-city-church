import type { NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

/**
 * Signs the visitor in from a link Supabase sent them back with.
 * - `?code=` comes from Google sign in, and from the default reset email (works in the same browser only).
 * - `?token_hash=&type=` comes from the custom reset email in supabase/templates (works on any device).
 */
export async function sessionFromLink(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const supabase = await createClient();

  const code = params.get("code");
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    return { supabase, ok: !error };
  }

  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;
  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    return { supabase, ok: !error };
  }

  return { supabase, ok: false };
}
