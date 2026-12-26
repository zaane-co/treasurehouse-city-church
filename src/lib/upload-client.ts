import { compressImage, ImageCompressError } from "@/lib/image-compress";
import { uploadRules, type UploadPurpose } from "@/lib/uploads";

/**
 * Uploading from the browser (roadmap 0.19). Photos are shrunk on the phone first
 * (src/lib/image-compress.ts), then sent as the file itself to /api/uploads.
 */

export type UploadResult =
  | { ok: true; id: string; url: string; bytes: number; originalBytes: number }
  | { ok: false; error: string };

/** Longest side for each kind of photo: profile pictures are shown small. */
const maxSide: Partial<Record<UploadPurpose, number>> = { avatar: 640 };

/** Sends a file already ready to go. `fetchImpl` is passed in by tests. */
export async function sendUpload(
  file: Blob,
  purpose: UploadPurpose,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: true; id: string; url: string } | { ok: false; error: string }> {
  let response: Response;
  try {
    response = await fetchImpl(`/api/uploads?purpose=${purpose}`, {
      method: "POST",
      body: file,
      headers: { "Content-Type": file.type },
    });
  } catch {
    return { ok: false, error: "You seem to be offline. Connect to the internet and try again." };
  }
  let data: { id?: unknown; url?: unknown; error?: unknown } = {};
  try {
    data = await response.json();
  } catch {
    // Fall through to the generic message.
  }
  if (response.status === 201 && typeof data.id === "string" && typeof data.url === "string") {
    return { ok: true, id: data.id, url: data.url };
  }
  if (typeof data.error === "string" && data.error) return { ok: false, error: data.error };
  if (response.status === 401) return { ok: false, error: "Please sign in again, then try once more." };
  return { ok: false, error: "We couldn't upload that. Please try again." };
}

/**
 * Shrinks a photo and uploads it. The result is always a JPEG, which also turns iPhone HEIC
 * photos into something the server accepts (where the browser can open them).
 */
export async function uploadPhoto(
  file: Blob & { name?: string },
  purpose: Exclude<UploadPurpose, "document" | "devotional_audio">,
  fetchImpl: typeof fetch = fetch,
): Promise<UploadResult> {
  let photo: File;
  try {
    photo = await compressImage(file, { maxSide: maxSide[purpose] });
  } catch (e) {
    return { ok: false, error: e instanceof ImageCompressError ? e.message : "We couldn't prepare that photo." };
  }
  if (photo.size > uploadRules[purpose].maxBytes) {
    return { ok: false, error: "That photo is still too large after shrinking. Try a different one." };
  }
  const sent = await sendUpload(photo, purpose, fetchImpl);
  return sent.ok ? { ...sent, bytes: photo.size, originalBytes: file.size } : sent;
}
