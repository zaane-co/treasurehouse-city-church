import { NextResponse, type NextRequest } from "next/server";
import { sessionFromLink } from "@/lib/supabase/link";
import { profileForEmail, supabaseConfigured } from "@/lib/auth";

// Google sends staff back here after they pick an account.
export async function GET(request: NextRequest) {
  const to = (path: string) => NextResponse.redirect(new URL(path, request.url));

  if (!supabaseConfigured || request.nextUrl.searchParams.get("error")) return to("/login?error=google-failed");

  const { supabase, ok } = await sessionFromLink(request);
  if (!ok) return to("/login?error=google-failed");

  // Any Google account can get this far. Only church staff may stay signed in.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const profile = user?.email ? await profileForEmail(user.email) : null;
  if (!profile || profile.role === "member") {
    await supabase.auth.signOut();
    return to("/login?error=no-access");
  }

  return to("/admin");
}
