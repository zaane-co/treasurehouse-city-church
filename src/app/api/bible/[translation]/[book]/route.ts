import { NextResponse } from "next/server";
import { books } from "@/lib/bible/books";
import { fetchBook, isTranslation } from "@/lib/bible/passage";
import { createClient } from "@/lib/supabase/server";

/**
 * GET /api/bible/kjv/Ps: one whole book, for the member app to keep on the phone (roadmap 1.5).
 * The text is public, so there is no sign-in check. Not cached on the way: the phone keeps it.
 */
export async function GET(_request: Request, { params }: RouteContext<"/api/bible/[translation]/[book]">) {
  const headers = { "Cache-Control": "private, no-store" };
  const { translation, book } = await params;
  if (!isTranslation(translation) || !books.some((b) => b.id === book)) return new NextResponse(null, { status: 404, headers });
  try {
    return NextResponse.json({ verses: await fetchBook(await createClient(), translation, book) }, { headers });
  } catch (e) {
    console.error("[bible] book failed", translation, book, e);
    return new NextResponse(null, { status: 503, headers });
  }
}
