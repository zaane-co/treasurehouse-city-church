import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { sniffType, storedType, uploadProblem } from "@/lib/uploads";
import { sameOrigin } from "@/lib/same-origin";

const state = vi.hoisted(() => ({
  rpc: [] as { fn: string; args: Record<string, unknown> }[],
  begin: { data: { id: "u1", object_key: "public/org/avatar/u1.jpg", visibility: "public" } as unknown, error: null as null | { message: string } },
  puts: [] as { visibility: string; key: string; size: number; type: string }[],
  putFails: false,
  ready: { public: true, private: false },
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc: async (fn: string, args: Record<string, unknown>) => {
      state.rpc.push({ fn, args });
      return fn === "begin_upload" ? state.begin : { data: true, error: null };
    },
  }),
}));
vi.mock("@/lib/r2", () => ({
  storageReady: (v: "public" | "private") => state.ready[v],
  publicFileUrl: (key: string) => `https://files.example/${key}`,
  putObject: async (visibility: string, key: string, body: Uint8Array, type: string) => {
    if (state.putFails) throw new Error("R2 put failed: 500");
    state.puts.push({ visibility, key, size: body.length, type });
  },
}));

const { POST } = await import("@/app/api/uploads/route");

const jpeg = (size = 2000) => {
  const b = new Uint8Array(size);
  b.set([0xff, 0xd8, 0xff, 0xe0]);
  return b;
};
const upload = (purpose: string, body: Uint8Array<ArrayBuffer>, type: string, headers: Record<string, string> = {}) =>
  new NextRequest(`http://localhost:3012/api/uploads?purpose=${purpose}`, {
    method: "POST",
    body,
    headers: { "content-type": type, origin: "http://localhost:3012", host: "localhost:3012", "sec-fetch-site": "same-origin", ...headers },
  });

beforeEach(() => {
  state.rpc = [];
  state.begin = { data: { id: "u1", object_key: "public/org/avatar/u1.jpg", visibility: "public" }, error: null };
  state.puts = [];
  state.putFails = false;
  state.ready = { public: true, private: false };
});

describe("what a file really is", () => {
  it("reads the type from the first bytes", () => {
    expect(sniffType(jpeg())).toBe("image/jpeg");
    expect(sniffType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(sniffType(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 "))).toBe("image/webp");
    expect(sniffType(new TextEncoder().encode("%PDF-1.7"))).toBe("application/pdf");
    expect(sniffType(new TextEncoder().encode("<html><script>"))).toBeNull();
    expect(sniffType(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
  });

  it("refuses a web page sent as a photo", () => {
    expect(uploadProblem("avatar", "image/jpeg", new TextEncoder().encode("<html>"))).toBe("The file doesn't match its type.");
  });

  it("refuses a file over the limit, an empty file and the wrong kind", () => {
    expect(uploadProblem("avatar", "image/jpeg", jpeg(1024 * 1024 + 1))).toMatch(/too large/);
    expect(uploadProblem("avatar", "image/jpeg", new Uint8Array())).toBe("The file is empty.");
    expect(uploadProblem("avatar", "application/pdf", new TextEncoder().encode("%PDF-1.7"))).toMatch(/isn't accepted/);
    expect(uploadProblem("document", "application/pdf", new TextEncoder().encode("%PDF-1.7"))).toBeNull();
  });
});

describe("devotional audio (1.3)", () => {
  const bytes = (...b: number[]) => new Uint8Array([...b, ...new Array(16).fill(0)]);
  const id3 = () => new TextEncoder().encode("ID3\u0004\u0000\u0000\u0000\u0000\u0000\u0000");
  const mp3Frame = () => bytes(0xff, 0xfb, 0x90, 0x64);
  const m4a = () => new TextEncoder().encode("\u0000\u0000\u0000\u0020ftypM4A \u0000\u0000\u0000\u0000");
  const adts = () => bytes(0xff, 0xf1, 0x50, 0x80);
  const webm = () => bytes(0x1a, 0x45, 0xdf, 0xa3);

  it("reads MP3, M4A, AAC and WebM from their first bytes", () => {
    expect(sniffType(id3())).toBe("audio/mpeg");
    expect(sniffType(mp3Frame())).toBe("audio/mpeg");
    expect(sniffType(m4a())).toBe("audio/mp4");
    expect(sniffType(adts())).toBe("audio/aac");
    expect(sniffType(webm())).toBe("audio/webm");
    expect(sniffType(new TextEncoder().encode("RIFF\0\0\0\0WAVEfmt "))).toBeNull();
  });

  it("a JPEG is never taken for audio", () => {
    expect(sniffType(jpeg())).toBe("image/jpeg");
  });

  it("stores an iPhone voice memo as audio/mp4, whatever the browser called it", () => {
    expect(storedType("audio/x-m4a", m4a())).toBe("audio/mp4");
    expect(storedType("audio/aac", m4a())).toBe("audio/mp4");
    expect(storedType("audio/mp4", m4a())).toBe("audio/mp4");
    expect(storedType("audio/aac", adts())).toBe("audio/aac");
    expect(storedType("audio/mp3", id3())).toBe("audio/mpeg");
  });

  it("accepts real audio and refuses anything pretending to be it", () => {
    expect(uploadProblem("devotional_audio", "audio/x-m4a", m4a())).toBeNull();
    expect(uploadProblem("devotional_audio", "audio/aac", m4a())).toBeNull();
    expect(uploadProblem("devotional_audio", "audio/mpeg", id3())).toBeNull();
    expect(uploadProblem("devotional_audio", "audio/webm", webm())).toBeNull();
    expect(uploadProblem("devotional_audio", "audio/mpeg", new TextEncoder().encode("<html>"))).toBe("The file doesn't match its type.");
    expect(uploadProblem("devotional_audio", "audio/mpeg", m4a())).toBe("The file doesn't match its type.");
    expect(uploadProblem("devotional_audio", "audio/wav", new TextEncoder().encode("RIFF\0\0\0\0WAVE"))).toMatch(/isn't accepted/);
    expect(uploadProblem("devotional_audio", "image/jpeg", jpeg())).toMatch(/isn't accepted/);
    expect(uploadProblem("avatar", "audio/mpeg", id3())).toMatch(/isn't accepted/);
  });
});

describe("our own pages only", () => {
  const req = (headers: Record<string, string>) => new Request("http://localhost:3012/api/uploads", { method: "POST", headers });
  it("lets our own pages through", () => {
    expect(sameOrigin(req({ origin: "http://localhost:3012", host: "localhost:3012", "sec-fetch-site": "same-origin" }))).toBe(true);
  });
  it("stops another site using someone's cookies", () => {
    expect(sameOrigin(req({ origin: "https://evil.example", host: "localhost:3012", "sec-fetch-site": "cross-site" }))).toBe(false);
    expect(sameOrigin(req({ origin: "https://evil.example", host: "localhost:3012" }))).toBe(false);
    expect(sameOrigin(req({ host: "localhost:3012" }))).toBe(false);
  });
});

describe("uploading", () => {
  it("checks with the database, stores the file and gives back its address", async () => {
    const res = await POST(upload("avatar", jpeg(), "image/jpeg"));
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ id: "u1", url: "https://files.example/public/org/avatar/u1.jpg" });
    expect(state.rpc).toEqual([
      { fn: "begin_upload", args: { p_purpose: "avatar", p_content_type: "image/jpeg", p_byte_size: 2000 } },
      { fn: "finish_upload", args: { p_upload_id: "u1" } },
    ]);
    expect(state.puts).toEqual([{ visibility: "public", key: "public/org/avatar/u1.jpg", size: 2000, type: "image/jpeg" }]);
  });

  it("refuses another site", async () => {
    const res = await POST(upload("avatar", jpeg(), "image/jpeg", { origin: "https://evil.example", "sec-fetch-site": "cross-site" }));
    expect(res.status).toBe(403);
    expect(state.rpc).toEqual([]);
  });

  it("refuses a file that isn't what it says, before asking the database", async () => {
    const res = await POST(upload("avatar", new TextEncoder().encode("<html>hi</html>"), "image/jpeg"));
    expect(res.status).toBe(400);
    expect(state.rpc).toEqual([]);
    expect(state.puts).toEqual([]);
  });

  it("stores nothing the database refuses", async () => {
    state.begin = { data: null, error: { message: "your role cannot upload this kind of file" } };
    const res = await POST(upload("event_image", jpeg(), "image/jpeg"));
    expect(res.status).toBe(403);
    expect(state.puts).toEqual([]);
  });

  it("says when someone uploads too much", async () => {
    state.begin = { data: null, error: { message: "too many uploads this hour" } };
    expect((await POST(upload("avatar", jpeg(), "image/jpeg"))).status).toBe(429);
  });

  it("refuses private files until the private bucket is set up", async () => {
    const res = await POST(upload("document", new TextEncoder().encode("%PDF-1.7 ..."), "application/pdf"));
    expect(res.status).toBe(503);
    expect(state.rpc).toEqual([]);
  });

  it("gives a private file's address inside the app", async () => {
    state.ready.private = true;
    state.begin = { data: { id: "d1", object_key: "private/org/document/d1.pdf", visibility: "private" }, error: null };
    const res = await POST(upload("document", new TextEncoder().encode("%PDF-1.7 ..."), "application/pdf"));
    expect(await res.json()).toEqual({ id: "d1", url: "/api/files/d1" });
  });

  it("doesn't mark a file ready when storing it failed", async () => {
    state.putFails = true;
    const res = await POST(upload("avatar", jpeg(), "image/jpeg"));
    expect(res.status).toBe(502);
    expect(state.rpc.map((c) => c.fn)).toEqual(["begin_upload"]);
  });
});
