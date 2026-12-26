import { describe, expect, it } from "vitest";
import { sendUpload } from "@/lib/upload-client";

type Call = { url: string; init: RequestInit };

function fakeFetch(status: number, body: unknown, calls: Call[] = []): typeof fetch {
  return (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
  }) as typeof fetch;
}

const photo = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], { type: "image/jpeg" });

describe("sendUpload", () => {
  it("sends the file itself with its type, for the given purpose", async () => {
    const calls: Call[] = [];
    const result = await sendUpload(photo, "avatar", fakeFetch(201, { id: "f1", url: "https://cdn/x.jpg" }, calls));
    expect(result).toEqual({ ok: true, id: "f1", url: "https://cdn/x.jpg" });
    expect(calls[0].url).toBe("/api/uploads?purpose=avatar");
    expect(calls[0].init.method).toBe("POST");
    expect(calls[0].init.body).toBe(photo);
    expect((calls[0].init.headers as Record<string, string>)["Content-Type"]).toBe("image/jpeg");
  });

  it("shows the server's own sentence when it refuses", async () => {
    const result = await sendUpload(photo, "post_image", fakeFetch(413, { error: "The file is too large: the most is 1 MB." }));
    expect(result).toEqual({ ok: false, error: "The file is too large: the most is 1 MB." });
  });

  it("asks to sign in again when signed out", async () => {
    expect(await sendUpload(photo, "avatar", fakeFetch(401, "not json"))).toEqual({
      ok: false,
      error: "Please sign in again, then try once more.",
    });
  });

  it("says plainly when there is no connection", async () => {
    const offline = (async () => {
      throw new TypeError("Failed to fetch");
    }) as typeof fetch;
    const result = await sendUpload(photo, "avatar", offline);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toMatch(/offline/);
  });

  it("never reports success without an id and address", async () => {
    expect((await sendUpload(photo, "avatar", fakeFetch(201, {}))).ok).toBe(false);
  });
});
