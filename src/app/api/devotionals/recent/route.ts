import { NextResponse } from "next/server";
import { releasedDevotionals } from "@/app/app/devotionals";
import { createClient } from "@/lib/supabase/server";

/**
 * GET /api/devotionals/recent: the last two weeks of released devotionals in full, for the
 * member app to keep on the phone (roadmap 1.6). Never one still to come.
 */
export async function GET() {
  const headers = { "Cache-Control": "private, no-store" };
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return new NextResponse(null, { status: 401, headers });
  try {
    return NextResponse.json({ days: await releasedDevotionals() }, { headers });
  } catch {
    // An error, not an empty list: the phone keeps the copy it has.
    return new NextResponse(null, { status: 503, headers });
  }
}
