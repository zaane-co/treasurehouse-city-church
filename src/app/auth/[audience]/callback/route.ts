import { NextResponse, type NextRequest } from "next/server";
import { sessionFromLink } from "@/lib/supabase/link";
import { profileFor, supabaseConfigured } from "@/lib/auth";
import { authPaths, isAudience, withQuery } from "@/app/(auth)/paths";

// Google sends people back here after they pick an account: /auth/staff/callback or /auth/member/callback.
export async function GET(request: NextRequest, { params }: { params: Promise<{ audience: string }> }) {
  const { audience } = await params;
  if (!isAudience(audience)) return new NextResponse(null, { status: 404 });

  const { login, home } = authPaths[audience];
  const to = (path: string) => NextResponse.redirect(new URL(path, request.url));
  const failed = to(withQuery(login, { error: "google-failed" }));

  if (!supabaseConfigured || request.nextUrl.searchParams.get("error")) return failed;

  const { supabase, ok } = await sessionFromLink(request);
  if (!ok) return failed;

  // Any Google account can get this far. On the staff side, only church staff may stay signed in.
  if (audience === "staff") {
    const profile = await profileFor(supabase);
    if (!profile || profile.role === "member") {
      await supabase.auth.signOut();
      return to(withQuery(login, { error: "no-access" }));
    }
  }

  return to(home);
}
