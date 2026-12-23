import { NextResponse, type NextRequest } from "next/server";
import { sessionFromLink } from "@/lib/supabase/link";
import { supabaseConfigured } from "@/lib/auth";

// The link in the reset-password email lands here, then the person chooses a new password.
export async function GET(request: NextRequest) {
  const to = (path: string) => NextResponse.redirect(new URL(path, request.url));

  if (!supabaseConfigured || request.nextUrl.searchParams.get("error")) return to("/forgot-password?error=expired");

  const { ok } = await sessionFromLink(request);
  return to(ok ? "/reset-password" : "/forgot-password?error=expired");
}
