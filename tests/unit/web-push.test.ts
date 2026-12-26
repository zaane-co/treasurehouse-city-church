import { describe, expect, it } from "vitest";
import {
  encryptForDevice,
  fromB64url,
  handlers,
  isPushEndpoint,
  sendPush,
  toB64url,
  vapidAuthorization,
  type Context,
  type Db,
  type Job,
} from "../../supabase/functions/jobs-worker/worker";

// The worked example in RFC 8291, section 5.
const rfc = {
  plaintext: "When I grow up, I want to be a watermelon",
  asPublic: "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8",
  asPrivate: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
  uaPublic: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
  uaPrivate: "q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94",
  salt: "DGv6ra1nlYgDCS1FRnbzlw",
  auth: "BTBZMqHH6r4Tts7J_aSIgg",
  body:
    "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
};

async function keyPair(pub: string, priv: string, usage: "ECDH" | "ECDSA") {
  const p = fromB64url(pub);
  const jwk = { kty: "EC", crv: "P-256", x: toB64url(p.slice(1, 33)), y: toB64url(p.slice(33, 65)) };
  const alg = { name: usage, namedCurve: "P-256" };
  return {
    privateKey: await crypto.subtle.importKey("jwk", { ...jwk, d: priv }, alg, true, usage === "ECDH" ? ["deriveBits"] : ["sign"]),
    publicKey: await crypto.subtle.importKey("jwk", jwk, alg, true, usage === "ECDH" ? [] : ["verify"]),
  } as CryptoKeyPair;
}

async function hmac(key: Uint8Array<ArrayBuffer>, data: Uint8Array<ArrayBuffer>) {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, data));
}

/** What a browser does with a push it receives: an independent decryption, written from RFC 8291. */
async function decryptOnDevice(body: Uint8Array<ArrayBuffer>, device: CryptoKeyPair, devicePublic: string, auth: string) {
  const salt = body.slice(0, 16);
  const idlen = body[20];
  const serverPublic = body.slice(21, 21 + idlen);
  const serverKey = await crypto.subtle.importKey("raw", serverPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: serverKey }, device.privateKey, 256));
  const enc = new TextEncoder();
  const join = (...parts: Uint8Array[]) => {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of parts) {
      out.set(p, at);
      at += p.length;
    }
    return out;
  };
  const ikm = await hmac(await hmac(fromB64url(auth), shared), join(enc.encode("WebPush: info\0"), fromB64url(devicePublic), serverPublic, new Uint8Array([1])));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, join(enc.encode("Content-Encoding: aes128gcm\0"), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, join(enc.encode("Content-Encoding: nonce\0"), new Uint8Array([1])))).slice(0, 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce }, key, body.slice(21 + idlen)));
  expect(plain[plain.length - 1]).toBe(2);
  return new TextDecoder().decode(plain.slice(0, -1));
}

describe("Web Push encryption (RFC 8291)", () => {
  it("matches the RFC's worked example byte for byte", async () => {
    const server = await keyPair(rfc.asPublic, rfc.asPrivate, "ECDH");
    const body = await encryptForDevice(new TextEncoder().encode(rfc.plaintext), rfc.uaPublic, rfc.auth, fromB64url(rfc.salt), server);
    expect(toB64url(body)).toBe(rfc.body);
  });

  it("can be read by the device it was sent to, and only that one", async () => {
    const device = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
    const devicePublic = toB64url(new Uint8Array(await crypto.subtle.exportKey("raw", device.publicKey)));
    const auth = toB64url(crypto.getRandomValues(new Uint8Array(16)));
    const message = JSON.stringify({ title: "Service at 9", body: "See you there", url: "/app" });
    const body = await encryptForDevice(new TextEncoder().encode(message), devicePublic, auth);
    expect(await decryptOnDevice(body, device, devicePublic, auth)).toBe(message);

    const other = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
    await expect(decryptOnDevice(body, other, devicePublic, auth)).rejects.toThrow();
  });
});

describe("VAPID", () => {
  it("signs a token for the push service's origin that our public key verifies", async () => {
    const keys = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
    const publicKey = toB64url(new Uint8Array(await crypto.subtle.exportKey("raw", keys.publicKey)));
    const privateKey = (await crypto.subtle.exportKey("jwk", keys.privateKey)).d!;
    const header = await vapidAuthorization("https://fcm.googleapis.com/fcm/send/abc", { publicKey, privateKey, subject: "https://church.example" }, 1_000_000);

    const [, token, k] = header.match(/^vapid t=([^,]+), k=(.+)$/)!;
    expect(k).toBe(publicKey);
    const [h, c, sig] = token.split(".");
    expect(JSON.parse(new TextDecoder().decode(fromB64url(h)))).toEqual({ typ: "JWT", alg: "ES256" });
    expect(JSON.parse(new TextDecoder().decode(fromB64url(c)))).toEqual({
      aud: "https://fcm.googleapis.com",
      exp: 1_000_000 + 12 * 3600,
      sub: "https://church.example",
    });
    const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, keys.publicKey, fromB64url(sig), new TextEncoder().encode(`${h}.${c}`));
    expect(ok).toBe(true);
  });
});

describe("push addresses", () => {
  it("accepts the big push services only", () => {
    for (const ok of [
      "https://fcm.googleapis.com/fcm/send/x",
      "https://updates.push.services.mozilla.com/wpush/v2/x",
      "https://web.push.apple.com/QG",
      "https://wns2-par02p.notify.windows.com/w/?token=x",
    ]) expect(isPushEndpoint(ok)).toBe(true);
    for (const bad of [
      "http://fcm.googleapis.com/fcm/send/x",
      "https://fcm.googleapis.com.evil.example/x",
      "https://evil.example/?fcm.googleapis.com/",
      "https://169.254.169.254/latest",
      "https://localhost/x",
    ]) expect(isPushEndpoint(bad)).toBe(false);
  });
});

// Sending a broadcast ----------------------------------------------------------------------------
async function setup() {
  const device = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  const p256dh = toB64url(new Uint8Array(await crypto.subtle.exportKey("raw", device.publicKey)));
  const auth = toB64url(crypto.getRandomValues(new Uint8Array(16)));
  const signing = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const vapid = {
    publicKey: toB64url(new Uint8Array(await crypto.subtle.exportKey("raw", signing.publicKey))),
    privateKey: (await crypto.subtle.exportKey("jwk", signing.privateKey)).d!,
    subject: "https://church.example",
  };
  return { device, p256dh, auth, vapid };
}

describe("sending a broadcast", () => {
  const job = (payload: Record<string, unknown>): Job => ({ id: "j1", organization_id: "o1", kind: "broadcast.send", payload, attempts: 1, max_attempts: 5 });

  it("pushes each device once and reports every result", async () => {
    const { device, p256dh, auth, vapid } = await setup();
    const calls: { fn: string; args?: Record<string, unknown> }[] = [];
    const statuses: Record<string, number> = { "https://fcm.googleapis.com/fcm/send/a": 201, "https://web.push.apple.com/b": 410 };
    const db: Db = {
      rpc: async <T,>(fn: string, args?: Record<string, unknown>) => {
        calls.push({ fn, args });
        if (fn === "prepare_broadcast")
          return {
            data: {
              title: "Service at 9",
              body: "See you there",
              url: "/app",
              tag: "broadcast-b1",
              pushes: Object.keys(statuses).map((endpoint, i) => ({ subscription_id: `s${i}`, endpoint, p256dh, auth })),
            } as T,
            error: null,
          };
        if (fn === "record_push") return { data: (args!.p_status_code === 201 ? "sent" : "gone") as T, error: null };
        return { data: "sent" as T, error: null };
      },
    };
    const posted: { url: string; headers: Record<string, string>; body: Uint8Array<ArrayBuffer> }[] = [];
    const fakeFetch = (async (url: string, init: RequestInit) => {
      posted.push({ url, headers: init.headers as Record<string, string>, body: init.body as Uint8Array<ArrayBuffer> });
      return new Response(null, { status: statuses[url] });
    }) as unknown as typeof fetch;

    const ctx: Context = { db, vapid, fetch: fakeFetch };
    expect(await handlers["broadcast.send"](job({ broadcast_id: "b1" }), ctx)).toEqual({ devices: 2, sent: 1 });

    expect(posted).toHaveLength(2);
    expect(posted[0].headers["Content-Encoding"]).toBe("aes128gcm");
    expect(posted[0].headers.Authorization).toMatch(/^vapid t=.+, k=/);
    const message = JSON.parse(await decryptOnDevice(posted[0].body, device, p256dh, auth));
    expect(message).toEqual({ title: "Service at 9", body: "See you there", url: "/app", tag: "broadcast-b1" });

    expect(calls.filter((c) => c.fn === "record_push").map((c) => c.args!.p_status_code).sort()).toEqual([201, 410]);
    expect(calls.at(-1)?.fn).toBe("complete_broadcast");
  });

  it("asks for a retry while some devices are still waiting", async () => {
    const { p256dh, auth, vapid } = await setup();
    const db: Db = {
      rpc: async <T,>(fn: string) => {
        if (fn === "prepare_broadcast")
          return { data: { title: "t", body: "b", url: "/app", tag: "x", pushes: [{ subscription_id: "s", endpoint: "https://fcm.googleapis.com/x", p256dh, auth }] } as T, error: null };
        if (fn === "record_push") return { data: "pending" as T, error: null };
        return { data: "pending" as T, error: null };
      },
    };
    const busy = (async () => new Response(null, { status: 503 })) as unknown as typeof fetch;
    await expect(handlers["broadcast.send"](job({ broadcast_id: "b1" }), { db, vapid, fetch: busy })).rejects.toThrow(/tried again/);
  });

  it("does nothing for a broadcast that was cancelled or already sent", async () => {
    const db: Db = { rpc: async <T,>() => ({ data: { skip: "cancelled" } as T, error: null }) };
    const never = (async () => {
      throw new Error("should not send");
    }) as unknown as typeof fetch;
    expect(await handlers["broadcast.send"](job({ broadcast_id: "b1" }), { db, fetch: never })).toEqual({ skipped: "cancelled" });
  });

  it("never posts to an address that isn't a push service", async () => {
    const { p256dh, auth, vapid } = await setup();
    let called = false;
    const spy = (async () => ((called = true), new Response(null, { status: 201 }))) as unknown as typeof fetch;
    const code = await sendPush({ subscription_id: "s", endpoint: "https://evil.example/x", p256dh, auth }, { title: "t", body: "b", url: "/app" }, { vapid, fetch: spy });
    expect(code).toBe(400);
    expect(called).toBe(false);
  });

  it("counts a missing set-up as try-again, not as sent", async () => {
    const { p256dh, auth } = await setup();
    const code = await sendPush({ subscription_id: "s", endpoint: "https://fcm.googleapis.com/x", p256dh, auth }, { title: "t", body: "b", url: "/app" }, { fetch });
    expect(code).toBe(0);
  });
});
