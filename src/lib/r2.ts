import { AwsClient } from "aws4fetch";

/**
 * Cloudflare R2 storage (roadmap 0.19), used only on the server: requests are signed here, and
 * the keys never reach the browser.
 *
 *   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY   the API token (S3 compatible)
 *   R2_BUCKET_NAME, R2_PUBLIC_URL                           the public bucket and its address
 *   R2_PRIVATE_BUCKET_NAME                                  the private bucket; private uploads are
 *                                                           refused until it is set
 */

export type Visibility = "public" | "private";

function env() {
  const e = process.env;
  return {
    account: e.R2_ACCOUNT_ID,
    accessKeyId: e.R2_ACCESS_KEY_ID,
    secretAccessKey: e.R2_SECRET_ACCESS_KEY,
    publicBucket: e.R2_BUCKET_NAME,
    publicUrl: e.R2_PUBLIC_URL?.replace(/\/+$/, ""),
    privateBucket: e.R2_PRIVATE_BUCKET_NAME,
  };
}

/** Whether files of this kind can be stored now. */
export function storageReady(visibility: Visibility) {
  const e = env();
  const base = Boolean(e.account && e.accessKeyId && e.secretAccessKey);
  return visibility === "public" ? base && Boolean(e.publicBucket && e.publicUrl) : base && Boolean(e.privateBucket);
}

function client() {
  const e = env();
  return new AwsClient({ accessKeyId: e.accessKeyId!, secretAccessKey: e.secretAccessKey!, service: "s3", region: "auto" });
}

function objectUrl(visibility: Visibility, key: string) {
  const e = env();
  const bucket = visibility === "public" ? e.publicBucket : e.privateBucket;
  const path = key.split("/").map(encodeURIComponent).join("/");
  return `https://${e.account}.r2.cloudflarestorage.com/${bucket}/${path}`;
}

/** Where anyone can load a public file. */
export function publicFileUrl(key: string) {
  return `${env().publicUrl}/${key}`;
}

/** Stores a file. Public files are cached for a year: their keys never change. */
export async function putObject(visibility: Visibility, key: string, body: Uint8Array<ArrayBuffer>, contentType: string) {
  const res = await client().fetch(objectUrl(visibility, key), {
    method: "PUT",
    body,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": visibility === "public" ? "public, max-age=31536000, immutable" : "private, no-store",
    },
  });
  if (!res.ok) throw new Error(`R2 put failed: ${res.status}`);
}

export async function deleteObject(visibility: Visibility, key: string) {
  const res = await client().fetch(objectUrl(visibility, key), { method: "DELETE" });
  if (!res.ok && res.status !== 404) throw new Error(`R2 delete failed: ${res.status}`);
}

/** A link to a private file that works for `seconds` (one minute by default), then stops. */
export async function signedReadUrl(key: string, seconds = 60) {
  const url = new URL(objectUrl("private", key));
  url.searchParams.set("X-Amz-Expires", String(seconds));
  const signed = await client().sign(url.toString(), { method: "GET", aws: { signQuery: true } });
  return signed.url;
}
