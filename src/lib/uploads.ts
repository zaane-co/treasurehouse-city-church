/**
 * What each kind of file may be (roadmap 0.19). The database holds the same rules
 * (private.upload_rule in 20261226100900_uploads.sql) and has the final say; these let the server
 * refuse a wrong file before reading all of it, and check the bytes really are what they claim.
 */

export const uploadPurposes = ["avatar", "post_image", "event_image", "document"] as const;
export type UploadPurpose = (typeof uploadPurposes)[number];

const images = ["image/jpeg", "image/webp", "image/png"] as const;

export const uploadRules: Record<UploadPurpose, { visibility: "public" | "private"; maxBytes: number; types: readonly string[] }> = {
  avatar: { visibility: "public", maxBytes: 1024 * 1024, types: images },
  post_image: { visibility: "public", maxBytes: 1024 * 1024, types: images },
  event_image: { visibility: "public", maxBytes: 2 * 1024 * 1024, types: images },
  document: { visibility: "private", maxBytes: 4 * 1024 * 1024, types: ["application/pdf", ...images] },
};

export const isUploadPurpose = (value: unknown): value is UploadPurpose =>
  typeof value === "string" && (uploadPurposes as readonly string[]).includes(value);

/**
 * The type a file really is, from its first bytes, or null. A file is accepted only when this
 * matches the type it was sent as: a web page renamed .jpg is refused.
 */
export function sniffType(bytes: Uint8Array): string | null {
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
    return "image/webp";
  }
  if (starts(0x25, 0x50, 0x44, 0x46, 0x2d)) return "application/pdf";
  return null;
}

/** Why a file can't be uploaded, in words for the person, or null when it can. */
export function uploadProblem(purpose: UploadPurpose, declaredType: string, bytes: Uint8Array): string | null {
  const rule = uploadRules[purpose];
  if (bytes.length === 0) return "The file is empty.";
  if (bytes.length > rule.maxBytes) return `The file is too large: the most is ${Math.round(rule.maxBytes / 1024 / 1024)} MB.`;
  if (!rule.types.includes(declaredType)) return "This kind of file isn't accepted here.";
  if (sniffType(bytes) !== declaredType) return "The file doesn't match its type.";
  return null;
}
