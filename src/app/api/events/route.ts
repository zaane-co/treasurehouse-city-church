import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { sameOrigin } from "@/lib/same-origin";

/**
 * Usage events (roadmap 0.20, P21). POST /api/events with
 *   { "source": "app" | "admin", "events": [{ "event": "app.opened", "props": {...}, "at": "<ISO time>" }] }
 * as JSON, from fetch or navigator.sendBeacon (which sends text/plain: both are read the same way).
 * Up to 25 events at a time. The database keeps only the events on its list
 * (private.analytics_event_names) and records them as the signed-in person.
 *
 * Signed-out visitors aren't tracked. The answer is always 204 when the request was well formed,
 * so a page never waits on it or shows an error for it.
 */
const MAX_BYTES = 16 * 1024;

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return new NextResponse(null, { status: 403 });
  if (Number(request.headers.get("content-length") ?? "0") > MAX_BYTES) return new NextResponse(null, { status: 413 });
  const raw = await request.text();
  if (raw.length > MAX_BYTES) return new NextResponse(null, { status: 413 });

  let body: { source?: unknown; events?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  const source = body.source === "admin" ? "admin" : "app";
  if (!Array.isArray(body.events) || body.events.length === 0) return new NextResponse(null, { status: 204 });

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return new NextResponse(null, { status: 204 });

  const { error } = await supabase.rpc("track_events", { p_events: body.events.slice(0, 25), p_source: source });
  if (error) console.error("events", error.message);
  return new NextResponse(null, { status: 204 });
}
