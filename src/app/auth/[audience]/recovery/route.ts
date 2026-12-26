import { NextResponse, type NextRequest } from "next/server";
import { sessionFromLink } from "@/lib/supabase/link";
import { supabaseConfigured } from "@/lib/auth";
import { forParam, isAudience, withQuery } from "@/app/(auth)/paths";

// The link in the reset-password email lands here, then the person chooses a new password.
export async function GET(request: NextRequest, { params }: { params: Promise<{ audience: string }> }) {
  const { audience } = await params;
  if (!isAudience(audience)) return new NextResponse(null, { status: 404 });

  const to = (path: string) => NextResponse.redirect(new URL(path, request.url));
  const expired = to(withQuery("/forgot-password", { for: forParam(audience), error: "expired" }));

  if (!supabaseConfigured || request.nextUrl.searchParams.get("error")) return expired;

  const { ok } = await sessionFromLink(request);
  return ok ? to(withQuery("/reset-password", { for: forParam(audience) })) : expired;
}
