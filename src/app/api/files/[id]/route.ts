import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { deleteObject, publicFileUrl, signedReadUrl } from "@/lib/r2";
import { sameOrigin } from "@/lib/same-origin";

const noStore = { "Cache-Control": "private, no-store" };
const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

/**
 * Opens a file (roadmap 0.19). The database rules decide who may see it: a private file sends the
 * person to a link that works for one minute, so a copied link soon stops working.
 */
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/files/[id]">) {
  const { id } = await ctx.params;
  if (!isUuid(id)) return new NextResponse("Not found", { status: 404, headers: noStore });
  const supabase = await createClient();
  const { data: file } = await supabase
    .from("uploads")
    .select("object_key, visibility, status")
    .eq("id", id)
    .maybeSingle();
  if (!file || file.status !== "ready") return new NextResponse("Not found", { status: 404, headers: noStore });
  const target = file.visibility === "public" ? publicFileUrl(file.object_key) : await signedReadUrl(file.object_key);
  return NextResponse.redirect(target, { status: 302, headers: noStore });
}

/** Removes a file: its owner, or the church's people roles (the database decides). */
export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/files/[id]">) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("remove_upload", { p_upload_id: id });
  if (error || !data) return NextResponse.json({ error: "You can't remove this file." }, { status: 403 });
  const removed = data as { object_key: string; visibility: "public" | "private" };
  try {
    await deleteObject(removed.visibility, removed.object_key);
  } catch (e) {
    // The record is gone, so nobody can open it through the app; the stored copy stays until
    // someone removes it by hand.
    console.error("delete upload", e instanceof Error ? e.message : e);
  }
  return NextResponse.json({ ok: true });
}
