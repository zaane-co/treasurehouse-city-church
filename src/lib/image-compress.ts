/**
 * Shrinks photos in the browser before they are uploaded (roadmap 0.19: a 4 MB photo goes up
 * at under 300 KB). Every photo is redrawn and saved again as JPEG, which also drops the
 * camera's hidden details, such as where the photo was taken.
 */

export type CompressOptions = {
  /** Longest side in pixels. */
  maxSide?: number;
  /** Size to get under, in bytes. */
  targetBytes?: number;
};

export type Attempt = { width: number; height: number; quality: number };

export const DEFAULT_MAX_SIDE = 1600;
export const DEFAULT_TARGET_BYTES = 300_000;
const QUALITIES = [0.82, 0.72, 0.62, 0.52];
const SHRINK = 0.8;
const MIN_SIDE = 480;

export class ImageCompressError extends Error {}

/** Scales a size down to fit within `maxSide`, keeping its shape. Never scales up. */
export function fitWithin(width: number, height: number, maxSide: number) {
  const longest = Math.max(width, height);
  if (!(longest > 0)) throw new ImageCompressError("That image has no size.");
  const scale = Math.min(1, maxSide / longest);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * The sizes and qualities to try, best first: lower the quality a few steps at full size, then
 * make the picture smaller and try again, until its longest side would drop below 480 px.
 */
export function encodeAttempts(width: number, height: number, maxSide = DEFAULT_MAX_SIDE): Attempt[] {
  const first = fitWithin(width, height, maxSide);
  const attempts: Attempt[] = [];
  let size = first;
  for (;;) {
    for (const quality of QUALITIES) attempts.push({ ...size, quality });
    const longest = Math.max(size.width, size.height);
    const next = Math.round(longest * SHRINK);
    if (next < MIN_SIDE || longest <= MIN_SIDE) break;
    size = fitWithin(size.width, size.height, next);
  }
  return attempts;
}

/**
 * Tries each attempt until one fits under the target. If none does, returns the smallest result.
 * `encode` draws the picture at the given size and quality; it is passed in so this can be tested.
 */
export async function compressWith(
  width: number,
  height: number,
  encode: (attempt: Attempt) => Promise<Blob>,
  options: CompressOptions = {},
): Promise<Blob> {
  const target = options.targetBytes ?? DEFAULT_TARGET_BYTES;
  let smallest: Blob | undefined;
  for (const attempt of encodeAttempts(width, height, options.maxSide)) {
    const blob = await encode(attempt);
    if (blob.size <= target) return blob;
    if (!smallest || blob.size < smallest.size) smallest = blob;
  }
  if (!smallest) throw new ImageCompressError("We couldn't prepare that photo.");
  return smallest;
}

/** Browser only. Returns a JPEG `File` ready to upload. */
export async function compressImage(file: Blob & { name?: string }, options: CompressOptions = {}): Promise<File> {
  if (!file.type.startsWith("image/")) throw new ImageCompressError("Choose a photo to upload.");

  let bitmap: ImageBitmap;
  try {
    // "from-image" turns photos taken sideways the right way up before the details are dropped.
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new ImageCompressError("We couldn't open that photo. Try a JPEG or PNG.");
  }

  try {
    const blob = await compressWith(
      bitmap.width,
      bitmap.height,
      ({ width, height, quality }) => drawJpeg(bitmap, width, height, quality),
      options,
    );
    const base = (file.name ?? "photo").replace(/\.[^.]*$/, "") || "photo";
    return new File([blob], `${base}.jpg`, { type: "image/jpeg" });
  } finally {
    bitmap.close();
  }
}

async function drawJpeg(bitmap: ImageBitmap, width: number, height: number, quality: number): Promise<Blob> {
  const canvas =
    typeof OffscreenCanvas !== "undefined"
      ? new OffscreenCanvas(width, height)
      : Object.assign(document.createElement("canvas"), { width, height });
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  if (!ctx) throw new ImageCompressError("We couldn't prepare that photo.");
  // JPEG has no see-through parts: give transparent PNGs a white background instead of black.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, width, height);

  if ("toBlob" in canvas) {
    return new Promise((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new ImageCompressError("We couldn't prepare that photo."))),
        "image/jpeg",
        quality,
      ),
    );
  }
  return canvas.convertToBlob({ type: "image/jpeg", quality });
}
