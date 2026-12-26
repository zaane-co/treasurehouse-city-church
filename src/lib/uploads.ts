/**
 * What each kind of file may be (roadmap 0.19). The database holds the same rules
 * (private.upload_rule in 20261226100900_uploads.sql) and has the final say; these let the server
 * refuse a wrong file before reading all of it, and check the bytes really are what they claim.
 */

export const uploadPurposes = ["avatar", "post_image", "event_image", "document", "devotional_audio"] as const;
export type UploadPurpose = (typeof uploadPurposes)[number];

const images = ["image/jpeg", "image/webp", "image/png"] as const;

export const uploadRules: Record<UploadPurpose, { visibility: "public" | "private"; maxBytes: number; types: readonly string[] }> = {
  avatar: { visibility: "public", maxBytes: 1024 * 1024, types: images },
  post_image: { visibility: "public", maxBytes: 1024 * 1024, types: images },
  event_image: { visibility: "public", maxBytes: 2 * 1024 * 1024, types: images },
  document: { visibility: "private", maxBytes: 4 * 1024 * 1024, types: ["application/pdf", ...images] },
  /** Roadmap 1.3: about 8 minutes at 64 kbps mono. */
  devotional_audio: { visibility: "public", maxBytes: 4 * 1024 * 1024, types: ["audio/mpeg", "audio/mp4", "audio/aac", "audio/webm"] },
};

/**
 * Other names browsers send for the same kinds of file. iPhone voice memos (.m4a) can arrive as
 * audio/x-m4a, or as audio/aac though they are really MP4 audio.
 */
const typeAliases: Record<string, string> = { "audio/x-m4a": "audio/mp4", "audio/m4a": "audio/mp4", "audio/mp3": "audio/mpeg" };

/** The usual name for a type the browser sent. */
export const canonicalType = (declared: string) => typeAliases[declared] ?? declared;

/** Sent as one type, really another, and still fine: an .m4a labelled audio/aac. */
const alsoAccepted: Record<string, string[]> = { "audio/aac": ["audio/mp4"] };

/**
 * The type to store a file as, from what it was sent as and what its bytes say, or null when the
 * two don't agree.
 */
export function storedType(declared: string, bytes: Uint8Array): string | null {
  const claimed = canonicalType(declared);
  const actual = sniffType(bytes);
  if (!actual) return null;
  if (actual === claimed) return claimed;
  return alsoAccepted[claimed]?.includes(actual) ? actual : null;
}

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
  // Audio (roadmap 1.3).
  if (starts(0x49, 0x44, 0x33)) return "audio/mpeg"; // MP3 with an ID3 tag
  if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) return "audio/mp4"; // "ftyp"
  if (starts(0x1a, 0x45, 0xdf, 0xa3)) return "audio/webm";
  if (bytes[0] === 0xff && bytes.length > 1 && (bytes[1] & 0xe0) === 0xe0) {
    // An MPEG audio frame: layer bits 00 mean AAC in an ADTS stream, otherwise MP3.
    const layer = (bytes[1] >> 1) & 0x03;
    if (layer === 0) return (bytes[1] & 0xf6) === 0xf0 ? "audio/aac" : null;
    return "audio/mpeg";
  }
  return null;
}

/** Why a file can't be uploaded, in words for the person, or null when it can. */
export function uploadProblem(purpose: UploadPurpose, declaredType: string, bytes: Uint8Array): string | null {
  const rule = uploadRules[purpose];
  if (bytes.length === 0) return "The file is empty.";
  if (bytes.length > rule.maxBytes) return `The file is too large: the most is ${Math.round(rule.maxBytes / 1024 / 1024)} MB.`;
  if (!rule.types.includes(canonicalType(declaredType))) return "This kind of file isn't accepted here.";
  const stored = storedType(declaredType, bytes);
  if (!stored || !rule.types.includes(stored)) return "The file doesn't match its type.";
  return null;
}
