import { describe, expect, it } from "vitest";
import { compressWith, encodeAttempts, fitWithin, ImageCompressError, type Attempt } from "@/lib/image-compress";

// A stand-in for JPEG: bytes grow with the number of pixels and the quality.
// Roughly matches a phone photo: 1600x1200 at 0.82 comes to about 420 KB.
const bytesPerPixel = (quality: number) => 0.27 * quality;
const fakeEncode = (tried: Attempt[]) => async (a: Attempt) => {
  tried.push(a);
  return new Blob([new Uint8Array(Math.round(a.width * a.height * bytesPerPixel(a.quality)))]);
};

describe("fitWithin", () => {
  it("scales the longest side down to the limit, keeping the shape", () => {
    expect(fitWithin(4032, 3024, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3024, 4032, 1600)).toEqual({ width: 1200, height: 1600 });
  });

  it("never makes a small picture bigger", () => {
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 });
  });

  it("keeps very thin pictures at least one pixel wide", () => {
    expect(fitWithin(10000, 2, 1600)).toEqual({ width: 1600, height: 1 });
  });

  it("refuses a picture with no size", () => {
    expect(() => fitWithin(0, 0, 1600)).toThrow(ImageCompressError);
  });
});

describe("encodeAttempts", () => {
  it("starts at full size and best quality, then lowers quality, then size", () => {
    const attempts = encodeAttempts(4032, 3024);
    expect(attempts[0]).toEqual({ width: 1600, height: 1200, quality: 0.82 });
    expect(attempts[3]).toEqual({ width: 1600, height: 1200, quality: 0.52 });
    expect(attempts[4]).toEqual({ width: 1280, height: 960, quality: 0.82 });
  });

  it("stops before the picture gets too small to be useful", () => {
    const attempts = encodeAttempts(4032, 3024);
    const smallest = Math.min(...attempts.map((a) => Math.max(a.width, a.height)));
    expect(smallest).toBeGreaterThanOrEqual(480);
  });

  it("tries a small picture at its own size only", () => {
    const attempts = encodeAttempts(400, 300);
    expect(new Set(attempts.map((a) => `${a.width}x${a.height}`))).toEqual(new Set(["400x300"]));
  });
});

describe("compressWith", () => {
  it("brings a 12-megapixel phone photo under 300 KB", async () => {
    const tried: Attempt[] = [];
    const blob = await compressWith(4032, 3024, fakeEncode(tried));
    expect(blob.size).toBeLessThanOrEqual(300_000);
    expect(tried[0].width).toBe(1600);
  });

  it("stops at the first attempt that fits", async () => {
    const tried: Attempt[] = [];
    await compressWith(800, 600, fakeEncode(tried));
    expect(tried).toHaveLength(1);
  });

  it("returns the smallest result when nothing fits", async () => {
    const blob = await compressWith(4032, 3024, fakeEncode([]), { targetBytes: 10 });
    const sizes = await Promise.all(encodeAttempts(4032, 3024).map((a) => fakeEncode([])(a)));
    expect(blob.size).toBe(Math.min(...sizes.map((b) => b.size)));
  });
});
