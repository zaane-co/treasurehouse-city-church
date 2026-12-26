// The jobs worker's logic (roadmap 0.16, 0.17), kept free of Deno APIs so the unit tests can run
// it. index.ts is the Edge Function around it. Web Push uses only WebCrypto, which Deno and Node
// both have: VAPID (RFC 8292) signs who we are, and RFC 8291 encrypts each message for one device.

export type Job = {
  id: string;
  organization_id: string | null;
  kind: string;
  payload: Record<string, unknown>;
  attempts: number;
  max_attempts: number;
};

type RpcResult<T> = { data: T | null; error: { message: string } | null };
export type Db = { rpc: <T = unknown>(fn: string, args?: Record<string, unknown>) => PromiseLike<RpcResult<T>> };
export type Vapid = { publicKey: string; privateKey: string; subject: string };
/** Stores one file in the private R2 bucket. Absent until the worker has the R2 secrets. */
export type Archive = (key: string, body: Uint8Array<ArrayBuffer>) => Promise<void>;
export type Context = { db: Db; vapid?: Vapid; fetch: typeof fetch; archive?: Archive };

/** Thrown by a handler when trying again can't help (bad payload): the job fails at once. */
export class PermanentError extends Error {}

export type Handler = (job: Job, ctx: Context) => Promise<unknown>;

// Base64url and bytes -----------------------------------------------------------------------------
const text = new TextEncoder();

export function fromB64url(value: string): Uint8Array<ArrayBuffer> {
  const b64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "===".slice((b64.length + 3) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function toB64url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function concat(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

async function hmac(key: Uint8Array<ArrayBuffer>, data: Uint8Array<ArrayBuffer>) {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, data));
}

// Web Push --------------------------------------------------------------------------------------
/** The same list as private.is_push_endpoint in the database: never post anywhere else. */
export function isPushEndpoint(url: string) {
  return (
    url.length <= 1000 &&
    /^https:\/\/(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|push\.services\.mozilla\.com|[a-z0-9-]+(\.[a-z0-9-]+)*\.push\.apple\.com|[a-z0-9-]+(\.[a-z0-9-]+)*\.notify\.windows\.com)\//.test(url)
  );
}

/** The Authorization header that tells the push service the message is from us (VAPID). */
export async function vapidAuthorization(endpoint: string, vapid: Vapid, nowSeconds = Math.floor(Date.now() / 1000)) {
  const pub = fromB64url(vapid.publicKey);
  const key = await crypto.subtle.importKey(
    "jwk",
    { kty: "EC", crv: "P-256", x: toB64url(pub.slice(1, 33)), y: toB64url(pub.slice(33, 65)), d: vapid.privateKey },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const header = toB64url(text.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = toB64url(
    text.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: nowSeconds + 12 * 3600, sub: vapid.subject })),
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, text.encode(`${header}.${claims}`)),
  );
  return `vapid t=${header}.${claims}.${toB64url(signature)}, k=${vapid.publicKey}`;
}

/**
 * Encrypts a message for one device (RFC 8291, aes128gcm): only that browser, holding the private
 * half of p256dh, can read it. The push service only passes it on.
 */
export async function encryptForDevice(
  message: Uint8Array<ArrayBuffer>,
  p256dh: string,
  authSecret: string,
  salt: Uint8Array<ArrayBuffer> = crypto.getRandomValues(new Uint8Array(16)),
  // A fresh key pair for every message; the tests pass RFC 8291's example pair instead.
  given?: CryptoKeyPair,
) {
  const devicePublic = fromB64url(p256dh);
  const ours = given ?? ((await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair);
  const ourPublic = new Uint8Array(await crypto.subtle.exportKey("raw", ours.publicKey));
  const deviceKey = await crypto.subtle.importKey("raw", devicePublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: deviceKey }, ours.privateKey, 256));

  const prkKey = await hmac(fromB64url(authSecret), shared);
  const ikm = await hmac(prkKey, concat(text.encode("WebPush: info\0"), devicePublic, ourPublic, new Uint8Array([1])));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(text.encode("Content-Encoding: aes128gcm\0"), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, concat(text.encode("Content-Encoding: nonce\0"), new Uint8Array([1])))).slice(0, 12);

  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  // One record: the message, then the 0x02 "last record" delimiter.
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, concat(message, new Uint8Array([2]))));
  const header = new Uint8Array(16 + 4 + 1 + ourPublic.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = ourPublic.length;
  header.set(ourPublic, 21);
  return concat(header, sealed);
}

export type Device = { subscription_id: string; endpoint: string; p256dh: string; auth: string };
export type PushMessage = { title: string; body: string; url: string; tag?: string };

/** Sends one push. Returns the push service's status code, or 0 when it couldn't be reached. */
export async function sendPush(device: Device, message: PushMessage, ctx: Pick<Context, "vapid" | "fetch">) {
  if (!isPushEndpoint(device.endpoint)) return 400;
  if (!ctx.vapid) return 0; // not set up yet: counts as "try again later"
  try {
    const res = await ctx.fetch(device.endpoint, {
      method: "POST",
      headers: {
        Authorization: await vapidAuthorization(device.endpoint, ctx.vapid),
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: String(24 * 3600),
        Urgency: "normal",
      },
      body: await encryptForDevice(text.encode(JSON.stringify(message)), device.p256dh, device.auth),
      redirect: "manual",
    });
    return res.status;
  } catch {
    return 0;
  }
}

/** Runs fn over items, at most `limit` at a time. */
async function eachLimited<T>(items: T[], limit: number, fn: (item: T) => Promise<void>) {
  let next = 0;
  const lanes = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) await fn(items[next++]);
  });
  await Promise.all(lanes);
}

type Prepared = { skip?: string; title: string; body: string; url: string; tag: string; pushes: Device[] };

// Old usage events ------------------------------------------------------------------------------
type ArchiveFile = { day: string; first_id: number; last_id: number; key: string; events: unknown[] };

/** One event per line, gzipped. */
export async function archiveBody(events: unknown[]) {
  const lines = events.map((e) => JSON.stringify(e)).join("\n") + "\n";
  const stream = new Blob([lines]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Files written per run; the job queues itself again for any left over. */
export const ARCHIVE_FILES_PER_RUN = 10;

// Handlers --------------------------------------------------------------------------------------
/**
 * One handler per job kind. Each must be safe to run twice for the same job: a worker can stop
 * after the work is done but before it reports, and the job is then run again.
 */
export const handlers: Record<string, Handler> = {
  // The daily heartbeat: proves the runner fires at 00:00 Lagos time, once.
  "test.ping": async () => ({ pong: new Date().toISOString() }),

  housekeeping: async (_job, { db }) => {
    const { data, error } = await db.rpc("run_housekeeping");
    if (error) throw new Error(error.message);
    return data;
  },

  // Usage events over 60 days old go to the private R2 bucket, one file per day (or per 5,000
  // events), and are removed from the database only once stored. The database picks each file and
  // its name, so a run that stops halfway writes the same file again next time.
  "analytics.archive": async (_job, ctx) => {
    if (!ctx.archive) return { skipped: "no private bucket" };
    let files = 0;
    let events = 0;
    let last = "";
    while (files < ARCHIVE_FILES_PER_RUN) {
      const { data: file, error } = await ctx.db.rpc<ArchiveFile | null>("analytics_archive_next", { p_limit: 5000 });
      if (error) throw new Error(error.message);
      if (!file) return { files, events, done: true };
      const body = await archiveBody(file.events);
      await ctx.archive(file.key, body);
      const { data: removed, error: doneError } = await ctx.db.rpc<number>("analytics_archive_done", {
        p_day: file.day,
        p_first_id: file.first_id,
        p_last_id: file.last_id,
        p_key: file.key,
        p_bytes: body.length,
      });
      if (doneError) throw new Error(doneError.message);
      files++;
      events += removed ?? 0;
      last = file.key;
    }
    const { error } = await ctx.db.rpc("enqueue_job", {
      p_kind: "analytics.archive",
      p_payload: {},
      p_run_at: new Date(Date.now() + 60_000).toISOString(),
      p_dedupe_key: `analytics.archive:after:${last}`,
    });
    if (error) throw new Error(error.message);
    return { files, events, done: false };
  },

  // A broadcast (0.17): inbox copies are written by prepare_broadcast; here each device is pushed.
  "broadcast.send": async (job, ctx) => {
    const id = job.payload.broadcast_id;
    if (typeof id !== "string") throw new PermanentError("no broadcast_id");
    const { data: prep, error } = await ctx.db.rpc<Prepared>("prepare_broadcast", { p_broadcast_id: id });
    if (error || !prep) throw new Error(error?.message ?? "prepare_broadcast gave nothing");
    if (prep.skip) return { skipped: prep.skip };

    const message: PushMessage = { title: prep.title, body: prep.body, url: prep.url, tag: prep.tag };
    let sent = 0;
    await eachLimited(prep.pushes, 20, async (device) => {
      const code = await sendPush(device, message, ctx);
      const { data: result } = await ctx.db.rpc<string>("record_push", {
        p_broadcast_id: id,
        p_subscription_id: device.subscription_id,
        p_status_code: code,
      });
      if (result === "sent") sent++;
    });
    const { data: state, error: doneError } = await ctx.db.rpc<string>("complete_broadcast", { p_broadcast_id: id });
    if (doneError) throw new Error(doneError.message);
    if (state === "pending") throw new Error("some devices will be tried again");
    return { devices: prep.pushes.length, sent };
  },

  // Up to 100 phones whose owners' devotional reminder is due (1.9). The database chose them and
  // wrote their inbox copies; each result is saved as it comes, so a rerun sends only the rest.
  "devotional.remind": async (job, ctx) => {
    const { data: prep, error } = await ctx.db.rpc<Prepared>("prepare_devotional_pushes", { p_job_id: job.id });
    if (error || !prep) throw new Error(error?.message ?? "prepare_devotional_pushes gave nothing");
    if (prep.skip) return { skipped: prep.skip };

    const message: PushMessage = { title: prep.title, body: prep.body, url: prep.url, tag: prep.tag };
    let sent = 0;
    let again = 0;
    await eachLimited(prep.pushes, 20, async (device) => {
      const code = await sendPush(device, message, ctx);
      const { data: result } = await ctx.db.rpc<string>("record_devotional_push", {
        p_job_id: job.id,
        p_subscription_id: device.subscription_id,
        p_status_code: code,
      });
      if (result === "sent") sent++;
      else if (result === "pending") again++;
    });
    if (again > 0) throw new Error("some devices will be tried again");
    return { devices: prep.pushes.length, sent };
  },
};

/** Compares secrets in constant time, so the response time says nothing about the secret. */
export function sameSecret(given: string | null, expected: string | undefined) {
  if (!given || !expected) return false;
  const a = text.encode(given);
  const b = text.encode(expected);
  let diff = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) diff |= (a[i] ?? 0) ^ b[i];
  return diff === 0;
}

/**
 * Claims and runs due jobs until none are left or the time budget is used up (an Edge Function
 * has a wall-clock limit; the next tick picks up the rest).
 */
export async function runDueJobs(
  db: Db,
  {
    budgetMs = 40_000,
    batch = 10,
    lease = 120,
    registry = handlers,
    now = () => Date.now(),
    vapid,
    archive,
    fetch: fetchFn = fetch,
  }: {
    budgetMs?: number;
    batch?: number;
    lease?: number;
    registry?: Record<string, Handler>;
    now?: () => number;
    vapid?: Vapid;
    archive?: Archive;
    fetch?: typeof fetch;
  } = {},
) {
  const ctx: Context = { db, vapid, archive, fetch: fetchFn };
  const started = now();
  const summary = { done: 0, retried: 0, failed: 0 };
  while (now() - started < budgetMs) {
    const { data: jobs, error } = await db.rpc<Job[]>("claim_jobs", { p_limit: batch, p_lease_seconds: lease });
    if (error) throw new Error(`claim_jobs: ${error.message}`);
    if (!jobs?.length) break;
    for (const job of jobs) {
      const handler = registry[job.kind];
      let report: Record<string, unknown>;
      try {
        if (!handler) throw new PermanentError(`no handler for ${job.kind}`);
        const result = await handler(job, ctx);
        report = { p_id: job.id, p_ok: true, p_result: result ?? null };
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        report = { p_id: job.id, p_ok: false, p_error: message, p_retry: !(e instanceof PermanentError) };
      }
      const { data: status } = await db.rpc<string>("finish_job", report);
      if (status === "done") summary.done++;
      else if (status === "queued") summary.retried++;
      else if (status === "failed") summary.failed++;
    }
  }
  return summary;
}
