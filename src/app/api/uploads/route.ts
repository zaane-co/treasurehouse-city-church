import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isUploadPurpose, storedType, uploadProblem, uploadRules } from "@/lib/uploads";
import { publicFileUrl, putObject, storageReady } from "@/lib/r2";
import { sameOrigin } from "@/lib/same-origin";

/**
 * Uploads one file (roadmap 0.19). POST /api/uploads?purpose=avatar with the file as the body and
 * its type as Content-Type (images are compressed in the browser first). The signed-in person's
 * database rules decide whether they may upload it; the bytes must match the type; then the
 * server signs the request to R2.
 *
 * Answers { id, url }: the file's public address, or /api/files/<id> for a private file.
 */
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const purpose = request.nextUrl.searchParams.get("purpose");
  if (!isUploadPurpose(purpose)) return NextResponse.json({ error: "Unknown kind of file." }, { status: 400 });
  const rule = uploadRules[purpose];
  if (!storageReady(rule.visibility)) {
    return NextResponse.json({ error: "File storage isn't set up for this yet." }, { status: 503 });
  }

  // Refuse a file that says it's too large before reading it.
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (declaredLength > rule.maxBytes) {
    return NextResponse.json({ error: `The file is too large: the most is ${Math.round(rule.maxBytes / 1024 / 1024)} MB.` }, { status: 413 });
  }
  const declaredType = (request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  const bytes = new Uint8Array(await request.arrayBuffer());
  const problem = uploadProblem(purpose, declaredType, bytes);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  // Stored under its usual name (an iPhone's audio/x-m4a becomes audio/mp4), so every browser plays it.
  const contentType = storedType(declaredType, bytes) ?? declaredType;

  const supabase = await createClient();
  const { data: started, error } = await supabase.rpc("begin_upload", {
    p_purpose: purpose,
    p_content_type: contentType,
    p_byte_size: bytes.length,
  });
  if (error || !started) {
    const message = error?.message ?? "";
    const status = /sign in/.test(message) ? 401 : /too many/.test(message) ? 429 : 403;
    const text = status === 401 ? "Sign in first." : status === 429 ? "Too many uploads this hour. Try again later." : "You can't upload this here.";
    return NextResponse.json({ error: text }, { status });
  }
  const upload = started as { id: string; object_key: string; visibility: "public" | "private" };

  try {
    await putObject(upload.visibility, upload.object_key, bytes, contentType);
  } catch (e) {
    console.error("upload", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "The file couldn't be stored. Try again." }, { status: 502 });
  }
  await supabase.rpc("finish_upload", { p_upload_id: upload.id });

  const url = upload.visibility === "public" ? publicFileUrl(upload.object_key) : `/api/files/${upload.id}`;
  return NextResponse.json({ id: upload.id, url }, { status: 201 });
}
