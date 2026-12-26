// The jobs worker's logic (roadmap 0.16, 0.17, 1.6), kept free of Deno APIs so the unit tests can run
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
/** An Azure Speech resource and the voice that reads, such as en-NG-AbeoNeural. */
export type Voice = { key: string; region: string; name: string };
/** The public bucket. */
export type Storage = {
  publicUrl: string;
  put: (key: string, body: Uint8Array<ArrayBuffer>, type: string) => Promise<void>;
  remove: (key: string) => Promise<void>;
};
export type Context = { db: Db; vapid?: Vapid; voice?: Voice; storage?: Storage; fetch: typeof fetch };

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

// Reading aloud (1.6) ----------------------------------------------------------------------------
type Words = {
  skip?: string;
  organization_id: string;
  title: string;
  verse: string;
  reference: string;
  body: string;
  prayer: string;
  /** A fingerprint of the words, so a voice isn't saved for words that changed meanwhile. */
  words: string;
  audio_key: string | null;
  ready: boolean;
};

// 96 kbps: at lower rates the MP3 itself can add a metallic edge. About 0.7 MB a minute.
const VOICE_FORMAT = "audio-24khz-96kbitrate-mono-mp3";
/** One MP3 frame of that format, in bytes: 72 x bit rate / sample rate. */
const FRAME = 288;

/** "1 Peter 5:7-8" as it is said: "First Peter chapter 5, verses 7 to 8". */
export function sayReference(reference: string) {
  return reference
    .replace(/(^|[;,]\s*)([123])\s+(?=[A-Z])/g, (_, before, n) => `${before}${["First", "Second", "Third"][n - 1]} `)
    .replace(/(\d+):(\d+)(?:\s*[-–—]\s*(?:(\d+):)?(\d+))?/g, (_, chapter, verse, toChapter, to) =>
      toChapter
        ? `chapter ${chapter}, verse ${verse}, to chapter ${toChapter}, verse ${to}`
        : to
          ? `chapter ${chapter}, verses ${verse} to ${to}`
          : `chapter ${chapter}, verse ${verse}`,
    );
}

/** The devotional as paragraphs, in the order they are read. */
export function voiceParagraphs(d: Pick<Words, "title" | "verse" | "reference" | "body" | "prayer">) {
  return [d.title, d.verse, sayReference(d.reference), d.body, "Prayer", d.prayer]
    .flatMap((t) => (t ?? "").replace(/\r\n?/g, "\n").split(/\n\s*\n/))
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

/**
 * Groups paragraphs into requests of at most `max` characters. Azure cuts one request off at 10
 * minutes of sound, about 8,000 characters. A longer paragraph is split between sentences.
 */
export function voiceParts(paragraphs: string[], max = 5000): string[][] {
  const parts: string[][] = [];
  let size = max;
  for (const paragraph of paragraphs) {
    const pieces = paragraph.length <= max ? [paragraph] : splitLong(paragraph, max);
    for (const piece of pieces) {
      if (size + piece.length > max) {
        parts.push([]);
        size = 0;
      }
      parts[parts.length - 1].push(piece);
      size += piece.length;
    }
  }
  return parts;
}

function splitLong(paragraph: string, max: number) {
  const pieces: string[] = [];
  let rest = paragraph;
  while (rest.length > max) {
    const head = rest.slice(0, max);
    const sentence = Math.max(head.lastIndexOf(". "), head.lastIndexOf("? "), head.lastIndexOf("! ")) + 1;
    const cut = sentence || head.lastIndexOf(" ") + 1 || max;
    pieces.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) pieces.push(rest);
  return pieces;
}

const escapeXml = (t: string) =>
  t
    // Characters XML doesn't allow, which can come along with pasted text.
    .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

async function speak(paragraphs: string[], voice: Voice, ctx: Context): Promise<Uint8Array> {
  const lang = voice.name.split("-").slice(0, 2).join("-");
  const body = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${lang}"><voice name="${escapeXml(voice.name)}">${paragraphs
    .map((p) => `<p>${escapeXml(p)}</p>`)
    .join("")}</voice></speak>`;
  const res = await ctx.fetch(`https://${voice.region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: "POST",
    headers: {
      "Ocp-Apim-Subscription-Key": voice.key,
      "Content-Type": "application/ssml+xml",
      "X-Microsoft-OutputFormat": VOICE_FORMAT,
      "User-Agent": "jobs-worker",
    },
    body,
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) {
    // Busy, over the quota or a fault on their side: worth another try. A wrong key or region isn't.
    const Failure = res.status === 429 || res.status >= 500 ? Error : PermanentError;
    throw new Failure(`Azure Speech answered ${res.status}`);
  }
  const mp3 = new Uint8Array(await res.arrayBuffer());
  if (!mp3.length) throw new Error("Azure Speech sent no sound");
  return mp3;
}

/**
 * Puts MP3 pieces one after another. An encoder may start a piece with a silent frame that states
 * the piece's length ("Xing" or "Info"); a player would then stop after the first piece, so those go.
 */
export function joinMp3(pieces: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const parts = pieces.length < 2 ? pieces : pieces.map((p) => {
    const tag = String.fromCharCode(...p.subarray(13, 17));
    return tag === "Xing" || tag === "Info" ? p.subarray(FRAME) : p;
  });
  return concat(...parts);
}

async function fingerprint(value: string) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", text.encode(value)));
  return Array.from(digest.subarray(0, 6), (b) => b.toString(16).padStart(2, "0")).join("");
}

type Prepared = { skip?: string; title: string; body: string; url: string; tag: string; pushes: Device[] };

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

  // One devotional read aloud by an Azure voice and stored as an MP3 (1.6). The file's name comes
  // from the words and the voice, so running it again for the same words doesn't pay for them twice.
  "devotional.voice": async (job, ctx) => {
    const id = job.payload.devotional_id;
    if (typeof id !== "string") throw new PermanentError("no devotional_id");
    const { voice, storage } = ctx;
    if (!voice || !storage) return { skipped: "the voice service is not set up" };
    const { data: d, error } = await ctx.db.rpc<Words>("prepare_devotional_voice", { p_devotional_id: id });
    if (error || !d) throw new Error(error?.message ?? "prepare_devotional_voice gave nothing");
    if (d.skip) return { skipped: d.skip };

    const parts = voiceParts(voiceParagraphs(d));
    const name = await fingerprint([VOICE_FORMAT, voice.name, ...parts.flat()].join("\n"));
    const key = `public/${d.organization_id}/devotional_voice/${id}-${name}.mp3`;
    const made = key !== d.audio_key;
    if (!made && d.ready) return { skipped: "already read by this voice" };
    if (made) {
      const mp3 = joinMp3(await Promise.all(parts.map((part) => speak(part, voice, ctx))));
      await storage.put(key, mp3, "audio/mpeg");
    }

    const { data: saved, error: saveError } = await ctx.db.rpc<{ saved: boolean; audio_key: string | null }>(
      "save_devotional_voice",
      { p_devotional_id: id, p_words: d.words, p_key: key, p_url: `${storage.publicUrl}/${key}` },
    );
    if (saveError || !saved) throw new Error(saveError?.message ?? "save_devotional_voice gave nothing");
    // Keep the file the devotional points at, and remove the other one.
    const unused = saved.saved ? saved.audio_key : key;
    const kept = saved.saved ? key : saved.audio_key;
    if (unused && unused !== kept) await storage.remove(unused).catch(() => {});
    return saved.saved ? { made, characters: parts.flat().join("").length } : { skipped: "changed while it was being read" };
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
    voice,
    storage,
    fetch: fetchFn = fetch,
  }: {
    budgetMs?: number;
    batch?: number;
    lease?: number;
    registry?: Record<string, Handler>;
    now?: () => number;
    vapid?: Vapid;
    voice?: Voice;
    storage?: Storage;
    fetch?: typeof fetch;
  } = {},
) {
  const ctx: Context = { db, vapid, voice, storage, fetch: fetchFn };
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
